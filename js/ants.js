// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// ========== МУРАШКИ НА СТОРІНЦІ (owner, 2026-12-07: «для певної розваги та розслаблення») ==========
// The reader comes back to the book after the screen was off / the app was in the background for ANTS_IDLE_MS or longer:
// 2–4 small ants run about the page for ~45 s, some carrying a crumb, with small random turns and short pauses. A finger
// (or a mouse press) on an ant holds it in place; let go and it runs on. They walk off the screen at the end, and at once
// (quickly) when the reader turns a page, scrolls, opens a menu/panel or touches anything else.
// Never while reading with the screen on, never during an AI request, never without an open book, never with
// «reduce motion», never with the «🐜 Мурашки» switch off (the ant is the row's icon) (menu → Settings → App; on by default, kept on this device).
// The layer (#ants-layer) lets every touch through (pointer-events: none); only an ant takes one, and an ant keeps it to
// itself: no word, translation, wheel or page turn under it. One requestAnimationFrame loop moves them (transform only)
// and stops when no ant is left or the page is hidden. Self-contained: no other file calls in; window.__ants is the test hook.
(function () {
    const ANTS_IDLE_MS = 1 * 60 * 1000;     // hidden at least this long, then visible again: the ants come (owner 2026-12-07: 1 min, was 2)
    const ANTS_LIFETIME_MS = 45 * 1000;     // then they walk off the screen
    const ANTS_MAX = 4, ANTS_MIN = 2;
    const ANTS_KEY = 'reader_ants';         // '0' = off; anything else (nothing stored) = on
    const HIT = 48;                         // the touch area of one ant (≥ 44 px), the ant itself is drawn ~18 px
    const EDGE = 14;                        // ants keep this far inside the screen while they wander
    const cfg = { idleMs: ANTS_IDLE_MS, lifetimeMs: ANTS_LIFETIME_MS, spawnDelayMs: 450 };

    Object.assign(I18N, {
        // the 🐜 is the row's icon (index.html): menu titles carry no emoji (tests/menu_labels_browser.py)
        mAnts: { uk: 'Мурашки', en: 'Ants', fr: 'Fourmis', ru: 'Муравьи', zh: '小蚂蚁', ko: '개미', hi: 'चींटियाँ',
            ga: 'Seangáin', es: 'Hormigas', ar: 'النمل' },
        mAntsDesc: { uk: 'Після перерви по сторінці бігають мурашки; торкніться — завмре', en: 'After a break, ants run across the page; touch one to stop it',
            fr: 'Après une pause, des fourmis courent sur la page ; touchez-en une pour l’arrêter',
            ru: 'После перерыва по странице бегают муравьи; коснитесь — замрёт', zh: '休息回来后，小蚂蚁在页面上跑；按住一只它就停下',
            ko: '쉬었다 돌아오면 개미가 페이지를 돌아다닙니다. 누르면 멈춥니다', hi: 'विराम के बाद पन्ने पर चींटियाँ दौड़ती हैं; छूने पर रुक जाती है',
            ga: 'Tar éis sosa, ritheann seangáin ar an leathanach; bain le ceann chun é a stopadh',
            es: 'Tras una pausa, unas hormigas corren por la página; toca una para pararla',
            ar: 'بعد استراحة يركض النمل على الصفحة؛ المس نملة لتتوقف' }
    });

    const enabled = () => readStored(ANTS_KEY) !== '0';
    const reducedMotion = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    const bookOpen = () => typeof state !== 'undefined' && !!state.format && !document.getElementById('home-screen');
    const aiBusy = () => typeof aiRequests !== 'undefined' && aiRequests.size > 0;
    const panelOpen = () => typeof topOpenOverlay === 'function' && topOpenOverlay() !== null;
    const pageSignature = () => typeof state === 'undefined' ? '' : [state.format, state.currentIndex, state.pageInChapter].join('|');
    // Why ants would not come now (null = they may).
    function blockedBy() {
        if (!enabled()) return 'off';
        if (reducedMotion()) return 'reduced-motion';
        if (document.visibilityState === 'hidden') return 'hidden';
        if (!bookOpen()) return 'no-book';
        if (aiBusy()) return 'ai-busy';
        if (panelOpen()) return 'panel-open';
        return null;
    }

    // ---- the drawing: an original simple ant seen from above, head to the right (+x), 30×20 user units ----
    // An ant, not a bug: a long teardrop gaster, a thin waist (petiole node), a narrow thorax that carries all six legs, a
    // head with mandibles and elbowed antennae; each leg bends at its knee.
    const SVG_NS = 'http://www.w3.org/2000/svg';
    function antSvg(carry) {
        const svg = document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('viewBox', '0 0 30 20'); svg.setAttribute('width', '22'); svg.setAttribute('height', '15');
        svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', 'ant-svg');
        const legs = (d) => `<g class="ant-legs" fill="none" stroke="currentColor" stroke-width=".7" stroke-linecap="round" stroke-linejoin="round">${d}</g>`;
        // two tripods: front + back leg of one side move with the middle leg of the other side
        svg.innerHTML =
            legs('<path d="M16.8 9.3 L18.8 6.2 L21.6 4.4"/><path d="M15.4 10.7 L14.9 14.4 L13.2 16.9"/><path d="M14.2 9.4 L11.6 6.3 L8.2 4.6"/>') +
            legs('<path d="M16.8 10.7 L18.8 13.8 L21.6 15.6"/><path d="M15.4 9.3 L14.9 5.6 L13.2 3.1"/><path d="M14.2 10.6 L11.6 13.7 L8.2 15.4"/>') +
            '<g fill="currentColor">' +
                '<path d="M1.2 10 C1.2 7.4 4 6.6 6.6 6.8 C9.4 7 11.2 8.4 11.2 10 C11.2 11.6 9.4 13 6.6 13.2 C4 13.4 1.2 12.6 1.2 10 Z"/>' +   // gaster
                '<ellipse cx="12.4" cy="10" rx="1" ry=".85"/><rect x="11" y="9.6" width="2.6" height=".8" rx=".4"/>' +                        // petiole
                '<ellipse cx="15.6" cy="10" rx="2.6" ry="1.25"/>' +                                                                            // thorax
                '<ellipse cx="20.4" cy="10" rx="2.3" ry="2"/><rect x="17.6" y="9.5" width="1.4" height="1" rx=".5"/>' +                       // head, neck
            '</g>' +
            '<ellipse cx="5.6" cy="8.9" rx="2.6" ry=".9" fill="#fff" opacity=".16"/>' +                                                      // sheen
            '<g fill="none" stroke="currentColor" stroke-width=".55" stroke-linecap="round" stroke-linejoin="round">' +
                '<path d="M21.6 8.6 L23.6 6.4 L26.8 6.9"/><path d="M21.6 11.4 L23.6 13.6 L26.8 13.1"/>' +                                  // elbowed antennae
                '<path d="M22.4 9.2 Q23.6 9.3 23.9 9.9"/><path d="M22.4 10.8 Q23.6 10.7 23.9 10.1"/>' +                                    // mandibles
            '</g>' +
            (carry ? '<path class="ant-crumb" d="M23.6 8.4 L26.4 8 L27.4 10.2 L26 11.9 L23.8 11.4 Z"/>' : '');
        return svg;
    }

    // ---- state ----
    let layer = null, ants = [], raf = 0, lastFrame = 0, hiddenAt = null, spawnTimer = 0, startedAt = 0, leaving = false;
    let startPage = '', frameNo = 0, stopCount = 0;
    const rand = (a, b) => a + Math.random() * (b - a);
    const view = () => ({ w: document.documentElement.clientWidth || innerWidth, h: document.documentElement.clientHeight || innerHeight });

    function ensureLayer() {
        if (layer && layer.isConnected) return layer;
        layer = document.createElement('div');
        layer.id = 'ants-layer';
        layer.setAttribute('aria-hidden', 'true');
        document.body.appendChild(layer);
        return layer;
    }

    // Everything a press on an ant could start underneath stays with the ant.
    const swallow = (e) => { e.stopPropagation(); if (e.cancelable) e.preventDefault(); };
    function makeAnt(i) {
        const { w, h } = view();
        const carry = Math.random() < 0.5 || i === 0;   // at least one carries a crumb
        const el = document.createElement('div');
        el.className = 'reader-ant' + (carry ? ' carrying' : '');
        el.appendChild(antSvg(carry));
        const ant = { el, carry, x: rand(EDGE + 20, w - EDGE - 20), y: rand(EDGE + 60, h - EDGE - 60), heading: rand(-Math.PI, Math.PI),
            turn: 0, speed: rand(38, 62), pauseLeft: 0, nextChange: rand(0.3, 1.2), held: false, pointerId: null, phase: rand(0, 6), gone: false };
        el.addEventListener('pointerdown', (e) => {
            swallow(e);
            if (ant.gone) return;
            ant.held = true; ant.pointerId = e.pointerId;
            el.classList.add('held');
            try { el.setPointerCapture(e.pointerId); } catch (err) { /* a synthetic event: the hold still works */ }
        });
        const release = (e) => {
            if (e) swallow(e);
            if (!ant.held || (e && ant.pointerId !== null && e.pointerId !== undefined && e.pointerId !== ant.pointerId)) return;
            ant.held = false; ant.pointerId = null; el.classList.remove('held');
            ant.pauseLeft = 0; ant.nextChange = rand(0.2, 0.6);
            lastFrame = 0; schedule();
        };
        el.addEventListener('pointerup', release);
        el.addEventListener('pointercancel', release);
        el.addEventListener('lostpointercapture', () => release(null));
        for (const type of ['pointermove', 'click', 'dblclick', 'mousedown', 'mouseup', 'contextmenu', 'touchstart', 'touchmove', 'touchend', 'touchcancel', 'selectstart', 'dragstart'])
            el.addEventListener(type, swallow, { passive: false });
        return ant;
    }

    function place(a) {
        a.el.style.transform = `translate3d(${(a.x - HIT / 2).toFixed(1)}px, ${(a.y - HIT / 2).toFixed(1)}px, 0) rotate(${a.heading.toFixed(3)}rad)`;
        const legs = a.el.firstChild.querySelectorAll('.ant-legs');
        const swing = (a.held || a.pauseLeft > 0) ? 0 : Math.sin(a.phase) * 14;
        if (legs[0]) legs[0].style.transform = `rotate(${swing.toFixed(1)}deg)`;
        if (legs[1]) legs[1].style.transform = `rotate(${(-swing).toFixed(1)}deg)`;
    }

    function spawn(n) {
        n = Math.max(ANTS_MIN, Math.min(ANTS_MAX, Math.round(n) || Math.floor(rand(ANTS_MIN, ANTS_MAX + 1))));
        clearAnts();
        ensureLayer();
        for (let i = 0; i < n; i++) { const a = makeAnt(i); ants.push(a); layer.appendChild(a.el); place(a); }
        startedAt = performance.now(); leaving = false; startPage = pageSignature(); frameNo = 0;
        lastFrame = 0; schedule();
        return n;
    }

    // Walk off the screen: each ant heads for its nearest edge; quick = after a page turn / touch / menu.
    function leave(quick) {
        if (!ants.length) return;
        const { w, h } = view();
        for (const a of ants) {
            if (a.leaveSpeed && !quick) continue;
            const d = [[a.x, Math.PI], [w - a.x, 0], [a.y, -Math.PI / 2], [h - a.y, Math.PI / 2]].sort((p, q) => p[0] - q[0])[0];
            a.target = d[1]; a.leaveSpeed = quick ? rand(260, 340) : rand(80, 110); a.pauseLeft = 0;
            if (quick && a.held) { a.held = false; a.el.classList.remove('held'); try { a.el.releasePointerCapture(a.pointerId); } catch (e) {} }
        }
        leaving = true;
        schedule();
    }

    function clearAnts() {
        for (const a of ants) a.el.remove();
        ants = []; leaving = false;
        if (raf) { cancelAnimationFrame(raf); raf = 0; stopCount++; }
    }

    function schedule() {
        if (!raf && ants.length && document.visibilityState !== 'hidden') raf = requestAnimationFrame(frame);
    }

    function angleTo(from, to) { let d = to - from; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }

    function frame(now) {
        raf = 0;
        if (!ants.length || document.visibilityState === 'hidden') return;
        const dt = lastFrame ? Math.min(0.05, (now - lastFrame) / 1000) : 0;
        lastFrame = now; frameNo++;
        if (!leaving) {
            if (now - startedAt >= cfg.lifetimeMs) leave(false);
            else if (pageSignature() !== startPage) leave(true);
            else if (frameNo % 6 === 0 && (panelOpen() || aiBusy())) leave(true);
        }
        const { w, h } = view();
        for (const a of ants) {
            if (a.held) { place(a); continue; }
            if (a.leaveSpeed) {
                a.heading += angleTo(a.heading, a.target) * Math.min(1, dt * 6);
                a.x += Math.cos(a.heading) * a.leaveSpeed * dt; a.y += Math.sin(a.heading) * a.leaveSpeed * dt;
                a.phase += dt * 30;
                if (a.x < -HIT || a.x > w + HIT || a.y < -HIT || a.y > h + HIT) a.gone = true;
                place(a); continue;
            }
            if (a.pauseLeft > 0) { a.pauseLeft -= dt; place(a); continue; }
            a.nextChange -= dt;
            if (a.nextChange <= 0) {
                if (Math.random() < 0.22) a.pauseLeft = rand(0.25, 0.9);   // a short stop, as if sniffing
                a.turn = rand(-2.4, 2.4); a.speed = rand(34, 68); a.nextChange = rand(0.25, 1.1);
            }
            a.heading += (a.turn + rand(-1.5, 1.5)) * dt;
            // keep inside the screen: near an edge, steer towards the middle
            const m = EDGE + 18;
            if (a.x < m || a.x > w - m || a.y < m || a.y > h - m) a.heading += angleTo(a.heading, Math.atan2(h / 2 - a.y, w / 2 - a.x)) * Math.min(1, dt * 4);
            a.x = Math.max(EDGE, Math.min(w - EDGE, a.x + Math.cos(a.heading) * a.speed * dt));
            a.y = Math.max(EDGE, Math.min(h - EDGE, a.y + Math.sin(a.heading) * a.speed * dt));
            a.phase += dt * a.speed * 0.45;
            place(a);
        }
        for (const a of ants) if (a.gone) a.el.remove();
        ants = ants.filter(a => !a.gone);
        if (!ants.length) { leaving = false; stopCount++; return; }   // the loop stops here: nothing to move
        raf = requestAnimationFrame(frame);
    }

    // The screen turned/resized: ants that wander stay on it.
    function keepInside() {
        const { w, h } = view();
        for (const a of ants) if (!a.leaveSpeed) { a.x = Math.max(EDGE, Math.min(w - EDGE, a.x)); a.y = Math.max(EDGE, Math.min(h - EDGE, a.y)); place(a); }
    }
    window.addEventListener('resize', keepInside);
    window.addEventListener('orientationchange', keepInside);

    // Anything the reader does other than touching an ant sends them away.
    const isAnt = (t) => !!(t && t.closest && t.closest('.reader-ant'));
    window.addEventListener('pointerdown', (e) => { if (ants.length && !isAnt(e.target)) leave(true); }, { capture: true, passive: true });
    window.addEventListener('keydown', () => { if (ants.length) leave(true); }, true);
    window.addEventListener('wheel', () => { if (ants.length) leave(true); }, { capture: true, passive: true });
    document.addEventListener('scroll', () => { if (ants.length) leave(true); }, { capture: true, passive: true });

    document.addEventListener('visibilitychange', () => {
        clearTimeout(spawnTimer); spawnTimer = 0;
        if (document.visibilityState === 'hidden') {
            hiddenAt = Date.now();
            clearAnts();   // nobody sees them: no frames in the background
            return;
        }
        const away = hiddenAt === null ? 0 : Date.now() - hiddenAt;
        hiddenAt = null;
        if (away < cfg.idleMs || blockedBy()) return;
        // after the screen is painted again; checked once more, the reader may already be doing something
        spawnTimer = setTimeout(() => { spawnTimer = 0; if (!blockedBy()) spawn(); }, cfg.spawnDelayMs);
    });

    // ---- the switch in the menu (Settings → App) ----
    function syncSwitch() {
        const btn = document.getElementById('btn-ants');
        if (btn) btn.setAttribute('aria-checked', String(enabled()));
    }
    const btn = document.getElementById('btn-ants');
    if (btn) btn.addEventListener('click', () => {
        writeStored(ANTS_KEY, enabled() ? '0' : '1');
        if (!enabled()) { clearTimeout(spawnTimer); spawnTimer = 0; clearAnts(); }
        syncSwitch();
    });
    syncSwitch();
    window.addEventListener('storage', (e) => { if (e.key === ANTS_KEY) syncSwitch(); });

    // ---- test hook (tests/idle_ants_browser.py) ----
    window.__ants = {
        thresholds: cfg,
        constants: { ANTS_IDLE_MS, ANTS_LIFETIME_MS, ANTS_MAX, ANTS_MIN, ANTS_KEY, HIT },
        spawn: (n) => blockedBy() ? 0 : spawn(n),
        leave: (quick) => leave(!!quick),
        blockedBy,
        state: () => ({
            count: ants.length, looping: !!raf, leaving, stops: stopCount, pendingSpawn: !!spawnTimer,
            ants: ants.map(a => ({ x: a.x, y: a.y, held: a.held, carry: a.carry, leaving: !!a.leaveSpeed,
                rect: (r => ({ x: r.x, y: r.y, w: r.width, h: r.height }))(a.el.getBoundingClientRect()) }))
        })
    };
})();
