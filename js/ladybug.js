// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// A ladybug (owner 2026-12-08): with the ants (js/ants.js), now and then a seven-spot ladybug flies in and lands on the page,
// folds its wings, crawls about the page and the screen, nibbles a letter or a picture (the bite stays until the page is
// drawn again, as the ants' do), and after a while opens its wing cases and flies off over the edge. A finger on it: the
// tablet vibrates (where the browser can: Android, not iPhone) and it spreads its wings and flies off at once; the touch
// starts nothing underneath. Same switch «Мурашки», same rules: no ladybug with reduced motion, during AI work or with no book.
(function () {
    'use strict';
    const R = window.ReaderAnts;
    if (!R || !R.kit) return;
    const K = R.kit, NS = 'http://www.w3.org/2000/svg';
    const cfg = { chance: 0.5, stayMs: [22000, 32000], nibbleAfterMs: [4000, 8000], nibbles: 2, chewMs: 2600, landMs: 1500, foldMs: 450,
        openMs: 380, speed: 22, vibrate: [25, 35, 45] };
    const rand = (a, b) => a + Math.random() * (b - a);
    const ease = (p) => { p = Math.min(1, Math.max(0, p)); return p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; };
    const HIT = 48, BODY = 30;   // touch area; the bug itself is drawn 30 × 24 px
    let lb = null, raf = 0, watch = 0, vibrations = 0, visits = 0;

    // ---- the drawing: a seven-spot ladybug seen from above, head to the right (+x), 40 × 32 user units ----
    function drawing() {
        const svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('viewBox', '0 0 40 32'); svg.setAttribute('width', String(BODY)); svg.setAttribute('height', String(BODY * 0.8));
        svg.setAttribute('class', 'lb-svg'); svg.setAttribute('aria-hidden', 'true');
        const leg = (x, up) => { const s = up ? -1 : 1; return `<path d="M${x} ${16 + s * 6} L${x + (x > 20 ? 3 : -2.5)} ${16 + s * 11} L${x + (x > 20 ? 5.5 : -5.5)} ${16 + s * 14.5}"/>`; };
        // the elytron (wing case) of the upper side; the lower one is its mirror
        const ely = 'M24 16 L24 6.6 C19 4.2 9.2 4 5 7.8 C2.6 10.2 3 13.8 3.8 16 Z';
        const spots = '<circle cx="17.6" cy="10.6" r="2.15"/><circle cx="10.2" cy="9.6" r="1.75"/><circle cx="10.8" cy="13.9" r="1.45"/><path d="M24 16 L24 13.7 A2.3 2.3 0 0 0 21.7 16 Z"/>';
        svg.innerHTML =
            '<defs><radialGradient id="lb-red" cx="42%" cy="30%" r="80%"><stop offset="0" stop-color="#ff7a57"/><stop offset=".5" stop-color="#dc2412"/><stop offset="1" stop-color="#7d0a04"/></radialGradient></defs>' +
            '<g class="lb-legs lb-legs-a" fill="none" stroke="#141414" stroke-width=".95" stroke-linecap="round" stroke-linejoin="round">' + leg(24, true) + leg(15, false) + leg(9, true) + '</g>' +
            '<g class="lb-legs lb-legs-b" fill="none" stroke="#141414" stroke-width=".95" stroke-linecap="round" stroke-linejoin="round">' + leg(24, false) + leg(15, true) + leg(9, false) + '</g>' +
            // the hind wings, folded under the wing cases until it flies: thin, see-through, veined
            '<g class="lb-hw" fill="rgba(238,228,206,.62)" stroke="rgba(110,90,70,.55)" stroke-width=".3">' +
                '<path d="M22 13 C16 1 2 -6 -7 -2 C-4 5 8 11 22 14.6 Z"/><path d="M20 12.6 C13 5 3 -1 -4 -1 M17 12.8 C11 8.5 4 5.5 -2.5 3.5" fill="none"/>' +
                '<path d="M22 19 C16 31 2 38 -7 34 C-4 27 8 21 22 17.4 Z"/><path d="M20 19.4 C13 27 3 33 -4 33 M17 19.2 C11 23.5 4 26.5 -2.5 28.5" fill="none"/>' +
            '</g>' +
            '<ellipse cx="15" cy="16" rx="12" ry="10.6" fill="#0d0d0d"/>' +
            `<g class="lb-ely lb-ely-up"><path d="${ely}" fill="url(#lb-red)"/><g fill="#111">${spots}</g><ellipse cx="13" cy="8.6" rx="5.2" ry="1.5" fill="#fff" opacity=".38" transform="rotate(-8 13 8.6)"/></g>` +
            `<g class="lb-ely lb-ely-down"><g transform="matrix(1 0 0 -1 0 32)"><path d="${ely}" fill="url(#lb-red)"/><g fill="#111">${spots}</g></g><ellipse cx="13" cy="22.6" rx="4.2" ry="1.1" fill="#fff" opacity=".18"/></g>` +
            '<path class="lb-seam" d="M3.9 16 L24 16" stroke="#3a0602" stroke-width=".45"/>' +
            // the pronotum: black, with the two white patches at its front corners; the head with its pale spots
            '<path d="M23.4 8.6 C26.8 8.8 29.2 11.2 29.6 16 C29.2 20.8 26.8 23.2 23.4 23.4 Z" fill="#101010"/>' +
            '<ellipse cx="27" cy="11.2" rx="1.6" ry="1.15" fill="#f4f1e6"/><ellipse cx="27" cy="20.8" rx="1.6" ry="1.15" fill="#f4f1e6"/>' +
            '<ellipse cx="30.9" cy="16" rx="2.5" ry="3.1" fill="#090909"/><circle cx="31.5" cy="14.3" r=".62" fill="#e9e4d6"/><circle cx="31.5" cy="17.7" r=".62" fill="#e9e4d6"/>' +
            '<g class="lb-antennae" fill="none" stroke="#141414" stroke-width=".55" stroke-linecap="round"><path d="M32.8 14.7 L35 12.7 L36.3 12.6"/><path d="M32.8 17.3 L35 19.3 L36.3 19.4"/>' +
                '<circle cx="36.5" cy="12.6" r=".55" fill="#141414"/><circle cx="36.5" cy="19.4" r=".55" fill="#141414"/></g>';
        return svg;
    }

    function make() {
        const el = document.createElement('div');
        el.className = 'ladybug'; el.setAttribute('aria-hidden', 'true');
        const shadow = document.createElement('div'); shadow.className = 'lb-shadow';
        const svg = drawing();
        el.appendChild(shadow); el.appendChild(svg);
        const bug = { el, svg, shadow, x: 0, y: 0, heading: 0, stage: 'land', t0: 0, from: null, to: null, scale: 1, wings: 1, phase: 0,
            pause: 0, turn: 0, nextTurn: 0, nibbleAt: 0, nibblesLeft: cfg.nibbles, goal: null, bite: null, leaveAt: 0, why: '', bites: 0,
            ely: [...svg.querySelectorAll('.lb-ely')], hw: svg.querySelector('.lb-hw'), legs: [...svg.querySelectorAll('.lb-legs')], ant: svg.querySelector('.lb-antennae'), seam: svg.querySelector('.lb-seam') };
        const swallow = (e) => { e.stopPropagation(); if (e.cancelable) e.preventDefault(); };
        el.addEventListener('pointerdown', (e) => {
            swallow(e);
            if (bug.stage === 'open' || bug.stage === 'fly') return;
            // a finger on it: the tablet buzzes, and it is off
            try { if (navigator.vibrate && navigator.vibrate(cfg.vibrate)) vibrations++; } catch (err) { /* not allowed here */ }
            takeOff(bug, 'touch', e.clientX, e.clientY);
        });
        for (const type of ['pointerup', 'pointermove', 'pointercancel', 'click', 'dblclick', 'mousedown', 'mouseup', 'contextmenu', 'touchstart', 'touchmove', 'touchend', 'selectstart', 'dragstart'])
            el.addEventListener(type, swallow, { passive: false });
        return bug;
    }

    function draw(b, now) {
        b.el.style.transform = `translate3d(${(b.x - HIT / 2).toFixed(1)}px, ${(b.y - HIT / 2).toFixed(1)}px, 0) rotate(${b.heading.toFixed(3)}rad)`;
        b.svg.style.transform = `scale(${b.scale.toFixed(3)})`;
        // wing cases swing out from their front corners; the hind wings unfold under them and beat
        const open = b.wings, a = open * 40;
        b.ely[0].style.transform = `rotate(${a.toFixed(1)}deg)`; b.ely[1].style.transform = `rotate(${(-a).toFixed(1)}deg)`;
        const beat = open > 0.6 ? 0.72 + 0.28 * Math.abs(Math.sin(now / 16)) : open;
        b.hw.style.opacity = String(Math.min(1, open * 1.4).toFixed(2)); b.hw.style.transform = `scale(${(0.4 + 0.6 * open).toFixed(2)}, ${beat.toFixed(2)})`; b.seam.style.opacity = String((1 - open).toFixed(2));
        // up in the air: the shadow falls further away, paler
        const lift = Math.max(0, b.scale - 1);
        // the light comes from the upper left of the screen, whichever way the bug faces (the element turns with it)
        const ox = 2 + lift * 30, oy = 3 + lift * 30, c = Math.cos(-b.heading), sn = Math.sin(-b.heading);
        b.shadow.style.transform = `translate(${(ox * c - oy * sn).toFixed(1)}px, ${(ox * sn + oy * c).toFixed(1)}px) scale(${(1 + lift * 0.3).toFixed(2)})`;
        b.shadow.style.opacity = String(Math.max(0.08, 0.34 - lift * 0.4).toFixed(2));
        const walking = b.stage === 'crawl' && b.pause <= 0 || b.stage === 'seek';
        const swing = walking ? Math.sin(b.phase) * 12 : 0;
        b.legs[0].style.transform = `rotate(${swing.toFixed(1)}deg)`; b.legs[1].style.transform = `rotate(${(-swing).toFixed(1)}deg)`;
        b.ant.style.transform = `rotate(${(Math.sin(now / 260) * 7 + (b.stage === 'chew' ? Math.sin(now / 60) * 6 : 0)).toFixed(1)}deg)`;
    }

    // From over an edge of the screen to a free spot of the page.
    function come() {
        if (lb || K.blockedBy()) return false;
        const { w, h } = K.view(), b = make();
        K.ensureLayer().appendChild(b.el);
        b.to = { x: rand(K.SAFE.side + 40, w - K.SAFE.side - 40), y: rand(K.SAFE.top + 40, h - K.SAFE.bottom - 40) };
        const side = Math.floor(Math.random() * 4);
        b.from = [{ x: -40, y: rand(0, h) }, { x: w + 40, y: rand(0, h) }, { x: rand(0, w), y: -40 }, { x: rand(0, w), y: h + 40 }][side];
        b.x = b.from.x; b.y = b.from.y; b.heading = Math.atan2(b.to.y - b.from.y, b.to.x - b.from.x); b.scale = 1.7; b.wings = 1;
        b.stage = 'land'; b.t0 = performance.now(); b.sig = K.pageSignature();
        b.leaveAt = b.t0 + rand(cfg.stayMs[0], cfg.stayMs[1]); b.nibbleAt = b.t0 + cfg.landMs + rand(cfg.nibbleAfterMs[0], cfg.nibbleAfterMs[1]);
        lb = b; visits++;
        draw(b, b.t0); schedule();
        return true;
    }

    function takeOff(b, why, fx, fy) {
        if (b.stage === 'open' || b.stage === 'fly') return;
        b.why = why; b.stage = 'open'; b.t0 = performance.now(); b.pause = 0;
        const { w, h } = K.view();
        // away from the finger, or to the nearest edge
        const dir = fx != null ? Math.atan2(b.y - fy, b.x - fx) : [[b.x, Math.PI], [w - b.x, 0], [b.y, -Math.PI / 2], [h - b.y, Math.PI / 2]].sort((p, q) => p[0] - q[0])[0][1];
        b.flyDir = dir + rand(-0.3, 0.3);
        schedule();
    }

    function remove() {
        if (!lb) return;
        lb.el.remove(); lb = null;
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
        clearTimeout(watch); watch = 0;
    }

    function schedule() {
        if (raf || !lb || document.visibilityState === 'hidden') return;
        raf = requestAnimationFrame(frame);
        clearTimeout(watch);
        watch = setTimeout(() => { if (raf && document.visibilityState !== 'hidden') { cancelAnimationFrame(raf); raf = 0; frame(performance.now()); } }, 250);
    }

    let last = 0;
    function frame(now) {
        raf = 0; clearTimeout(watch); watch = 0;
        const b = lb; if (!b) return;
        const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; last = now;
        const { w, h } = K.view(), e = now - b.t0;
        if (b.stage !== 'open' && b.stage !== 'fly' && b.stage !== 'land') {
            if (K.pageSignature() !== b.sig) takeOff(b, 'page');
            else if (now >= b.leaveAt && b.stage !== 'chew') takeOff(b, 'time');
            else if (K.blockedBy()) takeOff(b, 'blocked');
        }
        if (b.stage === 'land') {
            // gliding down: big (near the eye) to its own size, wings beating, then down on the page
            const q = ease(e / cfg.landMs);
            b.x = b.from.x + (b.to.x - b.from.x) * q; b.y = b.from.y + (b.to.y - b.from.y) * q + Math.sin(q * Math.PI) * -26;
            b.scale = 1.7 - 0.7 * q; b.wings = 1;
            if (e >= cfg.landMs) { b.stage = 'fold'; b.t0 = now; b.scale = 1; }
        } else if (b.stage === 'fold') {
            b.wings = 1 - Math.min(1, e / cfg.foldMs);
            if (e >= cfg.foldMs) { b.wings = 0; b.stage = 'crawl'; b.t0 = now; b.pause = rand(0.4, 1); }
        } else if (b.stage === 'crawl') {
            if (b.pause > 0) b.pause -= dt;
            else {
                b.nextTurn -= dt;
                if (b.nextTurn <= 0) { b.turn = rand(-1.6, 1.6); b.nextTurn = rand(0.5, 1.6); if (Math.random() < 0.3) b.pause = rand(0.5, 1.8); }
                b.heading += (b.turn + rand(-0.8, 0.8)) * dt;
                const m = 40;
                if (b.x < m || b.x > w - m || b.y < m || b.y > h - m) b.heading += angleTo(b.heading, Math.atan2(h / 2 - b.y, w / 2 - b.x)) * Math.min(1, dt * 3);
                b.x = Math.max(20, Math.min(w - 20, b.x + Math.cos(b.heading) * cfg.speed * dt));
                b.y = Math.max(20, Math.min(h - 20, b.y + Math.sin(b.heading) * cfg.speed * dt));
                b.phase += dt * cfg.speed * 0.5;
            }
            if (b.nibblesLeft > 0 && now >= b.nibbleAt) {
                // the nearest of a few letters (or pictures) about the page: it does not cross the whole screen for a bite
                let t = null;
                for (let i = 0; i < 8; i++) { const c = K.findTarget(cfg.kind || null); if (c && (!t || Math.hypot(c.x - b.x, c.y - b.y) < Math.hypot(t.x - b.x, t.y - b.y))) t = c; }
                if (t) { b.goal = t; b.stage = 'seek'; b.t0 = now; b.pause = 0; } else b.nibbleAt = now + 1500;
            }
        } else if (b.stage === 'seek') {
            // its mouth to the letter (the head is ~14 px ahead of its middle)
            const t = b.goal, hx = b.x + Math.cos(b.heading) * 14, hy = b.y + Math.sin(b.heading) * 14, d = Math.hypot(t.x - hx, t.y - hy), dir = Math.atan2(t.y - b.y, t.x - b.x);
            if (d < 2.5 || e > 20000) {
                if (d < 2.5) { b.stage = 'chew'; b.t0 = now; b.bite = K.makeBite(t); b.chewDir = dir; } else { b.stage = 'crawl'; b.nibblesLeft = 0; }
            } else {
                b.heading += angleTo(b.heading, dir) * Math.min(1, dt * (d < 30 ? 9 : 3));
                const v = Math.min(cfg.speed + 6, d * 3 + 6);
                b.x += Math.cos(b.heading) * v * dt; b.y += Math.sin(b.heading) * v * dt; b.phase += dt * v * 0.5;
            }
        } else if (b.stage === 'chew') {
            const q = e / cfg.chewMs;
            K.growBite(b.bite, q >= 0.85 ? 3 : q >= 0.55 ? 2 : q >= 0.2 ? 1 : 0);
            b.heading = b.chewDir + Math.sin(now / 90) * 0.1;
            if (q >= 1) {
                K.growBite(b.bite, 3); b.bites++; b.nibblesLeft--; b.stage = 'crawl'; b.t0 = now;
                b.heading = b.chewDir + Math.PI + rand(-0.9, 0.9); b.pause = rand(0.6, 1.4); b.nibbleAt = now + rand(cfg.nibbleAfterMs[0], cfg.nibbleAfterMs[1]);
            }
        } else if (b.stage === 'open') {
            b.heading += angleTo(b.heading, b.flyDir) * Math.min(1, dt * 8);
            b.wings = Math.min(1, e / cfg.openMs);
            if (e >= cfg.openMs) { b.stage = 'fly'; b.t0 = now; }
        } else if (b.stage === 'fly') {
            // up and away, faster and faster, nearer the eye
            const v = 90 + e * 0.6;
            b.heading += angleTo(b.heading, b.flyDir) * Math.min(1, dt * 6);
            b.x += Math.cos(b.heading) * v * dt; b.y += Math.sin(b.heading) * v * dt;
            b.scale = Math.min(1.8, 1 + e / 900); b.wings = 1;
            if (b.x < -80 || b.x > w + 80 || b.y < -80 || b.y > h + 80) { gone = b.why; remove(); return; }
        }
        draw(b, now);
        schedule();
    }
    function angleTo(from, to) { let d = to - from; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }
    let gone = '';

    // ---- with the ants ----
    K.on('spawn', () => { if (!lb && Math.random() < cfg.chance) come(); });
    K.on('leave', (quick, why) => { if (lb && quick) takeOff(lb, why || 'ants'); });
    K.on('clear', () => remove());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') remove(); else schedule(); });

    // ---- test hook (tests/ladybug_browser.py) ----
    window.__ladybug = {
        cfg,
        come: () => come(),
        flyAway: () => { if (lb) takeOff(lb, 'test'); return !!lb; },
        nibbleNow: (kind) => { if (!lb) return false; cfg.kind = kind || null; lb.nibblesLeft = Math.max(1, lb.nibblesLeft); lb.nibbleAt = 0; return true; },
        state: () => lb ? { here: true, stage: lb.stage, x: lb.x, y: lb.y, scale: lb.scale, wings: lb.wings, bites: lb.bites, why: lb.why, looping: !!raf,
            rect: (r => ({ x: r.x, y: r.y, w: r.width, h: r.height }))(lb.el.getBoundingClientRect()), vibrations, visits }
            : { here: false, gone, vibrations, visits, looping: !!raf }
    };
})();
