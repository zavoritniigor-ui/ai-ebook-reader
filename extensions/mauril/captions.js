// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
/* extensions/mauril/captions.js — subtitles you can tap (owner, 2026-12-07: translate any word or sentence on Mauril).
 *
 * Subtitles the browser draws itself (a <track> of a <video>) are pictures, not text: no word in them can be tapped.
 * When a video shows such subtitles, this takes them over: the track keeps running hidden and its current line is
 * written as real text in a bar over the bottom of the video. A tap on a word there goes to translate.js like any
 * text on the page (word, 🔊, «Речення ⤢»), and pauses the video so the line stays while it is read.
 * Subtitles that the site draws as ordinary page text need nothing: translate.js already reads them.
 * Turning the subtitles off in the player turns the bar off; on again, it comes back.
 */
(() => {
    // The extension (bridge.js stood aside on a page of our reading proxy), or the bookmark (proxy-assets/bookmarklet.js).
    if (!globalThis.__ppExtension && !(document.currentScript && document.currentScript.dataset.mode === 'bookmarklet')) return;
    const BAR_ATTR = 'data-pp-captions';
    const taken = new WeakSet();   // tracks this script switched from «showing» to «hidden»
    const watched = new WeakSet();   // videos already followed
    const bars = new Map();   // video → its bar

    const cueText = cue => String(cue.text || '')
        .replace(/<[^>]*>/g, '')   // WebVTT voice, class and time tags
        .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
        .trim();
    const isSubs = t => t.kind === 'subtitles' || t.kind === 'captions';
    const ourTrack = video => [...video.textTracks].find(t => taken.has(t) && t.mode === 'hidden');

    function barFor(video) {
        let bar = bars.get(video);
        if (bar) return bar;
        bar = document.createElement('div');
        bar.setAttribute(BAR_ATTR, '');
        bar.lang = 'fr';
        Object.assign(bar.style, {
            position: 'fixed', zIndex: '2147483640', display: 'none', boxSizing: 'border-box', textAlign: 'center',
            padding: '6px 12px', borderRadius: '8px', background: 'rgba(0,0,0,.78)', color: '#fff',
            font: '600 20px/1.35 system-ui, sans-serif', whiteSpace: 'pre-line', cursor: 'text', userSelect: 'text',
            textShadow: '0 1px 2px #000', pointerEvents: 'auto',
        });
        // The line must stay while it is read: a tap on it pauses the video (the tap itself still translates the word).
        bar.addEventListener('pointerdown', () => { if (!video.paused) { try { video.pause(); } catch (e) {} } });
        bars.set(video, bar);
        return bar;
    }

    function place(video, bar) {
        const r = video.getBoundingClientRect();
        if (!r.width || !r.height) { bar.style.display = 'none'; return; }
        const host = document.fullscreenElement || document.documentElement;
        if (bar.parentNode !== host) host.appendChild(bar);   // in full screen only that element is drawn
        bar.style.left = Math.max(0, r.left + r.width * 0.05) + 'px';
        bar.style.width = (r.width * 0.9) + 'px';
        bar.style.bottom = Math.max(8, innerHeight - r.bottom + Math.min(48, r.height * 0.08)) + 'px';
    }

    function render(video) {
        const bar = barFor(video), track = ourTrack(video);
        const text = track && track.activeCues ? [...track.activeCues].map(cueText).filter(Boolean).join('\n') : '';
        if (!text) { bar.style.display = 'none'; return; }
        if (bar.textContent !== text) bar.textContent = text;
        place(video, bar);
        bar.style.display = 'block';
    }

    // A subtitle track the player shows becomes ours: hidden for the browser, drawn by us.
    function takeOver(video) {
        for (const t of video.textTracks) {
            if (!isSubs(t)) continue;
            if (t.mode === 'showing') { taken.add(t); t.mode = 'hidden'; }
            else if (t.mode === 'disabled') taken.delete(t);   // the player turned them off
            if (!t.__ppCue) { t.__ppCue = true; t.addEventListener('cuechange', () => render(video)); }
        }
        render(video);
    }

    function watch(video) {
        if (watched.has(video)) return;
        watched.add(video);
        video.textTracks.addEventListener('change', () => takeOver(video));
        video.textTracks.addEventListener('addtrack', () => takeOver(video));
        video.addEventListener('loadedmetadata', () => takeOver(video));
        takeOver(video);
    }

    // Full screen draws only the full-screen element: the translation panel and «⇄» (translate.js, [data-pp]) and the
    // bars move into it, and back out when it ends.
    const PP = 'div[data-pp], button[data-pp]';
    function follow() {
        const host = document.fullscreenElement || document.documentElement;
        for (const el of document.querySelectorAll(PP)) if (el.parentNode !== host) host.appendChild(el);
        replace();
    }

    const scan = root => { if (root.querySelectorAll) root.querySelectorAll('video').forEach(watch); if (root.tagName === 'VIDEO') watch(root); };
    scan(document);
    new MutationObserver(list => {
        for (const rec of list) for (const n of rec.addedNodes) if (n.nodeType === 1) {
            scan(n);
            if (document.fullscreenElement && n.matches && n.matches(PP) && n.parentNode !== document.fullscreenElement) document.fullscreenElement.appendChild(n);
        }
        for (const [video, bar] of bars) if (!video.isConnected) { bar.remove(); bars.delete(video); }
    }).observe(document.documentElement, { childList: true, subtree: true });
    const replace = () => { for (const [video, bar] of bars) if (bar.style.display === 'block') place(video, bar); };
    addEventListener('scroll', replace, { passive: true, capture: true });
    addEventListener('resize', replace, { passive: true });
    document.addEventListener('fullscreenchange', follow);
})();
