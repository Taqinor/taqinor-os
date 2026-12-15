import { test } from '@playwright/test'
import fs from 'node:fs'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect, OUT, CAL } from './_t1lib'
import { textePdf } from '../helpers'
test('ACAL1722', async ({ page, context, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page)
  const r = {}
  const code = `t4b-1722-${Date.now() % 100000}`
  const sys = await request.post(`${CAL}/calepinages/systemes-fixation/`, { data: {
    code, libelle: 'Système T4 échafaudage (démo)', fabricant: 'Démo', mode_pose: 'toiture_inclinee', actif: true, provenance: 'Notice de démonstration T4', couvertures: [], controles_pose: {},
    composants: [
      { role: 'rail', libelle: 'Rail aluminium', unite: 'm', produit_id: null, regle: { base: 'longueur_rangees_m', facteur: 2, diviseur: 1, libelle_facteur: 'rails par rangée', libelle_diviseur: '' }, source: 'Notice démo' },
      { role: 'echafaudage', libelle: 'Échafaudage', unite: 'm²', produit_id: null, regle: { base: 'facade_egouts_m2', facteur: 1, diviseur: 1, libelle_facteur: '', libelle_diviseur: '' }, source: 'Notice démo' },
      { role: 'echafaudage', libelle: "Marge d'échafaudage en hauteur", unite: 'm²', produit_id: null, regle: { base: 'longueur_egouts_m', facteur: 1.5, diviseur: 1, libelle_facteur: 'marge', libelle_diviseur: '' }, source: 'Notice démo' },
    ] } })
  r.systemeCreation = { status: sys.status(), corps: (await sys.text()).slice(0, 500) }
  const systemeId = (await sys.json()).systeme?.id
  const { id } = await creerCal(request, 'T4-1722', (ex) => {
    const d = rect({ W: 22, H: 30, n: 13 })(ex); delete d.poseSurfaces
    const z2 = JSON.parse(JSON.stringify(d.zones[0])); z2.id = 'z2'; z2.label = 'Pan Nord'
    const dl = 0.0003; z2.vertices = z2.vertices.map(([a, b]) => [a + 0.0004, b]); z2.geometry.origin = [z2.geometry.origin[0] + 0.0004, z2.geometry.origin[1]]
    d.zones[0].buildingId = 'B1'; z2.buildingId = 'B1'; d.buildings = [{ id: 'B1', label: 'Villa démo', hauteurM: 6, source: 'mesurée au télémètre' }]
    d.zones = [d.zones[0], z2]; return d })
  r.id = id; r.systemeId = systemeId
  const f = await request.post(`${CAL}/calepinages/${id}/fixation/`, { data: { systeme_id: systemeId } })
  r.fixationPost = { status: f.status(), corps: (await f.text()).slice(0, 300) }
  const bom = await request.get(`${CAL}/calepinages/${id}/bom-fixation/`)
  r.bom = { status: bom.status(), corps: (await bom.text()).slice(0, 2500) }
  await page.setViewportSize({ width: 1440, height: 900 })
  r.err = await ouvrir(page, id); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Documents', { exact: true }).click(); await page.waitForTimeout(2500)
  await cap(page, 'ACAL1722_1_documents')
  const dl = page.getByRole('button', { name: 'Télécharger : Plan de pose pour l’équipe' })
  await dl.scrollIntoViewIfNeeded()
  const download = await Promise.all([page.waitForEvent('download', { timeout: 90000 }).catch(e => ({ erreur: String(e).slice(0, 200) })), dl.click({ timeout: 10000 }).catch(e => { r.clicErr = String(e).slice(0, 200) })]).then(x => x[0])
  await page.waitForTimeout(2000)
  if (download.erreur) r.telechargement = download
  else {
    const chemin = `${OUT}/captures/ACAL1722_plan_de_pose.pdf`; await download.saveAs(chemin)
    const octets = fs.readFileSync(chemin); r.taille = octets.length
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
    const doc = await pdfjs.getDocument({ data: new Uint8Array(octets), useSystemFonts: true, disableFontFace: true }).promise
    r.pages = []
    for (let i = 1; i <= doc.numPages; i += 1) { const c = await (await doc.getPage(i)).getTextContent(); r.pages.push(c.items.map(x => x.str).join(' ')) }
    fs.writeFileSync(`${OUT}/captures/ACAL1722_plan_de_pose.txt`, r.pages.map((t, i) => `--- page ${i + 1}\n${t}`).join('\n'))
    r.illisible = r.pages.map(t => /illisible sur le document/.test(t))
    r.encarts = r.pages.map(t => { const i = t.indexOf('Fixation de ce pan'); return i >= 0 ? t.slice(i, i + 900) : null })
  }
  ecrire('ACAL1722', r)
})
