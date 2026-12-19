// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// «Мій переклад» -- the owner's own translation setup (owner, 2026-12-18: «Crusoe і Gemini … особисто керую тільки я ними»).
// For the owner only: the site's Crusoe and Gemini keys answer the owner alone (functions/api/ai.js OWNER_ONLY), and this block in
// «Від розробника» is built only after the server has confirmed the owner (/api/usage answers 200; js/developer.js devUsageLoad).
// Everyone else keeps exactly what they had: no block, no setting read, OpenAI as before.
// - Words, phrases and sentences: the owner's order of Crusoe, Gemini (Flash-Lite) and OpenAI; each next one only when the ones before
//   gave no usable answer (js/ai-client.js translationProviders, js/translation.js).
// - OpenAI's model for those taps: GPT-5.4 or GPT-5.2 (js/ai-client.js callOpenAI; 5.2 refused -> 5.4).
// - The whole page (js/page-translate.js ptProviders): the strong models only, the owner's pick first (Gemini 4 Hydrogen by default,
//   in the background), then GPT-5.4 (or Gemini when GPT-5.4 is picked). A page's translation is kept and read again and again
//   (owner, 2026-12-18: «якщо зберегти кешований переклад, а він … не найліпший, то це створить незручність»), so Crusoe
//   (gpt-oss-120b) and Gemini Flash-Lite never translate pages: they are for taps only.
// Kept on this device only (localStorage), never sent anywhere.
const OWNER_TR_KEY = 'reader_owner_tr';
const OWNER_TR_PROVIDERS = ['crusoe', 'gemini', 'openai'];
const OWNER_TR_OPENAI = ['gpt-5.4', 'gpt-5.2'];
// The models for whole pages, as the menu lists them (owner, 2026-12-19: «на вибір … джпт 5, гідроген, флаш»). After the pick the others
// stand by in OWNER_TR_PAGE_BACKUP order, the cheaper first: GPT-5.4 (free daily pool), Gemini 3.6 Flash, Gemini 4 Hydrogen.
// 2026-12-19 later: «для мене додати їх усі для вибору» -- GPT-5.6 Luna, GPT-5.6 Terra (the free mini pool) and GPT-6 Luna (the big one) too.
// Backups: the free mini pool first, then the big pool, then Gemini (paid), the cheaper first.
const OWNER_TR_PAGE = ['openai', 'openai-luna', 'openai-terra', 'openai-6luna', 'gemini', 'gemini-flash'];
const OWNER_TR_PAGE_BACKUP = ['openai-terra', 'openai-luna', 'openai', 'openai-6luna', 'gemini-flash', 'gemini'];
const OWNER_TR_DEFAULT = { order: ['crusoe', 'gemini', 'openai'], openai: 'gpt-5.4', page: 'gemini' };
const OWNER_TR_NAMES = { crusoe: '🚀 Crusoe', gemini: '✨ Gemini', openai: '🧠 OpenAI' };
// The same marks stand beside each answer (js/translation.js markOf) and on the page button (js/page-translate.js).
const OWNER_TR_MODEL_NAMES = { 'gpt-5.4': '🧠 GPT-5.4', 'gpt-5.2': '💡 GPT-5.2' };
const OWNER_TR_PAGE_NAMES = { openai: '🧠 GPT-5.4', 'openai-luna': '🧠 GPT-5.6 Luna', 'openai-terra': '🧠 GPT-5.6 Terra', 'openai-6luna': '🧠 GPT-6 Luna',
    gemini: '✨ Gemini 4 Hydrogen', 'gemini-flash': '✨ Gemini 3.6 Flash' };
let ownerTrRefused = new Set();   // OpenAI models refused this session (js/ai-client.js callOpenAI)

Object.assign(I18N, {
    otrTitle: { uk: '🔀 Мій переклад', en: '🔀 My translation', es: '🔀 Mi traducción', ar: '🔀 ترجمتي' },
    otrNote: { uk: 'Лише для вас: інші користувачі цього не бачать і перекладають через OpenAI, як і раніше. Зберігається одразу на цьому пристрої.',
        en: 'For you only: other users do not see this and keep translating with OpenAI. Saved at once on this device.',
        es: 'Solo para usted: los demás usuarios no lo ven y siguen traduciendo con OpenAI. Se guarda al instante en este dispositivo.',
        ar: 'لك وحدك: لا يراه المستخدمون الآخرون ويواصلون الترجمة عبر OpenAI. يُحفظ فورًا على هذا الجهاز.' },
    otrFirst: { uk: 'Слова й речення: спершу', en: 'Words and sentences: first', es: 'Palabras y frases: primero', ar: 'الكلمات والجمل: أولًا' },
    otrSecond: { uk: 'Якщо не відповів — далі', en: 'If it fails, then', es: 'Si falla, después', ar: 'إن لم يُجب، فبعده' },
    otrThird: { uk: 'Останнім: {name}', en: 'Last: {name}', es: 'Al final: {name}', ar: 'في الأخير: {name}' },
    otrOpenai: { uk: 'Модель OpenAI для слів і речень', en: 'OpenAI model for words and sentences', es: 'Modelo de OpenAI para palabras y frases', ar: 'نموذج OpenAI للكلمات والجمل' },
    otrPage: { uk: 'Переклад сторінки (у фоні)', en: 'Page translation (in the background)', es: 'Traducción de la página (en segundo plano)', ar: 'ترجمة الصفحة (في الخلفية)' },
    otrNoKey: { uk: 'немає ключа', en: 'no key', es: 'sin clave', ar: 'لا يوجد مفتاح' }
});

function ownerTrSettings() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(OWNER_TR_KEY) || 'null'); } catch (e) { saved = null; }
    // Only the three known fields are read from storage, nothing else it may hold.
    const from = saved && typeof saved === 'object' ? saved : {};
    const s = { order: from.order, openai: from.openai, page: from.page };
    // A damaged or old value falls back to the default, and the order always holds each provider exactly once.
    const order = Array.isArray(s.order) && s.order.length ? s.order.filter((p, i, a) => OWNER_TR_PROVIDERS.includes(p) && a.indexOf(p) === i) : [];
    s.order = order.concat(OWNER_TR_PROVIDERS.filter(p => !order.includes(p)));
    if (!OWNER_TR_OPENAI.includes(s.openai)) s.openai = OWNER_TR_DEFAULT.openai;
    // A page pick that is not a strong model (Crusoe, saved by an earlier version) goes back to Gemini 4 Hydrogen.
    if (!OWNER_TR_PAGE.includes(s.page)) s.page = OWNER_TR_DEFAULT.page;
    return s;
}
function ownerTrSave(change) {
    const cur = ownerTrSettings();
    const s = { order: change.order || cur.order, openai: change.openai || cur.openai, page: change.page || cur.page };
    try { localStorage.setItem(OWNER_TR_KEY, JSON.stringify(s)); } catch (e) { /* private mode: this session only */ }
    return ownerTrSettings();
}
// The owner's device: the site offered it one of its owner-only keys (js/ai-client.js sharedAiOwner). Nobody else gets anything here.
function ownerTrActive() { return typeof sharedAiOwner !== 'undefined' && sharedAiOwner === true; }

// The taps' providers in the owner's order, those with a usable key; null for anyone else (the usual routing).
function ownerTrTapProviders() {
    if (!ownerTrActive()) return null;
    // Only Crusoe, Gemini and OpenAI: the owner has no OpenRouter account, and Groq's limit runs out too fast to count on.
    const list = ownerTrSettings().order.filter(p => aiEffectiveKey(p));
    return list.length ? list : null;
}
// OpenAI's model for a tap when the owner picked another one; null = the usual model.
function ownerTrOpenaiModel(task) {
    if (task !== 'translation' || !ownerTrActive()) return null;
    const m = ownerTrSettings().openai;
    return m !== OPENAI_MODEL && !ownerTrRefused.has(m) ? m : null;
}
function ownerTrOpenaiRefused(model) { ownerTrRefused.add(model); }
// The strong models that can translate a whole page now, the owner's pick first; null for anyone else (OpenAI as usual).
// OpenAI only while it answers with GPT-5.4: pages never go to a smaller model (js/ai-client.js openaiModel).
function ownerTrPageUsable(p) { return p === 'openai' ? !!aiEffectiveKey('openai') && openaiModel() === OPENAI_MODEL : !!aiEffectiveKey(/^openai-/.test(p) ? 'openai' : p === 'gemini-flash' ? 'gemini' : p); }
function ownerTrPageProviders() {
    if (!ownerTrActive()) return null;
    const pick = ownerTrSettings().page;
    return [pick, ...OWNER_TR_PAGE_BACKUP.filter(p => p !== pick)].filter(ownerTrPageUsable);
}

// ---- the block in «Від розробника» (js/developer.js): built only when the server confirmed the owner, removed otherwise ----
function ownerTrLabel(p) { return OWNER_TR_NAMES[p] + (aiEffectiveKey(p) ? '' : ' (' + t('otrNoKey') + ')'); }
function ownerTrSelect(cls, values, label, current) {
    const wrap = document.createElement('label'), cap = document.createElement('span'), sel = document.createElement('select');
    wrap.className = 'otr-row'; cap.textContent = label; sel.className = cls;
    for (const [value, text] of values) { const o = document.createElement('option'); o.value = value; o.textContent = text; sel.appendChild(o); }
    sel.value = current;
    wrap.append(cap, sel);
    return wrap;
}
function ownerTrFill(box) {
    const s = ownerTrSettings();
    box.replaceChildren();
    const title = document.createElement('p'), note = document.createElement('p'), third = document.createElement('p');
    title.className = 'otr-title'; title.textContent = t('otrTitle');
    note.className = 'otr-note'; note.textContent = t('otrNote');
    const [first, second, last] = s.order;
    third.className = 'otr-third'; third.textContent = t('otrThird').replace('{name}', ownerTrLabel(last));
    const all = OWNER_TR_PROVIDERS.map(p => [p, ownerTrLabel(p)]);
    const firstSel = ownerTrSelect('otr-first', all, t('otrFirst'), first);
    const secondSel = ownerTrSelect('otr-second', all.filter(([p]) => p !== first), t('otrSecond'), second);
    const openaiSel = ownerTrSelect('otr-openai', OWNER_TR_OPENAI.map(m => [m, OWNER_TR_MODEL_NAMES[m]]), t('otrOpenai'), s.openai);
    const pageSel = ownerTrSelect('otr-page', OWNER_TR_PAGE.map(p => [p, OWNER_TR_PAGE_NAMES[p] + (ownerTrPageUsable(p) ? '' : ' (' + t('otrNoKey') + ')')]), t('otrPage'), s.page);
    box.append(title, note, firstSel, secondSel, third, openaiSel, pageSel);
    firstSel.querySelector('select').onchange = e => {
        const p = e.target.value, rest = s.order.filter(x => x !== p);
        ownerTrSave({ order: [p, ...rest] }); ownerTrFill(box);
    };
    secondSel.querySelector('select').onchange = e => {
        const p = e.target.value;
        ownerTrSave({ order: [first, p, ...OWNER_TR_PROVIDERS.filter(x => x !== first && x !== p)] }); ownerTrFill(box);
    };
    openaiSel.querySelector('select').onchange = e => { ownerTrRefused.delete(e.target.value); ownerTrSave({ openai: e.target.value }); };
    pageSel.querySelector('select').onchange = e => { ownerTrSave({ page: e.target.value }); };
}
// show: the server has just confirmed the owner. Anything else leaves no trace of the block in the page.
function ownerTrMount(dialog, show) {
    let box = dialog.querySelector('.owner-tr');
    if (!show) { if (box) box.remove(); return; }
    if (!box) {
        box = document.createElement('div');
        box.className = 'owner-tr';
        const usage = dialog.querySelector('.dev-usage');
        usage ? usage.after(box) : dialog.querySelector('.dev-body').prepend(box);
    }
    // The site's keys are asked again first: right after the owner's sign-in this device does not know Crusoe and Gemini yet.
    loadSharedAiProviders().finally(() => { if (box.isConnected) ownerTrFill(box); });
    ownerTrFill(box);
}
// The owner signed in or out in «Від розробника»: the site's keys for this device change with it.
registerOwnerTranslation({ tapProviders: ownerTrTapProviders, openaiModel: ownerTrOpenaiModel, openaiRefused: ownerTrOpenaiRefused });
window.addEventListener('reader-owner-changed', () => { if (typeof loadSharedAiProviders === 'function') loadSharedAiProviders(); });
