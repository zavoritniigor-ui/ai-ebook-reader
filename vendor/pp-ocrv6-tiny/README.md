PP-OCRv6 tiny text detection + recognition (PaddleOCR 3.7.0, Apache-2.0, LICENSE), the official ONNX exports:
paddle-model-ecology.bj.bcebos.com/paddlex/official_inference_model/paddle3.0.0/PP-OCRv6_tiny_{det,rec}_onnx_infer.tar
→ det.onnx / rec.onnx (each archive's inference.onnx). config.json = the settings js/scan-ocr-worker.mjs needs from the
archives' inference.yml (DB post-processing thresholds, normalisation, recognition input shape, character dictionary
with a space appended, as PaddleX CTCLabelDecode does) plus the source URLs. One model for 50 languages: Latin script,
Chinese, Japanese — no Cyrillic (Ukrainian stays with Tesseract). SHA-256 of every file: SHA256SUMS.
