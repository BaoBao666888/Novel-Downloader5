import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm';
import runtime from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import loader from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url';
import cjkAlphabet from './paddle-ocr-characters.json';
import extraAlphabets from './paddle-ocr-extra.json';
import type { OcrLine } from './ocr-layout';

env.wasm.numThreads = 1;
env.wasm.wasmPaths = { wasm: new URL(runtime, self.location.href).href, mjs: new URL(loader, self.location.href).href };
env.logLevel = 'error';
type Box = { x: number; y: number; width: number; height: number };
let detector: InferenceSession, recognizer: InferenceSession;
let alphabet: string[] = cjkAlphabet;
let recognitionHeight = 48;

function context(width: number, height: number) {
  return new OffscreenCanvas(width, height).getContext('2d', { alpha: false, willReadFrequently: true })!;
}

function pixels(ctx: OffscreenCanvasRenderingContext2D, buffer: Float32Array, offset: number, detection: boolean) {
  const { width, height } = ctx.canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  const plane = width * height;
  const mean = detection ? [.485, .456, .406] : [.5, .5, .5];
  const std = detection ? [.229, .224, .225] : [.5, .5, .5];
  for (let c = 0; c < 3; c++) for (let i = 0; i < plane; i++) {
    buffer[offset + c * plane + i] = (data[i * 4 + 2 - c] / 255 - mean[c]) / std[c];
  }
}

async function run(session: InferenceSession, data: Float32Array, shape: number[]) {
  const input = new Tensor('float32', data, shape);
  try {
    const output = await session.run({ [session.inputNames[0]]: input });
    return output[session.outputNames[0]];
  } finally { input.dispose(); }
}

// Extract the probability-map components before cropping from the original resolution.
async function detect(source: OffscreenCanvas): Promise<Box[]> {
  const scale = Math.min(1, 960 / Math.max(source.width, source.height));
  const width = Math.max(32, Math.round(source.width * scale / 32) * 32);
  const height = Math.max(32, Math.round(source.height * scale / 32) * 32);
  const resized = context(width, height);
  resized.drawImage(source, 0, 0, width, height);
  const input = new Float32Array(width * height * 3);
  pixels(resized, input, 0, true);
  const output = await run(detector, input, [1, 3, height, width]);
  try {
    const score = output.data as Float32Array;
    const visited = new Uint8Array(width * height);
    const queue = new Int32Array(visited.length);
    const boxes: Box[] = [];
    for (let index = 0; index < visited.length && boxes.length < 160; index++) {
      if (visited[index] || score[index] < .32) continue;
      let left = width, right = 0, top = height, bottom = 0, area = 0, total = 0, end = 0;
      const push = (at: number) => {
        if (!visited[at] && score[at] >= .32) { visited[at] = 1; queue[end++] = at; }
      };
      push(index);
      for (let head = 0; head < end; head++) {
        const cursor = queue[head];
        const x = cursor % width, y = (cursor - x) / width;
        left = Math.min(left, x); right = Math.max(right, x);
        top = Math.min(top, y); bottom = Math.max(bottom, y);
        area++; total += score[cursor];
        if (x) push(cursor - 1);
        if (x + 1 < width) push(cursor + 1);
        if (y) push(cursor - width);
        if (y + 1 < height) push(cursor + width);
      }
      const boxWidth = right - left + 1, boxHeight = bottom - top + 1;
      if (area < 10 || Math.min(boxWidth, boxHeight) < 3 || total / area < .53) continue;
      const pad = Math.max(2, Math.min(boxWidth, boxHeight) * .65);
      const x = Math.max(0, Math.floor((left - pad) * source.width / width));
      const y = Math.max(0, Math.floor((top - pad) * source.height / height));
      boxes.push({ x, y,
        width: Math.min(source.width, Math.ceil((right + 1 + pad) * source.width / width)) - x,
        height: Math.min(source.height, Math.ceil((bottom + 1 + pad) * source.height / height)) - y,
      });
    }
    return boxes;
  } finally { output.dispose(); }
}

function background(ctx: OffscreenCanvasRenderingContext2D, box: Box) {
  const inset = Math.min(3, box.width / 4, box.height / 4);
  const positions = [[box.x+inset,box.y+inset], [box.x+box.width-inset,box.y+inset],
    [box.x+inset,box.y+box.height-inset], [box.x+box.width-inset,box.y+box.height-inset]];
  const colors = positions.map(([x,y]) => ctx.getImageData(x,y,1,1).data);
  return '#' + [0,1,2].map(channel => {
    const values = colors.map(color => color[channel]).sort((a,b) => a-b);
    return Math.round((values[1]+values[2])/2).toString(16).padStart(2,'0');
  }).join('');
}

async function recognize(source: OffscreenCanvasRenderingContext2D, boxes: Box[]): Promise<OcrLine[]> {
  const items = boxes.map(box => {
    const vertical = box.height > box.width * 1.7;
    // The recognizer sees similarly sized crops together. Limit the logits buffer for long lines.
    const ratio = vertical ? box.height / box.width : box.width / box.height;
    return { box, vertical, width: Math.min(2048, Math.max(12, Math.ceil(recognitionHeight * ratio))) };
  }).sort((a,b) => a.width - b.width);
  const lines: OcrLine[] = [];
  for (let at = 0; at < items.length;) {
    const batch = items.slice(at, at + 6).filter(item => item.width <= Math.max(320, items[at].width * 1.55));
    while (batch.length > 1 && batch.at(-1)!.width * batch.length > 2700) batch.pop();
    const width = Math.ceil(batch.at(-1)!.width / 8) * 8;
    const stride = width * recognitionHeight * 3;
    const input = new Float32Array(batch.length * stride);
    const crop = context(width, recognitionHeight);
    for (const [i, { box, vertical, width: lineWidth }] of batch.entries()) {
      crop.setTransform(1, 0, 0, 1, 0, 0);
      crop.fillStyle = '#808080';
      crop.fillRect(0, 0, width, recognitionHeight);
      if (vertical) { crop.translate(0, recognitionHeight); crop.rotate(-Math.PI / 2); }
      crop.drawImage(source.canvas, box.x, box.y, box.width, box.height, 0, 0,
        vertical ? recognitionHeight : lineWidth, vertical ? lineWidth : recognitionHeight);
      pixels(crop, input, i * stride, false);
    }
    const output = await run(recognizer, input, [batch.length, 3, recognitionHeight, width]);
    try {
      const [, steps, classes] = output.dims;
      if (classes !== alphabet.length) throw Error('Bảng chữ OCR không khớp model.');
      const logits = output.data as Float32Array;
      for (const [i, { box, width: itemWidth }] of batch.entries()) {
        let text = '', previous = 0, confidence = 0, chars = 0;
        for (let t = 0; t < Math.min(steps, Math.ceil(steps * itemWidth / width) + 1); t++) {
          const from = (i * steps + t) * classes;
          let best = 0;
          for (let c = 1; c < classes; c++) if (logits[from + c] > logits[from + best]) best = c;
          if (best && best !== previous) {
            text += alphabet[best];
            confidence += logits[from + best]; chars++;
          }
          previous = best;
        }
        if (text.trim() && confidence / chars >= .43) lines.push({ ...box, text: text.trim(), background: background(source, box) });
      }
    } finally { output.dispose(); }
    at += batch.length;
    self.postMessage({ progress: .35 + .65 * at / items.length });
  }
  return lines;
}

self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'init') {
      const options: InferenceSession.SessionOptions = { executionProviders: ['wasm'], graphOptimizationLevel: 'all', logSeverityLevel: 3 };
      detector = await InferenceSession.create(data.detector, options);
      recognizer = await InferenceSession.create(data.recognizer, options);
      alphabet = (extraAlphabets as Record<string, string[]>)[data.recognizerId] ?? cjkAlphabet;
      const input = recognizer.inputMetadata[0];
      const height = input.isTensor ? input.shape[2] : undefined;
      recognitionHeight = typeof height === 'number' ? height : 48;
      self.postMessage({ ready: true });
      return;
    }
    const ctx = context(data.width, data.height);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, data.width, data.height);
    for (const { image, y } of data.parts) { ctx.drawImage(image, 0, y); image.close(); }
    const boxes = await detect(ctx.canvas);
    self.postMessage({ progress: .35 });
    self.postMessage({ lines: await recognize(ctx, boxes) });
  } catch (error) { self.postMessage({ error: String(error) }); }
};
