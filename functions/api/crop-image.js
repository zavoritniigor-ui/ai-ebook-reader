// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// Cloudflare Pages Function: /api/crop-image — «Пошук в інтернеті» for a page crop in ONE tap: Google Lens gets the
// whole cut-out picture (owner, 2026-12-10: «Потрібно щоб Гугл бачив весь вирізаний скриншот … щоб це працювало з
// кнопкою пошук в інтернеті, оскільки це швидко»).
// A web page cannot hand a file to Google itself (Lens refuses uploads posted from another site), but Lens opens a picture
// by its address: lens.google.com/uploadbyurl?url=…. So the crop is kept here for a few minutes under a random id and
// Lens is sent to fetch it:
//   GET                          -> { available }  (the owner, with the SYNC KV store configured)
//   POST ?id=<32 hex>  body: PNG/JPEG, at most 8 MB  -> { ok }   owner only, same origin
//   GET  ?go=<id>[&hl=uk]        -> 302 to Google Lens for this picture, as soon as it is stored (the tab the reader's
//                                  tap opened at once waits here while the picture is still uploading)
//   GET  ?id=<id>                -> the picture itself (for Google's fetcher; no cookie, the random id is the key)
// Kept in SYNC (functions/api/sync.js) for TTL_SECONDS, then gone; nothing else is stored. Owner only, like every other
// server-paid feature here: anyone else's tap keeps the share sheet / paste route of js/pdf-crop.js.
import { isOwner } from '../_owner.js';

const TTL_SECONDS = 600;
const MAX_BYTES = 8 * 1024 * 1024;
const WAIT_MS = 12000, POLL_MS = 400;
const TYPES = ['image/png', 'image/jpeg'];
const LENS = 'https://lens.google.com/uploadbyurl';
const ID = /^[0-9a-f]{32}$/;
const key = id => 'crop-image:' + id;

function allowedHost(h) {
    return !!h && (h === 'ai-ebook-reader.uk' || h.endsWith('.ai-ebook-reader.uk') || h === 'ai-ebook-reader.pages.dev'
        || h.endsWith('.ai-ebook-reader.pages.dev') || h === 'localhost' || h === '127.0.0.1');
}
function sameOrigin(request, url) {
    if (!allowedHost(url.hostname)) return false;
    const origin = request.headers.get('origin');
    try { return !!origin && new URL(origin).hostname === url.hostname; } catch (e) { return false; }
}
function json(body, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: {
        'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
}
function page(status, text) {
    const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Google Lens</title><p style="font:18px system-ui,sans-serif;margin:2em">${text}</p>`;
    return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store',
        'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" } });
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function onRequestGet({ request, env }) {
    const url = new URL(request.url);
    const go = url.searchParams.get('go'), id = url.searchParams.get('id');
    if (go !== null) {
        if (!ID.test(go) || !env?.SYNC || !allowedHost(url.hostname)) return page(404, 'Фрагмент не знайдено. / Crop not found.');
        const until = Date.now() + WAIT_MS;
        for (;;) {
            const meta = await env.SYNC.get(key(go) + ':type');
            if (meta) {
                const target = new URL(LENS);
                target.searchParams.set('url', `${url.origin}/api/crop-image?id=${go}`);
                const hl = url.searchParams.get('hl');
                if (hl && /^[a-z]{2}$/.test(hl)) target.searchParams.set('hl', hl);
                return new Response(null, { status: 302, headers: { location: target.href, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
            }
            if (Date.now() >= until) return page(404, 'Не вдалося передати фрагмент. Поверніться до застосунку. / The crop could not be sent. Go back to the app.');
            await sleep(POLL_MS);
        }
    }
    if (id !== null) {
        if (!ID.test(id) || !env?.SYNC) return new Response('not found', { status: 404 });
        const [type, data] = await Promise.all([env.SYNC.get(key(id) + ':type'), env.SYNC.get(key(id), { type: 'arrayBuffer' })]);
        if (!data || !TYPES.includes(type)) return new Response('not found', { status: 404 });
        return new Response(data, { headers: { 'content-type': type, 'cache-control': `private, max-age=${TTL_SECONDS}`,
            'x-content-type-options': 'nosniff', 'content-disposition': 'inline; filename="crop.' + (type === 'image/png' ? 'png' : 'jpg') + '"' } });
    }
    return json({ available: !!env?.SYNC && await isOwner(request, env) });
}

export async function onRequestPost({ request, env }) {
    const url = new URL(request.url);
    if (!sameOrigin(request, url)) return json({ error: 'forbidden' }, 403);
    if (!env?.SYNC) return json({ error: 'not_configured' }, 501);
    if (!await isOwner(request, env)) return json({ error: 'owner_only' }, 403);
    const id = url.searchParams.get('id') || '';
    if (!ID.test(id)) return json({ error: 'bad_id' }, 400);
    const type = (request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!TYPES.includes(type)) return json({ error: 'bad_type' }, 415);
    if (Number(request.headers.get('content-length') || 0) > MAX_BYTES) return json({ error: 'too_large' }, 413);
    const body = await request.arrayBuffer();
    if (!body.byteLength || body.byteLength > MAX_BYTES) return json({ error: body.byteLength ? 'too_large' : 'empty' }, body.byteLength ? 413 : 400);
    // The picture first, its type last: «go» waits for the type, so Lens is never sent before the picture is there.
    await env.SYNC.put(key(id), body, { expirationTtl: TTL_SECONDS });
    await env.SYNC.put(key(id) + ':type', type, { expirationTtl: TTL_SECONDS });
    return json({ ok: true });
}
