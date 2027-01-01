// Rejeu signature (jeton inventé) avec attente longue ; adresse /ged?document= sans session ; un essai de connexion.
const L = require('./lib'); const fs=require('fs'); const path=require('path');
(async () => {
  const out = {};
  const browser = await L.chromium.launch();
  for (const view of ['bur','tel']) {
    const ctx = await browser.newContext(view==='tel'
      ? { viewport:{width:390,height:844}, deviceScaleFactor:2, isMobile:true, hasTouch:true }
      : { viewport:{width:1440,height:900} });
    const page = await ctx.newPage();
    const t0 = Date.now();
    await page.goto(`${L.BASE}/ged/signature/essai-l5-etape0-jeton-invente`);
    await page.getByText('introuvable', {exact:false}).first().waitFor({timeout:20000}).catch(()=>{});
    const ms = Date.now()-t0;
    const f = `${view}-public-signature-jeton-invente-rejeu.png`;
    await page.screenshot({ path: path.join(L.ROOT,'captures',f) });
    out[f] = { ms, text:(await page.locator('body').innerText()).slice(0,300) };
    await page.goto(`${L.BASE}/ged?document=1`); await L.settle(page);
    out[view+'-deeplink-sans-session'] = page.url().replace(L.BASE,'');
    await ctx.close();
  }
  await browser.close();
  const res = await fetch(L.BASE+'/api/django/token/', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({username:'anon_admin', password:L.users.anon_admin})});
  out.login_anon_admin = res.status; out.heure = new Date().toISOString();
  fs.writeFileSync(path.join(L.ROOT,'json','03-replay.json'), JSON.stringify(out,null,2));
  console.log(JSON.stringify(out,null,1));
})();
