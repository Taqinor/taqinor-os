import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_t1lib'
import { id161, reprise, capCadree, relancer, attendreFin, corps } from './_t7lib'
test('T7c 1646', async ({ page }) => {
  test.setTimeout(590_000)
  const id = id161()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id, e: {}, posts: [] }
  page.on('request', (q) => { if (q.method() !== 'GET' && /calepinage/.test(q.url()) && q.postData()) r.posts.push({ url: q.url().replace(/^.*\/api/, ''), body: q.postData().slice(0, 500) }) })
  r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2500)
  const tg = page.locator('#rp9-cons-toggle'); r.e.toggle = await tg.count(); await tg.scrollIntoViewIfNeeded(); await tg.click(); await page.waitForTimeout(1200)
  const hote = page.locator('[data-cons-charges]')
  await hote.scrollIntoViewIfNeeded(); await page.waitForTimeout(500)
  r.e.sel = { type: await hote.locator('[data-cons-charge-type]').count(), km: await hote.locator('[data-cons-charge-champ=km_par_jour]').count(), kwh: await hote.locator('[data-cons-charge-champ=kwh_par_100km]').count(), fen: await hote.locator('[data-cons-charge-champ=fenetre_recharge]').count(), deja: await hote.locator('[data-cons-charge-nouvelle-deja]').count(), ajouter: await hote.locator('[data-cons-charge-ajouter]').count() }
  await hote.locator('[data-cons-charge-champ=km_par_jour]').fill('40')
  await hote.locator('[data-cons-charge-champ=kwh_par_100km]').fill('18')
  await hote.locator('[data-cons-charge-champ=fenetre_recharge]').fill('22-24')
  await hote.locator('[data-cons-charge-nouvelle-deja]').check()
  await capCadree(page, hote, 'T7_1646_1_formulaire')
  await hote.locator('[data-cons-charge-ajouter]').click(); await page.waitForTimeout(1000)
  r.e.liste = await hote.locator('li[data-cons-charge]').allInnerTexts()
  r.e.dejaCoche = await hote.locator('[data-cons-charge-deja="0"]').isChecked().catch(() => null)
  r.e.refus = await hote.locator('[data-cons-charge-refus]').allInnerTexts()
  await capCadree(page, hote, 'T7_1646_2_charge_ajoutee')
  // enregistrer
  const en = page.getByTestId('cal-enregistrer-calepinage'); await en.click(); await page.waitForTimeout(3500)
  r.e.statut = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/Enregistré[^\n]*|Modifications non enregistrées/) || [''])[0])
  // simuler : Résultats > Production
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(1500)
  await page.getByRole('tab', { name: 'Production', exact: true }).click(); await page.waitForTimeout(2000)
  const b = page.getByRole('button', { name: /^(Recalculer|Relancer la sim)/ }).first(); r.e.bouton = await b.count()
  if (r.e.bouton) { await b.scrollIntoViewIfNeeded(); await b.click(); await attendreFin(page) }
  const ig = page.getByTestId('calx-charge-ignoree-vehicule'); r.e.ignoreeCount = await ig.count(); r.e.ignoree = await ig.allInnerTexts()
  r.e.ignoreeAny = await page.locator('[data-testid^=calx-charge-ignoree]').allInnerTexts()
  r.e.sectionCharges = await page.getByTestId('calx-charges-ajoutees').innerText().catch(() => null)
  r.e.codeVehicule = (await corps(page)).match(/.{0,80}vehicule.{0,80}/g)
  if (r.e.ignoreeCount) await capCadree(page, page.getByTestId('calx-charges-ajoutees'), 'T7_1646_3_ignoree')
  else await cap(page, 'T7_1646_3_production_sans_ligne')
  r.postsFin = r.posts.slice(-6)
  reprise('ACAL1646-T6', 'reprise_t7', r); ecrire('T7c', r)
})
