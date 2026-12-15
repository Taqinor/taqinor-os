import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_t1lib'
test('ACAL1719 sonde chaine', async ({ page, request }) => {
  test.setTimeout(300_000)
  await carteRefusee(page.context()); await amorcer(page)
  const { id } = await creerCal(request, 'T2-1719', (ex) => { const d = rect({ W: 30, H: 20, n: 18, neededPanels: 400 })(ex); delete d.poseSurfaces; return d })
  await ouvrir(page, id); await page.waitForTimeout(2500)
  await page.getByRole('button', { name: /Électrique/ }).first().click(); await page.waitForTimeout(2500)
  await cap(page, 'ACAL1719_1_electrique')
  const r = { id }
  r.boutons = await page.evaluate(() => [...document.querySelectorAll('button,a')].filter(e => e.offsetParent).map(e => e.innerText.trim()).filter(t => /racc|cha[iî]ne|onduleur|câbl|plan/i.test(t)))
  r.texte = await page.evaluate(() => document.querySelector('[data-testid=cal-panneau-etape]')?.innerText?.slice(0, 1500))
  const b = page.getByRole('button', { name: /Raccorder automatiquement/ }).filter({ visible: true }).first()
  r.auto = await b.count()
  if (r.auto) { await b.click(); await page.waitForTimeout(5000); await cap(page, 'ACAL1719_2_apres_auto'); r.apres = await page.evaluate(() => document.querySelector('[data-testid=cal-panneau-etape]')?.innerText?.slice(0, 1500)) }
  ecrire('ACAL1719', r)
})
