const { chromium } = require('C:/dev/taqinor-pile-revue/outils-ecran/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const r = []; p.on('response', x => { if (x.status() >= 400) r.push(x.status() + ' ' + x.url()); });
  await p.goto('http://127.0.0.1:5260/login'); await p.waitForTimeout(3000);
  console.log(p.url());
  console.log(await p.locator('input').evaluateAll(es => es.map(e => [e.type, e.name, e.id, e.placeholder, e.autocomplete].join('|'))));
  console.log(await p.locator('button').evaluateAll(es => es.map(e => e.type + '|' + e.textContent.trim())));
  await p.screenshot({ path: path.join(__dirname, '..', 'captures', 'bureau-anonyme-login-1.png') });
  console.log(r);
  await b.close();
})();
