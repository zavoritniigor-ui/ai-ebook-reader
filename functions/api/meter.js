// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// Cloudflare Pages Function: /api/meter — what the usage meter (functions/_meter.js) knows about this device. GET only.
//   no D1 bound      -> { metered: false }
//   a visitor        -> { metered: true, owner: false, status: { taps, pages, other: {used, limit}, free, paused, day } }
//   the owner        -> { metered: true, owner: true, spend: { today, monthTotal, models, limits, ... } } (functions/_owner.js)
// Gives a new device its number cookie, so the first request already counts on the right device.
import { isOwner } from '../_owner.js';
import { metered, deviceOf, meterStatus, meterSpend } from '../_meter.js';

function json(body, status = 200, setCookie = '') {
    const res = new Response(JSON.stringify(body), { status, headers: {
        'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
    if (setCookie) res.headers.append('set-cookie', setCookie);
    return res;
}
export async function onRequestGet({ request, env }) {
    if (!metered(env)) return json({ metered: false });
    const device = deviceOf(request), owner = await isOwner(request, env);
    try {
        if (owner) return json({ metered: true, owner: true, spend: await meterSpend(env) }, 200, device.setCookie);
        return json({ metered: true, owner: false, status: await meterStatus(env, device.id) }, 200, device.setCookie);
    } catch (e) {
        return json({ metered: true, error: 'meter' }, 503, device.setCookie);
    }
}
