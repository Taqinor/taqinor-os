// Rend les maquettes v2 (file://, réseau coupé) à leur taille native et relève chaque élément visible.
import { lancer, OUT, WT } from './lib.mjs'
import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const D = `${WT}/docs/audits/l5-calepinage/maquettes-v2`
const ecrans = [['Telephone', 390, 844], ['TelephoneClient', 390, 844], ['Presentation', 1440, 900]]
const b = await lancer()
for (const [nom, w, h] of ecrans) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })
  const p = await ctx.newPage()
  await p.route(/^https?:/, (r) => r.abort())
  await p.goto(pathToFileURL(`${D}/${nom}.dc.html`).href, { waitUntil: 'domcontentloaded' })
  await p.waitForTimeout(2500)
  await p.screenshot({ path: `${OUT}/run/maq-v2/${nom}-v2.png` })
  const els = await p.evaluate(() => [...document.querySelectorAll('body *')].map((el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el)
    const propre = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').trim()
    return { tag: el.tagName, propre: propre.slice(0, 80), texte: (el.innerText || '').trim().slice(0, 60), x: Math.round(r.left), y: Math.round(r.top), l: Math.round(r.width), h: Math.round(r.height), fs: s.fontSize, fw: s.fontWeight, color: s.color, bg: s.backgroundColor, bgi: s.backgroundImage.slice(0, 60), radius: s.borderRadius, shadow: s.boxShadow.slice(0, 70), border: s.borderTop.slice(0, 40), op: s.opacity } }).filter((e) => e.l > 0 && e.h > 0))
  writeFileSync(`${OUT}/run/maq-v2/${nom}.json`, JSON.stringify(els, null, 1))
  console.log(nom, els.length)
  await ctx.close()
}
await b.close()
