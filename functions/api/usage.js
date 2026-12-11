// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// Cloudflare Pages Function: /api/usage — the owner's window of limits (owner, 2026-12-10: «вікно з лімітами, скільки було
// використано і скільки залишилось»). GET only, the owner only (functions/_owner.js), from the app's own pages.
//   GET -> { month: 'YYYY-MM', azure: { tts: { used, limit }, speech: { used, limit }, calls, updated } }
// The numbers are Microsoft's own (Azure Monitor), not a count of ours: a service principal with only the «Monitoring Reader»
// role on the one Speech resource, in the Cloudflare secret AZURE_MONITOR = {"tenant","client","secret","resource"}.
// Free tier F0, a calendar month (UTC): 500 000 characters of neural voice, 5 hours of speech recognition (the pronunciation
// check counts as recognition). Azure Monitor lags a few minutes behind.
import { isOwner } from '../_owner.js';

export const AZURE_LIMITS = { tts: 500000, speech: 5 * 3600 };
const METRICS = 'SynthesizedCharacters,AudioSecondsTranscribed,TotalCalls';
const CACHE_MS = 5 * 60 * 1000;
let tokenCache = null, usageCache = null;

function json(body, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: {
        'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
}
function monitorConfig(env) {
    let c;
    try { c = JSON.parse(String(env.AZURE_MONITOR || '')); } catch (e) { return null; }
    if (!c || !/^[0-9a-f-]{36}$/i.test(c.tenant || '') || !/^[0-9a-f-]{36}$/i.test(c.client || '') || !c.secret
        || !/^\/subscriptions\/[0-9a-f-]{36}\/resourceGroups\/[\w.-]+\/providers\/Microsoft\.CognitiveServices\/accounts\/[\w-]+$/i.test(c.resource || '')) return null;
    return c;
}
async function azureToken(c) {
    if (tokenCache && tokenCache.client === c.client && tokenCache.until > Date.now()) return tokenCache.token;
    const res = await fetch(`https://login.microsoftonline.com/${c.tenant}/oauth2/v2.0/token`, {
        method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'client_credentials', client_id: c.client, client_secret: c.secret, scope: 'https://management.azure.com/.default' }),
        signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    const j = await res.json();
    if (!j.access_token) return null;
    tokenCache = { client: c.client, token: j.access_token, until: Date.now() + Math.max(60, (Number(j.expires_in) || 3600) - 300) * 1000 };
    return j.access_token;
}
export function monthSpan(now = new Date()) {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    return { month: start.toISOString().slice(0, 7), timespan: start.toISOString().slice(0, 19) + 'Z/' + now.toISOString().slice(0, 19) + 'Z' };
}
export function sumMetrics(data) {
    const out = {};
    for (const m of (data && data.value) || []) {
        let total = 0;
        for (const ts of m.timeseries || []) for (const d of ts.data || []) total += Number(d.total) || 0;
        out[m.name && m.name.value] = Math.round(total);
    }
    return out;
}
export async function azureUsage(env, now = new Date()) {
    const c = monitorConfig(env);
    if (!c) return { error: 'not-configured' };
    const { month, timespan } = monthSpan(now);
    if (usageCache && usageCache.month === month && usageCache.at > now.getTime() - CACHE_MS) return usageCache.body;
    const token = await azureToken(c);
    if (!token) return { error: 'auth' };
    const q = new URLSearchParams({ 'api-version': '2023-10-01', metricnames: METRICS, timespan, interval: 'P1D', aggregation: 'Total' });
    let res;
    try { res = await fetch(`https://management.azure.com${c.resource}/providers/Microsoft.Insights/metrics?${q}`, { headers: { authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(10000) }); }
    catch (e) { return { error: 'monitor' }; }
    if (!res.ok) return { error: 'monitor' };
    const m = sumMetrics(await res.json());
    const body = { tts: { used: m.SynthesizedCharacters || 0, limit: AZURE_LIMITS.tts }, speech: { used: m.AudioSecondsTranscribed || 0, limit: AZURE_LIMITS.speech },
        calls: m.TotalCalls || 0, updated: now.toISOString() };
    usageCache = { month, at: now.getTime(), body };
    return body;
}

export async function onRequestGet({ request, env }) {
    if (!(await isOwner(request, env))) return json({ error: 'owner only' }, 403);
    const { month } = monthSpan();
    return json({ month, azure: await azureUsage(env) });
}
