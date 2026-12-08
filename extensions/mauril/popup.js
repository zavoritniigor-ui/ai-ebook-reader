// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
/* extensions/mauril/popup.js — the extension's button (owner, 2026-12-07: the panel on any site, not only Mauril).
 * «Перекладати на цій сторінці»: the panel on this tab now (activeTab: no standing access to the site).
 * «Завжди на цьому сайті»: the browser's own prompt asks for this site; once granted, background.js puts the panel on
 * its pages by itself. «Більше не вмикати» and ✕ in the list give the access back.
 */
const api = globalThis.browser || globalThis.chrome;
const $ = id => document.getElementById(id);
const ask = msg => api.runtime.sendMessage(msg);
const BUILT_IN = /^https:\/\/(app\.mauril\.ca|([a-z0-9-]+\.)*banq\.qc\.ca)$/;   // the manifest's own sites
let tabId = null, origin = '', sites = [];

// The tab the button was pressed for. On a computer the popup has no tab of its own; Firefox on Android shows it in
// a tab, so the page meant is the one used just before it.
async function targetTab() {
    const own = api.tabs.getCurrent ? await api.tabs.getCurrent() : null;
    if (!own) return (await api.tabs.query({ active: true, currentWindow: true }))[0];
    const tabs = (await api.tabs.query({})).filter(t => t.id !== own.id);
    return tabs.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))[0];
}
const pattern = o => o + '/*';
const note = (text, err = false) => { $('note').textContent = text; $('note').hidden = !text; $('note').classList.toggle('err', err); };

function renderList() {
    $('list').replaceChildren();
    for (const site of sites) {
        const li = document.createElement('li');
        const name = document.createElement('span'); name.textContent = site.replace(/^https?:\/\//, '').replace(/\/\*$/, '');
        const x = document.createElement('button'); x.type = 'button'; x.textContent = '✕'; x.title = 'Більше не вмикати тут';
        x.addEventListener('click', () => forget(site));
        li.append(name, x); $('list').append(li);
    }
    $('list-box').hidden = !sites.length;
}
function render(on) {
    const web = /^https?:\/\//.test(origin);
    const always = sites.includes(pattern(origin)) || BUILT_IN.test(origin);
    $('site').textContent = web ? origin.replace(/^https?:\/\//, '') : 'Ця сторінка';
    $('once').hidden = !web || on;
    $('always').hidden = !web || always;
    $('forget').hidden = !web || !sites.includes(pattern(origin));
    if (on) note(BUILT_IN.test(origin) ? 'На цьому сайті переклад увімкнений завжди.' : 'Переклад увімкнений: торкніться слова на сторінці.');
    renderList();
}

async function refresh() {
    sites = ((await ask({ pp: 'sites' })) || {}).sites || [];
    const r = await ask({ pp: 'probe', tabId });
    if (!r || r.error) throw new Error(r && r.error || 'no answer');
    origin = r.origin || '';
    render(!!r.on);
}
async function enableNow() {
    const r = await ask({ pp: 'enable', tabId });
    if (!r || !r.ok) throw new Error(r && r.error || 'no answer');
}
async function forget(site) {
    await api.permissions.remove({ origins: [site] });
    await refresh().catch(() => { sites = sites.filter(s => s !== site); renderList(); });
}

$('once').addEventListener('click', async () => {
    try { await enableNow(); await refresh(); } catch (e) { note('Не вдалося ввімкнути переклад на цій сторінці.', true); }
});
$('always').addEventListener('click', () => {
    // Called at once, inside the click: the browser shows its prompt only for a person's own press.
    api.permissions.request({ origins: [pattern(origin)] }).then(async granted => {
        if (!granted) { note('Доступ до сайту не дано: можна вмикати кнопкою щоразу.', true); return; }
        await enableNow().catch(() => {});
        await refresh();
        note('Тепер переклад вмикається на цьому сайті сам.');
    }, () => note('Браузер не дав дозволу на цей сайт.', true));
});
$('forget').addEventListener('click', () => forget(pattern(origin)).then(() => note('На цьому сайті більше не вмикається сам.')));

(async () => {
    try {
        const tab = await targetTab();
        tabId = tab && tab.id;
        if (!Number.isInteger(tabId)) throw new Error('no tab');
        await refresh();
    } catch (e) {
        $('site').textContent = 'Ця сторінка';
        note('Тут браузер не дозволяє розширенням працювати (службові сторінки, магазин розширень).', true);
        sites = ((await ask({ pp: 'sites' }).catch(() => null)) || {}).sites || [];
        renderList();
    }
})();
