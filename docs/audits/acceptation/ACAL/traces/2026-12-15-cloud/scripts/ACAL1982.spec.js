import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_t1lib'
test('ACAL1982', async ({ page }) => {
  test.setTimeout(300_000)
  const id = readFileSync(OUT + '/T8-cal-id.txt', 'utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 390, height: 664 })
  const r = { id, viewport: '390x664 Chromium (pas WebKit)' }
  r.err = await ouvrir(page, id); await page.waitForTimeout(2000)
  r.mode = await page.evaluate(() => document.querySelector('[data-testid=cal-mode-expert]')?.checked ?? null)
  await cap(page, 'ACAL1982_0_ouverture')
  const sel = page.getByTestId('cal-etape-panneaux'); r.selPanneauxExiste = await sel.count()
  await sel.click(); await page.waitForTimeout(3000)
  await cap(page, 'ACAL1982_1_panneaux')
  r.boites = await page.evaluate(() => {
    const out = []
    const rect = (e) => { const b = e.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)] }
    for (const e of document.querySelectorAll('*')) {
      const b = e.getBoundingClientRect(); const cs = getComputedStyle(e)
      if (!b.width || !b.height || cs.visibility === 'hidden' || cs.display === 'none') continue
      const t = (e.innerText || '').trim()
      const own = [...e.childNodes].some(n => n.nodeType === 3 && /satellite|légende|Légende|kWh\/m|Ombre|ombrage/i.test(n.textContent))
      if (own || /cal-coque-statut|legende|legend/i.test(e.className?.toString?.() || '') || e.id === 'rp9-status' || /^rp9-(map|canvas)/.test(e.id)) out.push({ tag: e.tagName, id: e.id, cls: (e.className?.toString?.() || '').slice(0, 60), rect: rect(e), pos: cs.position, txt: t.slice(0, 80) })
    }
    const map = document.querySelector('#rp9-map, .maplibregl-map, [id*=map]')
    return { out: out.slice(0, 40), carte: map ? [map.id, rect(map)] : null, tiroir: [...document.querySelectorAll('[data-testid*=tiroir], [class*=tiroir]')].slice(0, 5).map(e => [e.dataset.testid || e.className.toString().slice(0, 40), rect(e)]) }
  })
  ecrire('ACAL1982', r)
})
