// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// A ladybug (owner 2026-12-08): its own easter egg, apart from the ants (js/ants.js) and with its own switch «Сонечко»
// (owner: «окрема анімація … можна було включити або мурашки, або сонечко»). After a break (the screen off ≥ 1 min) a
// seven-spot ladybug flies in and lands on the page. Then it lives there: crawls, stops to clean its antennae, airs its
// wings, looks about, hops a short flight to another spot, nibbles a letter or a picture (the bite stays until the page is
// drawn again, as the ants' do), and at last flies off over the edge. It is meant to be touched («бажаний досвід,
// контактний»):
//   tap        the tablet buzzes (navigator.vibrate: Android, not iPhone) and it runs away from the finger; tapped again and
//              again (tapsToLeave), it has had enough and flies off;
//   flick      it takes off the way it was flicked, flies a short arc and lands again somewhere else;
//   hold       it plays dead: legs and antennae tucked in, a drop of yellow at its knees; let go, it lies still a few
//              seconds, then comes to and runs;
//   a touch near it (not on it) startles it: it runs.
// A page turn: up it goes and lands again. Touches on it reach nothing underneath (no word, translation or page turn).
// No ladybug with reduced motion, during AI work, with a panel open or with no book. window.__ladybug is the test hook.
(function () {
    'use strict';
    const R = window.ReaderAnts;
    if (!R || !R.kit) return;
    const K = R.kit, NS = 'http://www.w3.org/2000/svg';
    const KEY = 'reader_ladybug';           // '0' = off; anything else (nothing stored) = on
    const cfg = { idleMs: 60 * 1000, stayMs: [50000, 75000], nibbleAfterMs: [6000, 12000], nibbles: 2, chewMs: 2600, landMs: 1500,
        foldMs: 450, openMs: 380, speed: 22, habitMs: [2500, 6000], groomMs: [1400, 2400], peekMs: 1000, runSpeed: 150, runMs: [800, 1300],
        holdMs: 550, deadMs: [2600, 4200], flickPx: 22, tapsToLeave: 4, startlePx: 90, kind: null,
        buzz: { tap: [35], dead: [20, 60, 60], flick: [15, 30, 15], leave: [25, 35, 45] } };

    Object.assign(I18N, {
        // the 🐞 is the row's icon (index.html): menu titles carry no emoji (tests/menu_labels_browser.py)
        mLadybug: { uk: 'Сонечко', en: 'Ladybug', fr: 'Coccinelle', ru: 'Божья коровка', zh: '瓢虫', ko: '무당벌레', hi: 'लेडीबग',
            ga: 'Bóín Dé', es: 'Mariquita', ar: 'الدعسوقة' },
        mLadybugDesc: { uk: 'Після перерви на сторінку сідає сонечко; торкніться — втече, змахніть — перелетить, потримайте — завмре',
            en: 'After a break a ladybug lands on the page; tap it and it runs, flick it and it flies, hold it and it plays dead',
            fr: 'Après une pause, une coccinelle se pose sur la page ; touchez-la, elle fuit ; balayez-la, elle s’envole ; maintenez-la, elle fait la morte',
            ru: 'После перерыва на страницу садится божья коровка; коснитесь — убежит, смахните — перелетит, подержите — замрёт',
            zh: '休息回来后，一只瓢虫落在页面上；轻点它会跑开，轻扫它会飞走，按住它会装死',
            ko: '쉬었다 돌아오면 무당벌레가 페이지에 내려앉습니다. 누르면 도망가고, 쓸어 넘기면 날아가고, 길게 누르면 죽은 척합니다',
            hi: 'विराम के बाद पन्ने पर एक लेडीबग बैठती है; छूने पर भागती है, झटकने पर उड़ती है, दबाए रखने पर मरने का नाटक करती है',
            ga: 'Tar éis sosa, tuirlingíonn bóín Dé ar an leathanach; bain léi agus rithfidh sí, scuab í agus eitleoidh sí, coinnigh í agus ligfidh sí uirthi go bhfuil sí marbh',
            es: 'Tras una pausa, una mariquita se posa en la página; tócala y huye, deslízala y vuela, mantenla pulsada y se hace la muerta',
            ar: 'بعد استراحة تحطّ دعسوقة على الصفحة؛ المسها فتهرب، اسحبها فتطير، اضغط عليها مطوّلًا فتتظاهر بالموت' }
    });

    const enabled = () => readStored(KEY) !== '0';
    const blockedBy = () => enabled() ? K.pageBusy() : 'off';
    const rand = (a, b) => a + Math.random() * (b - a);
    const ease = (p) => { p = Math.min(1, Math.max(0, p)); return p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; };
    const HIT = 48, BODY = 30;   // touch area; the bug itself is drawn 30 × 24 px
    // Its real size (owner 2026-12-11: «збільшити метелика і сонечко до розмірів реальних»): a seven-spot ladybird is about
    // 7 mm long. A CSS pixel is about 1/160 inch on a phone or tablet and about 1/96 inch on a computer screen, so about 6.3 or
    // 3.8 px a millimetre: 44 px on a tablet. Never drawn smaller than before; the touch area grows with it (at most 1.6×).
    const REAL_MM = 7;
    function realScale() {
        let perMm = 3.8;
        try { if (window.matchMedia && matchMedia('(pointer: coarse)').matches) perMm = 6.3; } catch (e) { /* no media queries */ }
        return Math.max(1, (REAL_MM * perMm) / BODY);
    }
    let lb = null, raf = 0, watch = 0, gone = '', last = 0, hiddenAt = null;
    const counts = { visits: 0, vibrations: 0, taps: 0, runs: 0, flicks: 0, dead: 0, hops: 0, grooms: 0, peeks: 0, looks: 0, startles: 0, refused: 0 };
    // Chrome lets a page vibrate only once it has been tapped (user activation), and a finger counts as a tap when it is
    // lifted, not when it comes down: the very first touch of a freshly loaded page (the ladybug is often the first thing
    // touched after the screen comes on) is refused on pointerdown. A refused buzz is tried again when the finger lifts.
    let pendingBuzz = null;
    function buzz(kind) {
        let ok = false;
        try { ok = !!(navigator.vibrate && navigator.vibrate(cfg.buzz[kind])); } catch (e) { /* not allowed here */ }
        if (ok) { counts.vibrations++; pendingBuzz = null; } else { counts.refused++; pendingBuzz = kind; }
        return ok;
    }
    const retryBuzz = () => { if (pendingBuzz) { const k = pendingBuzz; pendingBuzz = null; try { if (navigator.vibrate && navigator.vibrate(cfg.buzz[k])) counts.vibrations++; } catch (e) {} } };
    for (const type of ['pointerup', 'touchend', 'click']) window.addEventListener(type, retryBuzz, { capture: true, passive: true });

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
                '<circle cx="36.5" cy="12.6" r=".55" fill="#141414"/><circle cx="36.5" cy="19.4" r=".55" fill="#141414"/></g>' +
            // playing dead, a ladybug lets out a drop of bitter yellow blood at its knees: two tiny drops at the pronotum's edge
            '<g class="lb-drops" fill="#f2c230" stroke="#b8860b" stroke-width=".2" opacity="0"><circle cx="24.6" cy="8.4" r=".95"/><circle cx="24.6" cy="23.6" r=".95"/></g>';
        return svg;
    }

    function make() {
        const el = document.createElement('div');
        el.className = 'ladybug'; el.setAttribute('aria-hidden', 'true');
        const shadow = document.createElement('div'); shadow.className = 'lb-shadow';
        const svg = drawing();
        el.appendChild(shadow); el.appendChild(svg);
        const real = realScale(), hit = Math.round(HIT * Math.min(real, 1.6));
        el.style.width = el.style.height = `${hit}px`;
        const b = { el, svg, shadow, real, hit, x: 0, y: 0, heading: 0, stage: 'air', t0: 0, scale: 1, wings: 1, phase: 0, pause: 0, turn: 0, nextTurn: 0,
            nibbleAt: 0, nibblesLeft: cfg.nibbles, habitAt: 0, goal: null, bite: null, leaveAt: 0, why: '', bites: 0, taps: 0, press: null,
            air: null, run: null, look: 0, deadUntil: 0, tuck: 0, stages: [],
            ely: [...svg.querySelectorAll('.lb-ely')], hw: svg.querySelector('.lb-hw'), legs: [...svg.querySelectorAll('.lb-legs')],
            ant: svg.querySelector('.lb-antennae'), seam: svg.querySelector('.lb-seam'), drops: svg.querySelector('.lb-drops') };
        const swallow = (e) => { e.stopPropagation(); if (e.cancelable) e.preventDefault(); };
        el.addEventListener('pointerdown', (e) => { swallow(e); press(b, e); });
        el.addEventListener('pointermove', (e) => { swallow(e); drag(b, e); });
        el.addEventListener('pointerup', (e) => { swallow(e); release(b, e, false); });
        el.addEventListener('pointercancel', (e) => { swallow(e); release(b, e, true); });
        for (const type of ['click', 'dblclick', 'mousedown', 'mouseup', 'contextmenu', 'touchstart', 'touchmove', 'touchend', 'selectstart', 'dragstart'])
            el.addEventListener(type, swallow, { passive: false });
        return b;
    }

    // ---- touches ----
    const flying = (b) => b.stage === 'open' || b.stage === 'fly' || b.stage === 'air' || b.stage === 'lift';
    function press(b, e) {
        if (flying(b) || b.press) return;
        try { b.el.setPointerCapture(e.pointerId); } catch (err) { /* a synthetic pointer */ }
        b.press = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), wasDead: b.stage === 'dead' };
        buzz('tap');
        if (b.stage === 'chew') b.nibblesLeft = Math.max(0, b.nibblesLeft - 1);
        if (b.stage !== 'dead') setStage(b, 'freeze');   // a finger on it: it goes still
        schedule();
    }
    function drag(b, e) {
        const p = b.press; if (!p || p.id !== e.pointerId) return;
        p.x = e.clientX; p.y = e.clientY;
        const dx = p.x - p.x0, dy = p.y - p.y0, d = Math.hypot(dx, dy);
        if (d < cfg.flickPx || b.stage === 'dead') return;
        // flicked: off the way the finger went, as far as it went fast, and down again on the screen
        b.press = null; counts.flicks++; buzz('flick');
        const v = d / Math.max(40, performance.now() - p.t0), far = Math.max(150, Math.min(420, 140 + v * 260));
        hop(b, b.x + dx / d * far, b.y + dy / d * far, 'flick');
    }
    function release(b, e, cancelled) {
        const p = b.press; if (!p || p.id !== e.pointerId) return;
        b.press = null;
        const now = performance.now();
        if (b.stage === 'dead') {
            if (p.wasDead && !cancelled && now - p.t0 < cfg.holdMs) wake(b, p.x0, p.y0);   // a tap on a «dead» one: it gives up and runs
            else b.deadUntil = now + rand(cfg.deadMs[0], cfg.deadMs[1]);
            return;
        }
        if (b.stage !== 'freeze') return;
        if (cancelled) { setStage(b, 'crawl'); return; }
        b.taps++; counts.taps++;
        if (b.taps >= cfg.tapsToLeave) { buzz('leave'); takeOff(b, 'touch', p.x0, p.y0); return; }
        runFrom(b, p.x0, p.y0);
    }
    // A touch on the page near it, not on it: it runs.
    window.addEventListener('pointerdown', (e) => {
        const b = lb;
        if (!b || flying(b) || b.press || b.stage === 'dead' || (e.target && e.target.closest && e.target.closest('.ladybug'))) return;
        if (Math.hypot(e.clientX - b.x, e.clientY - b.y) > cfg.startlePx) return;
        counts.startles++; runFrom(b, e.clientX, e.clientY);
    }, { capture: true, passive: true });

    function setStage(b, s) { b.stage = s; b.t0 = performance.now(); b.stages.push(s); if (b.stages.length > 40) b.stages.shift(); }
    function runFrom(b, fx, fy) {
        counts.runs++;
        b.run = { dir: Math.atan2(b.y - fy, b.x - fx) + rand(-0.35, 0.35), ms: rand(cfg.runMs[0], cfg.runMs[1]) };
        b.heading = b.run.dir; setStage(b, 'run'); schedule();
    }
    function wake(b, fx, fy) { b.deadUntil = 0; b.tuck = 0; runFrom(b, fx, fy); }

    // A short flight to (x, y) on the screen, then down again.
    function hop(b, x, y, why) {
        const { w, h } = K.view(), m = 50;
        x = Math.max(K.SAFE.side + m, Math.min(w - K.SAFE.side - m, x)); y = Math.max(K.SAFE.top + m, Math.min(h - K.SAFE.bottom - m, y));
        counts.hops++; b.why = why; b.tuck = 0; b.deadUntil = 0;
        const d = Math.hypot(x - b.x, y - b.y);
        b.air = { from: { x: b.x, y: b.y }, to: { x, y }, ms: Math.max(700, Math.min(1800, d * 3.2)), s0: 1, peak: Math.min(0.75, 0.3 + d / 600), sway: rand(-1, 1) * Math.min(60, d * 0.25) };
        setStage(b, 'lift'); schedule();
    }

    // From over an edge of the screen to a free spot of the page.
    function come() {
        if (lb || blockedBy()) return false;
        const { w, h } = K.view(), b = make();
        K.ensureLayer().appendChild(b.el);
        const to = { x: rand(K.SAFE.side + 60, w - K.SAFE.side - 60), y: rand(K.SAFE.top + 60, h - K.SAFE.bottom - 60) };
        const from = [{ x: -40, y: rand(0, h) }, { x: w + 40, y: rand(0, h) }, { x: rand(0, w), y: -40 }, { x: rand(0, w), y: h + 40 }][Math.floor(Math.random() * 4)];
        b.x = from.x; b.y = from.y; b.heading = Math.atan2(to.y - from.y, to.x - from.x); b.scale = 1.7; b.wings = 1;
        b.air = { from, to, ms: cfg.landMs, s0: 1.7, peak: 0, sway: rand(-1, 1) * 40 };
        setStage(b, 'air'); b.sig = K.pageSignature();
        b.leaveAt = b.t0 + rand(cfg.stayMs[0], cfg.stayMs[1]); b.nibbleAt = b.t0 + cfg.landMs + rand(cfg.nibbleAfterMs[0], cfg.nibbleAfterMs[1]);
        b.habitAt = b.t0 + cfg.landMs + rand(cfg.habitMs[0], cfg.habitMs[1]);
        lb = b; counts.visits++; gone = '';
        draw(b, b.t0); schedule();
        return true;
    }

    // Off over the edge for good: away from the finger, or to the nearest edge.
    function takeOff(b, why, fx, fy) {
        if (b.stage === 'open' || b.stage === 'fly') return;
        b.why = why; b.press = null; b.tuck = 0; setStage(b, 'open');
        const { w, h } = K.view();
        const dir = fx != null ? Math.atan2(b.y - fy, b.x - fx) : [[b.x, Math.PI], [w - b.x, 0], [b.y, -Math.PI / 2], [h - b.y, Math.PI / 2]].sort((p, q) => p[0] - q[0])[0][1];
        b.flyDir = dir + rand(-0.3, 0.3);
        schedule();
    }

    function remove() {
        if (!lb) return;
        lb.el.remove(); lb = null;
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
        clearTimeout(watch); watch = 0; last = 0;
    }

    function schedule() {
        if (raf || !lb || document.visibilityState === 'hidden') return;
        raf = requestAnimationFrame(frame);
        clearTimeout(watch);
        watch = setTimeout(() => { if (raf && document.visibilityState !== 'hidden') { cancelAnimationFrame(raf); raf = 0; frame(performance.now()); } }, 250);
    }

    function draw(b, now) {
        b.el.style.transform = `translate3d(${(b.x - b.hit / 2).toFixed(1)}px, ${(b.y - b.hit / 2).toFixed(1)}px, 0) rotate(${b.heading.toFixed(3)}rad)`;
        b.svg.style.transform = `scale(${(b.scale * b.real).toFixed(3)})`;
        // wing cases swing out from their front corners; the hind wings unfold under them and beat
        const open = b.wings, a = open * 40;
        b.ely[0].style.transform = `rotate(${a.toFixed(1)}deg)`; b.ely[1].style.transform = `rotate(${(-a).toFixed(1)}deg)`;
        const beat = open > 0.6 ? 0.72 + 0.28 * Math.abs(Math.sin(now / 16)) : open;
        b.hw.style.opacity = String(Math.min(1, open * 1.4).toFixed(2)); b.hw.style.transform = `scale(${(0.4 + 0.6 * open).toFixed(2)}, ${beat.toFixed(2)})`;
        b.seam.style.opacity = String((1 - open).toFixed(2));
        // up in the air: the shadow falls further away, paler; the light comes from the upper left of the screen,
        // whichever way the bug faces (the element turns with it)
        const lift = Math.max(0, b.scale - 1), ox = 2 + lift * 30, oy = 3 + lift * 30, c = Math.cos(-b.heading), sn = Math.sin(-b.heading);
        b.shadow.style.transform = `translate(${(ox * c - oy * sn).toFixed(1)}px, ${(ox * sn + oy * c).toFixed(1)}px) scale(${((1 + lift * 0.3) * b.real).toFixed(2)})`;
        b.shadow.style.opacity = String(Math.max(0.08, 0.34 - lift * 0.4).toFixed(2));
        // legs: a tripod gait while it walks (fast when it runs), a scrub of the front legs while it cleans, tucked in when «dead»
        const walking = (b.stage === 'crawl' && b.pause <= 0) || b.stage === 'seek' || b.stage === 'run';
        const swing = walking ? Math.sin(b.phase) * (b.stage === 'run' ? 16 : 12) : b.stage === 'groom' ? Math.sin(now / 55) * 9 : 0;
        const tuck = b.tuck;
        b.legs[0].style.transform = `rotate(${swing.toFixed(1)}deg) scale(${(1 - 0.55 * tuck).toFixed(2)})`;
        b.legs[1].style.transform = `rotate(${(b.stage === 'groom' ? 0 : -swing).toFixed(1)}deg) scale(${(1 - 0.55 * tuck).toFixed(2)})`;
        b.legs[0].style.opacity = b.legs[1].style.opacity = String((1 - 0.85 * tuck).toFixed(2));
        const wig = b.stage === 'chew' ? Math.sin(now / 60) * 6 : b.stage === 'groom' ? Math.sin(now / 40) * 14 : b.stage === 'freeze' ? 0 : Math.sin(now / 260) * 7;
        b.ant.style.transform = `rotate(${wig.toFixed(1)}deg) scale(${(1 - 0.6 * tuck).toFixed(2)}, 1)`;
        b.drops.style.opacity = String(tuck > 0.9 ? 1 : 0);
    }

    function angleTo(from, to) { let d = to - from; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }
    // The nearest of a few letters (or pictures) about the page: it does not cross the whole screen for a bite.
    function nearestTarget(b) {
        let t = null;
        for (let i = 0; i < 8; i++) { const c = K.findTarget(cfg.kind || null); if (c && (!t || Math.hypot(c.x - b.x, c.y - b.y) < Math.hypot(t.x - b.x, t.y - b.y))) t = c; }
        return t;
    }
    // One of its own habits, now and then while it crawls.
    function habit(b, now, name) {
        const pick = name || (() => { const r = Math.random(); return r < 0.32 ? 'groom' : r < 0.55 ? 'peek' : r < 0.8 ? 'look' : 'hop'; })();
        b.habitAt = now + rand(cfg.habitMs[0], cfg.habitMs[1]);
        if (pick === 'groom') { counts.grooms++; b.dur = rand(cfg.groomMs[0], cfg.groomMs[1]); setStage(b, 'groom'); }
        else if (pick === 'peek') { counts.peeks++; setStage(b, 'peek'); }
        else if (pick === 'look') { counts.looks++; b.look = b.heading + (Math.random() < 0.5 ? -1 : 1) * rand(1, 2.6); setStage(b, 'look'); }
        else {
            // A real other spot: near an edge a random direction could be clamped back to almost where it sat (CI, 2026-12-10:
            // a hop that landed 40 px away), so of a few directions the one that stays furthest after clamping is taken.
            const { w, h } = K.view(), m = 50, d = rand(110, 240);
            const clampX = x => Math.max(K.SAFE.side + m, Math.min(w - K.SAFE.side - m, x)), clampY = y => Math.max(K.SAFE.top + m, Math.min(h - K.SAFE.bottom - m, y));
            let best = null;
            for (let i = 0; i < 6; i++) {
                const a = rand(0, Math.PI * 2), x = clampX(b.x + Math.cos(a) * d), y = clampY(b.y + Math.sin(a) * d), far = Math.hypot(x - b.x, y - b.y);
                if (!best || far > best.far) best = { x, y, far };
                if (far >= 100) break;
            }
            hop(b, best.x, best.y, 'hop');
        }
        return pick;
    }

    function frame(now) {
        raf = 0; clearTimeout(watch); watch = 0;
        const b = lb; if (!b) return;
        const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; last = now;
        const { w, h } = K.view(), e = now - b.t0;
        if (!flying(b)) {
            const why = blockedBy();
            if (why) takeOff(b, why === 'off' ? 'off' : 'blocked');
            else if (K.pageSignature() !== b.sig) { b.sig = K.pageSignature(); hop(b, rand(80, w - 80), rand(100, h - 120), 'page'); }   // the sheet moved under it
            else if (now >= b.leaveAt && !b.press && (b.stage === 'crawl' || b.stage === 'look')) takeOff(b, 'time');
        }
        const keep = () => { b.x = Math.max(20, Math.min(w - 20, b.x)); b.y = Math.max(20, Math.min(h - 20, b.y)); };
        const stage = b.stage;
        if (stage === 'air' || stage === 'lift') {
            // 'lift': wing cases open first; 'air': gliding to its spot, bigger (nearer the eye) mid-way, wings beating
            if (stage === 'lift') { b.wings = Math.min(1, e / cfg.openMs); if (e >= cfg.openMs) setStage(b, 'air'); }
            else {
                const A = b.air, q = ease(e / A.ms), dx = A.to.x - A.from.x, dy = A.to.y - A.from.y, d = Math.hypot(dx, dy) || 1, arc = Math.sin(q * Math.PI);
                b.x = A.from.x + dx * q - dy / d * A.sway * arc; b.y = A.from.y + dy * q + dx / d * A.sway * arc;
                b.scale = A.s0 + (1 - A.s0) * q + A.peak * arc; b.wings = 1;
                b.heading += angleTo(b.heading, Math.atan2(dy, dx)) * Math.min(1, dt * 6);
                if (e >= A.ms) { b.x = A.to.x; b.y = A.to.y; b.scale = 1; b.air = null; setStage(b, 'fold'); }
            }
        } else if (stage === 'fold') {
            b.wings = 1 - Math.min(1, e / cfg.foldMs);
            if (e >= cfg.foldMs) { b.wings = 0; setStage(b, 'crawl'); b.pause = rand(0.4, 1); }
        } else if (stage === 'crawl') {
            if (b.pause > 0) b.pause -= dt;
            else {
                b.nextTurn -= dt;
                if (b.nextTurn <= 0) { b.turn = rand(-1.6, 1.6); b.nextTurn = rand(0.5, 1.6); if (Math.random() < 0.3) b.pause = rand(0.5, 1.8); }
                b.heading += (b.turn + rand(-0.8, 0.8)) * dt;
                const m = 50;
                if (b.x < m || b.x > w - m || b.y < m || b.y > h - m) b.heading += angleTo(b.heading, Math.atan2(h / 2 - b.y, w / 2 - b.x)) * Math.min(1, dt * 3);
                b.x += Math.cos(b.heading) * cfg.speed * dt; b.y += Math.sin(b.heading) * cfg.speed * dt; keep();
                b.phase += dt * cfg.speed * 0.5;
            }
            if (b.nibblesLeft > 0 && now >= b.nibbleAt) {
                const t = nearestTarget(b);
                if (t) { b.goal = t; setStage(b, 'seek'); b.pause = 0; } else b.nibbleAt = now + 1500;
            } else if (now >= b.habitAt) habit(b, now);
        } else if (stage === 'seek') {
            // its mouth to the letter (the head is ~14 px ahead of its middle at the drawn size)
            const t = b.goal, hx = b.x + Math.cos(b.heading) * 14 * b.real, hy = b.y + Math.sin(b.heading) * 14 * b.real, d = Math.hypot(t.x - hx, t.y - hy), dir = Math.atan2(t.y - b.y, t.x - b.x);
            if (d < 2.5) { setStage(b, 'chew'); b.bite = K.makeBite(t); b.chewDir = dir; }
            else if (e > 25000) { setStage(b, 'crawl'); b.nibblesLeft = 0; }
            else {
                b.heading += angleTo(b.heading, dir) * Math.min(1, dt * (d < 30 ? 9 : 3));
                const v = Math.min(cfg.speed + 10, d * 3 + 6);
                b.x += Math.cos(b.heading) * v * dt; b.y += Math.sin(b.heading) * v * dt; b.phase += dt * v * 0.5;
            }
        } else if (stage === 'chew') {
            const q = e / cfg.chewMs;
            K.growBite(b.bite, q >= 0.85 ? 3 : q >= 0.55 ? 2 : q >= 0.2 ? 1 : 0);
            b.heading = b.chewDir + Math.sin(now / 90) * 0.1;
            if (q >= 1) {
                K.growBite(b.bite, 3); b.bites++; b.nibblesLeft--; setStage(b, 'crawl');
                b.heading = b.chewDir + Math.PI + rand(-0.9, 0.9); b.pause = rand(0.6, 1.4); b.nibbleAt = now + rand(cfg.nibbleAfterMs[0], cfg.nibbleAfterMs[1]);
                b.habitAt = Math.max(b.habitAt, now + 1500);
            }
        } else if (stage === 'groom') {
            // stops and scrubs its antennae with its front legs
            if (e >= b.dur) { setStage(b, 'crawl'); b.pause = rand(0.2, 0.6); }
        } else if (stage === 'peek') {
            // lifts its wing cases a little, a glimpse of the hind wings, and folds them again: airing its wings
            const q = e / cfg.peekMs; b.wings = 0.3 * Math.sin(Math.min(1, q) * Math.PI) * (0.8 + 0.2 * Math.sin(now / 30));
            if (q >= 1) { b.wings = 0; setStage(b, 'crawl'); }
        } else if (stage === 'look') {
            // turns on the spot, as if looking about
            const d = angleTo(b.heading, b.look); b.heading += Math.sign(d) * Math.min(Math.abs(d), dt * 2.4); b.phase += dt * 6;
            if (Math.abs(d) < 0.02 || e > 2000) { setStage(b, 'crawl'); b.pause = rand(0.3, 0.9); }
        } else if (stage === 'run') {
            // scurries off, zig-zagging, slowing down; turned back from the edges of the screen
            const R = b.run, q = Math.min(1, e / R.ms), v = cfg.runSpeed * (1 - 0.7 * q), m = 40;
            R.dir += Math.sin(now / 120) * dt * 2;
            if (b.x < m || b.x > w - m || b.y < m || b.y > h - m) R.dir += angleTo(R.dir, Math.atan2(h / 2 - b.y, w / 2 - b.x)) * Math.min(1, dt * 6);
            b.heading += angleTo(b.heading, R.dir) * Math.min(1, dt * 10);
            b.x += Math.cos(b.heading) * v * dt; b.y += Math.sin(b.heading) * v * dt; keep(); b.phase += dt * v * 0.5;
            if (q >= 1) { b.run = null; setStage(b, 'crawl'); b.pause = rand(0.6, 1.5); b.habitAt = Math.max(b.habitAt, now + 1500); }
        } else if (stage === 'freeze') {
            // the finger is on it: still, antennae laid back; held long enough, it plays dead
            if (b.press && e >= cfg.holdMs) { counts.dead++; buzz('dead'); setStage(b, 'dead'); b.deadUntil = 0; }
        } else if (stage === 'dead') {
            if (!(!b.press && b.deadUntil && now >= b.deadUntil)) b.tuck = Math.min(1, b.tuck + dt * 5);
            if (!b.press && b.deadUntil && now >= b.deadUntil) {
                // it comes to: legs out, a twitch, and off
                b.tuck = Math.max(0, b.tuck - dt * 3);
                b.heading += Math.sin(now / 35) * dt * 1.5;
                if (b.tuck <= 0) runFrom(b, b.x - Math.cos(b.heading) * 30, b.y - Math.sin(b.heading) * 30);
            }
        } else if (stage === 'open') {
            b.heading += angleTo(b.heading, b.flyDir) * Math.min(1, dt * 8);
            b.wings = Math.min(1, e / cfg.openMs);
            if (e >= cfg.openMs) setStage(b, 'fly');
        } else if (stage === 'fly') {
            // up and away, faster and faster, nearer the eye
            const v = 90 + e * 0.6;
            b.heading += angleTo(b.heading, b.flyDir) * Math.min(1, dt * 6);
            b.x += Math.cos(b.heading) * v * dt; b.y += Math.sin(b.heading) * v * dt;
            b.scale = Math.min(1.8, 1 + e / 900); b.wings = 1;
            if (b.x < -80 || b.x > w + 80 || b.y < -80 || b.y > h + 80) { gone = b.why; remove(); return; }
        }
        if (b.stage !== 'dead' && b.stage !== stage) b.tuck = 0;
        draw(b, now);
        schedule();
    }

    // ---- comes after a break: the screen off at least idleMs, then on again (as the ants do) ----
    function back() {
        if (hiddenAt === null || document.visibilityState === 'hidden') return;
        const away = Date.now() - hiddenAt;
        hiddenAt = null;
        if (away >= cfg.idleMs) setTimeout(come, 250);   // a moment after the screen lights up, so its landing is seen
    }
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); remove(); return; }
        back();
    });
    document.addEventListener('resume', back);
    window.addEventListener('pageshow', (e) => { if (e.persisted) back(); });
    window.addEventListener('resize', () => { if (lb && !flying(lb)) { const { w, h } = K.view(); lb.x = Math.min(lb.x, w - 20); lb.y = Math.min(lb.y, h - 20); } });

    // ---- the switch in the menu (Settings → App) ----
    function syncSwitch() {
        const btn = document.getElementById('btn-ladybug');
        if (btn) btn.setAttribute('aria-checked', String(enabled()));
    }
    const btn = document.getElementById('btn-ladybug');
    if (btn) btn.addEventListener('click', () => {
        writeStored(KEY, enabled() ? '0' : '1');
        if (!enabled()) remove();
        syncSwitch();
    });
    syncSwitch();
    window.addEventListener('storage', (e) => { if (e.key === KEY) syncSwitch(); });

    // ---- test hook (tests/ladybug_browser.py) ----
    window.__ladybug = {
        cfg, blockedBy,
        come: () => come(), realScale: () => realScale(),
        flyAway: () => { if (lb) takeOff(lb, 'test'); return !!lb; },
        nibbleNow: (kind) => { if (!lb) return false; cfg.kind = kind || null; lb.nibblesLeft = Math.max(1, lb.nibblesLeft); lb.nibbleAt = 0; return true; },
        habit: (name) => lb && lb.stage === 'crawl' ? habit(lb, performance.now(), name) : null,
        put: (x, y) => { if (!lb) return false; lb.x = x; lb.y = y; lb.pause = 3; draw(lb, performance.now()); return true; },
        quiet: () => { if (lb) { lb.habitAt = Infinity; lb.nibbleAt = Infinity; lb.leaveAt = Infinity; } return !!lb; },
        state: () => lb ? { here: true, stage: lb.stage, x: lb.x, y: lb.y, scale: lb.scale, wings: lb.wings, tuck: lb.tuck, bites: lb.bites, taps: lb.taps,
            why: lb.why, looping: !!raf, stages: lb.stages.slice(), counts: { ...counts } }
            : { here: false, gone, looping: !!raf, counts: { ...counts } }
    };
})();
