use super::native::{Bounds, Image, Line, STOPPED, StripResult};
use rusto_nn::{Model, Session, Tensor, TensorLayout};
use std::{
    collections::HashMap,
    sync::{
        Arc, OnceLock,
        atomic::{AtomicBool, Ordering},
    },
};

const REC_HEIGHT: usize = 48;
const MIN_SCORE: f32 = 0.32;

pub(super) struct Engine {
    detector: Session<'static>,
    recognizer: Session<'static>,
    alphabet: &'static [String],
}

impl Engine {
    pub fn new(
        detector: Vec<u8>,
        recognizer: Vec<u8>,
        recognizer_id: &str,
    ) -> Result<Self, String> {
        let make_session = |bytes| {
            let model = Model::from_bytes(bytes).map_err(|err| err.to_string())?;
            Session::from_arc(Arc::new(model)).map_err(|err| err.to_string())
        };
        static CJK: OnceLock<Vec<String>> = OnceLock::new();
        static EXTRA: OnceLock<HashMap<String, Vec<String>>> = OnceLock::new();
        let extra = EXTRA.get_or_init(|| {
            serde_json::from_str(include_str!("paddle-ocr-extra.json"))
                .expect("embedded OCR alphabets")
        });
        let alphabet = extra.get(recognizer_id).unwrap_or_else(|| {
            CJK.get_or_init(|| {
                serde_json::from_str(include_str!("paddle-ocr-characters.json"))
                    .expect("embedded CJK alphabet")
            })
        });
        Ok(Self {
            detector: make_session(detector)?,
            recognizer: make_session(recognizer)?,
            alphabet,
        })
    }

    pub fn recognize(
        &self,
        image: &Image<'_>,
        cancel: &AtomicBool,
        progress: &impl Fn(f64),
    ) -> Result<StripResult, String> {
        check(cancel)?;
        let boxes = self.detect(image)?;
        check(cancel)?;
        progress(0.35);
        let mut items: Vec<_> = boxes.into_iter().map(Crop::new).collect();
        items.sort_by_key(|item| item.width);
        let mut lines = Vec::with_capacity(items.len());
        let mut processed = 0;
        while processed < items.len() {
            check(cancel)?;
            let remaining = &items[processed..];
            let batch = batch_len(remaining);
            lines.extend(self.read_batch(image, &remaining[..batch])?);
            processed += batch;
            progress(0.35 + 0.65 * processed as f64 / items.len() as f64);
        }
        Ok(StripResult {
            text: String::new(),
            lines,
        })
    }

    fn detect(&self, image: &Image<'_>) -> Result<Vec<Bounds>, String> {
        let scale = (960.0 / image.width.max(image.height) as f32).min(1.0);
        let size = |side| ((side as f32 * scale / 32.0).round() as usize).max(1) * 32;
        let width = size(image.width);
        let height = size(image.height);
        let mut planar = vec![0.0; 3 * width * height];
        resize_planar(
            image,
            image.bounds(),
            (width, height),
            width,
            false,
            true,
            &mut planar,
        );
        let heatmap = infer(&self.detector, planar, [1, 3, height, width])?;
        let scores = heatmap
            .as_floats()
            .filter(|data| data.len() == width * height)
            .ok_or("Kích thước vùng chữ không hợp lệ.")?;
        Ok(boxes_from_scores(scores, width, height, image))
    }

    fn read_batch(&self, image: &Image<'_>, batch: &[Crop]) -> Result<Vec<Line>, String> {
        let width = batch.last().unwrap().width.next_multiple_of(8);
        let stride = 3 * width * REC_HEIGHT;
        let mut planar = vec![1.0 / 255.0; batch.len() * stride];
        for (item, output) in batch.iter().zip(planar.chunks_exact_mut(stride)) {
            resize_planar(
                image,
                item.rect,
                (width, REC_HEIGHT),
                item.width,
                item.vertical,
                false,
                output,
            );
        }
        let result = infer(
            &self.recognizer,
            planar,
            [batch.len(), 3, REC_HEIGHT, width],
        )?;
        let &[count, steps, classes] = result.shape() else {
            return Err("Kết quả nhận chữ không hợp lệ.".into());
        };
        if count != batch.len() || classes != self.alphabet.len() || steps == 0 {
            return Err("Bảng chữ OCR không khớp model.".into());
        }
        let data = result
            .as_floats()
            .filter(|values| values.len() == count * steps * classes)
            .ok_or("Kết quả nhận chữ không hợp lệ.")?;
        Ok(batch
            .iter()
            .zip(data.chunks_exact(steps * classes))
            .filter_map(|(item, crop)| {
                let used = (steps * item.width)
                    .div_ceil(width)
                    .saturating_add(1)
                    .min(steps);
                decode_ctc(&crop[..used * classes], self.alphabet)
                    .map(|text| Line::new(item.rect, text, image, None))
            })
            .collect())
    }
}

fn check(cancel: &AtomicBool) -> Result<(), String> {
    if cancel.load(Ordering::Relaxed) {
        Err(STOPPED.into())
    } else {
        Ok(())
    }
}

fn infer(session: &Session<'_>, samples: Vec<f32>, shape: [usize; 4]) -> Result<Tensor, String> {
    let input = Tensor::from_data(&shape, samples, TensorLayout::NCHW);
    session
        .run_single(&input)
        .map_err(|err| format!("Không nhận được chữ với PaddleOCR. {err}"))
}

struct Crop {
    rect: Bounds,
    vertical: bool,
    width: usize,
}

impl Crop {
    fn new(rect: Bounds) -> Self {
        let vertical = rect.height * 10 > rect.width * 17;
        let (width, height) = if vertical {
            (rect.height, rect.width)
        } else {
            (rect.width, rect.height)
        };
        Self {
            rect,
            vertical,
            width: (REC_HEIGHT * width).div_ceil(height).clamp(12, 2048),
        }
    }
}

fn batch_len(items: &[Crop]) -> usize {
    let limit = (items[0].width * 155 / 100).max(320);
    let mut len = 1;
    for item in items.iter().take(6).skip(1) {
        if item.width > limit || item.width * (len + 1) > 2700 {
            break;
        }
        len += 1;
    }
    len
}

fn decode_ctc(data: &[f32], alphabet: &[String]) -> Option<String> {
    let mut text = String::new();
    let mut previous = 0;
    let mut sum = 0.0;
    let mut chars = 0;
    for row in data.chunks_exact(alphabet.len()) {
        let mut best = 0;
        for index in 1..row.len() {
            if row[index] > row[best] {
                best = index;
            }
        }
        if best != 0 && best != previous {
            text.push_str(&alphabet[best]);
            sum += row[best];
            chars += 1;
        }
        previous = best;
    }
    let text = text.trim();
    (!text.is_empty() && sum >= 0.43 * chars as f32).then(|| text.to_owned())
}

fn axis(source: usize, target: usize) -> Vec<(usize, usize, f32)> {
    let scale = source as f32 / target as f32;
    (0..target)
        .map(|index| {
            let at = ((index as f32 + 0.5) * scale - 0.5).clamp(0.0, (source - 1) as f32);
            let low = at as usize;
            (low, (low + 1).min(source - 1), at - low as f32)
        })
        .collect()
}

fn resize_planar(
    image: &Image<'_>,
    rect: Bounds,
    size: (usize, usize),
    paint_width: usize,
    vertical: bool,
    detector: bool,
    buffer: &mut [f32],
) {
    let (width, height) = size;
    let normal_mean = if detector {
        [0.485, 0.456, 0.406]
    } else {
        [0.5; 3]
    };
    let normal_std = if detector {
        [0.229, 0.224, 0.225]
    } else {
        [0.5; 3]
    };
    let xs = axis(if vertical { rect.height } else { rect.width }, paint_width);
    let ys = axis(if vertical { rect.width } else { rect.height }, height);
    let plane = width * height;
    let pitch = image.width * 4;
    for (ty, &(y0, y1, dy)) in ys.iter().enumerate() {
        for (tx, &(x0, x1, dx)) in xs.iter().enumerate() {
            let offset = |x, y| {
                let (col, row) = if vertical {
                    (rect.width - 1 - y, x)
                } else {
                    (x, y)
                };
                (rect.y + row) * pitch + (rect.x + col) * 4
            };
            let corners = [
                offset(x0, y0),
                offset(x1, y0),
                offset(x0, y1),
                offset(x1, y1),
            ];
            for channel in 0..3 {
                let [a, b, c, d] = corners.map(|at| f32::from(image.pixels[at + 2 - channel]));
                let top = a + (b - a) * dx;
                let bottom = c + (d - c) * dx;
                let value = (top + (bottom - top) * dy).round() / 255.0;
                buffer[channel * plane + ty * width + tx] =
                    (value - normal_mean[channel]) / normal_std[channel];
            }
        }
    }
}

fn boxes_from_scores(
    scores: &[f32],
    width: usize,
    height: usize,
    image: &Image<'_>,
) -> Vec<Bounds> {
    let mut visited = vec![false; scores.len()];
    let mut queue = Vec::new();
    let mut boxes = Vec::new();
    for seed in 0..scores.len() {
        if visited[seed] || scores[seed] < MIN_SCORE {
            continue;
        }
        let (mut left, mut right, mut top, mut bottom) = (width, 0, height, 0);
        let mut total = 0.0;
        visited[seed] = true;
        queue.clear();
        queue.push(seed);
        let mut head = 0;
        while head < queue.len() {
            let cursor = queue[head];
            head += 1;
            let x = cursor % width;
            let y = cursor / width;
            left = left.min(x);
            right = right.max(x);
            top = top.min(y);
            bottom = bottom.max(y);
            total += scores[cursor];
            let mut visit = |next: usize| {
                if !visited[next] && scores[next] >= MIN_SCORE {
                    visited[next] = true;
                    queue.push(next);
                }
            };
            if x != 0 {
                visit(cursor - 1);
            }
            if x + 1 < width {
                visit(cursor + 1);
            }
            if y != 0 {
                visit(cursor - width);
            }
            if y + 1 < height {
                visit(cursor + width);
            }
        }
        let shortest = (right - left + 1).min(bottom - top + 1);
        if queue.len() < 10 || shortest < 3 || total / (queue.len() as f32) < 0.53 {
            continue;
        }
        let pad = (shortest as f32 * 0.65).max(2.0);
        let sx = image.width as f32 / width as f32;
        let sy = image.height as f32 / height as f32;
        let x = ((left as f32 - pad) * sx).floor().max(0.0) as usize;
        let y = ((top as f32 - pad) * sy).floor().max(0.0) as usize;
        let right = (((right + 1) as f32 + pad) * sx).ceil() as usize;
        let bottom = (((bottom + 1) as f32 + pad) * sy).ceil() as usize;
        boxes.push(Bounds {
            x,
            y,
            width: right.min(image.width) - x,
            height: bottom.min(image.height) - y,
        });
        if boxes.len() == 160 {
            break;
        }
    }
    boxes
}
