// L5 Visites (05/12/2026) — acceptation en direct des critères K5 (parcours critique bout en bout) et K13 (une visite
// se voit et s'ouvre depuis le lead, la fiche client, le chantier, le calendrier, la carte et le devis : 6/6) de
// `docs/audits/l5-visites/contrat.md`, plus le parcours hors ligne de K12 (mesures + Terminer mis en file puis rejoués).
//
// Jouée par l'orchestrateur sur la pile locale (`scripts/acceptation.ps1 AVIS`, projet `acceptation`, jamais en CI).
// Gestes par l'ÉCRAN (sélecteurs par rôle / libellé / texte, aucun délai fixe) ; l'API ne pose que le décor (lead à
// GPS, devis brouillon chiffré, acceptation du devis APRÈS la visite pour faire naître client + chantier) et relit
// l'état serveur (clause de persistance).
//
// Partie téléphone : contexte 390×844 tactile (isMobile, Chromium). Le projet WebKit `mobile-safari` de
// `playwright.config.js` ne prend que `mobile.spec.js` et le projet `acceptation` est Desktop Chrome : jouer ces
// étapes sur WebKit demande une entrée de configuration (hors de ce fichier).
import { test, expect } from '@playwright/test'
import { groupe } from './_oracles.js'
import {
  lireJson, listeDe, telephoneMobileUnique, assurerSessionPage, isoDansJours, PNG_1PX, API_DJANGO,
} from '../helpers.js'

const etape = groupe('AVIS', [
  'AVIS1', 'AVIS2', 'AVIS3', 'AVIS4', 'AVIS10', 'AVIS11', 'AVIS14', 'AVIS15', 'AVIS16', 'AVIS18', 'AVIS19',
  'AVIS20', 'AVIS21', 'AVIS22', 'AVIS23', 'AVIS25', 'AVIS32', 'AVIS33',
])
test.describe.configure({ timeout: 420_000 })

const API = API_DJANGO
const V = `${API}/visites/visites`
const T = { timeout: 120_000 }
const HEURE = '10:00'
const DUREE = '45'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    try { localStorage.setItem('taqinor-pwa-install-dismissed', '1') } catch { /* mode privé */ }
    try { localStorage.setItem('taqinor:welcome:seen:v1', '1') } catch { /* mode privé */ }
  })
  await assurerSessionPage(page)
})

// ── décor ──────────────────────────────────────────────────────────────────────────────────────
const marque = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`

/** Lead résidentiel à GPS (la carte ne situe une visite que par le GPS du lead) + devis brouillon chiffré. */
async function decor(request) {
  const nom = `AVISL5 ${marque()}`
  const lead = await lireJson(await request.post(`${API}/crm/leads/`, {
    ...T,
    data: {
      nom, ville: 'Casablanca', telephone: telephoneMobileUnique(), type_installation: 'residentiel',
      facture_hiver: '800', gps_lat: '33.573100', gps_lng: '-7.589800',
    },
  }), 'lead')
  const produits = listeDe(await lireJson(await request.get(`${API}/stock/produits/?page_size=100`, T), 'catalogue'))
  const produit = produits.find((p) => parseFloat(p.prix_vente) > 0)
  expect(produit, 'catalogue sans produit chiffré — jouer `manage.py seed_catalogue`').toBeTruthy()
  const devis = await lireJson(await request.post(`${API}/ventes/devis/`, {
    ...T, data: { lead: lead.id, taux_tva: '20.00', mode_installation: 'residentiel' },
  }), 'devis')
  await lireJson(await request.post(`${API}/ventes/devis/${devis.id}/replace-lines/`, {
    ...T,
    data: {
      lignes: [{
        produit: produit.id, designation: produit.nom, quantite: '1.00', prix_unitaire: '20000.00',
        remise: '0.00', taux_tva: '20.00', type_ligne: 'produit', ordre: 0,
      }],
    },
  }), 'lignes du devis')
  return { lead, nom, devis: await lireJson(await request.get(`${API}/ventes/devis/${devis.id}/`, T), 'devis relu') }
}

const visite = async (request, id) => lireJson(await request.get(`${V}/${id}/`, T), 'visite relue')
const visiteDuLead = async (request, leadId) => {
  const lignes = listeDe(await lireJson(await request.get(`${V}/resume/?lead=${leadId}`, T), 'résumé du lead'))
  expect(lignes, 'une visite au résumé du lead').toHaveLength(1)
  return lignes[0]
}

/** Contexte « téléphone » : 390×844 tactile, session de l'admin, caméra en direct absente (le choix de fichier est
 *  le seul chemin de photo pilotable), GPS accordé (jalons et photos le demandent au mieux). */
async function telephone(page, testInfo, suivi) {
  const ctx = await page.context().browser().newContext({
    baseURL: testInfo.project.use.baseURL,
    storageState: testInfo.project.use.storageState,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    serviceWorkers: 'block',
    permissions: ['geolocation'],
    geolocation: { latitude: 33.5731, longitude: -7.5898, accuracy: 15 },
    locale: 'fr-FR',
  })
  await ctx.addInitScript(() => {
    try { localStorage.setItem('taqinor-pwa-install-dismissed', '1') } catch { /* mode privé */ }
    try { localStorage.setItem('taqinor:welcome:seen:v1', '1') } catch { /* mode privé */ }
    try { if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = undefined } catch { /* lecture seule */ }
  })
  const p = suivi.surveiller(await ctx.newPage())
  return { ctx, p }
}

/** Planifie par la vraie fenêtre de la fiche lead : date du jour, créneau 10:00 + 45 min, technicien = l'utilisateur connecté (choisi par son id). */
async function planifierDepuisLead(page, leadId) {
  const moi = await lireJson(await page.request.get(`${API}/auth/me/`, T), 'utilisateur connecté')
  await page.goto(`/crm/leads/${leadId}`)
  const tete = page.locator('section.lw-section[data-nav-id="visite"] .lw-section-head')
  await expect(tete, 'section « Visite technique » de la fiche').toBeVisible({ timeout: 30_000 })
  if ((await tete.getAttribute('aria-expanded')) === 'false') await tete.click()
  await page.getByRole('button', { name: 'Planifier la visite technique' }).click()
  const fenetre = page.getByRole('dialog', { name: 'Planifier la visite technique' })
  await expect(fenetre).toBeVisible()
  await fenetre.getByLabel('Date prévue').fill(isoDansJours(0))
  await fenetre.getByLabel('Heure de début').fill(HEURE)
  await fenetre.getByLabel('Durée (minutes)').fill(DUREE)
  // La liste des techniciens se charge à l'ouverture de la fenêtre : attendre l'option de l'utilisateur.
  const technicien = fenetre.getByLabel('Technicien', { exact: true })
  await expect(technicien.locator(`option[value="${moi.id}"]`)).toHaveCount(1)
  await technicien.selectOption(String(moi.id))
  await fenetre.getByRole('button', { name: 'Planifier la visite', exact: true }).click()
  await expect(page.getByText(/Visite planifiée|La visite est planifiée/).first()).toBeVisible()
  await expect(fenetre).toBeHidden()
  await expect(page.getByTestId('section-visite-row').first()).toBeVisible()
}

/** Photos requises d'une catégorie par l'écran : « Ajouter une photo » → choix de fichier → slot « OK ». */
async function photosDeCategorie(p, bloc) {
  await p.getByRole('tab', { name: bloc.libelle, exact: true }).click()
  for (const slot of bloc.slots.filter((s) => s.requis)) {
    const tuile = p.getByTestId(`visite-slot-${slot.code}`)
    await tuile.getByRole('button', { name: 'Ajouter une photo' }).click()
    const n = Math.max(1, slot.min_photos || 1)
    await tuile.getByTestId('camera-file-fallback').setInputFiles(Array.from({ length: n }, (_, i) => ({
      name: `${slot.code}-${i}.png`, mimeType: 'image/png', buffer: PNG_1PX,
    })))
    await expect(tuile.getByText('OK', { exact: true }), `slot « ${slot.libelle} » complet`).toBeVisible({ timeout: 60_000 })
    const fermer = tuile.getByRole('button', { name: 'Fermer', exact: true })
    if (await fermer.isVisible()) await fermer.click()
  }
}

/** Mesures requises des trois catégories, saisies et enregistrées par l'écran. */
async function mesuresParEcran(p) {
  const enregistrer = async (zone, categorie) => {
    await zone.getByRole('button', { name: 'Enregistrer les mesures' }).click()
    await expect(zone.getByText(/Mesures : Envoyé/), `mesures « ${categorie} » envoyées`).toBeVisible()
  }
  await p.getByRole('tab', { name: 'Toiture', exact: true }).click()
  const toit = p.getByTestId('visite-mesures-toiture')
  await toit.getByLabel(/^Longueur de la zone utile/).fill('12.5')
  await toit.getByLabel(/^Largeur de la zone utile/).fill('8')
  await toit.getByLabel(/^Pente/).fill('15')
  // T11/T16 (K8) — choix en boutons (plus de liste déroulante), jusqu'à 8 options.
  await toit.getByRole('group', { name: /^Orientation/ }).getByRole('button', { name: 'Sud', exact: true }).click()
  await toit.getByRole('group', { name: 'Type de couverture' }).getByRole('button', { name: 'Tuile', exact: true }).click()
  await toit.getByRole('group', { name: 'État de la couverture' }).getByRole('button', { name: 'Bon', exact: true }).click()
  await enregistrer(toit, 'toiture')

  await p.getByRole('tab', { name: 'Tableau électrique', exact: true }).click()
  const tab = p.getByTestId('visite-mesures-tableau')
  await tab.getByLabel(/^Calibre du disjoncteur principal/).fill('63')
  await tab.getByRole('group', { name: /^Type d.alimentation/ }).getByRole('button', { name: 'Monophasé', exact: true }).click()
  await tab.getByLabel(/^Emplacements libres au tableau/).fill('4')
  await enregistrer(tab, 'tableau')

  await p.getByRole('tab', { name: 'Emplacement onduleur', exact: true }).click()
  const loc = p.getByTestId('visite-mesures-local_onduleur')
  await loc.getByLabel(/^Largeur du mur libre/).fill('200')
  await loc.getByLabel(/^Hauteur du mur libre/).fill('250')
  await loc.getByLabel(/^Profondeur de dégagement/).fill('80')
  await loc.getByLabel(/^Distance jusqu.au tableau électrique/).fill('5')
  // AVIS328 — Oui / Non en boutons (plus de liste déroulante).
  await loc.getByRole('group', { name: 'Local abrité' }).getByRole('button', { name: 'Oui' }).click()
  // AVIS328 — Oui / Non en boutons (plus de liste déroulante).
  await loc.getByRole('group', { name: 'Local ventilé' }).getByRole('button', { name: 'Oui' }).click()
  await enregistrer(loc, 'local_onduleur')
}

// Mesures et photos posées par l'API (décor du parcours hors ligne, mêmes valeurs que `acvi.spec.js`).
const MESURES = {
  toiture: { longueur_m: 12.5, largeur_m: 8, pente_deg: 15, toit_plat: false, orientation: 'sud', type_couverture: 'tuile', etat_couverture: 'bon' },
  tableau: { calibre_disjoncteur_a: 63, type_alimentation: 'mono', emplacements_libres: 4 },
  local_onduleur: { largeur_mur_cm: 200, hauteur_mur_cm: 250, profondeur_degagement_cm: 80, distance_tableau_m: 5, local_abrite: true, local_ventile: true },
}
async function remplirParApi(request, id) {
  for (const [categorie, valeurs] of Object.entries(MESURES)) {
    await lireJson(await request.patch(`${V}/${id}/mesures/`, { ...T, data: { categorie, valeurs } }), `mesures ${categorie}`)
  }
  const v = await visite(request, id)
  for (const bloc of v.checklist) {
    for (const slot of bloc.slots.filter((s) => s.requis)) {
      for (let i = 0; i < (slot.min_photos || 1); i += 1) {
        await lireJson(await request.post(`${V}/${id}/photos/`, {
          ...T, multipart: { slot_code: slot.code, fichier: { name: `${slot.code}-${i}.png`, mimeType: 'image/png', buffer: PNG_1PX } },
        }), `photo ${slot.code}`)
      }
    }
  }
  return visite(request, id)
}

// ── P1 — K5 + K13 : planifier → Ma journée → En route → Arrivé → photos + mesures → Terminer → Valider → 6 coutures ──
etape('P1.1', ['AVIS1', 'AVIS2', 'AVIS3', 'AVIS4', 'AVIS10', 'AVIS11', 'AVIS14', 'AVIS15', 'AVIS16', 'AVIS18',
  'AVIS19', 'AVIS22', 'AVIS23', 'AVIS25', 'AVIS33'], async ({ page, suivi, testInfo }) => {
  const { request } = page
  const { lead, nom, devis } = await decor(request)

  // 1. Planifier depuis la fiche lead, avec le créneau (AVIS10, AVIS33, AVIS1).
  await planifierDepuisLead(page, lead.id)
  const resume = await visiteDuLead(request, lead.id)
  const id = resume.id
  expect([resume.heure_debut, resume.duree_minutes, resume.date_prevue], 'créneau servi (résumé)').toEqual([HEURE, Number(DUREE), isoDansJours(0)])
  expect(resume.url).toBe(`/visites/${id}`)
  const agregat = await visite(request, id)
  expect(agregat.heure_debut).toBe(HEURE)
  expect(agregat.fin_prevue, 'fin prévue = début + durée').toBeTruthy()
  expect(agregat.liens?.lead?.id, 'lien lead à l’agrégat (AVIS2)').toBe(lead.id)
  expect((agregat.liens?.devis || []).map((d) => d.id), 'devis du lead à l’agrégat').toContain(devis.id)

  // 2. K13 carte — calque « Visites terrain » (la carte ne situe que les visites actives : avant Terminer).
  const geo = page.waitForResponse((r) => r.url().includes('/reporting/geo/') && r.request().method() === 'GET')
  await page.goto('/carte')
  const points = (await (await geo).json()).points || []
  const point = points.find((x) => x.id === `visite-terrain-${id}`)
  expect(point, 'point « visite terrain » servi à la carte').toBeTruthy()
  expect(point.detail_path).toBe(`/visites/${id}`)
  // Le marqueur Leaflet n'a pas de nom accessible : l'ouverture se joue par son lien de détail servi.
  await page.goto(point.detail_path)
  await expect(page.getByTestId('visite-entete')).toBeVisible()

  // 3. Téléphone : Ma journée → En route → Arrivé → Ouvrir la visite (AVIS23).
  const { ctx, p } = await telephone(page, testInfo, suivi)
  try {
    await p.goto('/visites')
    await expect(p.getByRole('heading', { name: 'Ma journée' })).toBeVisible()
    const carte = p.getByTestId(`journee-visite-${id}`)
    await expect(carte).toBeVisible()
    await expect(carte).toContainText(nom)
    await expect(carte).toContainText(HEURE)
    await carte.getByRole('button', { name: 'En route', exact: true }).click()
    await expect(carte.getByRole('button', { name: 'Arrivé', exact: true })).toBeVisible()
    await carte.getByRole('button', { name: 'Arrivé', exact: true }).click()
    await expect(carte).toContainText(/Arrivé à \d{2}:\d{2}/)
    const apresJalons = await visite(request, id)
    expect(apresJalons.en_route_le, 'en route horodaté').toBeTruthy()
    expect(apresJalons.arrivee_le, 'arrivée horodatée').toBeTruthy()
    await expect(p.getByRole('button', { name: /^Reprendre la visite en cours/ }).first()).toBeVisible()
    // Arrivé : la carte mise en avant offre « Reprendre la visite en cours » ; une carte de la liste (quand une
    // autre visite occupe la mise en avant) garde « Ouvrir la visite ». Les deux ouvrent la visite.
    await carte.getByRole('button', { name: /^(Reprendre la visite en cours|Ouvrir la visite)/ }).first().click()
    await expect(p).toHaveURL(new RegExp(`/visites/${id}$`))

    // 4. Photos obligatoires + mesures par l'écran, puis Vérifier et terminer (AVIS22).
    const avant = await visite(request, id)
    for (const bloc of avant.checklist.filter((b) => b.slots.some((s) => s.requis))) await photosDeCategorie(p, bloc)
    await mesuresParEcran(p)
    await expect.poll(async () => (await visite(request, id)).completude.complet, { timeout: 60_000 }).toBe(true)
    await p.reload()
    const barre = p.getByTestId('visite-barre-terminer')
    await barre.getByRole('button', { name: 'Vérifier et terminer' }).click()
    await expect(p.getByRole('heading', { name: 'Vérifier avant de terminer' })).toBeVisible()
    await p.getByRole('button', { name: /^Terminer (la visite|sans qualification)$/ }).click()
    await expect(p.getByRole('heading', { name: 'Visite envoyée au bureau d’études' })).toBeVisible()
  } finally {
    await ctx.close()
  }
  expect((await visite(request, id)).statut, 'persistance : terminée').toBe('terminee')

  // 5. Revue bureau → Valider (AVIS25).
  await page.goto('/visites/revue')
  await page.getByRole('button', { name: new RegExp(nom) }).first().click()
  await expect(page.getByTestId('visite-completude')).toContainText(/100\s?%/)
  await page.getByRole('button', { name: 'Valider (feu vert)' }).click()
  await expect(page.getByText('Visite validée — feu vert calepinage.').first()).toBeVisible()
  expect((await visite(request, id)).statut, 'persistance : validée').toBe('validee')

  // Le client signe : devis accepté → client + chantier (décor des deux coutures suivantes).
  await lireJson(await request.post(`${API}/ventes/devis/${devis.id}/accepter/`, { ...T, data: { nom } }), 'acceptation du devis')
  const chantier = await lireJson(await request.post(`${API}/installations/chantiers/creer-depuis-devis/`, {
    ...T, data: { devis: devis.id },
  }), 'chantier du devis')
  const liens = (await visite(request, id)).liens
  expect(liens.client?.id, 'client lié à la visite').toBeTruthy()
  expect(liens.chantier?.id, 'chantier lié à la visite').toBe(chantier.id)

  const ouvre = async (lien) => {
    await expect(lien).toHaveAttribute('href', `/visites/${id}`)
    await lien.click()
    await expect(page).toHaveURL(new RegExp(`/visites/${id}$`))
    await expect(page.getByTestId('visite-entete')).toBeVisible()
  }

  // 6. K13 lead — onglet « Visite » du rail : carte riche « Validée », créneau, « Ouvrir la visite » (AVIS11).
  await page.goto(`/crm/leads/${lead.id}`)
  await page.getByRole('tab', { name: 'Visite', exact: true }).click()
  const riche = page.getByTestId('visite-carte-riche')
  await expect(riche).toContainText('Validée')
  await expect(riche).toContainText(HEURE)
  await riche.getByRole('button', { name: 'Ouvrir la visite' }).click()
  await expect(page).toHaveURL(new RegExp(`/visites/${id}$`))

  // 7. K13 fiche client — section « Visites techniques » (AVIS14, AVIS3).
  await page.goto(`/crm?id=${liens.client.id}`)
  const blocClient = page.getByRole('region', { name: 'Visites techniques' })
  await expect(blocClient.getByTestId('visite-resume-ligne')).toContainText('Validée')
  await expect(blocClient.getByTestId('visite-resume-ligne')).toContainText(`${HEURE} (${DUREE} min)`)
  await ouvre(blocClient.getByRole('link', { name: 'Ouvrir' }).first())

  // 8. K13 chantier — bloc « Visite technique » : feu vert + aperçu de la visite validée (AVIS16).
  await page.goto(`/chantiers?id=${chantier.id}`)
  await expect(page.getByRole('dialog')).toBeVisible()
  // Fiche v2 (L5) : « Tout le détail » (onglets, champs, barre de commandes) est replié à l'ouverture.
  await page.getByRole('button', { name: 'Ouvrir tout le détail' }).click({ timeout: 60_000 })
  const blocChantier = page.getByRole('region', { name: 'Visite technique' })
  await expect(blocChantier.getByTestId('visite-chantier-feu')).toContainText('Feu vert')
  await expect(blocChantier.getByTestId('visite-validee-apercu')).toBeVisible()
  await ouvre(blocChantier.getByRole('link', { name: 'Ouvrir' }).first())

  // 9. K13 calendrier — l'entrée « Visite — <nom> » ouvre la visite (AVIS4, AVIS18).
  await page.goto('/calendrier')
  // Journée chargée : l'entrée peut être repliée derrière le « +N » de son jour (jamais supposé être
  // « aujourd'hui » du navigateur, dont le fuseau peut différer de la date posée) : on déplie tout.
  await expect(page.getByText(/Visite — /).first()).toBeVisible()
  const plus = page.locator('.cal-more')
  while (await plus.count()) await plus.first().click()
  await page.getByText(`Visite — ${nom}`).first().click()
  await expect(page).toHaveURL(new RegExp(`/visites/${id}$`))

  // 10. K13 devis — lien « Visite technique » de la ligne du devis (AVIS15).
  await page.goto(`/ventes/devis?q=${encodeURIComponent(devis.reference)}`)
  // Le lien « Visite technique : Validée (feu vert) · <date> » est dans « Détails », à côté du statut du devis.
  await page.getByRole('button', { name: /^Détails du statut/ }).first().click()
  await ouvre(page.getByRole('link', { name: /^Visite technique : Validée/ }).first())
})

// ── P2 — K12 : mode avion — mesures + Terminer mis en file sur l'appareil, rejoués au retour du réseau ───────────
etape('P2.1', ['AVIS20', 'AVIS21', 'AVIS32'], async ({ page, suivi, testInfo }) => {
  const { request } = page
  const { lead } = await decor(request)
  const cree = await lireJson(await request.post(`${V}/`, {
    ...T, data: { lead: lead.id, date_prevue: isoDansJours(0), heure_debut: HEURE, duree_minutes: Number(DUREE) },
  }), 'visite')
  const id = cree.id
  await lireJson(await request.post(`${V}/${id}/demarrer-route/`, { ...T, data: {} }), 'en route')
  await lireJson(await request.post(`${V}/${id}/arriver/`, { ...T, data: {} }), 'arrivé')
  expect((await remplirParApi(request, id)).completude.complet, 'visite complète avant le mode avion').toBe(true)

  // Toute requête API échoue par le réseau pendant le mode avion : échecs déclarés, seuls excusés.
  suivi.attendre(/\/api\/django\//, 'reseau')
  const { ctx, p } = await telephone(page, testInfo, suivi)
  try {
    await p.goto(`/visites/${id}`)
    await expect(p.getByTestId('visite-entete')).toBeVisible()
    await p.getByRole('tab', { name: 'Toiture', exact: true }).click()
    const toit = p.getByTestId('visite-mesures-toiture')
    await expect(toit.getByLabel(/^Longueur de la zone utile/)).toHaveValue('12.5')

    await ctx.setOffline(true)
    await toit.getByLabel(/^Longueur de la zone utile/).fill('13.75')
    await toit.getByRole('button', { name: 'Enregistrer les mesures' }).click()
    // AVIS301 — plus de message « mises en file » : l'état par élément le dit seul.
    await expect(toit.getByText(/Mesures : Enregistré sur l’appareil/)).toBeVisible()

    await p.getByTestId('visite-barre-terminer').getByRole('button', { name: 'Vérifier et terminer' }).click()
    await p.getByRole('button', { name: /^Terminer (la visite|sans qualification)$/ }).click()
    const enFile = p.getByTestId('visite-terminee-en-file')
    await expect(enFile).toBeVisible()
    await expect(enFile).toContainText('Terminer : Enregistré sur l’appareil')

    // Rien n'est parti : le serveur n'a vu ni la mesure ni Terminer.
    const pendant = await visite(request, id)
    expect(pendant.statut, 'Terminer pas encore reçu').not.toBe('terminee')
    expect(pendant.mesures.toiture.longueur_m, 'mesure pas encore reçue').toBe(12.5)

    await ctx.setOffline(false) // événement `online` : la file des visites se vide
    // Au retour du réseau, l'encart passe à « Envoyé » puis s'efface (la visite est terminée) : l'un ou l'autre.
    await expect.poll(async () => (await enFile.count()) === 0 || /Terminer : Envoyé/.test(await enFile.innerText().catch(() => '')),
      { timeout: 60_000 }).toBe(true)
    await expect.poll(async () => {
      const v = await visite(request, id)
      return [v.statut, v.mesures.toiture.longueur_m]
    }, { timeout: 60_000 }).toEqual(['terminee', 13.75])

    // Persistance : rechargée en ligne, la visite est terminée et rien ne reste en file sur l'appareil.
    await p.reload()
    await expect(p.getByTestId('visite-entete')).toContainText(/Terminée/)
    await expect(p.getByText(/Enregistré sur l’appareil/)).toHaveCount(0)
  } finally {
    await ctx.close()
  }
})
