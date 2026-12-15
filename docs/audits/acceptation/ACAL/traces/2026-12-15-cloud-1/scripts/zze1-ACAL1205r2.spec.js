import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, cap, ecrire } from './_e1lib'
const lignes = async (page) => ({ n: await page.locator('table.lines-table tbody tr').count(),
  qtePan: await page.locator('table.lines-table tbody tr').evaluateAll(r => r.filter(x => /panneau|module/i.test(x.innerText + [...x.querySelectorAll('input')].map(i => i.value).join(' '))).map(x => [...x.querySelectorAll('input')].map(i => i.value).slice(0, 3).join('|'))),
  total: await page.getByText(/Total TTC/).first().innerText().catch(() => null) })
test('1205r2', async ({ page, context, request }) => {
  test.setTimeout(400_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await carteRefusee(context); await amorcer(page)
  const R = { essais: [] }
  for (const mode of ['deux', 'avec']) {
    const l = (await creerCal(request, 'E1-1205r' + mode, null, { facture_hiver: '800', facture_ete: '600' })).lead
    await page.goto(`/ventes/devis/nouveau?lead=${l}`, { waitUntil: 'commit' })
    const bouton = page.getByRole('button', { name: /Auto-remplir depuis le stock/ }).first()
    await page.getByRole('tab', { name: /Technique/ }).or(page.getByRole('button', { name: /^Technique$/ })).first().click({ timeout: 60000 }).catch(() => {})
    await bouton.waitFor({ state: 'visible', timeout: 60000 })
    const e = { mode }
    if (mode === 'avec') {
      const sel = page.locator('select').filter({ has: page.locator('option', { hasText: 'Avec batterie' }) }).first()
      e.selOptions = await sel.locator('option').allInnerTexts().catch(() => null)
      await sel.selectOption({ label: 'Avec batterie' }).catch(async () => { await sel.selectOption('Avec batterie') })
      await page.waitForTimeout(500)
    }
    e.valScenario = await page.locator('select').evaluateAll(s => s.filter(x => [...x.options].some(o => /batterie/i.test(o.text))).map(x => x.options[x.selectedIndex]?.text))
    e.avant = await lignes(page)
    await bouton.click({ timeout: 10000 })
    await page.waitForTimeout(1000)
    const msg = page.getByText(/Dimensionnement en cours/).first()
    e.msgCount = await page.getByText(/Dimensionnement en cours/).count()
    if (e.msgCount) { await msg.scrollIntoViewIfNeeded(); e.msgBox = await msg.boundingBox(); e.msgTexte = await msg.innerText() }
    e.apresPrecoce = await lignes(page)
    await cap(page, `ACAL1205r2-${mode}-1-clic-precoce`)
    await page.waitForTimeout(10000)
    await bouton.scrollIntoViewIfNeeded(); await bouton.click(); await page.waitForTimeout(7000)
    e.apresReclic = await lignes(page)
    e.msgApres = await page.getByText(/Dimensionnement en cours/).count()
    e.conseil = await page.locator('body').innerText().then(t => (t.match(/[^\n]*(panneaux|kWc)[^\n]*/g) || []).slice(0, 8))
    await cap(page, `ACAL1205r2-${mode}-2-apres`)
    R.essais.push(e)
  }
  ecrire('ACAL1205r2', R)
})
