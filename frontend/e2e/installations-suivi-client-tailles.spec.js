// ACHT1406 relecture 2 (T2-1, T2-4, T2-5) — page PUBLIQUE de suivi du client, rendue par la vraie application
// construite, de 320 × 568 à 430 × 932 : la page défile, rien n'est écrasé, chaque geste est atteignable.
// Nouveau fichier car : seul un navigateur mesure une mise en page (jsdom n'en fait pas). Réponse de l'API =
// l'exemple COMMITTÉ du contrat ; aucune donnée semée lue ni écrite, aucune session.
import { readFileSync } from 'node:fs'
import { test, expect } from '@playwright/test'

const CONTRAT = JSON.parse(readFileSync(
  new URL('../../backend/django_core/apps/installations/contract_samples/chantier_suivi_client.json', import.meta.url), 'utf8'))
const API = '**/public/installations/intervention/JETON-ESSAI/'
const TAILLES = [[320, 568], [360, 640], [375, 553], [375, 667], [390, 664], [390, 700], [390, 844], [412, 780], [430, 932]]
const sansPhoto = CONTRAT.exemple.nouvelles.filter((n) => n.type !== 'photo')
const suivi = (confirmation) => ({ ...CONTRAT.exemple, societe: { ...CONTRAT.exemple.societe, nom: 'TAQINOR Démo' }, conseiller: null,
  nouvelles: sansPhoto, pose: { ...CONTRAT.exemple.pose, confirmation_client: confirmation } })
const A_CONFIRMER = CONTRAT.exemple.pose.confirmation_client
const CONFIRMEE = CONTRAT.exemple_confirmation_confirmee

test.use({ storageState: { cookies: [], origins: [] } })

async function ouvrir(page, [width, height], reponse) {
  await page.setViewportSize({ width, height })
  await page.route(API, (route) => route.fulfill({ json: reponse }))
  await page.goto('/intervention/JETON-ESSAI')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}

// Rien de coupé : chaque bloc tient son contenu ; la page ne déborde pas en largeur.
const coupes = (page) => page.evaluate(() => {
  const blocs = [...document.querySelectorAll('.ch-suivi > *, .ch-suivi__confirmer, .ch-suivi__appel')]
    .filter((b) => b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 1).map((b) => b.className)
  if (document.documentElement.scrollWidth > window.innerWidth) blocs.push('page trop large')
  return blocs
})

// Atteignable au doigt : amené à l'écran par défilement, le point central appartient bien à l'élément.
async function atteignable(page, cible) {
  await cible.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }))
  expect(await cible.evaluate((e) => {
    const r = e.getBoundingClientRect()
    const vu = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    return r.top >= 0 && r.bottom <= window.innerHeight && (vu === e || e.contains(vu))
  }), `geste hors d'atteinte : ${await cible.innerText()}`).toBe(true)
}
// Nombre de lignes de TEXTE (le pictogramme ne compte pas) : deux hauts à plus de 8 px = deux lignes.
const lignes = (cible) => cible.evaluate((e) => {
  const hauts = []
  const marche = document.createTreeWalker(e, NodeFilter.SHOW_TEXT)
  while (marche.nextNode()) {
    const r = document.createRange()
    r.selectNodeContents(marche.currentNode)
    hauts.push(...[...r.getClientRects()].filter((x) => x.width > 0).map((x) => x.top))
  }
  return hauts.sort((x, y) => x - y).filter((h, i, t) => i === 0 || h - t[i - 1] > 8).length
})

const RAPPORT = { statut: 'terminee', type_intervention_display: 'Pose', chantier_reference: 'CHT-202612-0004', site_ville: 'Mohammedia',
  date_realisee: '2026-12-16', equipe: ['Hamza', 'Karim'], photos: { avant: [], pendant: [], apres: [{ libelle: 'Toiture, vue du sud', url: '/x.jpg' }] },
  consommation: [{ designation: 'Câble solaire 6 mm² double isolation, rouge et noir', quantite_utilisee: '42' }],
  reserves: [{ description: 'Goulotte à reprendre côté garage', statut: 'Ouverte' }], signataire_nom: 'M. Bennani',
  signe_le: '2026-12-16T16:00:00Z', pdf_url: '/pdf/' }
for (const taille of [[320, 568], [390, 844], [1280, 800]]) {
  test(`${taille.join(' × ')} — compte rendu : mis en forme, rien de coupé`, async ({ page }) => {
    await page.setViewportSize({ width: taille[0], height: taille[1] })
    await page.route('**/public/installations/intervention-rapport/JETON-ESSAI/', (route) => route.fulfill({ json: RAPPORT }))
    await page.goto('/intervention-rapport/JETON-ESSAI')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pose')
    await page.evaluate(() => document.fonts.ready)
    expect(await coupes(page)).toEqual([])
    const carte = page.getByTestId('rapport-equipe')
    await expect(carte).not.toHaveCSS('border-radius', '0px')
    await expect(carte).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    await atteignable(page, page.getByRole('link', { name: /Télécharger/ }))
    await atteignable(page, page.getByTestId('rapport-signature'))
  })
}

for (const taille of TAILLES) {
  const nom = taille.join(' × ')

  test(`${nom} — à confirmer : rien de coupé, tout s'atteint`, async ({ page }) => {
    await ouvrir(page, taille, { statut: 'planifiee', suivi_client: suivi(A_CONFIRMER) })
    expect(await coupes(page)).toEqual([])
    const confirmer = page.getByRole('button', { name: /^Confirmer la pose du / })
    await atteignable(page, page.getByRole('heading', { level: 1 }))
    await atteignable(page, confirmer)
    await atteignable(page, page.getByRole('button', { name: 'Proposer une autre date' }))
    await atteignable(page, page.getByRole('link', { name: 'Appeler' }))
    expect(await lignes(confirmer), 'le geste puis sa date : deux lignes, jamais trois').toBe(2)
    expect(await lignes(page.locator('.ch-suivi__date')), 'la date tient entière sur une ligne').toBe(1)
    // le vrai geste de défilement mène jusqu'au bas du contenu
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    const reste = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)
    if (reste > 0) {
      await page.mouse.move(taille[0] / 2, 200)
      await page.mouse.wheel(0, 3000)
      await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBeGreaterThanOrEqual(reste - 1)
    }
    const [bas, pied] = await page.evaluate(() => [
      document.querySelector('.ch-suivi__contact').previousElementSibling.getBoundingClientRect().bottom,
      document.querySelector('.ch-suivi__contact').getBoundingClientRect()].map((r) => (typeof r === 'number' ? r : r.top)))
    expect(bas, 'la dernière carte ne reste pas sous le pied').toBeLessThanOrEqual(pied + 1)
  })

  test(`${nom} — confirmée, formulaire ouvert, équipe en route : rien de coupé`, async ({ page }) => {
    await ouvrir(page, taille, { statut: 'planifiee', suivi_client: suivi(CONFIRMEE) })
    expect(await coupes(page)).toEqual([])
    const proposer = page.getByRole('button', { name: 'Proposer une autre date' })
    await atteignable(page, proposer)
    await proposer.click()
    expect(await coupes(page)).toEqual([])
    await atteignable(page, page.getByLabel('Quel jour vous conviendrait pour la pose ?'))
    await atteignable(page, page.getByRole('button', { name: 'Envoyer cette date' }))
    await atteignable(page, page.getByRole('button', { name: 'Annuler' }))

    await page.unroute(API)
    const sansFenetre = suivi(null)
    sansFenetre.pose = { ...sansFenetre.pose, fenetre_debut: null, fenetre_fin: null }
    await ouvrir(page, taille, { statut: 'en_route', date_prevue: '2099-12-28', fenetre_debut: '09:00:00', fenetre_fin: '10:00:00',
      suivi_client: sansFenetre })
    expect(await coupes(page)).toEqual([])
    // T2-4 — « entre 9 h et 10 h » ne se coupe jamais
    const plage = await page.evaluate(() => {
      const span = [...document.querySelectorAll('.ch-suivi__detail > span')].find((e) => e.textContent.includes('entre'))
      const texte = span.firstChild
      const r = document.createRange()
      r.setStart(texte, texte.data.indexOf('entre'))
      r.setEnd(texte, texte.data.length)
      return r.getClientRects().length
    })
    expect(plage, 'la plage horaire tient sur une ligne').toBe(1)
  })
}
