// Pages publiques par jeton (sans compte) : jeton inventé, puis requête API bloquée.
const L = require('./lib'); const fs=require('fs'); const path=require('path');
(async () => {
  const out = {};
  const browser = await L.chromium.launch();
  for (const view of ['bur','tel']) {
    for (const kind of ['partage','depot','signature']) {
      for (const mode of ['jeton-invente','api-coupee','api-500']) {
        const ctx = await browser.newContext(view==='tel'
          ? { viewport:{width:390,height:844}, deviceScaleFactor:2, isMobile:true, hasTouch:true }
          : { viewport:{width:1440,height:900} });
        const page = await ctx.newPage();
        const log = { console:[], net:[], api:[] };
        L.watch(page, log);
        page.on('request', r => { if (r.url().includes('/api/')) log.api.push(r.method()+' '+r.url().replace(L.BASE,'')); });
        if (mode==='api-coupee') await page.route('**/api/django/ged/**', r => r.abort());
        if (mode==='api-500') await page.route('**/api/django/ged/**', r => r.fulfill({status:500, contentType:'application/json', body:'{}'}));
        await page.goto(`${L.BASE}/ged/${kind}/essai-l5-etape0-jeton-invente`);
        await L.settle(page, 1500);
        const f = `${view}-public-${kind}-${mode}.png`;
        await page.screenshot({ path: path.join(L.ROOT,'captures',f) });
        log.url = page.url().replace(L.BASE,'');
        log.text = (await page.locator('body').innerText()).slice(0,600);
        log.buttons = await page.evaluate(()=>[...document.querySelectorAll('button,a,input')].map(e=>{const r=e.getBoundingClientRect();return {t:(e.innerText||e.type||'').trim(),h:Math.round(r.height),w:Math.round(r.width)}}));
        out[f] = log;
        await ctx.close();
      }
    }
  }
  await browser.close();
  fs.writeFileSync(path.join(L.ROOT,'json','02-public.json'), JSON.stringify(out,null,2));
  for (const [k,v] of Object.entries(out)) console.log(k, '|', v.url, '|', v.text.replace(/\n+/g,' / '), '|', v.api.join(' ; '), '| boutons', JSON.stringify(v.buttons));
})();
