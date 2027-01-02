// Capture une maquette : node capturer.cjs <Nom> <largeur> <hauteur>  ->  captures/<Nom>.png + mesures
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const [nom, l = '1440', h = '900'] = process.argv.slice(2);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: +l, height: +h }, deviceScaleFactor: 1 });
  await p.goto('file://' + path.join(__dirname, nom + '.html'));
  await p.waitForTimeout(400);
  const m = await p.evaluate(({ l, h }) => {
    const tailles = new Set(), petits = [], cibles = [], dehors = [];
    for (const e of document.querySelectorAll('body *')) {
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const aTexte = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
      if (aTexte) { const t = parseFloat(getComputedStyle(e).fontSize); tailles.add(t); if (t < 12) petits.push(e.textContent.trim().slice(0, 30)); }
      if (e.matches('button,a,input,select,textarea,[role=button]') && (r.width < 24 || r.height < 24)) cibles.push((e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 30) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
      if (r.right > l + 1 || r.left < -1) dehors.push(e.tagName + ' ' + (e.textContent || '').trim().slice(0, 30));
    }
    return { tailles: [...tailles].sort((a, b) => a - b), petits, cibles, dehors: dehors.slice(0, 10),
      hauteurPage: document.documentElement.scrollHeight, dores: document.querySelectorAll('[data-or]').length };
  }, { l: +l, h: +h });
  await p.screenshot({ path: path.join(__dirname, 'captures', nom + '.png'), fullPage: false });
  console.log(JSON.stringify(m));
  await b.close();
})();
