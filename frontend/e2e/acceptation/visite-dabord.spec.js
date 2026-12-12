// L5 « visite d'abord, signature après » (12/12/2026) — acceptation en direct du parcours critique K5 de
// `docs/audits/l5-visite-dabord/CONTRAT.md` : devis résidentiel envoyé (non final) → le client demande sa visite
// gratuite sur la page publique → la demande arrive à la commerciale (1 note, 1 touche, aucune visite créée) →
// signature publique refusée (409 `visite_avant_signature`) → visite notée faite en un geste (`terminer
// {constat: true}`) → « Devis final » coché → `signature_ouverte` vrai → le client signe sur le MÊME lien.
//
// Jouée par l'orchestrateur sur la pile locale (`scripts/acceptation.ps1 CADV`, projet `acceptation`, jamais en CI).
// La page client est `apps/web` servie EN LOCAL (`E2E_WEB_BASE`, sinon `WEB_URL` de la CI ; PUBLIC_API_BASE = le
// Django de la pile), jamais la prod. Le décor (lead, devis, envoi) passe par l'API ; les gestes du CLIENT passent
// par la vraie page (créneau coché, « Demander ma visite gratuite », formulaire de signature) ; l'état serveur est
// relu par l'API et le shell Django (`E2E_DJANGO_EXEC`) — clause de persistance : la page est rechargée après chaque
// geste. Chaque passage crée son propre lead à numéro UNIQUE (`telephoneMobileUnique`) : la règle STOP étendue au
// même numéro ne peut pas contaminer un autre lead.
//
// Étapes suivantes (une par tâche ou par paire cohérente, chacune avec son propre décor) :
//   CADV127       les charges SERVIES (proposition, demande de visite, refus de signature) ont les formes du contrat ;
//   CADV134+124   « Visite faite » touché sur l'onglet Visite du lead à 390 px, puis « Devis final » coché depuis
//                 l'écran de la visite (`/visites/<id>`) ;
//   CADV141       première ligne du script d'appel : la demande du client, ou « Proposer la visite » ;
//   CADV135+137   entrées de la page client vers le bloc visite (libellés par état) et jours de la logique pure ;
//   CADV139+140   textes J1/J2/J7/J14 SERVIS pour les touches ouvertes d'un lead neuf, ligne éditée servie telle
//                 quelle, migration 0150 rejouée (aller, 2ᵉ passage, retour) dans une transaction annulée.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, expect } from '@playwright/test'
import { groupe } from './_oracles.js'
import { RACINE } from './_enregistrement.js'
import { py, fermerDjangoApresTout } from './_django.js'
import { lireJson, listeDe, telephoneMobileUnique, assurerSessionPage, isoDansJours, API_DJANGO as API } from '../helpers.js'
// CADV135 — la logique PURE de la page (aucun import : module autonome), lue telle que le site la sert.
import { joursAProposer, joursOuvres, jourCasablanca, MOMENTS_VISITE } from '../../../apps/web/src/lib/proposition/visite.ts'

const etape = groupe('CADV', ['CADV124', 'CADV127', 'CADV128', 'CADV129', 'CADV130', 'CADV131', 'CADV132', 'CADV133',
  'CADV134', 'CADV135', 'CADV136', 'CADV137', 'CADV139', 'CADV140', 'CADV141'])
fermerDjangoApresTout()
test.describe.configure({ timeout: 420_000 })
const T = { timeout: 120_000 }

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    try { localStorage.setItem('taqinor-pwa-install-dismissed', '1') } catch { /* mode privé */ }
    try { localStorage.setItem('taqinor:welcome:seen:v1', '1') } catch { /* mode privé */ }
  })
  await assurerSessionPage(page)
})

const marque = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`
const web = () => {
  const w = process.env.E2E_WEB_BASE || process.env.WEB_URL
  expect(w, 'E2E_WEB_BASE (ou WEB_URL) absent : apps/web (page client) non servie').toBeTruthy()
  expect(w, 'jamais la prod').toMatch(/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?/)
  return w.replace(/\/$/, '')
}

/** Lead résidentiel (numéro unique) + devis chiffré envoyé par lien : rend { lead, devis, jeton }. */
async function devisEnvoye(r) {
  const m = marque()
  const lead = await lireJson(await r.post(`${API}/crm/leads/`, { ...T, data: {
    nom: `VDAB ${m}`, prenom: 'Karim', ville: 'Casablanca', telephone: telephoneMobileUnique(), type_installation: 'residentiel', facture_hiver: '900',
  } }), 'lead')
  // Le moteur de la proposition refuse un devis sans onduleur (règle de sécurité du builder) : panneaux + onduleur
  // réseau du catalogue semé (`seed_catalogue`), reconnus par leur désignation comme le fait `quote_engine/builder.py`.
  const produits = listeDe(await lireJson(await r.get(`${API}/stock/produits/?page_size=200`, T), 'catalogue'))
  const chiffre = (re) => produits.find((p) => re.test(p.nom) && parseFloat(p.prix_vente) > 0)
  const panneau = chiffre(/^Panneau/i)
  const onduleur = chiffre(/^Onduleur r[ée]seau/i)
  expect(panneau && onduleur, 'catalogue sans panneau ou onduleur réseau chiffré — jouer `manage.py seed_catalogue`').toBeTruthy()
  const ligne = (p, q, ordre) => ({ produit: p.id, designation: p.nom, quantite: q, prix_unitaire: p.prix_vente, remise: '0.00', taux_tva: '20.00', type_ligne: 'produit', ordre })
  const devis = await lireJson(await r.post(`${API}/ventes/devis/atomic/`, { ...T, data: {
    lead: lead.id, taux_tva: '20.00', remise_globale: '0', mode_installation: 'residentiel',
    lignes: [ligne(panneau, '10.00', 0), ligne(onduleur, '1.00', 1)],
  } }), 'devis')
  const lien = await lireJson(await r.post(`${API}/ventes/devis/${devis.id}/share-link/`, { ...T, data: { envoi: true } }), 'envoi')
  return { lead, devis, jeton: lien.token }
}

/** État serveur du lead : notes « Demande de visite », touches « planifier la visite » ouvertes, visites, notifications. */
const etatLead = (leadId) => py(`from apps.crm.models import LeadActivity
from apps.crm.models_cadence import RelanceEtape
from apps.visites.models import VisiteTerrain
from apps.notifications.models import Notification
n = list(Notification.objects.filter(event_type='client_contact_request', link__contains='lead=${Number(leadId)}').values_list('recipient_id', flat=True))
sortie({
  'notes': LeadActivity.objects.filter(lead_id=${Number(leadId)}, body__startswith='Demande de visite').count(),
  'touches': RelanceEtape.objects.filter(lead_id=${Number(leadId)}, template_cle='appel_planifier_visite').exclude(statut='annulee').count(),
  'visites': VisiteTerrain.objects.filter(lead_id=${Number(leadId)}).count(),
  'notifs': len(n), 'destinataires': len(set(n)),
})`)

const visiteClient = async (r, jeton) => (await lireJson(await r.get(`${API}/ventes/proposal/${jeton}/`, T), 'proposition publique')).visite_client

async function nettoyer(r, { devis, lead }) {
  const sup = await r.delete(`${API}/ventes/devis/${devis}/`, T).catch(() => null)
  if (!sup || !sup.ok()) await r.patch(`${API}/ventes/devis/${devis}/`, { ...T, data: { is_active: false } }).catch(() => null)
  await r.delete(`${API}/crm/leads/${lead}/`, T).catch(() => null)
}

// ── K5 — parcours critique : demande → visite faite → devis final → signature, sur le même lien ──────────────────
etape('K5.parcours_visite_dabord', ['CADV128', 'CADV129', 'CADV130', 'CADV131', 'CADV132', 'CADV133', 'CADV136'], async ({ page, suivi }) => {
  const base = web()
  const r = page.request
  const x = await devisEnvoye(r)
  try {
    // (0) Devis envoyé, non final : page « à demander », aucun formulaire de signature.
    expect(await visiteClient(r, x.jeton)).toMatchObject({ etat: 'a_demander', signature_ouverte: false })
    const client = suivi.surveiller(await page.context().newPage())
    const rep = await client.goto(`${base}/proposition/${x.jeton}`, { waitUntil: 'domcontentloaded', timeout: 120_000 })
    expect(rep.status()).toBe(200)
    await expect(client.locator('[data-visite-technique="a_demander"]')).toBeVisible({ timeout: 60_000 })
    await expect(client.locator('#sign-form'), 'aucune signature sur un devis non final').toHaveCount(0)

    // (1) Le client coche UN créneau et envoie, sur la vraie page (proxy same-origin /api/proposition-visite).
    const pastille = client.locator('#visite-jours label.creneau').first()
    const creneau = await pastille.locator('input').getAttribute('value')
    await pastille.click()
    await expect(pastille.locator('input')).toBeChecked()
    const envoi = client.waitForResponse((res) => /\/api\/proposition-visite$/.test(new URL(res.url()).pathname) && res.request().method() === 'POST', T)
    await client.locator('#visite-envoyer').click()
    expect((await envoi).status(), 'demande de visite acceptée').toBe(200)
    await expect(client.locator('#visite-demandee'), 'confirmation sans rechargement').toBeVisible()
    await client.reload({ waitUntil: 'domcontentloaded' })
    await expect(client.locator('[data-visite-technique="demandee"]'), 'état « demandée » après rechargement').toBeVisible({ timeout: 60_000 })
    expect(await visiteClient(r, x.jeton)).toMatchObject({ etat: 'demandee', signature_ouverte: false })

    // (2) Double envoi identique : rien de plus (une note, une touche, une notification par destinataire, AUCUNE visite).
    const [jour, moment] = creneau.split('|')
    const bis = await lireJson(await r.post(`${API}/ventes/proposal/${x.jeton}/visite/`, { ...T, data: { creneaux: [{ jour, moment }] } }), 'double envoi')
    expect(bis.already_sent, 'double envoi reconnu').toBe(true)
    const etat = await etatLead(x.lead.id)
    expect(etat, `demande notée une seule fois, sans visite (${JSON.stringify(etat)})`).toMatchObject({ notes: 1, touches: 1, visites: 0 })
    expect(etat.notifs, 'la commerciale est notifiée').toBeGreaterThanOrEqual(1)
    expect(etat.notifs, 'une seule notification par destinataire').toBe(etat.destinataires)
    expect(listeDe(await lireJson(await r.get(`${API}/visites/visites/resume/?lead=${x.lead.id}`, T), 'visites du lead')), 'aucune fiche de visite créée').toHaveLength(0)

    // (3) Signature publique refusée avant le devis final : 409 `visite_avant_signature`, phrase française.
    suivi.attendre(/\/ventes\/proposal\/[^/]+\/accept\/$/, 409)
    // Corps complet (nom + consentement explicite, QX9) : sans lui la route répond 400 AVANT la garde de visite.
    const refus = await r.post(`${API}/ventes/proposal/${x.jeton}/accept/`, { ...T, data: { nom: 'Client Essai', consent_esign: true } })
    expect(refus.status()).toBe(409)
    const corpsRefus = await refus.json()
    expect(corpsRefus.code).toBe('visite_avant_signature')
    expect(String(corpsRefus.detail)).toMatch(/visite/i)
    expect((await lireJson(await r.get(`${API}/ventes/devis/${x.devis.id}/`, T), 'devis')).statut, 'devis resté envoyé').toBe('envoye')

    // (4) Visite créée puis notée faite en un geste (`terminer {constat: true}`) : `faite`, signature encore fermée.
    const visite = await lireJson(await r.post(`${API}/visites/visites/`, { ...T, data: { lead: x.lead.id, date_prevue: isoDansJours(0) } }), 'visite du jour')
    const faite = await lireJson(await r.post(`${API}/visites/visites/${visite.id}/terminer/`, { ...T, data: { constat: true } }), '« Visite faite »')
    expect(faite.statut).toBe('terminee')
    expect(await visiteClient(r, x.jeton)).toMatchObject({ etat: 'faite', signature_ouverte: false })

    // (5) « Devis final » coché : la charge publique ouvre la signature.
    await lireJson(await r.patch(`${API}/ventes/devis/${x.devis.id}/etude-params/`, { ...T, data: { devis_final: true } }), '« Devis final »')
    expect(await visiteClient(r, x.jeton)).toMatchObject({ signature_ouverte: true })

    // (6) Le client signe sur le MÊME lien, par le formulaire de la page.
    await client.reload({ waitUntil: 'domcontentloaded' })
    const form = client.locator('#sign-form')
    await expect(form, 'formulaire de signature revenu').toBeVisible({ timeout: 60_000 })
    await form.locator('input[name="nom"]').fill('Client Essai VDAB')
    await form.locator('input[name="accord"]').check()
    const signe = client.waitForResponse((res) => /\/api\/proposition-accept$/.test(new URL(res.url()).pathname) && res.request().method() === 'POST', T)
    await form.locator('button[type="submit"]').click()
    expect((await signe).status(), 'signature acceptée').toBeLessThan(300)
    await expect(client.getByText(/Devis accepté/).first()).toBeVisible({ timeout: 30_000 })
    expect((await lireJson(await r.get(`${API}/ventes/devis/${x.devis.id}/`, T), 'devis signé')).statut, 'devis accepté en base').toBe('accepte')
    await client.reload({ waitUntil: 'domcontentloaded' })
    await expect(client.getByText(/Devis accepté/).first(), 'persistance : la page rechargée reste acceptée').toBeVisible({ timeout: 60_000 })
  } finally {
    await nettoyer(r, { devis: x.devis.id, lead: x.lead.id })
  }
})

// ── Outils des étapes suivantes ─────────────────────────────────────────────────────────────────────────────────────
const contextesTelephone = []
test.afterEach(async () => { for (const c of contextesTelephone.splice(0)) await c.close().catch(() => undefined) })

/** Contexte « téléphone » 390 × 844 tactile, même session (admin) que le contexte du test, surveillé par les oracles.
 *  La page du fixture est fermée : la capture de l'étape est celle du téléphone. */
async function telephone(page, context, suivi, testInfo) {
  const ctx = await context.browser().newContext({
    baseURL: testInfo.project.use.baseURL, storageState: await context.storageState(),
    viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
    locale: 'fr-FR', timezoneId: 'Africa/Casablanca', serviceWorkers: 'block',
  })
  contextesTelephone.push(ctx)
  await ctx.addInitScript(() => {
    try { localStorage.setItem('taqinor-pwa-install-dismissed', '1') } catch { /* mode privé */ }
    try { localStorage.setItem('taqinor:welcome:seen:v1', '1') } catch { /* mode privé */ }
  })
  await page.close()
  return suivi.surveiller(await ctx.newPage())
}

const sansDefilementHorizontal = async (p) => expect(
  await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'aucun défilement horizontal à 390 px').toBeLessThanOrEqual(0)

/** Forme d'un objet : ses clés triées et le type de chaque valeur (null, array, string, boolean, number, object). */
const forme = (o) => Object.fromEntries(Object.keys(o || {}).sort().map((k) => [k,
  o[k] === null ? 'null' : Array.isArray(o[k]) ? 'array' : typeof o[k]]))
const contrat = (chemin) => JSON.parse(readFileSync(join(RACINE, chemin), 'utf8'))

const visiteDuJour = async (r, leadId, extra = {}) => lireJson(await r.post(`${API}/visites/visites/`, { ...T, data: {
  lead: leadId, date_prevue: isoDansJours(0), ...extra } }), 'visite')

// ── CADV127 — les charges SERVIES ont les formes du contrat (proposition, demande de visite, refus de signature) ──────
etape('CADV127.formes_servies_du_contrat', ['CADV127'], async ({ context }) => {
  const r = context.request
  const cData = contrat('backend/django_core/apps/ventes/contract_samples/proposal_data.json').ajout_cadv127_visite_client
  const cVisite = contrat('backend/django_core/apps/ventes/contract_samples/proposal_visite.json')
  const cAccept = contrat('backend/django_core/apps/ventes/contract_samples/proposal_accept.json').ajout_cadv127_refus_visite
  // Jumeaux web JSON-égaux (le site lit ses propres copies).
  for (const f of ['proposal_data.json', 'proposal_accept.json', 'proposal_visite.json']) {
    expect(contrat(`apps/web/src/contract_samples/${f}`), `jumeau web de ${f}`).toEqual(contrat(`backend/django_core/apps/ventes/contract_samples/${f}`))
  }
  const x = await devisEnvoye(r)
  try {
    const servi = async () => visiteClient(r, x.jeton)
    const poster = (data) => r.post(`${API}/ventes/proposal/${x.jeton}/visite/`, { ...T, data })
    const v0 = await servi()
    expect(forme(v0), 'à demander').toEqual(forme(cData.exemple_a_demander))
    expect(v0).toMatchObject({ etat: 'a_demander', date_prevue: null, heure_debut: null, signature_ouverte: false })
    expect(v0.jours_proposes).toHaveLength(cData.exemple_a_demander.jours_proposes.length)
    // 400 « 1 à 3 créneaux », puis 400 jour refusé (aujourd'hui n'est jamais proposé).
    const vide = await poster({ creneaux: [] })
    expect(vide.status()).toBe(400)
    const corpsVide = await vide.json()
    expect(forme(corpsVide), '400 créneaux').toEqual(forme(cVisite.reponse_400))
    expect(corpsVide.champ).toBe(cVisite.reponse_400.champ)
    const jourHors = isoDansJours(0)
    expect(v0.jours_proposes, 'le jour même n\'est pas proposé').not.toContain(jourHors)
    const hors = await poster({ creneaux: [{ jour: jourHors, moment: 'matin' }] })
    expect(hors.status()).toBe(400)
    const corpsHors = await hors.json()
    expect(forme(corpsHors), '400 jour refusé').toEqual(forme(cVisite.reponse_400_jour))
    expect(corpsHors.jour_refuse).toBe(jourHors)
    // 200, puis le même envoi : `already_sent`.
    const creneaux = [{ jour: v0.jours_proposes[0], moment: 'matin' }]
    const ok = await lireJson(await poster({ creneaux }), 'demande')
    expect(forme(ok), '200').toEqual(forme(cVisite.reponse_200))
    expect(ok.already_sent).toBe(false)
    const bis = await lireJson(await poster({ creneaux }), 'double envoi')
    expect(forme(bis), '200 déjà envoyée').toEqual(forme(cVisite.reponse_200_deja_envoyee))
    expect(bis.already_sent).toBe(true)
    const v1 = await servi()
    expect(forme(v1), 'demandée').toEqual(forme(cData.exemple_demandee))
    expect(v1.etat).toBe('demandee')
    // Visite datée avec heure : `planifiee`, date et heure servies.
    const visite = await lireJson(await r.post(`${API}/visites/visites/`, { ...T, data: {
      lead: x.lead.id, date_prevue: v0.jours_proposes[1], heure_debut: '10:00' } }), 'visite planifiée')
    const v2 = await servi()
    expect(forme(v2), 'planifiée').toEqual(forme(cData.exemple_planifiee))
    expect(v2).toMatchObject({ etat: 'planifiee', date_prevue: v0.jours_proposes[1], heure_debut: '10:00', signature_ouverte: false })
    // Refus de signature : la réponse du contrat, mot pour mot.
    const refus = await r.post(`${API}/ventes/proposal/${x.jeton}/accept/`, { ...T, data: { nom: 'Client Essai', consent_esign: true } })
    expect(refus.status()).toBe(409)
    expect(await refus.json(), '409 visite_avant_signature').toEqual(cAccept.reponse_409)
    // Visite ramenée au jour même puis notée faite : `faite`, signature encore fermée.
    await lireJson(await r.patch(`${API}/visites/visites/${visite.id}/`, { ...T, data: { date_prevue: isoDansJours(0) } }), 'visite au jour même')
    await lireJson(await r.post(`${API}/visites/visites/${visite.id}/terminer/`, { ...T, data: { constat: true } }), 'visite faite')
    const v3 = await servi()
    expect(forme(v3), 'faite').toEqual(forme(cData.exemple_faite))
    expect(v3).toMatchObject({ etat: 'faite', date_prevue: null, heure_debut: null, signature_ouverte: false })
    await lireJson(await r.patch(`${API}/ventes/devis/${x.devis.id}/etude-params/`, { ...T, data: { devis_final: true } }), 'devis final')
    const v4 = await servi()
    expect(forme(v4), 'signature ouverte').toEqual(forme(cData.exemple_signature_ouverte))
    expect(v4).toMatchObject({ etat: 'faite', signature_ouverte: true })
    // Devis accepté : une nouvelle demande de visite reçoit le 409 `statut` du contrat.
    // Signature au jeton avec l'empreinte du contenu lu (ADEV51), comme la page.
    const empreinte = (await lireJson(await r.get(`${API}/ventes/proposal/${x.jeton}/`, T), 'proposition')).empreinte_contenu
    await lireJson(await r.post(`${API}/ventes/proposal/${x.jeton}/accept/`, { ...T, data: {
      nom: 'Client Essai', consent_esign: true, empreinte_contenu: empreinte } }), 'signature')
    const apres = await poster({ creneaux: [{ jour: v0.jours_proposes[3], moment: 'apres_midi' }] })
    expect(apres.status()).toBe(409)
    const corpsApres = await apres.json()
    expect(forme(corpsApres), '409 statut').toEqual(forme(cVisite.reponse_409))
    expect(corpsApres.code).toBe(cVisite.reponse_409.code)
  } finally {
    await nettoyer(r, { devis: x.devis.id, lead: x.lead.id })
  }
})

// ── CADV134 + CADV124 — « Visite faite » sur l'onglet Visite du lead à 390 px, puis « Devis final » depuis la visite ──
etape('CADV134+124.visite_faite_390_puis_devis_final', ['CADV134', 'CADV124'], async ({ page, context, suivi, testInfo }) => {
  const r = context.request
  const x = await devisEnvoye(r)
  const visite = await visiteDuJour(r, x.lead.id)
  try {
    const p = await telephone(page, context, suivi, testInfo)
    await p.goto(`/crm/leads?lead=${x.lead.id}&onglet=visite`, { waitUntil: 'domcontentloaded' })
    const onglet = p.getByTestId('visite-tab')
    await expect(onglet).toBeVisible({ timeout: 60_000 })
    // CADV134 — le bouton, d'un pouce : pleine largeur utile, ≥ 44 px de haut.
    const bouton = onglet.getByRole('button', { name: /^Visite faite/ })
    await expect(bouton).toHaveCount(1)
    await bouton.scrollIntoViewIfNeeded()
    const boite = await bouton.boundingBox()
    expect(boite.height, 'cible ≥ 44 px').toBeGreaterThanOrEqual(44)
    expect(boite.x + boite.width, 'dans l\'écran de 390 px').toBeLessThanOrEqual(390)
    await sansDefilementHorizontal(p)
    await bouton.tap()
    const dialogue = p.getByRole('alertdialog')
    await expect(dialogue, 'la boîte dit la suite AVANT le geste').toContainText('Débrief visite')
    await dialogue.getByRole('button', { name: 'Visite faite' }).tap()
    await expect(onglet.getByText('Visite notée faite.')).toBeVisible({ timeout: 30_000 })
    const encadre = onglet.getByTestId('devis-final-propose')
    await expect(encadre, '« Devis final » proposé juste après').toContainText(`Marquer le devis ${x.devis.reference} comme « Devis final » ?`)
    await sansDefilementHorizontal(p)
    // Persistance : la visite est terminée en base ; rechargée, la carte n'offre plus « Visite faite ». Rien n'est coché sans clic.
    expect((await lireJson(await r.get(`${API}/visites/visites/${visite.id}/`, T), 'visite relue')).statut).toBe('terminee')
    expect((await lireJson(await r.get(`${API}/ventes/devis/${x.devis.id}/`, T), 'devis')).etude_params?.devis_final, 'rien sans clic').not.toBe(true)
    // `?onglet=` ne sert qu'une fois (a05ab2e) : on revient par le même lien qu'au départ.
    await p.goto(`/crm/leads?lead=${x.lead.id}&onglet=visite`, { waitUntil: 'domcontentloaded' })
    await expect(p.getByTestId('visite-tab')).toBeVisible({ timeout: 60_000 })
    await expect(p.getByTestId('visite-tab').getByRole('button', { name: /^Visite faite/ }), 'plus de bouton sur une visite faite').toHaveCount(0)

    // CADV124 — l'écran de la visite propose le devis ; le clic écrit `devis_final` et rien d'autre.
    await p.goto(`/visites/${visite.id}`, { waitUntil: 'domcontentloaded' })
    const propose = p.getByTestId('devis-final-propose')
    await expect(propose).toContainText(`Marquer le devis ${x.devis.reference} comme « Devis final » ?`, { timeout: 60_000 })
    const avant = (await lireJson(await r.get(`${API}/ventes/devis/${x.devis.id}/`, T), 'devis avant le clic')).etude_params || {}
    await propose.getByRole('button', { name: 'Marquer « Devis final »' }).tap()
    await expect(propose).toContainText(`Devis final enregistré pour le devis ${x.devis.reference}.`)
    const apres = (await lireJson(await r.get(`${API}/ventes/devis/${x.devis.id}/`, T), 'devis relu')).etude_params || {}
    expect(apres.devis_final, 'devis_final écrit').toBe(true)
    // Seule autre écriture admise : la trace serveur « corrigé après envoi » (`resync_apres_envoi`, propriétaire
    // CALEPINAGE) que le MÊME PATCH pose aussi depuis la case du panneau devis (`consigner_correction_apres_envoi`).
    const { devis_final: _f, resync_apres_envoi: _r, ...resteApres } = apres
    const { devis_final: _g, resync_apres_envoi: _s, ...resteAvant } = avant
    expect(resteApres, 'aucun autre champ de l\'étude changé').toEqual(resteAvant)
    await p.reload({ waitUntil: 'domcontentloaded' })
    await expect(p.locator('main')).toBeVisible({ timeout: 60_000 })
    await expect(p.getByTestId('devis-final-propose'), 'déjà final : plus d\'encadré').toHaveCount(0)
  } finally {
    await nettoyer(r, { devis: x.devis.id, lead: x.lead.id })
  }
})

// ── CADV141 — première ligne du script d'appel : la demande du client, « Proposer la visite », ou rien ───────────────
etape('CADV141.panneau_appel_premiere_ligne', ['CADV141'], async ({ page, context, suivi, testInfo }) => {
  const r = context.request
  const a = await devisEnvoye(r)
  const b = await devisEnvoye(r)
  try {
    const jours = (await visiteClient(r, b.jeton)).jours_proposes
    await lireJson(await r.post(`${API}/ventes/proposal/${b.jeton}/visite/`, { ...T, data: {
      creneaux: [{ jour: jours[0], moment: 'matin' }, { jour: jours[2], moment: 'apres_midi' }] } }), 'demande du client')
    const panneau = async (id) => (await lireJson(await r.get(`${API}/crm/leads/${id}/panneau-appel/`, T), 'panneau d\'appel')).visite_client
    expect(await panneau(a.lead.id)).toEqual({ etat: 'a_demander', ligne: 'Proposer la visite technique gratuite' })
    const vb = await panneau(b.lead.id)
    expect(vb.etat).toBe('demandee')
    expect(vb.ligne).toMatch(/^Le client a demandé une visite : \S/)

    const p = await telephone(page, context, suivi, testInfo)
    const lireLigne = async (leadId) => {
      await p.goto(`/crm/leads?lead=${leadId}`, { waitUntil: 'domcontentloaded' })
      const appeler = p.getByRole('button', { name: /^(☎\s*)?Appeler$/ }).filter({ visible: true }).last()
      await expect(appeler).toBeVisible({ timeout: 60_000 })
      await appeler.tap()
      const ligne = p.getByTestId('ligne-visite-client')
      return ligne
    }
    for (const [x, attendu] of [[a, 'Proposer la visite technique gratuite'], [b, vb.ligne]]) {
      const ligne = await lireLigne(x.lead.id)
      await expect(ligne, `ligne du lead ${x.lead.id}`).toHaveText(attendu, { timeout: 30_000 })
      expect(await ligne.evaluate((el) => el.parentElement.firstElementChild === el), 'PREMIÈRE ligne du script').toBe(true)
      await sansDefilementHorizontal(p)
      await p.keyboard.press('Escape')
    }
    // Visite faite : plus aucune ligne.
    const v = await visiteDuJour(r, a.lead.id)
    await lireJson(await r.post(`${API}/visites/visites/${v.id}/terminer/`, { ...T, data: { constat: true } }), 'visite faite')
    expect(await panneau(a.lead.id)).toEqual({ etat: 'faite', ligne: null })
    await lireLigne(a.lead.id)
    await expect(p.getByText('Script d’appel').first()).toBeVisible({ timeout: 30_000 })
    await expect(p.getByTestId('ligne-visite-client'), 'visite faite : rien n\'est affiché').toHaveCount(0)
  } finally {
    await nettoyer(r, { devis: a.devis.id, lead: a.lead.id })
    await nettoyer(r, { devis: b.devis.id, lead: b.lead.id })
  }
})

// ── CADV135 + CADV137 — entrées de la page client vers le bloc visite, libellés par état, jours de la logique pure ──
etape('CADV135+137.entrees_page_client_390', ['CADV135', 'CADV137'], async ({ page, context, suivi, testInfo }) => {
  const base = web()
  const r = context.request
  const x = await devisEnvoye(r)
  const y = await devisEnvoye(r)
  try {
    const vc = await visiteClient(r, x.jeton)
    // CADV135 — logique pure : les jours du bloc = ceux du serveur ; le repli lundi → vendredi donne les mêmes ici.
    const aujourdhui = jourCasablanca()
    expect(joursAProposer(vc, aujourdhui), 'jours du bloc = jours servis').toEqual(vc.jours_proposes)
    expect(joursOuvres(aujourdhui), 'repli du site = calendrier du serveur').toEqual(vc.jours_proposes)

    const p = await telephone(page, context, suivi, testInfo)
    const ouvrir = async (jeton) => {
      await p.goto(`${base}/proposition/${jeton}`, { waitUntil: 'domcontentloaded', timeout: 120_000 })
      await expect(p.locator('#prop-fold-cta, #prop-fold-cta-statut').first()).toBeVisible({ timeout: 60_000 })
    }
    const entrees = () => p.evaluate(() => [...document.querySelectorAll('a[href="#signer"], #prop-fold-cta-statut')].map((a) => ({
      texte: a.innerText.trim().replace(/\s+/g, ' '), collant: !!a.closest('#sticky-cta'),
      pli: a.id === 'prop-fold-cta' || a.id === 'prop-fold-cta-statut', taille: a.hasAttribute('data-taille-cta') })))
    const libelles = async () => {
      const es = await entrees()
      return {
        pli: es.find((e) => e.pli)?.texte,
        nav: es.filter((e) => !e.collant && !e.pli && !e.taille).map((e) => e.texte),
        collant: es.filter((e) => e.collant).map((e) => e.texte),
        taille: es.filter((e) => e.taille).map((e) => e.texte),
      }
    }

    // État « à demander » : chaque entrée mène au bloc visite.
    await ouvrir(x.jeton)
    await expect(p.getByText('la signature se fera sur le devis final, après la visite technique gratuite')).toBeVisible()
    const l0 = await libelles()
    expect(l0.pli).toBe('Demander ma visite gratuite')
    expect(l0.nav, 'chapitre').toEqual(['Ma visite'])
    expect(l0.collant, 'barre collante').toEqual(['Ma visite'])
    expect(l0.taille.length, 'carte de taille présente').toBeGreaterThan(0)
    for (const t of l0.taille) expect(t, 'carte de taille').toBe('C’est mon devis — demander la visite')
    await expect(p.locator('#etapes-suivantes li').first(), '« Et après ? » commence par la visite').toContainText(/visite/i)
    await expect(p.locator('#sign-form')).toHaveCount(0)
    const bloc = p.locator('[data-visite-technique="a_demander"]')
    for (const [nom, cible] of [
      ['bouton du haut', p.locator('#prop-fold-cta')],
      ['chapitre', p.locator('a[href="#signer"]:not(#prop-fold-cta):not([data-taille-cta])').filter({ hasText: 'Ma visite' }).first()],
      ['barre collante', p.locator('#sticky-cta a[href="#signer"]')],
    ]) {
      await p.evaluate((milieu) => window.scrollTo(0, milieu ? document.body.scrollHeight / 3 : 0), nom === 'barre collante')
      await cible.tap()
      await expect(bloc, `${nom} → bloc visite à l'écran`).toBeInViewport({ timeout: 15_000 })
    }
    // Créneaux : tous les jours servis, matin et après-midi.
    await p.locator('#visite-plus').tap()
    const valeurs = await p.locator('#visite-form input[type="checkbox"]').evaluateAll((is) => is.map((i) => i.value))
    expect([...new Set(valeurs.map((v) => v.split('|')[0]))], 'jours des pastilles = jours servis').toEqual(vc.jours_proposes)
    expect(valeurs, 'deux moments par jour').toEqual(vc.jours_proposes.flatMap((j) => MOMENTS_VISITE.map((m) => `${j}|${m}`)))
    // Zéro créneau : refusé par la page, aucune requête.
    const envois = []
    p.on('request', (q) => { if (/\/api\/proposition-visite$/.test(new URL(q.url()).pathname)) envois.push(q.url()) })
    await p.locator('#visite-envoyer').tap()
    await expect(p.getByText('Choisissez entre un et trois créneaux.')).toBeVisible()
    expect(envois, 'aucun envoi à zéro créneau').toHaveLength(0)
    // État « demandée » (envoi réel), puis « planifiée », puis « faite » : libellés par état, page rechargée.
    await p.locator('#visite-form label.creneau').first().tap()
    await p.locator('#visite-envoyer').tap()
    await expect(p.locator('#visite-demandee')).toBeVisible({ timeout: 30_000 })
    await ouvrir(x.jeton)
    const l1 = await libelles()
    expect([l1.pli, l1.nav, l1.collant]).toEqual(['Ma demande de visite', ['Ma visite'], ['Ma visite']])
    expect(l1.taille.length, 'carte de taille présente').toBeGreaterThan(0)
    for (const t of l1.taille) expect(t).toBe('C’est mon devis — ma demande de visite')
    const v = await lireJson(await r.post(`${API}/visites/visites/`, { ...T, data: { lead: x.lead.id, date_prevue: vc.jours_proposes[1], heure_debut: '10:00' } }), 'visite planifiée')
    await ouvrir(x.jeton)
    expect((await libelles()).pli).toBe('Ma visite')
    await expect(p.locator('[data-visite-technique="planifiee"]')).toHaveCount(1)
    await lireJson(await r.patch(`${API}/visites/visites/${v.id}/`, { ...T, data: { date_prevue: isoDansJours(0) } }), 'visite au jour même')
    await lireJson(await r.post(`${API}/visites/visites/${v.id}/terminer/`, { ...T, data: { constat: true } }), 'visite faite')
    await ouvrir(x.jeton)
    await expect(p.locator('#prop-fold-cta-statut'), 'faite : une ligne d\'état, pas un bouton').toHaveText('Votre devis final arrive', { useInnerText: true })
    await expect(p.locator('#prop-fold-cta')).toHaveCount(0)
    await expect(p.getByText('votre visite technique est faite : votre devis final est en préparation')).toBeVisible()
    await sansDefilementHorizontal(p)

    // Signature ouverte (devis final) : les entrées d'hier, au mot près.
    await lireJson(await r.patch(`${API}/ventes/devis/${y.devis.id}/etude-params/`, { ...T, data: { devis_final: true } }), 'devis final')
    await ouvrir(y.jeton)
    const l2 = await libelles()
    expect([l2.pli, l2.nav, l2.collant]).toEqual(['Signer en ligne', ['Signer'], ['Signer']])
    expect(l2.taille.length, 'carte de taille présente').toBeGreaterThan(0)
    for (const t of l2.taille) expect(t).toBe('C’est mon devis — aller à la signature')
    await expect(p.locator('#sign-form')).toHaveCount(1)
    await expect(p.locator('[data-visite-technique]')).toHaveCount(0)
  } finally {
    await nettoyer(r, { devis: x.devis.id, lead: x.lead.id })
    await nettoyer(r, { devis: y.devis.id, lead: y.lead.id })
  }
})

// ── CADV139 + CADV140 — textes J1/J2/J7/J14 SERVIS (FR + darija), ligne éditée servie telle quelle, migration 0150 ────
etape('CADV139+140.textes_apres_devis_servis', ['CADV139', 'CADV140'], async ({ context }) => {
  const r = context.request
  const CLES = ['j1_pdf', 'appel_suivi_j2', 'appel_suivi_j7', 'appel_suivi_j11']
  // Une ligne société déjà présente pour ces clés (éditée par un essai précédent) est mise de côté puis rendue :
  // la clause porte sur une société SANS ligne éditée.
  const sauvees = await py(`from apps.parametres.models_messages import MessageTemplate
from django.forms.models import model_to_dict
co = U.objects.get(username='demo_admin').company_id
q = MessageTemplate.objects.filter(company_id=co, cle__in=${JSON.stringify(CLES)})
lignes = [model_to_dict(m) for m in q]
q.delete()
sortie({'co': co, 'lignes': lignes})`)
  const x = await devisEnvoye(r)
  try {
    const ouverte = async () => {
      const es = listeDe(await lireJson(await r.get(`${API}/crm/relance-etapes/?lead=${x.lead.id}&scope=lead`, T), 'touches'))
        .filter((e) => e.statut === 'a_faire' && e.cadence === 'apres_devis')
      expect(es, 'une touche après-devis ouverte').toHaveLength(1)
      return es[0]
    }
    const message = async (id, langue) => lireJson(await r.get(`${API}/crm/relance-etapes/${id}/message/${langue ? `?langue=${langue}` : ''}`, T), `message ${id}`)
    const sauter = async (id) => lireJson(await r.post(`${API}/crm/relance-etapes/${id}/sauter/`, { ...T, data: { note: 'acceptation CADV139' } }), 'sauter')
    const vus = {}
    for (let i = 0; i < 8 && Object.keys(vus).length < CLES.length; i += 1) {
      const e = await ouverte()
      if (CLES.includes(e.template_cle)) {
        const fr = await message(e.id)
        const darija = await message(e.id, 'darija')
        for (const [m, mot] of [[fr, /visite technique gratuite/], [darija, /زيارة تقنية/]]) {
          expect(m.message, `${e.template_cle} (${m.langue}) propose la visite`).toMatch(mot)
          expect(m.message, `${e.template_cle} : aucun placeholder ni crochet`).not.toMatch(/[{}[\]]/)
          // `placeholders_manquants` dit une DONNÉE absente sur la pile (ex. `conseiller` sans prénom) : la phrase qui
          // la porte est retirée du texte servi ; seul un crochet ou une accolade restés dans le texte font échouer.
          expect(m.crochets, `${e.template_cle} : aucun crochet`).toEqual([])
        }
        if (e.template_cle === 'j1_pdf') {
          expect(fr.message, 'J1 : {lien} résolu sur la proposition').toContain(`/proposition/${x.jeton}`)
          expect(fr.message, 'J1 garde sa phrase STOP').toMatch(/STOP/)
        }
        if (e.template_cle === 'appel_suivi_j7') {
          // CADV140 — une ligne éditée par la société est servie telle quelle (jamais réécrite par le défaut).
          await py(`from apps.parametres.models_messages import MessageTemplate
MessageTemplate.objects.update_or_create(company_id=${Number(sauvees.co)}, cle='appel_suivi_j7', defaults={'corps_fr': 'Texte maison CADV140 : rappel sans phrase type.'})`)
          try {
            expect((await message(e.id)).message, 'ligne éditée servie').toContain('Texte maison CADV140')
          } finally {
            await py(`from apps.parametres.models_messages import MessageTemplate
MessageTemplate.objects.filter(company_id=${Number(sauvees.co)}, cle='appel_suivi_j7').delete()`)
          }
          expect((await message(e.id)).message, 'ligne retirée : le défaut revient').toMatch(/visite technique gratuite/)
        }
        vus[e.template_cle] = true
      }
      await sauter(e.id)
    }
    expect(Object.keys(vus).sort(), 'les quatre touches J1/J2/J7/J14 servies').toEqual([...CLES].sort())

    // CADV140 — la migration est appliquée ; ses deux fonctions rejouées sur une ligne à l'ANCIEN texte et une ligne
    // retouchée, dans une transaction ANNULÉE (rien ne reste) : aller, 2ᵉ passage sans effet, retour.
    const mig = await py(`import importlib
from django.apps import apps as registre
from django.db import connection, transaction
from apps.parametres.models_messages import MessageTemplate
m = importlib.import_module('apps.parametres.migrations.0150_textes_apres_devis_visite')
with connection.cursor() as c:
    c.execute("select count(*) from django_migrations where app='parametres' and name='0150_textes_apres_devis_visite'")
    appliquee = c.fetchone()[0] == 1
ancien = m._TEXTES[('j1_pdf', 'corps_fr')][0]
co = ${Number(sauvees.co)}
res = {'appliquee': appliquee}
class Annule(Exception): pass
try:
    with transaction.atomic():
        a, _ = MessageTemplate.objects.update_or_create(company_id=co, cle='j1_pdf', defaults={'corps_fr': ancien})
        b, _ = MessageTemplate.objects.update_or_create(company_id=co, cle='appel_suivi_j2', defaults={'corps_fr': 'Texte retouché par la société.'})
        m.vers_visite(registre, None); a.refresh_from_db(); b.refresh_from_db()
        res['aller'] = [a.corps_fr != ancien and 'visite technique gratuite' in a.corps_fr and '{lien}' in a.corps_fr, b.corps_fr]
        nouveau = a.corps_fr
        m.vers_visite(registre, None); a.refresh_from_db()
        res['second_passage_identique'] = a.corps_fr == nouveau
        m.vers_ancien(registre, None); a.refresh_from_db(); b.refresh_from_db()
        res['retour'] = [a.corps_fr == ancien, b.corps_fr]
        raise Annule()
except Annule:
    pass
res['reste'] = MessageTemplate.objects.filter(company_id=co, cle__in=['j1_pdf', 'appel_suivi_j2']).count()
sortie(res)`)
    expect(mig, 'migration 0150 : appliquée, aller, idempotente, réversible, texte retouché intact').toEqual({
      appliquee: true,
      aller: [true, 'Texte retouché par la société.'],
      second_passage_identique: true,
      retour: [true, 'Texte retouché par la société.'],
      reste: 0,
    })
  } finally {
    await py(`from apps.parametres.models_messages import MessageTemplate
for d in json.loads(${JSON.stringify(JSON.stringify(sauvees.lignes))}):
    d.pop('id', None); co = d.pop('company'); cle = d.pop('cle')
    MessageTemplate.objects.update_or_create(company_id=co, cle=cle, defaults=d)`)
    await nettoyer(r, { devis: x.devis.id, lead: x.lead.id })
  }
})
