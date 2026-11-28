export type SubtitleCue = { start: number; end: number; text: string };

export function captionWindow(cues: SubtitleCue[], time: number, ahead: number) {
  let left = 0;
  let right = cues.length;
  while (left < right) {
    const middle = (left + right) >>> 1;
    if (cues[middle].start < time - 90) left = middle + 1;
    else right = middle;
  }
  const result: SubtitleCue[] = [];
  for (let index = left; index < cues.length && cues[index].start <= time + ahead; index++) {
    if (cues[index].end > time) result.push(cues[index]);
  }
  return result;
}
