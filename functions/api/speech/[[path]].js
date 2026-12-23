// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// Cloudflare Pages Function: /api/speech/health and /api/speech/speak — a voice for the reader and the reading proxy.
// 1. The owner's computer (tts-server, 127.0.0.1:8880: Kokoro / Piper) through a tunnel: SPEECH_TUNNEL_URL + SPEECH_TOKEN.
// 2. When it does not answer (5xx, 530, timeout) or is not configured: Microsoft's neural voices through the official
//    Azure AI Speech service (AZURE_SPEECH_KEY + AZURE_SPEECH_REGION, optional AZURE_SPEECH_VOICES), see azureSpeak.
// Every key and address lives ONLY in Cloudflare secrets, never in the browser. Neither configured → 503, and the
// app uses the browser's voice. The visitor's IP (cf-connecting-ip) goes to the computer for its rate limit.
// NOT an open proxy: only the app's own pages (Origin/Referer), two routes, a bounded body and text.
// The owner's requests (functions/_owner.js) go to the computer marked X-Speech-Owner: 1, and its per-person limit
// skips them (owner, 2026-11-23). Only this function holds the token, so nobody else can send that mark.
import { isOwner, isVoiceOwner } from '../../_owner.js';
const ALLOWED = new Set(['health', 'speak']);
const MAX_BODY_BYTES = 16 * 1024;   // фраза для озвучки коротка; сервер і так обмежує MAX_CHARS

// web.ai-ebook-reader.uk: the reading proxy's host (functions/p/[[path]].js) — a word tapped on an exercise site is read
// in the owner's voice too (owner, 2026-11-22). Sites shown there get nothing more than any visitor of the app already has.
const ALLOWED_HOSTS = ['ai-ebook-reader.uk', 'ai-ebook-reader.pages.dev', 'web.ai-ebook-reader.uk'];
// The app's own hosts. The backend refuses to serve any other deployment (a copied site). Add a host here for a new domain.
function allowedHost(h) {
    return !!h && (ALLOWED_HOSTS.includes(h) || h.endsWith('.ai-ebook-reader.pages.dev') || h === 'localhost' || h === '127.0.0.1');
}
function sameOrigin(request, url) {
    if (!allowedHost(url.hostname)) return false;   // this deployment must be one of the app's own hosts
    const origin = request.headers.get('origin');
    if (origin) { try { return allowedHost(new URL(origin).hostname); } catch (e) { return false; } }
    const referer = request.headers.get('referer');
    try { return !!referer && allowedHost(new URL(referer).hostname); } catch (e) { return false; }
}

// Microsoft's neural voices when the owner's computer does not answer (owner, 2026-11-22: «Добав голос від Майкрософт»):
// the official Azure AI Speech service (key and region only in Cloudflare secrets AZURE_SPEECH_KEY / AZURE_SPEECH_REGION),
// French as in the books' narration (tools/book_tts: fr-FR-DeniseNeural); English North American, en-US-AvaNeural (owner,
// 2026-12-10: not the British voice; matches /api/pronounce's en-US). Not edge-tts's
// endpoint: that one sits behind Microsoft's own DRM token, which an app must not get around. AZURE_SPEECH_VOICES
// («fr=fr-CA-SylvieNeural,uk=uk-UA-OstapNeural») changes a voice without a deploy. Answers are cached (same text, same
// voice → no second request against the free 500 000 characters a month).
// Polish, Italian and Portuguese for the owner's reading (owner, 2026-12-20: «польську, німецьку, слов'янські, італійську,
// іспанську, португальську … максимум … з польської»): the computer has no voice for them, so they go to Azure directly.
const AZURE_VOICES = { fr: 'fr-FR-DeniseNeural', en: 'en-US-AvaNeural', uk: 'uk-UA-PolinaNeural', de: 'de-DE-KatjaNeural', es: 'es-ES-ElviraNeural', ru: 'ru-RU-SvetlanaNeural',
    pl: 'pl-PL-AgnieszkaNeural', it: 'it-IT-ElsaNeural', pt: 'pt-PT-RaquelNeural' };
// What the owner's computer speaks (tts-server /health: Kokoro en/fr, Piper uk). Any other language goes to Azure first.
const COMPUTER_LANGS = new Set(['en', 'fr', 'uk']);
const AZURE_MAX_CHARS = 1000;
const TUNNEL_WAIT_MS = 8000;
const xmlEscape = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
function azureConfig(env) {
    const key = String(env.AZURE_SPEECH_KEY || '').trim(), region = String(env.AZURE_SPEECH_REGION || '').trim().toLowerCase();
    if (!key || !/^[a-z0-9]+$/.test(region)) return null;
    const voices = { ...AZURE_VOICES };
    for (const pair of String(env.AZURE_SPEECH_VOICES || '').split(',')) {
        const m = pair.trim().match(/^([a-z]{2})=([A-Za-z]{2}-[A-Za-z]{2}-[A-Za-z]+Neural)$/);
        if (m) voices[m[1]] = m[2];
    }
    return { key, region, voices };
}
// accent 'CA' with French: a Québec voice («Вимова», js/game-say.js: the «Par ici» textbooks are Québec French).
const AZURE_ACCENT_VOICES = { 'fr-CA': 'fr-CA-SylvieNeural' };
// slow: about two thirds of the speed («Вимова»: 🐢 hear the word slowly), cached apart.
export async function azureSpeak(cfg, text, lang, accent, slow) {
    const code = String(lang || '').slice(0, 2).toLowerCase();
    const voice = (accent && AZURE_ACCENT_VOICES[`${code}-${String(accent).toUpperCase()}`]) || cfg.voices[code];
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!voice || !clean || clean.length > AZURE_MAX_CHARS) return null;
    const cacheKey = new Request(`https://speech-cache.ai-ebook-reader.invalid/${voice}${slow ? '-slow' : ''}/${encodeURIComponent(clean)}`);
    const cache = typeof caches !== 'undefined' ? caches.default : null;
    if (cache) { const hit = await cache.match(cacheKey); if (hit) return hit; }
    const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${voice.slice(0, 5)}"><voice name="${voice}">${slow ? `<prosody rate="-35%">${xmlEscape(clean)}</prosody>` : xmlEscape(clean)}</voice></speak>`;
    let res;
    try {
        res = await fetch(`https://${cfg.region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
            method: 'POST',
            headers: { 'Ocp-Apim-Subscription-Key': cfg.key, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3', 'User-Agent': 'ai-ebook-reader' },
            body: ssml, signal: AbortSignal.timeout(15000),
        });
    } catch (e) { return null; }
    if (!res.ok) return null;
    const out = new Response(await res.arrayBuffer(), { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'public, max-age=2592000', 'x-speech-voice': voice } });
    if (cache) { try { await cache.put(cacheKey, out.clone()); } catch (e) {} }
    return out;
}
function azureHealth(azure) {
    const languages = Object.fromEntries(Object.keys(azure.voices).map(l => [l, 'azure']));
    return new Response(JSON.stringify({ ok: true, languages, device: 'azure' }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
const finish = (res, extra = {}) => new Response(res.body, { status: res.status, headers: {
    'content-type': res.headers.get('content-type') || 'application/octet-stream', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...extra } });

export async function onRequest({ request, env, params }) {
    const url = new URL(request.url);
    const path = [].concat(params.path || []).join('/');
    if (!ALLOWED.has(path) || (request.method !== 'GET' && request.method !== 'POST')) {
        return new Response('not found', { status: 404 });
    }
    if (!sameOrigin(request, url)) return new Response('forbidden', { status: 403 });
    const base = String(env.SPEECH_TUNNEL_URL || '').trim().replace(/\/+$/, '');
    const token = String(env.SPEECH_TOKEN || '').trim();
    // Microsoft's voices are the owner's only (owner, 2026-12-08: «найкраще озвучення … від Azure … доступні тільки власнику»):
    // anyone else gets the computer's voice (Kokoro / Piper) or, when it is down, the browser's own voice in the app.
    // On the reading proxy's host the owner is known by the voice cookie (functions/api/voice-pass.js, owner 2026-12-20:
    // Microsoft's voice on RFI pages); that cookie gives the voice only, never the owner's other rights.
    const owner = await isOwner(request, env) || await isVoiceOwner(request, env);
    const azure = owner ? azureConfig(env) : null;
    if ((!base || !token) && !azure) return new Response('local speech is not configured', { status: 503 });
    if (request.method === 'POST' && Number(request.headers.get('content-length') || 0) > MAX_BODY_BYTES) {
        return new Response('too large', { status: 413 });
    }
    const body = request.method === 'POST' ? await request.arrayBuffer() : undefined;
    if (body && body.byteLength > MAX_BODY_BYTES) return new Response('too large', { status: 413 });
    // «Вимова» (js/game-say.js) asks for Microsoft's voice first (owner, 2026-12-07: «озвучення з Azure, і коли кінчаться
    // години, далі своє»): {engine: 'azure'}, honoured for the owner only so nobody else spends the free characters.
    // Azure refusing (the month's characters used up, 429) falls through to the computer as usual.
    let parsed = null;
    try { parsed = body ? JSON.parse(new TextDecoder().decode(body)) : null; } catch (e) {}
    const askedLang = String((parsed && parsed.lang) || '').slice(0, 2).toLowerCase();
    if (path === 'speak' && azure && parsed && (parsed.engine === 'azure' || (!COMPUTER_LANGS.has(askedLang) && azure.voices[askedLang]))) {
        const first = await azureSpeak(azure, parsed.text, parsed.lang, parsed.accent, parsed.slow === true);
        if (first) return finish(first, { 'x-speech-engine': 'azure', 'x-speech-voice': first.headers.get('x-speech-voice') || '' });
    }
    // The owner with Microsoft's voices: /health answers at once, without waiting for the computer (owner, 2026-12-18:
    // on the phone the reader used the phone's own voice). The app gives /health 1.5 s (js/local-speech.js); with the
    // computer off, the tunnel's 1 s plus the phone's network often ran past that, and the app fell back to the system
    // voice. Each phrase still goes to the computer first and to Azure when it does not answer (below). Others unchanged.
    if (path === 'health' && azure) return azureHealth(azure);
    // The owner's computer first (Kokoro / Piper).
    if (base && token) {
        try {
            const upstream = await fetch(base + '/' + path, {
                method: request.method,
                headers: { 'Content-Type': 'application/json', 'X-Speech-Token': token, 'X-Client-IP': request.headers.get('cf-connecting-ip') || 'unknown',
                    ...(owner ? { 'X-Speech-Owner': '1' } : {}) },
                body,
                // health: the app waits 1.5 s for it (js/local-speech.js), so the computer gets 1 s and Azure the rest.
                signal: AbortSignal.timeout(path === 'health' ? 1000 : TUNNEL_WAIT_MS),
            });
            // A 4xx is the server's real answer (a text it refuses); 5xx / 530 means the computer or the tunnel is down.
            if (upstream.status < 500 || !azure) return finish(upstream);
        } catch (err) {
            if (!azure) return new Response('local speech server is offline', { status: 502 });
        }
    }
    // Then Microsoft's voices (Azure).
    if (path === 'health') return azureHealth(azure);
    const spoken = await azureSpeak(azure, parsed && parsed.text, parsed && parsed.lang);
    if (!spoken) return new Response('microsoft voice unavailable', { status: 502 });
    return finish(spoken, { 'x-speech-engine': 'azure', 'x-speech-voice': spoken.headers.get('x-speech-voice') || '' });
}
