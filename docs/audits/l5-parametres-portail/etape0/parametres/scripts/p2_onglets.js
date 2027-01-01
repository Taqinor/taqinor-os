// Parcours 2 : tous les onglets de /parametres (directeur, responsable), adresse et mode d'enregistrement.
const { session, settle, measure, fs, path, DIR } = require('./lib');
(async () => {
  for (const [role, view] of [['admin','bureau'],['resp','bureau'],['admin','tel']]) {
    const S = await session(role, view); const p = S.page; const out = { tabs: [] };
    await S.goto('/parametres');
    const side = await p.evaluate(() => {
      const s = document.querySelector('[class*="md:w-64"]') || document.querySelector('main aside, main nav');
      return s ? { labels: [...s.querySelectorAll('button')].map(b => b.innerText.trim()).filter(Boolean), h: s.getBoundingClientRect().height, text: s.innerText } : null;
    });
    out.side = side;
    await S.shot('onglets-depart');
    const labels = side ? side.labels : [];
    const full = role === 'admin' && view === 'bureau';
    for (const lab of (full || role === 'resp' ? labels : labels.slice(0, 0))) {
      const b = p.locator('[class*="md:w-64"] button').filter({ hasText: lab }).first();
      const t = Date.now();
      await b.click().catch(e => out.tabs.push({ lab, err: e.message.slice(0, 80) }));
      await settle(p);
      const info = await p.evaluate(() => {
        const main = document.querySelector('main');
        const vis = e => e.getBoundingClientRect().width > 0;
        const side = document.querySelector('[class*="md:w-64"]');
        const inSide = e => side && side.contains(e);
        const btns = [...main.querySelectorAll('button')].filter(e => vis(e) && !inSide(e));
        return {
          save: btns.filter(b => /enregistrer|sauvegarder/i.test(b.innerText)).map(b => b.innerText.trim() + (b.disabled ? ' [off]' : '')),
          fields: [...main.querySelectorAll('input:not([type=hidden]),select,textarea,[role=switch],[role=combobox]')].filter(e => vis(e) && !inSide(e)).length,
          disabled: [...main.querySelectorAll('input:disabled,select:disabled,textarea:disabled,button:disabled')].filter(e => vis(e) && !inSide(e)).length,
          hint: (main.innerText.match(/[^\n]*(enregistr|lecture seule|réservé|accès restreint|Chargement)[^\n]*/gi) || []).slice(0, 4),
          head: main.innerText.replace(side ? side.innerText : '', '').trim().slice(0, 300),
          scrollH: document.documentElement.scrollHeight,
          scrollY: window.scrollY,
        };
      });
      out.tabs.push({ lab, ms: Date.now() - t, url: p.url().replace('http://127.0.0.1:5260', ''), ...info });
      await S.shot('onglet-' + String(out.tabs.length).padStart(2, '0'));
    }
    out.measure = await measure(p);
    out.errors = S.log.errors; out.net = S.log.net; out.writes = S.log.writes;
    fs.writeFileSync(path.join(DIR, 'scripts', `p2-${view}-${role}.json`), JSON.stringify(out, null, 1));
    await S.end('p2log-' + view + '-' + role);
  }
})();
