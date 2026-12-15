import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrireReprise } from './_t1lib'
test('ACAL1940c', async ({ page, context }) => {
  test.setTimeout(250_000)
  await carteRefusee(context); await amorcer(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id: 173, etat: 'calepinage 173 : simulation à jour (faux PVGIS), module+onduleur posés par la conception du lead ; onduleur retiré à l\'écran' }
  await ouvrir(page, 173); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
  const sel = page.getByRole('combobox', { name: 'Onduleur', exact: true })
  r.options = await sel.locator('option').allInnerTexts()
  await cap(page, 'T4b1940_5_electrique')
  r.valeurAvant = await sel.inputValue()
  const vide = await sel.locator('option').evaluateAll(o => o.find(x => x.value === '')?.value ?? null)
  if (vide !== null) { await sel.selectOption(''); await page.waitForTimeout(1500) } else r.pasDeVide = true
  await page.getByTestId('cal-enregistrer-calepinage').click().catch(()=>{}); await page.waitForTimeout(3000)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3500)
  await cap(page, 'T4b1940_6_resultats_sans_onduleur')
  r.texte = await page.evaluate(() => document.body.innerText.replace(/\n+/g,' | ').slice(0,3500))
  r.lignes = await page.evaluate(() => [...document.querySelectorAll('li,div')].filter(e=>/onduleur/i.test(e.innerText)&&e.innerText.length<300&&!e.querySelector('li')).map(e=>e.innerText.replace(/\n+/g,' | ')))
  r.liens = await page.evaluate(() => [...document.querySelectorAll('a,button')].filter(e=>/Désigner|Renseigner/.test(e.innerText)).map(e=>e.innerText.trim()+' '+(e.getAttribute('href')||'')))
  ecrireReprise('ACAL1940c', r)
})
