const { chromium } = require('C:/dev/taqinor-pile-revue/outils-ecran/node_modules/playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const r = []; p.on('response', async x => { if (/login|token|auth/.test(x.url()) && x.request().method()==='POST') r.push(x.status() + ' ' + x.url()); });
  await p.goto('http://127.0.0.1:5260/login'); await p.waitForTimeout(2000);
  const l = fs.readFileSync('C:/dev/taqinor-pile-revue/comptes.txt','utf8').split(/\r?\n/)[0].split('|').map(s=>s.trim());
  await p.locator('input[type=text]').fill(l[0]); await p.locator('input[type=password]').fill(l[2]);
  await p.locator('button[type=submit]').click(); await p.waitForTimeout(8000);
  console.log(p.url(), r);
  console.log((await p.locator('body').innerText()).slice(0,500));
  await b.close();
})();
