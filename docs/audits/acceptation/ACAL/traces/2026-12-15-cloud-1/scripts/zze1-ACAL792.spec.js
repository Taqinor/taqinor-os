import { test } from '@playwright/test'
import { ouvrirBatterie } from './_e3lib'
import { cap, ecrire } from './_e1lib'
test.setTimeout(400_000)
for (const [nom, w, h] of [['mobile', 390, 844], ['bureau', 1440, 900]]) {
  test(`ACAL792 ${nom}`, async ({ page, request }) => {
    const { posts } = await ouvrirBatterie(page, request, 'E1c792' + nom, w, h)
    const m = {}
    const sel = page.locator('#acal167-strategie')
    await sel.selectOption('decalage'); await page.waitForTimeout(500)
    const btn = page.getByTestId('acal792-ajouter-charge')
    await btn.scrollIntoViewIfNeeded()
    for (let i = 0; i < 3; i++) await btn.click()
    m.quatrieDesactive = await btn.isDisabled()
    const lignes = page.getByTestId('acal792-fenetre-charge')
    m.nbLignes = await lignes.count()
    const vals = [[10, 14, 80], [12, 16, 70], [20, 22, 90]]
    for (let i = 0; i < 3; i++) {
      await page.locator(`#acal792-charge-${i}-debut`).fill(String(vals[i][0]))
      await page.locator(`#acal792-charge-${i}-fin`).fill(String(vals[i][1]))
      await page.locator(`#acal792-charge-${i}-soc`).fill(String(vals[i][2]))
    }
    await cap(page, `ACAL792-${nom}-1-trois-fenetres`)
    m.mesures = await page.evaluate(() => {
      const f = document.querySelector('[data-testid=acal792-fenetres]'); if (!f) return null
      const out = []
      f.querySelectorAll('input,button,label,p,legend').forEach((e) => { const r = e.getBoundingClientRect(); if (!r.width) return; out.push({ t: e.tagName, h: Math.round(r.height), w: Math.round(r.width), fs: parseFloat(getComputedStyle(e).fontSize), txt: (e.innerText || e.getAttribute('id') || '').slice(0, 40) }) })
      return { out, scrollW: document.documentElement.scrollWidth, innerW: innerWidth }
    })
    await page.getByTestId('acal167-enregistrer').scrollIntoViewIfNeeded()
    await page.getByTestId('acal167-enregistrer').click(); await page.waitForTimeout(3000)
    m.alertes = await page.locator('[data-testid=acal792-fenetres] [role=alert]').allInnerTexts()
    m.bandeau = await page.getByTestId('acal167-bandeau').allInnerTexts()
    m.message = await page.getByTestId('acal167-message').allInnerTexts()
    await page.locator('[data-testid=acal792-fenetres]').scrollIntoViewIfNeeded()
    await cap(page, `ACAL792-${nom}-2-recouvrement`)
    m.posts = posts.slice(-2)
    await sel.selectOption('peak_shaving'); await page.waitForTimeout(500)
    m.pointe = await page.getByTestId('acal792-pointe').innerText().catch(() => null)
    await page.getByTestId('acal792-pointe').scrollIntoViewIfNeeded().catch(() => {})
    await cap(page, `ACAL792-${nom}-3-pointe`)
    ecrire(`ACAL792-${nom}-mesures`, m)
  })
}
