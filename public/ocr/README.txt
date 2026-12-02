Files the Hevy screenshot reader loads from the app itself (never a CDN), so reading works offline.

worker.min.js                    tesseract.js 7.0.0, dist/worker.min.js (Apache-2.0)
tesseract-core-lstm.wasm.js      tesseract.js-core, LSTM-only build, WebAssembly inside (Apache-2.0)
tesseract-core-simd-lstm.wasm.js the same with SIMD, used when the phone supports it
eng.traineddata                  tessdata_fast English model, from github.com/tesseract-ocr/tessdata_fast (Apache-2.0)

Not precached by the service worker (vite.config.ts globIgnores); cached on first use under "ocr-v1".
To update: copy the first three from node_modules/tesseract.js(-core) after upgrading the package.
