// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// Is this browser the app's owner? (owner, 2026-11-23: the app works for everyone as before; on the owner's devices the
// server's own limits are lifted.) Not a route: this module exports no onRequest handler, so Pages makes no URL of it.
// OWNER_KEY: the owner's password, a Cloudflare Pages secret (≥ 16 characters). Typed once per device in a hidden box of
// «Від розробника» (js/developer.js) → /api/owner sets the cookie below: an HMAC of the password, never the password
// itself; HttpOnly, so no page script can read it; a new password signs every device out. No OWNER_KEY → nobody is
// the owner, and everyone simply has the usual limits.
export const OWNER_COOKIE = 'reader_owner';
export const OWNER_COOKIE_MAX_AGE = 400 * 24 * 3600;   // the longest a browser keeps a cookie
const enc = new TextEncoder();

async function hmacHex(key, message) {
    const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig = await crypto.subtle.sign('HMAC', k, enc.encode(message));
    return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function safeEqual(a, b) {
    a = String(a); b = String(b);
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
}
const ownerKey = env => { const k = String((env && env.OWNER_KEY) || '').trim(); return k.length >= 16 ? k : ''; };
export const ownerConfigured = env => !!ownerKey(env);
// The cookie's value: a signature made with the password, so the cookie never carries the password.
export async function ownerToken(env) { const k = ownerKey(env); return k ? hmacHex(k, 'ai-ebook-reader owner v1') : ''; }
// Is the typed password the right one? Both are signed first, so the comparison takes the same time whatever was typed.
export async function ownerKeyMatches(env, typed) {
    const k = ownerKey(env), given = String(typed || '').trim();
    if (!k || !given) return false;
    const [a, b] = await Promise.all([hmacHex(k, 'check'), hmacHex(given, 'check')]);
    return safeEqual(a, b);
}
function readCookie(request, name) {
    for (const part of (request.headers.get('cookie') || '').split(';')) {
        const i = part.indexOf('=');
        if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
    }
    return '';
}
export async function isOwner(request, env) {
    if (!request || !env) return false;
    const got = readCookie(request, OWNER_COOKIE);
    if (!got) return false;
    const want = await ownerToken(env);
    return !!want && safeEqual(got, want);
}
export const ownerCookieHeader = (value, maxAge = OWNER_COOKIE_MAX_AGE) =>
    `${OWNER_COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;

// The owner's voice on the reading proxy's host (owner, 2026-12-20: Microsoft's voice on RFI pages opened through the
// proxy). Those pages live on web.ai-ebook-reader.uk, a site of its own, so the owner's cookie above (host-only, Strict)
// never reaches /api/speech there. A link opened from the app goes through /api/voice-pass on the app's host, which
// gives the owner a pass good for two minutes; the proxy's host turns it into the cookie below. That cookie is for the
// voice ONLY: Path=/api/speech, and isOwner() ignores it, because the exercise sites' own scripts run on that host and
// must not reach the owner's AI or anything else. The most they can do is spend the free Microsoft characters.
export const VOICE_COOKIE = 'reader_voice';
export const VOICE_PASS_MS = 2 * 60 * 1000;
export async function voiceToken(env) { const k = ownerKey(env); return k ? hmacHex(k, 'ai-ebook-reader voice v1') : ''; }
export async function voicePass(env, now = Date.now()) {
    const k = ownerKey(env);
    if (!k) return '';
    const exp = String(now + VOICE_PASS_MS);
    return exp + '.' + await hmacHex(k, 'voice-pass ' + exp);
}
export async function voicePassValid(env, pass, now = Date.now()) {
    const k = ownerKey(env), m = String(pass || '').match(/^(\d{13})\.([0-9a-f]{64})$/);
    if (!k || !m || Number(m[1]) < now || Number(m[1]) > now + VOICE_PASS_MS) return false;
    return safeEqual(m[2], await hmacHex(k, 'voice-pass ' + m[1]));
}
export async function isVoiceOwner(request, env) {
    if (!request || !env) return false;
    const got = readCookie(request, VOICE_COOKIE);
    if (!got) return false;
    const want = await voiceToken(env);
    return !!want && safeEqual(got, want);
}
export const voiceCookieHeader = value =>
    `${VOICE_COOKIE}=${value}; Path=/api/speech; Max-Age=${OWNER_COOKIE_MAX_AGE}; HttpOnly; Secure; SameSite=Lax`;

// The owner's own sites through the reading proxy (owner, 2026-12-20: «посилання додається в будь-якому разі, а застосунок
// перевіряє, чи пускає сайт проксі»). The proxy serves its listed exercise sites to everyone; any other public site only to
// the owner's browser, known on the proxy's host by this cookie. It comes with the voice cookie from the same two-minute
// pass (functions/api/voice-pass.js) and opens /p/ only: isOwner() ignores it, like the voice cookie, because the sites'
// own scripts run on that host. The most a site there can do with it is ask the proxy for other public pages (never with
// anyone's cookies: the proxy sends none) — the same thing it could do from its own server.
export const SITES_COOKIE = 'reader_sites';
export async function sitesToken(env) { const k = ownerKey(env); return k ? hmacHex(k, 'ai-ebook-reader sites v1') : ''; }
export async function isSitesOwner(request, env) {
    if (!request || !env) return false;
    const got = readCookie(request, SITES_COOKIE);
    if (!got) return false;
    const want = await sitesToken(env);
    return !!want && safeEqual(got, want);
}
export const sitesCookieHeader = value =>
    `${SITES_COOKIE}=${value}; Path=/p/; Max-Age=${OWNER_COOKIE_MAX_AGE}; HttpOnly; Secure; SameSite=Lax`;
