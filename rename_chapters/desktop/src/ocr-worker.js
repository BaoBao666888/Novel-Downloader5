// Each job owns one Tesseract instance and analyzes one bounded strip at a time.
let core;
let api;

function readLines(tsv, context) {
  const lines = new Map();
  for (const row of tsv.split('\n')) {
    const [level, page, block, paragraph, line, , left, top, width, height, confidence, ...words] = row.split('\t');
    const text = words.join('\t').trim();
    const [x, y, w, h] = [left, top, width, height].map(Number);
    if (level !== '5' || !text || Number(confidence) < 0 || !w || !h) continue;
    const key = [page, block, paragraph, line].join('/');
    const previous = lines.get(key);
    if (previous) {
      previous.right = Math.max(previous.right, x + w);
      previous.bottom = Math.max(previous.bottom, y + h);
      previous.x = Math.min(previous.x, x);
      previous.y = Math.min(previous.y, y);
      previous.words.push(text);
    } else lines.set(key, { x, y, right: x + w, bottom: y + h, words: [text], block });
  }
  return Array.from(lines.values(), line => {
    const { x, y, right, bottom } = line;
    const canvas = context.canvas;
    const corners = [[x-2,y-2], [right+1,y-2], [x-2,bottom+1], [right+1,bottom+1]];
    const colors = corners.map(([cx,cy]) => Array.from(context.getImageData(
      Math.max(0, Math.min(canvas.width - 1, cx)), Math.max(0, Math.min(canvas.height - 1, cy)), 1, 1).data.slice(0, 3)));
    const channels = colors[0].map((_, index) => {
      const sorted = colors.map(color => color[index]).sort((a, b) => a - b);
      return Math.round((sorted[1] + sorted[2]) / 2);
    });
    return {
      x, y, width: right-x, height: bottom-y, block: line.block,
      text: line.words.join(' ').replace(/(?<=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]) +(?=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])/gu, ''),
      background: '#' + channels.map(value => value.toString(16).padStart(2, '0')).join(''),
    };
  });
}

self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'init') {
      importScripts(data.loader);
      core = await TesseractCore({
        locateFile: () => data.wasm,
        TesseractProgress: value => self.postMessage({ progress: Math.max(0, Math.min(1, (value - 30) / 70)) }),
      });
      core.FS.writeFile(data.lang + '.traineddata', new Uint8Array(data.model));
      api = new core.TessBaseAPI();
      if (api.Init(null, data.lang, 1, null) !== 0) throw Error('Không mở được gói ngôn ngữ.');
      core.FS.unlink(data.lang + '.traineddata');
      if (data.comic) api.SetVariable('thresholding_method', '2');
      api.SetPageSegMode(data.lang.endsWith('_vert') ? 5 : data.comic ? 11 : 3);
      self.postMessage({ ready: true });
      return;
    }
    const canvas = new OffscreenCanvas(data.width, data.height);
    const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, data.width, data.height);
    for (const { image, y } of data.parts) {
      ctx.drawImage(image, 0, y);
      image.close();
    }
    const png = await canvas.convertToBlob({ type: 'image/png' });
    core.FS.writeFile('/input', new Uint8Array(await png.arrayBuffer()));
    if (api.SetImageFile(1, 0) !== 0) throw Error('Không mở được ảnh.');
    core.FS.unlink('/input');
    if (api.Recognize(null) !== 0) throw Error('Không nhận diện được ảnh.');
    self.postMessage({ text: api.GetUTF8Text().trim(), lines: readLines(api.GetTSVText(), ctx) });
    api.Clear();
  } catch (error) { self.postMessage({ error: String(error) }); }
};
