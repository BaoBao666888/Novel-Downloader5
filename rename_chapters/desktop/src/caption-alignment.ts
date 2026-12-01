import type { SubtitleCue } from './video-subtitles';

const letters = (text: string) => Array.from(text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''));

// Compare an OCR line with a similarly sized slice of speech, tolerating ASR substitutions.
function matchLine(words: string[], line: string[], cursor: number) {
  if (line.length < 2 || line.length > 180) return;
  let best = 0, offset = -1;
  for (let start = cursor; start <= words.length - line.length; start++) {
    let score = 0;
    for (let i = 0; i < line.length; i++) {
      if (words[start + i] === line[i]) score++;
    }
    if (score > best) { best = score; offset = start; }
    if (score === line.length) break;
  }
  if (best >= Math.max(2, Math.ceil(line.length * .6))) return offset;
}

// Prefer screen text. Borrow a speech timestamp only where nearby words agree.
export function alignCaptions(frames: SubtitleCue[], speech: SubtitleCue[]): SubtitleCue[] {
  const visual = frames.map(cue => ({ ...cue }));
  const extra: SubtitleCue[] = [];
  for (const voice of speech) {
    const words = letters(voice.text);
    const candidates = visual.filter(cue => cue.end > voice.start && cue.start < voice.end + 3);
    let cursor = 0;
    let matched = false;
    for (const cue of candidates) {
      const chars = letters(cue.text);
      const offset = matchLine(words, chars, cursor);
      if (offset === undefined) continue;
      const span = voice.end - voice.start;
      const start = voice.start + span * offset / words.length;
      if (Math.abs(cue.start - start) > 3) continue;
      cursor = offset + chars.length;
      cue.start = start;
      cue.end = Math.max(start + .05, voice.start + span * cursor / words.length);
      matched = true;
    }
    if (!matched && !candidates.some(cue => cue.start < voice.end && cue.end > voice.start)) extra.push(voice);
  }
  const result = [...visual, ...extra].sort((a, b) => a.start - b.start);
  return result.flatMap((cue, index) => {
    const end = Math.min(cue.end, result[index + 1]?.start ?? Infinity);
    return end > cue.start ? [{ ...cue, end }] : [];
  });
}
