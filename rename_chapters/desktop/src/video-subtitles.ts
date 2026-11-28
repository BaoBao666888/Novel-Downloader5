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

export function subtitleCueId(cue: SubtitleCue): string {
  let hash = 2166136261;
  for (let i = 0; i < cue.text.length; i++) hash = Math.imul(hash ^ cue.text.charCodeAt(i), 16777619);
  return [Math.round(cue.start * 1000), Math.round(cue.end * 1000), hash >>> 0].join(':');
}
