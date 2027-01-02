const L = require('./lib');
(async () => {
  for (const [role, view] of [['admin','bur'],['resp','bur'],['com','bur'],['tech','bur'],['com','tel'],['tech','tel']]) {
    const s = await L.session(role, view); const { page, log, shot } = s;
    log.measures.landing = page.url();
    const t0 = Date.now();
    await page.goto(L.BASE+'/ged'); await L.settle(page);
    log.measures.loadMs = Date.now()-t0;
    await shot('accueil-ged');
    log.measures.ged = await L.measure(page);
    log.measures.text = (await page.locator('body').innerText()).slice(0,3500);
    log.measures.navLinks = await page.evaluate(()=>[...document.querySelectorAll('aside a, nav a')].map(a=>a.innerText.trim()+' -> '+a.getAttribute('href')).filter(x=>x.length>5));
    await s.done(`01-explore-${view}-${role}`);
  }
})();
