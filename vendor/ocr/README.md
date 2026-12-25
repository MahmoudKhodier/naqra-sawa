# Offline text recognition

These files are served locally when copying text from a saved image.
No remote worker, language data or external recognition API is required.

- [tesseract.js 6.0.1](https://www.npmjs.com/package/tesseract.js/v/6.0.1) – browser bundle and worker from dist, with accompanying license notices.
- [tesseract.js-core 6.0.0](https://www.npmjs.com/package/tesseract.js-core/v/6.0.0) – portable LSTM WebAssembly bundle.
- Arabic and English language data from [tessdata_fast](https://github.com/tesseract-ocr/tessdata_fast) (`ara.traineddata`, `eng.traineddata`, main branch; notes73 r2, owner's pick: about twice as fast and smaller than the 4.0.0_best_int files used before).

Apache License 2.0, see LICENSE and the bundled notices.
