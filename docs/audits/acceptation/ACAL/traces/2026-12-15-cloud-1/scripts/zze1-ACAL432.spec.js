import { test } from '@playwright/test'
import { amorcer, carteRefusee, creerCal, ouvrir, cap, ecrire, rect, CAL } from './_e1lib'
test('432 fiche + bouton devis clair/sombre + refus Approbation', async ({ page, context, request }) => {
  test.setTimeout(500_000)
  await carteRefusee(context); await amorcer(page)
  const out = { notes: [] }
  const c = await creerCal(request, 'E1c432', rect({ W: 12, H: 8, n: 6 })); out.c = c
  const base = await (await request.get(`${CAL}/parametres/`)).json(); out.presetsAvant = base.presets
  const put = await request.put(`${CAL}/parametres/`, { data: { presets: { ...(base.presets || {}), approbation_exigee: true } } })
  out.put = put.status(); out.putCorps = (await put.text()).slice(0, 200)
  try {
    for (const theme of ['clair', 'sombre']) {
      await page.addInitScript((t) => { try { localStorage.setItem('taqinor-theme', t === 'sombre' ? 'dark' : 'light') } catch {} }, theme)
      const err = await ouvrir(page, c.id, '?mode=expert')
      await page.getByTestId('cal-etape-documents').click(); await page.waitForTimeout(1500)
      await page.getByTestId('cal-fiche-bloc').scrollIntoViewIfNeeded(); await page.waitForTimeout(600)
      await cap(page, `ACAL432-${theme}-1-fiche`)
      out[`${theme}-fiche`] = (await page.getByTestId('cal-fiche-bloc').innerText()).slice(0, 700)
      // refus : bouton Générer le devis (étape documents)
      await page.getByTestId('cal-etape-documents').click(); await page.waitForTimeout(1500)
      const b = page.getByTestId('cal-generer-devis').first()
      if (await b.count()) {
        await b.scrollIntoViewIfNeeded(); await cap(page, `ACAL432-${theme}-3-bouton-devis`); await b.click(); await page.waitForTimeout(4000)
        out[`${theme}-refus`] = { n: await page.getByTestId('cal-devis-refus').count(), texte: (await page.getByTestId('cal-devis-refus').allInnerTexts().catch(() => [])) }
        await page.getByTestId('cal-devis-refus').scrollIntoViewIfNeeded(); await page.waitForTimeout(600)
        await cap(page, `ACAL432-${theme}-2-devis-refus`)
      } else out.notes.push(theme + ' pas de bouton cal-generer-devis')
      out[`${theme}-err`] = err
    }
  } finally {
    const r = await request.put(`${CAL}/parametres/`, { data: { presets: { ...(base.presets || {}), approbation_exigee: false } } }); out.restaure = r.status()
    ecrire('ACAL432-mesures', out)
  }
})
