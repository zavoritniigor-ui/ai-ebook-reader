ONNX Runtime Web 1.31.1 (MIT, LICENSE), from npm onnxruntime-web. Only the WebAssembly CPU build is kept:
ort.wasm.bundle.min.mjs (the API with its wasm loader built in) and ort-wasm-simd-threaded.wasm. Used by
js/scan-ocr-worker.mjs, which runs it single-threaded (the app is not cross-origin isolated). No eval/new Function:
the app's Content-Security-Policy allows only 'wasm-unsafe-eval'. SHA-256 of every file: SHA256SUMS.
Loaded only when the scanner recognises text.
