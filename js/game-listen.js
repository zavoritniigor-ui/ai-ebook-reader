// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// ========== «ПОВТОРЕННЯ В НАВУШНИКАХ» (owner, 2026-12-08) ==========
// «Кешувати озвучення тих окремих слів, які були виділені … в один файл. І потім в режимі з відключеним екраном
// прослуховувати ці слова … озвучення на українській мові і далі озвучення на французькій мові.»
//
// A game of the «Ігри» section (js/games.js). The reader's own words (window.readerGameWords: the words translated one at a
// time, topped up from translated sentences — the same list «Пари» plays with) are spoken once, ahead of time, and joined
// into ONE audio file: translation → pause to recall → the word → pause → the word again → longer pause. The file plays
// in a real <audio> element with Media Session, so it keeps going with the screen off and over Bluetooth earphones (their
// buttons: play/pause, next/previous word). The browser's own voice (speechSynthesis) cannot do that: it stops with the
// screen, and a browser cannot record it into a file.
//
// Voices: every clip comes from /api/speech/speak (functions/api/speech/[[path]].js) — the word from the owner's computer
// (Kokoro); the translation asks for Microsoft's voice (engine: 'azure'), which the server gives to the owner only. A
// translation voice from anywhere else is used only when the computer says it speaks that language (/health languages).
// No translation voice → the file holds the words alone and the dialog says why.
//
// The file: Opus in WebM (WebCodecs AudioEncoder, ~32 kbit/s: 40 words ≈ 1 MB); where the browser has no encoder, 16 kHz
// WAV (≈ 7× bigger). One file only, in Cache Storage «reader-listen-review», next to the word list and its times; «Зібрати
// заново» replaces it, «Видалити файл» here or in «Пам'ять на пристрої» (js/storage-usage.js) removes it.
// window.__listen is the test hook.

const LISTEN_CACHE = 'reader-listen-review';
(function () {
    const L = (uk, en, fr, ru, zh, ko, hi, ga, es, ar) => ({ uk, en, fr, ru, zh, ko, hi, ga, es, ar });
    Object.assign(I18N, {
        gListen: L('Повторення в навушниках', 'Listen and repeat', 'Révision à l’écoute', 'Повторение в наушниках', '耳机复习', '이어폰 복습',
            'ईयरफ़ोन में दोहराव', 'Athbhreithniú ar chluasáin', 'Repaso con auriculares', 'مراجعة بالسماعات'),
        gListenDesc: L('Ваші слова одним файлом: переклад, потім слово. Слухайте з вимкненим екраном',
            'Your words in one file: the translation, then the word. Listen with the screen off',
            'Vos mots dans un seul fichier : la traduction, puis le mot. À écouter écran éteint',
            'Ваши слова одним файлом: перевод, потом слово. Слушайте с выключенным экраном',
            '你的单词合成一个文件：先译文，后单词。关屏也能听', '내 단어를 한 파일로: 번역 다음 단어. 화면을 끄고 들으세요',
            'आपके शब्द एक फ़ाइल में: पहले अनुवाद, फिर शब्द। स्क्रीन बंद करके सुनें',
            'Do chuid focal i gcomhad amháin: an t-aistriúchán, ansin an focal. Éist leis an scáileán múchta',
            'Tus palabras en un solo archivo: la traducción y luego la palabra. Escucha con la pantalla apagada',
            'كلماتك في ملف واحد: الترجمة ثم الكلمة. استمع والشاشة مطفأة'),
        glWords: L('Слів', 'Words', 'Mots', 'Слов', '单词数', '단어 수', 'शब्द', 'Focail', 'Palabras', 'الكلمات'),
        glBuild: L('Зібрати файл', 'Make the file', 'Créer le fichier', 'Собрать файл', '生成文件', '파일 만들기', 'फ़ाइल बनाएँ', 'Déan an comhad',
            'Crear el archivo', 'إنشاء الملف'),
        glRebuild: L('Зібрати заново', 'Make it again', 'Recréer', 'Собрать заново', '重新生成', '다시 만들기', 'फिर से बनाएँ', 'Déan arís é', 'Volver a crear',
            'إنشاء من جديد'),
        glDelete: L('Видалити файл', 'Delete the file', 'Supprimer le fichier', 'Удалить файл', '删除文件', '파일 삭제', 'फ़ाइल हटाएँ', 'Scrios an comhad',
            'Eliminar el archivo', 'حذف الملف'),
        glCancel: L('Скасувати', 'Cancel', 'Annuler', 'Отменить', '取消', '취소', 'रद्द करें', 'Cealaigh', 'Cancelar', 'إلغاء'),
        glProgress: L('Озвучуємо {n} з {total}…', 'Voicing {n} of {total}…', 'Voix {n} sur {total}…', 'Озвучиваем {n} из {total}…', '正在配音 {n}/{total}…',
            '{total}개 중 {n}개 녹음 중…', '{total} में से {n} बोले जा रहे हैं…', 'Ag glórú {n} as {total}…', 'Locutando {n} de {total}…', 'جارٍ نطق {n} من {total}…'),
        glJoining: L('Складаємо в один файл…', 'Joining into one file…', 'Assemblage en un fichier…', 'Собираем в один файл…', '正在合成一个文件…',
            '한 파일로 합치는 중…', 'एक फ़ाइल में जोड़ा जा रहा है…', 'Á gcur le chéile i gcomhad amháin…', 'Uniendo en un archivo…', 'جارٍ الدمج في ملف واحد…'),
        glReady: L('{n} слів · {time} · {size}', '{n} words · {time} · {size}', '{n} mots · {time} · {size}', '{n} слов · {time} · {size}',
            '{n} 个单词 · {time} · {size}', '단어 {n}개 · {time} · {size}', '{n} शब्द · {time} · {size}', '{n} focal · {time} · {size}',
            '{n} palabras · {time} · {size}', '{n} كلمة · {time} · {size}'),
        glNone: L('Файлу ще немає. Зберіть його, коли комп’ютер із голосом увімкнений.', 'No file yet. Make it while the voice computer is on.',
            'Pas encore de fichier. Créez-le quand l’ordinateur à voix est allumé.', 'Файла ещё нет. Соберите его, когда компьютер с голосом включён.',
            '还没有文件。请在语音电脑开机时生成。', '아직 파일이 없습니다. 음성 컴퓨터가 켜져 있을 때 만드세요.',
            'अभी फ़ाइल नहीं है। आवाज़ वाला कंप्यूटर चालू हो तब बनाएँ।', 'Níl comhad ann fós. Déan é nuair atá ríomhaire an ghutha ar siúl.',
            'Aún no hay archivo. Créalo cuando el ordenador de voz esté encendido.', 'لا يوجد ملف بعد. أنشئه عندما يكون حاسوب الصوت قيد التشغيل.'),
        glStart: L('Старт', 'Start', 'Lecture', 'Старт', '开始', '시작', 'शुरू', 'Tosaigh', 'Empezar', 'ابدأ'),
        glPause: L('Пауза', 'Pause', 'Pause', 'Пауза', '暂停', '일시정지', 'रोकें', 'Sos', 'Pausa', 'إيقاف مؤقت'),
        glPrev: L('Попереднє слово', 'Previous word', 'Mot précédent', 'Предыдущее слово', '上一个单词', '이전 단어', 'पिछला शब्द', 'An focal roimhe',
            'Palabra anterior', 'الكلمة السابقة'),
        glNext: L('Наступне слово', 'Next word', 'Mot suivant', 'Следующее слово', '下一个单词', '다음 단어', 'अगला शब्द', 'An chéad fhocal eile',
            'Palabra siguiente', 'الكلمة التالية'),
        glLoop: L('По колу', 'Repeat all', 'En boucle', 'По кругу', '循环播放', '반복 재생', 'बार-बार चलाएँ', 'Athsheinn gach rud', 'Repetir todo', 'تكرار الكل'),
        glHint: L('Після «Старт» можна вимкнути екран: звук іде далі в навушниках. Кнопки навушників ставлять паузу й перемикають слова.',
            'After «Start» you can turn the screen off: the sound goes on in your earphones. Their buttons pause and skip words.',
            'Après « Lecture », éteignez l’écran : le son continue dans les écouteurs. Leurs boutons mettent en pause et changent de mot.',
            'После «Старт» можно выключить экран: звук идёт дальше в наушниках. Кнопки наушников ставят паузу и переключают слова.',
            '点“开始”后可以关屏：耳机里会继续播放。耳机按键可暂停和切换单词。', '시작 후 화면을 꺼도 이어폰에서 소리가 계속 나옵니다. 이어폰 버튼으로 일시정지하고 단어를 넘깁니다.',
            '«शुरू» के बाद स्क्रीन बंद कर सकते हैं: ईयरफ़ोन में आवाज़ चलती रहेगी। उनके बटन रोकते और शब्द बदलते हैं।',
            'Tar éis «Tosaigh» is féidir an scáileán a mhúchadh: leanann an fhuaim sna cluasáin. Cuireann a gcnaipí sos air agus athraíonn siad focail.',
            'Tras «Empezar» puedes apagar la pantalla: el sonido sigue en los auriculares. Sus botones pausan y cambian de palabra.',
            'بعد «ابدأ» يمكنك إطفاء الشاشة: يستمر الصوت في السماعات. أزرارها توقف مؤقتًا وتنتقل بين الكلمات.'),
        glNoTr: L('Голосу для перекладу немає (голос Microsoft тільки для власника), тож у файлі звучать лише слова.',
            'No voice for the translations (Microsoft’s voice is the owner’s only), so the file holds the words alone.',
            'Pas de voix pour les traductions (la voix Microsoft est réservée au propriétaire) : le fichier ne contient que les mots.',
            'Голоса для перевода нет (голос Microsoft только для владельца), поэтому в файле звучат только слова.',
            '没有译文的语音（微软语音仅限所有者），所以文件里只有单词。', '번역 음성이 없어(Microsoft 음성은 소유자 전용) 파일에는 단어만 있습니다.',
            'अनुवाद के लिए आवाज़ नहीं है (Microsoft की आवाज़ केवल मालिक के लिए), इसलिए फ़ाइल में केवल शब्द हैं।',
            'Níl guth ann do na haistriúcháin (guth Microsoft don úinéir amháin), mar sin níl ach na focail sa chomhad.',
            'No hay voz para las traducciones (la voz de Microsoft es solo del propietario), así que el archivo solo tiene las palabras.',
            'لا يوجد صوت للترجمات (صوت مايكروسوفت للمالك فقط)، لذلك يحتوي الملف على الكلمات وحدها.'),
        glNoVoice: L('Голос не відповідає: увімкніть комп’ютер із голосом і спробуйте ще раз.', 'The voice does not answer: turn on the voice computer and try again.',
            'La voix ne répond pas : allumez l’ordinateur à voix et réessayez.', 'Голос не отвечает: включите компьютер с голосом и попробуйте ещё раз.',
            '语音没有响应：请打开语音电脑后重试。', '음성이 응답하지 않습니다. 음성 컴퓨터를 켜고 다시 시도하세요.',
            'आवाज़ जवाब नहीं दे रही: आवाज़ वाला कंप्यूटर चालू करें और फिर कोशिश करें।', 'Níl an guth ag freagairt: cuir ríomhaire an ghutha ar siúl agus bain triail eile as.',
            'La voz no responde: enciende el ordenador de voz e inténtalo de nuevo.', 'الصوت لا يستجيب: شغّل حاسوب الصوت وحاول مرة أخرى.'),
        glSkipped: L('Без голосу пропущено слів: {n}.', 'Words skipped without a voice: {n}.', 'Mots sautés faute de voix : {n}.', 'Пропущено слов без голоса: {n}.',
            '因无语音跳过的单词：{n}。', '음성이 없어 건너뛴 단어: {n}개.', 'आवाज़ न होने से छोड़े गए शब्द: {n}।', 'Focail a fágadh ar lár gan ghuth: {n}.',
            'Palabras omitidas sin voz: {n}.', 'كلمات تم تخطيها دون صوت: {n}.'),
        glNoWords: L('Ще немає ваших слів: перекладайте слова в книзі по одному — вони потраплять сюди.',
            'None of your words yet: translate words in a book one at a time and they will come here.',
            'Pas encore de mots à vous : traduisez des mots d’un livre un par un, ils arriveront ici.',
            'Ваших слов ещё нет: переводите слова в книге по одному — они попадут сюда.', '还没有你的单词：在书里逐个翻译单词，它们就会出现在这里。',
            '아직 내 단어가 없습니다. 책에서 단어를 하나씩 번역하면 여기에 모입니다.', 'अभी आपके शब्द नहीं हैं: किताब में शब्दों का एक-एक करके अनुवाद करें, वे यहाँ आएँगे।',
            'Níl aon fhocal agat fós: aistrigh focail i leabhar ceann ar cheann agus tiocfaidh siad anseo.',
            'Aún no hay palabras tuyas: traduce palabras de un libro una a una y llegarán aquí.', 'لا توجد كلماتك بعد: ترجم كلمات الكتاب واحدة تلو الأخرى وستصل إلى هنا.'),
        stListen: L('Повторення в навушниках (файл)', 'Listen and repeat (file)', 'Révision à l’écoute (fichier)', 'Повторение в наушниках (файл)', '耳机复习（文件）',
            '이어폰 복습 (파일)', 'ईयरफ़ोन में दोहराव (फ़ाइल)', 'Athbhreithniú ar chluasáin (comhad)', 'Repaso con auriculares (archivo)', 'مراجعة بالسماعات (ملف)')
    });

    // Pauses, seconds: before the first item (Bluetooth earphones wake up and eat the first moment), after the translation
    // (time to recall the word), between the word and its repeat, and after the item.
    const LS_GAPS = { lead: 1.0, recall: 1.6, repeat: 0.9, after: 2.0 };
    const LS_SIZES = [20, 40, 60];
    const LS_LANGS = ['fr', 'en'];
    const LS_SIZE_KEY = 'reader_game_listen_size', LS_LANG_KEY = 'reader_game_listen_lang', LS_LOOP_KEY = 'reader_game_listen_loop';
    const LS_AUDIO_URL = new URL('__listen/review-audio', location.href).href, LS_META_URL = new URL('__listen/review-meta', location.href).href;
    const cfg = { speakUrl: () => (typeof LOCAL_SPEECH_URL === 'string' ? LOCAL_SPEECH_URL : '/api/speech') + '/speak',
        healthUrl: () => (typeof LOCAL_SPEECH_URL === 'string' ? LOCAL_SPEECH_URL : '/api/speech') + '/health', parallel: 3, timeoutMs: 25000 };
    const trace = [];
    const say = (what, detail) => { trace.push({ at: Date.now(), what, detail }); if (trace.length > 60) trace.shift(); };

    // ---------- voices ----------------------------------------------------------------------------------------------------
    // Languages the computer's voice speaks, from /health ({ languages: { fr: …, en: … } }); null = it did not say.
    async function serverLanguages() {
        try {
            const r = await fetch(cfg.healthUrl(), { signal: AbortSignal.timeout(4000) });
            if (!r.ok) return null;
            const j = await r.json();
            return j && j.languages && typeof j.languages === 'object' ? new Set(Object.keys(j.languages)) : null;
        } catch (e) { return null; }
    }
    // One spoken clip as encoded bytes, or null. translation: ask for Microsoft's voice (the server honours it for the owner).
    async function fetchClip(text, lang, translation, signal) {
        const body = { text, lang };
        if (translation) body.engine = 'azure';
        for (let attempt = 0; attempt < 2; attempt++) {
            if (signal.aborted) return null;
            try {
                const res = await fetch(cfg.speakUrl(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
                    signal: AbortSignal.any ? AbortSignal.any([signal, AbortSignal.timeout(cfg.timeoutMs)]) : signal });
                if (res.status >= 400 && res.status < 500) return null;   // the server's real «no»
                if (!res.ok || !/audio/.test(res.headers.get('content-type') || '')) continue;
                return { bytes: await res.arrayBuffer(), engine: res.headers.get('x-speech-engine') || 'computer' };
            } catch (e) { if (signal.aborted) return null; }
        }
        return null;
    }
    // Decoded, resampled to `rate`, mono, quiet edges trimmed, peak levelled (Kokoro and Microsoft's voices differ in loudness).
    async function decodeClip(bytes, rate) {
        const ctx = new OfflineAudioContext(1, 1, rate);
        const buf = await ctx.decodeAudioData(bytes.slice(0));
        const n = buf.length, mono = new Float32Array(n);
        for (let ch = 0; ch < buf.numberOfChannels; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < n; i++) mono[i] += d[i] / buf.numberOfChannels; }
        let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(mono[i]));
        if (!peak) return new Float32Array(0);
        const floor = peak * 0.02, keep = Math.round(rate * 0.06);
        let a = 0, b = n - 1;
        while (a < n && Math.abs(mono[a]) < floor) a++;
        while (b > a && Math.abs(mono[b]) < floor) b--;
        const out = mono.slice(Math.max(0, a - keep), Math.min(n, b + keep + 1));
        const gain = 0.89 / peak;
        for (let i = 0; i < out.length; i++) out[i] *= gain;
        return out;
    }

    // ---------- the file: Opus in WebM (WebCodecs), or WAV --------------------------------------------------------------
    async function opusSupported() {
        if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') return false;
        try { return !!(await AudioEncoder.isConfigSupported({ codec: 'opus', sampleRate: 48000, numberOfChannels: 1, bitrate: 32000 })).supported; }
        catch (e) { return false; }
    }
    // Minimal WebM writer: EBML header, Segment { Info, Tracks, Cues, Clusters }. Every size is written as an 8-byte vint and
    // every cue position as an 8-byte uint, so the Cues' own size is known before the clusters' places are.
    const ebmlId = id => { const b = []; for (let v = id; v > 0; v = Math.floor(v / 256)) b.unshift(v & 255); return b; };
    const size8 = n => { const b = [0x01]; for (let i = 6; i >= 0; i--) b.push(Math.floor(n / 2 ** (8 * i)) & 255); return b; };
    const uintN = (v, len) => { const b = []; for (let i = len - 1; i >= 0; i--) b.push(Math.floor(v / 2 ** (8 * i)) & 255); return b; };
    const uint = v => { let len = 1; while (len < 8 && v >= 2 ** (8 * len)) len++; return uintN(v, len); };
    const f64 = v => { const dv = new DataView(new ArrayBuffer(8)); dv.setFloat64(0, v); return [...new Uint8Array(dv.buffer)]; };
    const bytesOf = parts => { let n = 0; for (const p of parts) n += p.length; const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
    const el = (id, ...body) => { const data = bytesOf(body.map(b => b instanceof Uint8Array ? b : Uint8Array.from(b))); return bytesOf([Uint8Array.from(ebmlId(id)), Uint8Array.from(size8(data.length)), data]); };
    const txt = s => [...new TextEncoder().encode(s)];
    function opusHead(preSkip) {
        const b = new Uint8Array(19), dv = new DataView(b.buffer);
        b.set(new TextEncoder().encode('OpusHead')); b[8] = 1; b[9] = 1; dv.setUint16(10, preSkip, true); dv.setUint32(12, 48000, true);
        return b;
    }
    function webm(chunks, head, durationMs) {
        const preSkip = new DataView(head.buffer, head.byteOffset).getUint16(10, true);
        const clusters = [];   // groups of chunks, about 5 s each
        for (const ch of chunks) {
            const ms = Math.round(ch.timestamp / 1000);
            const last = clusters[clusters.length - 1];
            if (!last || ms - last.ms >= 5000) clusters.push({ ms, chunks: [ch] }); else last.chunks.push(ch);
        }
        const clusterBytes = clusters.map(c => el(0x1F43B675, el(0xE7, uint(c.ms)), ...c.chunks.map(ch => {
            const rel = Math.round(ch.timestamp / 1000) - c.ms;
            return el(0xA3, [0x81, (rel >> 8) & 255, rel & 255, 0x80], ch.data);
        })));
        const info = el(0x1549A966, el(0x2AD7B1, uint(1000000)), el(0x4489, f64(durationMs)), el(0x4D80, txt('ai-ebook-reader')), el(0x5741, txt('ai-ebook-reader')));
        const tracks = el(0x1654AE6B, el(0xAE, el(0xD7, [1]), el(0x73C5, [1]), el(0x83, [2]), el(0x86, txt('A_OPUS')),
            el(0x56AA, uint(Math.round(preSkip / 48000 * 1e9))), el(0x56BB, uint(80000000)), el(0x63A2, head),
            el(0xE1, el(0xB5, f64(48000)), el(0x9F, [1]))));
        const cuesFor = positions => el(0x1C53BB6B, ...clusters.map((c, i) => el(0xBB, el(0xB3, uintN(c.ms, 8)), el(0xB7, el(0xF7, [1]), el(0xF1, uintN(positions[i], 8))))));
        const cuesSize = cuesFor(clusters.map(() => 0)).length;
        const positions = []; let pos = info.length + tracks.length + cuesSize;
        for (const c of clusterBytes) { positions.push(pos); pos += c.length; }
        const segment = el(0x18538067, info, tracks, cuesFor(positions), ...clusterBytes);
        const header = el(0x1A45DFA3, el(0x4286, [1]), el(0x42F7, [1]), el(0x42F2, [4]), el(0x42F3, [8]), el(0x4282, txt('webm')), el(0x4287, [4]), el(0x4285, [2]));
        return new Blob([header, segment], { type: 'audio/webm; codecs=opus' });
    }
    // Writes the timeline's samples one item at a time (nothing holds the whole file as raw samples).
    function makeWriter(opus) {
        const rate = opus ? 48000 : 16000;
        let frames = 0;
        if (!opus) {
            const parts = [];
            return { rate, frames: () => frames,
                push(samples) { const pcm = new Int16Array(samples.length); for (let i = 0; i < samples.length; i++) pcm[i] = Math.max(-1, Math.min(1, samples[i])) * 32767; parts.push(pcm); frames += samples.length; },
                async finish() {
                    const h = new DataView(new ArrayBuffer(44)), s = (o, t) => { for (let i = 0; i < t.length; i++) h.setUint8(o + i, t.charCodeAt(i)); };
                    s(0, 'RIFF'); h.setUint32(4, 36 + frames * 2, true); s(8, 'WAVE'); s(12, 'fmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true);
                    h.setUint32(24, rate, true); h.setUint32(28, rate * 2, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true); s(36, 'data'); h.setUint32(40, frames * 2, true);
                    return new Blob([h.buffer, ...parts], { type: 'audio/wav' });
                } };
        }
        const chunks = []; let head = null, failed = null;
        const enc = new AudioEncoder({
            output: (chunk, meta) => {
                const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data);
                chunks.push({ timestamp: chunk.timestamp, data });
                const d = meta && meta.decoderConfig && meta.decoderConfig.description;
                if (d && !head) { const b = new Uint8Array(ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d); if (b.length >= 19 && new TextDecoder().decode(b.slice(0, 8)) === 'OpusHead') head = b; }
            },
            error: e => { failed = e; }
        });
        enc.configure({ codec: 'opus', sampleRate: 48000, numberOfChannels: 1, bitrate: 32000 });
        return { rate, frames: () => frames,
            push(samples) {
                for (let o = 0; o < samples.length; o += 48000) {   // one second per AudioData
                    const part = samples.subarray(o, Math.min(samples.length, o + 48000));
                    const ad = new AudioData({ format: 'f32', sampleRate: 48000, numberOfFrames: part.length, numberOfChannels: 1, timestamp: Math.round(frames / 48 * 1000), data: part });
                    enc.encode(ad); ad.close(); frames += part.length;
                }
            },
            async finish() {
                await enc.flush(); enc.close();
                if (failed) throw failed;
                return webm(chunks, head || opusHead(312), frames / 48);
            } };
    }

    // ---------- making the file -------------------------------------------------------------------------------------------
    let building = null;   // { abort: AbortController } while a file is being made
    async function buildFile(lang, count, onProgress) {
        const words = (typeof window.readerGameWords === 'function' ? await window.readerGameWords(lang, count) : []).slice(0, count);
        if (!words.length) return { error: 'noWords' };
        const ctl = new AbortController(); building = { abort: ctl };
        try {
            const langs = await serverLanguages();
            const tgt = words[0].tgt;
            say('build', { lang, count: words.length, tgt, serverLangs: langs ? [...langs] : null });
            // A clip per item and per voice: [translation, word]. Fetched a few at a time, in order of the list.
            const clips = new Array(words.length);
            let next = 0, done = 0, trVoice = false;
            const work = async () => {
                while (next < words.length && !ctl.signal.aborted) {
                    const i = next++, w = words[i];
                    const [tr, word] = await Promise.all([fetchClip(w.tr, w.tgt, true, ctl.signal), fetchClip(w.word, w.src, false, ctl.signal)]);
                    // A translation voice that is not Microsoft's counts only when the computer says it speaks that language.
                    const trOk = tr && (tr.engine === 'azure' || (langs && langs.has(String(w.tgt).slice(0, 2))));
                    if (trOk) trVoice = true;
                    clips[i] = { tr: trOk ? tr.bytes : null, word: word ? word.bytes : null };
                    onProgress(++done, words.length);
                }
            };
            await Promise.all(Array.from({ length: cfg.parallel }, work));
            if (ctl.signal.aborted) return { error: 'cancelled' };
            onProgress(-1, words.length);
            const opus = await opusSupported();
            const out = makeWriter(opus), rate = out.rate;
            const silence = s => new Float32Array(Math.round(s * rate));
            out.push(silence(LS_GAPS.lead));
            const items = []; let skipped = 0;
            for (let i = 0; i < words.length; i++) {
                const c = clips[i];
                let wordPcm = null, trPcm = null;
                try { wordPcm = c && c.word ? await decodeClip(c.word, rate) : null; } catch (e) { wordPcm = null; }
                if (!wordPcm || !wordPcm.length) { skipped++; continue; }
                try { trPcm = trVoice && c.tr ? await decodeClip(c.tr, rate) : null; } catch (e) { trPcm = null; }
                items.push({ word: words[i].word, tr: words[i].tr, t: out.frames() / rate });
                if (trPcm && trPcm.length) { out.push(trPcm); out.push(silence(LS_GAPS.recall)); }
                out.push(wordPcm); out.push(silence(LS_GAPS.repeat)); out.push(wordPcm); out.push(silence(LS_GAPS.after));
            }
            if (!items.length) { await out.finish().catch(() => {}); return { error: 'noVoice' }; }
            const blob = await out.finish();
            const meta = { v: 1, lang, tgt, items, skipped, trVoice, duration: out.frames() / rate, bytes: blob.size, type: blob.type, at: Date.now(), opus };
            const cache = await caches.open(LISTEN_CACHE);
            await cache.put(LS_AUDIO_URL, new Response(blob, { headers: { 'content-type': blob.type, 'content-length': String(blob.size) } }));
            await cache.put(LS_META_URL, new Response(JSON.stringify(meta), { headers: { 'content-type': 'application/json' } }));
            say('built', { items: items.length, skipped, bytes: blob.size, duration: Math.round(meta.duration), opus, trVoice });
            return { meta, blob };
        } finally { building = null; }
    }
    async function loadFile() {
        if (typeof caches !== 'object') return null;
        try {
            const cache = await caches.open(LISTEN_CACHE);
            const [a, m] = await Promise.all([cache.match(LS_AUDIO_URL), cache.match(LS_META_URL)]);
            if (!a || !m) return null;
            return { meta: await m.json(), blob: await a.blob() };
        } catch (e) { return null; }
    }
    async function deleteFile() { if (typeof caches === 'object') await caches.delete(LISTEN_CACHE).catch(() => false); }
    window.listenReviewForget = deleteFile;   // «Пам'ять на пристрої» (js/storage-usage.js)

    // ---------- the game window ---------------------------------------------------------------------------------------------
    const fmt = s => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
    const sizeText = b => (typeof storageSize === 'function' ? storageSize(b) : (b / 1048576).toFixed(1) + ' MB');
    let current = null;   // the open window's state (window.__listen)
    function startListen(body) {
        const st = { body, audio: null, url: null, file: null, idx: -1, stopped: false };
        current = st;
        const lang0 = LS_LANGS.includes(readStored(LS_LANG_KEY)) ? readStored(LS_LANG_KEY) : 'fr';
        const size0 = LS_SIZES.includes(Number(readStored(LS_SIZE_KEY))) ? Number(readStored(LS_SIZE_KEY)) : 40;
        body.innerHTML = `<div class="gl-wrap">
            <div class="gl-opts"><div class="gp-seg gl-langs" role="radiogroup"></div><div class="gp-seg gl-sizes" role="radiogroup"></div></div>
            <p class="gl-info" role="status"></p>
            <div class="gl-player" hidden>
              <div class="gl-now"><div class="gl-now-tr"></div><div class="gl-now-word"></div></div>
              <input class="gl-seek" type="range" min="0" max="1000" value="0">
              <div class="gl-time"><span class="gl-pos">0:00</span><span class="gl-dur">0:00</span></div>
              <div class="gl-ctrls"><button type="button" class="gl-prev btn-ghost">‹</button><button type="button" class="gl-play btn-primary"></button><button type="button" class="gl-next btn-ghost">›</button></div>
              <label class="gl-loop"><input type="checkbox"> <span></span></label>
              <p class="gl-hint"></p>
            </div>
            <p class="gl-note"></p>
            <div class="gl-actions"><button type="button" class="gl-build btn-primary"></button><button type="button" class="gl-del btn-ghost" hidden></button></div>
          </div>`;
        const $ = s => body.querySelector(s);
        const segButtons = (box, values, label, current0, key) => {
            for (const v of values) {
                const b = document.createElement('button'); b.type = 'button'; b.className = 'gl-opt'; b.dataset.v = String(v);
                b.setAttribute('role', 'radio'); b.textContent = label(v); b.setAttribute('aria-checked', String(v === current0));
                b.addEventListener('click', () => { box.querySelectorAll('.gl-opt').forEach(x => x.setAttribute('aria-checked', String(x === b))); try { localStorage.setItem(key, String(v)); } catch (e) {} });
                box.append(b);
            }
        };
        segButtons($('.gl-langs'), LS_LANGS, v => t(v === 'fr' ? 'gpFrench' : 'gpEnglish'), lang0, LS_LANG_KEY);
        segButtons($('.gl-sizes'), LS_SIZES, v => `${v} ${t('glWords').toLocaleLowerCase()}`, size0, LS_SIZE_KEY);
        $('.gl-langs').setAttribute('aria-label', t('gpLang')); $('.gl-sizes').setAttribute('aria-label', t('glWords'));
        const picked = sel => body.querySelector(`${sel} .gl-opt[aria-checked="true"]`).dataset.v;
        $('.gl-loop span').textContent = t('glLoop');
        $('.gl-loop input').checked = readStored(LS_LOOP_KEY) !== '0';
        $('.gl-loop input').addEventListener('change', e => { try { localStorage.setItem(LS_LOOP_KEY, e.target.checked ? '1' : '0'); } catch (err) {} if (st.audio) st.audio.loop = e.target.checked; });
        $('.gl-hint').textContent = t('glHint');
        $('.gl-prev').setAttribute('aria-label', t('glPrev')); $('.gl-next').setAttribute('aria-label', t('glNext'));

        const items = () => (st.file && st.file.meta.items) || [];
        const indexAt = time => { const it = items(); let i = -1; while (i + 1 < it.length && it[i + 1].t <= time + 0.05) i++; return Math.max(0, i); };
        function paintPlay() { const playing = st.audio && !st.audio.paused; $('.gl-play').textContent = playing ? '⏸ ' + t('glPause') : '▶ ' + t('glStart'); }
        function showWord(force) {
            const a = st.audio; if (!a) return;
            const i = indexAt(a.currentTime), it = items()[i];
            // Поки палець тягне повзунок, його значення не переписується з плеєра: перемотка ще не завершилась, і повзунок смикався б назад.
            if (a.duration) { if (!st.seekDrag) $('.gl-seek').value = String(Math.round(a.currentTime / a.duration * 1000)); $('.gl-pos').textContent = fmt(a.currentTime); }
            if (!it || (i === st.idx && !force)) return;
            st.idx = i;
            $('.gl-now-tr').textContent = it.tr; $('.gl-now-word').textContent = it.word;
            if ('mediaSession' in navigator && typeof MediaMetadata === 'function') {
                try { navigator.mediaSession.metadata = new MediaMetadata({ title: `${it.word} — ${it.tr}`, artist: t('gListen'), album: `${i + 1} / ${items().length}`,
                    artwork: [{ src: new URL('icons/icon-192.png', location.href).href, sizes: '192x192', type: 'image/png' }] }); } catch (e) {}
            }
        }
        const jump = d => { const a = st.audio; if (!a) return; const it = items(); const i = Math.min(it.length - 1, Math.max(0, indexAt(a.currentTime) + d)); if (it[i]) { a.currentTime = it[i].t; showWord(true); } };
        function mediaSession(on) {
            if (!('mediaSession' in navigator)) return;
            const ms = navigator.mediaSession;
            const set = (action, fn) => { try { ms.setActionHandler(action, on ? fn : null); } catch (e) {} };
            set('play', () => st.audio && st.audio.play());
            set('pause', () => st.audio && st.audio.pause());
            set('stop', () => st.audio && st.audio.pause());
            set('previoustrack', () => jump(-1));
            set('nexttrack', () => jump(1));
            set('seekbackward', () => jump(-1));
            set('seekforward', () => jump(1));
            if (!on) { try { ms.metadata = null; ms.playbackState = 'none'; } catch (e) {} }
        }
        function dropAudio() {
            if (st.audio) { try { st.audio.pause(); } catch (e) {} st.audio.removeAttribute('src'); st.audio.remove(); st.audio = null; }
            if (st.url) { URL.revokeObjectURL(st.url); st.url = null; }
            mediaSession(false);
        }
        function showFile(file, note = '') {
            dropAudio();
            st.file = file; st.idx = -1;
            const has = !!file;
            $('.gl-player').hidden = !has; $('.gl-del').hidden = !has;
            $('.gl-build').textContent = t(has ? 'glRebuild' : 'glBuild');
            $('.gl-del').textContent = t('glDelete');
            const notes = [];
            if (note) notes.push(note);
            if (has && !file.meta.trVoice) notes.push(t('glNoTr'));
            if (has && file.meta.skipped) notes.push(t('glSkipped').replace('{n}', file.meta.skipped));
            $('.gl-note').textContent = notes.join(' ');
            if (!has) { $('.gl-info').textContent = t('glNone'); return; }
            $('.gl-info').textContent = t('glReady').replace('{n}', file.meta.items.length).replace('{time}', fmt(file.meta.duration)).replace('{size}', sizeText(file.meta.bytes));
            const a = document.createElement('audio');
            a.preload = 'auto'; a.className = 'gl-audio'; a.loop = $('.gl-loop input').checked;
            st.url = URL.createObjectURL(file.blob); a.src = st.url;
            a.addEventListener('timeupdate', () => showWord(false));
            a.addEventListener('loadedmetadata', () => { $('.gl-dur').textContent = fmt(isFinite(a.duration) ? a.duration : file.meta.duration); });
            a.addEventListener('play', () => { paintPlay(); mediaSession(true); try { navigator.mediaSession.playbackState = 'playing'; } catch (e) {} showWord(true); });
            a.addEventListener('pause', () => { paintPlay(); try { navigator.mediaSession.playbackState = 'paused'; } catch (e) {} });
            a.addEventListener('ended', paintPlay);
            body.querySelector('.gl-wrap').append(a);
            st.audio = a;
            $('.gl-dur').textContent = fmt(file.meta.duration);
            const first = file.meta.items[0];
            $('.gl-now-tr').textContent = first ? first.tr : ''; $('.gl-now-word').textContent = first ? first.word : '';
            paintPlay();
        }
        $('.gl-play').addEventListener('click', () => { const a = st.audio; if (!a) return; if (a.paused) a.play().catch(e => say('play failed', String(e && e.name))); else a.pause(); });
        $('.gl-prev').addEventListener('click', () => jump(-1));
        $('.gl-next').addEventListener('click', () => jump(1));
        $('.gl-seek').addEventListener('pointerdown', () => { st.seekDrag = true; });
        for (const ev of ['pointerup', 'pointercancel', 'change']) $('.gl-seek').addEventListener(ev, () => { st.seekDrag = false; });
        $('.gl-seek').addEventListener('input', e => { const a = st.audio; if (a && a.duration) { a.currentTime = Number(e.target.value) / 1000 * a.duration; showWord(true); } });
        $('.gl-del').addEventListener('click', async () => { await deleteFile(); showFile(null); });
        $('.gl-build').addEventListener('click', async () => {
            if (building) { building.abort.abort(); return; }
            const btn = $('.gl-build');
            const keep = st.file;
            dropAudio(); $('.gl-player').hidden = true; $('.gl-note').textContent = '';
            btn.textContent = t('glCancel'); body.dataset.state = 'building';
            let res;
            try {
                res = await buildFile(picked('.gl-langs'), Number(picked('.gl-sizes')), (n, total) => {
                    if (st.stopped) return;
                    $('.gl-info').textContent = n < 0 ? t('glJoining') : t('glProgress').replace('{n}', n).replace('{total}', total);
                });
            } catch (e) { say('build failed', String(e && (e.message || e))); res = { error: 'noVoice' }; }
            body.dataset.state = '';
            if (st.stopped) return;
            // a failed or cancelled build keeps the file there was
            if (res.error) showFile(keep, res.error === 'cancelled' ? '' : t(res.error === 'noWords' ? 'glNoWords' : 'glNoVoice'));
            else showFile(res);
        });
        showFile(null);
        $('.gl-info').textContent = '…';
        loadFile().then(f => { if (!st.stopped && !building) showFile(f); });
        return { stop() { st.stopped = true; if (building) building.abort.abort(); dropAudio(); if (current === st) current = null; } };
    }

    registerReaderGame({ id: 'listen', icon: 'i-headphones', chip: '#0e9488', title: 'gListen', desc: 'gListenDesc', start: startListen });
    window.__listen = {
        cfg, gaps: LS_GAPS, trace: () => trace.slice(), load: loadFile, remove: deleteFile, opusSupported, webm,
        state: () => current && { hasFile: !!current.file, items: current.file ? current.file.meta.items.length : 0, meta: current.file && current.file.meta,
            playing: !!(current.audio && !current.audio.paused), idx: current.idx, building: !!building }
    };
})();
