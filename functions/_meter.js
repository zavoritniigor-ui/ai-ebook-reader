// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// Usage meter for the site's shared AI key (owner, 2026-12-18: «потрібно працювати над лічильником токенів для користувачів інших …
// кожному якось потрібно зробити адресацію кожного користувача»; step 1 of «Лічильник використання для інших людей» in the paid packs plan).
// Not a route: this module exports no onRequest handler, so Pages makes no URL of it. Used by functions/api/ai.js and functions/api/meter.js.
//
// Who: a random device number in an HttpOnly cookie (reader_device), made by the server, not an IP: many people share one IP (a home,
// a phone network), and one person changes IP all the time. The IP is used for one thing only: at most NEW_DEVICES_PER_IP new device
// numbers a day from one IP get the free allowance (clearing cookies again and again does not give endless free use). The IP itself is
// never stored: only a hash of it with the day and a server secret, so it cannot be read back or followed from one day to the next.
// Where: Cloudflare D1 (SQLite), binding DB (Pages project → Settings → Bindings → D1 database → name DB). No DB → no meter at all,
// everything works exactly as before this file. DB bound but failing → visitors' AI stops (a meter that cannot count must not let
// spending through); the owner is never stopped.
// What is counted: every reply's own token usage as the provider reports it (OpenAI Responses `usage`, Chat Completions `usage`,
// Gemini `usageMetadata`), priced in micro-dollars with PRICES below. The owner is recorded too (never limited), so the owner sees
// the whole spend; visitors are limited.
// Free allowance (owner's plan 2026-12-18: «невеличкий ліміт»): FREE.taps word/sentence translations a day, FREE.pages whole pages
// once per device (not per day), FREE.other other AI requests a day (questions, grammar, practice), and at most FREE.deviceMicro
// a day per device in money; and all visitors together at most FREE.globalMicro a day -- past it, free AI waits until 00:00 UTC.
// Days are UTC days. Paid credit (step 3 of the plan) is not here yet.
export const DEVICE_COOKIE = 'reader_device';
export const DEVICE_COOKIE_MAX_AGE = 400 * 24 * 3600;
export const FREE = { taps: 5, pages: 3, other: 10, deviceMicro: 300000, globalMicro: 500000 };   // micro-dollars: 300000 = $0.30 (three pages of GPT-5.4 ≈ $0.27), 500000 = $0.50
export const NEW_DEVICES_PER_IP = 10;
// USD per million tokens [input, output] (provider pages, 2026-12-17/18). Cached input is billed at a tenth of the input price.
// A model not listed is priced like the dearest of its provider, so an unknown model is never counted as free.
export const PRICES = {
    // gpt-5.6-terra: $2 / $12 since OpenAI's price cut of 2026-07-30 (community.openai.com announcement, read 2026-12-19)
    openai: { 'gpt-5.4': [2.5, 15], 'gpt-5.4-mini': [0.75, 4.5], 'gpt-5.4-nano': [0.2, 1.25], 'gpt-5.2': [1.75, 14], 'gpt-5.6-terra': [2, 12], '*': [2.5, 15] },
    crusoe: { '*': [0.05, 0.25] },
    openrouter: { '*': [0.4, 0.8] },
    groq: { 'openai/gpt-oss-120b': [0.15, 0.6], '*': [0.79, 0.99] },
    gemini: { 'gemini-4-hydrogen': [1.5, 7.5], '*': [1.5, 7.5] }
};
const TAP_TASKS = new Set(['translation']);
const PAGE_TASK = 'page_translation';
const TASK_RE = /^[a-z_]{1,32}$/, PAGE_RE = /^[0-9a-f]{8,64}$/, DEVICE_RE = /^[0-9a-f]{32}$/;
const enc = new TextEncoder();

export const today = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
export const metered = env => !!(env && env.DB && typeof env.DB.prepare === 'function');
export function kindOf(task) {
    if (TAP_TASKS.has(task)) return 'taps';
    return task === PAGE_TASK ? 'pages' : 'other';
}
export function costMicro(provider, model, usage) {
    const table = PRICES[provider] || PRICES.openai;
    const [pin, pout] = table[model] || table['*'];
    const input = Math.max(0, Number(usage.input) || 0), cached = Math.min(input, Math.max(0, Number(usage.cached) || 0));
    const output = Math.max(0, Number(usage.output) || 0);
    return Math.ceil((input - cached) * pin + cached * pin / 10 + output * pout);   // tokens × $/M = micro-dollars
}

function readCookie(request, name) {
    for (const part of (request.headers.get('cookie') || '').split(';')) {
        const i = part.indexOf('=');
        if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
    }
    return '';
}
// The device number from its cookie, or a new one (then setCookie must go out with the reply).
export function deviceOf(request) {
    const got = readCookie(request, DEVICE_COOKIE);
    if (DEVICE_RE.test(got)) return { id: got, setCookie: '' };
    const id = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
    return { id, setCookie: `${DEVICE_COOKIE}=${id}; Path=/; Max-Age=${DEVICE_COOKIE_MAX_AGE}; HttpOnly; Secure; SameSite=Lax` };
}
async function ipHash(env, ip, day) {
    const data = enc.encode(`${ip}|${day}|${String(env.OWNER_KEY || env.METER_SALT || 'ai-ebook-reader')}`);
    const sum = await crypto.subtle.digest('SHA-256', data);
    return [...new Uint8Array(sum)].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');
}

// The tables are made on first use, once per running copy of the function.
const SCHEMA = [
    `CREATE TABLE IF NOT EXISTS meter_device (device TEXT PRIMARY KEY, first_day TEXT NOT NULL, ip_hash TEXT NOT NULL, free INTEGER NOT NULL DEFAULT 1)`,
    `CREATE INDEX IF NOT EXISTS meter_device_ip ON meter_device (ip_hash, first_day)`,
    `CREATE TABLE IF NOT EXISTS meter_day (device TEXT NOT NULL, day TEXT NOT NULL, taps INTEGER NOT NULL DEFAULT 0, other INTEGER NOT NULL DEFAULT 0,
        cost_micro INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (device, day))`,
    `CREATE TABLE IF NOT EXISTS meter_page (device TEXT NOT NULL, page TEXT NOT NULL, day TEXT NOT NULL, PRIMARY KEY (device, page))`,
    `CREATE TABLE IF NOT EXISTS meter_model (day TEXT NOT NULL, owner INTEGER NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL,
        requests INTEGER NOT NULL DEFAULT 0, input_tokens INTEGER NOT NULL DEFAULT 0, output_tokens INTEGER NOT NULL DEFAULT 0,
        cost_micro INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, owner, provider, model))`
];
const ready = new WeakSet();
async function ensureSchema(db) {
    if (ready.has(db)) return;
    await db.batch(SCHEMA.map(s => db.prepare(s)));
    ready.add(db);
}

// Before a visitor's request: may it go? Counts the request at once (a tap, a new page, another request), so requests sent together
// cannot all slip under the limit. Returns { ok: true } or { ok: false, reason }.
// reason: 'taps' | 'pages' | 'other' (that allowance is used up), 'device' (this device's money for today), 'global' (all visitors'
// money for today), 'new_device' (too many new devices from one network today).
export async function meterCheck(env, request, device, task, page) {
    const db = env.DB, day = today();
    await ensureSchema(db);
    const kind = kindOf(TASK_RE.test(task) ? task : '');
    const ins = await db.prepare(`INSERT OR IGNORE INTO meter_device (device, first_day, ip_hash) VALUES (?, ?, ?)`)
        .bind(device, day, await ipHash(env, request.headers.get('cf-connecting-ip') || 'unknown', day)).run();
    if (ins && ins.meta && ins.meta.changes) {
        const row = await db.prepare(`SELECT COUNT(*) AS n FROM meter_device WHERE ip_hash = (SELECT ip_hash FROM meter_device WHERE device = ?) AND first_day = ?`)
            .bind(device, day).first();
        if (row && row.n > NEW_DEVICES_PER_IP) await db.prepare(`UPDATE meter_device SET free = 0 WHERE device = ?`).bind(device).run();
    }
    const dev = await db.prepare(`SELECT free FROM meter_device WHERE device = ?`).bind(device).first();
    if (!dev || !dev.free) return { ok: false, reason: 'new_device' };
    const spent = await db.prepare(`SELECT COALESCE(SUM(cost_micro), 0) AS s FROM meter_model WHERE day = ? AND owner = 0`).bind(day).first();
    if (spent && spent.s >= FREE.globalMicro) return { ok: false, reason: 'global' };
    const mine = await db.prepare(`SELECT cost_micro FROM meter_day WHERE device = ? AND day = ?`).bind(device, day).first();
    if (mine && mine.cost_micro >= FREE.deviceMicro) return { ok: false, reason: 'device' };
    if (kind === 'pages') {
        const key = PAGE_RE.test(page || '') ? page : 'nopage';
        const seen = await db.prepare(`SELECT 1 AS y FROM meter_page WHERE device = ? AND page = ?`).bind(device, key).first();
        if (seen) return { ok: true, kind };   // another part of a page already counted
        const n = await db.prepare(`SELECT COUNT(*) AS n FROM meter_page WHERE device = ?`).bind(device).first();
        if (n && n.n >= FREE.pages) return { ok: false, reason: 'pages' };
        await db.prepare(`INSERT OR IGNORE INTO meter_page (device, page, day) VALUES (?, ?, ?)`).bind(device, key, day).run();
        return { ok: true, kind };
    }
    // One statement adds one and checks the limit together: no request can pass between the check and the count.
    const col = kind === 'taps' ? 'taps' : 'other';
    const got = await db.prepare(`INSERT INTO meter_day (device, day, ${col}) VALUES (?, ?, 1)
        ON CONFLICT (device, day) DO UPDATE SET ${col} = ${col} + 1 WHERE ${col} < ? RETURNING ${col} AS n`)
        .bind(device, day, FREE[col]).first();
    return got ? { ok: true, kind } : { ok: false, reason: col };
}

// After the reply: what it cost, for the owner's view and the visitors' money limits.
export async function meterRecord(env, { device, owner, provider, model, usage, now }) {
    const db = env.DB, day = today(now), cost = costMicro(provider, model, usage);
    await ensureSchema(db);
    const stmts = [db.prepare(`INSERT INTO meter_model (day, owner, provider, model, requests, input_tokens, output_tokens, cost_micro) VALUES (?, ?, ?, ?, 1, ?, ?, ?)
        ON CONFLICT (day, owner, provider, model) DO UPDATE SET requests = requests + 1, input_tokens = input_tokens + excluded.input_tokens,
        output_tokens = output_tokens + excluded.output_tokens, cost_micro = cost_micro + excluded.cost_micro`)
        .bind(day, owner ? 1 : 0, provider, String(model).slice(0, 64), Math.round(usage.input) || 0, Math.round(usage.output) || 0, cost)];
    if (!owner) stmts.push(db.prepare(`INSERT INTO meter_day (device, day, cost_micro) VALUES (?, ?, ?)
        ON CONFLICT (device, day) DO UPDATE SET cost_micro = cost_micro + excluded.cost_micro`).bind(device, day, cost));
    await db.batch(stmts);
    return cost;
}

// Token usage from a provider's reply text: a JSON reply or an event stream (the last usage in it wins: Gemini repeats a growing one).
// { input, output, cached, estimated } or null when the reply has none.
function usageFrom(obj) {
    if (!obj || typeof obj !== 'object') return null;
    const u = obj.usage || (obj.response && obj.response.usage) || (obj.x_groq && obj.x_groq.usage);
    if (u && typeof u === 'object') {
        if (Number.isFinite(u.input_tokens)) return { input: u.input_tokens, output: Number(u.output_tokens) || 0,
            cached: Number(u.input_tokens_details && u.input_tokens_details.cached_tokens) || 0 };
        if (Number.isFinite(u.prompt_tokens)) return { input: u.prompt_tokens, output: Number(u.completion_tokens) || 0,
            cached: Number(u.prompt_tokens_details && u.prompt_tokens_details.cached_tokens) || 0 };
    }
    const g = obj.usageMetadata;
    if (g && Number.isFinite(g.promptTokenCount)) return { input: g.promptTokenCount,
        output: (Number(g.candidatesTokenCount) || 0) + (Number(g.thoughtsTokenCount) || 0), cached: Number(g.cachedContentTokenCount) || 0 };
    return null;
}
export function parseUsage(text) {
    text = String(text || '');
    try { const u = usageFrom(JSON.parse(text)); if (u) return u; } catch (e) { /* an event stream */ }
    let last = null;
    for (const line of text.split('\n')) {
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (!data || data === '[DONE]') continue;
        try { last = usageFrom(JSON.parse(data)) || last; } catch (e) { /* a broken event */ }
    }
    return last;
}
// No usage in the reply (a stream that does not report it): about four characters a token, pictures left out.
export function estimateUsage(requestText, replyText) {
    const plain = s => String(s || '').replace(/data:[a-z]+\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/g, '');
    return { input: Math.ceil(plain(requestText).length / 4), output: Math.ceil(plain(replyText).length / 4), cached: 0, estimated: true };
}

// What this device has left today, for the app's own line («Безкоштовно сьогодні: …»).
export async function meterStatus(env, device) {
    const db = env.DB, day = today();
    await ensureSchema(db);
    const [d, p, dev, g] = await Promise.all([
        db.prepare(`SELECT taps, other, cost_micro FROM meter_day WHERE device = ? AND day = ?`).bind(device, day).first(),
        db.prepare(`SELECT COUNT(*) AS n FROM meter_page WHERE device = ?`).bind(device).first(),
        db.prepare(`SELECT free FROM meter_device WHERE device = ?`).bind(device).first(),
        db.prepare(`SELECT COALESCE(SUM(cost_micro), 0) AS s FROM meter_model WHERE day = ? AND owner = 0`).bind(day).first()
    ]);
    return {
        day, free: !dev || !!dev.free,
        taps: { used: d ? d.taps : 0, limit: FREE.taps },
        pages: { used: p ? p.n : 0, limit: FREE.pages },
        other: { used: d ? d.other : 0, limit: FREE.other },
        paused: !!(g && g.s >= FREE.globalMicro) || !!(d && d.cost_micro >= FREE.deviceMicro)
    };
}
// The owner's view: spend by model today and this month, the owner's own and all visitors' apart.
export async function meterSpend(env) {
    const db = env.DB, day = today(), month = day.slice(0, 7);
    await ensureSchema(db);
    const rows = sql => db.prepare(sql).bind(day, month + '-%').all().then(r => (r && r.results) || []);
    const [byModel, devices] = await Promise.all([
        rows(`SELECT CASE WHEN day = ? THEN 1 ELSE 0 END AS today, owner, provider, model, SUM(requests) AS requests, SUM(input_tokens) AS input_tokens,
            SUM(output_tokens) AS output_tokens, SUM(cost_micro) AS cost_micro FROM meter_model WHERE day LIKE ? GROUP BY 1, owner, provider, model ORDER BY cost_micro DESC`),
        db.prepare(`SELECT COUNT(*) AS n FROM meter_day WHERE day = ?`).bind(day).first()
    ]);
    const sum = (t, o) => byModel.filter(r => (t === null || r.today === t) && r.owner === o).reduce((s, r) => s + r.cost_micro, 0);
    const monthRows = new Map();
    for (const r of byModel) {
        const k = `${r.owner}|${r.provider}|${r.model}`, m = monthRows.get(k) || { owner: !!r.owner, provider: r.provider, model: r.model, requests: 0, usd: 0 };
        m.requests += r.requests; m.usd += r.cost_micro / 1e6; monthRows.set(k, m);
    }
    return {
        day, month,
        today: { owner: sum(1, 1) / 1e6, visitors: sum(1, 0) / 1e6, visitorDevices: devices ? devices.n : 0 },
        monthTotal: { owner: sum(null, 1) / 1e6, visitors: sum(null, 0) / 1e6 },
        models: [...monthRows.values()].sort((a, b) => b.usd - a.usd).slice(0, 12),
        limits: { ...FREE }
    };
}
