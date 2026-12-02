// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
//
// Розпізнавання тексту сканера на пристрої: PP-OCRv6 tiny (vendor/pp-ocrv6-tiny) у ONNX Runtime Web (vendor/onnxruntime-web-1.31.1).
// Окремий модульний Worker (js/scanner.js → scanPaddleWorker), щоб 5–20 с роботи на сторінку не морозили інтерфейс.
//
// Чому не PaddleOCR.js: його OpenCV.js під час завантаження виконує рядки як код (new Function/eval), а CSP застосунку
// (_headers: script-src без 'unsafe-eval') це забороняє. Тут той самий конвеєр без OpenCV — повторює PaddleOCR.js 0.4.2 /
// PaddleX: DetResizeForTest → DB-постобробка (поріг, мінімальний обертовий прямокутник, box score, unclip) → вирізання
// рядка → CTC. Плюс те, чого PaddleOCR.js не віддає: межі кожного слова з колонок CTC — так само, як сервер
// (server/ocr: return_word_box, PaddleX cal_ocr_word_box). Виміряно 2026-11-28 на 24 сторінках підручників: дотик у
// правильне слово на фото 89 % проти 61 % у Tesseract.
import * as ort from '../vendor/onnxruntime-web-1.31.1/ort.wasm.bundle.min.mjs';

const ORT_DIR = new URL('../vendor/onnxruntime-web-1.31.1/', import.meta.url).href;
const MODEL_DIR = new URL('../vendor/pp-ocrv6-tiny/', import.meta.url).href;
const DET_LIMIT = 2200, DET_MAX = 4000, MIN_SIDE = 3, REC_BATCH = 6, MAX_REC_W = 3200;
const REC_NORM = 1 / 127.5;

// Рушій (ORT wasm, 15 МБ) і моделі (6 МБ) зберігаються на телефоні один раз — в окремому кеші, який service worker
// не чистить (там лише ai-reader-shell-*). Раніше вони лежали тільки у звичайному кеші браузера з «перевіряй щоразу»:
// без мережі розпізнавання не починалося, а на телефоні з малою пам'яттю файли зникали й завантажувались знову
// (власник, 2026-12-02: «чому рушій не завантажити один раз і назавжди»). Збережена копія береться одразу; якщо мережа
// є, фоном коротко питаємо сервер (ETag / Last-Modified), чи файл не змінився, і нова версія замінює стару наступного разу.
const OCR_CACHE = 'reader-scan-ocr';
let engineFrom = '';
async function storedResponse(url, used) {
    used.add(url);
    let cache = null;
    try { cache = await caches.open(OCR_CACHE); } catch (e) { cache = null; }
    const hit = cache ? await cache.match(url).catch(() => null) : null;
    if (hit) { refreshStored(cache, url, hit); return { res: hit, cached: true }; }
    const res = await fetch(url);
    if (!res.ok) throw new Error('model ' + url.split('/').pop() + ' ' + res.status);
    if (cache) { try { await cache.put(url, res.clone()); } catch (e) { /* немає місця — працюємо з мережевою копією */ } }
    return { res, cached: false };
}
async function refreshStored(cache, url, hit) {
    const etag = hit.headers.get('etag'), modified = hit.headers.get('last-modified');
    if (!etag && !modified) return;
    try {
        const res = await fetch(url, { cache: 'no-store', headers: etag ? { 'If-None-Match': etag } : { 'If-Modified-Since': modified } });
        if (res.status === 200) await cache.put(url, res);
    } catch (e) { /* без мережі — лишається збережена копія */ }
}
async function dropUnused(used) {   // старий рушій після оновлення (інша папка версії) звільняє місце
    try { const cache = await caches.open(OCR_CACHE); for (const req of await cache.keys()) if (!used.has(req.url)) await cache.delete(req); } catch (e) {}
}

let engine = null;
async function load() {
    if (!engine) engine = (async () => {
        // Лише шлях до .wasm: завантажувач (.mjs) уже вбудований у ort.wasm.bundle.min.mjs, а рядок-префікс змусив би
        // ORT шукати окремий ort-wasm-simd-threaded.mjs.
        const used = new Set(), from = [];
        const bytes = async url => {
            const { res, cached } = await storedResponse(url, used); from.push(cached);
            return url.endsWith('.json') ? res.json() : new Uint8Array(await res.arrayBuffer());
        };
        ort.env.wasm.wasmPaths = { wasm: ORT_DIR + 'ort-wasm-simd-threaded.wasm' };
        ort.env.wasm.wasmBinary = await bytes(ORT_DIR + 'ort-wasm-simd-threaded.wasm');   // зі збереженої копії, не з мережі
        ort.env.wasm.numThreads = 1;          // сторінка не cross-origin isolated: SharedArrayBuffer недоступний
        ort.env.wasm.proxy = false;           // ми вже у Worker
        const [config, det, rec] = await Promise.all([bytes(MODEL_DIR + 'config.json'), bytes(MODEL_DIR + 'det.onnx'), bytes(MODEL_DIR + 'rec.onnx')]);
        engineFrom = from.every(Boolean) ? 'stored' : from.some(Boolean) ? 'partly stored' : 'downloaded';
        dropUnused(used);
        const opts = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
        return { config, det: await ort.InferenceSession.create(det, opts), rec: await ort.InferenceSession.create(rec, opts) };
    })().catch(e => { engine = null; throw e; });
    return engine;
}

// ---------- детекція ----------
function canvasOf(w, h) { const c = new OffscreenCanvas(w, h); return [c, c.getContext('2d', { willReadFrequently: true })]; }

function detInput(bitmap, config) {
    const srcW = bitmap.width, srcH = bitmap.height;
    const scale = Math.max(srcW, srcH) > DET_LIMIT ? DET_LIMIT / Math.max(srcW, srcH) : 1;
    let w = Math.max(32, Math.round(srcW * scale / 32) * 32), h = Math.max(32, Math.round(srcH * scale / 32) * 32);
    if (Math.max(w, h) > DET_MAX) { const k = DET_MAX / Math.max(w, h); w = Math.max(32, Math.floor(w * k)); h = Math.max(32, Math.floor(h * k)); }
    w = Math.max(32, Math.round(Math.min(w, DET_MAX) / 32) * 32); h = Math.max(32, Math.round(Math.min(h, DET_MAX) / 32) * 32);
    const [c, ctx] = canvasOf(w, h);
    ctx.imageSmoothingQuality = 'high'; ctx.drawImage(bitmap, 0, 0, w, h);
    const px = ctx.getImageData(0, 0, w, h).data, hw = w * h, data = new Float32Array(3 * hw);
    const { mean, std } = config.det;
    for (let i = 0; i < hw; i++) {         // модель навчена на BGR: канал 0 — синій
        const p = i * 4;
        data[i] = (px[p + 2] / 255 - mean[0]) / std[0];
        data[i + hw] = (px[p + 1] / 255 - mean[1]) / std[1];
        data[i + 2 * hw] = (px[p] / 255 - mean[2]) / std[2];
    }
    c.width = c.height = 0;
    return { tensor: new ort.Tensor('float32', data, [1, 3, h, w]), w, h, srcW, srcH };
}

// Опукла оболонка (монотонний ланцюг).
function hull(points) {
    const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (p.length < 3) return p;
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lower = [], upper = [];
    for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
    for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
    upper.pop(); lower.pop();
    return lower.concat(upper);
}
// Мінімальний за площею обертовий прямокутник (як cv.minAreaRect): одна зі сторін лежить на ребрі оболонки.
function minAreaRect(points) {
    const h = hull(points);
    if (h.length < 3) {
        const xs = points.map(q => q[0]), ys = points.map(q => q[1]);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    }
    let best = null;
    for (let i = 0; i < h.length; i++) {
        const a = h[i], b = h[(i + 1) % h.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (!len) continue;
        const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
        let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
        for (const q of h) {
            const u = q[0] * ux + q[1] * uy, v = -q[0] * uy + q[1] * ux;
            if (u < minU) minU = u; if (u > maxU) maxU = u; if (v < minV) minV = v; if (v > maxV) maxV = v;
        }
        const area = (maxU - minU) * (maxV - minV);
        if (!best || area < best.area) best = { area, ux, uy, minU, maxU, minV, maxV };
    }
    const { ux, uy, minU, maxU, minV, maxV } = best;
    const pt = (u, v) => [u * ux - v * uy, u * uy + v * ux];
    return [pt(minU, minV), pt(maxU, minV), pt(maxU, maxV), pt(minU, maxV)];
}
// Порядок кутів: верхній лівий, верхній правий, нижній правий, нижній лівий (orderQuad з PaddleOCR.js).
function orderQuad(pts) {
    const p = pts.slice().sort((a, b) => a[0] - b[0]);
    const [a, d] = p[1][1] > p[0][1] ? [0, 1] : [1, 0];
    const [b, c] = p[3][1] > p[2][1] ? [2, 3] : [3, 2];
    return [p[a], p[b], p[c], p[d]];
}
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
function miniBox(points) { const box = orderQuad(minAreaRect(points)); return { box, side: Math.min(dist(box[0], box[1]), dist(box[1], box[2])) }; }

// Середня ймовірність тексту всередині опуклого чотирикутника (boxScoreFast).
function boxScore(pred, w, h, box) {
    const q = box.map(p => [Math.trunc(p[0]), Math.trunc(p[1])]);
    const xs = q.map(p => p[0]), ys = q.map(p => p[1]);
    const x0 = Math.max(0, Math.min(...xs)), x1 = Math.min(w - 1, Math.max(...xs));
    const y0 = Math.max(0, Math.min(...ys)), y1 = Math.min(h - 1, Math.max(...ys));
    let sign = 0;
    for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4]; const s = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (s) { sign = Math.sign(s); break; } }
    let sum = 0, n = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        let inside = true;
        for (let i = 0; i < 4 && inside; i++) { const a = q[i], b = q[(i + 1) % 4]; const s = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]); if (s * sign < 0) inside = false; }
        if (inside) { sum += pred[y * w + x]; n++; }
    }
    return n ? sum / n : 0;
}
// unclip: Clipper розширює прямокутник на d = площа·ratio/периметр із заокругленими кутами; мінімальний прямокутник
// такої фігури — той самий прямокутник, ширший на d з кожного боку.
function unclipRect(box, ratio) {
    const w = dist(box[0], box[1]), h = dist(box[1], box[2]);
    if (!w || !h) return null;
    const d = (w * h) * ratio / (2 * (w + h));
    const ux = (box[1][0] - box[0][0]) / w, uy = (box[1][1] - box[0][1]) / w, vx = (box[3][0] - box[0][0]) / h, vy = (box[3][1] - box[0][1]) / h;
    const cx = (box[0][0] + box[2][0]) / 2, cy = (box[0][1] + box[2][1]) / 2, hw = w / 2 + d, hh = h / 2 + d;
    return [[cx - ux * hw - vx * hh, cy - uy * hw - vy * hh], [cx + ux * hw - vx * hh, cy + uy * hw - vy * hh],
            [cx + ux * hw + vx * hh, cy + uy * hw + vy * hh], [cx - ux * hw + vx * hh, cy - uy * hw + vy * hh]];
}

function detBoxes(pred, w, h, meta, cfg) {
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < mask.length; i++) mask[i] = pred[i] > cfg.thresh ? 1 : 0;
    const label = new Int32Array(w * h), stack = new Int32Array(w * h), boxes = [];
    let next = 0, candidates = 0;
    for (let s = 0; s < mask.length && candidates < cfg.maxCandidates; s++) {
        if (!mask[s] || label[s]) continue;
        const id = ++next, border = [];
        let top = 0; stack[top++] = s; label[s] = id;
        while (top) {                       // 8-зв'язність, як у cv.findContours
            const i = stack[--top], x = i % w, y = (i - x) / w;
            let edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                if (!dx && !dy) continue;
                const nx = x + dx, ny = y + dy;
                if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
                const j = ny * w + nx;
                if (!mask[j]) { if (!dx || !dy) edge = true; continue; }
                if (!label[j]) { label[j] = id; stack[top++] = j; }
            }
            if (edge) border.push([x, y]);
        }
        candidates++;
        if (border.length < 4) continue;
        const mini = miniBox(border);
        if (mini.side < MIN_SIDE) continue;
        const score = boxScore(pred, w, h, mini.box);
        if (score < cfg.boxThresh) continue;
        const expanded = unclipRect(mini.box, cfg.unclipRatio);
        if (!expanded) continue;
        const big = miniBox(expanded);
        if (big.side < MIN_SIDE + 2) continue;
        const poly = big.box.map(p => [Math.min(meta.srcW, Math.max(0, Math.round(p[0] * meta.srcW / w))),
                                       Math.min(meta.srcH, Math.max(0, Math.round(p[1] * meta.srcH / h)))]);
        boxes.push({ poly, score });
    }
    boxes.sort((a, b) => a.poly[0][1] - b.poly[0][1] || a.poly[0][0] - b.poly[0][0]);
    for (let i = 0; i < boxes.length - 1; i++) for (let j = i; j >= 0; j--) {
        if (Math.abs(boxes[j + 1].poly[0][1] - boxes[j].poly[0][1]) < 10 && boxes[j + 1].poly[0][0] < boxes[j].poly[0][0]) {
            const t = boxes[j]; boxes[j] = boxes[j + 1]; boxes[j + 1] = t;
        } else break;
    }
    return boxes;
}

// ---------- розпізнавання ----------
// Рядок вирізається прямо в потрібний розмір 48 px заввишки: афінне перетворення чотирикутника рамки на прямокутник.
function recSample(bitmap, poly, targetH, baseW) {
    const box = miniBox(poly).box;
    const cropW = Math.max(1, Math.floor(Math.max(dist(box[0], box[1]), dist(box[3], box[2]))));
    const cropH = Math.max(1, Math.floor(Math.max(dist(box[0], box[3]), dist(box[1], box[2]))));
    let o = box[0], ex = [box[1][0] - box[0][0], box[1][1] - box[0][1]], ey = [box[3][0] - box[0][0], box[3][1] - box[0][1]];
    let cw = cropW, ch = cropH, vertical = false;
    if (cropH / cropW >= 1.5) {             // вертикальний рядок: поворот на 90° проти годинникової, як у PaddleOCR
        vertical = true; o = box[1]; ex = [box[2][0] - box[1][0], box[2][1] - box[1][1]]; ey = [box[0][0] - box[1][0], box[0][1] - box[1][1]];
        cw = cropH; ch = cropW;
    }
    const ratio = cw / ch;
    const recW = Math.min(MAX_REC_W, Math.max(1, Math.trunc(targetH * Math.max(baseW / targetH, ratio))));
    const width = Math.max(1, Math.min(recW, Math.ceil(targetH * ratio)));
    const [c, ctx] = canvasOf(width, targetH);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, width, targetH);
    // Сторінка → рядок: точка o + u·ex + v·ey (u, v у 0..1) лягає в (u·width, v·targetH).
    const det = ex[0] * ey[1] - ex[1] * ey[0];
    if (det) {
        const a = ey[1] / det, b = -ex[1] / det, cc = -ey[0] / det, d = ex[0] / det;   // обернена до [ex ey]
        ctx.imageSmoothingQuality = 'high';
        ctx.setTransform(a * width, b * targetH, cc * width, d * targetH,
                         -(a * o[0] + cc * o[1]) * width, -(b * o[0] + d * o[1]) * targetH);
        ctx.drawImage(bitmap, 0, 0);
    }
    const px = ctx.getImageData(0, 0, width, targetH).data, plane = width * targetH, chw = new Float32Array(3 * plane);
    for (let i = 0; i < plane; i++) { const p = i * 4; chw[i] = px[p + 2] * REC_NORM - 1; chw[i + plane] = px[p + 1] * REC_NORM - 1; chw[i + 2 * plane] = px[p] * REC_NORM - 1; }
    c.width = c.height = 0;
    return { box, vertical, width, chw };
}

// CTC: символ — на кроці, де найімовірніший клас не «порожній» і не повтор попереднього; запам'ятовуємо крок кожного символу.
function ctcDecode(data, offset, steps, classes, dict) {
    let prev = -1, text = '', sum = 0; const cols = [];
    for (let t = 0; t < steps; t++) {
        let best = 0, val = -Infinity; const base = offset + t * classes;
        for (let k = 0; k < classes; k++) { const v = data[base + k]; if (v > val) { val = v; best = k; } }
        if (best > 0 && best !== prev && best - 1 < dict.length) {
            const ch = String(dict[best - 1]);
            text += ch; sum += val; for (let i = 0; i < ch.length; i++) cols.push(t);
        }
        prev = best;
    }
    return { text, score: cols.length ? sum / cols.length : 0, cols };
}

// Межі слів: частка кроків CTC, які займає слово, на верхньому й нижньому ребрі рамки рядка (cal_ocr_word_box).
function lineWords(item) {
    const { text, cols, colNum, box, vertical } = item, out = [];
    const lerp = (p, q, f) => [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
    const [tl, tr, br, bl] = vertical ? [box[1], box[2], box[3], box[0]] : box;
    const re = /\S+/g; let m;
    while ((m = re.exec(text))) {
        const f0 = Math.max(0, Math.min(1, cols[m.index] / colNum));
        const f1 = Math.max(0, Math.min(1, (cols[m.index + m[0].length - 1] + 1) / colNum));
        const fc = (f0 + f1) / 2, top = lerp(tl, tr, fc), bottom = lerp(bl, br, fc);
        const pts = [lerp(tl, tr, f0), lerp(tl, tr, f1), lerp(bl, br, f1), lerp(bl, br, f0)];
        const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
        out.push({ t: m[0], x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys),
                   ly0: Math.min(top[1], bottom[1]), ly1: Math.max(top[1], bottom[1]) });
    }
    return out;
}

async function recognize(bitmap) {
    const { config, det, rec } = await load();
    const input = detInput(bitmap, config);
    const detOut = await det.run({ [det.inputNames[0]]: input.tensor });
    const map = detOut[det.outputNames[0]];
    const mh = map.dims[map.dims.length - 2], mw = map.dims[map.dims.length - 1];
    const boxes = detBoxes(map.data, mw, mh, input, config.det);
    const [, targetH, baseW] = config.rec.imageShape, dict = config.rec.charDict;
    const samples = boxes.map((b, i) => ({ i, ...recSample(bitmap, b.poly, targetH, baseW) }));
    const ordered = samples.slice().sort((a, b) => a.width - b.width), lines = new Array(samples.length);
    for (let s = 0; s < ordered.length; s += REC_BATCH) {
        const batch = ordered.slice(s, s + REC_BATCH), maxW = Math.max(...batch.map(x => x.width)), plane = targetH * maxW;
        const data = new Float32Array(batch.length * 3 * plane);   // доповнення нулями = сірий, як у PaddleOCR.js
        batch.forEach((x, n) => {
            for (let ch = 0; ch < 3; ch++) for (let row = 0; row < targetH; row++)
                data.set(x.chw.subarray(ch * targetH * x.width + row * x.width, ch * targetH * x.width + (row + 1) * x.width),
                         n * 3 * plane + ch * plane + row * maxW);
        });
        const out = (await rec.run({ [rec.inputNames[0]]: new ort.Tensor('float32', data, [batch.length, 3, targetH, maxW]) }))[rec.outputNames[0]];
        const [, steps, classes] = out.dims;
        batch.forEach((x, n) => {
            const d = ctcDecode(out.data, n * steps * classes, steps, classes, dict);
            lines[x.i] = { ...d, colNum: steps * x.width / maxW, box: x.box, vertical: x.vertical };
        });
    }
    const words = [];
    for (const line of lines) if (line && line.text.trim() && line.cols.length) words.push(...lineWords(line));
    return { words, lines: lines.filter(l => l && l.text.trim()).map(l => ({ text: l.text, score: l.score, poly: l.box })) };
}

self.onmessage = async ({ data }) => {
    const { id, type } = data;
    try {
        if (type === 'load') { await load(); self.postMessage({ id, ok: true, from: engineFrom }); return; }
        if (type === 'recognize') {
            const t = performance.now();
            const bitmap = data.bitmap;
            try { const result = await recognize(bitmap); self.postMessage({ id, ok: true, ...result, ms: performance.now() - t }); }
            finally { bitmap.close(); }
        }
    } catch (e) {
        self.postMessage({ id, ok: false, error: String(e && e.message || e) });
    }
};
