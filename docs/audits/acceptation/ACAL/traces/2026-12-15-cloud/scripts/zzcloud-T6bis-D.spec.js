import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_t1lib'
test('T6bis D : 1914 1934 1933 1634', async ({ page }) => {
  test.setTimeout(300_000)
  const id = readFileSync(OUT + '/T6-cal-id.txt', 'utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id }
  const rail = () => page.getByTestId('cal-rail-etapes')
  const txt = () => page.evaluate(() => document.body.innerText.replace(/\n+/g, ' | '))
  const ex = (t, re, n = 260) => [...t.matchAll(new RegExp('.{0,' + n + '}(?:' + re + ').{0,' + n + '}', 'gi'))].map(m => m[0]).slice(0, 4)
  r.err = await ouvrir(page, id); await page.waitForTimeout(2500)
  await rail().getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2500)
  let t = await txt(); r.panneaux = ex(t, 'Production|estimation|simulation'); r.panneauxTxt = t.slice(0, 1800)
  await cap(page, 'T6bis_D_1_panneaux')
  await rail().getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3500)
  t = await txt(); r.res = t.slice(0, 5000)
  r.pourComplet = ex(t, 'Pour un résultat complet'); r.chaleur = ex(t, 'Chaleur des panneaux'); r.ecartPvgis = ex(t, 'Écart avec PVGIS|pertes système égales|Comparé à PVGIS'); r.demarrage = ex(t, 'Démarrage rapide|réglages? vides?'); r.duree = ex(t, 'Dans 25 ans|dégradation|Année basse')
  await cap(page, 'T6bis_D_2_resultats')
  await page.mouse.move(700, 600); await page.mouse.wheel(0, 1000); await page.waitForTimeout(700); await cap(page, 'T6bis_D_3_resultats_bas')
  await ouvrir(page, id, '?onglet=production&mode=expert'); await page.waitForTimeout(3500)
  t = await txt(); r.prodExpert = t.slice(0, 7000)
  r.pvgisExpert = ex(t, 'Écart avec PVGIS|pertes système égales|Comparé à PVGIS'); r.dureeExpert = ex(t, 'Dans 25 ans|Année basse|ne porte pas sa dégradation'); r.chargesExpert = ex(t, 'ignorée|Charges ajoutées')
  await cap(page, 'T6bis_D_4_prod_expert')
  ecrire('T6bis_D', r)
})
