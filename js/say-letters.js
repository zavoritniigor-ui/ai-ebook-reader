// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// ========== «ВИМОВА»: WHICH LETTERS MADE EACH SOUND (owner, 2026-12-18) ==========
// Owner: «якщо якийсь звук в слові був вимовлений неправильно, то має відображатися речення і словами, і виділенням іншим кольором
// звуку … Microsoft … оцінює кожен звук окремо і не повертає самої букви … потрібно розробити алгоритм, який буде … вичисляти, яка це
// саме буква». js/game-say.js colours those letters in the book and in the window.
// - French (fr-FR, fr-CA): Azure's pronunciation assessment scores every sound of a word, in order, but names none (checked
//   2026-12-18 with IPA, SAPI and NBestPhonemeCount: the names stay empty). The written word is cut into letter groups that each
//   make a known number of sounds (eau → 1, oi → 2 /wa/, a silent final s → 0, x → 2 /ks/), some with a choice (a final «e» said
//   or not, «ent» of a verb silent or /ɑ̃/ of a noun, a liaison consonant before a vowel). The cheapest choice whose sounds add up
//   to Azure's number gives each sound its letters. Measured on 2 771 words of «Petites histoires» and «Par ici 3-4» read by
//   Azure's Québec and France voices: 99.3 % fit (the rest are words Azure misheard). On 57 words read with ONE sound swapped
//   (Azure's voice with an IPA phoneme tag), the swapped letters were among the letters of the sounds Azure scored below 70 in
//   98 % — Azure lowers the sound before a wrong one too, so every weak sound is marked, not only the worst.
// - English (en-US): Azure names every sound (IPA); the letters are found by lining the names up with the spelling.
// No network, no data files: a few rules, run on the answer the app already has.
(function (root) {
    'use strict';
    const V = 'aàâäeéèêëiîïoôöuùûüyÿœæ';
    const isV = c => !!c && V.includes(c);
    const FINAL_SAID = new Set(['c', 'r', 'f', 'l', 'q', 'k', 'b']);           // «CaReFuL»: usually said at a word's end
    const NASAL = /^(?:ain|aim|ein|eim|oin|ien|yen|an|am|en|em|in|im|yn|ym|on|om|un|um)/;

    // One letter group: [from, to) in the word, the sounds it may make with their costs (the usual one costs 0).
    const unit = (a, b, opts, kind) => ({ a, b, opts, kind });
    const one = (a, b, kind) => unit(a, b, [[1, 0]], kind);

    // Words said otherwise than their letters: the sounds per letter group, written out.
    const FR_WORDS = { est: [[0, 1, 1], [1, 3, [[0, 0], [1, 1], [2, 2]]]], et: [[0, 1, 1], [1, 2, [[0, 0], [1, 3]]]], es: [[0, 1, 1], [1, 2, 0]], monsieur: [[0, 1, 1], [1, 2, 1], [2, 3, 0], [3, 4, 1], [4, 5, 1], [5, 7, 1], [7, 8, 0]],
        femme: [[0, 1, 1], [1, 2, 1], [2, 4, 1], [4, 5, 0]], fils: [[0, 1, 1], [1, 2, 1], [2, 3, 0], [3, 4, 1]], eu: [[0, 2, 1]], eus: [[0, 2, 1], [2, 3, 0]], eut: [[0, 2, 1], [2, 3, 0]],
        second: [[0, 1, 1], [1, 2, 1], [2, 3, 1], [3, 5, 1], [5, 6, 0]], seconde: [[0, 1, 1], [1, 2, 1], [2, 3, 1], [3, 5, 1], [5, 6, 1], [6, 7, 0]], oignon: [[0, 2, 1], [2, 4, 1], [4, 6, 1]],
        six: [[0, 1, 1], [1, 2, 1], [2, 3, 1]], dix: [[0, 1, 1], [1, 2, 1], [2, 3, 1]], plus: [[0, 1, 1], [1, 2, 1], [2, 3, 1], [3, 4, 0]], tous: [[0, 1, 1], [1, 3, 1], [3, 4, 0]],
        ville: [[0, 1, 1], [1, 2, 1], [2, 4, 1], [4, 5, 0]], mille: [[0, 1, 1], [1, 2, 1], [2, 4, 1], [4, 5, 0]], tranquille: [[0, 1, 1], [1, 2, 1], [2, 4, 1], [4, 6, 1], [6, 7, 1], [7, 9, 1], [9, 10, 0]] };
    function frUnits(w, nextStartsVowel) {
        // «allez-vous», «est-ce», «après-midi»: each part is a word of its own
        const parts = [], re = /[^-]+/g; let m;
        while ((m = re.exec(w))) parts.push([m.index, m[0]]);
        if (parts.length > 1) return parts.flatMap(([at, part], k) => frUnits(part, k < parts.length - 1 ? isV(parts[k + 1][1][0].toLowerCase()) || parts[k + 1][1][0].toLowerCase() === 'h' : nextStartsVowel).map(u => ({ ...u, a: u.a + at, b: u.b + at })));
        // «c'est», «l'homme», «qu'il»: the elided part, then the word
        const apo = w.search(/['’]/);
        if (apo > 0 && apo < w.length - 1) {
            const head = frUnits(w.slice(0, apo), true).filter(u => u.kind !== 'e');
            return head.concat(frUnits(w.slice(apo + 1), nextStartsVowel).map(u => ({ ...u, a: u.a + apo + 1, b: u.b + apo + 1 })));
        }
        const fixed = FR_WORDS[w.toLocaleLowerCase('fr')];
        if (fixed) return fixed.map(([a, b, c]) => unit(a, b, Array.isArray(c) ? c : [[c, 0]], 'word'));
        const s = w.toLocaleLowerCase('fr');
        const out = [];
        const n = s.length;
        let i = 0;
        const at = (k, str) => s.startsWith(str, k);
        const nasalHere = k => {   // a nasal vowel: vowel letters + n/m not followed by a vowel or another n/m
            const m = NASAL.exec(s.slice(k));
            if (!m) return 0;
            const end = k + m[0].length, after = s[end];
            if (isV(after) || after === 'n' || after === 'm' || after === 'h') return 0;
            return m[0].length;
        };
        while (i < n) {
            const c = s[i], rest = n - i;
            if (c === '\'' || c === '’' || c === '-') { i++; continue; }
            const last = (len) => i + len >= n;   // this group ends the word
            // ---- vowels
            if (isV(c)) {
                if (at(i, 'eau')) { out.push(one(i, i + 3, 'v')); i += 3; continue; }
                // «ill» / a final «il» after a vowel (travaille, soleil, fauteuil, grenouille): /j/
                if (c === 'i' && i > 0 && isV(s[i - 1]) && (at(i, 'ill') || (at(i, 'il') && i + 2 === n))) {
                    const len = at(i, 'ill') ? 3 : 2; out.push(unit(i, i + len, [[1, 0], [0, 2]], 'j')); i += len; continue;
                }
                // «ill» after a vowel: «travail(le)», «soleil», «feuille»: the vowel, then /j/
                const nas = nasalHere(i);
                if (nas) {
                    const g = s.slice(i, i + nas);
                    // «ent» / «ent» at the end of a verb: silent; of a noun/adverb: ɑ̃. Both allowed, ɑ̃ cheaper for short words.
                    if (g === 'en' && s[i + 2] === 't' && i + 3 === n && i > 0) {
                        out.push(unit(i, i + 3, [[1, 1], [0, 1]], 'ent')); i += 3; continue;
                    }
                    const glide = g === 'oin' || g === 'ien' || g === 'yen';
                    out.push(unit(i, i + nas, glide ? [[2, 0], [1, 1]] : [[1, 0], [2, 2]], 'nasal'));
                    i += nas; continue;
                }
                if (at(i, 'oi') || at(i, 'oî')) { out.push(unit(i, i + 2, [[2, 0], [1, 1]], 'oi')); i += 2; continue; }
                if (at(i, 'oy') && isV(s[i + 2])) { out.push(unit(i, i + 2, [[3, 0], [2, 1]], 'oy')); i += 2; continue; }
                if (at(i, 'ou') || at(i, 'où') || at(i, 'oû')) {
                    // «oui», «ouest»: /w/ + vowel, the vowel is its own group
                    out.push(unit(i, i + 2, [[1, 0]], 'v')); i += 2; continue;
                }
                if (at(i, 'au') || at(i, 'ai') || at(i, 'aî') || at(i, 'ei') || at(i, 'eu') || at(i, 'eû') || at(i, 'œu')) {
                    if ((at(i, 'ai') || at(i, 'ei')) && (at(i + 1, 'ill') || (at(i + 1, 'il') && i + 3 === n))) {   // travail, soleil
                        out.push(one(i, i + 1, 'v')); i += 1; continue;   // a / e, then «il(l)» = /j/
                    }
                    if (at(i, 'ay') ) { out.push(unit(i, i + 2, [[2, 0], [1, 1]], 'v')); i += 2; continue; }
                    out.push(one(i, i + (at(i, 'œu') ? 3 : 2), 'v')); i += at(i, 'œu') ? 3 : 2; continue;
                }
                if (at(i, 'ay') && isV(s[i + 2])) { out.push(unit(i, i + 2, [[2, 0], [1, 1]], 'v')); i += 2; continue; }
                if (c === 'u' && at(i, 'ui')) { out.push(unit(i, i + 2, [[2, 0], [1, 1]], 'ui')); i += 2; continue; }
                if (c === 'e') {
                    // final «e», «es», «ent» (verbs): silent as a rule, a schwa when said carefully
                    if (i === n - 1) { out.push(unit(i, i + 1, i === 0 ? [[1, 0]] : [[0, 0], [1, 1]], 'e')); i++; continue; }
                    if (at(i, 'es') && i + 2 === n) {
                        if (i <= 2) {   // les, des, mes, ces, tes, ses: /e/, the s a liaison /z/
                            out.push(one(i, i + 1, 'v'));
                            out.push(unit(i + 1, i + 2, nextStartsVowel ? [[1, 0], [0, 1]] : [[0, 0], [1, 2]], 'liaison'));
                        } else {
                            out.push(unit(i, i + 2, [[0, 0], [1, 1]], 'e'));
                        }
                        i += 2; continue;
                    }
                    if (at(i, 'er') && i + 2 === n && n > 2) {   // parler: /e/, r silent; mer, hiver: /ɛʁ/
                        out.push(one(i, i + 1, 'v'));
                        out.push(unit(i + 1, i + 2, n <= 4 ? [[1, 0], [0, 1]] : [[0, 0], [1, 1]], 'final'));
                        i += 2; continue;
                    }
                    if ((at(i, 'ez') || at(i, 'et')) && i + 2 === n) { out.push(one(i, i + 1, 'v')); out.push(unit(i + 1, i + 2, [[0, 0], [1, 2]], 'final')); i += 2; continue; }
                    // «e» in an open syllable inside a word: often dropped (samedi, maintenant)
                    const c1 = s[i + 1], c2 = s[i + 2];
                    const closed = c1 && !isV(c1) && ((c2 && !isV(c2) && c2 !== 'r' && c2 !== 'l' && !(c1 + c2 === 'ch' || c1 + c2 === 'ph' || c1 + c2 === 'th' || c1 + c2 === 'gn')) || i + 2 >= n || c1 === 'x');
                    if (!closed && i > 0) { out.push(unit(i, i + 1, [[1, 0], [0, 1]], 'schwa')); i++; continue; }
                    out.push(one(i, i + 1, 'v')); i++; continue;
                }
                if (c === 'y' && isV(s[i + 1]) && i > 0) { out.push(unit(i, i + 1, [[2, 0], [1, 1]], 'v')); i++; continue; }
                if ((c === 'i' || c === 'u' || c === 'o') && isV(s[i + 1]) && !'u'.includes(s[i + 1]) && i > 0 && c !== 'o') {
                    // «ie», «ia», «io»: often /j/ + vowel: the i is its own sound
                    out.push(one(i, i + 1, 'v')); i++; continue;
                }
                out.push(one(i, i + 1, 'v')); i++; continue;
            }
            // ---- consonants
            if (c === 'h') { out.push(unit(i, i + 1, [[0, 0]], 'h')); i++; continue; }
            const two = s.slice(i, i + 2);
            if (two === 'ch' || two === 'ph' || two === 'th' || two === 'gn' || two === 'qu' || two === 'ck') {
                if (two === 'qu' && last(2)) { out.push(one(i, i + 2, 'c')); i += 2; continue; }
                out.push(one(i, i + 2, 'c')); i += 2; continue;
            }
            if (two === 'gu' && 'eiéèêy'.includes(s[i + 2] || '#')) { out.push(one(i, i + 2, 'c')); i += 2; continue; }
            if (two === 'ge' && 'aouâô'.includes(s[i + 2] || '#')) { out.push(one(i, i + 2, 'c')); i += 2; continue; }
            if (two === 'sc' && 'eiéèêy'.includes(s[i + 2] || '#')) { out.push(one(i, i + 2, 'c')); i += 2; continue; }
            if (two === 'cc' && 'eiéèêy'.includes(s[i + 2] || '#')) { out.push(unit(i, i + 2, [[2, 0]], 'c')); i += 2; continue; }
            if (c === s[i + 1] && !isV(c)) { out.push(one(i, i + 2, 'c')); i += 2; continue; }   // doubled: one sound
            if (c === 'x') {
                if (last(1)) { out.push(unit(i, i + 1, nextStartsVowel ? [[1, 0], [0, 1], [2, 2]] : [[0, 0], [2, 1], [1, 2]], 'final')); i++; continue; }
                // «excellent», «exciter»: x = /k/, the c before e/i its /s/
                if (s[i + 1] === 'c' && 'eiéèêy'.includes(s[i + 2] || '#')) { out.push(one(i, i + 1, 'c')); i++; continue; }
                out.push(unit(i, i + 1, [[2, 0], [1, 1]], 'c')); i++; continue;
            }
            if (last(1) || (last(2) && s[i + 1] === 's' && c !== 's')) {
                // a final consonant (or consonant + s): CaReFuL said, the rest silent; a liaison before a vowel
                const len = last(1) ? 1 : 2;
                const said = FINAL_SAID.has(c);
                const opts = said ? [[1, 0], [0, 1]] : nextStartsVowel ? [[0, 0], [1, 0.5]] : [[0, 0], [1, 1.5]];
                out.push(unit(i, i + len, opts, 'final')); i += len; continue;
            }
            if (c === 'l' && s[i - 1] === 'i' && isV(s[i - 2]) && last(1)) { out.push(one(i, i + 1, 'c')); i++; continue; }
            out.push(one(i, i + 1, 'c')); i++;
        }
        return out;
    }

    // The cheapest choice of sounds per group that adds up to `count`; null when none does.
    function fit(units, count) {
        const INF = 1e9;
        const best = [new Map([[0, { cost: 0, pick: [] }]])];
        units.forEach((u, k) => {
            const next = new Map();
            for (const [sum, st] of best[k]) for (const [c, cost] of u.opts) {
                const s2 = sum + c; if (s2 > count) continue;
                const v = st.cost + cost, cur = next.get(s2);
                if (!cur || v < cur.cost) next.set(s2, { cost: v, pick: st.pick.concat(c) });
            }
            best.push(next);
        });
        const end = best[units.length].get(count);
        return end && end.cost < INF ? end : null;
    }

    // For each of Azure's sounds, the letters [from, to) of the word that made it; null where nothing could be said.
    function letterSpans(word, count, opts = {}) {
        const units = frUnits(word, !!opts.nextStartsVowel);
        let r = fit(units, count), extra = 0;
        // Azure sometimes hears one sound more than any reading of the word has (a short sound at its end, a breath):
        // it goes to the word's last letters that make a sound.
        if (!r && count > 1) { r = fit(units, count - 1); if (r) extra = 1; }
        if (!r) return null;
        const spans = [];
        units.forEach((u, k) => { for (let j = 0; j < r.pick[k]; j++) spans.push([u.a, u.b]); });
        if (extra) spans.push(spans.length ? spans[spans.length - 1] : [0, word.length]);
        return { spans, cost: r.cost + extra * 2, units };
    }


    // ---- English: Azure names every sound (IPA); the letters are found by lining the sounds up with the spelling.
    const EN_G = {
        p: ['p', 'pp'], b: ['b', 'bb'], t: ['t', 'tt', 'ed', 'th'], d: ['d', 'dd', 'ed'], k: ['c', 'k', 'ck', 'cc', 'ch', 'q', 'qu', 'x'], 'ɡ': ['g', 'gg', 'gu', 'gh'], g: ['g', 'gg', 'gu', 'gh'],
        f: ['f', 'ff', 'ph', 'gh'], v: ['v', 'f'], 'θ': ['th'], 'ð': ['th'], s: ['s', 'ss', 'c', 'sc', 'ce', 'x', 'se'], z: ['z', 'zz', 's', 'ss', 'x', 'se', 'ze', 'es'],
        'ʃ': ['sh', 'ti', 'ci', 'ch', 's', 'ss', 'si', 'sci'], 'ʒ': ['s', 'si', 'g', 'z'], h: ['h', 'wh'], 'tʃ': ['ch', 'tch', 't', 'ti'], 'dʒ': ['j', 'g', 'dg', 'dge', 'ge', 'gi', 'd'],
        m: ['m', 'mm', 'mb', 'mn'], n: ['n', 'nn', 'kn', 'gn', 'pn'], 'ŋ': ['ng', 'n'], l: ['l', 'll', 'le'], 'ɹ': ['r', 'rr', 'wr', 're'], r: ['r', 'rr', 'wr', 're'], w: ['w', 'wh', 'u', 'o'], j: ['y', 'i', 'u', 'e'],
        'ə': ['a', 'e', 'i', 'o', 'u', 'ou', 'io', 'ai', 'y'], 'ɪ': ['i', 'y', 'e', 'ee', 'ui', 'ie', 'a'], i: ['ee', 'ea', 'e', 'ie', 'ei', 'y', 'i', 'ey', 'eo'], 'ɛ': ['e', 'ea', 'a', 'ai', 'ie', 'ue'],
        'æ': ['a', 'ai'], 'ɑ': ['a', 'o', 'ah', 'al', 'ar'], 'ɔ': ['o', 'aw', 'au', 'ough', 'augh', 'a', 'al', 'oa'], 'ʊ': ['oo', 'u', 'ou', 'o'], u: ['oo', 'u', 'ue', 'ew', 'ou', 'o', 'ui', 'oe', 'wo'],
        'ʌ': ['u', 'o', 'ou', 'oo', 'oe'], 'ɝ': ['er', 'ir', 'ur', 'or', 'ear', 'our', 'yr'], 'ɚ': ['er', 'or', 'ar', 'ur', 're', 'our'], 'eɪ': ['a', 'ai', 'ay', 'ei', 'ey', 'ea', 'eigh', 'a_e'],
        'aɪ': ['i', 'y', 'ie', 'igh', 'ei', 'uy', 'ye', 'ai'], ju: ['u', 'eau', 'ew', 'iew', 'ue', 'eu', 'you', 'u_e'],
        'ɔɹ': ['or', 'oor', 'our', 'ar', 'ore', 'oar'], 'ɑɹ': ['ar', 'ear'], 'ɪɹ': ['ear', 'eer', 'er', 'ier', 'ere'], 'ɛɹ': ['air', 'are', 'ear', 'er', 'ere', 'ar'], 'ʊɹ': ['our', 'oor', 'ure'], 'ɔɪ': ['oi', 'oy'], 'aʊ': ['ou', 'ow', 'ough'], 'oʊ': ['o', 'oa', 'ow', 'oe', 'ou', 'ough', 'eau']
    };
    const EN_SILENT = 'ehgkbwlut';   // letters English often writes but does not say
    const isVowelPhone = p => /^(?:ju|[aeiouæɑɔʊʌəɪɛɝɚ])/.test(p);
    function enSpans(word, phones) {
        const s = word.toLowerCase(), n = s.length, m = phones.length;
        if (!m) return [];
        const INF = 1e9;
        const cost = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(INF)), back = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(null));
        cost[0][0] = 0;
        const groupCost = (ph, g) => {
            const known = EN_G[ph] || EN_G[ph.replace(/ː/g, '')] || [];
            if (known.includes(g)) return 0;
            if (known.some(k => g.startsWith(k) || g.endsWith(k))) return 1 + 0.4 * (g.length - 1);
            const vg = /^[aeiouy]+$/.test(g), vp = isVowelPhone(ph);
            return (vg === vp ? 2.5 : 4) + 0.6 * (g.length - 1);
        };
        for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
            const c0 = cost[i][j]; if (c0 >= INF) continue;
            // a silent letter
            if (i < n) { const c = c0 + (EN_SILENT.includes(s[i]) || s[i] === s[i - 1] ? 0.8 : 3); if (c < cost[i + 1][j]) { cost[i + 1][j] = c; back[i + 1][j] = [i, j, 0]; } }
            if (j < m) {
                for (let k = 1; k <= 4 && i + k <= n; k++) {
                    const c = c0 + groupCost(phones[j], s.slice(i, i + k)); if (c < cost[i + k][j + 1]) { cost[i + k][j + 1] = c; back[i + k][j + 1] = [i, j, k]; }
                }
                // a sound with no letter of its own (the /j/ of «use», the /s/ of x = /ks/): shares the letters before it
                if (i > 0) { const c = c0 + (/^[jwsz]$/.test(phones[j]) ? 0.7 : 3.5); if (c < cost[i][j + 1]) { cost[i][j + 1] = c; back[i][j + 1] = [i, j, -1]; } }
            }
        }
        // A poor fit (sounds missing from the answer, another word): no letters rather than wrong ones.
        if (cost[n][m] >= INF || cost[n][m] > 1.2 * m + 1.5) return null;
        const spans = new Array(m);
        let i = n, j = m, lastStart = n;
        while (i > 0 || j > 0) {
            const [pi, pj, k] = back[i][j];
            if (k > 0) spans[pj] = [pi, i];
            else if (k === -1) spans[pj] = null;
            i = pi; j = pj;
        }
        // a sound sharing letters: the letters of the sound before it
        for (let k = 0; k < m; k++) if (!spans[k]) spans[k] = k > 0 ? spans[k - 1] : [0, Math.min(1, n)];
        return spans;
    }

    // The letters [from, to) of `word` for each of Azure's sounds `phonemes` ([{ p, score }], in order), or null when they
    // cannot be found. lang: 'en' (the sounds are named) or 'fr' (only their number is known).
    function sayLetterSpans(word, phonemes, lang, opts = {}) {
        const w = String(word || ''), ph = Array.isArray(phonemes) ? phonemes : [];
        if (!w || !ph.length) return null;
        if (lang === 'en' && ph.every(p => p && p.p)) return enSpans(w, ph.map(p => p.p));
        if (lang !== 'fr') return null;
        const r = letterSpans(w, ph.length, opts);
        return r ? r.spans : null;
    }

    const api = { frUnits, fit, letterSpans, enSpans, sayLetterSpans };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else { root.sayLetters = api; root.sayLetterSpans = sayLetterSpans; }
})(typeof window !== 'undefined' ? window : globalThis);
