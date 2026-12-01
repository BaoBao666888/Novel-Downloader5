export type OcrLine = {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  background?: string;
  block?: string;
};

export type OcrRegion = OcrLine & { confidence?: number };

const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

function joinText(left: string, right: string) {
  if (left.endsWith('-') && /^\p{Ll}/u.test(right)) return left.slice(0, -1) + right;
  if (cjk.test(left.slice(-1)) || cjk.test(right[0] ?? '') || /^[,.!?:;…。，、！？）]/u.test(right)) return left + right;
  return left + ' ' + right;
}

function union(a: OcrLine, b: OcrLine): OcrRegion {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return {
    ...a, x, y,
    text: joinText(a.text, b.text),
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}

const middle = (line: OcrLine) => line.y + line.height / 2;
const horizontalOverlap = (a: OcrLine, b: OcrLine) =>
  Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const center = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[center] : (sorted[center - 1] + sorted[center]) / 2;
}

function paragraphGap(rows: OcrLine[], lineHeight: number) {
  const gaps = rows.slice(1).map((row, index) => row.y - rows[index].y - rows[index].height)
    .filter(gap => gap > 1).sort((a, b) => a - b);
  let threshold = 0, jump = 0;
  for (let i = 1; i < gaps.length; i++) {
    const difference = gaps[i] - gaps[i - 1];
    if (gaps[i] > gaps[i - 1] * 1.45 && difference > Math.max(jump, lineHeight * .22)) {
      jump = difference;
      threshold = (gaps[i] + gaps[i - 1]) / 2;
    }
  }
  return threshold || (gaps.length ? Math.max(median(gaps.slice(0, Math.max(1, Math.floor(gaps.length / 2)))) * 1.65, lineHeight * .55) : Math.max(6, lineHeight * .65));
}

export function layoutOcr(lines: OcrLine[], merge: boolean, comic: boolean, vertical = false): OcrRegion[] {
  if (!lines.length) return [];
  if (vertical) return [...lines].sort((a, b) => b.x - a.x || a.y - b.y);
  if (!merge) return [...lines].sort((a, b) => a.y - b.y || a.x - b.x);

  // Vertical manga dialogue reads right to left across columns. Keep it out
  // of horizontal baseline grouping (a tall column distorts row thresholds).
  if (comic) {
    const columns = lines.filter(line => line.height > line.width * 1.8 && cjk.test(line.text));
    if (columns.length) {
      const remaining = new Set(columns);
      const groups: OcrRegion[] = [];
      for (const line of columns.sort((a,b) => b.x-a.x)) {
        if (!remaining.delete(line)) continue;
        let box = line, tail = line;
        for (const neighbor of columns) {
          const gap = tail.x - neighbor.x - neighbor.width;
          const unit = Math.max(tail.width,neighbor.width);
          const overlap = Math.min(tail.y+tail.height,neighbor.y+neighbor.height)-Math.max(tail.y,neighbor.y);
          if (!remaining.has(neighbor) || gap < -unit*.25 || gap > unit*.85
              || overlap < .65*Math.min(tail.height,neighbor.height) || Math.abs(tail.y-neighbor.y)>unit*1.5) continue;
          remaining.delete(neighbor);
          box = union(box,neighbor);
          tail = neighbor;
        }
        groups.push(box);
      }
      const flat = lines.filter(line => !columns.includes(line));
      return [...layoutOcr(flat,merge,true),...groups].sort((a,b)=>a.y-b.y || a.x-b.x);
    }
  }
  const typicalHeight = median(lines.map(line => line.height));
  const bands: OcrLine[][] = [];
  for (const line of [...lines].sort((a, b) => middle(a) - middle(b) || a.x - b.x)) {
    const band = bands.slice(-4).find(row => {
      const difference = Math.abs(middle(line) - middle(row[0]));
      const overlap = Math.min(line.y + line.height, row[0].y + row[0].height) - Math.max(line.y, row[0].y);
      return difference <= Math.max(4, typicalHeight * .45) || overlap >= Math.min(line.height, row[0].height) * .45;
    });
    if (band) band.push(line);
    else bands.push([line]);
  }
  const rows: OcrLine[] = [];
  for (const band of bands) {
    let combined: OcrLine | undefined;
    for (const line of band.sort((a, b) => a.x - b.x)) {
      if (combined && (!comic || combined.block === line.block) && line.x - combined.x - combined.width <= typicalHeight * (comic ? .75 : 2)) combined = union(combined, line);
      else {
        if (combined) rows.push(combined);
        combined = line;
      }
    }
    if (combined) rows.push(combined);
  }
  rows.sort((a, b) => a.y - b.y || a.x - b.x);
  const leftEdge = median(rows.map(row => row.x).sort((a, b) => a - b).slice(0, Math.max(1, Math.ceil(rows.length / 3))));
  const hasIndent = !comic && rows.some(row => row.x < leftEdge + typicalHeight * .45)
    && rows.some(row => row.x >= leftEdge + typicalHeight * .9 && row.x <= leftEdge + typicalHeight * 4);
  const threshold = comic ? typicalHeight * 1.15 : paragraphGap(rows, typicalHeight);
  const regions: { box: OcrRegion; tail: OcrLine }[] = [];
  for (const row of rows) {
    const indented = hasIndent && row.x >= leftEdge + typicalHeight * .9 && row.x <= leftEdge + typicalHeight * 4;
    const region = !indented && regions.slice(-8).reverse().find(({ tail }) => {
      const gap = row.y - tail.y - tail.height;
      if (gap < -Math.min(row.height, tail.height) * .28 || gap > threshold) return false;
      const wrap = hasIndent && row.x < leftEdge + typicalHeight * .6 && tail.x <= leftEdge + typicalHeight * 4;
      if (!wrap && horizontalOverlap(tail, row) < Math.min(tail.width, row.width) * (comic ? .45 : .2)) return false;
      if (comic && (gap > typicalHeight * .65 || (tail.block !== row.block && gap > typicalHeight * .25))) return false;
      return !comic || Math.max(row.height, tail.height) <= Math.min(row.height, tail.height) * 1.65;
    });
    if (region) {
      region.box = union(region.box, row);
      region.tail = row;
    } else regions.push({ box: row, tail: row });
  }
  return regions.map(region => region.box);
}

export type PageBounds = { page: number; top: number; height: number };
export type ComicPatch = OcrRegion & { page: number; hasText: boolean; sourceText: string; anchor?: number };

export function pagePatches(region: OcrRegion, translated: string, pages: PageBounds[], width: number): ComicPatch[] {
  const pad = Math.min(12, Math.max(3, Math.min(region.height, region.width) * .12));
  const left = Math.max(0, region.x - pad);
  const right = Math.min(width, region.x + region.width + pad);
  const y = region.y - pad;
  const end = region.y + region.height + pad;
  const pieces = pages.flatMap(page => {
    const top = Math.max(y, page.top);
    const bottom = Math.min(end, page.top + page.height);
    if (bottom <= top) return [];
    return [{
      page: page.page, x: left / width, y: (top - page.top) / page.height,
      width: (right - left) / width, height: (bottom - top) / page.height,
      text: translated, sourceText: region.text, background: region.background, hasText: false, pixels: bottom - top,
    }];
  });
  const biggest = pieces.reduce<typeof pieces[number] | undefined>((best, patch) =>
    !best || best.pixels < patch.pixels ? patch : best, undefined);
  if (biggest) biggest.hasText = true;
  return pieces;
}

// Vertical source text needs a wider box for Vietnamese words. Split the
// available horizontal space with neighbouring balloons on the same rows.
export function fitComicPatches(patches: ComicPatch[], aspect: number): ComicPatch[] {
  return patches.map((patch,index) => {
    if (!patch.hasText || patch.height <= patch.width * aspect * 1.6) return patch;
    let left = 0, right = 1;
    for (const [i,near] of patches.entries()) {
      if (i === index || near.y >= patch.y+patch.height || near.y+near.height <= patch.y) continue;
      const end = near.x + near.width;
      if (end <= patch.x) left = Math.max(left,(end+patch.x)/2);
      else if (near.x >= patch.x+patch.width) right=Math.min(right,(near.x+patch.x+patch.width)/2);
      else return patch;
    }
    const width = Math.min(right-left,Math.max(patch.width,Math.min(.21,patch.height/aspect*.85)));
    const x = Math.max(left,Math.min(right-width,patch.x+(patch.width-width)/2));
    return {...patch,x,width};
  });
}
