# License And Third-Party Notices

Copyright (c) 2026 BaoBao666888 and contributors.

Original code contributed to this repository is licensed under
**GNU Affero General Public License, version 3.0 only (AGPL-3.0-only)**.
The complete license is in [LICENSE](LICENSE). Upstream code and dependencies
retain their own copyright and license. This notice does not relicense them.

## Included Or Adapted Components

| Component | Source | License |
| --- | --- | --- |
| Original Novel Downloader | [Dodying/UserJs](https://github.com/dodying/UserJs) | MIT. Copyright (c) 2017 Dodying |
| Simplified/Traditional conversion (`chs2cht.js`) | [hustlzp/jquery-s2t](https://github.com/hustlzp/jquery-s2t) | MIT. Copyright (c) 2013-2014 hustlzp |
| CryptoJS code used by decoder helpers | [brix/crypto-js](https://github.com/brix/crypto-js) | MIT. Jeff Mott and Evan Vosberg |
| Baidu LAC forward-pass compatibility port (`tools/TM_LAC_Analyzer.js`) | [baidu/lac](https://github.com/baidu/lac) | Apache-2.0. Copyright (c) 2018 Baidu, Inc. |
| BERT Mini Chinese NER ONNX model, revision `2e6990291be3ec0407ef0d559e8346893b8ff4e9` | [TomatoMTL model card](https://huggingface.co/TomatoMTL/bert-mini-finetuned-ner-chinese-onnx) | Apache-2.0 as declared by the publisher |
| Fine-tuned model underlying the BERT ONNX conversion | [IcyKallen model card](https://huggingface.co/IcyKallen/bert-mini-finetuned-ner-chinese) | Apache-2.0 as declared by the publisher |
| Transformers.js 3.8.1 | [Hugging Face Transformers.js](https://github.com/huggingface/transformers.js) | Apache-2.0 |
| eSearch OCR bundled in TM Extension Helper | [xushengfeng/eSearch-OCR](https://github.com/xushengfeng/eSearch-OCR) | Apache-2.0 |
| PaddleOCR Chinese/English model archive `assets/ch.zip` | [eSearch OCR model releases](https://github.com/xushengfeng/eSearch-OCR/releases/tag/4.0.0), [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) | Apache-2.0. Copyright (c) 2016 PaddlePaddle Authors |
| ONNX Runtime Web 1.18.0 bundled in TM Extension Helper | [Microsoft ONNX Runtime](https://github.com/microsoft/onnxruntime) | MIT. Copyright (c) Microsoft Corporation |
| JSZip 3.10.1 and its bundled Pako dependency | [Stuk/jszip](https://github.com/Stuk/jszip), [nodeca/pako](https://github.com/nodeca/pako) | MIT option used for JSZip, MIT for Pako |
| Marked 18.3.0, used by the Novel Studio news and forum reader | [MarkedJS](https://github.com/markedjs/marked/blob/v18.3.0/LICENSE) | MIT. Copyright (c) 2018+ MarkedJS and (c) 2011–2018 Christopher Jeffrey. See the bundled Marked notice. |
| Noto Sans and Noto Serif Latin and Vietnamese subsets used by Novel Studio | [Noto project](https://github.com/notofonts), [bundled license](rename_chapters/desktop/public/fonts/LICENSE.txt) | SIL Open Font License 1.1 |
Novel Studio uses [Tesseract 5.5.2](https://github.com/tesseract-ocr/tesseract/tree/5.5.2) (Apache-2.0) with [Leptonica 1.87.0](https://github.com/DanBloomberg/leptonica/tree/1.87.0) (BSD-2-Clause) in its native OCR library for Windows. The optional OCR language packs come from [tessdata_fast](https://github.com/tesseract-ocr/tessdata_fast/tree/87416418657359cb625c412a48b6e1d6d41c29bd) and [tessdata_best](https://github.com/tesseract-ocr/tessdata_best/tree/e12c65a915945e4c28e237a9b52bc4a8f39a0cec). [RustO's inference engine](https://github.com/byrizki/rusto-rs/releases/tag/v0.4.1) (`rusto-nn` 0.4.1, MIT option) runs [PP-OCRv5](https://www.paddleocr.ai/main/en/version3.x/module_usage/text_recognition.html) weights under Apache-2.0. The optional Japanese and Traditional Chinese PP-OCRv3 models are ONNX conversions published by [CnOCR](https://huggingface.co/breezedeus/cnocr-ppocr-japan_PP-OCRv3) and [RapidOCR](https://www.modelscope.cn/models/RapidAI/RapidOCR). See the OCR notices in the installer’s licenses directory.

Novel Studio also bundles [Be Vietnam Pro](https://github.com/bettergui/BeVietnamPro) and [Literata](https://github.com/googlefonts/literata). Their SIL OFL 1.1 notices are included beside the font files.

Full permissive license texts: [MIT notices](LICENSES/MIT-third-party.txt),
[Baidu LAC / Apache-2.0](LICENSES/Apache-2.0.txt).
The LAC implementation here is a JavaScript browser adaptation with Web Worker
execution, cancellation and model caching, not an unmodified Baidu distribution.

## External Dependencies And Data

Libraries loaded through userscript `@require` or downloaded at runtime retain
their upstream licenses, including fflate, Tesseract.js, ONNX Runtime Web,
html2canvas, Mammoth, JSZip and FileSaver where used. Preserve their license
notices when redistributing or bundling those dependencies.

BERT Mini's model and tokenizer files are downloaded separately, verified
against pinned checksums and cached on the device. Its ONNX weights are about
12.6 MB. The runtime and tokenizer add to the first-download size.
The base model card does not describe the training dataset in detail.
Apache-2.0 is the publisher's declared model license, not a claim about all
underlying training data.

HanLP is an optional experimental REST service, not a bundled model. It is for
testing and research only, and is not recommended for routine or production use.
The community API has usage restrictions and quotas separate from HanLP's
source-code license.
See the [official community API terms](https://bbs.hanlp.com/t/hanlp2-1-restful-api/53)
and [NER documentation](https://hanlp.hankcs.com/demos/ner.html).
No paid plan or shared API key is bundled with this repository.

The LAC model archive is downloaded separately from
[Darkrai9x/vbook-settings](https://github.com/Darkrai9x/vbook-settings).

TM Extension Helper's release ZIP includes its OCR runtime and model archive.
Large model/WASM files are not stored in Git. The source checkout contains
checksums and a restore/build tool for those release assets.
Keep this notice and the repository's license files when redistributing the
helper with those assets. Changes to the helper's message handling and image
decoding are repository contributions, not changes to the bundled OCR libraries
or model weights.

The repository license does not grant additional rights to third-party
models, dictionaries, fonts, images, website content, or downloaded novels.
All third-party materials retain their respective licenses and copyrights.
