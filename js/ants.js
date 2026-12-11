// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// ========== МУРАШКИ НА СТОРІНЦІ (owner, 2026-12-07: «для певної розваги та розслаблення») ==========
// The reader comes back to the book after the screen was off / the app was in the background for ANTS_IDLE_MS or longer:
// 2–4 small ants run about the page for ~45 s, some carrying a crumb, with small random turns and short pauses. A finger
// (or a mouse press) on an ant holds it in place; let go and it runs on. They walk off the screen at the end, and at once
// (quickly) when the reader turns a page, scrolls, opens a menu/panel or touches anything else.
// One of them (the second, never a crumb carrier) walks to a letter or the edge of a picture and bites a piece out of it
// (owner, 2026-12-07); the bite stays after the ants are gone, until the page is drawn again.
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
    // nibbleAfterMs: when the nibbler sets off for its letter or picture; chewMs: how long it chews
    const cfg = { idleMs: ANTS_IDLE_MS, lifetimeMs: ANTS_LIFETIME_MS, nibbleAfterMs: [3000, 9000], chewMs: 2200, nibbleFrom: 0,
        nibbleBites: 3, nextBiteMs: [900, 2400], thiefAfterMs: [5000, 14000], tugMs: 1300,
        chaseSpeed: 110, chaseMs: 15000, tussleMs: 1700, grabChance: 0.6, maxFights: 6 };
    // The fight for the letter (owner 2026-12-07: «мурахи мають боротися за букву, бігали за нею, але не всі»): some of the
    // others (never all) chase the carrier at chaseSpeed; caught, the two tussle for tussleMs, and with grabChance the chaser
    // runs off with the letter and the robbed one gives chase; at most maxFights tussles per visit, a chase gives up after chaseMs.
    // «Це має бути видовище»: a tug of war that drags both ants to and fro, the letter swinging between them, the loser
    // knocked spinning, the carrier dodging with sharp turns away from the toolbar at the bottom.
    // nibbleBites: how many bites the nibbler takes per visit (owner 2026-12-07: «більше шкідливої поведінки»), a short run
    // between them (nextBiteMs); thiefAfterMs: when the thief sets off to pull a letter out of the page; tugMs: its tugging.
    // nibbleFrom (tests only, 0 = off): the nibbler starts its walk this many px from its target, so a wide test window
    // does not turn the walk into a 15 s trip across the screen.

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
        return pageBusy();
    }
    // The same without the ants' own switch (the ladybug, js/ladybug.js, has its own).
    function pageBusy() {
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
    let layer = null, ants = [], raf = 0, rafWatch = 0, lastFrame = 0, hiddenAt = null, startedAt = 0, leaving = false;
    let startPage = '', frameNo = 0, stopCount = 0, fights = 0;
    // ---- scenes (js/ants-acts.js, owner 2026-12-07: «щоб кожного разу щось нове»): each visit plays one, never the same twice
    // in a row; «classic» is the nibbler, the thief and the fight above. A scene returns a controller from start(); its step()
    // returns the ants it moves itself this frame (the rest run about as usual).
    const ACTS = {}, ACT_LAST_KEY = 'reader_ants_act_last';
    let act = null, actName = 'classic';
    function pickAct() {
        if (cfg.act) return cfg.act;
        let last = ''; try { last = localStorage.getItem(ACT_LAST_KEY) || ''; } catch (e) {}
        const pool = [['classic', 1], ...Object.entries(ACTS).map(([k, d]) => [k, d.weight == null ? 1 : d.weight])].filter(([k]) => k !== last);
        let r = Math.random() * pool.reduce((s, p) => s + p[1], 0);
        for (const [k, wgt] of pool) { r -= wgt; if (r <= 0) return k; }
        return pool[pool.length - 1][0];
    }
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
        // at least one carries a crumb, the second one nibbles. The first is also the thief: it drops its crumb for a letter.
        const carry = i === 0 || (i !== 1 && Math.random() < 0.5);
        const el = document.createElement('div');
        el.className = 'reader-ant' + (carry ? ' carrying' : '');
        el.appendChild(antSvg(carry));
        const ant = { el, carry, x: rand(EDGE + 20, w - EDGE - 20), y: rand(EDGE + 60, h - EDGE - 60), heading: rand(-Math.PI, Math.PI),
            turn: 0, speed: rand(38, 62), pauseLeft: 0, nextChange: rand(0.3, 1.2), held: false, pointerId: null, phase: rand(0, 6), gone: false,
            nibbler: i === 1, thief: i === 0, task: null, nibbleAt: 0, bite: null, chewLeft: 0, bitesLeft: 0, loot: '', hurry: 1 };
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
        let name = pickAct();
        if (name !== 'classic' && !ACTS[name]) name = 'classic';
        if (name !== 'classic' && ACTS[name].ants) n = ACTS[name].ants;
        n = Math.max(ANTS_MIN, Math.min(ANTS_MAX, Math.round(n) || Math.floor(rand(ANTS_MIN, ANTS_MAX + 1))));
        clearAnts();
        ensureLayer();
        for (let i = 0; i < n; i++) { const a = makeAnt(i); ants.push(a); layer.appendChild(a.el); place(a); }
        startedAt = performance.now(); leaving = false; startPage = pageSignature(); frameNo = 0; fights = 0;
        for (const a of ants) {
            if (a.nibbler) { a.nibbleAt = startedAt + rand(cfg.nibbleAfterMs[0], cfg.nibbleAfterMs[1]); a.bitesLeft = cfg.nibbleBites; }
            if (a.thief) a.nibbleAt = startedAt + rand(cfg.thiefAfterMs[0], cfg.thiefAfterMs[1]);
        }
        act = null; actName = 'classic';
        if (name !== 'classic') {
            const def = ACTS[name];
            if (!def.classicRoles) for (const a of ants) { a.nibbler = false; a.thief = false; }
            try { act = def.start(KIT); } catch (e) { act = null; console.warn('ants scene', name, e); }
            if (act) actName = name;
            else for (const a of ants) { a.nibbler = ants.indexOf(a) === 1; a.thief = ants.indexOf(a) === 0; }   // not on this page: the classic one
        }
        try { localStorage.setItem(ACT_LAST_KEY, actName); } catch (e) {}
        lastFrame = 0; schedule();
        return n;
    }

    // Walk off the screen: each ant heads for its nearest edge; quick = after a page turn / touch / menu.
    let leftWhy = '';
    function leave(quick, why) {
        if (!ants.length) return;
        if (!leaving) leftWhy = why || '';
        const { w, h } = view();
        for (const a of ants) {
            if (a.leaveSpeed && !quick) continue;
            const d = [[a.x, Math.PI], [w - a.x, 0], [a.y, -Math.PI / 2], [h - a.y, Math.PI / 2]].sort((p, q) => p[0] - q[0])[0];
            a.target = d[1]; a.leaveSpeed = quick ? rand(260, 340) : rand(80, 110); a.pauseLeft = 0;
            if (quick && a.held) { a.held = false; a.el.classList.remove('held'); try { a.el.releasePointerCapture(a.pointerId); } catch (e) {} }
        }
        for (const a of ants) { a.chase = false; a.tussle = null; a.tussling = false; }   // no fights on the way out
        if (act && act.stop) try { act.stop(); } catch (e) {}
        leaving = true;
        schedule();
    }

    function clearAnts() {
        for (const a of ants) a.el.remove();
        if (act && act.stop) try { act.stop(); } catch (e) {}
        ants = []; leaving = false; act = null;
        clearTimeout(rafWatch); rafWatch = 0;
        if (raf) { cancelAnimationFrame(raf); raf = 0; stopCount++; }
    }

    // One requestAnimationFrame loop. A frame the browser holds back while the page is on screen (seen in headless Chrome
    // after a translation popup) would freeze the ants mid-bite; a quarter of a second later the same frame runs from a
    // timer instead. Cleared with every frame, so it never runs while frames come.
    function schedule() {
        if (raf || !ants.length || document.visibilityState === 'hidden') return;
        raf = requestAnimationFrame(frame);
        clearTimeout(rafWatch);
        rafWatch = setTimeout(() => { if (raf && document.visibilityState !== 'hidden') { cancelAnimationFrame(raf); raf = 0; frame(performance.now()); } }, 250);
    }

    function angleTo(from, to) { let d = to - from; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }

    function frame(now) {
        raf = 0; clearTimeout(rafWatch); rafWatch = 0;
        if (!ants.length || document.visibilityState === 'hidden') return;
        const dt = lastFrame ? Math.min(0.05, (now - lastFrame) / 1000) : 0;
        lastFrame = now; frameNo++;
        if (!leaving) {
            if (now - startedAt >= cfg.lifetimeMs) leave(false, 'lifetime');
            else if (pageSignature() !== startPage) leave(true, 'page');
            else if (frameNo % 6 === 0 && (panelOpen() || aiBusy())) leave(true, panelOpen() ? 'panel' : 'ai');
        }
        const { w, h } = view();
        let ctl = null;
        if (act && !leaving && !act.done) {
            const held = ants.filter(a => a.held).map(a => [a, a.x, a.y, a.heading]);   // a held ant stays where the finger keeps it
            try { ctl = act.step(now, dt); } catch (e) { act.done = true; console.warn('ants scene', actName, e); }
            for (const [a, x, y, hd] of held) { a.x = x; a.y = y; a.heading = hd; }
        }
        for (const a of ants) {
            if (a.held) { place(a); continue; }
            if (ctl && ctl.has(a) && !a.leaveSpeed) { place(a); continue; }
            if (a.tussling && now - a.tusslingSince < cfg.tussleMs * 2) { place(a); continue; }   // held fast by its attacker
            a.tussling = false;
            if (a.chase && chaseStep(a, now, dt)) { place(a); continue; }
            if (a.leaveSpeed) {
                a.heading += angleTo(a.heading, a.target) * Math.min(1, dt * 6);
                a.x += Math.cos(a.heading) * a.leaveSpeed * dt; a.y += Math.sin(a.heading) * a.leaveSpeed * dt;
                a.phase += dt * 30;
                if (a.x < -HIT || a.x > w + HIT || a.y < -HIT || a.y > h + HIT) a.gone = true;
                place(a); continue;
            }
            if ((a.nibbler || a.thief) && nibbleStep(a, now)) { place(a); continue; }
            if (a.nibbler || a.thief) a.lastStep = 0;
            if (a.pauseLeft > 0) { a.pauseLeft -= dt; if (a.dizzy) a.heading += dt * a.dizzy; place(a); continue; }   // knocked over: it spins
            a.dizzy = 0;
            const hunted = !!a.loot && ants.some(x => x.chase);
            a.nextChange -= dt;
            if (a.nextChange <= 0) {
                if (hunted) { a.turn = rand(-5.5, 5.5); a.speed = rand(58, 72); a.nextChange = rand(0.12, 0.35); }   // dodging: sharp turns
                else {
                    if (Math.random() < 0.22) a.pauseLeft = rand(0.25, 0.9);   // a short stop, as if sniffing
                    a.turn = rand(-2.4, 2.4); a.speed = rand(34, 68); a.nextChange = rand(0.25, 1.1);
                }
            }
            a.heading += (a.turn + rand(-1.5, 1.5)) * dt;
            // keep inside the screen: near an edge, steer towards the middle
            const m = EDGE + 18, mb = hunted ? 150 : m;   // a fight stays above the toolbar, where it can be seen
            if (a.x < m || a.x > w - m || a.y < m || a.y > h - mb) a.heading += angleTo(a.heading, Math.atan2(h / 2 - a.y, w / 2 - a.x)) * Math.min(1, dt * 4);
            const v = a.speed * a.hurry;   // a thief with its letter scurries
            a.x = Math.max(EDGE, Math.min(w - EDGE, a.x + Math.cos(a.heading) * v * dt));
            a.y = Math.max(EDGE, Math.min(h - EDGE, a.y + Math.sin(a.heading) * v * dt));
            a.phase += dt * v * 0.45;
            place(a);
        }
        for (const a of ants) if (a.gone) a.el.remove();
        ants = ants.filter(a => !a.gone);
        if (!ants.length) { leaving = false; stopCount++; return; }   // the loop stops here: nothing to move
        schedule();
    }

    // ---- the nibbler: one ant walks to a letter (or the edge of a picture) and bites a piece out of it ----
    // The bite is drawn OVER the page in the page's own colour (taken under the letter: the paper of a text book, the pixel
    // of a PDF page's canvas with the canvas's own filter), so the book itself is not changed: the text under it is still
    // selected, translated and read aloud as before. It stays after the ants are gone, until the page is drawn again: a page
    // turn, a scroll of the page, a new size or zoom, another theme (checked every 400 ms while a bite exists, no frames).
    let bites = [], biteWatch = 0, biteGoneWhy = '';
    const SAFE = { side: 60, top: 70, bottom: 120 };
    const insideSafe = (x, y) => { const { w, h } = view(); return x > SAFE.side && x < w - SAFE.side && y > SAFE.top && y < h - SAFE.bottom; };
    // a solid colour only: a see-through one (a highlighted word) is not the paper
    const opaque = (c) => !!c && c !== 'transparent' && !(/rgba\([^)]*,\s*([\d.]+)\)$/.test(c) && parseFloat(/,\s*([\d.]+)\)$/.exec(c)[1]) < 0.99);
    // The colour of the page at (x, y) as it looks there, and the CSS filter the page applies to it (a PDF canvas).
    function paperAt(x, y) {
        for (const el of document.elementsFromPoint(x, y)) {
            if (el.closest && el.closest('#ants-layer')) continue;
            if (el.tagName === 'CANVAS') {
                try {
                    const r = el.getBoundingClientRect(), px = Math.floor((x - r.left) * el.width / r.width), py = Math.floor((y - r.top) * el.height / r.height);
                    const d = el.getContext('2d', { willReadFrequently: false }).getImageData(Math.max(0, px), Math.max(0, py), 1, 1).data;
                    if (d[3] > 0) return { color: `rgb(${d[0]}, ${d[1]}, ${d[2]})`, filter: getComputedStyle(el).filter };
                } catch (e) { /* not readable: the next layer down */ }
                continue;
            }
            const bg = getComputedStyle(el).backgroundColor;
            if (opaque(bg)) return { color: bg, filter: 'none' };
        }
        const body = getComputedStyle(document.body).backgroundColor;
        return { color: opaque(body) ? body : '#fff', filter: 'none' };
    }
    // Is the middle of this box really on screen (the top thing there, under the ants, passes `is`)? A page next to the
    // shown one is laid out in the same strip but clipped away: its letters have boxes, yet nobody sees them.
    function seen(b, is) {
        const top = document.elementsFromPoint(b.left + b.width / 2, b.top + b.height / 2).find(e => !(e.closest && e.closest('#ants-layer')));
        return !!top && is(top);
    }
    // A visible character of the page that passes `test` (a letter by default): its box, the text node and its ink.
    // minW: the narrowest box taken (a full stop or a comma is narrower than a letter).
    function findGlyph(test, minW) {
        const root = document.getElementById('reader-pages');
        if (!root) return null;
        test = test || ((c) => /\p{L}/u.test(c)); minW = minW || 4;
        const spots = [], it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n, seenNodes = 0; (n = it.nextNode()) && seenNodes < 4000 && spots.length < 3000; seenNodes++) {
            const v = n.nodeValue;
            if (!v || !/\S/.test(v)) continue;
            const r = n.parentElement && n.parentElement.getBoundingClientRect();
            if (!r || !r.width || r.bottom <= SAFE.top || r.top >= view().h - SAFE.bottom) continue;
            for (let i = 0; i < v.length && spots.length < 3000; i++) if (test(v[i], v, i)) spots.push([n, i]);
        }
        for (let tries = 0; tries < 80 && spots.length; tries++) {
            const k = Math.floor(Math.random() * spots.length), [n, i] = spots[k];
            spots[k] = spots[spots.length - 1]; spots.pop();
            const range = document.createRange(); range.setStart(n, i); range.setEnd(n, i + 1);
            const b = range.getBoundingClientRect();
            if (b.width < minW || b.height < 8 || !insideSafe(b.left, b.top) || !insideSafe(b.right, b.bottom)) continue;
            if (!seen(b, (e) => root.contains(e))) continue;   // a letter of the next page in the strip: laid out, not shown
            const r = Math.max(3, Math.min(11, b.height * 0.26));
            const x = b.right - r * 0.35, y = b.top + b.height * 0.32;   // the upper corner of the letter, partly over its ink
            const ink = getComputedStyle(n.parentElement).color;
            // watched: the paragraph (block) around the letter. A tapped word gets wrapped in a highlight and the text node is
            // split, which is not a new picture of the page; the paragraph moving or changing size is.
            let el = n.parentElement;
            while (el && el.parentElement && el.id !== 'reader-pages' && getComputedStyle(el).display.startsWith('inline')) el = el.parentElement;
            return { kind: 'letter', x, y, r, box: b, node: n, index: i, ch: n.nodeValue[i], el, offset: textOffset(el, n, i), anchor: b,
                ink: opaque(ink) && getComputedStyle(n.parentElement).opacity !== '0' ? ink : '#444', paper: paperAt(b.right + 1, b.top + 1) };
        }
        return null;
    }
    const findLetter = () => findGlyph();
    // A visible picture of the book: a bite out of one of its edges.
    function findImage() {
        const imgs = [...document.querySelectorAll('#reader-pages img')].filter(im => { const b = im.getBoundingClientRect();
            return b.width >= 48 && b.height >= 48 && insideSafe(b.left + 10, b.top + 10) && insideSafe(b.right - 10, b.bottom - 10) && seen(b, (e) => e === im); });
        if (!imgs.length) return null;
        const im = imgs[Math.floor(Math.random() * imgs.length)], b = im.getBoundingClientRect(), r = Math.max(7, Math.min(14, Math.min(b.width, b.height) * 0.09));
        const side = Math.floor(Math.random() * 4), t = rand(0.25, 0.75);
        const [x, y, ox, oy] = [[b.left + b.width * t, b.top, 0, -3], [b.right, b.top + b.height * t, 3, 0], [b.left + b.width * t, b.bottom, 0, 3], [b.left, b.top + b.height * t, -3, 0]][side];
        return { kind: 'image', x, y, r, box: b, el: im, anchor: b, ink: '#6b5a48', paper: paperAt(x + ox, y + oy), side };
    }
    function findTarget(kind) {
        if (kind === 'image') return findImage();
        if (kind === 'letter') return findLetter();
        return (Math.random() < 0.35 && findImage()) || findLetter() || findImage();
    }
    // One bite: three overlapping round tooth marks, drawn one by one while the ant chews, and a few crumbs.
    function makeBite(t) {
        const el = document.createElementNS(SVG_NS, 'svg'), R = t.r, S = R * 4;
        el.setAttribute('class', 'ant-bite'); el.setAttribute('aria-hidden', 'true');
        el.setAttribute('width', String(S * 2)); el.setAttribute('height', String(S * 2)); el.setAttribute('viewBox', `${-S} ${-S} ${S * 2} ${S * 2}`);
        el.style.transform = `translate(${(t.x - S).toFixed(1)}px, ${(t.y - S).toFixed(1)}px)`;
        if (t.paper.filter && t.paper.filter !== 'none') el.style.filter = t.paper.filter;
        const a0 = rand(0, Math.PI * 2), marks = [];
        for (let k = 0; k < 3; k++) {
            const ang = a0 + (k - 1) * 0.9, d = k === 1 ? 0 : R * 0.55;
            const c = document.createElementNS(SVG_NS, 'circle');
            c.setAttribute('cx', (Math.cos(ang) * d).toFixed(2)); c.setAttribute('cy', (Math.sin(ang) * d).toFixed(2));
            c.setAttribute('r', (R * (k === 1 ? 1 : 0.72)).toFixed(2)); c.setAttribute('fill', t.paper.color); c.style.display = 'none';
            el.appendChild(c); marks.push(c);
        }
        const crumbs = document.createElementNS(SVG_NS, 'g'); crumbs.style.display = 'none';
        for (let k = 0; k < 4; k++) {
            const c = document.createElementNS(SVG_NS, 'circle'), ang = rand(0, Math.PI * 2), d = R * rand(1.5, 2.8);
            c.setAttribute('cx', (Math.cos(ang) * d).toFixed(2)); c.setAttribute('cy', (Math.sin(ang) * d).toFixed(2));
            c.setAttribute('r', (Math.max(0.6, R * rand(0.08, 0.16))).toFixed(2)); c.setAttribute('fill', t.ink);
            crumbs.appendChild(c);
        }
        el.appendChild(crumbs);
        ensureLayer().insertBefore(el, layer.firstChild);   // under the ants
        const bite = { el, marks, crumbs, stages: 0, target: t, box: { x: t.box.left, y: t.box.top, w: t.box.width, h: t.box.height },
            anchor: { x: t.anchor.left, y: t.anchor.top, w: t.anchor.width, h: t.anchor.height }, sig: pageSignature(),
            theme: document.body.getAttribute('data-theme') };
        bites.push(bite); watchBites();
        return bite;
    }
    function growBite(bite, stages) {
        while (bite.stages < Math.min(3, stages)) bite.marks[bite.stages++].style.display = '';
        if (bite.stages >= 2) bite.crumbs.style.display = '';
    }
    function clearBites(why) {
        if (bites.length) biteGoneWhy = why || 'cleared';
        for (const b of bites) b.el.remove();
        bites = [];
        if (biteWatch) { clearInterval(biteWatch); biteWatch = 0; }
    }
    // The page drawn again? Then the bites go (not on a timer of their own: only while one exists).
    function bitesStale() {
        if (!bites.length) return false;
        if (document.visibilityState === 'hidden') return false;
        for (const b of bites) {
            if (pageSignature() !== b.sig) return 'page';
            if (document.body.getAttribute('data-theme') !== b.theme) return 'theme';
            if (!b.target.el.isConnected) return 'removed';
            const now = b.target.kind === 'letter' ? letterAt(b.target.el, b.target.offset) : b.target.el.getBoundingClientRect(), was = b.anchor;
            if (!now) return 'moved';
            if (Math.abs(now.left - was.x) > 1 || Math.abs(now.top - was.y) > 1 || Math.abs(now.width - was.w) > 1 || Math.abs(now.height - was.h) > 1) return 'moved';
        }
        return false;
    }
    // The letter is found again by its place in the paragraph's text, not by its text node: a tapped word is wrapped in a
    // highlight (the node is split) without the page being drawn again.
    function textOffset(el, node, i) {
        let off = 0; const it = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n; (n = it.nextNode());) { if (n === node) return off + i; off += n.nodeValue.length; }
        return -1;
    }
    function letterAt(el, off) {
        if (off < 0) return null;
        const it = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n; (n = it.nextNode());) {
            if (off < n.nodeValue.length) { const g = document.createRange(); g.setStart(n, off); g.setEnd(n, off + 1); return g.getBoundingClientRect(); }
            off -= n.nodeValue.length;
        }
        return null;
    }
    // The thief's prize: the letter goes out of the page (the paper's colour over its place, kept like a bite until the
    // page is drawn again) and into its mandibles, in the book's own font and ink; the crumb is dropped for it.
    // The stolen letter is 2–3 times the ant's own size (owner 2026-12-07: ants carry loads far bigger than themselves).
    const LOOT_PX = 56;
    // The paper's colour over a character of the page, kept like a bite until the page is drawn again.
    function makeHole(t) {
        const b = t.box, el = document.createElement('div');
        el.className = 'ant-bite ant-hole'; el.setAttribute('aria-hidden', 'true');
        Object.assign(el.style, { width: `${(b.width + 1).toFixed(1)}px`, height: `${b.height.toFixed(1)}px`, background: t.paper.color,
            transform: `translate(${(b.left - 0.5).toFixed(1)}px, ${b.top.toFixed(1)}px)` });
        if (t.paper.filter && t.paper.filter !== 'none') el.style.filter = t.paper.filter;
        ensureLayer().insertBefore(el, layer.firstChild);
        bites.push({ el, marks: [], crumbs: { style: { display: '' } }, stages: 3, stolen: true, target: t,
            box: { x: b.left, y: b.top, w: b.width, h: b.height }, anchor: { x: t.anchor.left, y: t.anchor.top, w: t.anchor.width, h: t.anchor.height },
            sig: pageSignature(), theme: document.body.getAttribute('data-theme') });
        watchBites();
        return bites[bites.length - 1];
    }
    // Something drawn over the page (a moved comma, a rolled full stop, a word made of stolen letters), kept like a bite
    // until the page is drawn again; `t` (a character found on the page) is the place it is watched by.
    function addOverlay(el, t) {
        el.classList.add('ant-bite'); el.setAttribute('aria-hidden', 'true');
        ensureLayer().insertBefore(el, layer.firstChild);
        const b = t.box;
        bites.push({ el, marks: [], crumbs: { style: { display: '' } }, stages: 3, stolen: true, overlay: true, target: t,
            box: { x: b.left, y: b.top, w: b.width, h: b.height }, anchor: { x: t.anchor.left, y: t.anchor.top, w: t.anchor.width, h: t.anchor.height },
            sig: pageSignature(), theme: document.body.getAttribute('data-theme') });
        watchBites();
        return bites[bites.length - 1];
    }
    function removeBite(rec) { rec.el.remove(); bites = bites.filter(b => b !== rec); if (!bites.length && biteWatch) { clearInterval(biteWatch); biteWatch = 0; } }
    // A character of the page drawn on its own, in the book's font and ink.
    function glyph(t, px) {
        const cs = getComputedStyle(t.node.parentElement), g = document.createElement('span');
        g.textContent = t.ch || t.node.nodeValue[t.index];
        Object.assign(g.style, { fontFamily: cs.fontFamily, fontWeight: cs.fontWeight, fontStyle: cs.fontStyle, color: t.ink,
            fontSize: `${(px || parseFloat(cs.fontSize) || 16).toFixed(1)}px`, lineHeight: '1', whiteSpace: 'pre' });
        return g;
    }
    // Into the mandibles: the crumb is dropped for it.
    function attachLoot(a, t) {
        const loot = glyph(t, LOOT_PX); loot.className = 'ant-loot';
        const crumb = a.el.querySelector('.ant-crumb'); if (crumb) crumb.remove();
        a.carry = false; a.el.classList.remove('carrying'); a.el.classList.add('looting');
        a.el.appendChild(loot); a.loot = loot.textContent;
        return loot;
    }
    function dropLoot(a) {
        const loot = a.el.querySelector('.ant-loot'); if (loot) loot.remove();
        a.loot = ''; a.el.classList.remove('looting'); a.hurry = 1;
    }
    function steal(a, t, alone) {
        makeHole(t); attachLoot(a, t);
        if (alone) return;
        // the others notice: some of them (never all) run after it
        const free = ants.filter(x => x !== a && !x.leaveSpeed && !x.held && !(x.nibbler && x.task && x.task !== 'done'));
        const n = Math.min(free.length, Math.max(1, ants.length - 2));
        for (const x of free.sort(() => Math.random() - 0.5).slice(0, n)) startChase(x, performance.now());
    }
    // ---- the fight for the letter ----
    function startChase(a, now) { if (fights >= cfg.maxFights) return; a.chase = true; a.chaseStart = now; a.pauseLeft = 0; }
    function giveLoot(from, to) {
        const loot = from.el.querySelector('.ant-loot');
        if (!loot) return;
        const crumb = to.el.querySelector('.ant-crumb'); if (crumb) crumb.remove();
        to.carry = false; to.el.classList.remove('carrying'); to.el.classList.add('looting'); to.el.appendChild(loot); to.loot = from.loot;
        from.loot = ''; from.el.classList.remove('looting'); from.hurry = 1;
    }
    // One chaser's frame; true = it moved itself.
    function chaseStep(a, now, dt) {
        const c = ants.find(x => x.loot && !x.leaveSpeed);
        if (!c || c === a || fights >= cfg.maxFights || now - a.chaseStart > cfg.chaseMs) { a.chase = false; a.tussle = null; return false; }
        if (a.pauseLeft > 0) return false;   // knocked over in the last tussle: a moment to get up
        const dir = Math.atan2(c.y - a.y, c.x - a.x), dist = Math.hypot(c.x - a.x, c.y - a.y);
        if (a.tussle) {
            // both pull, heads locked over the letter, shaking it between them
            // a tug of war: the pair is dragged to and fro along their line, the letter swings, both jerk at it
            const el = now - a.tussle, done = el / cfg.tussleMs, jerk = Math.sin(now / 38), drag = Math.sin(el / 230) * 14 + Math.sin(el / 97) * 4;
            const ax = Math.cos(a.tussleDir), ay = Math.sin(a.tussleDir);
            c.x = a.tussleX + ax * drag; c.y = a.tussleY + ay * drag;
            a.x = c.x - ax * (15 + 3 * jerk); a.y = c.y - ay * (15 + 3 * jerk);
            a.heading = a.tussleDir + jerk * 0.35; c.heading = c.tussleHeading + Math.sin(now / 31) * 0.45; c.tusslingSince = now;
            a.phase += dt * 45; c.phase += dt * 45;
            const loot = c.el.querySelector('.ant-loot'); if (loot) loot.style.rotate = `${(Math.sin(now / 70) * 30 + Math.sin(now / 23) * 8).toFixed(1)}deg`;
            if (done >= 1) {
                fights++; a.tussle = null; c.tussling = false; if (loot) loot.style.rotate = '';
                if (Math.random() < cfg.grabChance) {
                    giveLoot(c, a); a.chase = false; a.hurry = 1.5; a.heading = dir + Math.PI + rand(-0.5, 0.5); a.nextChange = rand(0.3, 0.6);
                    c.pauseLeft = 0.6; c.dizzy = rand(10, 16) * (Math.random() < 0.5 ? -1 : 1); startChase(c, now);   // robbed: it spins, gets up, gives chase
                } else { a.pauseLeft = rand(0.6, 1); a.dizzy = rand(10, 16) * (Math.random() < 0.5 ? -1 : 1); c.hurry = 1.6; c.heading = dir + rand(-0.4, 0.4); c.nextChange = rand(0.3, 0.6); }
            }
            return true;
        }
        if (dist < 17 && !c.tussling && !c.held) {
            a.tussle = now; a.tussleDir = dir; a.tussleX = c.x; a.tussleY = c.y; c.tussling = true; c.tusslingSince = now; c.tussleHeading = dir + Math.PI; c.pauseLeft = 0;
            return true;
        }
        a.heading += angleTo(a.heading, dir) * Math.min(1, dt * 7);
        const { w, h } = view();
        a.x = Math.max(EDGE, Math.min(w - EDGE, a.x + Math.cos(a.heading) * cfg.chaseSpeed * dt));
        a.y = Math.max(EDGE, Math.min(h - EDGE, a.y + Math.sin(a.heading) * cfg.chaseSpeed * dt));
        a.phase += dt * cfg.chaseSpeed * 0.45;
        return true;
    }
    function watchBites() {
        if (!biteWatch) biteWatch = setInterval(() => { const why = bitesStale(); if (why) clearBites(why); }, 400);
    }
    // The nibbler's own steps; true = it moved itself this frame.
    // Its walk and its chewing go by the clock, not by frames: on a busy page (a PDF being drawn) frames come slowly.
    function nibbleStep(a, now) {
        if (a.task === 'done' || leaving) return false;
        const dt = a.lastStep ? Math.min(0.2, (now - a.lastStep) / 1000) : 0;
        a.lastStep = now;
        if (!a.task) {
            if (now < a.nibbleAt) return false;
            // the page still sliding in (a page turn's animation): look again a moment later; nothing to bite: give up after a few looks
            const sliding = !!document.querySelector('#reader-pages.anim');
            let t = sliding ? null : a.thief ? findLetter() : findTarget(cfg.nibbleKind);
            // the thief grabs the letter by its middle
            if (t && a.thief) t = Object.assign({}, t, { x: t.box.left + t.box.width / 2, y: t.box.top + t.box.height / 2 });
            if (!t) { a.looks = (a.looks || 0) + 1; if (a.looks >= 6) a.task = 'done'; else a.nibbleAt = now + 700; return false; }
            a.task = 'seek'; a.goal = t; a.pauseLeft = 0; a.seekStart = now;
            if (cfg.nibbleFrom > 0 && Math.hypot(t.x - a.x, t.y - a.y) > cfg.nibbleFrom) {
                const k = Math.atan2(a.y - t.y, a.x - t.x); a.x = t.x + Math.cos(k) * cfg.nibbleFrom; a.y = t.y + Math.sin(k) * cfg.nibbleFrom;
            }
        }
        const t = a.goal, dir = Math.atan2(t.y - a.y, t.x - a.x);
        if (a.task === 'seek') {
            const head = 5, hx = a.x + Math.cos(a.heading) * head, hy = a.y + Math.sin(a.heading) * head;
            const dist = Math.hypot(t.x - hx, t.y - hy);
            if (dist < 2.5 || Math.hypot(t.x - a.x, t.y - a.y) < head) {
                if (a.thief) { a.task = 'tug'; a.chewStart = now; a.chewHeading = dir; return true; }
                a.task = 'chew'; a.chewStart = now; a.chewLeft = cfg.chewMs / 1000; a.chewHeading = dir; a.bite = makeBite(t);
                return true;
            }
            if (now - a.seekStart > 15000) { a.task = 'done'; return false; }   // never got there (held, blocked): it gives up
            // close by it heads straight for it (no circling round the letter)
            a.heading = dist < 24 ? dir : a.heading + angleTo(a.heading, dir) * Math.min(1, dt * 5) + rand(-0.6, 0.6) * dt;
            const v = Math.min(a.speed + 10, dist * 4 + 12);
            a.x += Math.cos(a.heading) * v * dt; a.y += Math.sin(a.heading) * v * dt;
            a.phase += dt * v * 0.45;
            return true;
        }
        if (a.task === 'chew') {
            const done = (now - a.chewStart) / cfg.chewMs;
            a.chewLeft = Math.max(0, (cfg.chewMs - (now - a.chewStart)) / 1000);
            growBite(a.bite, done >= 0.85 ? 3 : done >= 0.55 ? 2 : done >= 0.2 ? 1 : 0);
            a.heading = a.chewHeading + Math.sin(now / 55) * 0.22;   // the head works side to side, greedily
            if (done >= 1) {
                growBite(a.bite, 3); a.heading = a.chewHeading + Math.PI + rand(-0.8, 0.8); a.nextChange = rand(0.3, 0.8);
                // more to spoil: a short run, then the next letter or picture
                if (--a.bitesLeft > 0) { a.task = null; a.looks = 0; a.nibbleAt = now + rand(cfg.nextBiteMs[0], cfg.nextBiteMs[1]); a.hurry = 1.35; }
                else { a.task = 'done'; a.hurry = 1; }
            }
            return true;
        }
        if (a.task === 'tug') {
            // the thief pulls at its letter: backwards and forwards, the head jerking, then the letter comes out
            const done = (now - a.chewStart) / cfg.tugMs, pull = Math.sin(now / 45);
            a.heading = a.chewHeading + pull * 0.3;
            a.x = t.x - Math.cos(a.chewHeading) * (5 + 2.5 * Math.max(0, pull)); a.y = t.y - Math.sin(a.chewHeading) * (5 + 2.5 * Math.max(0, pull));
            if (done >= 1) { steal(a, t); a.task = 'done'; a.heading = a.chewHeading + Math.PI + rand(-0.6, 0.6); a.nextChange = rand(0.2, 0.5); a.hurry = 1.5; }
            return true;
        }
        return false;
    }

    // The screen turned/resized: ants that wander stay on it.
    function keepInside() {
        const { w, h } = view();
        for (const a of ants) if (!a.leaveSpeed) { a.x = Math.max(EDGE, Math.min(w - EDGE, a.x)); a.y = Math.max(EDGE, Math.min(h - EDGE, a.y)); place(a); }
    }
    window.addEventListener('resize', () => { keepInside(); clearBites('resize'); });
    window.addEventListener('orientationchange', () => { keepInside(); clearBites('resize'); });

    // Anything the reader does other than touching an ant sends them away.
    const isAnt = (t) => !!(t && t.closest && t.closest('.reader-ant, .ladybug'));
    window.addEventListener('pointerdown', (e) => {
        if (!ants.length || isAnt(e.target)) return;
        if (act && !leaving && act.touch && act.touch(e.clientX, e.clientY, performance.now())) return;   // a scene that answers a touch itself
        leave(true, 'touch');
    }, { capture: true, passive: true });
    window.addEventListener('keydown', () => { if (ants.length) leave(true, 'key'); }, true);
    window.addEventListener('wheel', () => { if (ants.length) leave(true, 'wheel'); }, { capture: true, passive: true });
    document.addEventListener('scroll', (e) => {
        if (ants.length) leave(true, 'scroll');
        // the page itself moved (not the strip of the translation popup): the bites go with the old picture
        const t = e.target, hit = (b) => t === document || t === document.documentElement || (t.contains && t.contains(b.target.el));
        if (bites.some(hit)) clearBites('scroll');
    }, { capture: true, passive: true });

    // Back on screen: the ants are put on the page in the same moment, before the first new frame is painted, already
    // spread over the page with their legs mid-step, so the screen lights up with ants that are already running (owner
    // 2026-12-07: «мурахи мають бути ще на чорному екрані»). Android may report the return as «resume» (a frozen page)
    // before «visibilitychange»: whichever comes first places them, once.
    function back() {
        if (hiddenAt === null || document.visibilityState === 'hidden') return;
        const away = Date.now() - hiddenAt;
        hiddenAt = null;
        if (away >= cfg.idleMs && !blockedBy()) spawn();
    }
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
            hiddenAt = Date.now();
            clearAnts();   // nobody sees them: no frames in the background
            return;
        }
        back();
    });
    document.addEventListener('resume', back);
    window.addEventListener('pageshow', (e) => { if (e.persisted) back(); });

    // ---- the switch in the menu (Settings → App) ----
    function syncSwitch() {
        const btn = document.getElementById('btn-ants');
        if (btn) btn.setAttribute('aria-checked', String(enabled()));
    }
    const btn = document.getElementById('btn-ants');
    if (btn) btn.addEventListener('click', () => {
        writeStored(ANTS_KEY, enabled() ? '0' : '1');
        if (!enabled()) { clearAnts(); clearBites('off'); }
        syncSwitch();
    });
    syncSwitch();
    window.addEventListener('storage', (e) => { if (e.key === ANTS_KEY) syncSwitch(); });

    // ---- what the scenes (js/ants-acts.js) are given ----
    // Walk towards (x, y) at v px/s; true once there. A held ant stays where it is.
    function moveTo(a, x, y, v, dt, near) {
        if (a.held) return false;
        const dx = x - a.x, dy = y - a.y, d = Math.hypot(dx, dy);
        if (d <= (near || 1.5)) return true;
        const dir = Math.atan2(dy, dx), step = Math.min(d, v * dt);
        a.heading += angleTo(a.heading, dir) * Math.min(1, dt * 9);
        a.x += Math.cos(dir) * step; a.y += Math.sin(dir) * step; a.phase += step * 0.45;
        return d - step <= (near || 1.5);
    }
    // The empty space between two paragraphs on screen: { x1, x2, top, bottom, t } (t: a letter of the upper one).
    function findGap() {
        const root = document.getElementById('reader-pages'); if (!root) return null;
        const blocks = [...root.querySelectorAll('p, div, li, h1, h2, h3, h4, blockquote')].filter(el => {
            if (el.children.length && [...el.children].some(c => !getComputedStyle(c).display.startsWith('inline'))) return false;
            const r = el.getBoundingClientRect(); return r.width > 80 && r.height > 8 && /\S/.test(el.textContent) && insideSafe(r.left + 2, r.top + 2) && insideSafe(r.right - 2, r.bottom - 2) && seen(r, (e) => root.contains(e));
        }).map(el => [el, el.getBoundingClientRect()]).sort((p, q) => p[1].top - q[1].top);
        const gaps = [];
        for (let k = 0; k + 1 < blocks.length; k++) {
            const [el, a] = blocks[k], b = blocks[k + 1][1];
            if (b.top - a.bottom >= 10 && b.top - a.bottom <= 90) gaps.push({ el, x1: Math.max(a.left, b.left), x2: Math.min(a.right, b.right), top: a.bottom, bottom: b.top });
        }
        if (!gaps.length) return findLineGap();
        const g = gaps[Math.floor(Math.random() * gaps.length)];
        g.t = findGlyphIn(g.el); return g.t ? g : null;
    }
    // Paragraphs laid out in one block (a text book's columns): the empty line is found by looking down the column for text.
    function textAt(x, y) {
        const r = document.caretRangeFromPoint ? document.caretRangeFromPoint(x, y) : null;
        if (!r || r.startContainer.nodeType !== 3) return false;
        const n = r.startContainer, o = Math.min(r.startOffset, n.nodeValue.length - 1); if (o < 0) return false;
        const g = document.createRange(); g.setStart(n, o); g.setEnd(n, o + 1); const b = g.getBoundingClientRect();
        return b.height > 0 && y >= b.top - 1 && y <= b.bottom + 1 && Math.abs(b.left + b.width / 2 - x) < 14 && /\S/.test(n.nodeValue[o]);
    }
    function findLineGap() {
        const t = findGlyph(); if (!t) return null;
        const y0 = t.box.top + t.box.height / 2, { w, h } = view();
        // along the line both ways, over the spaces between words
        const near = (x) => textAt(x, y0) || textAt(x + 6, y0) || textAt(x - 6, y0);
        let x1 = t.box.left; while (x1 - 6 > SAFE.side && near(x1 - 6)) x1 -= 6;
        let x2 = t.box.right; while (x2 + 6 < w - SAFE.side && near(x2 + 6)) x2 += 6;
        const x = x1 + 6, rows = [];
        for (let y = SAFE.top + 4; y < h - SAFE.bottom - 4; y += 3) rows.push([y, textAt(x, y)]);
        const gaps = [];
        for (let k = 0; k < rows.length;) {
            if (rows[k][1]) { k++; continue; }
            let e = k; while (e < rows.length && !rows[e][1]) e++;
            if (k > 0 && e < rows.length && rows[e][0] - rows[k][0] >= 10 && rows[e][0] - rows[k][0] <= 90) gaps.push({ el: t.el, x1, x2: Math.max(x2, x1 + 200), top: rows[k][0], bottom: rows[e][0], t });
            k = e;
        }
        return gaps.length ? gaps[Math.floor(Math.random() * gaps.length)] : null;
    }
    // A letter inside one element (a paragraph), for the place a scene is watched by.
    function findGlyphIn(el, test) {
        const old = findGlyph; let found = null;
        for (let tries = 0; tries < 6 && !found; tries++) { const t = old(test); if (t && el.contains(t.node)) found = t; }
        if (found) return found;
        const it = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n; (n = it.nextNode());) for (let i = 0; i < n.nodeValue.length; i++) {
            if (!(test || ((c) => /\p{L}/u.test(c)))(n.nodeValue[i])) continue;
            const range = document.createRange(); range.setStart(n, i); range.setEnd(n, i + 1); const b = range.getBoundingClientRect();
            if (!b.width || !insideSafe(b.left, b.top)) continue;
            const ink = getComputedStyle(n.parentElement).color;
            return { kind: 'letter', x: b.left, y: b.top, r: 4, box: b, node: n, index: i, ch: n.nodeValue[i], el, offset: textOffset(el, n, i), anchor: b,
                ink: opaque(ink) ? ink : '#444', paper: paperAt(b.right + 1, b.top + 1) };
        }
        return null;
    }
    function findPicture() {
        const im = [...document.querySelectorAll('#reader-pages img')].find(im => { const b = im.getBoundingClientRect();
            return b.width >= 60 && b.height >= 40 && insideSafe(b.left + 10, b.top + 10) && insideSafe(b.right - 10, b.bottom - 10) && seen(b, (e) => e === im); });
        return im ? { el: im, box: im.getBoundingClientRect() } : null;
    }
    // The place of a character of a found one's paragraph that passes `test` (a space to move a comma to), on the page as it
    // is shown: the paragraph may run on into the next page of the strip, laid out but clipped away (see seen() above). A
    // comma moved there vanished and its mark was over no page at all (tests/ants_acts_browser.py check 11, 2026-12-11).
    function charBox(t, test, minDist) {
        const root = document.getElementById('reader-pages'), spots = [], it = document.createTreeWalker(t.el, NodeFilter.SHOW_TEXT);
        for (let n; (n = it.nextNode());) for (let i = 0; i < n.nodeValue.length; i++) if (test(n.nodeValue[i]) && !(n === t.node && i === t.index)) {
            const range = document.createRange(); range.setStart(n, i); range.setEnd(n, i + 1); const b = range.getBoundingClientRect();
            if (b.width && b.height && insideSafe(b.left, b.top) && insideSafe(b.right, b.bottom) && Math.hypot(b.left - t.box.left, b.top - t.box.top) >= (minDist || 0)) spots.push(b);
        }
        while (spots.length) {
            const k = Math.floor(Math.random() * spots.length), b = spots[k];
            spots[k] = spots[spots.length - 1]; spots.pop();
            if (!root || seen(b, (e) => root.contains(e))) return b;
        }
        return null;
    }
    const KIT = {
        get ants() { return ants; }, cfg, rand, view, angleTo, place, moveTo, findGlyph, findGlyphIn, findGap, findPicture, charBox, SAFE, insideSafe,
        makeHole, addOverlay, removeBite, glyph, attachLoot, dropLoot, giveLoot, startChase, steal, layer: () => ensureLayer(),
        get bites() { return bites; }, LOOT_PX, SVG_NS, findTarget, makeBite, growBite, blockedBy, pageBusy, pageSignature, ensureLayer
    };
    window.ReaderAnts = { registerAct: (name, def) => { ACTS[name] = def; }, kit: KIT };

    // ---- test hook (tests/idle_ants_browser.py) ----
    window.__ants = {
        thresholds: cfg,
        constants: { ANTS_IDLE_MS, ANTS_LIFETIME_MS, ANTS_MAX, ANTS_MIN, ANTS_KEY, HIT },
        spawn: (n) => blockedBy() ? 0 : spawn(n),
        nibbleNow: (kind) => { const a = ants.find(x => x.nibbler); if (!a) return false; cfg.nibbleKind = kind || null; a.task = null; a.nibbleAt = 0; a.bitesLeft = cfg.nibbleBites; return true; },
        fights: () => fights,
        acts: () => ['classic', ...Object.keys(ACTS)],
        kit: KIT,
        act: () => ({ name: actName, done: !act || !!act.done, info: act && act.info ? act.info() : null }),
        stealNow: () => { const a = ants.find(x => x.thief); if (!a || a.loot) return false; a.task = null; a.looks = 0; a.nibbleAt = 0; return true; },
        bites: () => bites.map(b => ({ kind: b.target.kind, x: b.target.x, y: b.target.y, r: b.target.r, stages: b.stages, color: b.target.paper.color,
            filter: b.target.paper.filter, box: b.box, crumbs: b.crumbs.style.display !== 'none', stolen: !!b.stolen, overlay: !!b.overlay })),
        clearBites: () => clearBites('test'), biteGoneWhy: () => biteGoneWhy,
        leave: (quick) => leave(!!quick),
        blockedBy,
        state: () => ({
            count: ants.length, looping: !!raf, leaving, leftWhy, stops: stopCount, frames: frameNo, lastFrame, perfNow: performance.now(),
            ants: ants.map(a => ({ x: a.x, y: a.y, held: a.held, carry: a.carry, leaving: !!a.leaveSpeed, nibbler: a.nibbler, thief: a.thief, loot: a.loot, chase: !!a.chase, tussling: !!a.tussling || !!a.tussle, dizzy: a.dizzy || 0, hurry: a.hurry, bitesLeft: a.bitesLeft, task: a.task, chewLeft: a.chewLeft, chewStart: a.chewStart, seekStart: a.seekStart, lastStep: a.lastStep, goal: a.goal ? { x: a.goal.x, y: a.goal.y } : null, looks: a.looks || 0,
                rect: (r => ({ x: r.x, y: r.y, w: r.width, h: r.height }))(a.el.getBoundingClientRect()) }))
        })
    };
})();
