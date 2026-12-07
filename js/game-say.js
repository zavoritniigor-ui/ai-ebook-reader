// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// ========== ГРА «ВИМОВА» (owner, 2026-12-07: «спочатку гру … перевірка вимови … тільки для розробника … для інших щось пробне») ==========
// A sentence (French or English) → 🔊 listen → 🎤 read it aloud → Microsoft's pronunciation assessment (Azure AI Speech,
// through functions/api/pronounce.js: the key never reaches the browser) → every word coloured green / yellow / red, a
// skipped word struck out, an extra word listed; a tap on a word shows its sounds one by one, plays the model word and the
// reader's own take of it.
// Owner, 2026-12-07: «під час вимови мають підсвічуватися слова, які вимовляються добре, і … погано, для подальшої практики».
//   - Live: while the reader speaks, at each short pause the audio so far goes to the check (partial=1, the owner only:
//     each one is billed), and the words already said take their colour; a cursor marks the next word to read.
//   - Practice: every word scored below 70 (or skipped) goes into the reader's word bank (reader_game_say_words) and the
//     «Слова» source drills them one by one; a word leaves the bank after two scores of 85+ in a row (in a sentence or alone).
//   - Replay: «Мій запис» plays the reader's recording back and lights each word while it is heard (Azure's word timings).
// The game is in the menu for everyone (owner, 2026-12-07: «інтерфейс має бути досяжний … єдине, що вона не буде робити
// перевірки»); without a check it says why: no Azure key on the site, or not the owner (subscription later).
// Who checks: the server says (GET /api/pronounce → available): the owner (signed in under «Від розробника», js/developer.js)
// always; others only while the trial is switched on in Cloudflare (PRONOUNCE_TRIAL_PER_DAY), and then with a daily count.
// Sentences: the open book's page (when its language is the game's), the reader's own «hard» sentences (scored < 70, kept
// until scored ≥ 85), and a built-in starter set. The voice: Microsoft's first (owner's choice), our own server when
// Microsoft's month runs out (functions/api/speech), then the browser's voice (speakInLang, js/tts.js).
// Recording: getUserMedia → 16 kHz mono 16-bit WAV in the page (no SDK); stops by itself after a pause or at 30 s.
// window.__gameSay is the test hook (cfg.recorder / cfg.fetch replace the microphone and the network in tests).
(function () {
    const L = (uk, en, fr, ru, es) => ({ uk, en, fr, ru, es });
    Object.assign(I18N, {
        gSay: L('Вимова', 'Pronunciation', 'Prononciation', 'Произношение', 'Pronunciación'),
        gSayDesc: L('Послухайте речення, прочитайте вголос — і побачите, які звуки вдалися', 'Listen to a sentence, read it aloud and see which sounds you got right',
            'Écoutez une phrase, lisez-la à voix haute et voyez quels sons sont réussis', 'Послушайте предложение, прочитайте вслух и увидите, какие звуки удались',
            'Escucha una frase, léela en voz alta y mira qué sonidos te salieron bien'),
        gsListen: L('Слухати', 'Listen', 'Écouter', 'Слушать', 'Escuchar'),
        gsRecord: L('Читати', 'Read aloud', 'Lire', 'Читать', 'Leer'),
        gsStop: L('Готово', 'Done', 'Terminé', 'Готово', 'Listo'),
        gsRecording: L('Говоріть… (зупиниться саме після паузи)', 'Speak… (stops by itself after a pause)', 'Parlez… (s’arrête tout seul après une pause)',
            'Говорите… (остановится само после паузы)', 'Habla… (se detiene sola tras una pausa)'),
        gsChecking: L('Перевіряю…', 'Checking…', 'Vérification…', 'Проверяю…', 'Comprobando…'),
        gsPrev: L('Попереднє речення', 'Previous sentence', 'Phrase précédente', 'Предыдущее предложение', 'Frase anterior'),
        gsNext: L('Наступне речення', 'Next sentence', 'Phrase suivante', 'Следующее предложение', 'Frase siguiente'),
        gsSrcBook: L('З книги', 'From the book', 'Du livre', 'Из книги', 'Del libro'),
        gsSrcHard: L('Складні', 'Hard ones', 'Difficiles', 'Сложные', 'Difíciles'),
        gsSrcStarter: L('Набір', 'Starter', 'De départ', 'Набор', 'Inicial'),
        gsNoBook: L('Відкрийте книгу цією мовою — тут з’являться речення зі сторінки', 'Open a book in this language and its page’s sentences appear here',
            'Ouvrez un livre dans cette langue : les phrases de la page apparaîtront ici', 'Откройте книгу на этом языке — здесь появятся предложения со страницы',
            'Abre un libro en este idioma y aquí aparecerán las frases de la página'),
        gsNoHard: L('Поки що немає: речення з оцінкою нижче 70 потрапляють сюди', 'None yet: sentences scored below 70 come here',
            'Aucune pour l’instant : les phrases notées sous 70 arrivent ici', 'Пока нет: сюда попадают предложения с оценкой ниже 70',
            'Aún no hay: aquí llegan las frases con nota inferior a 70'),
        gsScore: L('Вимова', 'Pronunciation', 'Prononciation', 'Произношение', 'Pronunciación'),
        gsAccuracy: L('Точність', 'Accuracy', 'Précision', 'Точность', 'Precisión'),
        gsFluency: L('Плавність', 'Fluency', 'Fluidité', 'Плавность', 'Fluidez'),
        gsCompleteness: L('Повнота', 'Completeness', 'Complétude', 'Полнота', 'Completitud'),
        gsProsody: L('Інтонація', 'Intonation', 'Intonation', 'Интонация', 'Entonación'),
        gsBefore: L('минулого разу', 'last time', 'la dernière fois', 'в прошлый раз', 'la última vez'),
        gsTapWord: L('Натисніть на слово, щоб побачити його звуки', 'Tap a word to see its sounds', 'Touchez un mot pour voir ses sons',
            'Нажмите на слово, чтобы увидеть его звуки', 'Toca una palabra para ver sus sonidos'),
        gsOmitted: L('Пропущене слово', 'Skipped word', 'Mot omis', 'Пропущенное слово', 'Palabra omitida'),
        gsExtra: L('Зайві слова', 'Extra words', 'Mots en trop', 'Лишние слова', 'Palabras de más'),
        gsSaidAs: L('прозвучало як', 'sounded like', 'entendu comme', 'прозвучало как', 'sonó como'),
        gsNoNames: L('Для французької Microsoft оцінює кожен звук, але не називає його', 'For French, Microsoft scores each sound but does not name it',
            'En français, Microsoft note chaque son sans le nommer', 'Для французского Microsoft оценивает каждый звук, но не называет его',
            'En francés, Microsoft puntúa cada sonido pero no lo nombra'),
        gsSound: L('Звук', 'Sound', 'Son', 'Звук', 'Sonido'),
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
        gsLocked: L('Слухати можна вже зараз. Перевірка вимови поки працює лише для розробника, а згодом буде в підписці',
            'You can listen now. Pronunciation checking works only for the developer for now and will come with a subscription',
            'Vous pouvez déjà écouter. La vérification de la prononciation est réservée au développeur pour l’instant et viendra avec l’abonnement',
            'Слушать можно уже сейчас. Проверка произношения пока работает только для разработчика, позже будет в подписке',
            'Ya puedes escuchar. La comprobación de pronunciación solo funciona para el desarrollador por ahora y llegará con la suscripción'),
        gsNoKey: L('Перевірка не працює: на Cloudflare немає ключа Azure (AZURE_SPEECH_KEY і AZURE_SPEECH_REGION)',
            'Checking is off: there is no Azure key on Cloudflare (AZURE_SPEECH_KEY and AZURE_SPEECH_REGION)',
            'Vérification désactivée : pas de clé Azure sur Cloudflare (AZURE_SPEECH_KEY et AZURE_SPEECH_REGION)',
            'Проверка не работает: на Cloudflare нет ключа Azure (AZURE_SPEECH_KEY и AZURE_SPEECH_REGION)',
            'La comprobación no funciona: no hay clave de Azure en Cloudflare (AZURE_SPEECH_KEY y AZURE_SPEECH_REGION)'),
        gsRecordingLive: L('Говоріть… слова підсвічуються під час читання (зупиниться саме після паузи)', 'Speak… words light up as you read (stops by itself after a pause)',
            'Parlez… les mots s’allument pendant la lecture (s’arrête tout seul après une pause)', 'Говорите… слова подсвечиваются во время чтения (остановится само после паузы)',
            'Habla… las palabras se iluminan mientras lees (se detiene sola tras una pausa)'),
        gsSrcWords: L('Слова', 'Words', 'Mots', 'Слова', 'Palabras'),
        gsNoWords: L('Поки що немає: сюди потрапляють слова, які прозвучали погано або були пропущені', 'None yet: words that sounded poor or were skipped come here',
            'Aucun pour l’instant : les mots mal prononcés ou omis arrivent ici', 'Пока нет: сюда попадают слова, которые прозвучали плохо или были пропущены',
            'Aún no hay: aquí llegan las palabras que sonaron mal o se omitieron'),
        gsMyTake: L('Мій запис', 'My recording', 'Mon enregistrement', 'Моя запись', 'Mi grabación'),
        gsModel: L('Як треба', 'Model', 'Modèle', 'Как надо', 'Modelo'),
        gsMyVersion: L('Мій варіант', 'My version', 'Ma version', 'Мой вариант', 'Mi versión'),
        gsWeak: L('Слова для тренування', 'Words to practise', 'Mots à travailler', 'Слова для тренировки', 'Palabras para practicar'),
        gsAllGood: L('Усі слова прозвучали добре!', 'Every word sounded good!', 'Tous les mots étaient bien prononcés !', 'Все слова прозвучали хорошо!',
            '¡Todas las palabras sonaron bien!'),
        gsPractice: L('Тренувати слова', 'Practise words', 'Entraîner les mots', 'Тренировать слова', 'Practicar palabras'),
        gsMastered: L('Слово засвоєне — прибрано з тренування', 'Word mastered: removed from practice', 'Mot maîtrisé : retiré de l’entraînement',
            'Слово освоено — убрано из тренировки', 'Palabra dominada: quitada de la práctica'),
        gsStreak: L('ще раз на 85+ — і слово засвоєне', 'one more 85+ and the word is mastered', 'encore un 85+ et le mot est maîtrisé',
            'ещё раз на 85+ — и слово освоено', 'otro 85+ y la palabra queda dominada'),
        gsFromSentence: L('З речення', 'From', 'Dans', 'Из предложения', 'De la frase'),
        gsGood: L('добре', 'good', 'bien', 'хорошо', 'bien'),
        gsFair: L('посередньо', 'so-so', 'moyen', 'средне', 'regular'),
        gsBad: L('погано', 'poor', 'mal', 'плохо', 'mal'),
        gsNoServer: L('Немає зв’язку із сервером перевірки. Слухати можна, перевіряти — ні', 'No connection to the checking server. You can listen, but not check',
            'Pas de connexion au serveur de vérification. Écoute possible, vérification non', 'Нет связи с сервером проверки. Слушать можно, проверять — нет',
            'Sin conexión con el servidor de comprobación. Puedes escuchar, pero no comprobar')
    });

    // Arabic (a full menu language, js/i18n-ar.js).
    const AR = { gSay: 'النطق', gSayDesc: 'استمع إلى جملة واقرأها بصوت عالٍ وانظر أي الأصوات نطقتها جيدًا', gsListen: 'استمع', gsRecord: 'اقرأ بصوت عالٍ',
        gsStop: 'تم', gsRecording: 'تحدّث… (يتوقف وحده بعد وقفة)', gsChecking: 'جارٍ التحقق…', gsPrev: 'الجملة السابقة', gsNext: 'الجملة التالية',
        gsSrcBook: 'من الكتاب', gsSrcHard: 'الصعبة', gsSrcStarter: 'مجموعة البداية', gsNoBook: 'افتح كتابًا بهذه اللغة وستظهر هنا جمل صفحته',
        gsNoHard: 'لا شيء بعد: تأتي إلى هنا الجمل التي حصلت على أقل من 70', gsScore: 'النطق', gsAccuracy: 'الدقة', gsFluency: 'الطلاقة',
        gsCompleteness: 'الاكتمال', gsProsody: 'التنغيم', gsBefore: 'المرة الماضية', gsTapWord: 'المس كلمة لترى أصواتها', gsOmitted: 'كلمة متروكة',
        gsExtra: 'كلمات زائدة', gsSaidAs: 'بدا مثل', gsNoNames: 'في الفرنسية تقيّم مايكروسوفت كل صوت لكنها لا تسمّيه', gsSound: 'صوت',
        gsNoMatch: 'لم نتمكن من الفهم. تحدّث أقرب إلى الميكروفون وبصوت أعلى قليلًا', gsMicDenied: 'لا وصول إلى الميكروفون: اسمح به في إعدادات المتصفح',
        gsQuota: 'انتهت ساعات التحقق المجانية لهذا الشهر', gsFail: 'فشل التحقق. حاول مرة أخرى', gsTrialLeft: 'نسخة تجريبية: المحاولات المتبقية اليوم',
        gsTrialOver: 'انتهت المحاولات التجريبية لليوم. سيأتي التحقق الكامل من النطق مع الاشتراك، ويمكنك المحاولة غدًا',
        gsMonth: 'المستخدم هذا الشهر', gsMin: 'دقيقة',
        gsLocked: 'يمكنك الاستماع الآن. التحقق من النطق متاح للمطوّر فقط حاليًا وسيأتي مع الاشتراك',
        gsNoKey: 'التحقق متوقف: لا يوجد مفتاح Azure على Cloudflare (AZURE_SPEECH_KEY و AZURE_SPEECH_REGION)',
        gsNoServer: 'لا اتصال بخادم التحقق. يمكنك الاستماع لكن لا يمكنك التحقق',
        gsRecordingLive: 'تحدّث… تضيء الكلمات أثناء القراءة (يتوقف وحده بعد وقفة)', gsSrcWords: 'الكلمات',
        gsNoWords: 'لا شيء بعد: تأتي إلى هنا الكلمات التي نُطقت بشكل ضعيف أو تُركت', gsMyTake: 'تسجيلي', gsModel: 'النطق الصحيح',
        gsMyVersion: 'نطقي', gsWeak: 'كلمات للتدريب', gsAllGood: 'كل الكلمات نُطقت جيدًا!', gsPractice: 'تدرّب على الكلمات',
        gsMastered: 'أُتقنت الكلمة: أُزيلت من التدريب', gsStreak: 'مرة أخرى بـ 85+ وتُتقن الكلمة', gsFromSentence: 'من الجملة',
        gsGood: 'جيد', gsFair: 'متوسط', gsBad: 'ضعيف' };
    for (const k of Object.keys(AR)) if (I18N[k]) I18N[k].ar = AR[k];

    const SAY_LANGS = ['fr', 'en'];
    const SAY_LANG_KEY = 'reader_game_say_lang', SAY_SRC_KEY = 'reader_game_say_src';
    const SAY_HARD_KEY = 'reader_game_say_hard', SAY_LAST_KEY = 'reader_game_say_last';
    const SAY_WORDS_KEY = 'reader_game_say_words';
    const HARD_BELOW = 70, HARD_CLEARED = 85, HARD_MAX = 40, LAST_MAX = 300, WORDS_MAX = 200, WORD_MASTER_STREAK = 2;
    const cfg = {
        statusUrl: '/api/pronounce', assessUrl: '/api/pronounce', speakUrl: '/api/speech/speak',
        maxMs: 30000, silenceMs: 1400, minSpeechMs: 400, silenceRms: 0.012,
        pauseMs: 380, liveMax: 8,    // live: a check at each pause of 0.38 s after new speech, at most 8 per recording
        live: true,
        recorder: null,              // tests: async ({ partial }) => ArrayBuffer (a WAV) instead of the microphone; partial(wav) = a pause
        playWav: null,               // tests: (wav, fromMs, toMs, onTick) => { stop(), done } instead of <audio>
        fetch: null                  // tests: replaces window.fetch for this game
    };
    const net = (...a) => (cfg.fetch || window.fetch).apply(window, a);
    const STARTER = {
        fr: ['Bonjour, comment allez-vous ?', 'Je voudrais un café, s’il vous plaît.', 'Il fait très beau aujourd’hui.',
            'Nous habitons près de la rivière.', 'Où se trouve la gare ?', 'J’aime lire des livres le soir.',
            'Le chat dort sur le fauteuil rouge.', 'Pouvez-vous parler plus lentement ?', 'Elle a acheté du pain et du fromage.',
            'Les enfants jouent dans le jardin.', 'Je ne comprends pas cette phrase.', 'Une heure plus tard, il pleuvait encore.'],
        en: ['Good morning, how are you today?', 'I would like a cup of tea, please.', 'The weather is lovely this afternoon.',
            'We live near the river.', 'Where is the train station?', 'I like to read books in the evening.',
            'The cat is sleeping on the red chair.', 'Could you speak a little more slowly?', 'She bought some bread and cheese.',
            'The children are playing in the garden.', 'I don’t understand this sentence.', 'An hour later, it was still raining.']
    };
    let status = { checked: false };
    let current = null;   // the running game (test hook reads it)

    // ---- who may check: the server decides (asked each time the game opens)
    async function refreshSayAvailability() {
        try {
            const res = await net(cfg.statusUrl, { cache: 'no-store' });
            status = res.ok ? { ...(await res.json()), checked: true } : { checked: true, error: true };
        } catch (e) { status = { checked: true, error: true }; }
        renderGamesMenu();
        return status;
    }

    // ---- sentences
    const readJson = (k, d) => { try { const v = JSON.parse(readStored(k) || ''); return v && typeof v === 'object' ? v : d; } catch (e) { return d; } };
    const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
    const goodSentence = s => { const w = s.split(' ').length; return w >= 3 && w <= 30 && s.length <= 300 && /\p{L}/u.test(s); };
    function bookSentences(lang) {
        try {
            if (!state.format || typeof els === 'undefined' || !els.pages || String(pageLang()).slice(0, 2) !== lang) return [];
            const r = document.createRange(); r.selectNodeContents(els.pages);
            const all = buildSentenceRanges(r);
            const vw = window.innerWidth, vh = window.innerHeight;
            const onScreen = all.filter(s => { const b = s.range.getBoundingClientRect(); return b.width && b.right > 0 && b.left < vw && b.bottom > 0 && b.top < vh; });
            const out = [], seen = new Set();
            const ctx = norm(state.ctxSentence);
            for (const s of [ctx, ...(onScreen.length ? onScreen : all).map(x => norm(x.text))]) {
                if (s && goodSentence(s) && !seen.has(s)) { seen.add(s); out.push(s); }
                if (out.length >= 40) break;
            }
            return out;
        } catch (e) { return []; }
    }
    const hardList = lang => (readJson(SAY_HARD_KEY, {})[lang] || []).filter(s => typeof s === 'string');
    function rememberScore(lang, sentence, score) {
        rememberLast(lang, sentence, score);
        const hard = readJson(SAY_HARD_KEY, {}), list = (hard[lang] || []).filter(s => s !== sentence);
        if (score < HARD_BELOW) list.unshift(sentence);
        else if (score < HARD_CLEARED && (hard[lang] || []).includes(sentence)) list.unshift(sentence);
        hard[lang] = list.slice(0, HARD_MAX);
        writeStored(SAY_HARD_KEY, JSON.stringify(hard));
    }
    const lastScore = (lang, sentence) => readJson(SAY_LAST_KEY, {})[lang + '|' + sentence];
    function rememberLast(lang, text, score) {
        const last = readJson(SAY_LAST_KEY, {}), key = lang + '|' + text;
        delete last[key]; last[key] = score;
        const keys = Object.keys(last); for (let i = 0; i < keys.length - LAST_MAX; i++) delete last[keys[i]];
        writeStored(SAY_LAST_KEY, JSON.stringify(last));
    }

    // ---- the word bank: words to practise, per language, newest trouble first
    const wordBank = lang => (readJson(SAY_WORDS_KEY, {})[lang] || []).filter(x => x && typeof x.w === 'string' && typeof x.k === 'string');
    // items: [{ w, k, score (0 for a skipped word), ctx }] → { added: [k…], mastered: [k…], streak: { k: n } }
    function updateWordBank(lang, items) {
        const all = readJson(SAY_WORDS_KEY, {});
        let list = wordBank(lang);
        const out = { added: [], mastered: [], streak: {} };
        for (const it of items) {
            if (!it.k || it.k.length < 2 || it.score == null) continue;   // «a», «y», «l»: nothing to drill alone
            const i = list.findIndex(x => x.k === it.k), e = i >= 0 ? list[i] : null;
            if (it.score < HARD_BELOW) {
                if (e) list.splice(i, 1); else out.added.push(it.k);
                list.unshift({ w: e ? e.w : it.w, k: it.k, score: it.score, best: Math.max(e ? e.best || 0 : 0, it.score), tries: (e ? e.tries || 0 : 0) + 1,
                    streak: 0, ctx: it.ctx || (e && e.ctx) || '', at: Date.now() });
            } else if (e) {
                e.score = it.score; e.best = Math.max(e.best || 0, it.score); e.tries = (e.tries || 0) + 1; e.at = Date.now();
                e.streak = it.score >= HARD_CLEARED ? (e.streak || 0) + 1 : 0;
                if (e.streak >= WORD_MASTER_STREAK) { list.splice(i, 1); out.mastered.push(it.k); } else out.streak[it.k] = e.streak;
            }
        }
        all[lang] = list.slice(0, WORDS_MAX);
        writeStored(SAY_WORDS_KEY, JSON.stringify(all));
        return out;
    }

    // ---- the reference voice: Microsoft's first, then ours, then the browser's
    let audioEl = null;
    function stopVoice() { if (audioEl) { try { audioEl.pause(); } catch (e) {} audioEl = null; } if (typeof cancelSpeech === 'function') { try { cancelSpeech(); } catch (e) {} } }
    async function playSentence(text, lang) {
        stopVoice();
        try {
            const res = await net(cfg.speakUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, lang, engine: 'azure' }), signal: AbortSignal.timeout(20000) });
            if (res.ok && /audio/.test(res.headers.get('content-type') || '')) {
                const url = URL.createObjectURL(await res.blob());
                const a = new Audio(url); audioEl = a;
                a.onended = () => URL.revokeObjectURL(url);
                await a.play();
                return 'server';
            }
        } catch (e) {}
        if (typeof speakInLang === 'function') { try { speakInLang(text, lang); return 'browser'; } catch (e) {} }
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
    // Starts the microphone; resolves with { done: Promise<ArrayBuffer>, stop() }. At each short pause after new speech,
    // onPause(snapshot) is called; snapshot() is the WAV so far. onPause returns true when it took it.
    async function startMic(onLevel, onPause) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        const Ctx = window.AudioContext || window.webkitAudioContext, ctx = new Ctx();
        const src = ctx.createMediaStreamSource(stream), proc = ctx.createScriptProcessor(4096, 1, 1);
        const chunks = [], started = performance.now();
        let spokeMs = 0, quietSince = 0, finished = false, resolve, pausedAt = 0, pauseSent = false;
        const snapshot = () => encodeWav(downsample(chunks, ctx.sampleRate, 16000), 16000);
        const done = new Promise(r => { resolve = r; });
        const stop = () => {
            if (finished) return; finished = true;
            try { proc.disconnect(); src.disconnect(); } catch (e) {}
            stream.getTracks().forEach(tr => tr.stop());
            const rate = ctx.sampleRate;
            ctx.close().catch(() => {});
            resolve(encodeWav(downsample(chunks, rate, 16000), 16000));
        };
        proc.onaudioprocess = e => {
            if (finished) return;
            const d = e.inputBuffer.getChannelData(0); chunks.push(new Float32Array(d));
            let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i];
            const rms = Math.sqrt(s / d.length), now = performance.now(), ms = d.length / ctx.sampleRate * 1000;
            if (onLevel) onLevel(Math.min(1, rms * 12));
            if (rms > cfg.silenceRms) { spokeMs += ms; quietSince = 0; pauseSent = false; } else if (!quietSince) quietSince = now;
            if (onPause && quietSince && !pauseSent && now - quietSince > cfg.pauseMs && spokeMs - pausedAt > cfg.minSpeechMs) {
                pauseSent = true;
                if (onPause(snapshot)) pausedAt = spokeMs;
            }
            if (now - started > cfg.maxMs || (spokeMs > cfg.minSpeechMs && quietSince && now - quietSince > cfg.silenceMs)) stop();
        };
        src.connect(proc); proc.connect(ctx.destination);
        return { done, stop };
    }

    // ---- matching Azure's words to the sentence's words
    const wordKey = s => String(s || '').toLocaleLowerCase().normalize('NFC').replace(/[’`]/g, '\'').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    function tokenize(sentence) {
        const out = [], re = /[\p{L}\p{N}][\p{L}\p{M}\p{N}'’]*/gu; let m, last = 0;   // «allez-vous»: two words, as Azure hears them
        while ((m = re.exec(sentence))) { out.push({ gap: sentence.slice(last, m.index), text: m[0], key: wordKey(m[0]), results: [] }); last = m.index + m[0].length; }
        return { tokens: out, tail: sentence.slice(last) };
    }
    function alignWords(tokens, words) {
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
        return extra;
    }
    const band = s => (s == null ? '' : s >= 80 ? 'good' : s >= 60 ? 'fair' : 'bad');

    // ---- the game
    function startSay(body) {
        const root = document.createElement('div');
        root.className = 'gs';
        root.innerHTML = `<div class="gp-bar gp-bar-top"><div class="gs-langs gp-seg" role="radiogroup"></div><div class="gs-srcs gp-seg" role="radiogroup"></div></div>
<p class="gs-note"></p>
<div class="gs-card"><div class="gs-nav"><button type="button" class="gs-prev">‹</button><span class="gs-count"></span><button type="button" class="gs-next">›</button></div>
<p class="gs-sentence"></p><p class="gs-ctx" hidden></p><p class="gs-empty" hidden></p></div>
<div class="gs-actions"><button type="button" class="gs-listen">🔊 <span></span></button><button type="button" class="gs-mic"><svg class="mi" aria-hidden="true"><use href="#i-mic"/></svg> <span></span></button><button type="button" class="gs-replay" hidden>▶ <span></span></button></div>
<div class="gs-level" hidden><i></i></div>
<p class="gs-status" aria-live="polite"></p>
<div class="gs-result" hidden><div class="gs-scores"></div><p class="gs-legend"></p><p class="gs-extra" hidden></p>
<div class="gs-weak"><p class="gs-weak-head"></p><div class="gs-chips"></div><button type="button" class="gs-train" hidden></button></div>
<p class="gs-hint"></p><div class="gs-detail" hidden></div></div>`;
        body.appendChild(root);
        const $ = s => root.querySelector(s);
        let lang = SAY_LANGS.includes(readStored(SAY_LANG_KEY)) ? readStored(SAY_LANG_KEY) : (String(state.format ? pageLang() : '').slice(0, 2) === 'en' ? 'en' : 'fr');
        let src = ['book', 'hard', 'words', 'starter'].includes(readStored(SAY_SRC_KEY)) ? readStored(SAY_SRC_KEY) : 'book';
        let list = [], ctxs = [], idx = 0, alive = true, rec = null, busy = false, tokens = [], extra = [];
        let lastWav = null, player = null, liveSeq = 0;
        const g = current = { get lang() { return lang; }, get src() { return src; }, get sentence() { return list[idx] || ''; }, result: null, state: 'idle', live: 0 };

        const seg = (box, items, get, set) => {
            for (const [v, key] of items) {
                const b = document.createElement('button');
                b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.v = v; b.textContent = t(key);
                b.addEventListener('click', () => { if (get() !== v && !busy) { set(v); load(); } });
                box.appendChild(b);
            }
        };
        seg($('.gs-langs'), [['fr', 'gpFrench'], ['en', 'gpEnglish']], () => lang, v => { lang = v; writeStored(SAY_LANG_KEY, v); });
        seg($('.gs-srcs'), [['book', 'gsSrcBook'], ['hard', 'gsSrcHard'], ['words', 'gsSrcWords'], ['starter', 'gsSrcStarter']], () => src, v => { src = v; writeStored(SAY_SRC_KEY, v); });
        $('.gs-langs').setAttribute('aria-label', t('gpLang'));
        $('.gs-prev').setAttribute('aria-label', t('gsPrev')); $('.gs-next').setAttribute('aria-label', t('gsNext'));
        $('.gs-listen span').textContent = t('gsListen');
        $('.gs-replay span').textContent = t('gsMyTake');
        $('.gs-hint').textContent = t('gsTapWord');
        {   // the colour key: what green, yellow and red mean
            const lg = $('.gs-legend');
            for (const [bd, key, range] of [['good', 'gsGood', '80+'], ['fair', 'gsFair', '60–79'], ['bad', 'gsBad', '<60']]) {
                const i = document.createElement('span'); i.dataset.band = bd; i.textContent = `${t(key)} ${range}`; lg.appendChild(i);
            }
        }

        function showNote() {
            const n = $('.gs-note');
            if (status.trial) n.textContent = status.trial.left > 0 ? `${t('gsTrialLeft')}: ${status.trial.left}` : t('gsTrialOver');
            else if (status.month) n.textContent = `${t('gsMonth')}: ${Math.round(status.month.usedSec / 60)} / ${Math.round(status.month.freeSec / 60)} ${t('gsMin')}`;
            else if (status.checked && !status.available) n.textContent = t(status.error ? 'gsNoServer' : status.owner && !status.configured ? 'gsNoKey' : 'gsLocked');
            else n.textContent = '';
            n.hidden = !n.textContent;
            n.classList.toggle('is-over', !!(status.checked && !status.available));
        }
        function setMic(recording) {
            $('.gs-mic').classList.toggle('is-rec', recording);
            $('.gs-mic span').textContent = t(recording ? 'gsStop' : 'gsRecord');
            $('.gs-mic').disabled = !list.length || (busy && !recording) || !status.available;
            $('.gs-level').hidden = !recording;
            $('.gs-replay').hidden = !lastWav || recording;
            $('.gs-replay').disabled = busy;
        }
        function srcCount() {   // the «Слова» button carries how many words wait for practice
            const b = root.querySelector('.gs-srcs button[data-v="words"]'), n = wordBank(lang).length;
            if (b) b.textContent = n ? `${t('gsSrcWords')} ${n}` : t('gsSrcWords');
        }
        function load() {
            root.querySelectorAll('.gs-langs button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.v === lang)));
            root.querySelectorAll('.gs-srcs button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.v === src)));
            ctxs = [];
            if (src === 'words') { const bank = wordBank(lang); list = bank.map(x => x.w); ctxs = bank.map(x => x.ctx || ''); }
            else list = src === 'book' ? bookSentences(lang) : src === 'hard' ? hardList(lang) : STARTER[lang].slice();
            idx = 0;
            const empty = $('.gs-empty');
            empty.hidden = !!list.length;
            empty.textContent = list.length ? '' : t(src === 'book' ? 'gsNoBook' : src === 'words' ? 'gsNoWords' : 'gsNoHard');
            srcCount();
            show();
        }
        function stopPlayer() { if (player) { const p = player; player = null; p.stop(); } }
        function show() {
            stopVoice(); stopPlayer();
            g.result = null; g.state = 'idle'; g.live = 0; lastWav = null;
            const s = list[idx] || '';
            $('.gs-count').textContent = list.length ? `${idx + 1} / ${list.length}` : '';
            $('.gs-prev').disabled = idx <= 0; $('.gs-next').disabled = idx >= list.length - 1;
            $('.gs-listen').disabled = !s;
            const sent = $('.gs-sentence');
            sent.lang = lang; sent.classList.toggle('is-word', src === 'words');
            const ctx = $('.gs-ctx'), c = src === 'words' ? ctxs[idx] : '';
            ctx.hidden = !c; ctx.textContent = c ? `${t('gsFromSentence')}: ${c}` : ''; ctx.lang = lang;
            ({ tokens } = tokenize(s)); extra = [];
            drawSentence(s);
            const before = s ? lastScore(lang, s) : undefined;
            $('.gs-status').textContent = before != null ? `${t('gsScore')} ${t('gsBefore')}: ${before}` : '';
            $('.gs-result').hidden = true; $('.gs-detail').hidden = true;
            setMic(false); showNote();
        }
        // next: the index of the word the reader has to say next (the live cursor), -1 for none
        function drawSentence(s, next = -1) {
            const sent = $('.gs-sentence'); sent.replaceChildren();
            const { tail } = tokenize(s);
            tokens.forEach((tk, i) => {
                if (tk.gap) sent.appendChild(document.createTextNode(tk.gap));
                const b = document.createElement('button');
                b.type = 'button'; b.className = 'gs-word'; b.dataset.i = i; b.textContent = tk.text;
                const bd = band(tk.score);
                if (bd) b.dataset.band = bd;
                if (tk.omitted) b.classList.add('is-omitted');
                if (i === next) b.classList.add('is-next');
                if (bd || tk.omitted) b.setAttribute('aria-label', `${tk.text}: ${tk.omitted ? t('gsOmitted') : tk.score}`);
                b.disabled = g.state !== 'done' || (tk.score == null && !tk.omitted);
                b.addEventListener('click', () => showWord(i));
                sent.appendChild(b);
            });
            if (tail) sent.appendChild(document.createTextNode(tail));
        }
        // A live answer is for the audio so far: words after the last one heard are not «skipped» yet, only not read yet.
        function showLive(r) {
            const s = list[idx], tk = tokenize(s).tokens;
            alignWords(tk, r.words || []);
            let last = -1;
            tk.forEach((x, i) => { if (x.results.length && !x.omitted) last = i; });
            for (let i = last + 1; i < tk.length; i++) { tk[i].score = null; tk[i].omitted = false; }
            tokens = tk; g.live++;
            drawSentence(s, last + 1 < tk.length ? last + 1 : -1);
        }
        function lightWord(ms) {   // the replay: the word being heard now
            root.querySelectorAll('.gs-word.is-playing').forEach(b => b.classList.remove('is-playing'));
            if (ms < 0) return;
            const i = tokens.findIndex(tk => tk.start != null && ms >= tk.start && ms < tk.end + 60);
            if (i >= 0) root.querySelector(`.gs-word[data-i="${i}"]`)?.classList.add('is-playing');
        }
        function replay(fromMs, toMs, light) {
            if (!lastWav || busy) return;
            stopVoice(); stopPlayer();
            const p = player = playWav(lastWav, fromMs, toMs, light ? lightWord : null);
            $('.gs-replay').classList.add('is-playing');
            Promise.resolve(p && p.done).then(() => { if (player === p) player = null; $('.gs-replay').classList.remove('is-playing'); });
        }
        function showWord(i) {
            const tk = tokens[i], d = $('.gs-detail');
            if (!tk) return;
            root.querySelectorAll('.gs-word.is-sel').forEach(b => b.classList.remove('is-sel'));
            root.querySelector(`.gs-word[data-i="${i}"]`)?.classList.add('is-sel');
            d.replaceChildren();
            const h = document.createElement('p'); h.className = 'gs-detail-head';
            h.textContent = tk.omitted ? `${tk.text} — ${t('gsOmitted')}` : `${tk.text} — ${tk.score}`;
            d.appendChild(h);
            const acts = document.createElement('div'); acts.className = 'gs-detail-acts';
            const act = (cls, label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = label; b.addEventListener('click', fn); acts.appendChild(b); };
            act('gs-say-model', `🔊 ${t('gsModel')}`, () => { stopPlayer(); playSentence(tk.text, lang); });
            if (lastWav && tk.start != null) act('gs-say-mine', `▶ ${t('gsMyVersion')}`, () => replay(Math.max(0, tk.start - 80), tk.end + 120, false));
            d.appendChild(acts);
            if (!tk.omitted && tk.phonemes.length) {
                const row = document.createElement('div'); row.className = 'gs-phones';
                let unnamed = false;
                tk.phonemes.forEach((p, k) => {
                    const c = document.createElement('span'); c.className = 'gs-phone'; c.dataset.band = band(p.score);
                    const name = p.p ? `/${p.p}/` : `${t('gsSound')} ${k + 1}`;
                    if (!p.p) unnamed = true;
                    c.textContent = `${name} ${p.score ?? '–'}` + (p.said && p.p && p.said !== p.p && (p.score ?? 100) < 80 ? ` · ${t('gsSaidAs')} /${p.said}/` : '');
                    row.appendChild(c);
                });
                d.appendChild(row);
                if (unnamed) { const n = document.createElement('p'); n.className = 'gs-detail-note'; n.textContent = t('gsNoNames'); d.appendChild(n); }
            }
            d.hidden = false;
        }
        // The words of this try that need work → the word bank; the block under the scores lists them.
        function showWeak(bankOut) {
            const weak = tokens.map((tk, i) => ({ tk, i })).filter(x => x.tk.omitted || (x.tk.score != null && x.tk.score < HARD_BELOW));
            const head = $('.gs-weak-head'), chips = $('.gs-chips'); chips.replaceChildren();
            head.textContent = weak.length ? t('gsWeak') : t('gsAllGood');
            head.classList.toggle('is-good', !weak.length);
            for (const { tk, i } of weak) {
                const c = document.createElement('button'); c.type = 'button'; c.className = 'gs-chip';
                c.dataset.band = tk.omitted ? 'bad' : band(tk.score);
                c.textContent = tk.omitted ? tk.text : `${tk.text} ${tk.score}`;
                if (tk.omitted) { c.classList.add('is-omitted'); c.setAttribute('aria-label', `${tk.text}: ${t('gsOmitted')}`); }
                c.addEventListener('click', () => showWord(i));
                chips.appendChild(c);
            }
            const n = wordBank(lang).length, tr = $('.gs-train');
            tr.hidden = !n || src === 'words';
            tr.textContent = `${t('gsPractice')} (${n})`;
            srcCount();
            if (src === 'words' && bankOut) {
                const k = wordKey(list[idx]);
                const extraNote = bankOut.mastered.includes(k) ? t('gsMastered') : bankOut.streak[k] ? t('gsStreak') : '';
                if (extraNote) $('.gs-status').textContent += ($('.gs-status').textContent ? ' · ' : '') + extraNote;
            }
        }
        function showResult(r) {
            g.result = r; g.state = 'done';
            ({ tokens } = tokenize(list[idx]));
            extra = alignWords(tokens, r.words || []);
            drawSentence(list[idx]);
            const sc = r.scores || {}, box = $('.gs-scores'); box.replaceChildren();
            for (const [k, key] of [['pron', 'gsScore'], ['accuracy', 'gsAccuracy'], ['fluency', 'gsFluency'], ['completeness', 'gsCompleteness'], ['prosody', 'gsProsody']]) {
                if (sc[k] == null) continue;
                const c = document.createElement('div'); c.className = 'gs-sc' + (k === 'pron' ? ' gs-sc-main' : ''); c.dataset.band = band(sc[k]); c.dataset.k = k;
                c.innerHTML = '<b></b><span></span>'; c.querySelector('b').textContent = String(sc[k]); c.querySelector('span').textContent = t(key);
                box.appendChild(c);
            }
            const ex = $('.gs-extra');
            ex.hidden = !extra.length; ex.textContent = extra.length ? `${t('gsExtra')}: ${extra.join(', ')}` : '';
            const before = lastScore(lang, list[idx]);
            const main = sc.pron ?? sc.accuracy;
            $('.gs-status').textContent = before != null && main != null ? `${t('gsBefore')}: ${before} → ${main}` : '';
            let bankOut = null;
            if (src === 'words') {
                // One word alone: its own score (or the whole answer's when Azure split it differently).
                const tk = tokens[0], score = tk ? (tk.omitted ? 0 : tk.score ?? main) : main;
                if (main != null) rememberLast(lang, list[idx], main);
                if (tk && score != null) bankOut = updateWordBank(lang, [{ w: tk.text, k: tk.key, score, ctx: ctxs[idx] || '' }]);
            } else {
                if (main != null) rememberScore(lang, list[idx], main);
                bankOut = updateWordBank(lang, tokens.filter(tk => tk.omitted || tk.score != null)
                    .map(tk => ({ w: tk.text, k: tk.key, score: tk.omitted ? 0 : tk.score, ctx: list[idx] })));
            }
            showWeak(bankOut);
            $('.gs-result').hidden = false; $('.gs-detail').hidden = true;
        }
        async function assess(wav, partial) {
            const url = `${cfg.assessUrl}?lang=${lang}&ref=${encodeURIComponent(list[idx])}` + (partial ? '&partial=1' : '');
            const res = await net(url, { method: 'POST', headers: { 'content-type': 'audio/wav' }, body: wav });
            const data = await res.json().catch(() => ({}));
            if (!partial && data.trial) { status.trial = data.trial; if (data.trial.left <= 0) status.available = false; }
            if (!res.ok) throw Object.assign(new Error(data.error || 'failed'), { code: data.error || 'failed' });
            return data;
        }
        async function mic() {
            if (rec) { rec.stop(); return; }
            if (busy || !list[idx]) return;
            busy = true; stopVoice(); stopPlayer();
            $('.gs-result').hidden = true; $('.gs-detail').hidden = true;
            lastWav = null;
            // Live: at each pause the audio so far is checked, one request at a time (Azure's free tier takes one at once).
            const live = !!(cfg.live && status.live), seq = ++liveSeq;
            let liveBusy = null, liveSent = 0;
            const onPause = snap => {
                if (!live || liveBusy || liveSent >= cfg.liveMax || seq !== liveSeq || g.state !== 'recording') return false;
                liveSent++;
                liveBusy = assess(snap(), true)
                    .then(r => { if (alive && seq === liveSeq && g.state === 'recording' && r && r.ok) showLive(r); })
                    .catch(() => {}).finally(() => { liveBusy = null; });
                return true;
            };
            ({ tokens } = tokenize(list[idx]));
            g.state = 'recording';
            drawSentence(list[idx], live ? 0 : -1);
            let wav;
            try {
                if (cfg.recorder) { setMic(true); wav = await cfg.recorder({ partial: w => (onPause(() => w) ? liveBusy : null) }); }
                else {
                    rec = await startMic(l => { $('.gs-level i').style.transform = `scaleX(${l})`; }, onPause);
                    setMic(true); $('.gs-status').textContent = t(live ? 'gsRecordingLive' : 'gsRecording');
                    wav = await rec.done;
                }
            } catch (e) {
                rec = null; busy = false; g.state = 'idle'; ({ tokens } = tokenize(list[idx])); drawSentence(list[idx]); setMic(false);
                $('.gs-status').textContent = t('gsMicDenied'); return;
            }
            rec = null; if (!alive) return;
            g.state = 'checking'; setMic(false); $('.gs-mic').disabled = true;
            $('.gs-status').textContent = t('gsChecking');
            if (liveBusy) await liveBusy;   // the last live check first: the free tier would refuse two at once
            liveSeq++;
            try {
                const r = await assess(wav);
                if (!alive) return;
                if (!r.ok) { g.state = 'idle'; ({ tokens } = tokenize(list[idx])); drawSentence(list[idx]); $('.gs-status').textContent = t('gsNoMatch'); }
                else { lastWav = wav; showResult(r); }
            } catch (e) {
                if (!alive) return;
                g.state = 'idle'; ({ tokens } = tokenize(list[idx])); drawSentence(list[idx]);
                $('.gs-status').textContent = t(e.code === 'quota' ? 'gsQuota' : e.code === 'trial_over' ? 'gsTrialOver' : 'gsFail');
                if (e.code === 'trial_over' || e.code === 'owner_only') { status.available = false; if (status.trial) status.trial.left = 0; }
            }
            busy = false; setMic(false); showNote();
        }
        $('.gs-prev').addEventListener('click', () => { if (idx > 0 && !busy) { idx--; show(); } });
        $('.gs-next').addEventListener('click', () => { if (idx < list.length - 1 && !busy) { idx++; show(); } });
        $('.gs-listen').addEventListener('click', () => { if (list[idx]) { stopPlayer(); playSentence(list[idx], lang); } });
        $('.gs-mic').addEventListener('click', mic);
        $('.gs-replay').addEventListener('click', () => { if (player) stopPlayer(); else replay(0, null, true); });
        $('.gs-train').addEventListener('click', () => { if (busy) return; src = 'words'; writeStored(SAY_SRC_KEY, src); load(); });
        load();
        refreshSayAvailability().then(() => { if (alive) showNote(); setMic(!!rec); });
        return { stop() { alive = false; liveSeq++; if (rec) rec.stop(); stopVoice(); stopPlayer(); if (current === g) current = null; } };
    }

    registerReaderGame({ id: 'say', icon: 'i-mic', chip: '#e2574c', title: 'gSay', desc: 'gSayDesc', start: startSay });
    window.addEventListener('reader-owner-changed', refreshSayAvailability);

    window.__gameSay = {
        cfg, refresh: refreshSayAvailability, status: () => status, setStatus(s) { status = { checked: true, ...(s || {}) }; },
        game: () => current && { lang: current.lang, src: current.src, sentence: current.sentence, state: current.state, result: current.result, live: current.live },
        encodeWav, downsample, tokenize, alignWords, band, wordBank, updateWordBank, STARTER
    };
})();
