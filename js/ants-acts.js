// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// Scenes for the ants (js/ants.js), owner 2026-12-07: «щоб кожного разу щось нове» — every visit plays one of them (or the
// classic nibbler/thief/fight), never the same twice in a row. Everything drawn here sits in #ants-layer over the page and
// lets touches through: the book under it is not changed, so selection, translation and reading aloud work as before.
// What a scene leaves on the page (a moved comma, a full stop in an «o», a word) stays like a bite until the page is drawn again.
(function () {
    'use strict';
    const R = window.ReaderAnts;
    if (!R) return;
    const set = (...xs) => new Set(xs.filter(Boolean));
    const ease = (p) => 1 - Math.pow(1 - Math.min(1, Math.max(0, p)), 3);
    const still = (a, on) => { a.pauseLeft = on ? 0.05 : 0; };   // legs still (place() draws no step while paused)
    const center = (b) => ({ x: b.left + b.width / 2, y: b.top + b.height / 2 });
    const fontPx = (t) => parseFloat(getComputedStyle(t.node.parentElement).fontSize) || 16;
    // A glyph put over the page at a point (its middle), kept until the page is drawn again.
    function putGlyph(K, t, x, y, px, anchorT, rot) {
        const g = K.glyph(t, px);
        g.classList.add('ant-glyph');
        Object.assign(g.style, { left: `${x.toFixed(1)}px`, top: `${y.toFixed(1)}px`, transform: `translate(-50%, -50%) rotate(${(rot || 0).toFixed(1)}deg)` });
        K.addOverlay(g, anchorT || t);
        return g;
    }
    function moveGlyph(g, x, y, rot) {
        g.style.left = `${x.toFixed(1)}px`; g.style.top = `${y.toFixed(1)}px`; g.style.transform = `translate(-50%, -50%) rotate(${(rot || 0).toFixed(1)}deg)`;
    }
    // One ant's errand: walk to a character, pull it out of the page, carry it to a place and put it down there.
    // job: { t, to: {x, y}, px, rot, stage } → true when finished.
    function errand(K, a, job, now, dt) {
        if (!job.stage) job.stage = 'go';
        const c = center(job.t.box);
        if (job.stage === 'go') {
            if (K.moveTo(a, c.x - 12, c.y + 4, 95, dt, 3)) { job.stage = 'tug'; job.t0 = now; }
            return false;
        }
        if (job.stage === 'tug') {
            a.heading = Math.atan2(c.y - a.y, c.x - a.x) + Math.sin(now / 45) * 0.3;
            if (now - job.t0 > 550) { K.steal(a, job.t, true); job.stage = 'carry'; }
            return false;
        }
        if (job.stage === 'carry') {
            // the letter is held ahead of the head: the ant stops short of the place
            const dx = job.to.x - a.x, dy = job.to.y - a.y, d = Math.hypot(dx, dy);
            if (d > 34) { K.moveTo(a, job.to.x - dx / d * 32, job.to.y - dy / d * 32, 75, dt, 2); return false; }
            K.dropLoot(a);
            job.placed = putGlyph(K, job.t, job.to.x, job.to.y, job.px, job.anchor, job.rot);
            job.stage = 'done'; job.t0 = now;
            return true;
        }
        return job.stage === 'done';
    }

    // 1. A bridge: some ants hold on to each other across the empty line between two paragraphs, another walks over them.
    R.registerAct('bridge', { ants: 4, start(K) {
        const g = K.findGap(); if (!g) return null;
        const A = K.ants, x = K.rand(g.x1 + 60, Math.max(g.x1 + 61, g.x2 - 60)), y0 = g.top - 6, y1 = g.bottom + 6, L = y1 - y0;
        const k = Math.max(2, Math.min(A.length - 1, Math.ceil(L / 17))), chain = A.slice(0, k), walkers = A.slice(k);
        const spot = (i) => ({ x: x + (i % 2 ? 1.5 : -1.5), y: y0 + (i + 0.5) * L / k });
        let stage = 'gather', t0 = 0, crossed = 0, w = 0;
        return {
            info: () => ({ stage, crossed, chain: chain.length }),
            step(now, dt) {
                if (stage === 'gather') {
                    let ok = true;
                    chain.forEach((a, i) => { const p = spot(i); if (!K.moveTo(a, p.x, p.y, 120, dt, 1.5)) ok = false; else { a.heading = Math.PI / 2; still(a, true); } });
                    walkers.forEach((a, i) => { if (!K.moveTo(a, x - 30 * i, y0 - 30, 110, dt, 2)) ok = false; });
                    if (ok) { stage = 'cross'; t0 = now; K.layer().appendChild(walkers[0].el); }
                    return set(...chain, ...walkers);
                }
                if (stage === 'cross') {
                    chain.forEach((a, i) => { a.heading = Math.PI / 2 + Math.sin(now / 160 + i) * 0.06; still(a, true); });
                    const a = walkers[w], down = w % 2 === 0, ty = down ? y1 + 30 : y0 - 30;
                    // careful steps over the others, swaying
                    if (K.moveTo(a, x + Math.sin(now / 140) * 1.2, ty, 30, dt, 2)) {
                        crossed++; w++;
                        if (w < walkers.length && crossed < 3) K.layer().appendChild(walkers[w].el); else { stage = 'rest'; t0 = now; }
                    }
                    return set(...chain, ...walkers);
                }
                if (stage === 'rest' && now - t0 > 700) { chain.forEach(a => still(a, false)); this.done = true; }
                return set(...chain);
            }
        };
    } });

    // 2. Football: the full stop at the end of a sentence is rolled like a ball, passed, and «scored» into an «o».
    R.registerAct('ball', { ants: 3, start(K) {
        const p = K.findGlyph((c, v, i) => c === '.' && i > 0 && /\p{L}/u.test(v[i - 1]), 1); if (!p) return null;
        let o = null;
        for (let k = 0; k < 10 && !o; k++) { const q = K.findGlyph((c) => 'oOоО'.includes(c)); if (q && Math.hypot(q.box.left - p.box.left, q.box.top - p.box.top) > 110) o = q; }
        if (!o) return null;
        const [A, B, G] = K.ants, d = Math.max(3.5, p.box.height * 0.2);
        const ball = { x: p.box.left + p.box.width / 2, y: p.box.bottom - p.box.height * 0.27 }, goal = center(o.box);
        K.makeHole(p);
        const el = document.createElement('div'); el.className = 'ant-ball';
        Object.assign(el.style, { width: `${d}px`, height: `${d}px`, background: p.ink });
        K.addOverlay(el, o);
        const draw = () => { el.style.transform = `translate(${(ball.x - d / 2).toFixed(1)}px, ${(ball.y - d / 2).toFixed(1)}px)`; };
        draw();
        const mid = { x: (ball.x + goal.x) / 2, y: (ball.y + goal.y) / 2 }, nx = -(goal.y - ball.y), ny = goal.x - ball.x, nl = Math.hypot(nx, ny) || 1;
        const S = { x: mid.x + nx / nl * 45, y: mid.y + ny / nl * 45 };
        const keeperAt = { x: goal.x + (ball.x - goal.x) / Math.hypot(ball.x - goal.x, ball.y - goal.y) * 28, y: goal.y + (ball.y - goal.y) / Math.hypot(ball.x - goal.x, ball.y - goal.y) * 28 };
        let stage = 'line-up', t0 = 0, from = null, to = null, scored = false;
        const roll = (now, ms) => { const q = ease((now - t0) / ms); ball.x = from.x + (to.x - from.x) * q; ball.y = from.y + (to.y - from.y) * q; draw(); return q >= 1; };
        return {
            info: () => ({ stage, scored }),
            step(now, dt) {
                const face = (a, q) => { a.heading = Math.atan2(q.y - a.y, q.x - a.x); };
                if (stage === 'line-up') {
                    const dx = S.x - ball.x, dy = S.y - ball.y, l = Math.hypot(dx, dy) || 1;
                    const ok1 = K.moveTo(A, ball.x - dx / l * 11, ball.y - dy / l * 11, 110, dt, 1.5);
                    const ok2 = K.moveTo(B, S.x, S.y, 110, dt, 2), ok3 = K.moveTo(G, keeperAt.x, keeperAt.y, 110, dt, 2);
                    if (ok2) face(B, ball); if (ok3) { face(G, ball); still(G, true); }
                    if (ok1 && ok2 && ok3) { stage = 'pass'; t0 = now; from = { ...ball }; to = { x: S.x - dx / l * 12, y: S.y - dy / l * 12 }; }
                    return set(A, B, G);
                }
                if (stage === 'pass') {
                    G.heading = Math.atan2(ball.y - G.y, ball.x - G.x) + Math.sin(now / 120) * 0.15;
                    if (roll(now, 900)) stage = 'set';
                    return set(A, B, G);
                }
                if (stage === 'set') {
                    const dx = goal.x - ball.x, dy = goal.y - ball.y, l = Math.hypot(dx, dy) || 1;
                    if (K.moveTo(B, ball.x - dx / l * 11, ball.y - dy / l * 11, 90, dt, 1.5)) { stage = 'shot'; t0 = now; from = { ...ball }; to = { ...goal }; face(B, goal); }
                    return set(A, B, G);
                }
                if (stage === 'shot') {
                    const q = (now - t0) / 1000;
                    if (q > 0.55) K.moveTo(G, keeperAt.x + nx / nl * 18, keeperAt.y + ny / nl * 18, 160, dt, 1);   // the keeper dives, too late
                    if (roll(now, 1000)) { scored = true; stage = 'cheer'; t0 = now; }
                    return set(A, B, G);
                }
                if (stage === 'cheer') {
                    A.heading += dt * 11; B.heading -= dt * 11; still(A, true); still(B, true); still(G, true);
                    G.heading = Math.atan2(goal.y - G.y, goal.x - G.x);
                    if (now - t0 > 1400) { [A, B, G].forEach(a => still(a, false)); this.done = true; }
                    return set(A, B, G);
                }
                return null;
            }
        };
    } });

    // 3. A word: the ants pull letters out of the page and lay them out as a short word in an empty line, often misspelt.
    const WORDS = ['ant', 'ants', 'read', 'book', 'love', 'tea', 'idea', 'nest', 'note', 'rest', 'bread', 'river', 'hello', 'merci', 'livre'];
    R.registerAct('word', { ants: 3, start(K) {
        const g = K.findGap(); if (!g) return null;
        let word = '', targets = [];
        for (const wd of WORDS.slice().sort(() => Math.random() - 0.5)) {
            const ts = [];
            for (const ch of wd) {
                let t = null;
                for (let k = 0; k < 6 && !t; k++) { const q = K.findGlyph((c) => c.toLowerCase() === ch); if (q && !ts.some(x => x.node === q.node && x.index === q.index) && Math.abs(center(q.box).y - (g.top + g.bottom) / 2) > 20) t = q; }
                if (!t) break; ts.push(t);
            }
            if (ts.length === wd.length) { word = wd; targets = ts; break; }
        }
        if (!word) return null;
        // more often than not, misspelt: two neighbours swapped
        const order = targets.map((_, i) => i);
        let misspelt = false;
        if (Math.random() < 0.65 && order.length > 2) { const k = Math.floor(Math.random() * (order.length - 1)); [order[k], order[k + 1]] = [order[k + 1], order[k]]; misspelt = order.some((v, i) => targets[v].ch.toLowerCase() !== word[i]); }
        const px = Math.round(fontPx(targets[0]) * 1.3), adv = px * 0.62, cx = (g.x1 + g.x2) / 2, cy = (g.top + g.bottom) / 2;
        const jobs = order.map((ti, slot) => ({ t: targets[ti], to: { x: cx + (slot - (order.length - 1) / 2) * adv, y: cy }, px, anchor: g.t, rot: K.rand(-6, 6) }));
        const A = K.ants, busy = new Map();
        let stage = 'work', t0 = 0, next = 0;
        return {
            info: () => ({ stage, word, laid: order.map(i => targets[i].ch).join(''), misspelt, placed: jobs.filter(j => j.placed).length }),
            step(now, dt) {
                if (stage === 'work') {
                    for (const a of A) if (!busy.get(a) && next < jobs.length) busy.set(a, jobs[next++]);
                    for (const a of A) { const j = busy.get(a); if (j && j.stage !== 'done' && errand(K, a, j, now, dt)) busy.set(a, null); }
                    if (jobs.every(j => j.stage === 'done')) { stage = 'admire'; t0 = now; }
                    return set(...A.filter(a => busy.get(a)));
                }
                if (stage === 'admire') {
                    A.forEach((a, i) => { const p = { x: cx + (i - 1) * 34, y: cy + px * 0.9 + 14 }; if (K.moveTo(a, p.x, p.y, 80, dt, 2)) { a.heading = -Math.PI / 2 + (i === 1 ? Math.sin(now / 90) * 0.4 : 0); still(a, true); } });
                    if (now - t0 > 2200) { A.forEach(a => still(a, false)); this.done = true; }
                    return set(...A);
                }
                return null;
            }
        };
    } });

    // 4. A comma: two ants tug it from both sides, and it jumps out to another place in the sentence.
    R.registerAct('comma', { ants: 3, start(K) {
        const c = K.findGlyph((ch) => ch === ',', 1); if (!c) return null;
        const to = K.charBox(c, (ch) => ch === ' ', 50); if (!to) return null;
        const [A, B] = K.ants, px = fontPx(c), p0 = center(c.box), p1 = { x: to.left + to.width / 2, y: p0.y + (to.top - c.box.top) };
        K.makeHole(c);
        const g = putGlyph(K, c, p0.x, p0.y, px);
        let stage = 'go', t0 = 0, pos = { ...p0 }, moved = false;
        return {
            info: () => ({ stage, moved }),
            step(now, dt) {
                if (stage === 'go') {
                    const ok = K.moveTo(A, p0.x - 14, p0.y + 2, 100, dt, 1.5) & K.moveTo(B, p0.x + 14, p0.y + 2, 100, dt, 1.5);
                    if (ok) { stage = 'tug'; t0 = now; }
                    return set(A, B);
                }
                if (stage === 'tug') {
                    const e = now - t0, jerk = Math.sin(e / 60), drift = Math.sin(e / 400) * 5;
                    pos = { x: p0.x + drift + jerk * 2, y: p0.y }; moveGlyph(g, pos.x, pos.y, jerk * 14);
                    A.x = pos.x - 14 - Math.max(0, jerk) * 3; A.y = p0.y + 2; A.heading = Math.sin(now / 37) * 0.3;
                    B.x = pos.x + 14 + Math.max(0, -jerk) * 3; B.y = p0.y + 2; B.heading = Math.PI + Math.sin(now / 41) * 0.3;
                    A.phase += dt * 40; B.phase += dt * 40;
                    if (e > 2600) { stage = 'fly'; t0 = now; }
                    return set(A, B);
                }
                if (stage === 'fly') {
                    const q = Math.min(1, (now - t0) / 750), arc = -4 * 46 * q * (1 - q);
                    moveGlyph(g, pos.x + (p1.x - pos.x) * q, pos.y + (p1.y - pos.y) * q + arc, 720 * q);
                    A.heading -= dt * 13; B.heading += dt * 13; still(A, true); still(B, true);   // both fall over
                    if (q >= 1) { moveGlyph(g, p1.x, p1.y, 0); moved = true; stage = 'look'; t0 = now; still(A, false); still(B, false); }
                    return set(A, B);
                }
                if (stage === 'look') {
                    const okA = K.moveTo(A, p1.x - 16, p1.y + 16, 90, dt, 2), okB = K.moveTo(B, p1.x + 16, p1.y + 16, 90, dt, 2);
                    if (okA) { A.heading = Math.atan2(p1.y - A.y, p1.x - A.x); still(A, true); } if (okB) { B.heading = Math.atan2(p1.y - B.y, p1.x - B.x); still(B, true); }
                    if (okA && okB && now - t0 > 1500) { still(A, false); still(B, false); this.done = true; }
                    return set(A, B);
                }
                return null;
            }
        };
    } });

    // 5. The queen (rare): a big ant comes; the others line up and bring her letters from the page as a tribute.
    R.registerAct('queen', { ants: 4, weight: 0.35, start(K) {
        const { w, h } = K.view(), Q = K.ants[0], workers = K.ants.slice(1);
        const qx = w / 2 + K.rand(-60, 60), qy = Math.max(K.SAFE.top + 60, Math.min(h - K.SAFE.bottom - 80, h * 0.42));
        const svg = Q.el.querySelector('.ant-svg'); svg.setAttribute('width', '46'); svg.setAttribute('height', '31');
        Q.el.classList.add('ant-queen');
        const crumb = Q.el.querySelector('.ant-crumb'); if (crumb) crumb.remove(); Q.carry = false;
        const wings = document.createElementNS(K.SVG_NS, 'g'); wings.setAttribute('class', 'ant-wings');
        // Her wings as a real young queen's (owner 2026-12-11: the old ovals did not read as wings): two pairs from the thorax,
        // long and clear, laid back over the gaster past its tip and a little apart, each with its veins, a dark outline
        // and the dark spot on the front edge (the pterostigma) that makes an insect wing a wing at a glance.
        const side = '<path class="ant-wing" d="M15.2 9.3 C11.4 7 5.6 4.6 1.4 4.9 C.2 5 .1 6.2 1.1 6.6 C5 8.1 10.4 9.2 15.2 9.7 Z"/>' +
            '<path class="ant-wing" d="M14.4 9.6 C11 8.6 6.6 7.6 3.2 7.8 C2.2 7.9 2.3 8.7 3.2 8.9 C6.8 9.4 10.6 9.8 14.4 9.9 Z"/>' +
            '<path class="ant-wing-vein" d="M15 9.4 C11.2 7.4 6.6 5.6 2.4 5.6 M12.6 8.6 C10 7.8 7.6 7.4 5.4 7.2 M9.4 7.6 L7.6 6.3"/>' +
            '<ellipse class="ant-wing-spot" cx="7.4" cy="5.9" rx="1.1" ry=".36" transform="rotate(14 7.4 5.9)"/>';
        wings.innerHTML = `<g>${side}</g><g transform="matrix(1 0 0 -1 0 20)">${side}</g>`;
        svg.appendChild(wings);
        const queue = (i) => ({ x: qx - 62 - i * 30, y: qy + 8 });
        const jobs = []; let stage = 'enter', t0 = 0, turn = 0, tributes = 0;
        return {
            info: () => ({ stage, tributes }),
            step(now, dt) {
                if (stage === 'enter') {
                    let ok = K.moveTo(Q, qx, qy, 38, dt, 2);
                    workers.forEach((a, i) => { const p = queue(i); if (!K.moveTo(a, p.x, p.y, 100, dt, 2)) ok = false; else { a.heading = 0; still(a, true); } });
                    if (ok) { Q.heading = Math.PI; still(Q, true); stage = 'tribute'; }
                    return set(Q, ...workers);
                }
                if (stage === 'tribute') {
                    Q.heading = Math.PI + Math.sin(now / 900) * 0.08;
                    const a = workers[turn];
                    workers.forEach((x, i) => { if (x !== a && !x.bow) { x.heading = 0; still(x, true); } });
                    if (!jobs[turn]) {
                        const t = K.findGlyph(); if (!t) { stage = 'bow'; t0 = now; return set(Q, ...workers); }
                        still(a, false);
                        jobs[turn] = { t, to: { x: qx - 38 + K.rand(-6, 6), y: qy + 26 + turn * 3 + K.rand(-4, 4) }, px: Math.round(fontPx(t) * 1.4), rot: K.rand(-25, 25) };
                    }
                    const j = jobs[turn];
                    if (j.stage !== 'done') errand(K, a, j, now, dt);
                    else if (now - j.t0 < 700) { a.heading = Math.atan2(qy - a.y, qx - a.x); still(a, true); }   // a bow
                    else {
                        const p = queue(turn);
                        if (K.moveTo(a, p.x, p.y, 90, dt, 2)) { tributes++; turn++; if (turn >= workers.length) { stage = 'bow'; t0 = now; } }
                    }
                    return set(Q, ...workers);
                }
                if (stage === 'bow') {
                    workers.forEach(x => { x.heading = Math.atan2(qy - x.y, qx - x.x); still(x, true); }); still(Q, true);
                    if (now - t0 > 1300) { workers.forEach(x => still(x, false)); this.done = true; }
                    return set(Q, ...workers);
                }
                return null;
            },
            stop() {}
        };
    } });

    // 6. Panic: a touch on the page does not send them off at once: they scatter from it, freeze, and creep back. Another
    // touch sends them away as usual. (The nibbler and the thief do their work as in the classic visit.)
    R.registerAct('panic', { classicRoles: true, start(K) {
        let touches = 0, fled = 0;
        const flee = new Map();
        return {
            info: () => ({ touches, fled, fleeing: flee.size }),
            touch(x, y, now) {
                if (touches >= 1) return false;
                touches++;
                for (const a of K.ants) if (!a.leaveSpeed) { flee.set(a, { x, y, t: now, home: { x: a.x, y: a.y } }); a.chase = false; a.tussle = null; a.tussling = false; }
                fled = flee.size;
                return true;
            },
            step(now, dt) {
                const { w, h } = K.view(), out = new Set();
                for (const [a, f] of flee) {
                    const e = now - f.t;
                    if (e < 900) {   // away from the finger, fast
                        const dir = Math.atan2(a.y - f.y, a.x - f.x); a.heading += K.angleTo(a.heading, dir) * Math.min(1, dt * 14);
                        a.x = Math.max(14, Math.min(w - 14, a.x + Math.cos(a.heading) * 280 * dt)); a.y = Math.max(14, Math.min(h - 14, a.y + Math.sin(a.heading) * 280 * dt));
                        a.phase += dt * 280 * 0.45; still(a, false);
                    } else if (e < 2300) { still(a, true); a.heading += Math.sin(now / 200 + a.phase) * dt * 0.6; }   // frozen, only the head turns
                    else if (e < 6500) {   // creeping back, stopping to look
                        const go = Math.sin(now / 260 + a.phase) > 0.1; still(a, !go);
                        if (go) K.moveTo(a, f.home.x, f.home.y, 18, dt, 3);
                    } else { still(a, false); flee.delete(a); continue; }
                    out.add(a);
                }
                return out;
            }
        };
    } });

    // 7. A sleeper: one ant steals a letter, lies down with it on a picture (or on the text) and falls asleep — Zzz; another
    // sneaks up and takes the letter; the sleeper wakes, spins round and gives chase.
    R.registerAct('sleeper', { ants: 3, start(K) {
        const pic = K.findPicture(), t = K.findGlyph(); if (!t) return null;
        let bed = pic ? center(pic.box) : null;
        if (!bed) { const t2 = K.findGlyph(); if (!t2) return null; bed = center(t2.box); }
        const [S, N, W] = K.ants;
        const zz = document.createElement('div'); zz.className = 'ant-zzz'; zz.setAttribute('aria-hidden', 'true');
        zz.innerHTML = '<span>z</span><span>z</span><span>Z</span>';
        const job = { t, to: null };
        let stage = 'fetch', t0 = 0, stolen = false;
        const drawZ = (now) => {
            [...zz.children].forEach((s, i) => { const q = ((now / 1600) + i / 3) % 1;
                s.style.transform = `translate(${(S.x + 6 + q * 14 + i * 3).toFixed(1)}px, ${(S.y - 14 - q * 30).toFixed(1)}px) scale(${(0.7 + q * 0.6).toFixed(2)})`; s.style.opacity = String((1 - q).toFixed(2)); });
        };
        return {
            info: () => ({ stage, stolen, pic: !!pic }),
            step(now, dt) {
                if (stage === 'fetch') {
                    const c = center(t.box);
                    if (!job.stage) job.stage = 'go';
                    if (job.stage === 'go' && K.moveTo(S, c.x - 12, c.y + 4, 90, dt, 3)) { job.stage = 'tug'; job.t0 = now; }
                    if (job.stage === 'tug') { S.heading = Math.atan2(c.y - S.y, c.x - S.x) + Math.sin(now / 45) * 0.3; if (now - job.t0 > 550) { K.steal(S, t, true); stage = 'bed'; } }
                    return set(S);
                }
                if (stage === 'bed') {
                    if (K.moveTo(S, bed.x, bed.y, 55, dt, 2)) { stage = 'sleep'; t0 = now; S.heading = K.rand(-0.4, 0.4); K.layer().appendChild(zz); }
                    return set(S);
                }
                if (stage === 'sleep') {
                    still(S, true); drawZ(now);
                    if (W && K.moveTo(W, bed.x + 70, bed.y + 40, 70, dt, 3)) { W.heading = Math.atan2(S.y - W.y, S.x - W.x); still(W, true); }
                    if (now - t0 > 1500) {
                        // the sneaker: slowly, stopping, to where the letter is held (ahead of the sleeper's head)
                        const lx = S.x + Math.cos(S.heading) * 44, ly = S.y + Math.sin(S.heading) * 44 + 18;
                        // from afar it simply walks up; the last stretch on tiptoe, stopping now and then
                        const far = Math.hypot(lx - N.x, ly - N.y) > 110, go = far || Math.sin(now / 300) > -0.2; still(N, !go);
                        if (go && K.moveTo(N, lx, ly, far ? 70 : 18, dt, 3)) { K.giveLoot(S, N); stolen = true; stage = 'wake'; t0 = now; still(N, false); N.hurry = 1.8; N.heading += Math.PI; }
                    }
                    return set(S, N, W);
                }
                if (stage === 'wake') {
                    drawZ(now);
                    if (now - t0 > 900) {
                        zz.remove(); S.heading += dt * 14; still(S, true);   // awake: it spins round, looking for its letter
                        if (now - t0 > 2100) { still(S, false); if (W) still(W, false); K.startChase(S, now); this.done = true; }
                    }
                    return set(S, W);
                }
                return null;
            },
            stop() { zz.remove(); }
        };
    } });

    // 8. A march: they line up in a column and march along a line of text and back along another; one keeps falling out of step.
    R.registerAct('march', { ants: 4, start(K) {
        // a line with room for the column: a few letters are tried, as one may sit in a narrow block (a heading, a note)
        const { w, h } = K.view();
        let t = null, x0 = 0, x1 = 0;
        for (let k = 0; k < 8 && !t; k++) {
            const c = K.findGlyph(); if (!c) continue;
            const r = c.el.getBoundingClientRect();
            x0 = Math.max(r.left, K.SAFE.side + 20); x1 = Math.min(r.right, w - K.SAFE.side - 20);
            if (x1 - x0 >= 220) t = c;
        }
        if (!t) return null;
        const y = center(t.box).y, dy = t.box.height * 2.2, y2 = y + dy < h - K.SAFE.bottom - 10 ? y + dy : y - dy;
        const pts = [{ x: x0, y }, { x: x1, y }, { x: x1, y: y2 }, { x: x0, y: y2 }];
        const segs = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y)), total = segs.reduce((s, v) => s + v, 0);
        const at = (s) => { s = Math.max(0, Math.min(total, s)); for (let i = 0; i < segs.length; i++) { if (s <= segs[i] || i === segs.length - 1) { const q = s / segs[i]; return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * q, y: pts[i].y + (pts[i + 1].y - pts[i].y) * q, dir: Math.atan2(pts[i + 1].y - pts[i].y, pts[i + 1].x - pts[i].x) }; } s -= segs[i]; } return pts[0]; };
        const A = K.ants, GAP = 28, n = A.length, lag = A[n - 1];
        let stage = 'line-up', s = (n - 1) * GAP, t0 = 0, missteps = 0, lagBy = 0, wasOut = false;
        return {
            info: () => ({ stage, progress: s / (total + (n - 1) * GAP), missteps }),
            step(now, dt) {
                if (stage === 'line-up') {
                    let ok = true;
                    A.forEach((a, i) => { const p = at(s - i * GAP); if (!K.moveTo(a, p.x, p.y, 120, dt, 2)) ok = false; else { a.heading = p.dir; still(a, true); } });
                    if (ok) { stage = 'march'; t0 = now; A.forEach(a => still(a, false)); }
                    return set(...A);
                }
                if (stage === 'march') {
                    s += 44 * dt;
                    const beat = (now - t0) / 1000 * 7;   // one step for all
                    const cyc = ((now - t0) / 1000) % 3.2, out = cyc < 1.3;
                    if (out && !wasOut) missteps++;
                    wasOut = out;
                    lagBy = out ? Math.min(24, lagBy + dt * 22) : Math.max(0, lagBy - dt * 40);
                    A.forEach((a, i) => {
                        const p = at(s - i * GAP - (a === lag ? lagBy : 0));
                        a.x = p.x; a.y = p.y; a.heading += K.angleTo(a.heading, p.dir) * Math.min(1, dt * 8);
                        a.phase = a === lag && out ? beat + Math.PI : a === lag && lagBy > 0 ? beat * 1.7 : beat;
                    });
                    if (s - (n - 1) * GAP >= total) { stage = 'halt'; t0 = now; }
                    return set(...A);
                }
                if (stage === 'halt') {
                    A.forEach(a => still(a, true));
                    if (now - t0 > 700) { A.forEach(a => still(a, false)); this.done = true; }
                    return set(...A);
                }
                return null;
            }
        };
    } });

    // 9. A seesaw: a dash (or a bracket lying on its back, like a rocker) taken out of the text, two ants rocking on its ends.
    R.registerAct('seesaw', { ants: 3, start(K) {
        const g = K.findGlyph((c) => '—–'.includes(c), 2) || K.findGlyph((c, v, i) => c === '-' && i > 0 && /\p{L}/u.test(v[i - 1]), 2) || K.findGlyph((c) => '()'.includes(c), 2);
        if (!g) return null;
        const [A, B] = K.ants, px = fontPx(g) * 1.6, c0 = center(g.box), bracket = '()'.includes(g.ch), base = bracket ? (g.ch === '(' ? -90 : 90) : 0;
        K.makeHole(g);
        const plank = putGlyph(K, g, c0.x, c0.y, px, null, base);
        const L = Math.max(16, (bracket ? px * 0.5 : Math.max(plank.offsetWidth, px * 0.5)) / 2 + 7);
        let stage = 'go', t0 = 0, swings = 0, last = 0;
        const ends = (ang) => ({ a: { x: c0.x - Math.cos(ang) * L, y: c0.y - Math.sin(ang) * L - 7 }, b: { x: c0.x + Math.cos(ang) * L, y: c0.y + Math.sin(ang) * L - 7 } });
        return {
            info: () => ({ stage, swings }),
            step(now, dt) {
                if (stage === 'go') {
                    const e = ends(0), ok = K.moveTo(A, e.a.x, e.a.y, 100, dt, 1.5) & K.moveTo(B, e.b.x, e.b.y, 100, dt, 1.5);
                    if (ok) { stage = 'swing'; t0 = now; }
                    return set(A, B);
                }
                if (stage === 'swing') {
                    const e0 = (now - t0) / 1000, ang = Math.sin(e0 * 2.4) * 0.38, e = ends(ang);
                    if (Math.sign(Math.sin(e0 * 2.4)) !== last) { last = Math.sign(Math.sin(e0 * 2.4)); swings++; }
                    moveGlyph(plank, c0.x, c0.y, base + ang * 180 / Math.PI);
                    A.x = e.a.x; A.y = e.a.y; B.x = e.b.x; B.y = e.b.y;
                    A.heading = ang + Math.sin(now / 200) * 0.1; B.heading = ang + Math.PI - Math.sin(now / 210) * 0.1; still(A, true); still(B, true);
                    if (e0 > 6.5) { stage = 'off'; t0 = now; moveGlyph(plank, c0.x, c0.y, base + K.rand(-12, 12)); still(A, false); still(B, false); }
                    return set(A, B);
                }
                if (stage === 'off') { this.done = true; return null; }
                return null;
            }
        };
    } });

    // 10. The repair squad: after the classic mischief (bites, a stolen letter, the fight for it), the ants mend the page —
    // the letter is carried back to its place, the bites are patched one by one — until the page is whole again.
    R.registerAct('repair', { classicRoles: true, start(K) {
        const t0 = performance.now();
        for (const a of K.ants) {
            if (a.nibbler) { a.nibbleAt = t0 + K.rand(1200, 2200); a.bitesLeft = 2; }
            if (a.thief) a.nibbleAt = t0 + K.rand(2600, 3800);
        }
        let stage = 'mischief', repaired = 0, damage = 0;
        const jobs = new Map();
        return {
            info: () => ({ stage, repaired, damage }),
            step(now, dt) {
                const A = K.ants.filter(a => !a.leaveSpeed);
                if (stage === 'mischief') {
                    const nib = A.find(a => a.nibbler), carrier = A.find(a => a.loot), calm = !A.some(a => a.chase || a.tussle || a.tussling);
                    const ready = (!nib || nib.task === 'done') && carrier && calm && now - t0 > 6000;
                    if ((ready || now - t0 > 24000) && K.bites.length) {
                        stage = 'repair'; damage = K.bites.length;
                        for (const a of A) { a.chase = false; a.tussle = null; a.tussling = false; a.task = 'done'; still(a, false); }
                    } else if (now - t0 > 24000) this.done = true;
                    return null;
                }
                if (stage === 'repair') {
                    const left = K.bites.filter(b => !b.fixing);
                    for (const a of A) {
                        let j = jobs.get(a);
                        if (!j) {
                            // the one with the letter takes it home; the others go to the nearest bite
                            const holes = left.filter(b => b.stolen && !b.overlay), bitesOnly = left.filter(b => !b.stolen);
                            const carried = A.some(x => x.loot), pool = carried ? bitesOnly : left;   // a letter gone off the screen: they patch its place
                            const pick = a.loot && holes.length ? holes[0] : (pool.length ? pool.sort((p, q) => Math.hypot(p.box.x - a.x, p.box.y - a.y) - Math.hypot(q.box.x - a.x, q.box.y - a.y))[0] : null);
                            if (!pick) continue;
                            pick.fixing = true; j = { b: pick, stage: 'go' }; jobs.set(a, j);
                        }
                        const b = j.b, p = b.stolen ? { x: b.box.x + b.box.w / 2, y: b.box.y + b.box.h / 2 } : { x: b.target.x, y: b.target.y };
                        if (j.stage === 'go') {
                            const off = a.loot ? 32 : 9;
                            if (K.moveTo(a, p.x - off, p.y + 3, 85, dt, 2)) { j.stage = 'work'; j.t0 = now; if (a.loot) K.dropLoot(a); }
                        } else if (j.stage === 'work') {
                            a.heading = Math.atan2(p.y - a.y, p.x - a.x) + Math.sin(now / 50) * 0.35; a.phase += dt * 30;
                            const q = (now - j.t0) / 1300; b.el.style.opacity = String(Math.max(0, 1 - q).toFixed(2));
                            if (q >= 1) { K.removeBite(b); repaired++; jobs.delete(a); }
                        }
                    }
                    if (!K.bites.length && !A.some(a => a.loot)) { stage = 'whole'; this.t1 = now; }
                    return set(...[...jobs.keys()]);
                }
                if (stage === 'whole') { if (now - this.t1 > 400) this.done = true; return null; }
                return null;
            }
        };
    } });
})();
