import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect, CAL } from './_t1lib'
import { API_DJANGO } from '../helpers'
const layout = (ex) => { const d = rect({ W: 12, H: 8, n: 3, neededPanels: 3 })(ex); delete d.poseSurfaces; delete d.scene; delete d.optimisation; d.result = { panels: 3, kwc: 2.16, annualKwh: 4000 }; return d }
async function scenario(page, request, tag, onduleur, r) {
  const o = await creerCal(request, `T5-${tag}`, layout, { facture_hiver: '900', facture_ete: '900' })
  const cible = await (await request.post(`${API_DJANGO}/crm/leads/`, { data: { nom: `T5-CIBLE-${tag}-${Date.now()%100000}`, ville: 'Marrakech', gps_lat: '31.6295', gps_lng: '-7.9811', telephone: '06' + String(Date.now()).slice(-8), type_installation: 'residentiel', facture_hiver: '900' } })).json()
  const s = r[tag] = { original: o, cible: cible.id, cibleNom: cible.nom }
  await ouvrir(page, o.id)
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
  const sel = page.locator('select').filter({ has: page.locator('option', { hasText: onduleur }) }).first()
  s.selectTrouve = await sel.count()
  const v = await sel.locator('option', { hasText: onduleur }).first().getAttribute('value')
  await sel.selectOption(v); await page.waitForTimeout(3500)
  await cap(page, `ACAL2052_${tag}_1_onduleur_designe_original`)
  // copie vers le MÊME lead
  await page.getByRole('button', { name: 'Expert' }).click(); await page.waitForTimeout(1500)
  await page.getByTestId('cal-fiche-dupliquer').scrollIntoViewIfNeeded(); await page.getByTestId('cal-fiche-dupliquer').click(); await page.waitForTimeout(800)
  await page.getByTestId('cal-fiche-dupliquer-confirmer').click(); await page.waitForTimeout(2500)
  s.memeLead = await page.getByTestId('cal-fiche-dupliquer-confirmation').innerText().catch(() => null)
  await cap(page, `ACAL2052_${tag}_2_copie_meme_lead`)
  // copie vers un AUTRE lead
  await page.locator('#cal-fiche-dupliquer-lead').click(); await page.keyboard.type(cible.nom, { delay: 40 }); await page.waitForTimeout(2500)
  await cap(page, `ACAL2052_${tag}_3_choix_lead`)
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await page.waitForTimeout(800); await cap(page, `ACAL2052_${tag}_4_lead_choisi`); s.champLead = await page.locator('#cal-fiche-dupliquer-lead').innerText().catch(() => null)
  await page.getByTestId('cal-fiche-dupliquer-confirmer').click(); await page.waitForURL(/\/calepinage\/\d+$/, { timeout: 20000 }).catch(() => {})
  s.apresConfirmer = await page.getByTestId('cal-fiche-dupliquer-confirmation').innerText().catch(() => 'fermée'); s.urlCopie = page.url(); s.copie = Number(page.url().match(/calepinage\/(\d+)/)?.[1])
  await page.waitForTimeout(4000)
  return s
}
test('T5e', async ({ page, context, request }) => {
  test.setTimeout(500_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = {}
  const s = await scenario(page, request, '2052-80', 'Deye 80kW', r)
  await page.getByRole('button', { name: 'Guidé' }).click().catch(() => {})
  await page.getByTestId('cal-rail-etapes').getByText('Documents', { exact: true }).click(); await page.waitForTimeout(2000)
  await page.getByTestId('cal-generer-devis-haut').click().catch(() => {}); await page.waitForTimeout(3500)
  await cap(page, 'ACAL2052_80_5_documents_copie')
  s.textes = await page.evaluate(() => { const t = document.body.innerText; return [...t.matchAll(/.{0,160}(hybride|batterie|onduleur).{0,200}/gi)].map(m => m[0].replace(/\n+/g, ' | ')).slice(0, 12) })
  ecrire('T5e80', r)
})
