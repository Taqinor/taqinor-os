import { Outbox, majAtomique, makeOpId } from '../../../lib/offlineOutbox'
import { createModuleOutboxStore } from '../../../lib/offlineStore'
import { frenchError } from '../../../lib/frenchError'
import { AUTH_LOGOUT_EVENT } from '../../../providers/session-bridge'
import { ecrire } from './api'

/* Stock L5 — la file du téléphone (critère K13). Moteur : la classe `Outbox` commune ; magasin PROPRE, car le point de
   synchro partagé (`/offlinesync/operations/batch/`) n'a aucun traitement pour ces routes. Règles :
   · un geste est écrit sur le téléphone AVANT de partir : fermer l'appli en plein envoi ne perd rien ;
   · les gestes partent un par un, dans l'ordre, chacun par sa route avec sa clé d'origine ;
   · réseau, 5xx, 401, 408, 429, « déjà en cours » : gardé, l'ordre attend. Autre 4xx : levé à l'écran s'il attend encore,
     sinon rangé dans les refusés avec sa phrase. Rien ne s'efface sans la personne ;
   · chaque geste porte son compte ; celui d'un autre compte n'est ni envoyé ni montré ; tout est vidé à la déconnexion ;
   · un seul envoi à la fois : une chaîne dans la page, `navigator.locks` entre les onglets, la clé en dernier recours. */
export const MAGASIN = 'stock-gestes'
export const ATTENTES = [15, 30, 60, 120, 300] // secondes entre deux reprises, tant que rien ne passe
const PATIENCE = 25000 // au-delà, l'écran est rendu : le geste reste gardé (délai d'axios : 20 s)
/* Le serveur oublie les clés après 24 h (`core.purge_idempotency_records`) : un geste parti sans réponse depuis plus
   longtemps pourrait compter deux fois. Il n'est plus rejoué seul, la personne vérifie d'abord. */
const CLE_SURE = 23 * 3600 * 1000
const TROP_VIEUX = "Parti il y a plus d'un jour, sans réponse. Regardez dans le journal s'il est déjà compté avant de réessayer."
const DEJA_RECU = "Cet envoi a déjà été reçu avec un autre contenu. Regardez dans le journal avant de l'abandonner."

let magasin = null // l'état Redux, lu à l'instant : jamais un compte recopié qui aurait changé
let desabonner = null
let dernierCompte = null
let coupure = false // le dernier essai n'a reçu aucune réponse
let echecs = 0
let minuterie = null
let chaine = Promise.resolve()
let etat = { aEnvoyer: 0, sansReseau: false, gardes: [], refuses: [] }
let connues = []
const attentes = new Map() // clé → { promesse, resolve, reject, corps, issue }
const ecouteurs = new Set()
const base = createModuleOutboxStore(MAGASIN)

const horsLigne = () => typeof navigator !== 'undefined' && navigator.onLine === false
const compteCourant = () => {
  const u = magasin?.getState?.()?.auth?.user
  return u?.id == null ? null : `${u.active_company_id ?? u.company_id ?? ''}:${u.id}`
}
const empreinte = ({ methode, url, corps }) => JSON.stringify([methode, url, corps])

// ── État partagé ─────────────────────────────────────────────────────────────
function publier(ops = connues) {
  connues = ops
  const compte = compteCourant()
  const miennes = compte ? ops.filter((o) => o.payload.compte === compte) : []
  const refuses = miennes.filter((o) => o.serverError).map((o) => ({
    cle: o.client_op_id, titre: o.payload.titre || 'Geste de stock', raison: o.serverError, url: o.payload.url, corps: o.payload.corps,
    ...(o.depassement ? { depassement: o.depassement } : {}),
    ...(o.chantiers ? { chantiers: o.chantiers } : {}),
  }))
  // Ce qui attend, avec son adresse et son contenu : un écran rouvert sait que CE geste est déjà fait et ne le redemande pas.
  const gardes = miennes.filter((o) => !o.serverError).map((o) => ({
    cle: o.client_op_id, titre: o.payload.titre || 'Geste de stock', url: o.payload.url, corps: o.payload.corps,
  }))
  const aEnvoyer = gardes.length
  etat = { aEnvoyer, sansReseau: horsLigne() || (coupure && aEnvoyer > 0), gardes, refuses }
  ecouteurs.forEach((cb) => cb())
}
export const lireEtat = () => etat
export function observer(cb) {
  ecouteurs.add(cb)
  return () => ecouteurs.delete(cb)
}
const modifier = async (fn) => {
  const ops = await majAtomique(base, fn)
  publier(ops)
  return ops
}
const relire = async () => { const ops = await base.load(); publier(ops); return ops }

/* Ce que l'`Outbox` voit du magasin : les gestes de CE compte, sans les refusés (il les retenterait seul quand il ne
   reste qu'eux). Une clé refusée remise en file reprend sa place, avec le nouveau corps. */
function vue(compte) {
  const visible = (o) => o.payload.compte === compte && !o.serverError
  return {
    load: async () => (await base.load()).filter(visible),
    update: async (fn) => (await modifier((ops) => {
      const apres = new Map(fn(ops.filter(visible)).map((o) => [o.client_op_id, o]))
      const gardes = ops.flatMap((o) => {
        const neuf = apres.get(o.client_op_id)
        apres.delete(o.client_op_id)
        if (neuf) return [neuf]
        return visible(o) ? [] : [o]
      })
      return [...gardes, ...apres.values()]
    })).filter(visible),
  }
}

// ── Envoi d'un geste ─────────────────────────────────────────────────────────
const passager = (err) => {
  const { status, data } = err?.response ?? {}
  return !status || [401, 408, 425, 429].includes(status) || status >= 500 || data?.code === 'idempotency_en_cours'
}
const changer = (cle, champs) => modifier((ops) => ops.map((o) => (o.client_op_id === cle ? { ...o, ...champs } : o)))

async function envoyerUn(op, compte, bilan) {
  const cle = op.client_op_id
  const { methode, url, corps } = op.payload
  if (compteCourant() !== compte) throw new Error('compte changé')
  if (op.essaye_le && Date.now() - op.essaye_le > CLE_SURE) return { client_op_id: cle, status: 'error', error: TROP_VIEUX }
  // Noté AVANT de partir : si la réponse se perd, on sait depuis quand. En mode avion, rien n'est parti.
  if (!op.essaye_le && !horsLigne()) await changer(cle, { essaye_le: Date.now() })
  try {
    const donnees = await ecrire(methode, url, corps, cle)
    coupure = false
    echecs = 0
    if (attentes.has(cle)) attentes.get(cle).issue = { donnees }
    return { client_op_id: cle, status: 'applied' }
  } catch (err) {
    coupure = !err?.response
    if (passager(err)) {
      bilan.bloque = err
      if ([401, 429].includes(err?.response?.status) && !op.essaye_le) await changer(cle, { essaye_le: null })
      throw new Error('gardé', { cause: err }) // sans `response` : l'Outbox garde la file intacte
    }
    echecs = 0
    if (attentes.has(cle)) { // l'écran attend encore : il reçoit le refus tel quel et garde sa saisie
      attentes.get(cle).issue = { err }
      return { client_op_id: cle, status: 'replayed' }
    }
    const phrase = frenchError(err, 'Refusé par le serveur.')
    const { status, data } = err.response
    if (status === 409 && data?.code === 'depassement') { // refusé au rejeu : ses phrases restent, « quand même » reste possible
      const phrases = (data.lignes ?? []).map((l) => l.message).filter(Boolean)
      await changer(cle, { depassement: phrases })
      return { client_op_id: cle, status: 'error', error: phrases.join(' ') || phrase }
    }
    if (status === 409 && data?.code === 'chantier_requis') await changer(cle, { chantiers: data.chantiers ?? [] }) // à choisir sur l'écran
    return { client_op_id: cle, status: 'error', error: /Idempotency-Key/i.test(phrase) ? DEJA_RECU : phrase }
  }
}

const rendre = (cle, attente, issue) => {
  if (attentes.get(cle) !== attente) return
  attentes.delete(cle)
  if (issue?.err) attente.reject(issue.err)
  else attente.resolve(issue ? { etat: 'envoye', donnees: issue.donnees } : { etat: 'garde' })
}

async function passe() {
  const compte = compteCourant()
  if (!compte) return
  const bilan = { bloque: null }
  const sender = async ([op]) => {
    try { return { results: [await envoyerUn(op, compte, bilan)] } } catch (err) { bilan.bloque ??= err; throw err }
  }
  const file = new Outbox({ store: vue(compte), sender, maxBatch: 1 })
  // Un refus arrête `flush()` : on reprend avec les suivants, le refusé est sorti de la vue.
  while (!bilan.bloque && compteCourant() === compte && await file.count() > 0) {
    await file.flush()
    attentes.forEach((a, cle) => { if (a.issue) rendre(cle, a, a.issue) })
  }
  publier()
  // Session expirée : inutile d'insister, la reprise vient de la reconnexion ou du retour sur l'écran.
  if (bilan.bloque && bilan.bloque.response?.status !== 401) prevoir()
}

const sousVerrou = (fn) => (typeof navigator !== 'undefined' && navigator.locks?.request
  ? navigator.locks.request(`taqinor-${MAGASIN}`, fn) : fn())
function enChaine(fn) {
  const p = chaine.then(() => sousVerrou(fn))
  chaine = p.catch(() => {})
  return p
}
function prevoir() {
  clearTimeout(minuterie)
  minuterie = setTimeout(reprendre, ATTENTES[Math.min(echecs, ATTENTES.length - 1)] * 1000)
  echecs += 1
}
/** Relit le téléphone et envoie ce qui attend. Ne lève jamais. */
export function reprendre() {
  clearTimeout(minuterie)
  return relire().then(() => (etat.aEnvoyer > 0 ? enChaine(passe) : undefined)).catch(() => {})
}

// ── Gestes de l'écran ────────────────────────────────────────────────────────
/** L'écran donne le magasin Redux : le compte y est lu, et la file reprend quand il arrive. */
export function brancher(store) {
  if (!store || store === magasin) return
  desabonner?.()
  magasin = store
  const suivre = () => {
    const compte = compteCourant()
    if (compte === dernierCompte) return
    dernierCompte = compte
    if (compte) reprendre()
    else publier()
  }
  dernierCompte = null
  desabonner = store.subscribe(suivre)
  suivre()
}

/** Écrit le geste sur le téléphone ; faux s'il n'y tient pas (mémoire pleine) : on ne dira jamais « gardé » à tort. */
async function garder(cle, payload) {
  try {
    const deja = (await base.load()).find((o) => o.client_op_id === cle && !o.serverError)
    if (deja && empreinte(deja.payload) !== empreinte(payload)) {
      // Corrigé avant d'être parti : attend l'envoi en cours, puis remplace. Le serveur refuse une clé déjà servie.
      await enChaine(() => changer(cle, { payload }))
    }
    await new Outbox({ store: vue(payload.compte) }).enqueue('stock.geste', payload, { clientOpId: cle, queuedAt: new Date().toISOString() })
    return (await base.load()).some((o) => o.client_op_id === cle)
  } catch { return false }
}

export async function envoyer({ titre = '', methode = 'post', url, corps, cle = makeOpId() }) {
  const compte = compteCourant()
  const fichier = typeof FormData !== 'undefined' && corps instanceof FormData
  const direct = async () => ({ etat: 'envoye', donnees: await ecrire(methode, url, corps, cle) })
  if (!compte || fichier) return direct() // sans compte connu ou avec un fichier : rien à garder
  const payload = { titre, methode, url, corps: JSON.parse(JSON.stringify(corps ?? {})), compte }
  const marque = empreinte(payload)
  const encours = attentes.get(cle)
  if (encours?.marque === marque) return encours.promesse // double appui : un seul envoi
  const attente = { marque, issue: null }
  attente.promesse = new Promise((resolve, reject) => Object.assign(attente, { resolve, reject }))
  attente.promesse.catch(() => {})
  if (encours) await encours.promesse.catch(() => {})
  attentes.set(cle, attente)
  if (!(await garder(cle, payload))) {
    attentes.delete(cle)
    return direct()
  }
  const minuteur = setTimeout(() => { if (!attente.issue) rendre(cle, attente, null) }, PATIENCE)
  enChaine(passe).catch(() => {}).then(() => rendre(cle, attente, attente.issue))
  return attente.promesse.finally(() => clearTimeout(minuteur))
}

/** L'écran qui attendait est parti : le geste reste, un refus arrivé ensuite se range avec sa phrase. */
export function detacher(cle) {
  const attente = attentes.get(cle)
  if (attente && !attente.issue) rendre(cle, attente, null)
}

/** « Réessayer » : avec `cle`, le geste refusé repart à sa place avec la même clé ; sans, relance ce qui attend. */
export async function rejouer(cle) {
  if (cle) await changer(cle, { serverError: undefined, essaye_le: null, depassement: undefined, chantiers: undefined })
  echecs = 0
  return reprendre()
}
/** « Passer quand même » : le geste refusé pour dépassement repart à sa place, même clé (un refus n'est pas mémorisé). */
export async function passerQuandMeme(cle) {
  await modifier((ops) => ops.map((o) => (o.client_op_id === cle ? {
    ...o, serverError: undefined, depassement: undefined, essaye_le: null,
    payload: { ...o.payload, corps: { ...o.payload.corps, accepter_depassement: true } },
  } : o)))
  echecs = 0
  return reprendre()
}
/** Retour refusé faute de chantier : il repart à sa place avec le chantier choisi, même clé. */
export async function choisirChantierRefuse(cle, installation) {
  await modifier((ops) => ops.map((o) => (o.client_op_id === cle ? {
    ...o, serverError: undefined, chantiers: undefined, essaye_le: null,
    payload: { ...o.payload, corps: { ...o.payload.corps, installation } },
  } : o)))
  echecs = 0
  return reprendre()
}
/** « Abandonner » : la seule façon d'effacer un geste ; l'écran demande confirmation avant. */
export const abandonner = (cle) => modifier((ops) => ops.filter((o) => o.client_op_id !== cle)).then(() => {})

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { coupure = false; echecs = 0; reprendre() })
  window.addEventListener('offline', () => publier())
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reprendre() })
  window.addEventListener(AUTH_LOGOUT_EVENT, () => {
    clearTimeout(minuterie)
    coupure = false
    modifier(() => []).catch(() => {})
  })
}
