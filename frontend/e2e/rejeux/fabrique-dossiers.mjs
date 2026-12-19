// Fabrique des dossiers de rejeu : crée PAR L'API les dossiers qui manquent aux scripts de rejeu et écrit
// le JSON `clé -> { calepinage, lead, titre, verifie, lu, ... }` que le socle lit (`dossierFabrique()`,
// `ficheFabrique()` de _commun.mjs). Les formes sont décrites dans fabrique-formes.mjs, les routes et les
// relectures dans fabrique-carte.md.
//
// Lancement (depuis frontend/) :
//   BASE_API=… COMPTE=… MOT_DE_PASSE=… node e2e/rejeux/fabrique-dossiers.mjs
//   SANS_ECRITURE=1  rien n'est écrit : liste ce qui existe déjà, ce qui serait créé, et relit l'existant
//   REFAIRE=cle,cle  réécrit le DOCUMENT (et le matériel, le plan) des formes nommées — jamais de suppression
//   DOSSIERS_JSON    fichier de sortie (défaut SORTIE/dossiers-rejeu.json, voir _commun.mjs)
//
// Idempotente : chaque lead s'appelle « REJEU <clé> » et son calepinage porte le même titre. Au lancement,
// la fabrique les CHERCHE par l'API et les réutilise ; elle ne crée que ce qui manque.
//
// Interdits tenus ICI (pas par bonne volonté) : `garde()` coupe toute requête autre que GET/POST, tout POST
// hors de la liste blanche ci-dessous, et toute écriture vers un réglage de société, un envoi, une
// acceptation ou une signature. Aucun produit n'est créé ni modifié : le matériel est CHOISI parmi les
// fiches techniques du catalogue (GET) ; s'il n'en existe aucune qui convienne, la forme est « non
// fabricable » et la fabrique passe à la suivante. Sortie 0 même si des formes échouent.
import { mkdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { deflateSync } from 'node:zlib'
import { request } from '@playwright/test'
import { BASE_API, DOSSIERS_JSON, SANS_ECRITURE, masquer } from './_commun.mjs'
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
]
// Même liste que la garde du socle (réglages de société, envoi, acceptation, signature) : doublée ici
// parce que _commun.mjs ne l'exporte pas.
const ECRITURES_INTERDITES = [
  /\/parametres\//, /\/calepinage\/reglages/, /\/calepinage\/parametres/,
  /\/envoyer\/?(\?|$)/, /\/accepter\/?(\?|$)/, /\/signer\/?(\?|$)/, /\/marquer[-_]envoye/,
]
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
  return {
    modules: fiches.filter((f) => f.type_fiche === 'module' && complete(f, CHAMPS_MODULE)).map((f) => norm(f, CHAMPS_MODULE)).sort(parProduit),
    onduleurs: fiches.filter((f) => f.type_fiche === 'onduleur' && complete(f, CHAMPS_ONDULEUR)).map((f) => norm(f, CHAMPS_ONDULEUR)).sort(parProduit),
  }
}

/** { module, onduleur } retenus pour une forme, ou { raison } quand le catalogue n'en a pas. */
function choisir(materiel, fiches) {
  const { modules, onduleurs } = fiches
  if (materiel.module === 'fort_courant' || materiel.onduleur === 'entree_13a5') {
    const onduleur = onduleurs.find((o) => Math.abs(o.ond_i_max_mppt_a - 13.5) <= 0.05)
    if (!onduleur) return { raison: 'aucune fiche onduleur complète du catalogue dont l’entrée MPPT admet 13,5 A (ond_i_max_mppt_a)' }
    const module = [...modules].filter((m) => m.imp_a > 13.5).sort((a, b) => b.imp_a - a.imp_a)[0]
    if (!module) return { raison: 'aucune fiche module complète du catalogue dont Imp dépasse 13,5 A (imp_a)' }
    return { module, onduleur }
  }
  if (materiel.onduleur === 'standard') {
    for (const onduleur of onduleurs) {
      const module = modules.find((m) => m.imp_a <= onduleur.ond_i_max_mppt_a)
      if (module) return { module, onduleur }
    }
    return { raison: 'aucun couple module + onduleur du catalogue à fiches complètes avec Imp ≤ courant d’entrée MPPT' }
  }
  if (!modules.length) return { raison: 'aucune fiche module complète dans le catalogue' }
  return { module: modules[0], onduleur: null }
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
async function trouverLead(titre) {
  const corps = exiger(await appel('GET', `${API}/crm/leads/?search=${encodeURIComponent(titre)}`), 'recherche du lead')
  return resultats(corps).filter((l) => (l.nom || '').trim() === titre).sort((a, b) => a.id - b.id)[0] || null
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
  }
  const { ok, lu } = forme.verifier(relu)
  let verifie = !!ok
  const commun = { lead_lu: relu.lead?.id ?? null }
  if (relu.detail) {
    commun.titre_lu = relu.detail.titre ?? relu.detail.nom ?? null
    commun.lead_du_calepinage = leadDe(relu.detail)
    commun.layout_nb_panneaux = relu.detail.layout_nb_panneaux ?? null
    if (commun.titre_lu !== forme.titre || commun.lead_du_calepinage !== ids.lead) verifie = false
    if (typeof forme.panneaux === 'number' && forme.panneaux > 0 && commun.layout_nb_panneaux !== forme.panneaux) verifie = false
  }
  return { verifie, lu: { ...commun, ...lu } }
}

// ── Une forme ──
async function fabriquer(forme, fiches) {
  const fiche = { titre: forme.titre, forme: forme.forme, lead: null, calepinage: null, statut: null, verifie: false }
  const refaire = REFAIRE.has(forme.cle)
  const gestes = []

  // Matériel d'abord : une forme qui ne trouve pas son matériel ne crée RIEN.
  let choix = null
  if (forme.materiel) {
    choix = choisir(forme.materiel, fiches)
    if (choix.raison) return { ...fiche, statut: 'non fabricable', raison: choix.raison }
    fiche.materiel = { module: choix.module && { produit: choix.module.produit, nom: choix.module.nom, imp_a: choix.module.imp_a, pmax_wc: choix.module.pmax_wc },
      onduleur: choix.onduleur && { produit: choix.onduleur.produit, nom: choix.onduleur.nom, ond_i_max_mppt_a: choix.onduleur.ond_i_max_mppt_a } }
  }
  const wc = (choix?.module || fiches.modules[0])?.pmax_wc ?? null

  // Lead.
  let lead = await trouverLead(forme.titre)
  if (!lead) {
    if (SANS_ECRITURE) return { ...fiche, statut: 'à créer', raison: 'lead absent (SANS_ECRITURE=1)' }
    lead = exiger(await appel('POST', `${API}/crm/leads/`, {
      data: { nom: forme.titre, ville: 'Casablanca', type_installation: 'residentiel', facture_hiver: '800' },
    }), 'création du lead')
    gestes.push('lead créé')
  }
  fiche.lead = lead.id

  if (forme.calepinage !== false) {
    // Calepinage : un seul calepinage ouvert par lead (409 sinon) — on prend celui du lead.
    let cal = (await calepinagesDuLead(lead.id))[0] || null
    let nouveau = false
    if (!cal) {
      if (SANS_ECRITURE) return { ...fiche, statut: 'à créer', raison: 'calepinage absent (SANS_ECRITURE=1)' }
      const rep = await appel('POST', `${CAL}/calepinages/`, { data: { lead: lead.id, titre: forme.titre } })
      if (rep.statut === 409 && rep.corps?.calepinage_existant) cal = { id: rep.corps.calepinage_existant }
      else { cal = exiger(rep, 'création du calepinage'); nouveau = true; gestes.push('calepinage créé') }
      // Amorce, comme les specs (calepinage-perf.spec.js::calepinageA500).
      await appel('GET', `${CAL}/calepinages/${cal.id}/design-context/`)
    }
    fiche.calepinage = cal.id

    const existant = exiger(await appel('GET', `${CAL}/calepinages/${cal.id}/layout/`), 'lecture du layout').roof_layout
    const vide = !existant || (!(existant.zones || []).length && !(existant.poseSurfaces || []).length)
    if (nouveau || refaire || vide) {
      if (SANS_ECRITURE) gestes.push('document à écrire')
      else { await ecrireDocument(cal.id, forme.document({ wc })); gestes.push('document écrit') }
    }

    if (forme.materiel) {
      const entree = exiger(await appel('GET', `${CAL}/calepinages/${cal.id}/entree-electrique/`), 'entrée électrique')
      const candidats = entree.candidats || {}
      const estCandidat = (liste, id) => (liste || []).some((c) => c.id === id)
      if (choix.module && !estCandidat(candidats.modules, choix.module.produit)) {
        return { ...fiche, calepinage: null, calepinage_partiel: cal.id, statut: 'non fabricable',
          raison: `module ${choix.module.produit} absent des candidats de entree-electrique (produit inactif ?)` }
      }
      if (choix.onduleur && !estCandidat(candidats.onduleurs, choix.onduleur.produit)) {
        return { ...fiche, calepinage: null, calepinage_partiel: cal.id, statut: 'non fabricable',
          raison: `onduleur ${choix.onduleur.produit} absent des candidats de entree-electrique (produit inactif ?)` }
      }
      const voulu = { module_produit: choix.module?.produit ?? null, onduleur_produit: choix.onduleur?.produit ?? null }
      if (forme.affectation) voulu.affectation_manuelle = forme.affectation()
      const deja = entree.entree || {}
      const different = deja.module_produit !== voulu.module_produit || deja.onduleur_produit !== voulu.onduleur_produit
        || (forme.affectation && !voulu.affectation_manuelle.every((v) => (deja.affectation_manuelle || []).some((l) => l.module === v.module
          && l.chaine === v.chaine && l.mppt === v.mppt && l.onduleur === v.onduleur)))
      if (nouveau || refaire || different) {
        if (SANS_ECRITURE) gestes.push('matériel à écrire')
        else { exiger(await appel('POST', `${CAL}/calepinages/${cal.id}/entree-electrique/`, { data: voulu }), 'écriture de l’entrée électrique'); gestes.push('matériel écrit') }
      }
    }

    if (forme.plan) {
      const doc = exiger(await appel('GET', `${CAL}/calepinages/${cal.id}/layout/`), 'lecture du layout').roof_layout
      if (refaire || doc?.underlay?.kind !== 'plan') {
        if (SANS_ECRITURE) gestes.push('plan à téléverser')
        else { await televerserPlan(cal.id); gestes.push('plan téléversé') }
      }
    }
  }

  const { verifie, lu } = await relire(forme, { lead: lead.id, calepinage: fiche.calepinage }, choix)
  const cree = gestes.some((g) => g.endsWith('créé'))
  const ecrit = gestes.some((g) => /écrit|téléversé/.test(g))
  const aFaire = gestes.some((g) => / à /.test(` ${g} `))
  const statut = cree ? 'créé' : refaire && ecrit ? 'refait' : ecrit ? 'complété' : aFaire ? 'réutilisé, à compléter' : 'réutilisé'
  return { ...fiche, statut, gestes, verifie, lu }
}

async function principal() {
  try {
    await connexion()
  } catch (erreur) {
    console.error(masquer(`Connexion impossible : ${String(erreur.message || erreur).split('\n')[0]}`))
    return
  }
  let fiches = { modules: [], onduleurs: [] }
  try {
    fiches = await lireFiches()
  } catch (erreur) {
    console.error(masquer(`Fiches techniques illisibles (les formes à matériel seront non fabricables) : ${String(erreur.message || erreur).split('\n')[0]}`))
  }
  for (const cle of REFAIRE) if (!FORMES.some((f) => f.cle === cle)) console.error(masquer(`REFAIRE : clé inconnue « ${cle} »`))

  const sortie = existsSync(DOSSIERS_JSON) ? JSON.parse(readFileSync(DOSSIERS_JSON, 'utf8')) : {}
  const nonVerifiees = []
  for (const forme of FORMES) {
    let fiche
    try {
      fiche = await fabriquer(forme, fiches)
    } catch (erreur) {
      fiche = { titre: forme.titre, forme: forme.forme, lead: null, calepinage: null, statut: 'échec', verifie: false,
        raison: masquer(String(erreur.message || erreur).split('\n')[0].slice(0, 300)) }
    }
    if (fiche.statut === 'non fabricable' || fiche.statut === 'échec') fiche.calepinage = null
    fiche.fabrique_le = new Date().toISOString()
    // Une forme seulement « à créer » (SANS_ECRITURE) n'écrase pas une fiche déjà connue.
    if (!(SANS_ECRITURE && fiche.statut === 'à créer' && sortie[forme.cle])) sortie[forme.cle] = fiche
    if (!fiche.verifie && fiche.statut !== 'non fabricable' && fiche.statut !== 'à créer') nonVerifiees.push(forme.cle)
    const ids = [fiche.lead ? `lead ${fiche.lead}` : null, fiche.calepinage ? `calepinage ${fiche.calepinage}` : null].filter(Boolean).join(', ')
    console.log(masquer(`${forme.cle.padEnd(26)} ${fiche.statut}${fiche.raison ? ` : ${fiche.raison}` : ''}`
      + `${ids ? ` (${ids})` : ''}${fiche.statut === 'non fabricable' || fiche.statut === 'à créer' ? '' : ` — vérifié : ${fiche.verifie ? 'oui' : 'NON'}`}`))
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
