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
import { test, expect } from '@playwright/test'
import { groupe } from './_oracles.js'
import { py, fermerDjangoApresTout } from './_django.js'
import { lireJson, listeDe, telephoneMobileUnique, assurerSessionPage, isoDansJours, API_DJANGO as API } from '../helpers.js'

const etape = groupe('CADV', ['CADV128', 'CADV129', 'CADV130', 'CADV131', 'CADV132', 'CADV133', 'CADV136'])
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
    nom: `VDAB ${m}`, ville: 'Casablanca', telephone: telephoneMobileUnique(), type_installation: 'residentiel', facture_hiver: '900',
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
