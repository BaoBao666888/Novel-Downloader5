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

function vttTime(t: number) {
  const ms = Math.round(t * 1000);
  const parts = [Math.floor(ms / 3_600_000), Math.floor(ms / 60_000) % 60, Math.floor(ms / 1000) % 60];
  return parts.map(value => String(value).padStart(2, '0')).join(':') + '.' + String(ms % 1000).padStart(3, '0');
}

export function cuesToWebVtt(cues: SubtitleCue[], display: (cue: SubtitleCue) => string) {
  const blocks = ['WEBVTT'];
  for (const cue of cues) {
    if (!Number.isFinite(cue.start) || !Number.isFinite(cue.end) || cue.start < 0 ||
        Math.round(cue.start * 1000) >= Math.round(cue.end * 1000)) continue;
    const text = display(cue).split(/\r\n?|\n/).map(line => line.trim()).filter(Boolean).join('\n');
    if (!text) continue;
    const safe = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    blocks.push(`${vttTime(cue.start)} --> ${vttTime(cue.end)}\n${safe}`);
  }
  return blocks.join('\n\n') + '\n';
}
