// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// Cloudflare Pages Function: /api/pronounce — pronunciation check for the «Вимова» game (js/game-say.js).
// Owner, 2026-12-07: «ця гра буде тільки для розробника … для інших щось пробне, щоб їх заінтересувати».
//   GET                         -> { visible, available, live, owner, configured, trial: null, month: { usedSec, freeSec } | null }
//   POST ?lang=fr|fr-ca|en&ref=<text>[&partial=1]   body: WAV, PCM 16 kHz mono 16-bit, at most 30 s (fr-ca: Québec French)
//                               -> { ok, scores, words: [{ word, accuracy, error, offset, duration, phonemes: [{ p, score, said }] }], seconds, trial }
// partial=1: the audio so far, sent by the game at each pause while the reader is still speaking, so the words light up
// during the reading (live). Owner only (each one is billed by Azure); offset/duration are
// milliseconds from the start of the recording (Azure's 100-ns ticks), for the replay that lights each word as it is heard.
// Microsoft's official Azure AI Speech service, pronunciation assessment over the REST API for short audio. The key stays
// in Cloudflare secrets (AZURE_SPEECH_KEY / AZURE_SPEECH_REGION, the same resource as the voice fallback of
// functions/api/speech). The recording goes through this function instead of a browser token, so the server alone decides
// who may check: the owner (functions/_owner.js) only (owner, 2026-12-08: «перевірка вимови … тільки власнику»; the earlier
// optional trial for visitors is gone). The owner's seconds this month are counted in the SYNC KV store (functions/api/sync.js).
import { isOwner } from '../_owner.js';

const LANGS = { fr: 'fr-FR', en: 'en-US' };
const MAX_SECONDS = 30;                       // Azure: pronunciation assessment audio no longer than 30 s
const BYTES_PER_SECOND = 32000;               // 16 kHz × 16 bit × mono
const MAX_BODY = 44 + MAX_SECONDS * BYTES_PER_SECOND + 1024;
const MAX_REF_CHARS = 400;
const FREE_MONTH_SECONDS = 5 * 3600;          // Azure F0: 5 audio hours a month of speech to text
const ALLOWED_HOSTS = ['ai-ebook-reader.uk', 'ai-ebook-reader.pages.dev'];
function allowedHost(h) {
    return !!h && (ALLOWED_HOSTS.includes(h) || h.endsWith('.ai-ebook-reader.pages.dev') || h === 'localhost' || h === '127.0.0.1');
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
function azureConfig(env) {
    const key = String(env.AZURE_SPEECH_KEY || '').trim(), region = String(env.AZURE_SPEECH_REGION || '').trim().toLowerCase();
    return key && /^[a-z0-9]+$/.test(region) ? { key, region } : null;
}
const month = () => new Date().toISOString().slice(0, 7);
async function kvNum(env, key) { try { return Number(await env.SYNC.get(key)) || 0; } catch (e) { return 0; } }
async function kvAdd(env, key, add, ttl) { try { await env.SYNC.put(key, String((await kvNum(env, key)) + add), { expirationTtl: ttl }); } catch (e) {} }
const MONTH_ALL = () => 'pron:all:' + month();
const b64 = s => { let bin = ''; for (const b of new TextEncoder().encode(s)) bin += String.fromCharCode(b); return btoa(bin); };

// Azure's detailed answer → what the game draws: one row per reference word (and per inserted word), sound by sound.
export function shapeResult(data) {
    const best = data && Array.isArray(data.NBest) ? data.NBest[0] : null;
    if (!best) return null;
    const pa = best.PronunciationAssessment || best;
    const num = v => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null);
    const words = (best.Words || []).map(w => {
        const wa = w.PronunciationAssessment || w;
        const ms = v => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v / 10000) : null);   // 100 ns → ms
        return {
            word: String(w.Word || ''),
            offset: ms(w.Offset), duration: ms(w.Duration),
            accuracy: num(wa.AccuracyScore),
            error: String(wa.ErrorType || 'None'),
            phonemes: (w.Phonemes || []).map(p => {
                const said = (p.PronunciationAssessment && p.PronunciationAssessment.NBestPhonemes) || [];
                return { p: String(p.Phoneme || ''), score: num((p.PronunciationAssessment || p).AccuracyScore), said: said[0] ? String(said[0].Phoneme || '') : '' };
            })
        };
    });
    return {
        scores: { pron: num(pa.PronScore), accuracy: num(pa.AccuracyScore), fluency: num(pa.FluencyScore),
            completeness: num(pa.CompletenessScore), prosody: num(pa.ProsodyScore) },
        recognized: String(best.Display || data.DisplayText || ''),
        words
    };
}

export async function onRequestGet({ request, env }) {
    const azure = azureConfig(env), owner = await isOwner(request, env);
    return json({
        visible: !!azure && owner,
        available: !!azure && owner,
        live: !!azure && owner,
        owner, configured: !!azure,
        trial: null,
        month: owner && env.SYNC ? { usedSec: Math.round(await kvNum(env, MONTH_ALL())), freeSec: FREE_MONTH_SECONDS } : null
    });
}

export async function onRequestPost({ request, env }) {
    const url = new URL(request.url);
    if (!sameOrigin(request, url)) return json({ error: 'forbidden' }, 403);
    const azure = azureConfig(env);
    if (!azure) return json({ error: 'not_configured' }, 503);
    const rawLang = String(url.searchParams.get('lang') || '').toLowerCase();
    // Québec French (owner, 2026-12-07: the «Par ici» textbooks): scored against Azure's fr-CA model.
    const lang = rawLang === 'fr-ca' ? 'fr-CA' : LANGS[rawLang.slice(0, 2)];
    const ref = String(url.searchParams.get('ref') || '').replace(/\s+/g, ' ').trim();
    if (!lang || !ref || ref.length > MAX_REF_CHARS) return json({ error: 'bad_request' }, 400);
    if (Number(request.headers.get('content-length') || 0) > MAX_BODY) return json({ error: 'too_long' }, 413);
    if (!(await isOwner(request, env))) return json({ error: 'owner_only' }, 403);
    const audio = await request.arrayBuffer();
    if (audio.byteLength > MAX_BODY) return json({ error: 'too_long' }, 413);
    const head = new Uint8Array(audio, 0, Math.min(12, audio.byteLength));
    if (audio.byteLength < 44 + BYTES_PER_SECOND / 4 || String.fromCharCode(...head.slice(0, 4)) !== 'RIFF' || String.fromCharCode(...head.slice(8, 12)) !== 'WAVE') {
        return json({ error: 'bad_audio' }, 400);
    }
    const seconds = Math.max(1, Math.ceil((audio.byteLength - 44) / BYTES_PER_SECOND));   // Azure bills whole seconds
    const params = { ReferenceText: ref, GradingSystem: 'HundredMark', Granularity: 'Phoneme', Dimension: 'Comprehensive', EnableMiscue: 'True' };
    // Names of sounds (IPA) and what was said instead: Azure gives them for en-US; for fr-FR each sound has a score only.
    if (lang === 'en-US') Object.assign(params, { PhonemeAlphabet: 'IPA', NBestPhonemeCount: 3, EnableProsodyAssessment: 'True' });
    const ask = () => fetch(`https://${azure.region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=${lang}&format=detailed`, {
        method: 'POST',
        headers: { 'Ocp-Apim-Subscription-Key': azure.key, 'Content-Type': 'audio/wav; codecs=audio/pcm; samplerate=16000',
            Accept: 'application/json', 'Pronunciation-Assessment': b64(JSON.stringify(params)), 'User-Agent': 'ai-ebook-reader' },
        body: audio, signal: AbortSignal.timeout(25000)
    });
    let res;
    try {
        res = await ask();
        // The free tier answers one request at a time: a live check still running there gets 429 for a moment. One retry.
        if (res.status === 429) { await new Promise(r => setTimeout(r, 700)); res = await ask(); }
    } catch (e) { return json({ error: 'azure_unreachable' }, 502); }
    if (res.status === 429 || res.status === 403) return json({ error: 'quota' }, 429);
    if (!res.ok) return json({ error: 'azure_error', status: res.status }, 502);
    const data = await res.json().catch(() => null);
    // Counted once Azure has heard it (that is what it bills).
    if (env.SYNC) {
        await kvAdd(env, MONTH_ALL(), seconds, 40 * 24 * 3600);
    }
    const status = data && data.RecognitionStatus;
    const trialInfo = null;
    if (status !== 'Success') return json({ ok: false, status: String(status || 'Error'), seconds, trial: trialInfo });
    const shaped = shapeResult(data);
    if (!shaped) return json({ ok: false, status: 'NoMatch', seconds, trial: trialInfo });
    return json({ ok: true, lang, seconds, trial: trialInfo, ...shaped });
}
