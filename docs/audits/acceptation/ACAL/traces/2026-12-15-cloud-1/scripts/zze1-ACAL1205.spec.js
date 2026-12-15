import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, cap, ecrire } from './_e1lib'
const lignes = async (page) => ({ n: await page.locator('table.lines-table tbody tr').count(),
  qtePan: await page.locator('table.lines-table tbody tr').evaluateAll(r => r.filter(x => /panneau|module/i.test(x.innerText + [...x.querySelectorAll('input')].map(i => i.value).join(' '))).map(x => [...x.querySelectorAll('input')].map(i => i.value).slice(0, 3).join('|'))),
  total: await page.getByText(/Total TTC/).first().innerText().catch(() => null) })
test('1205', async ({ page, context, request }) => {
  test.setTimeout(280_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await carteRefusee(context); await amorcer(page)
  const R = { essais: [] }
  const msgs = []
  for (const tour of ['tot', 'apres5s', 'apres-chargement']) {
    const l = (await creerCal(request, 'E1-1205' + tour.slice(0, 3), null, { facture_hiver: '800', facture_ete: '600' })).lead
    await page.goto(`/ventes/devis/nouveau?lead=${l}`, { waitUntil: 'commit' })
    const bouton = page.getByRole('button', { name: /Auto-remplir depuis le stock/ }).first()
    // Technique tab si besoin
    const t0 = Date.now()
    if (tour === 'tot') { await page.getByRole('tab', { name: /Technique/ }).or(page.getByRole('button', { name: /^Technique$/ })).first().click({ timeout: 60000 }).catch(() => {}) }
    else { await page.waitForTimeout(tour === 'apres5s' ? 5000 : 15000); await page.getByRole('button', { name: /^Technique$/ }).first().click({ timeout: 30000 }).catch(() => {}) }
    await bouton.waitFor({ state: 'visible', timeout: 60000 })
    const delai = Date.now() - t0
    const avant = await lignes(page)
    await bouton.click({ timeout: 10000 })
    await page.waitForTimeout(tour === 'tot' ? 1200 : 6000)
    const apres = await lignes(page)
    const alertes = await page.locator('[role=alert], [role=status], .toast, [data-sonner-toast]').allInnerTexts()
    const en_cours = await page.getByText(/Dimensionnement en cours/).count()
    R.essais.push({ tour, lead: l, delai, avant, apres, alertes, en_cours })
    await cap(page, `ACAL1205-${tour}`)
    if (tour === 'tot' && en_cours) { await page.waitForTimeout(6000); await bouton.click(); await page.waitForTimeout(6000); R.essais.push({ tour: 'tot-puis-reclic', apres: await lignes(page) }); await cap(page, 'ACAL1205-tot-reclic') }
  }
  ecrire('ACAL1205', R)
})
