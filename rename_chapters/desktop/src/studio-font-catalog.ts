import { writable } from 'svelte/store';

export const optionalFonts = [
  {
    family: 'Be Vietnam Pro',
    weight: '400',
    url: 'https://raw.githubusercontent.com/bettergui/BeVietnamPro/804e62d81abbbcdcce5686069c69b41b8c245192/fonts/ttf/BeVietnamPro-Regular.ttf',
    sha256: 'cd1ef6e9d7db28ad5cdb88a65ccbe693870e60d340b791f349d248342b4fe4c3',
  },
  {
    family: 'Literata',
    weight: '200 900',
    url: 'https://raw.githubusercontent.com/googlefonts/literata/0c2761b727a1b3a7cffd313c37f0f5163dfc7a63/fonts/variable/Literata%5Bopsz%2Cwght%5D.ttf',
    sha256: 'b41138c9373112f32abb589cc22e8674b06ed4048b0c513be922bdd26f274440',
  },
] as const;

type Font = typeof optionalFonts[number];
const available = writable<ReadonlySet<string>>(new Set());
export const downloadedFonts = { subscribe: available.subscribe };
const maxBytes = 2 * 1024 * 1024;
const store = 'fonts';

let database: Promise<IDBDatabase> | undefined;
function openDatabase() {
  return database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('novel-studio-fonts', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(store);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { database = undefined; reject(request.error); };
  });
}

async function cachedBytes(font: Font, bytes?: ArrayBuffer): Promise<ArrayBuffer | undefined> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, bytes ? 'readwrite' : 'readonly');
    const fonts = transaction.objectStore(store);
    const task = bytes ? fonts.put(bytes, font.sha256) : fonts.get(font.sha256);
    transaction.oncomplete = () => resolve(bytes ? undefined : task.result);
    transaction.onabort = () => reject(transaction.error);
  });
}

async function loadFace(font: Font, bytes: ArrayBuffer) {
  if (!bytes.byteLength || bytes.byteLength > maxBytes) throw Error('Tệp phông vượt dung lượng cho phép.');
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
  if (hex !== font.sha256) throw Error('Tệp phông tải về chưa đúng. Hãy thử lại.');
  return new FontFace(font.family, bytes, { weight: font.weight }).load();
}

function activate(font: Font, face: FontFace) {
  document.fonts.add(face);
  available.update(list => new Set([...list, font.family]));
}

export async function restoreStudioFonts() {
  for (const font of optionalFonts) {
    try {
      const bytes = await cachedBytes(font);
      if (bytes) activate(font, await loadFace(font, bytes));
    } catch { /* Keep the fallback font available. */ }
  }
}

export async function downloadStudioFont(font: Font) {
  const response = await fetch(font.url, {
    credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok || !response.body) throw Error('Không tải được phông chữ. Hãy thử lại.');
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const item = await reader.read();
    if (item.done) break;
    length += item.value.byteLength;
    if (length > maxBytes) {
      await reader.cancel();
      throw Error('Tệp phông vượt dung lượng cho phép.');
    }
    chunks.push(item.value);
  }
  const bytes = new Uint8Array(length);
  let position = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, position);
    position += chunk.byteLength;
  }
  const face = await loadFace(font, bytes.buffer);
  await cachedBytes(font, bytes.buffer);
  activate(font, face);
}
