import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, ecrireReprise, rect } from './_t1lib'
test('ACAL1940', async ({ page, context, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page)
  const { id } = await creerCal(request, 'T4b-1940', (ex) => { const d = rect({ W: 22, H: 30, n: 13 })(ex); delete d.poseSurfaces; return d })
  await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id }
  r.err = await ouvrir(page, id); await page.waitForTimeout(1500)
  const lire = () => page.evaluate(() => { const t = document.body.innerText; const f = (re) => { const m = t.match(re); return m ? m[0] : null }; return { puissance: f(/.{0,60}puissance de l.onduleur.{0,120}/i), absentFiche: f(/.{0,80}Absent de la fiche du panneau.{0,80}/i), designer: [...document.querySelectorAll('a,button')].filter(e => /^(Désigner|Renseigner)/.test(e.innerText.trim())).map(e => e.tagName + ':' + e.innerText.trim()), pourResultat: f(/Pour un résultat complet/) } })
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3000)
  r.resultats = await lire(); await cap(page, 'T4b1940_1_resultats')
  await page.getByRole('button', { name: 'Lancer la simulation' }).click(); await page.waitForTimeout(5000)
  r.apresRefus = await lire(); await cap(page, 'T4b1940_2_apres_refus')
  await page.getByRole('button', { name: 'Expert', exact: true }).click(); await page.waitForTimeout(2500)
  const tab = page.getByRole('tab', { name: /Résultats/ }).first(); if (await tab.count()) { await tab.click(); await page.waitForTimeout(2500) }
  r.expert = await lire(); await cap(page, 'T4b1940_3_expert_resultats')
  ecrireReprise('ACAL1940', r)
})
