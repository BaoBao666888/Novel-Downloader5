// Classic, same-origin worker. Each job owns a single CPU engine and one image strip.
let core;
let api;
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
      api.SetPageSegMode(data.comic ? 11 : 3);
      self.postMessage({ ready: true });
      return;
    }
    const image = data.image;
    const canvas = new OffscreenCanvas(image.width, image.height);
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, image.width, image.height);
    ctx.drawImage(image, 0, 0);
    image.close();
    const png = await canvas.convertToBlob({ type: 'image/png' });
    core.FS.writeFile('/input', new Uint8Array(await png.arrayBuffer()));
    if (api.SetImageFile(1, 0) !== 0) throw Error('Không mở được ảnh.');
    core.FS.unlink('/input');
    if (api.Recognize(null) !== 0) throw Error('Không nhận diện được ảnh.');
    self.postMessage({ text: api.GetUTF8Text().trim() });
    api.Clear();
  } catch (error) { self.postMessage({ error: String(error) }); }
};
