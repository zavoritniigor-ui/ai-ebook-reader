// Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
// Copying, modification, distribution or commercial use without written permission is prohibited.
// The owner sign-in page of the reading proxy (functions/_library_session.js ownerGatePage): library pages behind the
// library's sign-in (*.banq.qc.ca) open through the proxy only on the owner's devices.
// The owner's cookie is SameSite=Strict: a link from the app (another site) arrives without it, so the page first asks
// the server from here (same site, the cookie goes) and, when this device is the owner's already, simply goes on.
(() => {
    const form = document.getElementById('f'), input = document.getElementById('k'), msg = document.getElementById('m');
    if (!form) return;
    const back = form.dataset.back || '/';
    const go = () => { if (back.startsWith('/p/')) location.replace(back); };
    const say = text => { msg.textContent = text; msg.hidden = false; };
    fetch('/api/owner', { cache: 'no-store' }).then(r => r.json()).then(d => { if (d && d.owner === true) go(); }).catch(() => {});
    form.addEventListener('submit', async e => {
        e.preventDefault();
        const key = input.value;
        input.value = '';
        try {
            const r = await fetch('/api/owner', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'login', key }) });
            if (r.status === 200) return go();
            say(r.status === 403 ? 'Пароль не підходить.' : r.status === 503 ? 'На сервері не задано пароль власника.' : 'Не вдалося увійти. Спробуйте ще раз.');
        } catch (err) { say('Немає зв’язку з сервером.'); }
    });
})();
