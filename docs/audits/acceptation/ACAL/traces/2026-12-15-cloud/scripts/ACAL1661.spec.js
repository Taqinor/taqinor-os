import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_t1lib'
test('ACAL1661', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page)
  const f = rect({ W: 22, H: 30, n: 13 })
  const { id } = await creerCal(request, 'T4-1661', (ex) => { const d = f(ex); delete d.poseSurfaces; return d })
  await page.setViewportSize({ width: 1440, height: 900 })
  const writes = []
  page.on('request', (q) => { if (!['GET', 'HEAD', 'OPTIONS'].includes(q.method()) && /127\.0\.0\.1:8001|\/api\//.test(q.url())) writes.push(q.method() + ' ' + q.url().replace(/^https?:\/\/[^/]+/, '')) })
  const err = await ouvrir(page, id); await page.waitForTimeout(2500)
  const r = { id, err, pas: {}, writesApresOuverture: null }
  const barre = () => page.evaluate(() => ({ etat: document.querySelector('[data-testid=cal-etat-enregistrement]')?.innerText || null, bouton: [...document.querySelectorAll('[data-testid=cal-enregistrer-calepinage] button')].map(b => b.innerText.trim()), barre: document.querySelector('[data-testid=cal-enregistrer-calepinage]')?.innerText, entete: document.querySelector('[data-testid=cal-barre-projet]')?.innerText.replace(/\n+/g, ' | '), modifie: /non enregistr/i.test(document.body.innerText), url: location.search }))
  r.pas.ouverture = await barre(); await cap(page, 'ACAL1661_1_ouverture'); r.writesApresOuverture = [...writes]
  const rail = page.getByTestId('cal-rail-etapes')
  await rail.getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(2500); r.pas.resultats = await barre(); await cap(page, 'ACAL1661_2_resultats')
  await rail.getByText('Documents', { exact: true }).click(); await page.waitForTimeout(2500); r.pas.documents = await barre(); await cap(page, 'ACAL1661_3_documents')
  // Batterie : onglet expert de l'étape Résultats
  await page.getByRole('button', { name: 'Expert', exact: true }).click(); await page.waitForTimeout(2000)
  await rail.getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(2000)
  const tb = page.locator('[role=tab]').filter({ hasText: /Batterie/ }).filter({ visible: true }).first()
  r.batterieOnglet = await tb.count()
  if (r.batterieOnglet) { await tb.click(); await page.waitForTimeout(2500) }
  r.pas.batterie = await barre(); await cap(page, 'ACAL1661_4_batterie_expert')
  r.writesFin = [...writes]
  await page.getByRole('button', { name: 'Guidé', exact: true }).click(); await page.waitForTimeout(1500)
  r.pas.retourGuide = await barre()
  // vrai geste : Expert > Toit > Largeur
  await page.getByRole('button', { name: 'Expert', exact: true }).click(); await page.waitForTimeout(1500)
  await rail.getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2500)
  const lab = page.locator('label').filter({ hasText: 'Largeur (m)' }).filter({ visible: true }).first()
  r.largeurChamp = await lab.count()
  if (r.largeurChamp) { const inp = lab.locator('input'); await inp.scrollIntoViewIfNeeded(); await inp.fill('24'); await inp.blur(); await page.waitForTimeout(2500) }
  r.pas.apresSaisie = await barre()
  await page.getByRole('button', { name: 'Appliquer les cotes' }).filter({ visible: true }).first().click(); await page.waitForTimeout(3000)
  r.pas.apresGeste = await barre(); await cap(page, 'ACAL1661_5_apres_geste')
  r.writesTout = [...writes]
  ecrire('ACAL1661', r)
})
