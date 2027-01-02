// Acceptation en direct — groupe ASAV, ASAV128 : l'étape P99.5 (remplacement d'un onduleur, ASAV9) et les
// affirmations ajoutées au parcours J4 (ASAV99) que `asav.spec.js` ne jouait pas :
//   P99.5   « Retirer une pièce » de l'onduleur au contrat quota 1, série neuve → neuf au parc ET au contrat ;
//   P99.2b  un seul ticket au double clic (⌘K), échéance D-ASAV-5 recalculée depuis la réouverture ;
//   P99.4b  récidive refusée (403) sans override, témoin positif avec override responsable ;
//   P99.7b  51 contrats et 51 alarmes posés par l'API : le 51e est visible, totaux = API ; nettoyés à la fin ;
//   P99.8b  Performance Ratio et disponibilité à l'écran = API, aucune « salissure » sans perte (+ témoin positif).
// Même enregistrement ASAV que `asav.spec.js` (même sha, même jour : `_enregistrement.ecrire` fusionne).
// Format : `_format.md`. Données propres à chaque étape, posées par l'API ; jamais la prod.
import { expect, test, request as pwRequest } from '@playwright/test'
import { groupe } from './_oracles.js'
import { py, fermerDjangoApresTout } from './_django.js'
import {
  API_DJANGO, assurerSessionPage, connexionApi, isoDansJours, lireJson, listeDe, trancherCouverture, uniq, telephoneMobileUnique,
} from '../helpers.js'

fermerDjangoApresTout()
test.describe.configure({ timeout: 600_000 })
const ECRAN = { width: 1920, height: 1080 }
test.use({ viewport: ECRAN, actionTimeout: 60_000 })
const etape = groupe('ASAV', ['ASAV9', 'ASAV99'])
test.beforeEach(async ({ page }) => { await assurerSessionPage(page) })

const SAV = `${API_DJANGO}/sav`
const INST = `${API_DJANGO}/installations`
const MON = `${API_DJANGO}/monitoring`
const TECH = { username: 'demo_tech', password: 'Demo@2026!' }
const JPEG_1X1 = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////'
  + 'wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  'base64')

const p2 = (x) => String(x).padStart(2, '0')
const isoDate = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
const isoMois = (n) => { const d = new Date(); d.setMonth(d.getMonth() + n); return isoDate(d) }
const ficheVisible = (p) => expect(p.getByText(/Ticket SAV — SAV-/).first()).toBeVisible({ timeout: 30_000 })
const ouvrirTicket = async (p, id) => { await p.goto(`/sav?id=${id}`); await ficheVisible(p) }

// ── Montage par l'API ───────────────────────────────────────────────────────
const creerClient = async (r, tag = 'ASAV128') => lireJson(await r.post(`${API_DJANGO}/crm/clients/`, {
  data: { nom: uniq(tag), prenom: 'Acceptation', email: `${uniq('a128').toLowerCase().replace(/[^a-z0-9.]/g, '')}@example.test`, telephone: telephoneMobileUnique() },
}), 'client')
const creerProduit = async (r, extra = {}) => lireJson(await r.post(`${API_DJANGO}/stock/produits/`, {
  data: { nom: uniq('ASAV128 Onduleur'), prix_vente: '5000.00', garantie_mois: 24, ...extra },
}), 'produit')
const creerChantier = async (r, client) => lireJson(await r.post(`${INST}/chantiers/`, {
  data: { client: client.id, site_ville: 'Casablanca' },
}), 'chantier')
const creerEquipement = async (r, { produit, installation, datePose }) => lireJson(await r.post(`${SAV}/equipements/`, {
  data: { produit: produit.id, numero_serie: uniq('A128-SN').replace(/\s/g, ''), date_pose: datePose, installation: installation.id },
}), 'équipement')
const creerTicket = async (r, corps) => lireJson(await r.post(`${SAV}/tickets/`, {
  data: { type: 'correctif', priorite: 'normale', description: uniq('ASAV128 panne'), ...corps },
}), 'ticket')
const lireTicket = async (r, id) => lireJson(await r.get(`${SAV}/tickets/${id}/`), `ticket ${id}`)
const ajouterPiece = async (r, tid, pid) => lireJson(await r.post(`${SAV}/tickets/${tid}/pieces/`, { data: { produit: pid, quantite: '1' } }), 'pièce')

async function choisir(page, declencheur, option) {
  await declencheur.click()
  await page.getByRole('option', { name: option }).first().click()
}

async function apiTechnicien(baseURL) {
  const api = await pwRequest.newContext({ baseURL })
  await connexionApi(api, TECH)
  const me = await lireJson(await api.get(`${API_DJANGO}/auth/me/`), 'profil technicien')
  await api.post(`${INST}/gps-consentements/mon-consentement/accepter/`)
  return { api, id: me.id }
}

// Chantier + intervention TERMINÉE aujourd'hui : un ticket ouvert ensuite dessus est une récidive non facturable.
async function chantierAvecInterventionTerminee(request, tech, client) {
  const inst = await creerChantier(request, client)
  const iv = await lireJson(await request.post(`${INST}/interventions/`, {
    data: { installation: inst.id, type_intervention: 'depannage', date_prevue: isoDansJours(0), technicien: tech.id },
  }), 'intervention')
  await lireJson(await tech.api.post(`${INST}/interventions/${iv.id}/confirmer-charge/`, { data: {} }), 'tout est chargé')
  const photos = await lireJson(await request.get(`${INST}/interventions/${iv.id}/photos/`), 'créneaux photo')
  for (const s of Object.values(photos.groupes ?? {}).flat().filter((x) => x.obligatoire)) {
    await lireJson(await request.post(`${INST}/interventions/${iv.id}/ajouter-photo/`, {
      multipart: { slot: s.cle, phase: s.phase, file: { name: `${s.cle}.jpg`, mimeType: 'image/jpeg', buffer: JPEG_1X1 } },
    }), `photo ${s.cle}`)
  }
  const fin = await request.patch(`${INST}/interventions/${iv.id}/`, { data: { statut: 'terminee', date_realisee: isoDansJours(0) } })
  if (!fin.ok()) throw new Error(`non couvert : intervention « Terminée » refusée (${fin.status()})`)
  return inst
}

// ════════════════════════════════════════════════════════════════════════════
// P99.5 — remplacement de l'onduleur (ASAV9) : neuf au parc ET au registre du contrat quota 1
// ════════════════════════════════════════════════════════════════════════════
etape('P99.5', ['ASAV9', 'ASAV99'], async ({ page }) => {
  const r = page.request
  const client = await creerClient(r)
  const produit = await creerProduit(r)
  const chantier = await creerChantier(r, client)
  const ancien = await creerEquipement(r, { produit, installation: chantier, datePose: isoDansJours(-200) })
  const contrat = await lireJson(await r.post(`${SAV}/contrats-maintenance/`, {
    data: {
      client: client.id, installation: chantier.id, date_debut: isoDansJours(-30), duree_mois: 12, actif: true,
      deplacements_inclus_an: 1, equipements: [ancien.id],
    },
  }), 'contrat quota 1 au registre')
  expect((contrat.equipements_detail ?? []).map((e) => e.numero_serie), 'avant : l\'ancien est au registre').toContain(ancien.numero_serie)
  const tk = await creerTicket(r, { client: client.id, installation: chantier.id, equipement: ancien.id })

  // UI : fiche du ticket → « Retirer une pièce » de l'onduleur, série ancienne + série neuve.
  const neuve = uniq('A128-NEW').replace(/\s/g, '')
  await ouvrirTicket(page, tk.id)
  await page.locator('summary').filter({ hasText: 'Pièces du ticket' }).click() // section repliée à l'ouverture
  await choisir(page, page.getByRole('combobox', { name: 'Produit à retirer' }), new RegExp(produit.nom))
  await page.getByLabel('N° de série du neuf').locator('xpath=preceding::input[1]').fill(ancien.numero_serie)
  await page.getByLabel('N° de série du neuf').fill(neuve)
  const rep = page.waitForResponse((x) => x.url().includes(`/sav/tickets/${tk.id}/pieces-retirees/`) && x.request().method() === 'POST')
  await page.getByRole('button', { name: 'Retirer une pièce' }).click()
  const reponse = await rep
  expect(reponse.status(), (await reponse.text()).slice(0, 200)).toBe(201)
  const corps = await reponse.json()
  expect(corps.equipement_neuf.numero_serie).toBe(neuve)
  expect(corps.equipement_neuf.statut).toBe('en_service')
  await expect(page.getByTestId('equipement-neuf')).toContainText(neuve)
  await expect(page.getByTestId('equipement-neuf')).toContainText(/garantie jusqu'au \d{2}\/\d{2}\/\d{4}/)

  // Relecture serveur (clause de persistance) : parc du chantier + registre du contrat + couverture.
  const relire = async () => {
    const parc = listeDe(await lireJson(await r.get(`${SAV}/equipements/?installation=${chantier.id}&page_size=100`), 'parc du chantier'))
    const a = parc.find((e) => e.numero_serie === ancien.numero_serie)
    const n = parc.find((e) => e.numero_serie === neuve)
    expect(a?.statut, 'ancien « remplacé »').toBe('remplace')
    expect(n?.statut, 'neuf « en service » au parc du même chantier').toBe('en_service')
    const c = await lireJson(await r.get(`${SAV}/contrats-maintenance/${contrat.id}/`), 'contrat relu')
    const serie = (c.equipements_detail ?? []).map((e) => e.numero_serie)
    expect(serie, 'neuf au registre du contrat').toContain(neuve)
    expect(serie, 'ancien retiré du registre du contrat').not.toContain(ancien.numero_serie)
    return { a, n }
  }
  const { a, n } = await relire()
  expect(n.date_pose, 'pose du neuf = aujourd\'hui').toBe(isoDansJours(0))
  const finNeuf = n.date_fin_garantie_effective ?? n.date_fin_garantie
  const finAncien = a.date_fin_garantie_effective ?? a.date_fin_garantie
  expect(finNeuf >= finAncien, `garantie du neuf (${finNeuf}) ≥ fin restante de l'ancien (${finAncien})`).toBe(true)
  expect(finNeuf >= isoMois(24).slice(0, 8) + '01', 'garantie du neuf repart de la date du remplacement (24 mois)').toBe(true)
  // Un nouveau ticket sur le neuf est vu comme couvert par le registre du contrat.
  const tk2 = await creerTicket(r, { client: client.id, installation: chantier.id, equipement: n.id })
  expect((await lireTicket(r, tk2.id)).equipement_couvert, 'le neuf est couvert par le contrat').toBe(true)
  // Refus : série neuve déjà au parc → 409 sous `serie_neuve` (jamais un second neuf).
  const doublon = await r.post(`${SAV}/tickets/${tk.id}/pieces-retirees/`, {
    data: { produit: produit.id, numero_serie: neuve, destination: 'rebut', serie_neuve: ancien.numero_serie },
  })
  expect([400, 409], 'série neuve déjà au parc refusée').toContain(doublon.status())
  expect(JSON.stringify(await doublon.json())).toContain('serie_neuve')
  // Écran Parc : le neuf se retrouve par la recherche, l'ancien est « remplacé » ; rechargé : identique.
  await page.goto('/equipements')
  await page.getByPlaceholder(/Rechercher \(série/).fill(neuve)
  await expect(page.getByText(neuve, { exact: true }).first()).toBeVisible({ timeout: 30_000 })
  await page.reload()
  await page.getByPlaceholder(/Rechercher \(série/).fill(neuve)
  await expect(page.getByText(neuve, { exact: true }).first(), 'persistance : le neuf est au parc après rechargement').toBeVisible({ timeout: 30_000 })
  await relire()
})

// ════════════════════════════════════════════════════════════════════════════
// P99.2b — un seul ticket au double clic (⌘K) ; échéance D-ASAV-5 depuis la réouverture
// ════════════════════════════════════════════════════════════════════════════
etape('P99.2b', ['ASAV99'], async ({ page }) => {
  const r = page.request
  const avant = await lireJson(await r.get(`${SAV}/sla-settings/`), 'réglages SLA')
  try {
    await lireJson(await r.post(`${SAV}/sla-settings/`, {
      data: { sla_par_priorite: { urgente: { response: 0, resolution: 1 } }, sla_resolution_days: 7 },
    }), 'réglages SLA modifiés')
    // (a) ⌘K → « Créer un ticket SAV » → double clic sur « Créer » : UN seul ticket.
    const client = await creerClient(r, 'ASAV128 K')
    const description = uniq('ASAV128 double clic')
    await page.goto('/sav')
    await expect(page.getByRole('heading').first()).toBeVisible({ timeout: 30_000 })
    await page.keyboard.press('Control+k')
    const champ = page.getByRole('textbox', { name: 'Recherche rapide' })
    await expect(champ, 'palette ⌘K ouverte').toBeVisible({ timeout: 30_000 })
    await champ.fill('ticket')
    await page.getByText('Créer un ticket SAV').first().click()
    const modale = page.getByRole('dialog')
    await expect(modale.getByText('Nouveau ticket SAV').first()).toBeVisible({ timeout: 30_000 })
    await modale.getByRole('combobox').first().click()
    await page.getByPlaceholder('Nom ou ICE…').fill(client.nom)
    await page.getByRole('option', { name: new RegExp(client.nom) }).first().click({ timeout: 30_000 })
    await modale.getByPlaceholder('Décrivez le problème signalé…').fill(description)
    await modale.getByRole('button', { name: 'Créer', exact: true }).dblclick()
    await expect.poll(async () => listeDe(await lireJson(await r.get(
      `${SAV}/tickets/?search=${encodeURIComponent(description)}&ouvert=tous&page_size=50`), 'tickets')).length, { timeout: 30_000 }).toBeGreaterThanOrEqual(1)
    await page.waitForLoadState('networkidle') // laisse passer un éventuel second envoi
    const crees = listeDe(await lireJson(await r.get(
      `${SAV}/tickets/?search=${encodeURIComponent(description)}&ouvert=tous&page_size=50`), 'tickets créés au double clic'))
    expect(crees.length, 'un seul ticket après un double clic').toBe(1)
    const parClient = listeDe(await lireJson(await r.get(`${SAV}/tickets/?client=${client.id}&ouvert=tous&page_size=50`), 'tickets du client'))
    expect(parClient.length, 'un seul ticket pour ce client').toBe(1)

    // (b) échéance D-ASAV-5 : ticket ouvert il y a 20 j, urgente (1 j) → échue ; rouvert → depuis la réouverture.
    const tk = await creerTicket(r, { client: client.id, date_ouverture: isoDansJours(-20) })
    const urg = await lireJson(await r.patch(`${SAV}/tickets/${tk.id}/`, { data: { priorite: 'urgente' } }), 'urgente')
    expect(urg.sla_due_at, 'échéance d\'origine (ouverture + 1 j)').toBe(isoDansJours(-19))
    for (const [a, data] of [['demarrer', {}], ['resoudre', { motif_cause: 'essai', motif_remede: 'essai' }]]) {
      await lireJson(await r.post(`${SAV}/tickets/${tk.id}/${a}/`, { data }), a)
    }
    const res = await lireTicket(r, tk.id)
    expect(res.date_resolution, 'résolu : date posée par le serveur').toBe(isoDansJours(0))
    const rouvert = await lireJson(await r.post(`${SAV}/tickets/${tk.id}/reouvrir/`, { data: {} }), 'réouverture')
    expect(rouvert.statut).toBe('nouveau')
    expect(rouvert.reopen_count).toBe(1)
    expect(rouvert.sla_due_at, 'D-ASAV-5 : échéance recalculée depuis la réouverture (aujourd\'hui + 1 j)').toBe(isoDansJours(1))
    expect(rouvert.sla_breach, 'plus en retard après la réouverture').toBe(false)
    await ouvrirTicket(page, tk.id)
    await page.reload()
    await ficheVisible(page)
    const relu = await lireTicket(r, tk.id)
    expect(relu.sla_due_at).toBe(isoDansJours(1))
    expect(relu.statut).toBe('nouveau')
    await expect(page.getByText(/Ticket SAV — SAV-/).first()).toBeVisible()
  } finally {
    await r.post(`${SAV}/sla-settings/`, { data: {
      sla_par_priorite: avant.sla_par_priorite, sla_resolution_days: avant.sla_resolution_days,
    } }).catch(() => null)
  }
})

// ════════════════════════════════════════════════════════════════════════════
// P99.4b — récidive : 403 sans override (admin ET technicien), témoin positif avec override responsable
// ════════════════════════════════════════════════════════════════════════════
etape('P99.4b', ['ASAV99'], async ({ page, testInfo, suivi }) => {
  const r = page.request
  const tech = await apiTechnicien(testInfo.project.use.baseURL)
  try {
    const client = await creerClient(r)
    const produit = await creerProduit(r, { garantie_mois: 8 })
    const inst = await chantierAvecInterventionTerminee(r, tech, client)
    const tk = await creerTicket(r, { client: client.id, installation: inst.id, technicien_responsable: tech.id })
    expect(tk.est_recidive, 'récidive détectée par le serveur').toBe(true)
    expect(tk.non_facturable).toBe(true)
    await ajouterPiece(r, tk.id, produit.id)
    await trancherCouverture(r, tk.id)
    // API : sans override → 403, aucune facture ; un Technicien avec override → 403 aussi.
    const sans = await r.post(`${SAV}/tickets/${tk.id}/facturer/`, { data: {} })
    expect(sans.status(), 'POST facturer sans override').toBe(403)
    expect(await sans.text()).toMatch(/override responsable requis/i)
    const parTech = await tech.api.post(`${SAV}/tickets/${tk.id}/facturer/`, { data: { override: true } })
    expect(parTech.status(), 'Technicien + override').toBe(403)
    expect((await lireTicket(r, tk.id)).facture_id_ext, 'aucune facture après les refus').toBeNull()
    // UI (admin) : « Facturer » → 403 affiché, un seul bouton « Facturer », « Facturer quand même » proposé au responsable.
    await ouvrirTicket(page, tk.id)
    await expect(page.getByRole('button', { name: /^Facturer$/ }), 'un seul bouton « Facturer »').toHaveCount(1)
    suivi.attendre(new RegExp(`/sav/tickets/${tk.id}/facturer/`), 403) // refus voulu (récidive sans override)
    const refus = page.waitForResponse((x) => x.url().includes(`/sav/tickets/${tk.id}/facturer/`), { timeout: 120_000 })
    await page.getByRole('button', { name: /^Facturer$/ }).press('Enter')
    expect((await refus).status(), 'Facturer (admin) sans override').toBe(403)
    await expect(page.getByText(/override responsable requis/i).first()).toBeVisible()
    await expect(page.getByRole('button', { name: /Facturer quand même/ })).toBeVisible()
    expect((await lireTicket(r, tk.id)).facture_id_ext, 'toujours aucune facture').toBeNull()
    // Témoin positif : le responsable confirme « Facturer quand même » → facture générée.
    const ok = page.waitForResponse((x) => x.url().includes(`/sav/tickets/${tk.id}/facturer/`), { timeout: 120_000 })
    await page.getByRole('button', { name: /Facturer quand même/ }).press('Enter')
    expect((await ok).status(), 'Facturer quand même (admin, override)').toBeLessThan(300)
    await page.reload()
    await ficheVisible(page)
    await expect(page.getByText('Facture générée')).toBeVisible({ timeout: 30_000 })
    expect((await lireTicket(r, tk.id)).facture_id_ext, 'facture posée par l\'override').toBeTruthy()
  } finally { await tech.api.dispose() }
})

// ════════════════════════════════════════════════════════════════════════════
// P99.7b — 51 contrats et 51 alarmes : le 51e visible, totaux de l'écran = API ; nettoyés à la fin
// ════════════════════════════════════════════════════════════════════════════
etape('P99.7b', ['ASAV99'], async ({ page }) => {
  const r = page.request
  const compte = async (url) => (await lireJson(await r.get(`${url}${url.includes('?') ? '&' : '?'}page_size=1`), url)).count
  const contratsAvant = await compte(`${SAV}/contrats-maintenance/`)
  const alarmesAvant = await compte(`${SAV}/alarmes-onduleur/`)
  const m = uniq('K').replace(/\s/g, '')
  const clients = []
  const contrats = []
  const alarmes = []
  try {
    const produit = await creerProduit(r)
    const client0 = await creerClient(r, 'ASAV128 alarmes')
    clients.push(client0.id)
    const chantier = await creerChantier(r, client0)
    const eq = await creerEquipement(r, { produit, installation: chantier, datePose: isoMois(-2) })
    for (let i = 1; i <= 51; i += 1) {
      const c = await lireJson(await r.post(`${API_DJANGO}/crm/clients/`, {
        data: { nom: `ASAV128 ${m} C${p2(i)}`, prenom: 'Quota', email: `a128.${m}.${i}@example.test`.toLowerCase(), telephone: telephoneMobileUnique() },
      }), `client ${i}`)
      clients.push(c.id)
      const ct = await lireJson(await r.post(`${SAV}/contrats-maintenance/`, {
        data: { client: c.id, date_debut: isoDansJours(-10), duree_mois: 12, actif: true },
      }), `contrat ${i}`)
      contrats.push(ct.id)
      const al = await lireJson(await r.post(`${SAV}/alarmes-onduleur/`, {
        data: { equipement: eq.id, code: `A128${m}-${p2(i)}`, gravite: 'warning', libelle: `Alarme ASAV128 ${i}` },
      }), `alarme ${i}`)
      alarmes.push(al.id)
    }
    const contratsApres = await compte(`${SAV}/contrats-maintenance/`)
    const alarmesApres = await compte(`${SAV}/alarmes-onduleur/`)
    expect(contratsApres - contratsAvant, '51 contrats posés').toBe(51)
    expect(alarmesApres - alarmesAvant, '51 alarmes posées').toBe(51)

    // Écran contrats : en-tête « N contrats » = API, 100 lignes par page → le 51e (client C51) est visible.
    await page.goto('/sav/contrats')
    await expect(page.getByText(`Visites préventives — ${contratsApres} contrats`), 'total des contrats = API').toBeVisible({ timeout: 60_000 })
    await page.getByLabel('Lignes par page').selectOption('100')
    await expect(page.getByRole('row').filter({ hasText: `ASAV128 ${m} C51` }).first(), '51e contrat visible').toBeVisible({ timeout: 30_000 })
    await expect(page.getByRole('row').filter({ hasText: `ASAV128 ${m} C01` }).first()).toBeVisible()
    await expect(page.getByText(new RegExp(`sur ${contratsApres}\\b`)).first(), 'pied de tableau = total API').toBeVisible()
    await page.reload()
    await expect(page.getByText(`Visites préventives — ${contratsApres} contrats`), 'persistance : total relu').toBeVisible({ timeout: 60_000 })

    // Écran alarmes : « N alarmes » = API, la 51e (code …-51) visible.
    await page.goto('/sav/alarmes')
    await expect(page.getByText(new RegExp(`^${alarmesApres} alarmes?$`)), 'total des alarmes = API').toBeVisible({ timeout: 60_000 })
    await expect(page.getByText(`A128${m}-51`).first(), '51e alarme visible').toBeVisible({ timeout: 30_000 })
    await expect(page.getByText(`A128${m}-01`).first()).toBeVisible()
    await page.reload()
    await expect(page.getByText(new RegExp(`^${alarmesApres} alarmes?$`)), 'persistance : total relu').toBeVisible({ timeout: 60_000 })
    await expect(page.getByText(`A128${m}-51`).first()).toBeVisible({ timeout: 30_000 })
  } finally {
    // Nettoyage : les 51 alarmes et les 51 contrats posés ici ; les clients de l'étape ne servent plus.
    for (const id of alarmes) await r.delete(`${SAV}/alarmes-onduleur/${id}/`).catch(() => null)
    // Les contrats n'ont pas de DELETE par l'API (405) : suppression des SEULS contrats posés ici, par le shell.
    await py(`from apps.sav.models import ContratMaintenance
ContratMaintenance.objects.filter(pk__in=${JSON.stringify(contrats)}).delete()
sortie(1)`).catch(() => null)
    for (const id of clients.slice(1)) await r.delete(`${API_DJANGO}/crm/clients/${id}/`).catch(() => null)
  }
  expect(await compte(`${SAV}/contrats-maintenance/`), 'contrats nettoyés').toBe(contratsAvant)
  expect(await compte(`${SAV}/alarmes-onduleur/`), 'alarmes nettoyées').toBe(alarmesAvant)
  await page.goto('/sav/alarmes')
  await expect(page.getByRole('heading', { name: 'Alarmes onduleur' })).toBeVisible({ timeout: 30_000 })
})

// ════════════════════════════════════════════════════════════════════════════
// P99.8b — Performance Ratio et disponibilité = API ; « salissure » seulement avec une perte réelle
// ════════════════════════════════════════════════════════════════════════════
const sixMois = () => Array.from({ length: 6 }, (unused, i) => {
  const k = 6 - i
  const d = new Date(new Date().getFullYear(), new Date().getMonth() - k, 1)
  return { cle: `${d.getFullYear()}-${p2(d.getMonth() + 1)}`, debut: isoDate(d), jours: new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() }
})

// Système supervisé (attendu 7 300 kWh/an) avec 6 relevés mensuels au PR cible : l'attendu de chaque mois est LU
// du serveur (1re passe à 500 kWh), puis les relevés sont reposés à `facteur × attendu`.
async function systemeSupervise(r, facteurs) {
  const client = await creerClient(r, 'ASAV128 PR')
  const inst = await creerChantier(r, client)
  const cfg = await lireJson(await r.post(`${MON}/configs/`, { data: { installation: inst.id, expected_annual_kwh: '7300' } }), 'config')
  const mois = sixMois()
  const poser = async (kwhDe) => {
    const ids = []
    for (const [i, mo] of mois.entries()) {
      const rd = await lireJson(await r.post(`${MON}/readings/`, {
        data: { installation: inst.id, date: mo.debut, period_days: mo.jours, energy_kwh: kwhDe(mo, i).toFixed(2) },
      }), `relevé ${mo.cle}`)
      ids.push(rd.id)
    }
    return ids
  }
  const ids1 = await poser(() => 500)
  const m1 = await lireJson(await r.get(`${MON}/configs/${cfg.id}/om-metrics/`), 'métriques passe 1')
  const attendu = Object.fromEntries(m1.monthly_pr.map((x) => [x.month, (Number(x.kwh) / Number(x.pr_pct)) * 100]))
  for (const mo of mois) if (!(attendu[mo.cle] > 0)) throw new Error(`attendu du mois ${mo.cle} introuvable (${JSON.stringify(m1.monthly_pr)})`)
  for (const id of ids1) await r.delete(`${MON}/readings/${id}/`)
  await poser((mo, i) => attendu[mo.cle] * facteurs[i])
  const metriques = await lireJson(await r.get(`${MON}/configs/${cfg.id}/om-metrics/`), 'métriques')
  return { client, inst, cfg, metriques }
}

const nombre = (txt) => Number(String(txt).replace(/[^\d,.-]/g, '').replace(',', '.'))
const reCarte = (v) => new RegExp(`${new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Number(v))}\\s*%`)

async function choisirSysteme(page, inst) {
  await page.getByRole('combobox', { name: 'Choisir un système supervisé' }).click()
  await page.getByRole('option', { name: new RegExp(`(${inst.reference}|Système #${inst.id})`) }).first().click({ timeout: 30_000 })
}
const carte = (page, titre, v) => page.locator('div').filter({ has: page.getByText(titre, { exact: true }) })
  .filter({ hasText: reCarte(v) }).first()

etape('P99.8b', ['ASAV99'], async ({ page }) => {
  const r = page.request
  // Système SANS perte (PR constant à 82 %) puis système AVEC perte (PR qui chute de 3 points par mois).
  const sain = await systemeSupervise(r, [0.82, 0.82, 0.82, 0.82, 0.82, 0.82])
  const perte = await systemeSupervise(r, [0.92, 0.89, 0.86, 0.83, 0.80, 0.77])
  expect(sain.metriques.pr_pct, 'PR du système sain ≈ 82 %').not.toBeNull()
  expect(Math.abs(Number(sain.metriques.pr_pct) - 82), 'PR sain ≈ 82').toBeLessThan(0.5)
  expect(sain.metriques.soiling_suspected, 'API : aucune salissure sans perte').toBe(false)
  expect(perte.metriques.soiling_suspected, 'API : salissure suspectée avec la perte').toBe(true)
  expect(sain.metriques.availability_pct).not.toBeNull()

  // (1) Écran Analytique O&M : valeurs = API ; alerte absente (sain) / présente (perte).
  await page.goto('/production/analytique')
  await choisirSysteme(page, sain.inst, sain.client)
  await expect(carte(page, 'Performance Ratio', sain.metriques.pr_pct), 'PR à l\'écran = API').toBeVisible({ timeout: 60_000 })
  await expect(carte(page, 'Disponibilité', sain.metriques.availability_pct), 'disponibilité à l\'écran = API').toBeVisible()
  await expect(page.getByTestId('soiling-alert'), 'aucune « salissure » sans perte').toHaveCount(0)
  await page.reload()
  await choisirSysteme(page, sain.inst, sain.client)
  await expect(carte(page, 'Performance Ratio', sain.metriques.pr_pct), 'persistance : PR relu').toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('soiling-alert')).toHaveCount(0)

  await choisirSysteme(page, perte.inst, perte.client)
  await expect(carte(page, 'Performance Ratio', perte.metriques.pr_pct), 'PR du système en perte = API').toBeVisible({ timeout: 60_000 })
  await expect(carte(page, 'Disponibilité', perte.metriques.availability_pct)).toBeVisible()
  await expect(page.getByTestId('soiling-alert'), 'témoin positif : salissure signalée avec une perte réelle').toBeVisible({ timeout: 30_000 })

  // (2) Rapport O&M (trimestriel) : PR et disponibilité = API `om-report`, badge « Salissure suspectée » selon la perte.
  const rapport = async (sys, attendSalissure) => {
    const api = await lireJson(await r.get(`${MON}/configs/${sys.cfg.id}/om-report/?period=quarterly`), 'rapport O&M')
    await page.goto('/production/rapports')
    await choisirSysteme(page, sys.inst, sys.client)
    await page.getByRole('radio', { name: 'Trimestriel' }).click().catch(() => page.getByText('Trimestriel', { exact: true }).first().click())
    if (api.pr_pct != null) await expect(carte(page, 'PR', api.pr_pct), 'PR du rapport = API').toBeVisible({ timeout: 60_000 })
    if (api.availability_pct != null) await expect(page.getByText(reCarte(api.availability_pct)).first(), 'disponibilité du rapport = API').toBeVisible()
    const badge = page.getByText('Salissure suspectée')
    if (attendSalissure) await expect(badge.first()).toBeVisible()
    else await expect(badge).toHaveCount(0)
    expect(Boolean(api.soiling_suspected), 'API rapport : salissure').toBe(attendSalissure)
  }
  await rapport(sain, false)
  await rapport(perte, true)
  expect(nombre('82,0 %')).toBe(82)
})
