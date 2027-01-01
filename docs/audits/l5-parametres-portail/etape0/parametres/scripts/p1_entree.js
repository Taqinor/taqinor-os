const { session, settle, measure, fs, path, DIR } = require('./lib');
(async () => {
  const out = {};
  for (const [role, view] of [['admin','bureau'],['resp','bureau'],['commercial','bureau'],['tech','bureau'],['admin','tel'],['commercial','tel']]) {
    const S = await session(role, view); const p = S.page; const o = out[view + '-' + role] = {};
    o.landing = p.url();
    await S.shot('entree');
    // account menu
    const btns = await p.locator('header button').evaluateAll(bs => bs.map(b => (b.getAttribute('aria-label') || b.textContent.trim()).slice(0, 40)));
    o.headerButtons = btns;
    const idx = btns.findIndex(t => /compte|profil|menu utilisateur|anon/i.test(t));
    const trigger = idx >= 0 ? p.locator('header button').nth(idx) : p.locator('header button').last();
    await trigger.click().catch(e => o.menuErr = e.message.slice(0,100));
    await p.waitForTimeout(500);
    o.accountMenu = await p.locator('[role=menuitem], [role=menu] a, [role=menu] button').allInnerTexts().catch(() => []);
    await S.shot('menu-compte');
    await p.keyboard.press('Escape');
    // direct addresses
    o.routes = {};
    for (const u of ['/parametres', '/admin/users', '/parametres/notifications', '/parametres/export', '/journal', '/admin/roles']) {
      const ms = await S.goto(u);
      const m = await measure(p);
      const txt = (await p.locator('main').first().innerText().catch(() => '')).slice(0, 250).replace(/\s+/g, ' ');
      o.routes[u] = { ms, final: m.url, h: m.h1, txt };
      await S.shot('route' + u.replace(/\//g, '-'));
      if (u === '/parametres') {
        o.parametres = m;
        o.appNav = await p.locator('aside a, nav a').evaluateAll(as => as.filter(a => a.getBoundingClientRect().width > 0).map(a => a.textContent.trim() + ' > ' + a.getAttribute('href')));
      }
    }
    o.errors = S.log.errors; o.net = S.log.net; o.writes = S.log.writes;
    await S.end('p1-' + view + '-' + role);
  }
  fs.writeFileSync(path.join(DIR, 'scripts', 'p1.json'), JSON.stringify(out, null, 1));
})();
