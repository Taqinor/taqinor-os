import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
for (const theme of ['clair', 'sombre']) {
  test.describe(theme, () => {
    test.use({ viewport: { width: 1440, height: 900 }, colorScheme: theme === 'sombre' ? 'dark' : 'light' })
    test('ACAL1986 ' + theme, async ({ page, context }) => {
      test.setTimeout(400_000)
      if (theme === 'sombre') await context.addInitScript(() => { try { localStorage.setItem('taqinor-theme', 'dark') } catch {} })
      await carteRefusee(context); await amorcer(page)
      const R = { theme }
      R.err = await ouvrir(page, 50, '?mode=guide'); await page.waitForTimeout(2000)
      const barres = () => page.evaluate(() => [...document.querySelectorAll('[data-etat]')].map((e) => { const r = e.getBoundingClientRect(); return { etat: e.dataset.etat, bg: getComputedStyle(e).backgroundColor, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), vis: r.width > 0 } }).filter((b) => b.vis))
      const rail = page.getByTestId('cal-rail-etapes')
      let n = 0
      for (const [k, id] of [['toit', 'cal-etape-toit'], ['panneaux', 'cal-etape-panneaux'], ['electrique', 'cal-etape-electrique']]) {
        await page.getByTestId(id).click().catch(() => {}); await page.waitForTimeout(2500)
        n++; R[k] = { barres: await barres(), texte: await page.evaluate(() => (document.body.innerText.match(/Étape \d sur 5/) || [''])[0]) }
        await cap(page, `ACAL1986-${theme}-${n}-${k}`)
      }
      R.jetons = await page.evaluate(() => { const cs = getComputedStyle(document.querySelector('.cal-coque') || document.body); return { faite: cs.getPropertyValue('--cal-progression-faite'), venir: cs.getPropertyValue('--cal-progression-a-venir'), action: cs.getPropertyValue('--cal-action') } })
      ecrire('ACAL1986-' + theme, R)
    })
  })
}
test('maquette Main', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('file:///home/user/pile/docs/audits/l5-calepinage/maquettes-v2/Main.dc.html'); await page.waitForTimeout(3000)
  const R = { barres: await page.evaluate(() => [...document.querySelectorAll('*')].filter((e) => e.children.length === 0 && /Étape \d sur 5/.test(e.textContent || '')).map((e) => e.textContent.trim())) }
  await page.screenshot({ path: '/home/user/taqinor-os/docs/audits/acceptation/ACAL/traces/2026-12-15-cloud-1/captures/ACAL1986-maquette-main.png' })
  ecrire('ACAL1986-maquette', R)
})
