// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// ========== «ВИМОВА» НА СТОРІНЦІ КНИГИ (owner, 2026-12-07) ==========
// Owner: «переносимо цю гру на сторінки книжки … будь-яке місце, яке я вибираю … красиве маленьке віконечко, де єдине,
// що буде … прослухати … прочитати … побачити слова, які я погано прочитав, які можна перечитати». The menu game with
// its sentence sources (book page / hard ones / word bank / starter set) is gone: the passage is what the reader selected.
// Flow: select a word, a sentence or a paragraph → the translation popup has 🎤 (the owner's devices only) → a small
// window at the edge of the screen, away from the passage, with no text in it: the reader reads from the book itself:
//   🔊 listen (Microsoft's voice: Québec or France for French, the reader's choice, Québec by default), 🎤 read aloud
//   (stops by itself after a pause), ▶ my recording. Azure's pronunciation assessment (functions/api/pronounce.js, the key
//   never reaches the browser) colours every word green / yellow / red IN THE BOOK (CSS Custom Highlight API: nothing in
//   the page is rewrapped); a skipped word is struck out, the words after the last one heard are «not read», not skipped.
//   The window steps through the words that need work one at a time (‹ magazine 63% ›, underlined in the book): their
//   sounds, the model word, the reader's own take, and «re-read this word» (the word alone; its colour in the book follows).
//   - Live (owner only, each check is billed): at each short pause the audio so far is checked and the words already said
//     take their colour, the next one is underlined.
//   - A passage longer than one recording (Azure: 30 s, the server: 400 characters) is cut at sentence ends into parts.
// Who checks: the server says (GET /api/pronounce → available): the owner (signed in under «Від розробника») always;
// the owner only (the server refuses everyone else). Without a check the button is not shown at all.
// Recording: getUserMedia without the browser's voice filters (noise suppression, echo cancellation and auto gain made the
// owner's take sound muffled and metallic on a good microphone, 2026-12-07) → 16 kHz mono WAV for Azure (resampled with
// an OfflineAudioContext), and the take at the microphone's own rate for «Мій запис» (no SDK). window.__say is the test hook (cfg.recorder /
// cfg.fetch / cfg.playWav replace the microphone, the network and the player in tests).
(function () {
    const L = (uk, en, fr, ru, es) => ({ uk, en, fr, ru, es });
    Object.assign(I18N, {
        gSay: L('Вимова', 'Pronunciation', 'Prononciation', 'Произношение', 'Pronunciación'),
        tSay: L('Вимова: прочитати вголос і перевірити', 'Pronunciation: read aloud and check', 'Prononciation : lire à voix haute et vérifier',
            'Произношение: прочитать вслух и проверить', 'Pronunciación: leer en voz alta y comprobar'),
        gsListen: L('Слухати', 'Listen', 'Écouter', 'Слушать', 'Escuchar'),
        gsRecord: L('Читати', 'Read aloud', 'Lire', 'Читать', 'Leer'),
        gsStop: L('Готово', 'Done', 'Terminé', 'Готово', 'Listo'),
        gsRecording: L('Читайте з книги… (зупиниться саме після паузи)', 'Read from the book… (stops by itself after a pause)',
            'Lisez dans le livre… (s’arrête tout seul après une pause)', 'Читайте из книги… (остановится само после паузы)',
            'Lee del libro… (se detiene sola tras una pausa)'),
        gsRecordingLive: L('Читайте з книги… слова підсвічуються під час читання', 'Read from the book… words light up as you read',
            'Lisez dans le livre… les mots s’allument pendant la lecture', 'Читайте из книги… слова подсвечиваются во время чтения',
            'Lee del libro… las palabras se iluminan mientras lees'),
        gsChecking: L('Перевіряю…', 'Checking…', 'Vérification…', 'Проверяю…', 'Comprobando…'),
        gsPrev: L('Попередня частина', 'Previous part', 'Partie précédente', 'Предыдущая часть', 'Parte anterior'),
        gsNext: L('Наступна частина', 'Next part', 'Partie suivante', 'Следующая часть', 'Parte siguiente'),
        gsScore: L('Вимова', 'Pronunciation', 'Prononciation', 'Произношение', 'Pronunciación'),
        gsAccuracy: L('Точність', 'Accuracy', 'Précision', 'Точность', 'Precisión'),
        gsFluency: L('Плавність', 'Fluency', 'Fluidité', 'Плавность', 'Fluidez'),
        gsCompleteness: L('Повнота', 'Completeness', 'Complétude', 'Полнота', 'Completitud'),
        gsProsody: L('Інтонація', 'Intonation', 'Intonation', 'Интонация', 'Entonación'),
        gsBefore: L('минулого разу', 'last time', 'la dernière fois', 'в прошлый раз', 'la última vez'),
        gsPart: L('Частина', 'Part', 'Partie', 'Часть', 'Parte'),
        gsPrevWord: L('Попереднє слово', 'Previous word', 'Mot précédent', 'Предыдущее слово', 'Palabra anterior'),
        gsNextWord: L('Наступне слово', 'Next word', 'Mot suivant', 'Следующее слово', 'Palabra siguiente'),
        gsSlow: L('Повільно', 'Slowly', 'Lentement', 'Медленно', 'Despacio'),
        gsPractised: L('виправлено', 'fixed', 'corrigés', 'исправлено', 'corregidas'),
        gsReadUpTo: L('Прочитано до', 'Read up to', 'Lu jusqu’à', 'Прочитано до', 'Leído hasta'),
        gsOmitted: L('Пропущене слово', 'Skipped word', 'Mot omis', 'Пропущенное слово', 'Palabra omitida'),
        gsExtra: L('Зайві слова', 'Extra words', 'Mots en trop', 'Лишние слова', 'Palabras de más'),
        gsSaidAs: L('прозвучало як', 'sounded like', 'entendu comme', 'прозвучало как', 'sonó como'),
        gsNoNames: L('Для французької Microsoft оцінює кожен звук, але не називає його', 'For French, Microsoft scores each sound but does not name it',
            'En français, Microsoft note chaque son sans le nommer', 'Для французского Microsoft оценивает каждый звук, но не называет его',
            'En francés, Microsoft puntúa cada sonido pero no lo nombra'),
        gsSound: L('Звук', 'Sound', 'Son', 'Звук', 'Sonido'),
        gsTooShort: L('Запис закороткий, тому я його не перевіряв. Натисніть 🎤, прочитайте все речення, а потім замовкніть або натисніть 🎤 ще раз',
            'The take was too short, so it was not checked. Tap 🎤, read the whole sentence, then pause or tap 🎤 again',
            'Enregistrement trop court, non vérifié. Touchez 🎤, lisez toute la phrase, puis faites une pause ou touchez 🎤 à nouveau',
            'Запись слишком короткая, поэтому не проверялась. Нажмите 🎤, прочитайте всё предложение, затем замолчите или нажмите 🎤 ещё раз',
            'La grabación fue demasiado corta y no se comprobó. Toca 🎤, lee toda la frase y luego haz una pausa o toca 🎤 otra vez'),
        gsMicWait: L('Вмикаю мікрофон…', 'Starting the microphone…', 'Micro en cours d’activation…', 'Включаю микрофон…', 'Activando el micrófono…'),
        gsChoppy: L('Запис переривався, тому я його не перевіряв. Спробуйте ще раз', 'The recording kept breaking up, so it was not checked. Try again',
            'L’enregistrement s’est coupé, il n’a pas été vérifié. Réessayez', 'Запись прерывалась, поэтому не проверялась. Попробуйте ещё раз', 'La grabación se cortaba y no se comprobó. Inténtalo de nuevo'),
        gsNotHeard: L('Azure не впізнав жодного слова з тексту. Прочитайте ще раз, саме ці слова', 'Azure did not recognise any word of the text. Read it again, these very words',
            'Azure n’a reconnu aucun mot du texte. Relisez exactement ces mots', 'Azure не узнал ни одного слова из текста. Прочитайте ещё раз именно эти слова', 'Azure no reconoció ninguna palabra del texto. Vuelve a leer exactamente estas palabras'),
        gsHeardAs: L('Почув', 'Heard', 'Entendu', 'Услышал', 'Oyó'),
        gsNoMatch: L('Не вдалося розчути. Говоріть ближче до мікрофона і трохи голосніше', 'Could not make it out. Speak closer to the microphone, a bit louder',
            'Pas compris. Parlez plus près du micro, un peu plus fort', 'Не удалось расслышать. Говорите ближе к микрофону и чуть громче',
            'No se entendió. Habla más cerca del micrófono y un poco más alto'),
        gsMicDenied: L('Немає доступу до мікрофона: дозвольте його в налаштуваннях браузера', 'No microphone access: allow it in the browser’s settings',
            'Pas d’accès au micro : autorisez-le dans les réglages du navigateur', 'Нет доступа к микрофону: разрешите его в настройках браузера',
            'Sin acceso al micrófono: permítelo en la configuración del navegador'),
        gsQuota: L('Безкоштовні години перевірки на цей місяць закінчилися', 'This month’s free checking hours are used up',
            'Les heures gratuites de vérification de ce mois sont épuisées', 'Бесплатные часы проверки на этот месяц закончились',
            'Se agotaron las horas gratuitas de comprobación de este mes'),
        gsFail: L('Перевірка не вдалася. Спробуйте ще раз', 'The check failed. Try again', 'La vérification a échoué. Réessayez',
            'Проверка не удалась. Попробуйте ещё раз', 'La comprobación falló. Inténtalo de nuevo'),
        gsTrialLeft: L('Пробна версія: залишилось перевірок сьогодні', 'Trial: checks left today', 'Essai : vérifications restantes aujourd’hui',
            'Пробная версия: осталось проверок сегодня', 'Prueba: comprobaciones restantes hoy'),
        gsTrialOver: L('Пробні перевірки на сьогодні закінчилися. Повна перевірка вимови буде в підписці, а завтра можна спробувати знову',
            'Today’s trial checks are used up. Full pronunciation checking comes with a subscription; try again tomorrow',
            'Les essais du jour sont épuisés. La vérification complète viendra avec l’abonnement ; réessayez demain',
            'Пробные проверки на сегодня закончились. Полная проверка произношения будет в подписке, а завтра можно снова',
            'Se acabaron las pruebas de hoy. La comprobación completa llegará con la suscripción; vuelve mañana'),
        gsMonth: L('Використано цього місяця', 'Used this month', 'Utilisé ce mois-ci', 'Использовано в этом месяце', 'Usado este mes'),
        gsMin: L('хв', 'min', 'min', 'мин', 'min.'),
        gsNoServer: L('Немає зв’язку із сервером перевірки. Слухати можна, перевіряти — ні', 'No connection to the checking server. You can listen, but not check',
            'Pas de connexion au serveur de vérification. Écoute possible, vérification non', 'Нет связи с сервером проверки. Слушать можно, проверять — нет',
            'Sin conexión con el servidor de comprobación. Puedes escuchar, pero no comprobar'),
        gsMyTake: L('Мій запис', 'My recording', 'Mon enregistrement', 'Моя запись', 'Mi grabación'),
        gsModel: L('Як треба', 'Model', 'Modèle', 'Как надо', 'Modelo'),
        gsMyVersion: L('Мій варіант', 'My version', 'Ma version', 'Мой вариант', 'Mi versión'),
        gsWeak: L('Слова для тренування', 'Words to practise', 'Mots à travailler', 'Слова для тренировки', 'Palabras para practicar'),
        gsAllGood: L('Усі слова прозвучали добре!', 'Every word sounded good!', 'Tous les mots étaient bien prononcés !', 'Все слова прозвучали хорошо!',
            '¡Todas las palabras sonaron bien!'),
        gsGood: L('добре', 'good', 'bien', 'хорошо', 'bien'),
        gsFair: L('посередньо', 'so-so', 'moyen', 'средне', 'regular'),
        gsBad: L('погано', 'poor', 'mal', 'плохо', 'mal'),
        gsReread: L('Перечитати', 'Re-read', 'Relire', 'Перечитать', 'Releer'),
        gsBackPassage: L('До уривка', 'Back to the passage', 'Retour au passage', 'К отрывку', 'Volver al fragmento'),
        gsAccentCA: L('Квебек', 'Québec', 'Québec', 'Квебек', 'Quebec'),
        gsAccentFR: L('Франція', 'France', 'France', 'Франция', 'Francia'),
        gsAccent: L('Вимова французької', 'French pronunciation', 'Prononciation du français', 'Произношение французского', 'Pronunciación del francés'),
        gsClose: L('Закрити', 'Close', 'Fermer', 'Закрыть', 'Cerrar')
    });

    // Arabic (a full menu language, js/i18n-ar.js).
    const AR = { gSay: 'النطق', tSay: 'النطق: اقرأ بصوت عالٍ وتحقّق', gsListen: 'استمع', gsRecord: 'اقرأ بصوت عالٍ', gsStop: 'تم',
        gsRecording: 'اقرأ من الكتاب… (يتوقف وحده بعد وقفة)', gsRecordingLive: 'اقرأ من الكتاب… تضيء الكلمات أثناء القراءة',
        gsChecking: 'جارٍ التحقق…', gsPrev: 'الجزء السابق', gsNext: 'الجزء التالي', gsScore: 'النطق', gsAccuracy: 'الدقة', gsFluency: 'الطلاقة',
        gsCompleteness: 'الاكتمال', gsProsody: 'التنغيم', gsBefore: 'المرة الماضية', gsPart: 'الجزء', gsPrevWord: 'الكلمة السابقة', gsNextWord: 'الكلمة التالية', gsReadUpTo: 'قُرئ حتى', gsSlow: 'ببطء', gsPractised: 'صُحّحت',
        gsOmitted: 'كلمة متروكة', gsExtra: 'كلمات زائدة', gsSaidAs: 'بدا مثل', gsNoNames: 'في الفرنسية تقيّم مايكروسوفت كل صوت لكنها لا تسمّيه',
        gsSound: 'صوت', gsMicWait: 'جارٍ تشغيل الميكروفون…', gsChoppy: 'انقطع التسجيل فلم يُفحص. حاول مرة أخرى', gsNotHeard: 'لم يتعرّف Azure على أي كلمة من النص. اقرأ هذه الكلمات نفسها مرة أخرى', gsHeardAs: 'سمع', gsTooShort: 'التسجيل قصير جدًا فلم يُفحص. المس 🎤 واقرأ الجملة كاملة ثم توقّف أو المس 🎤 مرة أخرى', gsNoMatch: 'لم نتمكن من الفهم. تحدّث أقرب إلى الميكروفون وبصوت أعلى قليلًا',
        gsMicDenied: 'لا وصول إلى الميكروفون: اسمح به في إعدادات المتصفح', gsQuota: 'انتهت ساعات التحقق المجانية لهذا الشهر',
        gsFail: 'فشل التحقق. حاول مرة أخرى', gsTrialLeft: 'نسخة تجريبية: المحاولات المتبقية اليوم',
        gsTrialOver: 'انتهت المحاولات التجريبية لليوم. سيأتي التحقق الكامل من النطق مع الاشتراك، ويمكنك المحاولة غدًا',
        gsMonth: 'المستخدم هذا الشهر', gsMin: 'دقيقة', gsNoServer: 'لا اتصال بخادم التحقق. يمكنك الاستماع لكن لا يمكنك التحقق',
        gsMyTake: 'تسجيلي', gsModel: 'النطق الصحيح', gsMyVersion: 'نطقي', gsWeak: 'كلمات للتدريب', gsAllGood: 'كل الكلمات نُطقت جيدًا!',
        gsGood: 'جيد', gsFair: 'متوسط', gsBad: 'ضعيف', gsReread: 'أعد القراءة', gsBackPassage: 'العودة إلى المقطع', gsAccentCA: 'كيبيك',
        gsAccentFR: 'فرنسا', gsAccent: 'نطق الفرنسية', gsClose: 'إغلاق' };
    for (const k of Object.keys(AR)) if (I18N[k]) I18N[k].ar = AR[k];

    const SAY_LANGS = ['fr', 'en'];
    const SAY_ACCENT_KEY = 'reader_say_accent', SAY_LAST_KEY = 'reader_game_say_last';
    const LAST_MAX = 300, PART_MAX = 220, PRACTICE_MAX = 5, PRACTICE_BELOW = 70, PRACTICE_DONE = 80;   // a part: about 25 s of careful reading, well under the server's 400 characters
    // The menu game's own lists (sources, hard sentences, word bank) have no use any more.
    try { ['reader_game_say_lang', 'reader_game_say_src', 'reader_game_say_hard', 'reader_game_say_words'].forEach(k => localStorage.removeItem(k)); } catch (e) {}
    const cfg = {
        statusUrl: '/api/pronounce', assessUrl: '/api/pronounce', speakUrl: '/api/speech/speak',
        workletUrl: 'js/say-mic-worklet.mjs?v=c6be7425f735',
        maxMs: 30000, silenceMs: 2500,   // 2.5 s: reading from a textbook, the reader looks for the next line
        minSpeechMs: 400, silenceRms: 0.012,
        minTakeMs: 1000, minSpokenMs: 500,   // a shorter take (a double tap on 🎤) is not sent: Azure would score it 0
        pauseMs: 380, liveMax: 8,    // live: a check at each pause of 0.38 s after new speech, at most 8 per recording
        live: true,
        recorder: null,              // tests: async ({ partial }) => ArrayBuffer (a WAV) instead of the microphone; partial(wav) = a pause
        playWav: null,               // tests: (wav, fromMs, toMs, onTick) => { stop(), done } instead of <audio>
        fetch: null                  // tests: replaces window.fetch for this module
    };
    const net = (...a) => (cfg.fetch || window.fetch).apply(window, a);
    let status = { checked: false };
    let statusAsk = null;
    let current = null;   // the open window (the test hook reads it)
    // The 📋 report (js/dictation.js → sayReport): the last 60 steps, each with the time since the window opened.
    const trace = [];
    let traceT0 = Date.now();
    function say(what, extra) {
        const e = [Math.round((Date.now() - traceT0) / 100) / 10, what];
        if (extra !== undefined) e.push(typeof extra === 'string' ? extra.slice(0, 160) : extra);
        trace.push(e); if (trace.length > 60) trace.shift();
    }
    window.addEventListener('error', e => { if (current) say('page error', String(e.message || e.error)); });

    // ---- who may check: the server decides (asked once, again after the owner signs in or out)
    function refreshSayAvailability() {
        statusAsk = (async () => {
            try {
                const res = await net(cfg.statusUrl, { cache: 'no-store' });
                status = res.ok ? { ...(await res.json()), checked: true } : { checked: true, error: true };
            } catch (e) { status = { checked: true, error: true }; }
            say('status', { available: !!status.available, owner: !!status.owner, error: !!status.error, live: !!status.live });
            updateSayButton();
            if (current) current.showNote();
            return status;
        })();
        return statusAsk;
    }

    const readJson = (k, d) => { try { const v = JSON.parse(readStored(k) || ''); return v && typeof v === 'object' ? v : d; } catch (e) { return d; } };
    const lastScore = key => readJson(SAY_LAST_KEY, {})[key];
    function rememberLast(key, score) {
        const last = readJson(SAY_LAST_KEY, {});
        delete last[key]; last[key] = score;
        const keys = Object.keys(last); for (let i = 0; i < keys.length - LAST_MAX; i++) delete last[keys[i]];
        writeStored(SAY_LAST_KEY, JSON.stringify(last));
    }
    const readAccent = () => (readStored(SAY_ACCENT_KEY) === 'fr' ? 'fr' : 'ca');

    // ---- the model voice: Microsoft's first (Québec or France), then ours, then the browser's
    let audioEl = null, voiceGen = 0;
    function stopVoice() { voiceGen++; if (audioEl) { try { audioEl.pause(); } catch (e) {} audioEl = null; } if (typeof cancelSpeech === 'function') { try { cancelSpeech(); } catch (e) {} } }
    async function playSentence(text, lang, accent, slow) {
        stopVoice();
        const gen = voiceGen;
        const stale = () => gen !== voiceGen || (current && current.state === 'recording');
        try {
            const body = { text, lang, engine: 'azure' };
            if (lang === 'fr' && accent === 'ca') body.accent = 'CA';
            if (slow) body.slow = true;   // Microsoft's voice at about two thirds of its speed (Reading Coach's «hear it slowly»)
            const res = await net(cfg.speakUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
            if (res.ok && /audio/.test(res.headers.get('content-type') || '')) {
                const blob = await res.blob();
                if (stale()) { say('voice dropped', 'a newer tap or the microphone came first'); return ''; }
                const url = URL.createObjectURL(blob);
                const a = new Audio(url); audioEl = a;
                a.onended = () => URL.revokeObjectURL(url);
                await a.play();
                say('voice', 'microsoft');
                return 'server';
            }
        } catch (e) { say('voice failed', String(e && (e.name || e.message) || e)); }
        if (stale()) return '';
        if (typeof speakInLang === 'function') { try { speakInLang(text, lang); say('voice', 'browser'); return 'browser'; } catch (e) { say('browser voice failed', String(e)); } }
        return '';
    }

    // ---- the reader's own recording played back (whole, or one word's stretch); onTick(ms) while it plays, onTick(-1) at the end
    function playWav(buf, fromMs, toMs, onTick) {
        if (cfg.playWav) return cfg.playWav(buf, fromMs, toMs, onTick);
        const url = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' })), a = new Audio(url);
        let raf = 0, over = false, resolve;
        const done = new Promise(r => { resolve = r; });
        const stop = () => {
            if (over) return; over = true;
            cancelAnimationFrame(raf); try { a.pause(); } catch (e) {}
            URL.revokeObjectURL(url); if (onTick) onTick(-1); resolve();
        };
        const tick = () => {
            if (over) return;
            const ms = a.currentTime * 1000;
            if (toMs != null && ms >= toMs) { stop(); return; }
            if (onTick) onTick(ms);
            raf = requestAnimationFrame(tick);
        };
        a.onended = stop; a.onerror = stop;
        const go = () => { try { a.currentTime = Math.max(0, fromMs || 0) / 1000; } catch (e) {} a.play().then(() => { raf = requestAnimationFrame(tick); }, stop); };
        if (a.readyState >= 1) go(); else a.addEventListener('loadedmetadata', go, { once: true });
        return { stop, done };
    }

    // ---- recording → WAV 16 kHz mono
    function encodeWav(samples, rate) {
        const buf = new ArrayBuffer(44 + samples.length * 2), v = new DataView(buf);
        const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
        w(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
        v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
        v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, samples.length * 2, true);
        for (let i = 0; i < samples.length; i++) { const s = Math.max(-1, Math.min(1, samples[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
        return buf;
    }
    function downsample(chunks, from, to) {
        const total = chunks.reduce((n, c) => n + c.length, 0), all = new Float32Array(total);
        let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
        if (from === to) return all;
        const ratio = from / to, out = new Float32Array(Math.floor(total / ratio));
        for (let i = 0; i < out.length; i++) {   // average over each window: a cheap low-pass before dropping samples
            const a = Math.floor(i * ratio), b = Math.min(total, Math.floor((i + 1) * ratio));
            let s = 0; for (let j = a; j < b; j++) s += all[j];
            out[i] = s / Math.max(1, b - a);
        }
        return out;
    }
    // 16 kHz for Azure with the browser's own resampler (a proper low-pass), else the cheap average.
    async function resample16k(samples, rate) {
        if (rate === 16000) return samples;
        try {
            const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
            const off = new Off(1, Math.max(1, Math.ceil(samples.length * 16000 / rate)), 16000);
            const buf = off.createBuffer(1, samples.length, rate); buf.copyToChannel(samples, 0);
            const src = off.createBufferSource(); src.buffer = buf; src.connect(off.destination); src.start();
            return (await off.startRendering()).getChannelData(0);
        } catch (e) { return downsample([samples], rate, 16000); }
    }
    // Starts the microphone; resolves with { done: Promise<{ wav, play }>, stop() } (wav: 16 kHz for Azure, play: the full take). At each short pause after new speech,
    // onPause(snapshot) is called; snapshot() is the WAV so far. onPause returns true when it took it.
    async function startMic(onLevel, onPause, onReady) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
        const Ctx = window.AudioContext || window.webkitAudioContext, ctx = new Ctx();
        if (ctx.state === 'suspended') { try { await ctx.resume(); } catch (e) {} }
        const src = ctx.createMediaStreamSource(stream);
        const chunks = [], started = performance.now();
        let spokeMs = 0, quietSince = 0, finished = false, resolve, pausedAt = 0, pauseSent = false, frames = 0, firstAt = 0;
        let node = null, sink = null, via = 'worklet';
        const snapshot = () => encodeWav(downsample(chunks, ctx.sampleRate, 16000), 16000);
        const done = new Promise(r => { resolve = r; });
        const stop = () => {
            if (finished) return; finished = true;
            try { node && node.disconnect(); sink && sink.disconnect(); src.disconnect(); } catch (e) {}
            if (node && node.port) node.port.onmessage = null;
            stream.getTracks().forEach(tr => tr.stop());
            const rate = ctx.sampleRate, now = performance.now();
            ctx.close().catch(() => {});
            const all = downsample(chunks, rate, rate);   // joined, untouched
            // How much of the take really arrived: audio received vs the time it ran (lost pieces = a choppy take).
            const audioMs = frames / rate * 1000, ranMs = firstAt ? now - firstAt : 0;
            const info = { via, rate, waitMs: firstAt ? Math.round(firstAt - started) : null, audioMs: Math.round(audioMs), ranMs: Math.round(ranMs) };
            resample16k(all, rate).then(low => resolve({ wav: encodeWav(low, 16000), play: encodeWav(all, rate), spokeMs, info }));
        };
        const onChunk = d => {
            if (finished) return;
            chunks.push(d); frames += d.length;
            const now = performance.now();
            if (!firstAt) { firstAt = now; if (onReady) onReady(); }
            let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i];
            const rms = Math.sqrt(s / d.length), ms = d.length / ctx.sampleRate * 1000;
            if (onLevel) onLevel(Math.min(1, rms * 12));
            if (rms > cfg.silenceRms) { spokeMs += ms; quietSince = 0; pauseSent = false; } else if (!quietSince) quietSince = now;
            if (onPause && quietSince && !pauseSent && now - quietSince > cfg.pauseMs && spokeMs - pausedAt > cfg.minSpeechMs) {
                pauseSent = true;
                if (onPause(snapshot)) pausedAt = spokeMs;
            }
            if (now - started > cfg.maxMs || (spokeMs > cfg.minSpeechMs && quietSince && now - quietSince > cfg.silenceMs)) stop();
        };
        // The audio thread first (no lost pieces while the page is busy); the old ScriptProcessor where there is no worklet.
        try {
            await ctx.audioWorklet.addModule(cfg.workletUrl);
            node = new AudioWorkletNode(ctx, 'say-mic', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' });
            node.port.onmessage = e => onChunk(e.data);
        } catch (e) {
            via = 'script'; say('worklet failed', String(e && (e.name || e.message) || e));
            node = ctx.createScriptProcessor(4096, 1, 1);
            node.onaudioprocess = e => onChunk(new Float32Array(e.inputBuffer.getChannelData(0)));
        }
        sink = ctx.createGain(); sink.gain.value = 0;   // pulled by the graph, silent
        src.connect(node); node.connect(sink); sink.connect(ctx.destination);
        return { done, stop };
    }

    // ---- words: the text's words (with where each starts), Azure's words matched to them
    const wordKey = s => String(s || '').toLocaleLowerCase().normalize('NFC').replace(/[’`]/g, '\'').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    function tokenize(text) {
        const out = [], re = /[\p{L}\p{N}][\p{L}\p{M}\p{N}'’]*/gu; let m, last = 0;   // «allez-vous»: two words, as Azure hears them
        while ((m = re.exec(text))) { out.push({ gap: text.slice(last, m.index), text: m[0], key: wordKey(m[0]), at: m.index, results: [] }); last = m.index + m[0].length; }
        return { tokens: out, tail: text.slice(last) };
    }
    function resetScores(tokens) { for (const tk of tokens) { tk.results = []; tk.score = null; tk.omitted = false; tk.phonemes = []; tk.sounds = []; tk.mis = false; tk.start = tk.end = null; } }
    // Each sound Azure scored, with the letters of the word that made it ([a, b) in the token's text; js/say-letters.js).
    // French: Azure names no sound, only their number in order; English: each sound is named (IPA).
    const SAY_VOWEL_START = /^[aàâäeéèêëiîïoôöuùûüyœæh]/i;
    function soundsOf(tk, next, lang) {
        const out = [], low = tk.text.toLocaleLowerCase().replace(/’/g, '\'');
        let from = 0;
        const heard = tk.results.filter(x => x.error !== 'Omission' && x.error !== 'Insertion');
        heard.forEach((w, k) => {
            const ph = w.phonemes || [];
            if (!ph.length) return;
            const key = String(w.word || '').toLocaleLowerCase().replace(/’/g, '\'');
            let at = key ? low.indexOf(key, from) : -1;
            if (at < 0) at = from;
            const text = tk.text.slice(at, at + (key.length || tk.text.length - at)) || tk.text;
            const after = k < heard.length - 1 ? heard[k + 1].word : next ? next.text : '';
            const spans = typeof sayLetterSpans === 'function'
                ? sayLetterSpans(text, ph, lang, { nextStartsVowel: SAY_VOWEL_START.test(after || '') }) : null;
            ph.forEach((p, j) => {
                const sp = spans && spans[j];
                out.push({ p: p.p, said: p.said, score: p.score, a: sp ? at + sp[0] : null, b: sp ? at + sp[1] : null });
            });
            from = at + Math.max(1, key.length);
        });
        return out;
    }
    function alignWords(tokens, words, lang) {
        const extra = [];
        let i = 0;
        for (const w of words) {
            if (w.error === 'Insertion') { extra.push(w.word); continue; }
            const k = wordKey(w.word);
            let j = -1;
            for (let d = 0; d < 4 && i + d < tokens.length; d++) {
                const tk = tokens[i + d].key;
                if (tk === k || tk.startsWith(k) || tk.endsWith(k) || (k && tk.includes(k))) { j = i + d; break; }
            }
            if (j < 0) j = Math.min(i, tokens.length - 1);
            if (j < 0) { extra.push(w.word); continue; }
            tokens[j].results.push(w);
            // «l'homme» may come back as «l'» + «homme»: stay on the token until its end has been heard
            i = tokens[j].key.endsWith(k) || !k ? j + 1 : j;
        }
        for (const tk of tokens) {
            const r = tk.results;
            tk.omitted = !!r.length && r.every(x => x.error === 'Omission');
            const scored = r.filter(x => x.error !== 'Omission' && typeof x.accuracy === 'number');
            tk.score = scored.length ? Math.min(...scored.map(x => x.accuracy)) : (tk.omitted ? 0 : null);
            tk.phonemes = r.flatMap(x => x.phonemes || []);
            tk.mis = r.some(x => x.error === 'Mispronunciation');
            const timed = r.filter(x => x.error !== 'Omission' && typeof x.offset === 'number' && typeof x.duration === 'number');
            tk.start = timed.length ? Math.min(...timed.map(x => x.offset)) : null;
            tk.end = timed.length ? Math.max(...timed.map(x => x.offset + x.duration)) : null;
        }
        tokens.forEach((tk, i) => { tk.sounds = tk.omitted ? [] : soundsOf(tk, tokens[i + 1], lang); });
        return extra;
    }
    const band = s => (s == null ? '' : s >= 80 ? 'good' : s >= 60 ? 'fair' : 'bad');
    // A sound below this is «said wrong»: its letters get their own colour, in the book and in the window.
    const SOUND_WEAK = 70;
    // The letters of a token's weak sounds, merged: [[a, b], …] in the token's text.
    function weakLetters(tk) {
        const spans = [];
        for (const x of tk.sounds || []) {
            if (x.score == null || x.score >= SOUND_WEAK || x.a == null || x.b <= x.a) continue;
            const last = spans[spans.length - 1];
            if (last && x.a <= last[1]) last[1] = Math.max(last[1], x.b); else spans.push([x.a, x.b]);
        }
        return spans;
    }

    // ---- a passage longer than one recording: parts cut at sentence ends (then at a comma, then at a space)
    function splitPassage(text) {
        const ends = [];
        const re = /[.!?…;]+["»”’)\]]*(?=\s|$)/g; let m;
        while ((m = re.exec(text))) ends.push(m.index + m[0].length);
        if (!ends.length || ends[ends.length - 1] < text.length) ends.push(text.length);
        const trim = (a, b) => { while (a < b && /\s/.test(text[a])) a++; while (b > a && /\s/.test(text[b - 1])) b--; return [a, b]; };
        const sentences = [];
        let from = 0;
        for (const e of ends) { const [a, b] = trim(from, e); if (b > a && /[\p{L}\p{N}]/u.test(text.slice(a, b))) sentences.push([a, b]); from = e; }
        const cutLong = ([a, b]) => {   // one sentence longer than a part
            const out = [];
            while (b - a > PART_MAX) {
                const slice = text.slice(a, a + PART_MAX);
                let cut = Math.max(slice.lastIndexOf(', '), slice.lastIndexOf('; '), slice.lastIndexOf(': '));
                cut = cut > PART_MAX / 3 ? cut + 1 : slice.lastIndexOf(' ');
                if (cut <= 0) cut = PART_MAX;
                const [x, y] = trim(a, a + cut); if (y > x) out.push([x, y]);
                a = trim(a + cut, b)[0];
            }
            if (b > a) out.push([a, b]);
            return out;
        };
        const parts = [];
        for (const s of sentences.flatMap(cutLong)) {
            const lastPart = parts[parts.length - 1];
            if (lastPart && s[1] - lastPart[0] <= PART_MAX) lastPart[1] = s[1]; else parts.push([s[0], s[1]]);
        }
        return parts.map(([a, b]) => ({ from: a, to: b, text: text.slice(a, b) }));
    }

    // ---- the passage in the book: kept as text offsets inside its block, so the selection's own wrapping (taken off when
    // the popup closes, with normalize()) cannot break it; a PDF selection is not wrapped and keeps its pieces.
    function textNodesOf(root) {
        const out = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
        while ((n = w.nextNode())) out.push(n);
        return out;
    }
    function anchorRange(range) {
        if (!range) return null;
        if (range._pdfPieces && range._pdfPieces.length) return { range };
        const c = range.commonAncestorContainer, el = c.nodeType === Node.ELEMENT_NODE ? c : c.parentElement;
        const root = el && el.closest('p, li, h1, h2, h3, h4, h5, h6, blockquote, td, th, pre, div, section, article');
        if (!root || !els.pages.contains(root)) return null;
        let a = -1, b = -1, pos = 0;
        for (const n of textNodesOf(root)) {
            if (n === range.startContainer) a = pos + range.startOffset;
            if (n === range.endContainer) b = pos + range.endOffset;
            pos += n.nodeValue.length;
        }
        if (a < 0 && range.startContainer.nodeType === Node.ELEMENT_NODE) { const p = document.createRange(); p.setStart(root, 0); p.setEnd(range.startContainer, range.startOffset); a = p.toString().length; }
        if (b < 0 && range.endContainer.nodeType === Node.ELEMENT_NODE) { const p = document.createRange(); p.setStart(root, 0); p.setEnd(range.endContainer, range.endOffset); b = p.toString().length; }
        return a >= 0 && b > a ? { root, a, b } : null;
    }
    function rangeOfAnchor(anchor) {
        if (!anchor) return null;
        if (anchor.range) return anchor.range;
        if (!anchor.root.isConnected) return null;
        let sN = null, sO = 0, eN = null, eO = 0, pos = 0;
        for (const n of textNodesOf(anchor.root)) {
            const len = n.nodeValue.length;
            if (!sN && anchor.a < pos + len) { sN = n; sO = anchor.a - pos; }
            if (anchor.b <= pos + len) { eN = n; eO = anchor.b - pos; break; }
            pos += len;
        }
        if (!sN || !eN) return null;
        const r = document.createRange(); r.setStart(sN, sO); r.setEnd(eN, eO);
        return r;
    }
    // The flat text of the passage in the book, when its words are the words the popup showed (else no colours in the book).
    function bookPassage(range, text) {
        if (!range || typeof flattenRange !== 'function' || typeof rangeForSlice !== 'function') return null;
        let flat = null;
        try { flat = flattenRange(range); } catch (e) { return null; }
        if (!flat || !flat.text) return null;
        const keys = s => tokenize(s).tokens.map(x => x.key).join(' ');
        return keys(flat.text) === keys(text) ? flat : null;
    }

    // ---- colours in the book (CSS Custom Highlight API: painted over the text, the page is not touched)
    const HL_NAMES = ['say-good', 'say-fair', 'say-bad', 'say-omit', 'say-next', 'say-play', 'say-sel', 'say-sound'];
    const canHighlight = () => typeof Highlight !== 'undefined' && typeof CSS !== 'undefined' && !!CSS.highlights;
    function clearBookColours() { if (canHighlight()) HL_NAMES.forEach(n => CSS.highlights.delete(n)); }

    // ---- the button in the translation popup (js/translation.js calls this for every word or selection it shows)
    let pending = null;
    function sayButton() { return document.getElementById('tt-say-btn'); }
    function updateSayButton() {
        const b = sayButton();
        if (b) b.hidden = !(pending && status.available && SAY_LANGS.includes(pending.lang));
    }
    function sayBindTooltip(text) {
        const clean = String(text || '').replace(/\s+/g, ' ').trim();
        const lang = typeof langForText === 'function' ? String(langForText(clean)).slice(0, 2) : String(state.sourceLang || '').slice(0, 2);
        let range = state.lastSelectedRange && els.pages.contains(state.lastSelectedRange.startContainer) ? state.lastSelectedRange : null;
        if (!range && state.lastWordNode && state.lastWordNode.isConnected && els.pages.contains(state.lastWordNode)) {
            range = document.createRange(); range.selectNodeContents(state.lastWordNode);
        }
        pending = clean ? { text: clean, lang, range } : null;
        if (!status.checked && !statusAsk) refreshSayAvailability();
        updateSayButton();
        const b = sayButton();
        if (b) b.onclick = e => {
            e.stopPropagation();
            const p = pending;
            traceT0 = Date.now(); trace.length = 0;
            say('🎤 popup', p ? { lang: p.lang, chars: p.text.length, range: !!p.range, pdf: !!(p.range && p.range._pdfPieces) } : 'nothing pending');
            if (!p) return;
            const anchor = anchorRange(p.range);
            const rect = p.range ? p.range.getBoundingClientRect() : null;
            // The popup goes; the green selection too (the colours of the reading take its place).
            if (typeof dismissReaderPopup === 'function') dismissReaderPopup(); else els.tooltip.style.display = 'none';
            openSayPanel(p.text, p.lang, rangeOfAnchor(anchor), rect);
        };
    }

    // ---- the window: no text in it (owner, 2026-12-07: «читати речення на сторінках підручника, не в вікні … не насипом … по
    // одному прогортати»). Buttons, the scores on one line, and the words that need work one at a time: ‹ magazine 63% ›,
    // the word underlined in the book, its sounds, the model, the reader's take and «Перечитати» under it.
    function openSayPanel(text, lang, range, rect) {
        if (current) current.close();
        const flat = bookPassage(range, text);
        const source = flat ? flat.text : text;
        const parts = splitPassage(source);
        if (!parts.length) return null;
        const pieces = parts.map(p => ({ ...p, ...tokenize(p.text), extra: [], ref: p.text.replace(/\s+/g, ' ').trim(), done: false, scores: null, upTo: '' }));
        say('open', { book: !!flat, parts: pieces.length, words: pieces.reduce((n, p) => n + p.tokens.length, 0), highlight: canHighlight() });
        const wordRanges = new Map();   // token → its range in the book
        const tokenRange = (piece, tk) => {
            if (!flat) return null;
            if (!wordRanges.has(tk)) { let r = null; try { r = rangeForSlice(flat, piece.from + tk.at, piece.from + tk.at + tk.text.length); } catch (e) {} wordRanges.set(tk, r); }
            return wordRanges.get(tk);
        };

        const root = document.createElement('div');
        root.id = 'say-panel'; root.className = 'gs say-panel';
        root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', t('gSay'));
        root.innerHTML = `<div class="sp-head"><span class="sp-title"><svg class="mi" aria-hidden="true"><use href="#i-mic"/></svg><span></span></span>
<div class="sp-accent gp-seg" role="radiogroup" hidden></div><button type="button" class="sp-close"><svg class="mi" aria-hidden="true"><use href="#i-close"/></svg></button></div>
<div class="gs-nav" hidden><button type="button" class="gs-prev">‹</button><span class="gs-count"></span><button type="button" class="gs-next">›</button></div>
<div class="sp-word-mode" hidden><button type="button" class="sp-back"></button><b class="sp-word-big"></b></div>
<div class="gs-actions"><button type="button" class="gs-listen">🔊 <span></span></button><button type="button" class="gs-mic"><svg class="mi" aria-hidden="true"><use href="#i-mic"/></svg> <span></span></button><button type="button" class="gs-replay" hidden>▶ <span></span></button></div>
<div class="gs-level" hidden><i></i></div>
<p class="gs-status" aria-live="polite"></p>
<div class="gs-result" hidden><div class="gs-scores"></div><p class="gs-extra" hidden></p><p class="gs-weak-head"></p>
<div class="sp-step" hidden><button type="button" class="sp-wprev">‹</button><span class="sp-wcur"><b class="sp-wtext"></b> <span class="sp-wscore"></span></span><span class="sp-wcount"></span><button type="button" class="sp-wnext">›</button></div>
<div class="gs-detail" hidden></div></div>
<p class="gs-note" hidden></p>`;
        const $ = s => root.querySelector(s);
        $('.sp-title span').textContent = t('gSay');
        $('.sp-close').setAttribute('aria-label', t('gsClose')); $('.sp-close').title = t('gsClose');
        $('.gs-prev').setAttribute('aria-label', t('gsPrev')); $('.gs-next').setAttribute('aria-label', t('gsNext'));
        $('.sp-wprev').setAttribute('aria-label', t('gsPrevWord')); $('.sp-wnext').setAttribute('aria-label', t('gsNextWord'));
        $('.gs-listen span').textContent = t('gsListen');
        $('.gs-replay span').textContent = t('gsMyTake');
        $('.sp-back').textContent = `‹ ${t('gsBackPassage')}`;
        $('.sp-word-big').lang = lang; $('.sp-wtext').lang = lang;
        // Away from the passage: in the lower half of the screen it goes to the top, else to the bottom.
        const mid = rect && rect.height ? rect.top + rect.height / 2 : window.innerHeight * 0.4;
        root.classList.add(mid > window.innerHeight * 0.5 ? 'at-top' : 'at-bottom');
        document.body.appendChild(root);
        root.addEventListener('click', e => { const b = e.target.closest('button'); if (b) say('tap', (b.className || '').split(' ')[0] + (b.disabled ? ' (disabled)' : '')); }, true);

        let accent = readAccent(), idx = 0, alive = true, rec = null, busy = false, player = null, liveSeq = 0;
        let word = null;   // re-reading one word: { piece, tk, tokens, extra }
        let lastWav = null, weak = [], wi = 0;   // the words to practise of the shown result, the one shown
        const g = current = {
            get lang() { return lang; }, get accent() { return accent; }, get ref() { return refText(); }, get part() { return idx; }, get parts() { return pieces.length; },
            get word() { return word ? word.tk.text : null; }, get book() { return !!flat; },
            get weak() { return weak.map(x => (x.omitted ? x.text : `${x.text} ${x.score}%`)); }, get shown() { return weak[wi] ? weak[wi].text : null; },
            result: null, state: 'idle', live: 0, showNote, close
        };
        const piece = () => pieces[idx];
        const tokens = () => (word ? word.tokens : piece().tokens);
        const refText = () => (word ? word.tk.text : piece().ref);
        const langParam = () => (lang === 'fr' && accent === 'ca' ? 'fr-ca' : lang);
        const lastKey = () => `${langParam()}|${refText()}`;

        if (lang === 'fr') {   // Québec / France: the voice and the norm the reading is scored against
            const box = $('.sp-accent'); box.hidden = false; box.setAttribute('aria-label', t('gsAccent'));
            for (const [v, key] of [['ca', 'gsAccentCA'], ['fr', 'gsAccentFR']]) {
                const b = document.createElement('button');
                b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.v = v; b.textContent = t(key);
                b.addEventListener('click', () => { if (accent === v || busy) return; accent = v; writeStored(SAY_ACCENT_KEY, v); markAccent(); show(); });
                box.appendChild(b);
            }
        }
        function markAccent() { root.querySelectorAll('.sp-accent button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.v === accent))); }

        function showNote() {
            const n = $('.gs-note');
            if (status.trial) n.textContent = status.trial.left > 0 ? `${t('gsTrialLeft')}: ${status.trial.left}` : t('gsTrialOver');
            else if (status.month) n.textContent = `${t('gsMonth')}: ${Math.round(status.month.usedSec / 60)} / ${Math.round(status.month.freeSec / 60)} ${t('gsMin')}`;
            else if (status.checked && status.error) n.textContent = t('gsNoServer');
            else n.textContent = '';
            n.hidden = !n.textContent;
            n.classList.toggle('is-over', !!(status.checked && !status.available));
            setMic(!!rec);
        }
        function setMic(recording) {
            $('.gs-mic').classList.toggle('is-rec', recording);
            $('.gs-mic span').textContent = t(recording ? 'gsStop' : 'gsRecord');
            $('.gs-mic').disabled = (busy && !recording) || !status.available;
            $('.gs-level').hidden = !recording;
            $('.gs-replay').hidden = !lastWav || recording;
            $('.gs-replay').disabled = busy;
            $('.gs-listen').disabled = busy;   // the model voice would go into the microphone
        }

        // The book: every part read so far in its colours, the word shown (or re-read), the live cursor, the word replayed.
        function paintBook(next = -1, playing = null) {
            if (!flat || !canHighlight()) return;
            const groups = { good: [], fair: [], bad: [], omit: [], next: [], play: [], sel: [], sound: [] };
            const shown = word ? word.tk : (g.state === 'done' || piece().done) && weak[wi] ? weak[wi] : null;
            pieces.forEach((pc, pi) => pc.tokens.forEach((tk, ti) => {
                const r = tokenRange(pc, tk);
                if (!r) return;
                const bd = band(tk.score);
                if (tk.omitted) groups.omit.push(r); else if (bd) groups[bd].push(r);
                if (!word && pi === idx && ti === next) groups.next.push(r);
                if (tk === playing) groups.play.push(r);
                if (tk === shown) groups.sel.push(r);
                // the letters of a sound said badly, in their own colour inside the word's
                for (const [a, b] of weakLetters(tk)) {
                    try { groups.sound.push(rangeForSlice(flat, pc.from + tk.at + a, pc.from + tk.at + b)); } catch (e) { /* the book moved */ }
                }
            }));
            clearBookColours();
            for (const [k, list] of Object.entries(groups)) if (list.length) { try { const h = new Highlight(...list); if (k === 'sound') h.priority = 2; CSS.highlights.set('say-' + k, h); } catch (e) {} }
        }
        function show() {
            stopVoice(); stopPlayer();
            g.result = null; g.state = 'idle'; g.live = 0; lastWav = null;
            const many = pieces.length > 1 && !word;
            $('.gs-nav').hidden = !many;
            $('.gs-count').textContent = many ? `${t('gsPart')} ${idx + 1} / ${pieces.length}` : '';
            $('.gs-prev').disabled = idx <= 0; $('.gs-next').disabled = idx >= pieces.length - 1;
            $('.sp-word-mode').hidden = !word;
            $('.sp-word-big').textContent = word ? word.tk.text : '';
            const before = lastScore(lastKey());
            $('.gs-status').textContent = before != null ? `${t('gsScore')} ${t('gsBefore')}: ${before}%` : '';
            const done = !word && piece().done;   // a part read before: its scores and words stay
            $('.gs-result').hidden = !done; $('.gs-detail').hidden = true;
            weak = []; wi = 0;
            if (done) { renderScores(piece().scores); showWeak(); }
            paintBook();
            markAccent(); setMic(false); showNote();
        }
        // Live: the words said so far take their colour in the book, the next one is underlined; the rest are not «skipped» yet.
        function showLive(r) {
            const list = tokenize(refText()).tokens;   // a scratch copy: the live answer is only for the audio so far
            alignWords(list, r.words || [], lang);
            let last = -1;
            list.forEach((x, i) => { if (x.results.length && !x.omitted) last = i; });
            const own = tokens();
            own.forEach((tk, i) => {
                const x = list[i];
                if (x && i <= last) { tk.score = x.score; tk.omitted = x.omitted; } else { tk.score = null; tk.omitted = false; }
            });
            g.live++;
            paintBook(last + 1 < own.length ? last + 1 : -1);
        }
        function stopPlayer() { if (player) { const p = player; player = null; p.stop(); } }
        function lightWord(ms) {   // the replay: the word being heard now, in the book
            let heard = null;
            if (ms >= 0) heard = tokens().find(tk => tk.start != null && ms >= tk.start && ms < tk.end + 60) || null;
            g.playing = heard ? heard.text : null;
            if (!word) paintBook(-1, heard);
        }
        function replay(fromMs, toMs, light) {
            if (!lastWav || busy) return;
            stopVoice(); stopPlayer();
            const p = player = playWav(lastWav, fromMs, toMs, light ? lightWord : null);
            $('.gs-replay').classList.add('is-playing');
            Promise.resolve(p && p.done).then(() => { if (player === p) player = null; $('.gs-replay').classList.remove('is-playing'); });
        }
        // The sentence of the passage that holds `tk`: its words in their colours; `own` (the word as last read, re-read or not)
        // gives the letters of its weak sounds. Null when the passage has no sentence around it.
        function sentenceOf(pc, tk, own) {
            const list = pc.tokens, at = list.indexOf(tk);
            if (at < 0) return null;
            const ends = s => /[.!?…;]["»”’)\]]*\s*$/.test(s);
            let a = at, b = at;
            while (a > 0 && !ends(list[a].gap)) a--;
            while (b < list.length - 1 && !ends(list[b + 1].gap)) b++;
            const p = document.createElement('p'); p.className = 'gs-sentence'; p.lang = lang;
            for (let i = a; i <= b; i++) {
                const x = list[i];
                if (i > a) p.append(x.gap.replace(/\s+/g, ' '));
                const w = document.createElement('span'); w.className = 'gs-sw';
                const src = x === tk && own ? own : x;
                const bd = x.omitted ? 'omit' : band(x === tk && own && own.score != null ? own.score : x.score);
                if (bd) w.dataset.band = bd;
                if (x === tk) w.classList.add('is-shown');
                let pos = 0;
                for (const [sa, sb] of weakLetters(src)) {
                    if (sa > pos) w.append(x.text.slice(pos, sa));
                    const m = document.createElement('mark'); m.className = 'gs-sound-bad'; m.textContent = x.text.slice(sa, sb); w.appendChild(m);
                    pos = sb;
                }
                if (pos < x.text.length) w.append(x.text.slice(pos));
                p.appendChild(w);
            }
            const tail = list[b + 1] ? list[b + 1].gap : pc.tail || '';
            const stop = /^[^\p{L}\p{N}]*/u.exec(tail.trim())[0];
            if (stop) p.append(stop);
            return p;
        }
        // One word: its score, sounds, the model, the reader's own take, «Перечитати» (in the passage).
        function showWord(tk) {
            const d = $('.gs-detail');
            d.replaceChildren();
            if (!tk) { d.hidden = true; return; }
            const acts = document.createElement('div'); acts.className = 'gs-detail-acts';
            const act = (cls, label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = label; b.addEventListener('click', fn); acts.appendChild(b); };
            act('gs-say-model', `🔊 ${t('gsModel')}`, () => { stopPlayer(); playSentence(tk.text, lang, accent); });
            act('gs-say-slow', `🐢 ${t('gsSlow')}`, () => { stopPlayer(); playSentence(tk.text, lang, accent, true); });
            const own = word ? word.tokens[0] : tk;
            if (lastWav && own && own.start != null) act('gs-say-mine', `▶ ${t('gsMyVersion')}`, () => replay(Math.max(0, own.start - 80), own.end + 120, false));
            if (!word && status.available) act('gs-reread', `🎤 ${t('gsReread')}`, () => reread(tk));
            d.appendChild(acts);
            // The sentence the word stands in: every word in its colour, the letters of a badly said sound in their own.
            const sentence = sentenceOf(word ? word.piece : piece(), tk, own);
            if (sentence) d.appendChild(sentence);
            const ph = own && !own.omitted ? own.sounds || [] : [];
            if (ph.length) {
                const row = document.createElement('div'); row.className = 'gs-phones';
                let unknown = false;
                ph.forEach((p, k) => {
                    const c = document.createElement('span'); c.className = 'gs-phone'; c.dataset.band = band(p.score);
                    const letters = p.a != null ? own.text.slice(p.a, p.b) : '';
                    if (letters) { const b = document.createElement('b'); b.className = 'gs-phone-letters'; b.lang = lang; b.textContent = letters; c.appendChild(b); }
                    else if (!p.p) unknown = true;
                    const name = p.p ? `/${p.p}/` : letters ? '' : `${t('gsSound')} ${k + 1}`;
                    c.append(`${name ? (letters ? ' ' : '') + name : ''} ${p.score != null ? p.score + '%' : '–'}` + (p.said && p.p && p.said !== p.p && (p.score ?? 100) < 80 ? ` · ${t('gsSaidAs')} /${p.said}/` : ''));
                    row.appendChild(c);
                });
                d.appendChild(row);
                if (unknown) { const n = document.createElement('p'); n.className = 'gs-detail-note'; n.textContent = t('gsNoNames'); d.appendChild(n); }
            }
            d.hidden = false;
        }
        // The stepper: ‹ word score% › over the words that need work, one at a time.
        function step() {
            const tk = weak[wi], box = $('.sp-step');
            box.hidden = !tk;
            if (tk) {
                $('.sp-wtext').textContent = tk.text;
                const sc = $('.sp-wscore');
                sc.textContent = (tk.omitted ? t('gsOmitted') : `${tk.score}%`) + (practised(tk) ? ' ✓' : '');
                $('.sp-wcur').dataset.band = tk.omitted ? 'bad' : band(tk.score);
                $('.sp-wcur').classList.toggle('is-practised', practised(tk));
                $('.sp-wcur').classList.toggle('is-omitted', !!tk.omitted);
                $('.sp-wcount').textContent = weak.length > 1 ? `${wi + 1} / ${weak.length}` : '';
                $('.sp-wprev').disabled = wi <= 0; $('.sp-wnext').disabled = wi >= weak.length - 1;
            }
            showWord(tk);
            paintBook();
        }
        function reread(tk) {
            if (busy) return;
            word = { piece: piece(), tk, tokens: tokenize(tk.text).tokens, extra: [] };
            show();
            if (status.available) mic();   // «🎤 Перечитати» records at once (📋 2026-12-08: the tap seemed to do nothing)
        }
        function backToPassage() {
            if (busy) return;
            const tk = word && word.tk;
            word = null; show();
            const i = weak.indexOf(tk); if (i >= 0) { wi = i; step(); }
        }
        // The words to practise (Microsoft Reading Coach's way): the five hardest of the reading, the worst first; chosen
        // once per reading, so a word re-read to green stays in the list with its ✓ until the next reading.
        const practised = tk => !tk.omitted && tk.score != null && tk.score >= PRACTICE_DONE;
        function pickWeak(pc) {
            return pc.tokens.map((tk, i) => ({ tk, i })).filter(x => x.tk.omitted || (x.tk.score != null && x.tk.score < PRACTICE_BELOW))
                .sort((a, b) => (a.tk.omitted ? 0 : a.tk.score) - (b.tk.omitted ? 0 : b.tk.score) || a.i - b.i)
                .slice(0, PRACTICE_MAX).map(x => x.tk);
        }
        function headText(pc) {
            const fixed = weak.filter(practised).length;
            let s = pc.upTo ? `${t('gsReadUpTo')} «${pc.upTo}»` : weak.length ? t('gsWeak') : t('gsAllGood');
            if (pc.upTo && weak.length) s += ` · ${t('gsWeak')}`;
            if (fixed) s += ` · ✓ ${t('gsPractised')} ${fixed} / ${weak.length}`;
            return s;
        }
        function showWeak() {
            const pc = piece();
            if (!pc.weak) pc.weak = pickWeak(pc);
            weak = pc.weak;
            wi = Math.min(wi, Math.max(0, weak.length - 1));
            const head = $('.gs-weak-head');
            head.textContent = headText(pc);
            head.classList.toggle('is-good', !weak.length && !pc.upTo);
            const ex = $('.gs-extra');
            ex.hidden = !pc.extra.length; ex.textContent = pc.extra.length ? `${t('gsExtra')}: ${pc.extra.join(', ')}` : '';
            step();
        }
        function renderScores(sc) {
            const box = $('.gs-scores'); box.replaceChildren();
            for (const [k, key] of [['pron', 'gsScore'], ['accuracy', 'gsAccuracy'], ['fluency', 'gsFluency'], ['completeness', 'gsCompleteness'], ['prosody', 'gsProsody']]) {
                if (!sc || sc[k] == null) continue;
                const c = document.createElement('div'); c.className = 'gs-sc' + (k === 'pron' ? ' gs-sc-main' : ''); c.dataset.band = band(sc[k]); c.dataset.k = k;
                c.innerHTML = '<b></b><span></span>'; c.querySelector('b').textContent = `${sc[k]}%`; c.querySelector('span').textContent = t(key);
                box.appendChild(c);
            }
        }
        function showResult(r) {
            g.result = r; g.state = 'done';
            const list = tokens();
            resetScores(list);
            const extra = alignWords(list, r.words || [], lang);
            const sc = r.scores || {}, main = sc.pron ?? sc.accuracy;
            if (word) {
                word.extra = extra;
                const own = list[0], tk = word.tk;
                const score = own ? (own.omitted ? 0 : own.score ?? main) : main;
                if (score != null) { tk.score = score; tk.omitted = !!(own && own.omitted); }
                $('.gs-weak-head').textContent = ''; $('.gs-extra').hidden = true; $('.sp-step').hidden = true;
                renderScores(sc);
                showWord(tk);
                paintBook();
            } else {
                // The reader stopped before the end: the words after the last one heard were not read, not «skipped».
                let last = -1;
                list.forEach((tk, i) => { if (!tk.omitted && tk.results.length) last = i; });
                let upTo = '';
                if (last >= 0 && last < list.length - 1 && list.slice(last + 1).every(tk => tk.omitted || tk.score == null)) {
                    for (const tk of list.slice(last + 1)) { tk.omitted = false; tk.score = null; }
                    upTo = list[last].text;
                }
                const pc = piece();
                Object.assign(pc, { extra, done: true, scores: sc, upTo, weak: null });
                wi = 0;
                renderScores(sc);
                showWeak();
            }
            const before = lastScore(lastKey());
            $('.gs-status').textContent = before != null && main != null ? `${t('gsBefore')}: ${before}% → ${main}%` : '';
            if (main != null) rememberLast(lastKey(), main);
            $('.gs-result').hidden = false;
        }
        async function assess(wav, partial) {
            const url = `${cfg.assessUrl}?lang=${langParam()}&ref=${encodeURIComponent(refText())}` + (partial ? '&partial=1' : '');
            const res = await net(url, { method: 'POST', headers: { 'content-type': 'audio/wav' }, body: wav });
            const data = await res.json().catch(() => ({}));
            if (!partial && data.trial) { status.trial = data.trial; if (data.trial.left <= 0) status.available = false; }
            if (!partial && res.ok && status.month && typeof data.seconds === 'number') status.month.usedSec += data.seconds;
            if (!res.ok) throw Object.assign(new Error(data.error || 'failed'), { code: data.error || 'failed' });
            return data;
        }
        function restore() { g.state = 'idle'; resetScores(tokens()); if (!word) piece().done = false; weak = []; paintBook(); }
        async function mic() {
            if (rec) { rec.stop(); return; }
            if (busy) return;
            busy = true; stopVoice(); stopPlayer();
            $('.gs-result').hidden = true; $('.gs-detail').hidden = true;
            lastWav = null;
            // Live: at each pause the audio so far is checked, one request at a time (Azure's free tier takes one at once).
            const live = !!(cfg.live && status.live), seq = ++liveSeq;
            say('mic start', { live, ref: refText() });
            let liveBusy = null, liveSent = 0;
            const onPause = snap => {
                if (!live || liveBusy || liveSent >= cfg.liveMax || seq !== liveSeq || g.state !== 'recording') return false;
                liveSent++;
                liveBusy = assess(snap(), true)
                    .then(r => { if (alive && seq === liveSeq && g.state === 'recording' && r && r.ok) showLive(r); })
                    .catch(() => {}).finally(() => { liveBusy = null; });
                return true;
            };
            resetScores(tokens()); if (!word) { piece().done = false; piece().weak = null; }
            weak = []; g.state = 'recording';
            paintBook(live && !word ? 0 : -1);
            let take;
            try {
                if (cfg.recorder) { setMic(true); take = await cfg.recorder({ partial: w => (onPause(() => w) ? liveBusy : null) }); }
                else {
                    // «Говоріть» only once the microphone really sends sound: words said before that were lost.
                    $('.gs-status').textContent = t('gsMicWait');
                    rec = await startMic(l => { $('.gs-level i').style.transform = `scaleX(${l})`; }, onPause,
                        () => { if (alive && g.state === 'recording') $('.gs-status').textContent = t(live ? 'gsRecordingLive' : 'gsRecording'); });
                    setMic(true);
                    take = await rec.done;
                }
            } catch (e) {
                say('mic failed', String(e && (e.name || e.message) || e));
                rec = null; busy = false; restore(); setMic(false);
                $('.gs-status').textContent = t('gsMicDenied'); return;
            }
            rec = null; if (!alive) return;
            const wav = take && take.wav ? take.wav : take, playTake = take && take.play ? take.play : wav;
            const takeMs = wav ? (wav.byteLength - 44) / 32 : 0, spoken = take && typeof take.spokeMs === 'number' ? take.spokeMs : null;
            const info = take && take.info;
            say('mic stop', { bytes: wav && wav.byteLength, seconds: Math.round(takeMs / 100) / 10, spokenMs: spoken == null ? undefined : Math.round(spoken), ...(info || {}) });
            // Pieces of the take lost on the way (a busy page): Azure would hear a choppy voice and score it 0. Not sent.
            if (info && info.ranMs > 1500 && info.audioMs < info.ranMs * 0.8) {
                say('choppy', 'not sent');
                liveSeq++; busy = false; restore(); setMic(false);
                $('.gs-status').textContent = t('gsChoppy'); return;
            }
            if (takeMs < cfg.minTakeMs || (spoken != null && spoken < cfg.minSpokenMs)) {
                say('too short', 'not sent');
                liveSeq++; busy = false; restore(); setMic(false);
                $('.gs-status').textContent = t('gsTooShort'); return;
            }
            g.state = 'checking'; setMic(false); $('.gs-mic').disabled = true;
            $('.gs-status').textContent = t('gsChecking');
            if (liveBusy) await liveBusy;   // the last live check first: the free tier would refuse two at once
            liveSeq++;
            try {
                const r = await assess(wav);
                say('check', r.ok ? { pron: r.scores && r.scores.pron, words: (r.words || []).length, seconds: r.seconds, heard: r.recognized || '' } : { ok: false, status: r.status });
                if (!alive) return;
                // Azure heard none of the words (each one «omitted»): not a reading worth four 0% and a list of «skipped» words.
                const ws = (r.words || []).filter(w => w.error !== 'Insertion');
                const none = r.ok && ws.length && ws.every(w => w.error === 'Omission');
                if (!r.ok) { restore(); $('.gs-status').textContent = t('gsNoMatch'); }
                else if (none) {
                    say('nothing matched', r.recognized || '');
                    lastWav = playTake; restore();
                    $('.gs-replay').hidden = false;
                    $('.gs-status').textContent = t('gsNotHeard') + (r.recognized ? ` ${t('gsHeardAs')}: «${r.recognized}»` : '');
                }
                else { lastWav = playTake; busy = false; showResult(r); }
            } catch (e) {
                say('check failed', String(e && (e.code || e.message) || e));
                if (!alive) return;
                restore();
                $('.gs-status').textContent = t(e.code === 'quota' ? 'gsQuota' : e.code === 'trial_over' ? 'gsTrialOver' : 'gsFail');
                if (e.code === 'trial_over' || e.code === 'owner_only') { status.available = false; if (status.trial) status.trial.left = 0; }
            }
            busy = false; setMic(false); showNote();
        }
        function onKey(e) { if (e.key === 'Escape' && !e.defaultPrevented) close(); }
        function close() {
            if (!alive) return;
            say('close');
            alive = false; liveSeq++; if (rec) rec.stop(); stopVoice(); stopPlayer();
            clearBookColours(); root.remove();
            document.removeEventListener('keydown', onKey);
            if (current === g) current = null;
        }
        $('.gs-prev').addEventListener('click', () => { if (idx > 0 && !busy) { idx--; show(); } });
        $('.gs-next').addEventListener('click', () => { if (idx < pieces.length - 1 && !busy) { idx++; show(); } });
        $('.sp-wprev').addEventListener('click', () => { if (wi > 0) { wi--; step(); } });
        $('.sp-wnext').addEventListener('click', () => { if (wi < weak.length - 1) { wi++; step(); } });
        $('.gs-listen').addEventListener('click', () => { stopPlayer(); playSentence(refText(), lang, accent); });
        $('.gs-mic').addEventListener('click', mic);
        $('.gs-replay').addEventListener('click', () => { if (player) stopPlayer(); else replay(0, null, true); });
        $('.sp-back').addEventListener('click', backToPassage);
        $('.sp-close').addEventListener('click', close);
        document.addEventListener('keydown', onKey);
        show();
        if (!status.checked) (statusAsk || refreshSayAvailability()).then(() => { if (alive) showNote(); });
        return g;
    }

    window.sayReport = () => ({
        status: status.checked ? { available: !!status.available, owner: !!status.owner, configured: !!status.configured, error: !!status.error, live: !!status.live } : 'not asked',
        button: (() => { const b = sayButton(); return b ? (b.hidden ? 'hidden' : 'shown') : 'missing'; })(),
        pending: pending ? { lang: pending.lang, chars: pending.text.length, range: !!pending.range } : null,
        open: current ? { lang: current.lang, accent: current.accent, part: current.part, parts: current.parts, state: current.state, book: current.book,
            word: current.word, shown: current.shown, highlights: canHighlight() ? HL_NAMES.filter(n => CSS.highlights.has(n)).map(n => n + ':' + CSS.highlights.get(n).size) : 'unsupported' } : null,
        mic: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia), steps: trace.slice()
    });
    window.sayBindTooltip = sayBindTooltip;
    window.addEventListener('reader-owner-changed', refreshSayAvailability);

    window.__say = {
        cfg, refresh: refreshSayAvailability, status: () => status,
        setStatus(s) { status = { checked: true, ...(s || {}) }; updateSayButton(); if (current) current.showNote(); },
        open: (text, lang, range) => openSayPanel(text, lang, range || null, range ? range.getBoundingClientRect() : null),
        panel: () => current && { lang: current.lang, accent: current.accent, ref: current.ref, part: current.part, parts: current.parts,
            word: current.word, book: current.book, state: current.state, result: current.result, live: current.live,
            weak: current.weak, shown: current.shown, playing: current.playing || null },
        close: () => current && current.close(),
        encodeWav, resample16k, tokenize, alignWords, splitPassage, band, startMic
    };
})();
