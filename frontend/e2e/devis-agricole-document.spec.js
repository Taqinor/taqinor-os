// AGR318 — CLÔTURE DE LA VAGUE AGR : aller-retour EN DIRECT d'un devis agricole,
// de la création à l'écran jusqu'au lien public (leçon QJR5 du 02/10 :
// « déployable ≠ vert », la preuve se fait en direct, pile locale `seed_demo`).
//
//   1. création depuis `/ventes/devis/nouveau` (marché Agricole, pompe chiffrée
//      sans courbe), enregistrement, réouverture, ré-enregistrement sans rien
//      toucher → `etude_params` IDENTIQUE ;
//   2. `/proposal` au format complet → PDF de 3 pages ; une page → 1 page
//      (même moteur que `generer-pdf`, règle #4) ;
//   3. lien de partage → `GET /public/proposal/<token>/data/` : `synthese_agricole`
//      présent, `quote.eco_s_ann` et `quote.roi_s` NULS (aucun chiffre
//      résidentiel), `mode_kpis` sans `bassin_m3` ni `fda_eligible`, aucun
//      « 30 % » isolé ;
//   4. (`WEB_URL` = apps/web, servi par le job e2e — ATST30) page /proposition en
//      FR puis en AR : montants `data-figure` = `/data/`, captures jointes.
// Aucun mock réseau. Base partagée, workers: 1 : nettoyage best-effort.
import { test, expect } from '@playwright/test'
import {
  nombrePagesPdf, cliquerCreerDevis, ouvrirGenerateurDepuisLeadAgricole, retirerLignesPrixARenseigner,
} from './helpers'
import { cleDe, comparer, figuresDepuisProposition, identitesComparees, lireFiguresPage } from './figures'

const API = '/api/django'
const devisIds = []
const leadIds = []

async function json(res, quoi) {
  expect(res.ok(), `${quoi} → HTTP ${res.status()} ${await res.text()}`).toBeTruthy()
  return res.json()
}

test.describe.configure({ mode: 'serial' })

let devisId = null
let etudeAvant = null

test.afterAll(async ({ request }) => {
  await Promise.all(devisIds.map((id) =>
    request.delete(`${API}/ventes/devis/${id}/`).catch(() => null)))
  await Promise.all(leadIds.map((id) =>
    request.delete(`${API}/crm/leads/${id}/`).catch(() => null)))
})

test('AGR318 — créer, rouvrir, ré-enregistrer : etude_params identique', async ({ page, request }) => {
  test.setTimeout(240_000)
  // CAD177 — depuis SON lead agricole : le site du lead donne l'irradiation
  // (sans site, Auto-remplir est refusé à raison : « kit incomplet »).
  leadIds.push((await ouvrirGenerateurDepuisLeadAgricole(page, request, 'AGR318 ferme')).id)
  await page.getByRole('radio', { name: 'Pompe neuve' }).click()
  await page.getByRole('radio', { name: 'Volume déclaré' }).click()
  await page.locator('#gen-besoin-volume').fill('40')
  await page.locator('#gen-hmt').fill('60')
  await page.getByRole('radio', { name: /Tri 380V/ }).click()
  await expect(page.getByTestId('resultat-pompage')).toBeVisible({ timeout: 45_000 })
  await page.getByTestId('btn-auto-remplir').click()
  await expect(page.getByTestId('pompage-auto-rempli')).toBeVisible({ timeout: 30_000 })

  // CAD177 — AGNR31 : les lignes « prix à renseigner » bloquent la création.
  await retirerLignesPrixARenseigner(page)
  const creation = page.waitForResponse((r) => r.request().method() === 'POST'
    && /\/ventes\/devis\/atomic\/$/.test(new URL(r.url()).pathname) && r.status() < 300)
  const corps = await (await cliquerCreerDevis(page, creation)).json()
  await expect(page.getByText('Devis enregistré')).toBeVisible({ timeout: 45_000 })
  devisId = corps.id ?? corps.devis?.id
  expect(devisId, 'identifiant du devis créé').toBeTruthy()
  devisIds.push(devisId)

  etudeAvant = (await json(await request.get(`${API}/ventes/devis/${devisId}/`), 'devis')).etude_params
  expect(etudeAvant.mode_pompe).toBe('neuve')

  // Rouvrir, ré-enregistrer sans rien toucher.
  await page.goto(`/ventes/devis/nouveau?edit=${devisId}`)
  await expect(page.getByTestId('bloc-cas-pompe')).toBeVisible({ timeout: 45_000 })
  await expect(page.locator('#gen-besoin-volume')).toHaveValue('40')
  const sauvegarde = page.waitForResponse((r) => r.request().method() !== 'GET'
    && new RegExp(`/ventes/devis/${devisId}/replace-lines/`).test(new URL(r.url()).pathname)
    && r.status() < 300, { timeout: 60_000 })
  await page.getByTestId('gen-barre-actions').getByRole('button', { name: 'Enregistrer les modifications' }).click()
  await sauvegarde
  // L'estampille de provenance du lead est REPOSÉE à chaque enregistrement
  // sans dérive (DC11/QJR106, ventes.domain.pipeline.estampiller_provenance) :
  // seule son heure `captured_at` change ; tout le reste doit être identique.
  const sansHeureDeCapture = (etude) => ({
    ...etude, provenance: etude?.provenance && { ...etude.provenance, captured_at: undefined },
  })
  await expect.poll(async () => {
    const relu = await json(await request.get(`${API}/ventes/devis/${devisId}/`), 'devis relu')
    return sansHeureDeCapture(relu.etude_params)
  }, { timeout: 30_000, message: 'etude_params identique après réouverture' })
    .toEqual(sansHeureDeCapture(etudeAvant))
})

test('AGR318 — /proposal : 3 pages au format complet, 1 page en une-page', async ({ request }) => {
  test.setTimeout(180_000)
  expect(devisId, 'le test de création doit précéder').toBeTruthy()
  const complet = await request.get(`${API}/ventes/devis/${devisId}/proposal/?pdf_mode=full`)
  expect(complet.status(), '/proposal full').toBe(200)
  expect(await nombrePagesPdf(await complet.body()), 'pages du format complet').toBe(3)
  const unePage = await request.get(`${API}/ventes/devis/${devisId}/proposal/?pdf_mode=onepage`)
  expect(unePage.status(), '/proposal onepage').toBe(200)
  expect(await nombrePagesPdf(await unePage.body()), 'pages de la une-page').toBe(1)
})

test('AGR318 — lien public : synthèse agricole, aucun chiffre résidentiel', async ({ request }) => {
  expect(devisId, 'le test de création doit précéder').toBeTruthy()
  const lien = await json(await request.post(`${API}/ventes/devis/${devisId}/share-link/`,
    { data: {} }), 'lien de partage')
  const jeton = lien.token_interne
  expect(jeton, 'jeton interne de la proposition').toBeTruthy()
  const data = await json(await request.get(`${API}/public/proposal/${jeton}/data/`),
    'données publiques')
  expect(data.synthese_agricole, 'synthese_agricole').toBeTruthy()
  expect(data.quote?.eco_s_ann ?? null, 'quote.eco_s_ann').toBeNull()
  expect(data.quote?.roi_s ?? null, 'quote.roi_s').toBeNull()
  const kpis = data.mode_kpis || {}
  expect('bassin_m3' in kpis, 'mode_kpis.bassin_m3').toBeFalsy()
  expect('fda_eligible' in kpis, 'mode_kpis.fda_eligible').toBeFalsy()
  // Aucun « 30 % » isolé : le taux de subvention n'est jamais promis seul.
  // D-AGR (docs/claude-memory/agricole-decisions-fondateur.md) : l'aide FDA est
  // servie comme une RÈGLE sans montant — son texte porte le taux AVEC ses
  // plafonds (« … 30 % …, plafonnée à 3 000 DH par hectare … »). L'autre
  // « 30 % » légitime est l'acompte de l'échéancier (« Acompte à la commande : 30% »).
  const texte = JSON.stringify(data)
  for (const m of texte.matchAll(/(^|[^\d.,])30\s?%/g)) {
    const avant = texte.slice(Math.max(0, m.index - 40), m.index + 1)
    const suite = texte.slice(m.index, m.index + 160)
    expect(/3[\s\u00a0\u202f,.]?000/.test(suite) || /Acompte/i.test(avant),
      `« 30 % » sans plafond ni acompte : ${avant}${suite}`).toBeTruthy()
  }
  expect(texte, 'aucun montant d’aide FDA chiffré').not.toMatch(/"montant_aide[^"]*":\s*\d/)

  test.info().annotations.push({ type: 'jeton', description: jeton })
})

test('AGR318 — page /proposition en FR et en AR (apps/web en dev, WEB_URL requis)', async ({ page, request }) => {
  expect(process.env.WEB_URL, 'WEB_URL (apps/web) non servi').toBeTruthy()
  expect(devisId, 'le test de création doit précéder').toBeTruthy()
  const lien = await json(await request.post(`${API}/ventes/devis/${devisId}/share-link/`,
    { data: {} }), 'lien de partage')
  // ATST30 — les montants de la page = ceux de `/data/` de la même proposition.
  const data = figuresDepuisProposition(await json(await request.get(
    `${API}/public/proposal/${lien.token_interne}/data/`), 'données publiques'))
  for (const langue of ['fr', 'ar']) {
    await page.goto(`${process.env.WEB_URL}/proposition/${lien.token_interne}`)
    await page.locator(`#prop-lang-${langue}`).click()
    // La chaîne de prix (ChainePrix) vit dans un pli <details> fermé : l'ouvrir comme le lecteur.
    await page.locator('[data-figure="total_ttc"]').first().waitFor({ state: 'attached', timeout: 30_000 })
    await page.locator('details:has([data-figure="total_ttc"])').evaluateAll((els) => els.forEach((d) => { d.open = true }))
    await expect(page.locator('[data-figure="total_ttc"]:visible').first()).toBeVisible({ timeout: 30_000 })
    const surfaces = { page: await lireFiguresPage(page), data }
    expect(comparer(surfaces), `/proposition (${langue}) ≠ /data/`).toEqual([])
    expect([...identitesComparees(surfaces)].some((id) => cleDe(id) === 'total_ttc'), 'total_ttc comparé').toBe(true)
    await test.info().attach(`proposition-${langue}`, {
      body: await page.screenshot({ fullPage: true }), contentType: 'image/png',
    })
  }
})
