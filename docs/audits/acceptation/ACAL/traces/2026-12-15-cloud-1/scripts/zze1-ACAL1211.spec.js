import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, cap, ecrire } from './_e1lib'
test('1211', async ({ page, context, request }) => {
  test.setTimeout(240_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await carteRefusee(context); await amorcer(page)
  const R = {}
  const sans = await creerCal(request, 'E1-1211s', null, { facture_hiver: null, facture_ete: null, taille_souhaitee_kwc: '5' })
  const avec = await creerCal(request, 'E1-1211a', null, { facture_hiver: '800', facture_ete: '600' })
  R.sans = sans.lead; R.avec = avec.lead
  for (const [nom, l] of [['sans', sans.lead], ['avec', avec.lead]]) {
    await page.goto(`/ventes/devis/nouveau?lead=${l}`); await page.waitForTimeout(7000)
    await page.getByRole('button',{name:/^Simulation$/}).or(page.getByRole('tab',{name:/^Simulation$/})).first().click(); await page.waitForTimeout(4000)
    R[nom] = { phrase: await page.getByText(/Renseignez la Facture/).count(), ancienne: await page.getByText(/facture réelle du client ci-dessus/).count(),
      texte: await page.getByText(/Renseignez la Facture|facture réelle/).first().innerText({timeout:2000}).catch(() => null) }
    const lien = page.getByRole('link', { name: /de la fiche du lead/ })
    R[nom].lienHref = await lien.first().getAttribute('href',{timeout:2000}).catch(() => null)
    if (nom === 'sans') { await lien.first().scrollIntoViewIfNeeded({timeout:2000}).catch(()=>{}); await cap(page, 'ACAL1211-1-apercu-sans-facture')
      const pop = context.waitForEvent('page', { timeout: 4000 }).catch(() => null)
      await lien.first().click({timeout:3000}).catch(() => {}); const p2 = await pop; const cible = p2 || page
      await cible.waitForTimeout(4000); R.sans.urlApresClic = cible.url(); R.sans.nouvelOnglet = !!p2
      R.sans.champ = await cible.getByText(/Facture Hiver/).count(); await cap(cible, 'ACAL1211-2-fiche-lead') }
    else await cap(page, 'ACAL1211-3-apercu-avec-facture')
  }
  ecrire('ACAL1211', R)
})
