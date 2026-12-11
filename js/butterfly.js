// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// A butterfly (owner 2026-12-10: «Додай ще справжнього метелика, анімуй його як реального»): its own easter egg with its
// own switch «Метелик», apart from the ants (js/ants.js) and the ladybug (js/ladybug.js); it uses window.ReaderAnts.kit.
// After a break (the screen off ≥ 1 min) one of three butterflies (an orange milkweed-type with black veins, a rust-red one
// with eyespots, a cabbage white) flutters in over an edge and lands on the page. Drawn from above, as the reader looks down
// on the sheet, so a wing beat is a change of the wing's angle to the page, seen in perspective: the wing gets narrower as
// it rises, a thin edge when upright, and past upright the pale underside shows. How a real one does it:
//   flight      ~9 beats a second, a quick downstroke and a slower upstroke, the hind wings a little behind the fore
//               wings; the body bobs with every beat and is knocked a little off course, so the path wanders and jinks;
//               now and then a short glide with the wings held out; it banks into turns (one wing looks shorter); its
//               shadow on the page flaps with it and falls further away, fainter, the higher it is;
//   landing     slows, beats slower, drops, lands with the wings out, then folds them upright over its back;
//   at rest     after a while it opens them slowly flat to bask, now and then closes them halfway and opens them again,
//               turns on the spot, walks a few steps with the wings half up, flutters to another spot, or uncoils its
//               proboscis and «tastes» a letter;
//   touch       a tap: a light buzz (navigator.vibrate, Android) and it takes off away from the finger and lands
//               somewhere else (the rust-red one first flashes its eyespots); a flick sends it off the way it was flicked;
//               a finger held on it: it climbs onto the fingertip and rides along while the finger moves, slowly fanning,
//               and stays where it is put; a finger coming down near it scares it off; tapped again and again, it leaves.
// A page turn: it takes off and lands again. Touches on it reach nothing underneath. No butterfly with reduced motion,
// during AI work, with a panel open or with no book. window.__butterfly is the test hook.
(function () {
    'use strict';
    const R = window.ReaderAnts;
    if (!R || !R.kit) return;
    const K = R.kit, NS = 'http://www.w3.org/2000/svg';
    const KEY = 'reader_butterfly';          // '0' = off; anything else (nothing stored) = on
    const cfg = { idleMs: 60 * 1000, arriveDelayMs: 1800, stayMs: [45000, 75000], actMs: [3500, 8000], closedMs: [1200, 2800],
        sipAfterMs: [5000, 12000], sips: 2, sipMs: [2800, 4500], speed: 150, beatHz: 9, holdMs: 500, flickPx: 22, tapsToLeave: 4,
        startlePx: 110, species: null, kind: 'letter',
        buzz: { tap: [12], flick: [10, 25, 10], perch: [8], leave: [15, 30, 15] } };

    Object.assign(I18N, {
        // the 🦋 is the row's icon (index.html): menu titles carry no emoji (tests/menu_labels_browser.py)
        mButterfly: { uk: 'Метелик', en: 'Butterfly', fr: 'Papillon', ru: 'Бабочка', zh: '蝴蝶', ko: '나비', hi: 'तितली', ga: 'Féileacán',
            es: 'Mariposa', ar: 'الفراشة' },
        mButterflyDesc: { uk: 'Після перерви на сторінку сідає метелик; торкніться — злетить, потримайте палець — сяде на нього',
            en: 'After a break a butterfly lands on the page; tap it and it flies off, hold your finger on it and it climbs on',
            fr: 'Après une pause, un papillon se pose sur la page ; touchez-le, il s’envole ; laissez le doigt dessus, il y monte',
            ru: 'После перерыва на страницу садится бабочка; коснитесь — взлетит, задержите палец — сядет на него',
            zh: '休息回来后，一只蝴蝶落在页面上；轻点它会飞走，按住不放它会爬上你的手指',
            ko: '쉬었다 돌아오면 나비가 페이지에 내려앉습니다. 누르면 날아가고, 손가락을 대고 있으면 손가락 위로 올라옵니다',
            hi: 'विराम के बाद पन्ने पर एक तितली बैठती है; छूने पर उड़ जाती है, उँगली रखे रहें तो उस पर चढ़ जाती है',
            ga: 'Tar éis sosa, tuirlingíonn féileacán ar an leathanach; bain leis agus eitleoidh sé, coinnigh do mhéar air agus dreapfaidh sé uirthi',
            es: 'Tras una pausa, una mariposa se posa en la página; tócala y echa a volar, deja el dedo encima y se sube a él',
            ar: 'بعد استراحة تحطّ فراشة على الصفحة؛ المسها فتطير، أبقِ إصبعك عليها فتصعد إليه' }
    });

    const enabled = () => readStored(KEY) !== '0';
    const blockedBy = () => enabled() ? K.pageBusy() : 'off';
    const rand = (a, b) => a + Math.random() * (b - a);
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const angleTo = (from, to) => { let d = to - from; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
    const DEG = Math.PI / 180, HIT = 56, SIZE = 74;   // touch area; the drawing (wingspan about 70 px)
    // Its real size (owner 2026-12-11: «збільшити метелика і сонечко до розмірів реальних»): a wingspan of about 55 mm (the
    // white and the rust ones a little smaller, by their species size). A CSS pixel is about 1/160 inch on a phone or tablet
    // and about 1/96 inch on a computer screen, so about 6.3 or 3.8 px a millimetre. It may cover at most 45% of the shorter
    // side of the screen (on a phone a real one would hide the page), is never drawn smaller than before, and its touch
    // area grows with it (at most 1.6×).
    const REAL_SPAN_MM = 55, SPAN = 70;
    function realScale() {
        let perMm = 3.8;
        try { if (window.matchMedia && matchMedia('(pointer: coarse)').matches) perMm = 6.3; } catch (e) { /* no media queries */ }
        const { w, h } = K.view();
        return Math.max(1, Math.min(REAL_SPAN_MM * perMm, 0.45 * Math.min(w, h)) / SPAN);
    }
    let real = 1;
    let bf = null, raf = 0, watch = 0, gone = '', last = 0, hiddenAt = null, arriveTimer = 0;
    const counts = { visits: 0, vibrations: 0, refused: 0, taps: 0, flicks: 0, perches: 0, startles: 0, dodges: 0, hops: 0, sips: 0,
        fans: 0, walks: 0, turns: 0, glides: 0, flashes: 0 };
    // A vibrate() refused on touch-down (no user activation yet: the finger has not been lifted) is tried again on lift
    // (the same reason as in js/ladybug.js).
    let pendingBuzz = null;
    function buzz(kind) {
        let ok = false;
        try { ok = !!(navigator.vibrate && navigator.vibrate(cfg.buzz[kind])); } catch (e) { /* not allowed here */ }
        if (ok) { counts.vibrations++; pendingBuzz = null; } else { counts.refused++; pendingBuzz = kind; }
        return ok;
    }
    const retryBuzz = () => { if (pendingBuzz) { const k = pendingBuzz; pendingBuzz = null; try { if (navigator.vibrate && navigator.vibrate(cfg.buzz[k])) counts.vibrations++; } catch (e) {} } };
    for (const type of ['pointerup', 'touchend', 'click']) window.addEventListener(type, retryBuzz, { capture: true, passive: true });

    // ---- the drawing: seen from above, head to the right (+x), body along y = 0, viewBox -50 … 50 ----
    // The wings of the upper side (y < 0); the lower side is their mirror. Both wings of a side tilt together about the body.
    const FORE = [[2, -2], [6, -14], [12, -30], [20, -42], [22, -45.5], [18, -47.5], [13.5, -46.5], [6, -44.5], [-3.5, -39], [-8, -30.5], [-6.5, -21], [-2, -9], [2, -2]];
    const HIND = [[-1, -2], [-2.5, -14], [-6, -29], [-12, -33.5], [-18.5, -36.5], [-26.5, -30.5], [-30.5, -22], [-32.5, -15.5], [-26, -7.5], [-16, -4], [-9.5, -2], [-4, -1], [-1, -2]];
    const pathOf = (P) => `M${P[0]} ` + P.slice(1).reduce((s, p, i) => s + (i % 3 === 0 ? ' C' : ' ') + p.join(' '), '').trim() + ' Z';
    const bez = (P, k, t) => { const [a, b, c, d] = [P[k * 3], P[k * 3 + 1], P[k * 3 + 2], P[k * 3 + 3]], u = 1 - t;
        return [0, 1].map(i => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i]); };
    // points along a stretch of the outer margin, pulled `inset` units in towards the wing's base
    function along(P, k, n, inset, from = 0.08, to = 0.92) {
        const base = P[0], out = [];
        for (let i = 0; i < n; i++) { const [x, y] = bez(P, k, from + (to - from) * i / Math.max(1, n - 1)), d = Math.hypot(x - base[0], y - base[1]) || 1;
            out.push([x - (x - base[0]) / d * inset, y - (y - base[1]) / d * inset]); }
        return out;
    }
    const FORE_PATH = pathOf(FORE), HIND_PATH = pathOf(HIND);
    const inner = (P, s) => `translate(${P[0][0]} ${P[0][1]}) scale(${s}) translate(${-P[0][0]} ${-P[0][1]})`;
    const veins = (base, ends) => ends.map(([x, y]) => `M${base[0]} ${base[1]} Q${((base[0] + x) / 2 + (y - base[1]) * 0.06).toFixed(1)} ${((base[1] + y) / 2).toFixed(1)} ${x} ${y}`).join(' ');
    const FORE_VEINS = veins([2, -3], [[19, -44], [14, -46], [7, -44], [0, -41], [-5, -35], [-7.5, -27]]);
    const HIND_VEINS = veins([-1.5, -3], [[-10, -33], [-17, -35.5], [-24, -32], [-29.5, -24], [-31, -16], [-24, -8]]);
    const dots = (pts, r, fill) => pts.map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${fill}"/>`).join('');

    // Each species: the upper side of the two wings of one side (in the clip of its outline), the underside, the body colours.
    const SPECIES = {
        // an orange milkweed-type butterfly: orange cells between black veins, a black border with two rows of white dots
        orange: { size: 1, body: '#17110d', hair: '#3a2c22', spots: '#f3efe6', under: '#e4a560', underVein: '#3a2416',
            upper: () =>
                `<path d="${FORE_PATH}" fill="#1a120d"/><path d="${HIND_PATH}" fill="#1a120d"/>` +
                `<path d="${FORE_PATH}" transform="${inner(FORE, 0.83)}" fill="url(#bf-or)"/><path d="${HIND_PATH}" transform="${inner(HIND, 0.82)}" fill="url(#bf-or)"/>` +
                '<path d="M20 -42 C14 -40 8 -41 3 -38.5 L1 -42 C7 -45 14 -47 20 -42 Z" fill="#1a120d"/>' +
                `<path d="${FORE_VEINS} ${HIND_VEINS}" fill="none" stroke="#1a120d" stroke-width="1.25" stroke-linecap="round"/>` +
                '<path d="M2 -3 C1 -13 -2 -22 -5.5 -29" fill="none" stroke="#1a120d" stroke-width="1.6"/>' +
                dots(along(FORE, 2, 7, 1.6), 0.62, '#f3efe6') + dots(along(FORE, 2, 6, 3.6, 0.15, 0.85), 0.5, '#f3efe6') +
                dots(along(HIND, 1, 4, 1.6, 0.15, 0.9).concat(along(HIND, 2, 4, 1.6, 0.05, 0.6)), 0.62, '#f3efe6') +
                dots(along(HIND, 1, 3, 3.6, 0.3, 0.9), 0.5, '#f3efe6') +
                '<circle cx="12.5" cy="-41" r="1.15" fill="#f0a347"/><circle cx="9" cy="-40.6" r="1" fill="#f0a347"/><circle cx="15.6" cy="-42.8" r=".75" fill="#f3efe6"/><circle cx="5.5" cy="-39.8" r=".8" fill="#f3efe6"/>',
            defs: '<linearGradient id="bf-or" x1="0" y1="0" x2="0" y2="-1" gradientUnits="objectBoundingBox"><stop offset="0" stop-color="#c9520c"/><stop offset=".35" stop-color="#ec7a14"/><stop offset="1" stop-color="#f6a23a"/></linearGradient>' },
        // a rust-red butterfly with eyespots of blue and yellow on all four wings; dark, bark-like underneath
        rust: { size: 0.9, body: '#2a1c17', hair: '#5a3e30', spots: null, under: '#2e2522', underVein: '#57493f', flash: true,
            upper: () =>
                `<path d="${FORE_PATH}" fill="#4a362c"/><path d="${HIND_PATH}" fill="#4a362c"/>` +
                `<path d="${FORE_PATH}" transform="${inner(FORE, 0.9)}" fill="url(#bf-ru)"/><path d="${HIND_PATH}" transform="${inner(HIND, 0.88)}" fill="url(#bf-ru)"/>` +
                // the leading edge of the fore wing: dark bars on cream
                '<path d="M6 -16 L11 -28 M9 -22 L14 -33.5 M12.4 -29 L17 -38.5" stroke="#1d1411" stroke-width="2.2"/><path d="M8 -20 L10 -24.5 M11.5 -27 L13.2 -31" stroke="#e8d9b0" stroke-width="1.3"/>' +
                // fore wing eyespot: yellow ring, wine, black with blue flecks
                '<circle cx="11" cy="-38.2" r="6" fill="#e6c977"/><circle cx="11" cy="-38.2" r="4.6" fill="#6f2337"/><circle cx="11.6" cy="-38.8" r="3" fill="#191314"/>' +
                '<circle cx="9.6" cy="-39.6" r=".9" fill="#7aa6dc"/><circle cx="12.6" cy="-37.2" r=".8" fill="#7aa6dc"/><circle cx="11.8" cy="-40.4" r=".6" fill="#cfe0f2"/>' +
                // hind wing eyespot: a grey-brown ring, black, a blue field with white flecks
                '<circle cx="-18.5" cy="-25.5" r="8.4" fill="#9b928a"/><circle cx="-18.5" cy="-25.5" r="7.2" fill="#121012"/><circle cx="-18" cy="-26" r="5" fill="#46689a"/>' +
                '<circle cx="-18.4" cy="-25.6" r="2.4" fill="#141216"/><circle cx="-20" cy="-27.6" r=".8" fill="#e8eef7"/><circle cx="-16" cy="-24" r=".6" fill="#cfe0f2"/>' +
                `<path d="${FORE_VEINS} ${HIND_VEINS}" fill="none" stroke="#5e1a12" stroke-width=".45" opacity=".55"/>`,
            defs: '<radialGradient id="bf-ru" cx="0" cy="0" r="1.1" gradientUnits="objectBoundingBox" fx=".1" fy=".9"><stop offset="0" stop-color="#5a2a1e"/><stop offset=".3" stop-color="#9a2418"/><stop offset=".75" stop-color="#bd3420"/><stop offset="1" stop-color="#a62a1b"/></radialGradient>' },
        // a cabbage white: chalk white, a grey wing tip and two black spots on the fore wing, a grey dusting by the body
        white: { size: 0.82, body: '#1d1d1f', hair: '#d9d6cc', spots: null, under: '#e6e6b8', underVein: '#a8a87a',
            upper: () =>
                `<path d="${FORE_PATH}" fill="url(#bf-wh)"/><path d="${HIND_PATH}" fill="url(#bf-wh)"/>` +
                '<path d="M21.8 -45.2 C17 -44 12 -45 7 -44 C9 -40 14 -38.5 20 -40.5 C21.5 -42 22.2 -43.8 21.8 -45.2 Z" fill="#59595a" opacity=".92"/>' +
                '<circle cx="1.5" cy="-31" r="2.1" fill="#2b2b2c" opacity=".9"/><circle cx="-3.6" cy="-24.5" r="1.7" fill="#2b2b2c" opacity=".85"/>' +
                '<ellipse cx="-9" cy="-31" rx="2.2" ry="1.3" fill="#4a4a4b" opacity=".75" transform="rotate(-30 -9 -31)"/>' +
                `<path d="${FORE_VEINS} ${HIND_VEINS}" fill="none" stroke="#c9c3ae" stroke-width=".45"/>`,
            defs: '<radialGradient id="bf-wh" cx="0" cy="0" r="1.2" gradientUnits="userSpaceOnUse" gradientTransform="translate(0 -2) scale(40)"><stop offset="0" stop-color="#8d8c86"/><stop offset=".18" stop-color="#dedbd0"/><stop offset=".45" stop-color="#f6f4ec"/><stop offset="1" stop-color="#fbfaf5"/></radialGradient>' }
    };

    function sideMarkup(sp) {
        // a side's two wings: the upper surface, the underside (shown when the wing has turned past upright), a shade that
        // darkens the wing as it turns edge-on to the light
        return `<g class="bf-up" clip-path="url(#bf-clip)">${sp.upper()}</g>` +
            `<g class="bf-under" opacity="0"><path d="${FORE_PATH}" fill="${sp.under}"/><path d="${HIND_PATH}" fill="${sp.under}"/>` +
            `<path d="${FORE_VEINS} ${HIND_VEINS}" fill="none" stroke="${sp.underVein}" stroke-width=".5" opacity=".7"/></g>` +
            `<g class="bf-shade" opacity="0"><path d="${FORE_PATH}" fill="#000"/><path d="${HIND_PATH}" fill="#000"/></g>`;
    }
    function drawing(sp) {
        const svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('viewBox', '-50 -50 100 100'); svg.setAttribute('width', String(SIZE)); svg.setAttribute('height', String(SIZE));
        svg.setAttribute('class', 'bf-svg'); svg.setAttribute('aria-hidden', 'true');
        const leg = (pts, s) => `<path d="M${pts.map(p => `${p[0]} ${p[1] * s}`).join(' L')}"/>`;
        // four walking legs (the front pair of most butterflies is small and kept folded), thin, mostly under the wings
        const legs = [[[2.5, 2.4], [4.5, 6.2], [7.5, 7.6]], [[-0.5, 2.6], [-2.5, 6.6], [-5.5, 8.2]]];
        const hair = sp.hair;
        svg.innerHTML =
            `<defs>${sp.defs}<clipPath id="bf-clip"><path d="${FORE_PATH}"/><path d="${HIND_PATH}"/></clipPath>` +
                `<radialGradient id="bf-thx" cx="40%" cy="40%" r="70%"><stop offset="0" stop-color="${hair}"/><stop offset="1" stop-color="${sp.body}"/></radialGradient></defs>` +
            `<g class="bf-legs" fill="none" stroke="${sp.body}" stroke-width=".4" stroke-linecap="round" stroke-linejoin="round">${legs.map(l => leg(l, 1) + leg(l, -1)).join('')}</g>` +
            `<g class="bf-side bf-side-a">${sideMarkup(sp)}</g>` +
            `<g class="bf-side bf-side-b"><g transform="scale(1 -1)">${sideMarkup(sp)}</g></g>` +
            // the body: a long, ringed abdomen, a furry thorax, the head with its big eyes, clubbed antennae, the proboscis
            `<ellipse cx="-12.5" cy="0" rx="13" ry="2.5" fill="${sp.body}"/>` +
            `<path d="M-22 0 H-3 M-19 -1.6 V1.6 M-15.5 -2.1 V2.1 M-12 -2.4 V2.4 M-8.5 -2.5 V2.5 M-5 -2.4 V2.4" stroke="${hair}" stroke-width=".35" opacity=".55"/>` +
            (sp.spots ? `<circle cx="-14" cy="-1.1" r=".45" fill="${sp.spots}"/><circle cx="-9" cy="1.1" r=".45" fill="${sp.spots}"/><circle cx="1" cy="-1.9" r=".5" fill="${sp.spots}"/><circle cx="3.6" cy="1.8" r=".5" fill="${sp.spots}"/>` : '') +
            `<ellipse cx="2" cy="0" rx="5.4" ry="3.7" fill="url(#bf-thx)" stroke="${hair}" stroke-width=".5" stroke-dasharray=".4 .5"/>` +
            `<circle cx="8.6" cy="0" r="2.5" fill="${sp.body}"/><circle cx="9.4" cy="-1.9" r="1.35" fill="#3b2f22"/><circle cx="9.4" cy="1.9" r="1.35" fill="#3b2f22"/>` +
            '<circle cx="9.8" cy="-2.2" r=".35" fill="#fff" opacity=".6"/><circle cx="9.8" cy="1.6" r=".35" fill="#fff" opacity=".45"/>' +
            `<path class="bf-coil" d="M10.6 0 a1.1 1.1 0 1 1 1.4 0" fill="none" stroke="${sp.body}" stroke-width=".5"/>` +
            `<path class="bf-prob" d="M10.4 0 C14 .2 18 -.2 22.5 .4" fill="none" stroke="#4b3727" stroke-width=".55" stroke-linecap="round" opacity="0"/>` +
            `<g class="bf-ant" fill="none" stroke="${sp.body}" stroke-width=".6" stroke-linecap="round">` +
                `<path d="M10.2 -1.6 Q19 -5.5 28.5 -11"/><path d="M10.2 1.6 Q19 5.5 28.5 11"/>` +
                `<ellipse cx="29.3" cy="-11.5" rx="1.7" ry=".95" fill="${sp.body}" transform="rotate(-30 29.3 -11.5)"/><ellipse cx="29.3" cy="11.5" rx="1.7" ry=".95" fill="${sp.body}" transform="rotate(30 29.3 11.5)"/></g>`;
        return svg;
    }
    // its shadow on the page: the outline of the wings (flapping with them) and the body, blurred
    function shadowDrawing() {
        const svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('viewBox', '-50 -50 100 100'); svg.setAttribute('width', String(SIZE)); svg.setAttribute('height', String(SIZE));
        svg.setAttribute('class', 'bf-shadow-svg'); svg.setAttribute('aria-hidden', 'true');
        const side = `<path d="${FORE_PATH}"/><path d="${HIND_PATH}"/>`;
        svg.innerHTML = `<g fill="#000"><g class="bf-sh-a">${side}</g><g class="bf-sh-b"><g transform="scale(1 -1)">${side}</g></g><ellipse cx="-6" cy="0" rx="18" ry="3"/></g>`;
        return svg;
    }

    function make(name) {
        const sp = SPECIES[name];
        const el = document.createElement('div');
        el.className = 'butterfly bf-' + name; el.setAttribute('aria-hidden', 'true');
        const shadow = document.createElement('div'); shadow.className = 'bf-shadow';
        const ssvg = shadowDrawing(); shadow.appendChild(ssvg);
        const svg = drawing(sp);
        el.appendChild(shadow); el.appendChild(svg);
        const q = (s) => svg.querySelector(s);
        real = realScale();
        const hit = Math.round(HIT * Math.min(real, 1.6));
        el.style.width = el.style.height = `${hit}px`;
        const b = { el, svg, shadow, name, sp, real, hit, x: 0, y: 0, heading: 0, z: 0, stage: 'fly', t0: 0, theta: 0, thTarget: 0, thRate: 90,
            phase: 0, freq: cfg.beatHz, glide: 0, bank: 0, vx: 0, vy: 0, wander: 0, route: [], why: '', taps: 0, press: null,
            prob: 0, fan: 0, actAt: 0, leaveAt: 0, sipAt: 0, sipsLeft: cfg.sips, look: 0, walk: null, stages: [], sig: '', dodge: 0,
            sides: [...svg.querySelectorAll('.bf-side')].map(s => ({ g: s, up: s.querySelector('.bf-up'), under: s.querySelector('.bf-under'), shade: s.querySelector('.bf-shade') })),
            shSides: [ssvg.querySelector('.bf-sh-a'), ssvg.querySelector('.bf-sh-b')],
            legs: q('.bf-legs'), ant: q('.bf-ant'), probEl: q('.bf-prob'), coil: q('.bf-coil') };
        const swallow = (e) => { e.stopPropagation(); if (e.cancelable) e.preventDefault(); };
        el.addEventListener('pointerdown', (e) => { swallow(e); press(b, e); });
        el.addEventListener('pointermove', (e) => { swallow(e); drag(b, e); });
        el.addEventListener('pointerup', (e) => { swallow(e); release(b, e, false); });
        el.addEventListener('pointercancel', (e) => { swallow(e); release(b, e, true); });
        for (const type of ['click', 'dblclick', 'mousedown', 'mouseup', 'contextmenu', 'touchstart', 'touchmove', 'touchend', 'selectstart', 'dragstart'])
            el.addEventListener(type, swallow, { passive: false });
        return b;
    }

    function setStage(b, s) { b.stage = s; b.t0 = performance.now(); b.stages.push(s); if (b.stages.length > 50) b.stages.shift(); }
    const flying = (b) => b.stage === 'up' || b.stage === 'fly';
    const resting = (b) => !flying(b) && b.stage !== 'alarm' && b.stage !== 'perch';

    // ---- where to: a spot on the page, away from the edges and the bars ----
    function spot(nearX, nearY, minD, maxD, awayX, awayY) {
        const { w, h } = K.view(), m = Math.max(60, 0.5 * SPAN * real);   // the wings stay on the page
        const cx = (x) => clamp(x, K.SAFE.side + m, w - K.SAFE.side - m), cy = (y) => clamp(y, K.SAFE.top + m, h - K.SAFE.bottom - m);
        let best = null;
        for (let i = 0; i < 12; i++) {
            const a = awayX != null ? Math.atan2(nearY - awayY, nearX - awayX) + rand(-0.9, 0.9) : rand(0, Math.PI * 2), d = rand(minD, maxD);
            const x = cx(nearX + Math.cos(a) * d), y = cy(nearY + Math.sin(a) * d), far = Math.hypot(x - nearX, y - nearY);
            const score = far >= minD * 0.8 ? 1e6 - Math.abs(far - (minD + maxD) / 2) : far;
            if (!best || score > best.score) best = { x, y, score };
        }
        return { x: best.x, y: best.y };
    }
    function exitPoint(b, dir) {
        const { w, h } = K.view();
        if (dir == null) dir = [[b.x, Math.PI], [w - b.x, 0], [b.y, -Math.PI / 2], [h - b.y, Math.PI / 2]].sort((p, q) => p[0] - q[0])[0][1];
        const far = Math.max(w, h) + 200;
        return { x: b.x + Math.cos(dir) * far, y: b.y + Math.sin(dir) * far, exit: true };
    }

    // ---- touches ----
    function press(b, e) {
        if (b.press) return;
        if (flying(b)) {   // a finger at a flying one: it jinks away
            counts.dodges++; const a = Math.atan2(b.y - e.clientY, b.x - e.clientX); b.vx += Math.cos(a) * 160; b.vy += Math.sin(a) * 160; return;
        }
        try { b.el.setPointerCapture(e.pointerId); } catch (err) { /* a synthetic pointer */ }
        b.press = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), dx: b.x - e.clientX, dy: b.y - e.clientY };
        buzz('tap');
        if (b.stage === 'perch') return;
        b.prob = Math.min(b.prob, 0.3);
        setStage(b, 'alarm');   // the wings shut (or, the eyespot one, flash open and shut)
        if (b.sp.flash) counts.flashes++;
        schedule();
    }
    function drag(b, e) {
        const p = b.press; if (!p || p.id !== e.pointerId) return;
        p.x = e.clientX; p.y = e.clientY;
        if (b.stage === 'perch') return;   // it rides along (frame())
        const dx = p.x - p.x0, dy = p.y - p.y0, d = Math.hypot(dx, dy);
        if (d < cfg.flickPx || b.stage !== 'alarm') return;
        b.press = null; counts.flicks++; buzz('flick');
        const v = d / Math.max(40, performance.now() - p.t0), far = clamp(160 + v * 260, 180, 460);
        const { w, h } = K.view(), m = Math.max(60, 0.5 * SPAN * real);   // the wings stay on the page
        const to = { x: clamp(b.x + dx / d * far, K.SAFE.side + m, w - K.SAFE.side - m), y: clamp(b.y + dy / d * far, K.SAFE.top + m, h - K.SAFE.bottom - m), land: true };
        takeOff(b, 'flick', [to], Math.atan2(dy, dx));
    }
    function release(b, e, cancelled) {
        const p = b.press; if (!p || p.id !== e.pointerId) return;
        b.press = null;
        if (b.stage === 'perch') { setStage(b, 'bask'); b.actAt = performance.now() + rand(2500, 4500); return; }   // stays where it was put
        if (b.stage !== 'alarm') return;
        if (cancelled) { setStage(b, 'bask'); return; }
        b.taps++; counts.taps++;
        if (b.taps >= cfg.tapsToLeave) { buzz('leave'); leave(b, 'touch', p.x0, p.y0); return; }
        const to = spot(b.x, b.y, 160, 300, p.x0, p.y0);
        takeOff(b, 'tap', [spot(b.x, b.y, 90, 160, p.x0, p.y0), { ...to, land: true }], Math.atan2(b.y - p.y0, b.x - p.x0));
    }
    // A finger coming down near it (not on it): off it goes.
    window.addEventListener('pointerdown', (e) => {
        const b = bf;
        if (!b || !resting(b) || b.press || (e.target && e.target.closest && e.target.closest('.butterfly'))) return;
        if (Math.hypot(e.clientX - b.x, e.clientY - b.y) > cfg.startlePx) return;
        counts.startles++;
        takeOff(b, 'startle', [{ ...spot(b.x, b.y, 170, 320, e.clientX, e.clientY), land: true }], Math.atan2(b.y - e.clientY, b.x - e.clientX));
    }, { capture: true, passive: true });

    // Up and away along a route of points; the last one is where it lands, or a point beyond the edge.
    function takeOff(b, why, route, dir) {
        b.why = why; b.route = route; b.press = null; b.prob = 0; b.walk = null;
        if (why !== 'come' && why !== 'leave' && why !== 'touch' && why !== 'off' && why !== 'blocked' && why !== 'time') counts.hops++;
        if (dir != null) { b.vx = Math.cos(dir) * 70; b.vy = Math.sin(dir) * 70; } else { b.vx = Math.cos(b.heading) * 50; b.vy = Math.sin(b.heading) * 50; }
        b.phase = Math.PI; b.freq = 12; b.glide = 0;
        setStage(b, 'up'); schedule();
    }
    function leave(b, why, fx, fy) {
        if (b.route.length && b.route[b.route.length - 1].exit) return;
        const dir = fx != null ? Math.atan2(b.y - fy, b.x - fx) : null;
        const out = exitPoint(b, dir);
        const via = { x: b.x + (out.x - b.x) * 0.12 + rand(-60, 60), y: b.y + (out.y - b.y) * 0.12 + rand(-60, 60) };
        if (flying(b)) { b.why = why; b.route = [via, out]; } else takeOff(b, why, [via, out], dir);
    }

    // From over an edge, a turn or two over the page, then down on a free spot.
    function come() {
        if (bf || blockedBy()) return false;
        const names = Object.keys(SPECIES), name = cfg.species && SPECIES[cfg.species] ? cfg.species : names[Math.floor(Math.random() * names.length)];
        const { w, h } = K.view(), b = make(name);
        K.ensureLayer().appendChild(b.el);
        const from = [{ x: -50, y: rand(h * 0.15, h * 0.7) }, { x: w + 50, y: rand(h * 0.15, h * 0.7) }, { x: rand(0, w), y: -50 }][Math.floor(Math.random() * 3)];
        const land = spot(w / 2, h / 2, 0, Math.min(w, h) * 0.3);
        const mid = { x: (from.x + land.x) / 2 + rand(-120, 120), y: (from.y + land.y) / 2 + rand(-100, 100) };
        b.x = from.x; b.y = from.y; b.heading = Math.atan2(mid.y - from.y, mid.x - from.x); b.z = 0.7;
        b.route = [mid, { ...land, land: true }]; b.why = 'come';
        b.vx = Math.cos(b.heading) * cfg.speed; b.vy = Math.sin(b.heading) * cfg.speed;
        setStage(b, 'fly'); b.sig = K.pageSignature();
        b.leaveAt = b.t0 + rand(cfg.stayMs[0], cfg.stayMs[1]); b.sipAt = b.t0 + rand(cfg.sipAfterMs[0], cfg.sipAfterMs[1]) + 4000;
        bf = b; counts.visits++; gone = '';
        draw(b, b.t0); schedule();
        return true;
    }

    function remove() {
        clearTimeout(arriveTimer); arriveTimer = 0;
        if (!bf) return;
        bf.el.remove(); bf = null;
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
        clearTimeout(watch); watch = 0; last = 0;
    }
    function schedule() {
        if (raf || !bf || document.visibilityState === 'hidden') return;
        raf = requestAnimationFrame(frame);
        clearTimeout(watch);
        watch = setTimeout(() => { if (raf && document.visibilityState !== 'hidden') { cancelAnimationFrame(raf); raf = 0; frame(performance.now()); } }, 250);
    }

    // ---- drawing a frame ----
    // theta: the wings' angle up from the page (degrees, both sides); a wing's width as seen from above is cos(theta).
    function draw(b, now) {
        const sc = (1 + b.z * 0.55) * b.sp.size * b.real;
        b.el.style.transform = `translate3d(${(b.x - b.hit / 2).toFixed(1)}px, ${(b.y - b.hit / 2).toFixed(1)}px, 0) rotate(${b.heading.toFixed(3)}rad)`;
        b.svg.style.transform = `scale(${sc.toFixed(3)})`;
        // banking into a turn: one side's wings lie flatter, the other's steeper; the fore wings lead the hind wings a little
        const ws = [b.theta - b.bank, b.theta + b.bank].map(t => Math.cos(clamp(t, -40, 178) * DEG));
        ws.forEach((s, i) => {
            const S = b.sides[i], m = Math.sign(s) * Math.max(0.035, Math.abs(s));
            // a touch of sweep: the wings swing forward on the upstroke, back on the downstroke
            const sweep = flying(b) ? Math.sin(b.phase + 0.6) * 5 * (i ? -1 : 1) : 0;
            S.g.setAttribute('transform', `rotate(${sweep.toFixed(1)}) scale(1 ${m.toFixed(3)})`);
            S.up.setAttribute('opacity', s >= 0 ? '1' : '0'); S.under.setAttribute('opacity', s >= 0 ? '0' : '1');
            S.shade.setAttribute('opacity', (0.42 * (1 - Math.abs(s)) * (s >= 0 ? 1 : 0.4)).toFixed(2));
            b.shSides[i].setAttribute('transform', `rotate(${sweep.toFixed(1)}) scale(1 ${m.toFixed(3)})`);
        });
        // the shadow falls down and right of it (the light from the upper left of the screen), further and fainter the higher it is
        const ox = 1.5 + b.z * 34, oy = 2.5 + b.z * 40, c = Math.cos(-b.heading), sn = Math.sin(-b.heading);
        b.shadow.style.transform = `translate(${(ox * c - oy * sn).toFixed(1)}px, ${(ox * sn + oy * c).toFixed(1)}px) scale(${(b.sp.size * b.real * (1 + b.z * 0.15)).toFixed(3)})`;
        b.shadow.style.opacity = Math.max(0.06, 0.26 - b.z * 0.22).toFixed(2);
        b.shadow.style.filter = `blur(${(0.8 + b.z * 3.2).toFixed(1)}px)`;
        // antennae: they sway, sweep while it tastes, lie back when it is alarmed
        const ant = b.stage === 'alarm' ? -10 : b.stage === 'sip' ? Math.sin(now / 180) * 6 : flying(b) ? Math.sin(b.phase) * 3 - 6 : Math.sin(now / 420) * 4 + Math.sin(now / 1300) * 3;
        b.ant.setAttribute('transform', `rotate(${ant.toFixed(1)} 10 0)`);
        // the proboscis: coiled under the head, or uncoiled down to the letter
        b.probEl.setAttribute('opacity', b.prob > 0.05 ? '1' : '0');
        b.probEl.setAttribute('transform', `translate(10.4 0) scale(${b.prob.toFixed(2)} 1) translate(-10.4 0) rotate(${(b.stage === 'sip' ? Math.sin(now / 260) * 4 : 0).toFixed(1)} 10.4 0)`);
        b.coil.setAttribute('opacity', b.prob > 0.4 ? '0' : '1');
        // legs: tucked up in flight, out when it stands; a shuffle while it walks
        const step = b.stage === 'walk' ? Math.sin(now / 70) * 0.12 : 0;
        b.legs.setAttribute('transform', `scale(${(flying(b) ? 0.75 : 1 + step).toFixed(2)} ${(flying(b) ? 0.6 : 1 - step).toFixed(2)})`);
    }

    // the wing angle over one beat: a quick downstroke to a little below the page plane, a slower upstroke to nearly upright
    const beat = (ph) => { const p = (ph / (2 * Math.PI)) % 1; const k = p < 0.42 ? p / 0.42 : 1 - (p - 0.42) / 0.58; return -14 + 100 * (0.5 - 0.5 * Math.cos(Math.PI * (1 - k))); };
    const toward = (v, target, maxStep) => v + clamp(target - v, -maxStep, maxStep);

    function nearestLetter(b) {
        let t = null;
        for (let i = 0; i < 8; i++) { const c = K.findTarget(cfg.kind || null); if (c && (!t || Math.hypot(c.x - b.x, c.y - b.y) < Math.hypot(t.x - b.x, t.y - b.y))) t = c; }
        return t;
    }

    // One of its doings while it rests.
    function act(b, now, name) {
        const pick = name || (() => { const r = Math.random(); return r < 0.32 ? 'fan' : r < 0.52 ? 'turn' : r < 0.72 ? 'walk' : r < 0.9 ? 'close' : 'hop'; })();
        b.actAt = now + rand(cfg.actMs[0], cfg.actMs[1]);
        if (pick === 'fan') { counts.fans++; b.fan = 2 + Math.floor(Math.random() * 2); b.fanT = now; setStage(b, 'bask'); }
        else if (pick === 'turn') { counts.turns++; b.look = b.heading + (Math.random() < 0.5 ? -1 : 1) * rand(0.6, 1.8); setStage(b, 'turn'); }
        else if (pick === 'walk') { counts.walks++; b.walk = { dir: b.heading + rand(-0.6, 0.6), ms: rand(900, 1800) }; setStage(b, 'walk'); }
        else if (pick === 'close') { setStage(b, 'closed'); b.dur = rand(cfg.closedMs[0], cfg.closedMs[1]); }
        else if (pick === 'sip') {
            const t = nearestLetter(b);
            if (!t) return null;
            // down with its head on the letter: it lands just behind it, facing it
            const a = Math.atan2(t.y - b.y, t.x - b.x), d = Math.hypot(t.x - b.x, t.y - b.y);
            const to = { x: t.x - Math.cos(a) * 21 * b.sp.size * b.real, y: t.y - Math.sin(a) * 21 * b.sp.size * b.real, land: true, sip: t, face: a };
            takeOff(b, 'sip', d > 120 ? [{ x: (b.x + to.x) / 2 + rand(-40, 40), y: (b.y + to.y) / 2 + rand(-40, 40) }, to] : [to]);
        } else takeOff(b, 'hop', [{ ...spot(b.x, b.y, 140, 280), land: true }]);
        return pick;
    }

    function frame(now) {
        raf = 0; clearTimeout(watch); watch = 0;
        const b = bf; if (!b) return;
        const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; last = now;
        const { w, h } = K.view(), e = now - b.t0;
        const exiting = b.route.length && b.route[b.route.length - 1].exit;
        if (!exiting) {
            const why = blockedBy();
            if (why) leave(b, why === 'off' ? 'off' : 'blocked');
            else if (resting(b) && K.pageSignature() !== b.sig) { b.sig = K.pageSignature(); takeOff(b, 'page', [{ ...spot(b.x, b.y, 120, 260), land: true }]); }
            else if (now >= b.leaveAt && !b.press && (b.stage === 'bask' || b.stage === 'closed')) leave(b, 'time');
        }
        const stage = b.stage;
        if (stage === 'up' || stage === 'fly') {
            // ---- flight ----
            const goal = b.route[0], dx = goal.x - b.x, dy = goal.y - b.y, d = Math.hypot(dx, dy);
            const landing = !!goal.land && b.route.length === 1, near = landing ? clamp(d / 140, 0, 1) : 1;
            if (stage === 'up') { b.z = Math.min(0.75, b.z + dt * 2.2); if (e > 260) setStage(b, 'fly'); }
            else b.z = toward(b.z, landing ? 0.65 * near : 0.65, dt * (landing ? 2.5 : 0.8));
            // wing beats: faster climbing out, slower coming in; now and then a short glide with the wings held out
            b.freq = toward(b.freq, stage === 'up' ? 12 : landing && d < 60 ? 6.5 : cfg.beatHz, dt * 12);
            const before = b.phase % (2 * Math.PI);
            if (b.glide > 0) { b.glide -= dt; b.theta = toward(b.theta, 8, dt * 400); }
            else {
                b.phase += dt * 2 * Math.PI * b.freq; b.theta = beat(b.phase);
                if (b.phase % (2 * Math.PI) < before) {
                    // every beat knocks it a little off course: the flutter of a real one
                    const a = rand(0, Math.PI * 2), kick = landing && d < 50 ? 10 : 45;
                    b.vx += Math.cos(a) * kick; b.vy += Math.sin(a) * kick;
                    if (!landing && stage === 'fly' && Math.random() < 0.09) { b.glide = rand(0.15, 0.4); counts.glides++; }
                }
            }
            b.z += Math.sin(b.phase) * 0.012;   // up a little on each downstroke
            // steering: towards the point, wandering off and back
            b.wander = clamp(b.wander + rand(-1, 1) * dt * 5, -1.1, 1.1);
            const speed = (landing ? cfg.speed * (0.25 + 0.75 * near) : cfg.speed) * (b.glide > 0 ? 1.1 : 1);
            const dir = Math.atan2(dy, dx) + b.wander * (landing ? 0.35 * near : 0.8) * clamp(d / 120, 0, 1);
            const k = Math.min(1, dt * (landing && d < 60 ? 6 : 2.6));
            b.vx += (Math.cos(dir) * speed - b.vx) * k; b.vy += (Math.sin(dir) * speed - b.vy) * k;
            b.x += b.vx * dt; b.y += b.vy * dt;
            // the body turns with the flight, banking into the turn
            const want = landing && d < 20 && goal.face != null ? goal.face : Math.atan2(b.vy, b.vx), turn = angleTo(b.heading, want);
            b.heading += turn * Math.min(1, dt * 7);
            b.bank = toward(b.bank, clamp(turn * 30, -28, 28), dt * 120);
            if (goal.exit) { if (b.x < -90 || b.x > w + 90 || b.y < -90 || b.y > h + 90) { gone = b.why; remove(); return; } }
            else if (landing ? d < 4 || (d < 14 && e > 6000) : d < 45) {
                b.route.shift();
                if (landing) {
                    b.x = goal.x; b.y = goal.y; b.vx = b.vy = 0; b.bank = 0; b.thRate = 220; b.thTarget = 18;
                    if (goal.face != null) b.heading = goal.face;
                    b.sipTarget = goal.sip || null; b.sig = K.pageSignature();
                    setStage(b, 'land');
                }
            }
        } else {
            b.z = toward(b.z, 0, dt * 3); b.bank = toward(b.bank, 0, dt * 120);
            if (stage === 'land') {
                // touched down with the wings out; then they fold up over its back
                b.thTarget = e < 220 ? 18 : 98; b.thRate = 300;
                if (e > 520) {
                    if (b.sipTarget) { setStage(b, 'sip'); b.dur = rand(cfg.sipMs[0], cfg.sipMs[1]); counts.sips++; b.sipsLeft--; }
                    else { setStage(b, 'closed'); b.dur = rand(cfg.closedMs[0], cfg.closedMs[1]); }
                    b.actAt = Math.max(b.actAt, now + rand(cfg.actMs[0], cfg.actMs[1]));
                }
            } else if (stage === 'closed') {
                // wings upright together; a slight sway
                b.thTarget = 97 + Math.sin(now / 600) * 2; b.thRate = 120;
                if (e >= b.dur) { setStage(b, 'bask'); b.fan = 0; }
            } else if (stage === 'bask') {
                // opens them slowly flat, to bask; a slow close-and-open now and then
                if (b.fan > 0) {
                    const q = (now - b.fanT) / 1500;
                    b.thTarget = 6 + 62 * (0.5 - 0.5 * Math.cos(q * 2 * Math.PI)); b.thRate = 140;
                    if (q >= 1) { b.fan--; b.fanT = now; }
                } else { b.thTarget = 3; b.thRate = 55; }
                if (!b.press && now >= b.actAt) {
                    if (b.sipsLeft > 0 && now >= b.sipAt) { b.sipAt = now + rand(cfg.sipAfterMs[0], cfg.sipAfterMs[1]); if (!act(b, now, 'sip')) b.actAt = now + 1500; }
                    else act(b, now);
                }
            } else if (stage === 'turn') {
                b.thTarget = 40; b.thRate = 120;
                const d = angleTo(b.heading, b.look); b.heading += Math.sign(d) * Math.min(Math.abs(d), dt * 1.4);
                if (Math.abs(d) < 0.02 || e > 2500) setStage(b, 'bask');
            } else if (stage === 'walk') {
                // a few steps, the wings half up
                b.thTarget = 72; b.thRate = 150;
                const W = b.walk, v = 16;
                if (e > 250) { b.heading += angleTo(b.heading, W.dir) * Math.min(1, dt * 4); b.x += Math.cos(b.heading) * v * dt; b.y += Math.sin(b.heading) * v * dt; }
                const m = 50; b.x = clamp(b.x, m, w - m); b.y = clamp(b.y, m, h - m);
                if (e >= W.ms) { b.walk = null; setStage(b, 'bask'); }
            } else if (stage === 'sip') {
                // the proboscis uncoils down to the letter and dabs at it; the wings open and close slowly
                b.prob = Math.min(1, b.prob + dt * 2.2);
                b.thTarget = 10 + 70 * (0.5 - 0.5 * Math.cos(e / 2200 * 2 * Math.PI)); b.thRate = 90;
                if (e >= b.dur) { b.sipTarget = null; setStage(b, 'bask'); b.fan = 0; }
            } else if (stage === 'alarm') {
                // a finger on it: wings snapped shut upright (the eyespot one first flashes them open twice)
                const flash = b.sp.flash && e < 700;
                b.thTarget = flash ? (Math.floor(e / 175) % 2 ? 98 : 0) : 98; b.thRate = 900;
                if (b.press && e >= cfg.holdMs) { setStage(b, 'perch'); counts.perches++; buzz('perch'); b.fan = 0; }
            } else if (stage === 'perch') {
                // on the fingertip: it rides along, just ahead of the finger, slowly fanning
                const p = b.press;
                if (p) {
                    const tx = p.x + p.dx * 0.4, ty = p.y + p.dy * 0.4 - 18 * Math.min(1, e / 400);
                    const k = Math.min(1, dt * 10), mvx = (tx - b.x) * k, mvy = (ty - b.y) * k;
                    b.x += mvx; b.y += mvy;
                    if (Math.hypot(mvx, mvy) > 1.5) b.heading += angleTo(b.heading, Math.atan2(mvy, mvx)) * Math.min(1, dt * 1.2);
                }
                b.thTarget = 30 + 55 * (0.5 - 0.5 * Math.cos(e / 1900 * 2 * Math.PI)); b.thRate = 120;
            }
            if (stage !== 'sip') b.prob = Math.max(0, b.prob - dt * 3);
            b.theta = toward(b.theta, b.thTarget, dt * b.thRate);
        }
        draw(b, now);
        schedule();
    }

    // ---- comes after a break: the screen off at least idleMs, then on again (as the ants and the ladybug do) ----
    function back() {
        if (hiddenAt === null || document.visibilityState === 'hidden') return;
        const away = Date.now() - hiddenAt;
        hiddenAt = null;
        clearTimeout(arriveTimer);
        if (away >= cfg.idleMs) arriveTimer = setTimeout(come, cfg.arriveDelayMs);   // a little after the screen lights up (after the ladybug)
    }
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); remove(); return; }
        back();
    });
    document.addEventListener('resume', back);
    window.addEventListener('pageshow', (e) => { if (e.persisted) back(); });
    window.addEventListener('resize', () => { if (bf && resting(bf)) { const { w, h } = K.view(), m = Math.max(30, 0.5 * SPAN * bf.real); bf.x = Math.min(bf.x, w - m); bf.y = Math.min(bf.y, h - m); } });

    // ---- the switch in the menu (Settings → App) ----
    function syncSwitch() {
        const btn = document.getElementById('btn-butterfly');
        if (btn) btn.setAttribute('aria-checked', String(enabled()));
    }
    const btn = document.getElementById('btn-butterfly');
    if (btn) btn.addEventListener('click', () => {
        writeStored(KEY, enabled() ? '0' : '1');
        if (!enabled()) remove();
        syncSwitch();
    });
    syncSwitch();
    window.addEventListener('storage', (e) => { if (e.key === KEY) syncSwitch(); });

    // ---- test hook (tests/butterfly_browser.py) ----
    window.__butterfly = {
        cfg, blockedBy, species: () => Object.keys(SPECIES),
        come: () => come(), realScale: () => realScale(),
        flyAway: () => { if (bf) leave(bf, 'test'); return !!bf; },
        act: (name) => bf && (bf.stage === 'bask' || bf.stage === 'closed') ? act(bf, performance.now(), name) : null,
        put: (x, y) => { if (!bf || !resting(bf)) return false; bf.x = x; bf.y = y; setStage(bf, 'bask'); bf.actAt = performance.now() + 3000; draw(bf, performance.now()); return true; },
        quiet: () => { if (bf) { bf.actAt = Infinity; bf.sipAt = Infinity; bf.leaveAt = Infinity; } return !!bf; },
        state: () => bf ? { here: true, name: bf.name, stage: bf.stage, x: bf.x, y: bf.y, z: bf.z, theta: bf.theta, heading: bf.heading, prob: bf.prob,
            taps: bf.taps, why: bf.why, looping: !!raf, route: bf.route.length, stages: bf.stages.slice(), counts: { ...counts } }
            : { here: false, gone, looping: !!raf, counts: { ...counts } }
    };
})();
