import { session, go, texte, ECRAN } from './outils.mjs'
const D = 'C:/Users/kasri/AppData/Local/Temp/claude/s/653987169228/scratchpad/essais'
const s = await session('com'); const { page, log, shot, context } = s
await go(page, '/ged')
await page.getByText('essai-l5-etape0-com', { exact: true }).first().click(); await page.waitForTimeout(1200)
for (const nom of ['essai-l5-etape0 Attestation Zorglubex Casablanca', 'essai-l5-etape0_facture_Benzorgati_2027.pdf']) {
  await page.getByRole('button', { name: /^téléverser$/i }).first().click(); await page.waitForTimeout(500)
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles(`${D}/essai-l5-etape0-tech.pdf`)
  await page.getByRole('dialog').getByRole('textbox', { name: 'Nom du document' }).fill(nom)
  await page.getByRole('dialog').getByRole('button', { name: /^téléverser$/i }).click(); await page.waitForTimeout(2000)
}
await go(page, '/ged')
log.m.q = {}
let i = 0
for (const q of ['Zorglubex', 'Zorglub', 'Attestation Zorglubex', 'attestations', 'Benzorgati', 'facture', 'etape0', 'essai-l5-etape0 Attestation Zorglubex Casablanca']) {
  await page.getByPlaceholder(/Nom, description/).fill(q)
  const p = page.waitForResponse((r) => r.url().includes('/documents/recherche/'))
  await page.getByRole('button', { name: /^rechercher$/i }).click()
  const r = await p; const j = await r.json(); log.m.q[q] = (j.results || []).map((d) => d.nom)
  await page.waitForTimeout(700); i++
  if (['Zorglubex', 'Zorglub', 'Benzorgati', 'facture'].includes(q)) await shot(`recherche-3-${i}-${q.replace(/ /g, '_')}`)
}
console.log(JSON.stringify(log.m.q, null, 1))
// clic sur un resultat
await page.getByPlaceholder(/Nom, description/).fill('Zorglubex'); await page.getByRole('button', { name: /^rechercher$/i }).click(); await page.waitForTimeout(1500)
const hit = page.getByText('essai-l5-etape0 Attestation Zorglubex Casablanca', { exact: true }).first()
if (await hit.count()) { await shot('recherche-4-resultat'); await hit.click(); await page.waitForTimeout(2500); await shot('recherche-5-apres-clic'); log.m.clic = await texte(page, 400, '[role=dialog]').catch(() => 'aucun dialogue, url ' + page.url()) }
console.log('CLIC', log.m.clic)
await s.done('21-noms-com')
