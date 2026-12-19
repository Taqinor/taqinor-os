// Fabrique des dossiers de rejeu : crée PAR L'API les dossiers qui manquent aux scripts de rejeu et écrit
// le JSON `clé -> { calepinage, lead, titre, verifie, lu, ... }` que le socle lit (`dossierFabrique()`,
// `ficheFabrique()` de _commun.mjs). Les formes sont décrites dans fabrique-formes.mjs, les routes et les
// relectures dans fabrique-carte.md.
//
// Lancement (depuis frontend/) :
//   BASE_API=… COMPTE=… MOT_DE_PASSE=… node e2e/rejeux/fabrique-dossiers.mjs
//   SANS_ECRITURE=1  rien n'est écrit : liste ce qui existe déjà, ce qui serait créé, et relit l'existant
//   REFAIRE=cle,cle  remet les formes nommées dans leur état de départ — jamais de suppression ni de PATCH :
//                    forme qu'un script de rejeu ÉCRIT (`ecritPar`) : génération NEUVE (lead et calepinage
//                    « REJEU <clé> #n ») ; autre forme : document, matériel, plan (et devis) réécrits en place
//   DOSSIERS_JSON    fichier de sortie (défaut SORTIE/dossiers-rejeu.json, voir _commun.mjs)
//
// Idempotente : chaque lead s'appelle « REJEU <clé> » (ou « REJEU <clé> #n », la génération la plus haute
// l'emporte) et son calepinage porte le même titre. Au lancement, la fabrique les CHERCHE par l'API et les
// réutilise ; elle ne crée que ce qui manque. Une forme « non fabricable » n'appelle AUCUNE route ; un alias
// reprend la fiche de sa cible (même dossier, `alias_de`) ; `a_faire` dit ce qui reste à faire à la main.
//
// Interdits tenus ICI (pas par bonne volonté) : `garde()` coupe toute requête autre que GET/POST, tout POST
// hors de la liste blanche ci-dessous, et toute écriture vers un réglage de société, un envoi, une
// acceptation ou une signature. Aucun produit n'est créé ni modifié : le matériel est CHOISI parmi les
// fiches techniques du catalogue (GET) ; s'il n'en existe aucune qui convienne, la forme est « non
// fabricable » et la fabrique passe à la suivante. Un devis n'est créé que BROUILLON, par une route de
// génération existante (`ventes/devis/auto/`, `calepinages/<id>/generer-devis/`) : jamais envoyé ni accepté.
// Sortie 0 même si des formes échouent.
import { mkdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { deflateSync } from 'node:zlib'
import { request } from '@playwright/test'
import { BASE_API, DOSSIERS_JSON, ECRITURES_INTERDITES, SANS_ECRITURE, masquer } from './_commun.mjs'
import { FORMES } from './fabrique-formes.mjs'

const API = `${BASE_API}/api/django`
const CAL = `${API}/calepinage`
const REFAIRE = new Set((process.env.REFAIRE || '').split(',').map((s) => s.trim()).filter(Boolean))

// ── Garde : la fabrique n'écrit QUE par ces POST ──
const POST_PERMIS = [
  /\/api\/django\/token\/$/,
  /\/api\/django\/auth\/token\/refresh\/$/,
  /\/api\/django\/crm\/leads\/$/,
  /\/api\/django\/calepinage\/calepinages\/$/,
  /\/api\/django\/calepinage\/calepinages\/\d+\/layout\/$/,
  /\/api\/django\/calepinage\/calepinages\/\d+\/entree-electrique\/$/,
  /\/api\/django\/calepinage\/calepinages\/\d+\/fond-plan\/$/,
  // Devis BROUILLON par les routes de génération existantes (jamais d'envoi : ECRITURES_INTERDITES).
  /\/api\/django\/calepinage\/calepinages\/\d+\/generer-devis\/$/,
  /\/api\/django\/ventes\/devis\/auto\/$/,
  // Calepinage né RAPIDE d'un devis automatique.
  /\/api\/django\/calepinage\/calepinages\/depuis-modele\/$/,
]
// Réglages de société, envoi, acceptation, signature : la liste de la garde du socle (_commun.mjs).
const CONNEXION = [/\/api\/django\/token\/$/, /\/api\/django\/auth\/token\/refresh\/$/]

function garde(methode, url) {
  const chemin = url.split('?')[0]
  if (methode === 'GET') return
  if (methode !== 'POST') throw new Error(`garde : ${methode} interdit (la fabrique ne supprime ni ne remplace jamais)`)
  if (ECRITURES_INTERDITES.some((m) => m.test(chemin))) throw new Error(`garde : écriture interdite vers ${chemin}`)
  if (!POST_PERMIS.some((m) => m.test(chemin))) throw new Error(`garde : POST hors liste blanche vers ${chemin}`)
  if (SANS_ECRITURE && !CONNEXION.some((m) => m.test(chemin))) throw new Error(`garde : SANS_ECRITURE=1, POST coupé vers ${chemin}`)
}

let ctx = null
const attendre = (ms) => new Promise((r) => setTimeout(r, ms))

/** Appel d'API borné par la garde ; rend { statut, corps, texte }. Un 401 déclenche UN rafraîchissement. */
async function appel(methode, url, { data, multipart, headers } = {}) {
  garde(methode, url)
  const options = { method: methode, headers, failOnStatusCode: false, timeout: 120_000 }
  if (data !== undefined) options.data = data
  if (multipart !== undefined) options.multipart = multipart
  let rep = await ctx.fetch(url, options)
  if (rep.status() === 401 && !CONNEXION.some((m) => m.test(url))) {
    await ctx.fetch(`${API}/auth/token/refresh/`, { method: 'POST', data: {}, failOnStatusCode: false })
    rep = await ctx.fetch(url, options)
  }
  const texte = await rep.text()
  let corps = null
  try { corps = JSON.parse(texte) } catch { /* corps non JSON */ }
  return { statut: rep.status(), corps, texte }
}

/** Corps d'une réponse 2xx, sinon une erreur qui nomme le geste, le statut et le début du corps (masqué). */
function exiger(rep, quoi) {
  if (rep.statut >= 200 && rep.statut < 300) return rep.corps
  throw new Error(masquer(`${quoi} : HTTP ${rep.statut} ${rep.texte.replace(/\s+/g, ' ').slice(0, 220)}`))
}

const resultats = (corps) => (Array.isArray(corps) ? corps : corps?.results || [])

async function connexion() {
  const { COMPTE, MOT_DE_PASSE } = process.env
  if (!COMPTE || !MOT_DE_PASSE) throw new Error('COMPTE et MOT_DE_PASSE sont obligatoires (variables d’environnement)')
  ctx = await request.newContext({ ignoreHTTPSErrors: true })
  // La connexion est limitée à quelques essais par minute et par adresse : on réessaie sur 429.
  for (const pause of [0, 15_000, 30_000, 45_000]) {
    if (pause) await attendre(pause)
    const rep = await appel('POST', `${API}/token/`, { data: { username: COMPTE, password: MOT_DE_PASSE } })
    if (rep.statut === 200) {
      exiger(await appel('GET', `${API}/auth/me/`), 'session (auth/me)')
      return
    }
    if (rep.statut !== 429) throw new Error(`connexion refusée : HTTP ${rep.statut}`)
  }
  throw new Error('connexion : HTTP 429 répété (trop d’essais), relancer dans une minute')
}

// ── Matériel : CHOISI parmi les fiches du catalogue, jamais créé ──
const nombre = (v) => (v === null || v === undefined || v === '' ? null : Number(v))
const CHAMPS_MODULE = ['pmax_wc', 'vmp_v', 'voc_v', 'isc_a', 'imp_a']
const CHAMPS_ONDULEUR = ['ond_n_mppt', 'ond_mppt_v_min', 'ond_mppt_v_max', 'ond_v_max_abs', 'ond_i_max_mppt_a', 'ond_ac_kw']

async function lireFiches() {
  const fiches = []
  for (let page = 1; page <= 50; page += 1) {
    const corps = exiger(await appel('GET', `${API}/stock/fiches-techniques/?page=${page}`), 'fiches techniques')
    fiches.push(...resultats(corps))
    if (Array.isArray(corps) || !corps?.next) break
  }
  const complete = (f, champs) => champs.every((c) => nombre(f[c]) > 0)
  const norm = (f, champs) => ({ produit: f.produit, nom: [f.produit_marque, f.produit_nom].filter(Boolean).join(' '),
    ...Object.fromEntries(champs.map((c) => [c, nombre(f[c])])) })
  const parProduit = (a, b) => a.produit - b.produit
  const modulesBruts = fiches.filter((f) => f.type_fiche === 'module')
  return {
    modules: modulesBruts.filter((f) => complete(f, CHAMPS_MODULE)).map((f) => norm(f, CHAMPS_MODULE)).sort(parProduit),
    onduleurs: fiches.filter((f) => f.type_fiche === 'onduleur' && complete(f, CHAMPS_ONDULEUR)).map((f) => norm(f, CHAMPS_ONDULEUR)).sort(parProduit),
    // Fiche module INCOMPLÈTE telle qu'elle est au catalogue : Pmax renseignée, Vmp absente (rien n'est modifié).
    sansVmp: modulesBruts.filter((f) => nombre(f.pmax_wc) > 0 && !(nombre(f.vmp_v) > 0)).map((f) => norm(f, CHAMPS_MODULE)).sort(parProduit),
    batteries: fiches.filter((f) => f.type_fiche === 'batterie').map((f) => norm(f, [])).sort(parProduit),
  }
}

const JINKO_D_ABORD = (a, b) => Number(/jinko/i.test(b.nom)) - Number(/jinko/i.test(a.nom)) || a.produit - b.produit

/** { module, module2, onduleur, batterie } retenus pour une forme, ou { raison } quand le catalogue n'en a pas. */
function choisir(materiel, fiches) {
  const { modules, onduleurs, sansVmp, batteries } = fiches
  let r = null
  if (materiel.module === 'fort_courant' || materiel.onduleur === 'entree_13a5') {
    const onduleur = onduleurs.find((o) => Math.abs(o.ond_i_max_mppt_a - 13.5) <= 0.05)
    if (!onduleur) return { raison: 'aucune fiche onduleur complète du catalogue dont l’entrée MPPT admet 13,5 A (ond_i_max_mppt_a)' }
    const module = [...modules].filter((m) => m.imp_a > 13.5).sort((a, b) => b.imp_a - a.imp_a)[0]
    if (!module) return { raison: 'aucune fiche module complète du catalogue dont Imp dépasse 13,5 A (imp_a)' }
    r = { module, onduleur }
  } else {
    const POOLS = {
      pmax710: [modules.filter((m) => m.pmax_wc === 710).sort(JINKO_D_ABORD), 'aucune fiche module complète de 710 Wc au catalogue'],
      sans_vmp: [sansVmp, 'aucune fiche module du catalogue à Pmax renseignée et SANS Vmp'],
    }
    const [pool, raison] = POOLS[materiel.module] || [modules, 'aucune fiche module complète dans le catalogue']
    if (!pool.length) return { raison }
    const deux = materiel.module === 'deux'
    const paire = (admis) => {
      const a = pool.find(admis)
      const b = a && pool.find((m) => admis(m) && m.pmax_wc !== a.pmax_wc)
      return deux ? (b ? { module: a, module2: b } : null) : (a ? { module: a } : null)
    }
    if (materiel.onduleur === 'standard') {
      // Imp inconnue (fiche incomplète voulue) : le courant n'est pas vérifiable, le module reste admis.
      const admis = (o) => (m) => m.imp_a === null || m.imp_a <= o.ond_i_max_mppt_a
      if (materiel.module === 'pmax710') {
        // Le module d'abord (Jinko de préférence), puis le premier onduleur qui l'admet.
        for (const module of pool) {
          const onduleur = onduleurs.find((o) => admis(o)(module))
          if (onduleur) { r = { module, onduleur }; break }
        }
      } else {
        for (const onduleur of onduleurs) {
          const p = paire(admis(onduleur))
          if (p) { r = { ...p, onduleur }; break }
        }
      }
      if (!r) {
        return { raison: deux ? 'aucun onduleur du catalogue à fiche complète admettant DEUX modules à fiches complètes de Pmax distinctes (Imp ≤ entrée MPPT)'
          : `aucun couple module + onduleur du catalogue (${materiel.module}) avec Imp ≤ courant d’entrée MPPT` }
      }
    } else {
      const p = paire(() => true)
      if (!p) return { raison: 'aucune paire de modules à fiches complètes et Pmax distinctes dans le catalogue' }
      r = { ...p, onduleur: null }
    }
  }
  if (materiel.batterie) {
    const batterie = materiel.batterie === 'dyness' ? batteries.find((b) => /dyness/i.test(b.nom)) : batteries[0]
    if (!batterie) return { raison: materiel.batterie === 'dyness' ? 'aucune fiche batterie Dyness au catalogue' : 'aucune fiche batterie au catalogue' }
    r.batterie = batterie
  }
  return r
}

// ── Plan de fond : un PNG fabriqué ici (cadre et cloisons), reconnu par ses octets ──
const TABLE_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(octets) {
  let c = 0xffffffff
  for (const o of octets) c = TABLE_CRC[(c ^ o) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function bloc(type, donnees) {
  const longueur = Buffer.alloc(4)
  longueur.writeUInt32BE(donnees.length)
  const corps = Buffer.concat([Buffer.from(type, 'ascii'), donnees])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(corps))
  return Buffer.concat([longueur, corps, crc])
}
function planPng(largeur = 800, hauteur = 600) {
  const lignes = Buffer.alloc((largeur + 1) * hauteur, 255)
  for (let y = 0; y < hauteur; y += 1) {
    lignes[y * (largeur + 1)] = 0 // filtre « aucun »
    for (let x = 0; x < largeur; x += 1) {
      const trait = x < 40 || x >= largeur - 40 || y < 40 || y >= hauteur - 40
      const bord = (x >= 40 && x < 44) || (x < largeur - 40 && x >= largeur - 44) || (y >= 40 && y < 44) || (y < hauteur - 40 && y >= hauteur - 44)
      const cloison = (x >= 398 && x < 402) || (y >= 298 && y < 302)
      if (!trait && (bord || cloison)) lignes[y * (largeur + 1) + 1 + x] = 0
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(largeur, 0)
  ihdr.writeUInt32BE(hauteur, 4)
  ihdr[8] = 8 // 8 bits
  ihdr[9] = 0 // niveaux de gris
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloc('IHDR', ihdr), bloc('IDAT', deflateSync(lignes)), bloc('IEND', Buffer.alloc(0))])
}

// ── Recherches (idempotence) ──
const echapper = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** Lead « titre » ou « titre #n » de génération la plus haute : { lead, generation } (lead null si aucun). */
async function trouverLead(titre) {
  const corps = exiger(await appel('GET', `${API}/crm/leads/?search=${encodeURIComponent(titre)}`), 'recherche du lead')
  const motif = new RegExp(`^${echapper(titre)}(?: #(\\d+))?$`)
  let meilleur = { lead: null, generation: 0 }
  for (const l of resultats(corps)) {
    const m = (l.nom || '').trim().match(motif)
    if (!m) continue
    const generation = m[1] ? Number(m[1]) : 1
    if (generation > meilleur.generation || (generation === meilleur.generation && l.id < meilleur.lead.id)) meilleur = { lead: l, generation }
  }
  return meilleur
}
const leadDe = (c) => (c?.lead && typeof c.lead === 'object' ? c.lead.id : c?.lead)
async function calepinagesDuLead(leadId) {
  const corps = exiger(await appel('GET', `${CAL}/calepinages/?lead=${leadId}`), 'calepinages du lead')
  return resultats(corps).filter((c) => leadDe(c) === leadId)
}

// ── Écritures ──
async function ecrireDocument(calId, doc) {
  const lu = exiger(await appel('GET', `${CAL}/calepinages/${calId}/layout/`), 'lecture du layout')
  return exiger(await appel('POST', `${CAL}/calepinages/${calId}/layout/`, {
    headers: { 'If-Match': `"${lu.empreinte_document || ''}"` }, data: { roof_layout: doc },
  }), 'écriture du layout')
}
async function televerserPlan(calId) {
  const lu = exiger(await appel('GET', `${CAL}/calepinages/${calId}/layout/`), 'lecture du layout (jeton)')
  if (!lu.empreinte_document) throw new Error('fond de plan : le document n’a pas de jeton d’écriture (layout vide ?)')
  return exiger(await appel('POST', `${CAL}/calepinages/${calId}/fond-plan/`, {
    multipart: { fichier: { name: 'plan-rejeu.png', mimeType: 'image/png', buffer: planPng() }, base_empreinte: lu.empreinte_document },
  }), 'téléversement du fond de plan')
}
const LEAD_DEFAUT = { type_installation: 'residentiel', facture_hiver: '800', ville: 'Casablanca' }
function corpsDuLead(forme, nom) {
  const voulu = { ...LEAD_DEFAUT, ...forme.lead }
  const data = { nom, ville: voulu.ville, type_installation: voulu.type_installation }
  if (voulu.facture_hiver !== null && voulu.facture_hiver !== undefined) data.facture_hiver = String(voulu.facture_hiver)
  if (voulu.gps) { data.gps_lng = voulu.gps[0].toFixed(6); data.gps_lat = voulu.gps[1].toFixed(6) }
  return data
}

/** `attendu` contenu dans `lu` (le serveur peut compléter : clés en plus admises ; nombres comparés en valeur). */
function contient(lu, attendu) {
  if (attendu === null) return lu === null || lu === undefined
  if (typeof attendu !== 'object') {
    return lu === attendu || (lu !== null && lu !== undefined && lu !== '' && typeof attendu === 'number' && Number(lu) === attendu)
  }
  if (Array.isArray(attendu)) return Array.isArray(lu) && lu.length === attendu.length && attendu.every((a) => lu.some((l) => contient(l, a)))
  return !!lu && typeof lu === 'object' && Object.entries(attendu).every(([k, v]) => contient(lu[k], v))
}

// ── Relecture ──
async function relire(forme, ids, choix) {
  const relu = { choix }
  relu.lead = exiger(await appel('GET', `${API}/crm/leads/${ids.lead}/`), 'relecture du lead')
  if (forme.calepinage === false) {
    relu.calepinagesDuLead = (await calepinagesDuLead(ids.lead)).length
  } else {
    relu.detail = exiger(await appel('GET', `${CAL}/calepinages/${ids.calepinage}/`), 'relecture du calepinage')
    relu.doc = exiger(await appel('GET', `${CAL}/calepinages/${ids.calepinage}/layout/`), 'relecture du layout').roof_layout || null
    if (forme.materiel) relu.entree = exiger(await appel('GET', `${CAL}/calepinages/${ids.calepinage}/entree-electrique/`), 'relecture de l’entrée électrique')
    if (forme.plan) {
      const p = await appel('GET', `${CAL}/calepinages/${ids.calepinage}/plan-importe/`)
      relu.plan = p.statut === 200 ? p.corps : null
    }
    const devisId = ids.devis ?? relu.detail?.devis?.id ?? null
    if ((forme.devis || forme.rapide) && devisId) relu.devis = exiger(await appel('GET', `${API}/ventes/devis/${devisId}/`), 'relecture du devis')
  }
  const { ok, lu } = forme.verifier(relu)
  let verifie = !!ok
  const commun = { lead_lu: relu.lead?.id ?? null }
  if (relu.detail) {
    commun.titre_lu = relu.detail.titre ?? relu.detail.nom ?? null
    commun.lead_du_calepinage = leadDe(relu.detail)
    commun.layout_nb_panneaux = relu.detail.layout_nb_panneaux ?? null
    if (commun.titre_lu !== ids.titre || commun.lead_du_calepinage !== ids.lead) verifie = false
    if (typeof forme.panneaux === 'number' && forme.panneaux > 0 && commun.layout_nb_panneaux !== forme.panneaux) verifie = false
  }
  if (relu.devis) commun.devis_lu = { id: relu.devis.id, reference: relu.devis.reference ?? null, statut: relu.devis.statut ?? null }
  return { verifie, lu: { ...commun, ...lu } }
}

// ── Une forme ──
const idDevis = (d) => (d && typeof d === 'object' ? d.id : d) ?? null

async function fabriquer(forme, fiches) {
  const fiche = { titre: forme.titre, forme: forme.forme, lead: null, calepinage: null, statut: null, verifie: false }
  if (forme.a_faire) fiche.a_faire = forme.a_faire
  if (forme.ecritPar) fiche.ecrit_par = forme.ecritPar
  if (forme.nonFabricable) return { ...fiche, statut: 'non fabricable', raison: forme.nonFabricable }
  const refaire = REFAIRE.has(forme.cle)
  const gestes = []

  // Matériel d'abord : une forme qui ne trouve pas son matériel ne crée RIEN.
  let choix = null
  if (forme.materiel) {
    choix = choisir(forme.materiel, fiches)
    if (choix.raison) return { ...fiche, statut: 'non fabricable', raison: choix.raison }
    const resume = (m, champs) => m && Object.fromEntries(['produit', 'nom', ...champs].map((c) => [c, m[c]]))
    fiche.materiel = { module: resume(choix.module, ['imp_a', 'pmax_wc', 'vmp_v']), onduleur: resume(choix.onduleur, ['ond_i_max_mppt_a']) }
    if (choix.module2) fiche.materiel.module2 = resume(choix.module2, ['imp_a', 'pmax_wc'])
    if (choix.batterie) fiche.materiel.batterie = resume(choix.batterie, [])
  }
  const wc = (choix?.module || fiches.modules[0])?.pmax_wc ?? null

  // Lead : génération la plus haute ; REFAIRE d'une forme écrite par un script => génération neuve.
  let { lead, generation } = await trouverLead(forme.titre)
  const neuf = !lead || (refaire && !!forme.ecritPar)
  if (neuf) {
    generation = lead ? generation + 1 : 1
    const nom = generation > 1 ? `${forme.titre} #${generation}` : forme.titre
    if (SANS_ECRITURE) return { ...fiche, statut: 'à créer', raison: `lead « ${nom} » absent (SANS_ECRITURE=1)` }
    lead = exiger(await appel('POST', `${API}/crm/leads/`, { data: corpsDuLead(forme, nom) }), 'création du lead')
    gestes.push(generation > 1 ? `génération ${generation} créé` : 'lead créé')
  }
  const nomLead = (lead.nom || '').trim()
  fiche.lead = { id: lead.id, nom: nomLead }
  if (generation > 1) fiche.generation = generation
  const titreCal = forme.titreCalepinage ? `${forme.titreCalepinage}${generation > 1 ? ` #${generation}` : ''}` : nomLead
  fiche.titre = titreCal
  let devisId = null

  if (forme.calepinage !== false) {
    // Calepinage : un seul calepinage ouvert par lead (409 sinon) — on prend celui du lead.
    let cal = (await calepinagesDuLead(lead.id))[0] || null
    let nouveau = false
    if (!cal && forme.rapide) {
      // Né RAPIDE : devis automatique (BROUILLON) puis calepinage ouvert depuis ce devis. Jamais enregistré ensuite.
      if (SANS_ECRITURE) return { ...fiche, statut: 'à créer', raison: 'calepinage rapide absent (SANS_ECRITURE=1)' }
      const d = exiger(await appel('POST', `${API}/ventes/devis/auto/`, { data: { lead: lead.id },
        headers: { 'Idempotency-Key': `rejeu-${forme.cle}-${lead.id}` } }), 'devis automatique')
      devisId = d.id ?? d.devis_id ?? null
      gestes.push('devis brouillon créé')
      cal = exiger(await appel('POST', `${CAL}/calepinages/depuis-modele/`, { data: { devis_id: devisId, titre: titreCal },
        headers: { 'Idempotency-Key': `rejeu-${forme.cle}-devis-${devisId}` } }), 'calepinage depuis le devis')
      nouveau = true
      gestes.push('calepinage rapide créé')
    } else if (!cal) {
      if (SANS_ECRITURE) return { ...fiche, statut: 'à créer', raison: 'calepinage absent (SANS_ECRITURE=1)' }
      const rep = await appel('POST', `${CAL}/calepinages/`, { data: { lead: lead.id, titre: titreCal } })
      if (rep.statut === 409 && rep.corps?.calepinage_existant) cal = { id: rep.corps.calepinage_existant }
      else { cal = exiger(rep, 'création du calepinage'); nouveau = true; gestes.push('calepinage créé') }
      // Amorce, comme les specs (calepinage-perf.spec.js::calepinageA500).
      await appel('GET', `${CAL}/calepinages/${cal.id}/design-context/`)
    }
    fiche.calepinage = cal.id

    // Document : jamais pour une forme rapide (un enregistrement la passe en complet) ni pour 'vide'.
    let doc = null
    if (forme.document) {
      doc = forme.document({ wc, choix })
      const existant = exiger(await appel('GET', `${CAL}/calepinages/${cal.id}/layout/`), 'lecture du layout').roof_layout
      const vide = !existant || (!(existant.zones || []).length && !(existant.poseSurfaces || []).length)
      if (nouveau || refaire || vide) {
        if (SANS_ECRITURE) gestes.push('document à écrire')
        else { await ecrireDocument(cal.id, doc); gestes.push('document écrit') }
      }
    }

    if (forme.materiel) {
      const entree = exiger(await appel('GET', `${CAL}/calepinages/${cal.id}/entree-electrique/`), 'entrée électrique')
      const candidats = entree.candidats || {}
      const absents = [['modules', choix.module], ['modules', choix.module2], ['onduleurs', choix.onduleur], ['batteries', choix.batterie]]
        .filter(([liste, m]) => m && !(candidats[liste] || []).some((c) => c.id === m.produit))
      if (absents.length) {
        return { ...fiche, calepinage: null, calepinage_partiel: cal.id, statut: 'non fabricable',
          raison: `${absents.map(([liste, m]) => `${liste} ${m.produit}`).join(', ')} absent(s) des candidats de entree-electrique (produit inactif ?)` }
      }
      const voulu = { module_produit: choix.module?.produit ?? null, onduleur_produit: choix.onduleur?.produit ?? null,
        ...(forme.entree ? forme.entree(choix) : {}) }
      if (forme.affectation) voulu.affectation_manuelle = forme.affectation(doc)
      if (nouveau || refaire || !contient(entree.entree || {}, voulu)) {
        if (SANS_ECRITURE) gestes.push('matériel à écrire')
        else { exiger(await appel('POST', `${CAL}/calepinages/${cal.id}/entree-electrique/`, { data: voulu }), 'écriture de l’entrée électrique'); gestes.push('matériel écrit') }
      }
    }

    if (forme.plan) {
      const lu = exiger(await appel('GET', `${CAL}/calepinages/${cal.id}/layout/`), 'lecture du layout').roof_layout
      if (refaire || lu?.underlay?.kind !== 'plan') {
        if (SANS_ECRITURE) gestes.push('plan à téléverser')
        else { await televerserPlan(cal.id); gestes.push('plan téléversé') }
      }
    }

    if (forme.devis === 'brouillon') {
      // Devis BROUILLON par la route de génération du calepinage (dédup serveur lead + layout_hash).
      const detail = exiger(await appel('GET', `${CAL}/calepinages/${cal.id}/`), 'lecture du calepinage')
      devisId = idDevis(detail.devis)
      if (!devisId || nouveau || refaire) {
        if (SANS_ECRITURE) gestes.push('devis à générer')
        else {
          const g = exiger(await appel('POST', `${CAL}/calepinages/${cal.id}/generer-devis/`, { data: {} }), 'génération du devis')
          devisId = idDevis(g.devis)
          gestes.push(g.deduplique ? 'devis retrouvé' : 'devis brouillon créé')
        }
      }
    }
  }

  const { verifie, lu } = await relire(forme, { lead: lead.id, calepinage: fiche.calepinage, titre: titreCal, devis: devisId }, choix)
  if (lu.devis_lu) fiche.devis = lu.devis_lu
  const cree = gestes.some((g) => g.endsWith('créé'))
  const ecrit = gestes.some((g) => /écrit|téléversé/.test(g))
  const aFaire = gestes.some((g) => / à /.test(` ${g} `))
  const statut = cree ? 'créé' : refaire && ecrit ? 'refait' : ecrit ? 'complété' : aFaire ? 'réutilisé, à compléter' : 'réutilisé'
  return { ...fiche, statut, gestes, verifie, lu }
}

const VIDE = { modules: [], onduleurs: [], sansVmp: [], batteries: [] }

async function principal() {
  try {
    await connexion()
  } catch (erreur) {
    console.error(masquer(`Connexion impossible : ${String(erreur.message || erreur).split('\n')[0]}`))
    return
  }
  let fiches = VIDE
  try {
    fiches = await lireFiches()
  } catch (erreur) {
    console.error(masquer(`Fiches techniques illisibles (les formes à matériel seront non fabricables) : ${String(erreur.message || erreur).split('\n')[0]}`))
  }
  for (const cle of REFAIRE) if (!FORMES.some((f) => f.cle === cle)) console.error(masquer(`REFAIRE : clé inconnue « ${cle} »`))
  for (const cle of REFAIRE) {
    const alias = FORMES.find((f) => f.cle === cle)?.alias
    if (alias) console.error(masquer(`REFAIRE : « ${cle} » est un alias de « ${alias} » : refaire « ${alias} »`))
  }

  const sortie = existsSync(DOSSIERS_JSON) ? JSON.parse(readFileSync(DOSSIERS_JSON, 'utf8')) : {}
  const nonVerifiees = []
  const ligne = (cle, fiche) => {
    const ids = [fiche.lead ? `lead ${fiche.lead.id ?? fiche.lead}` : null, fiche.calepinage ? `calepinage ${fiche.calepinage}` : null,
      fiche.devis ? `devis ${fiche.devis.id} ${fiche.devis.statut}` : null].filter(Boolean).join(', ')
    const sansRelecture = ['non fabricable', 'à créer'].includes(fiche.statut)
    console.log(masquer(`${cle.padEnd(34)} ${fiche.statut}${fiche.raison ? ` : ${fiche.raison}` : ''}${fiche.alias_de ? ` de ${fiche.alias_de}` : ''}`
      + `${ids ? ` (${ids})` : ''}${sansRelecture ? '' : ` — vérifié : ${fiche.verifie ? 'oui' : 'NON'}`}`
      + `${fiche.a_faire && !sansRelecture ? ` — à faire à la main : ${fiche.a_faire.slice(0, 140)}` : ''}`))
  }
  // Les alias en dernier : ils reprennent la fiche (relue) de leur cible.
  for (const forme of [...FORMES.filter((f) => !f.alias), ...FORMES.filter((f) => f.alias)]) {
    let fiche
    if (forme.alias) {
      const cible = sortie[forme.alias]
      fiche = cible && typeof cible === 'object'
        ? { ...cible, titre: cible.titre, forme: forme.forme, statut: 'alias', alias_de: forme.alias }
        : { titre: forme.titre, forme: forme.forme, lead: null, calepinage: null, statut: 'à créer', alias_de: forme.alias, verifie: false }
    } else {
      try {
        fiche = await fabriquer(forme, fiches)
      } catch (erreur) {
        fiche = { titre: forme.titre, forme: forme.forme, lead: null, calepinage: null, statut: 'échec', verifie: false,
          raison: masquer(String(erreur.message || erreur).split('\n')[0].slice(0, 300)) }
      }
    }
    if (fiche.statut === 'non fabricable' || fiche.statut === 'échec') fiche.calepinage = null
    fiche.fabrique_le = new Date().toISOString()
    // Une forme seulement « à créer » (SANS_ECRITURE) n'écrase pas une fiche déjà connue.
    if (!(SANS_ECRITURE && fiche.statut === 'à créer' && sortie[forme.cle])) sortie[forme.cle] = fiche
    if (!fiche.verifie && !['non fabricable', 'à créer'].includes(fiche.statut)) nonVerifiees.push(forme.cle)
    ligne(forme.cle, fiche)
  }
  await ctx.dispose()

  if (SANS_ECRITURE) {
    console.log(`SANS_ECRITURE=1 : rien n'a été écrit, ni dans l'application ni dans ${DOSSIERS_JSON}`)
  } else {
    mkdirSync(dirname(DOSSIERS_JSON), { recursive: true })
    writeFileSync(DOSSIERS_JSON, masquer(JSON.stringify(sortie, null, 2)))
    console.log(DOSSIERS_JSON)
  }
  if (nonVerifiees.length) console.log(`Formes NON vérifiées après relecture : ${nonVerifiees.join(', ')}`)
}

await principal().catch((erreur) => console.error(masquer(`Fabrique interrompue : ${String(erreur.message || erreur).split('\n')[0]}`)))
process.exit(0)
