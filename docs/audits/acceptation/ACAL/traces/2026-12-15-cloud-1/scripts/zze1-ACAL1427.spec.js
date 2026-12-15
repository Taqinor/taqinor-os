import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
for (const theme of ['clair', 'sombre']) {
  test.describe(theme, () => {
    test.use({ viewport: { width: 1440, height: 900 }, colorScheme: theme === 'sombre' ? 'dark' : 'light' })
    test('ACAL1427 ' + theme, async ({ page, context }) => {
      test.setTimeout(400_000)
      if (theme === 'sombre') await context.addInitScript(() => { try { localStorage.setItem('taqinor-theme', 'dark') } catch {} })
      await carteRefusee(context); await amorcer(page)
      const R = { theme }
      R.err = await ouvrir(page, Number(process.env.CALID || 50), '?mode=expert'); await page.waitForTimeout(1500)
      await page.getByTestId('cal-etape-electrique').click(); await page.waitForTimeout(1500)
      await page.getByRole('tab', { name: 'Schéma unifilaire', exact: true }).click(); await page.waitForTimeout(3000)
      R.mesure = await page.evaluate(() => {
        const c = document.querySelector('[data-testid=acal1028-croquis]'); if (!c) return null
        const r = c.getBoundingClientRect(); const p = document.querySelector('[data-testid=cal-panneau-etape]')?.getBoundingClientRect()
        const lab = [...c.querySelectorAll('*')].filter((e) => e.children.length === 0 && (e.textContent || '').trim()).map((e) => { const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { t: e.textContent.trim().slice(0, 50), tag: e.tagName, fs: cs.fontSize, fsRendu: e.tagName === 'text' ? Math.round(parseFloat(cs.fontSize) * (b.height ? 1 : 1) * 10) / 10 : null, w: Math.round(b.width), h: Math.round(b.height), x: Math.round(b.x), y: Math.round(b.y), op: cs.opacity } })
        return { croquis: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }, panneau: p && { x: Math.round(p.x), w: Math.round(p.width) }, svg: !!c.querySelector('svg'), flex: getComputedStyle(c.querySelector('ol,ul,div') || c).flexDirection, labels: lab, texte: c.innerText }
      })
      R.champs = await page.evaluate(() => ({ extrait: (document.querySelector('[data-testid=cal-panneau-etape]')?.innerText || '').slice(0, 2200), vue: document.querySelectorAll('[data-testid=csch-vue]').length, croq: document.querySelectorAll('[data-testid=acal1028-croquis]').length }))
      const c = page.getByTestId('acal1028-croquis'); await c.scrollIntoViewIfNeeded().catch(() => {})
      await cap(page, `ACAL1427-${theme}-schema${process.env.CALID ? '-' + process.env.CALID : ''}`)
      await c.screenshot({ path: `/home/user/taqinor-os/docs/audits/acceptation/ACAL/traces/2026-12-15-cloud-1/captures/ACAL1427-${theme}-croquis.png` }).catch(() => {})
      ecrire('ACAL1427-' + theme + (process.env.CALID ? '-' + process.env.CALID : ''), R)
    })
  })
}
test('maquette Schema', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('file:///home/user/pile/docs/audits/l5-calepinage/maquettes-v2/Schema.dc.html'); await page.waitForTimeout(3000)
  await page.screenshot({ path: '/home/user/taqinor-os/docs/audits/acceptation/ACAL/traces/2026-12-15-cloud-1/captures/ACAL1427-maquette-schema.png' })
})
