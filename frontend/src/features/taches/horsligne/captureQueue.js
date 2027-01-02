import { useSyncExternalStore } from 'react'
import { Outbox, majAtomique } from '../../../lib/offlineOutbox'
import { createModuleOutboxStore } from '../../../lib/offlineStore'
import {
  classerErreur, modifierPoint, nouvelleCle, planifierTache, saisieRapide, terminerTache,
} from '../../../api/tachesApi'
import { frenchError } from '../../../lib/frenchError'
import { errorMessageFrom, toastError } from '../../../lib/toast'
import { estEnLigne } from '../lib/enLigne'
import { fermerToastSi, proposerAnnuler } from '../lib/gestes'
import { corpsQuand, quandAffiche } from '../lib/textes'
import { SESSION_RESTORED_EVENT } from '../../../providers/session-bridge'
import { EVENEMENT_DECONNEXION } from './cacheJournee'

const EVENEMENT_CREEES = 'taqinor:taches:creees' // = lib/fiche.js, FeuilleSaisie (sans import : la file reste sans routeur)

/* ============================================================================
   TCH100 — La file d'envoi hors ligne du module Tâches : UN `Outbox` (lib/offlineOutbox.js — le moteur unique de
   l'application, jamais un second) sur `createModuleOutboxStore('taches')`. Quatre gestes se mettent en file quand
   le réseau manque : AJOUTER (`saisie-rapide/`, `client_id`), COCHER (`terminer/`), REPORTER (`planifier/`,
   `lock_version` du cache), cocher un POINT de check-list (`checklist/{id}/`). Le reste de l'app est grisé hors ligne (coquille, `useEnLigne`).
   Sources : reference/api.md §5, reference/regles.md « Hors ligne et conflit entre appareils » ; textes.md §2.1.
   RÈGLES (donnees.md inv. 31) :
     · chaque op porte le compte qui l'a faite (`user_id`, `company_id`) et envoie `proprietaire_attendu` ;
     · une op d'un AUTRE compte n'est jamais envoyée : jetée (jamais écrite chez le mauvais propriétaire) —
       qu'on le sache ici (compte courant ≠ compte de l'op) ou par le 409 `autre_compte` du serveur ;
     · un 409 `conflit_version` n'écrase rien : l'op reste en file, le conflit est rendu à la coquille (bandeau
       « Garder la mienne · Prendre l'autre ») ;
     · rejeu SÛR : l'`Idempotency-Key` est le `client_op_id` ; une coupure en plein rejeu laisse la file intacte ;
     · tout (file, cache) est vidé à `taqinor:auth-logout` (poste partagé).
   ========================================================================== */

export const TYPES = { AJOUTER: 'ajouter', COCHER: 'cocher', REPORTER: 'reporter', POINT: 'point' }
export const MESSAGE_AUTRE_COMPTE = "Une action d'un autre compte a été retirée de la file."
export const MESSAGE_AUTRE_SOCIETE = 'Faite dans une autre société : elle partira quand tu y reviendras.'
/** Toast d'un geste mis en file (textes.md §2.15 « Hors ligne »). */
export const MESSAGE_EN_FILE = 'Partira dès le retour du réseau'

let compte = null
const ecouteurs = new Set()
const jetees = []

/** Pose le compte qui écrit (la coquille l'appelle avec l'utilisateur connecté). `null` : plus personne. */
export function definirCompteFile(userId, companyId = null) {
  compte = Number.isInteger(userId) ? { userId, companyId } : null
}

export const compteFile = () => compte

// ── Les conflits, gardés par compte sur l'appareil (préfixe `taches:`, vidé à la déconnexion) ──
const cleConflits = (userId) => `taches:conflits:${userId}`
let memoire = null // { userId, carte: client_op_id → { lockVersion, actuel } }

function lireConflits(userId) {
  try { return new Map(JSON.parse(window.localStorage.getItem(cleConflits(userId))) ?? []) } catch { return new Map() }
}
/** Les conflits d'UN compte (le courant par défaut), relus du stockage au premier accès. */
function conflits(userId = compte?.userId ?? null) {
  if (memoire?.userId !== userId) memoire = { userId, carte: userId === null ? new Map() : lireConflits(userId) }
  return memoire.carte
}
/** Réécrit les conflits lus en dernier ; `false` : stockage refusé, ils ne vivront qu'en mémoire. */
function ecrireConflits() {
  if (!memoire || memoire.userId === null) return false
  try {
    const cle = cleConflits(memoire.userId)
    if (memoire.carte.size) window.localStorage.setItem(cle, JSON.stringify([...memoire.carte]))
    else window.localStorage.removeItem(cle)
    return true
  } catch {
    return false
  }
}

let version = 0
function notifier() {
  version += 1
  for (const cb of [...ecouteurs]) cb()
}

/** S'abonne aux changements de la file (mise en file, rejeu, conflit, abandon). */
export function observerFile(cb) {
  ecouteurs.add(cb)
  return () => ecouteurs.delete(cb)
}

// ── Rejeu ────────────────────────────────────────────────────────────────────

/** Une op transitoire (coupure, 401, 408, 429, 5xx) : on ne tranche pas, la file reste intacte. */
const transitoire = (err) => {
  const statut = err?.response?.status
  return !statut || statut === 401 || statut === 408 || statut === 429 || statut >= 500
}

// ── Les lignes d'une phrase (partagées avec la feuille de saisie) ───────────

/** Les champs d'une ligne lue qui disent QUAND la faire : la phrase en a dit un, le jour de l'écran s'efface. */
const CHAMPS_QUAND = ['jour_prevu', 'moment', 'heure_debut', 'quelque_jour']

/**
 * La ligne à créer : les champs lus, puis ce que la personne a posé à la main (Quand, priorité du projet).
 * R2-002 — `quandDefaut` est le jour de l'ÉCRAN (Aujourd'hui, case de l'Agenda) : il ne vaut que si la phrase n'a lu
 * aucun jour (« demain » l'emporte) ; `quand`, choisi à la main dans « Quand », l'emporte sur la phrase.
 */
export function construireLigne(ligne, { cid, quand, quandDefaut, priorites }) {
  const champs = { ...(ligne.champs ?? {}) }
  if (champs.nouveau_projet) {
    const nom = champs.nouveau_projet.nom
    champs.nouveau_projet = { ...champs.nouveau_projet, priorite: priorites?.[nom] ?? champs.nouveau_projet.priorite }
  }
  const phraseDitQuand = CHAMPS_QUAND.some((cle) => Boolean(champs[cle]))
  return {
    index: ligne.index,
    collage: ligne.collage,
    client_id: `${cid}:${ligne.index}`,
    titre: ligne.titre,
    ...(quandDefaut && !phraseDitQuand ? quandDefaut : {}),
    ...champs,
    ...(quand ?? {}),
  }
}

/** Le contexte de l'écran (`{ projetId, sectionId, lien }`) posé sur une ligne qui ne nomme ni projet ni lien. */
function avecContexte(origine, contexte) {
  const ligne = contexte?.lien && origine.lien == null
    ? { ...origine, lien: { cible: contexte.lien.cible, id: contexte.lien.id } }
    : origine
  if (contexte?.projetId == null || ligne.projet_id != null || ligne.nouveau_projet) return ligne
  return { ...ligne, projet_id: contexte.projetId, ...(contexte.sectionId != null ? { section_id: contexte.sectionId } : {}) }
}

/** Les lignes d'un envoi dans leur contexte ; la note d'un partage (TT-82) va à la première. */
export function lignesAvecContexte(lignes, contexte) {
  return lignes.map((origine, i) => {
    const ligne = avecContexte(origine, contexte)
    if (i > 0 || !contexte?.note) return ligne
    return { ...ligne, notes: [ligne.notes, contexte.note].filter(Boolean).join('\n').slice(0, 2000) }
  })
}

const AGE_MAX_S = 30 * 86400 // = services côté serveur (`saisie.AGE_MAX`)
/** L'âge de l'op, en secondes : une DURÉE, juste même sur un téléphone mal réglé (sans elle, lue comme neuve). */
function ageDe(op) {
  const age = Math.round((Date.now() - Date.parse(op.queued_at)) / 1000)
  return age > 0 && age <= AGE_MAX_S ? { il_y_a: age } : {}
}

/** R2-008a — une phrase mise en file SANS analyse : le serveur la lit au rejeu (aperçu), puis la crée. */
async function lignesDeLaPhrase(phrase, age, options) {
  const textes = phrase.textes ?? []
  const corps = textes.length > 1 ? { textes } : { texte: textes[0] ?? '' }
  const { data } = await saisieRapide({ ...corps, ...age, ignorer: phrase.ignorer ?? [], apercu: true }, { ...options, cle: null })
  const lues = data?.lignes ?? []
  const aCreer = lignesAvecContexte(
    lues.filter((l) => l.cochee !== false).map((l) => construireLigne(l, phrase)), phrase.contexte,
  )
  // ATCH10 — tout est déjà tâche ouverte : le rejeu précédent avait abouti, seule sa réponse s'est perdue
  return { aCreer, dejaFaite: lues.length > 0 && lues.every((l) => l.cochee === false && l.doublon_de != null) }
}

async function envoyer(op) {
  const { corps, tacheId, userId } = op.payload
  const options = { proprietaire: userId }
  if (op.op_type === TYPES.AJOUTER) {
    // une op ANCIENNE (ou une phrase déjà lue) porte ses `lignes` ; une phrase hors ligne porte sa `phrase`
    const { aCreer: lignes, dejaFaite } = corps.phrase ? await lignesDeLaPhrase(corps.phrase, ageDe(op), options) : { aCreer: corps.lignes }
    if (dejaFaite) return null
    if (!lignes?.length) throw Object.assign(new Error('Aucune ligne lisible.'), { response: { status: 400, data: { detail: 'Aucune ligne lisible.' } } })
    return saisieRapide({ lignes, apercu: false }, { ...options, cle: op.client_op_id })
  }
  if (op.op_type === TYPES.COCHER) return terminerTache(tacheId, ageDe(op), options) // PT-21 : compte pour son jour
  if (op.op_type === TYPES.POINT) return modifierPoint(op.payload.pointId, corps, { ...options, cle: op.client_op_id })
  return planifierTache(tacheId, corps, { ...options, cle: op.client_op_id })
}

/** Rejoue UNE op ; rend le résultat attendu par `Outbox.flush` ({ client_op_id, status, error? }). */
async function rejouerUne(op) {
  const id = op.client_op_id
  if (!compte || op.payload.userId !== compte.userId) {
    jetees.push(op)
    return { client_op_id: id, status: 'replayed' }
  }
  // ATCH6 — jamais sous une autre société : gardée, marquée, sans aucun appel
  const societe = op.payload.companyId
  if (societe != null && compte.companyId != null && societe !== compte.companyId) {
    return { client_op_id: id, status: 'error', error: MESSAGE_AUTRE_SOCIETE }
  }
  try {
    await envoyer(op)
    return { client_op_id: id, status: 'applied' }
  } catch (err) {
    if (transitoire(err)) throw err
    const classe = classerErreur(err)
    if (classe.code === 'autre_compte') {
      jetees.push(op)
      return { client_op_id: id, status: 'replayed' }
    }
    if (classe.code === 'conflit_version') {
      conflits(op.payload.userId).set(id, { lockVersion: classe.lockVersion, actuel: classe.actuel })
      ecrireConflits()
      return { client_op_id: id, status: 'error', error: 'conflit_version' }
    }
    return { client_op_id: id, status: 'error', error: frenchError(err, 'Refusée par le serveur.') }
  }
}

async function sender(lot) {
  const results = []
  for (const op of lot) results.push(await rejouerUne(op))
  return { results }
}

// ── La file ──────────────────────────────────────────────────────────────────

/** Fabrique une file (tests : `store` et `sender` injectés). Défaut : le store du module `taches`. */
export function creerFile({ store = createModuleOutboxStore('taches'), envoi = sender } = {}) {
  // ATCH3 — une op par lot : une coupure sur l'une ne rejette pas celles déjà appliquées
  return new Outbox({ store, sender: envoi, maxBatch: 1 })
}

let file = null
/** La file de l'application (créée au premier accès). */
export function fileTaches() {
  if (!file) file = creerFile()
  return file
}

/** Remplace la file (tests) ; sans argument, rétablit celle de l'application. */
export function remplacerFile(autre = null) {
  file = autre
  memoire = null // le stockage reste la référence : relu au prochain accès
  jetees.length = 0
}

// Revue F2 #4 — la file PERSISTÉE est vidée à toute déconnexion par `providers/session-bridge.js`, même hors
// des écrans Tâches ; ici, le module chargé oublie aussi sa copie EN MÉMOIRE (relue du magasin au prochain accès).
if (typeof window !== 'undefined') {
  window.addEventListener(EVENEMENT_DECONNEXION, () => {
    file = null
    memoire = null
    jetees.length = 0
    definirCompteFile(null)
  })
}

/** `muet` : un geste en ligne n'est gardé que le temps de sa réponse, « En attente d'envoi » n'a pas à clignoter. */
async function enfiler(type, donnees, cible, f = fileTaches(), { cle, muet = false } = {}) {
  if (!compte) throw new Error('Aucun compte connecté : l\'action ne peut pas être mise en file.')
  const payload = { type, ...donnees, userId: compte.userId, companyId: compte.companyId }
  const id = await f.enqueue(type, payload, { clientOpId: cle, target: cible, queuedAt: new Date().toISOString() })
  if (!muet) notifier()
  return id
}

/** Ajouter : `lignes` = les lignes de `saisie-rapide/` (chacune porte son `client_id`). */
export const enfilerAjout = (lignes, f) => enfiler(TYPES.AJOUTER, { corps: { lignes } }, undefined, f)
/**
 * R2-008a — Ajouter une PHRASE que personne n'a encore lue (coupure avant l'aperçu) : `{ textes, ignorer, cid, quand,
 * quandDefaut, priorites, contexte }`. Au rejeu, le serveur la lit (« ce soir » devient un jour, plus un mot du
 * titre) ; les `client_id` `{cid}:{index}` et la clé de l'op rendent le rejeu sans doublon.
 */
export const enfilerPhrase = (phrase, f) => enfiler(TYPES.AJOUTER, {
  corps: {
    phrase: {
      textes: (phrase.textes ?? []).filter((t) => String(t).trim()),
      ignorer: phrase.ignorer ?? [],
      cid: phrase.cid,
      quand: phrase.quand ?? null,
      quandDefaut: phrase.quandDefaut ?? null,
      priorites: phrase.priorites ?? {},
      contexte: phrase.contexte ?? null,
    },
  },
}, undefined, f)
/** La tâche d'une op : son numéro, et son titre quand on l'a (un refus dit alors DE QUELLE tâche il parle). */
const cible = (tache) => (typeof tache === 'object' ? { tacheId: tache.id, titre: tache.titre } : { tacheId: tache })
/** Cocher une tâche (`terminer/`) : la tâche, ou son seul numéro. */
export const enfilerCoche = (tache, f) => enfiler(TYPES.COCHER, cible(tache), cible(tache).tacheId, f)
/** TT-58 — le pont est muet sur une coche : un refus du serveur est redit ici (401, 404, 409 : comme le pont). */
function direRefus(err) {
  if (![401, 404, 409].includes(err.response.status)) toastError(errorMessageFrom(err))
}

/**
 * TT-58 — LE chemin d'une coche, pour toutes les voies du module. Sans réseau (hors ligne, ou aucune réponse du
 * serveur) elle part dans la file, UN seul message le dit, et la réponse porte `data.enFile` (la tâche est montrée
 * faite). Rejouer une coche déjà aboutie ne fait rien (`terminer/` est idempotent). Un refus est relancé.
 */
export async function cocherTache(tache, corps = {}) {
  if (estEnLigne()) {
    if (!compte) return terminerTache(tache.id, corps) // rien ne peut être gardé : comme avant
    try {
      return await terminerTache(tache.id, corps, { suppressErrorToast: true })
    } catch (err) {
      if (err?.response) { direRefus(err); throw err }
    }
  }
  const opId = await enfilerCoche(tache)
  proposerAnnuler({ message: MESSAGE_EN_FILE, annonce: `Fait : ${tache.titre}` })
  return { data: { enFile: true, opId, tache: { ...tache, statut: 'fait' } } }
}

/** Les coches de points de ce compte, refusées comprises : la file les retente, un geste plus récent doit donc les retirer. */
const pointsEnFile = async (f) => (await f.pending()).filter((op) => op.op_type === TYPES.POINT && op.payload.userId === compte?.userId)

/** Les points cochés (ou décochés) ici et pas encore partis : `Map(id du point → fait)`. */
export async function pointsEnAttente(f = fileTaches()) {
  const ops = compte ? await pointsEnFile(f).catch(() => []) : []
  return new Map(ops.filter((op) => !op.serverError).map((op) => [op.payload.pointId, op.payload.corps.fait]))
}

/** Une check-list lue du serveur, avec ce qui attend encore de partir. */
export const avecPointsEnAttente = (points, attente) => (attente.size === 0 ? points
  : points.map((p) => (attente.has(p.id) ? { ...p, fait: attente.get(p.id) } : p)))

const retirerOps = async (ids, f) => { for (const id of ids) await f.discard(id) }

/** Le dernier état d'un point, GARDÉ sur l'appareil ; rend son numéro et ceux des états plus anciens du même point. */
async function garderPoint(tache, point, { fait, faits, cle }, f) {
  const id = await enfiler(TYPES.POINT, {
    tacheId: tache.id, titre: `${point.libelle} (${tache.titre})`, pointId: point.id, faits, corps: { fait },
  }, `point:${point.id}`, f, { cle, muet: true })
  const ids = (await pointsEnFile(f)).filter((op) => op.payload.pointId === point.id).map((op) => op.client_op_id)
  return { id, anciens: ids.slice(0, ids.indexOf(id)) }
}

/** Fondateur, 02/01/2027 — cocher (ou décocher) un point sans réseau : le dernier état du même point gagne.
 *  `faits` : le nombre de points faits après ce geste (la ligne de la journée le montre en attendant). */
export async function enfilerPoint(tache, point, etat, f = fileTaches()) {
  const { id, anciens } = await garderPoint(tache, point, etat, f)
  await retirerOps(anciens, f) // après la mise en file : jamais de coche perdue
  notifier()
  return id
}

/** UN envoi à la fois, dans l'ordre des gestes : une coche en ligne et un rejeu de la file ne se doublent jamais (une
 *  réponse lente, ou un rejeu, remettait sinon un état dépassé). */
let tour = Promise.resolve()
const enVol = new Set() // les coches en ligne qui attendent leur réponse : gardées, mais rien n'est « en attente d'envoi »
function aSonTour(travail) {
  const suite = tour.then(travail)
  tour = suite.catch(() => {})
  return suite
}

/** Cocher un point : gardé d'abord sur l'appareil (fermer l'app pendant une réponse lente ne perd rien), puis envoyé ;
 *  sans réseau ou sans réponse, il reste dans la file (un refus est relancé, et n'y reste pas). */
export async function cocherPoint(tache, point, fait, points = []) {
  const cle = nouvelleCle() // la même si la réponse se perd : le serveur reconnaît la seconde demande
  const envoi = (proprietaire) => modifierPoint(point.id, { fait }, { cle, suppressErrorToast: true, ...proprietaire })
  if (!compte) return aSonTour(() => envoi())
  const f = fileTaches()
  const faits = points.filter((p) => (p.id === point.id ? fait : p.fait)).length
  const garde = garderPoint(tache, point, { fait, faits, cle }, f)
  const auteur = compte.userId
  const enFile = async () => {
    enVol.delete(cle)
    await retirerOps((await garde).anciens, f)
    notifier()
    if (auteur === compte?.userId) proposerAnnuler({ message: MESSAGE_EN_FILE, annonce: `${fait ? 'Fait' : 'Rouvert'} : ${point.libelle}` })
    return { data: { enFile: true, opId: cle } }
  }
  if (!estEnLigne()) return enFile()
  enVol.add(cle)
  const gardee = garde.catch(() => null) // stockage de l'appareil refusé : la coche part quand même
  return aSonTour(async () => {
    const etat = await gardee
    if (!etat) {
      if (auteur !== compte?.userId) return { data: {} }
      return envoi({ proprietaire: auteur })
    }
    const { anciens } = etat
    const op = (await f.pending()).find((x) => x.client_op_id === cle)
    if (!op) { // déjà parti avec la file, ou dépassé par un geste plus récent : les états d'avant le sont aussi
      await retirerOps(anciens, f)
      if (anciens.length) notifier()
      return { data: {} }
    }
    const { userId, companyId } = op.payload
    if (userId !== compte?.userId || companyId !== compte.companyId) return { data: { enFile: true, opId: cle } }
    try {
      const reponse = await envoi({ proprietaire: userId })
      await retirerOps([...anciens, cle], f)
      if (anciens.length) notifier()
      return reponse
    } catch (err) {
      if (!err?.response) return enFile()
      await retirerOps([cle], f)
      throw err
    }
  }).finally(() => { if (enVol.delete(cle)) notifier() })
}

/** Un report fondu qui ne dit rien de l'heure garde ce que le précédent en disait (effacée, ou choisie). */
function heureEnAttente(precedent, corps) {
  if ('heure_debut' in corps || !corps.jour_prevu) return {}
  if (!precedent.jour_prevu) return { heure_debut: null }
  return 'heure_debut' in precedent ? { heure_debut: precedent.heure_debut } : {}
}

/** Reporter : `corps` = `{ jour_prevu, moment, heure_debut, quelque_jour, lock_version }` (version du cache). */
export async function enfilerReport(tache, corps, f = fileTaches()) {
  const { tacheId, titre } = cible(tache)
  // ATCH4 — un report encore en attente (non marqué) de la même tâche est fondu : le dernier gagne, même version lue
  const avant = (await f.pending()).filter((op) => op.op_type === TYPES.REPORTER && op.target === tacheId
    && !op.serverError && op.payload.userId === compte?.userId)
  const repris = avant.length
    ? { ...corps, ...heureEnAttente(avant.at(-1).payload.corps, corps), lock_version: avant[0].payload.corps.lock_version }
    : corps
  const id = await enfiler(TYPES.REPORTER, { tacheId, titre, corps: repris }, tacheId, f)
  for (const op of avant) await f.discard(op.client_op_id) // après la mise en file : jamais de report perdu
  notifier()
  return id
}

/**
 * Reporter depuis la fiche : sans réseau, le report part dans la file comme depuis la liste (UN message le dit) et la
 * réponse porte `data.enFile` et la tâche telle qu'elle sera ; en ligne, `planifier/` tout court (un refus est relancé).
 */
export async function planifierOuEnfiler(tache, quand, lockVersion, aujourdhui) {
  const corps = { ...corpsQuand(quand), lock_version: lockVersion }
  if (estEnLigne()) return planifierTache(tache.id, { ...quand, lock_version: lockVersion })
  await enfilerReport(tache, corps)
  proposerAnnuler({ message: MESSAGE_EN_FILE, annonce: 'Reportée' })
  return { data: { enFile: true, tache: { ...tache, ...quandAffiche(corps, tache, aujourdhui) } } }
}

/**
 * `flush` s'arrête à la première op marquée (refus, conflit, 3ᵉ 5xx) : on enchaîne tant qu'il reste une op non
 * marquée. Une passe sans op marquée (coupure, 5xx non finale) arrête là.
 */
async function enchainer(f) {
  const ops = await f.pending()
  // plus que des ops marquées : le moteur les retente, toutes dans la même passe (sinon la 1re refusée arrête les autres)
  f.maxBatch = ops.length && ops.every((op) => op.serverError) ? ops.length : 1
  let passes = ops.length
  let flushed = 0
  let failed = 0
  let passe
  do {
    passe = await f.flush()
    flushed += passe.flushed
    failed += passe.failed
    passes -= 1
    f.maxBatch = 1
  } while (passes > 0 && passe.failed > 0 && (await f.pending()).some((op) => !op.serverError))
  return { ...passe, flushed, failed }
}

/** ATCH6 — de retour dans leur société, les ops mises de côté redeviennent à envoyer (écriture atomique, sur place). */
const demarquerSociete = (f) => majAtomique(f.store, (ops) => ops.map((op) => {
  if (op.serverError !== MESSAGE_AUTRE_SOCIETE || op.payload.companyId !== compte?.companyId) return op
  const { serverError: _retire, ...reste } = op
  return reste
}))

/** Un point n'a qu'un état à envoyer, le dernier : un plus ancien, resté après un refus, repartirait après lui. */
async function garderLesDerniersPoints(f) {
  const ops = await pointsEnFile(f)
  const dernier = new Map(ops.map((op) => [op.payload.pointId, op.client_op_id]))
  await retirerOps(ops.map((op) => op.client_op_id).filter((id) => ![...dernier.values()].includes(id)), f)
}

/**
 * Rejoue la file. Rend `{ flushed, failed, remaining, jetees }`. Hors ligne ou sans compte : ne fait rien.
 * `jetees` = les ops retirées parce qu'elles venaient d'un autre compte.
 */
export async function rejouerFile(f = fileTaches()) {
  if (!compte || (typeof navigator !== 'undefined' && navigator.onLine === false)) return null
  const resultat = await aSonTour(() => (compte ? demarquerSociete(f).then(() => garderLesDerniersPoints(f)).then(() => enchainer(f)) : null)).catch(() => null)
  const retirees = jetees.splice(0)
  notifier()
  return resultat ? { ...resultat, jetees: retirees } : null
}

/** Abandon explicite d'une op refusée ou en conflit. */
export async function abandonner(clientOpId, f = fileTaches()) {
  await f.discard(clientOpId)
  if (conflits().delete(clientOpId)) ecrireConflits()
  notifier()
}

/** « Garder la mienne » : la même action repart avec le `lock_version` de l'autre appareil. */
export async function garderLaMienne(clientOpId, f = fileTaches()) {
  const op = (await f.pending()).find((x) => x.client_op_id === clientOpId)
  const conflit = conflits().get(clientOpId)
  if (!op || !conflit) return null
  const corps = { ...(op.payload.corps ?? {}), lock_version: conflit.lockVersion }
  await abandonner(clientOpId, f)
  const id = await f.enqueue(op.op_type, { ...op.payload, corps }, { target: op.target, queuedAt: new Date().toISOString() })
  notifier()
  return id
}

/** « Prendre l'autre » : l'op est abandonnée, l'état de l'autre appareil (`actuel`) fait foi. */
export async function prendreLAutre(clientOpId, f = fileTaches()) {
  const conflit = conflits().get(clientOpId)
  await abandonner(clientOpId, f)
  return conflit?.actuel ?? null
}

/** État lu par l'écran : { enAttente, refusees, conflits: [{ opId, lockVersion, actuel }] }. */
export async function etatFile(f = fileTaches()) {
  const ops = await f.pending()
  const carte = conflits()
  return {
    enAttente: ops.filter((op) => !op.serverError && !enVol.has(op.client_op_id)).length,
    refusees: ops.filter((op) => op.serverError && !carte.has(op.client_op_id)),
    conflits: ops.filter((op) => carte.has(op.client_op_id)).map((op) => ({ opId: op.client_op_id, ...carte.get(op.client_op_id) })),
  }
}

// ATCH5 — les deux préfixes de `PREFIXES_VIDES_A_LA_DECONNEXION` (providers/session-bridge.js) propres à Tâches
const PREFIXES_APPAREIL = ['taches:', 'taqinor:draft:taches:']

function viderCles() {
  const magasin = window.localStorage
  Object.keys(magasin).filter((c) => PREFIXES_APPAREIL.some((p) => c.startsWith(p))).forEach((c) => magasin.removeItem(c))
}

/** `false` : stockage refusé, rien n'y a été gardé. */
function essayerViderCles() {
  try {
    viderCles()
    return true
  } catch {
    return false
  }
}

/** Vide tout ce que l'appareil garde de Tâches : file, conflits, journée et projets en cache, brouillons. */
export async function viderAppareil(f = fileTaches()) {
  await f.clear().catch(() => false) // magasin indisponible : les clés ci-dessous sont vidées quand même
  memoire = null
  const vide = essayerViderCles()
  notifier()
  return vide
}

/**
 * Session expirée puis reconnexion SUR PLACE (la fenêtre « session expirée » garde l'écran ouvert) par une AUTRE
 * personne : ce que l'appareil garde de la première est vidé et la page relue, sinon ses tâches resteraient affichées.
 * Jugé sur le numéro du compte, relu par l'ERP juste après (l'identifiant tapé peut être un e-mail) ; tant qu'il
 * manque, rien n'est vidé. `store` : celui de l'ERP. Rend le débranchement.
 */
export function brancherChangementDeCompte(store, recharger = () => window.location.reload()) {
  const numero = () => store?.getState?.()?.auth?.user?.id
  const avant = numero()
  let seDesabonner = null
  const juger = () => {
    const apres = numero()
    if (!Number.isInteger(avant) || !Number.isInteger(apres)) return
    seDesabonner?.()
    seDesabonner = null
    if (apres === avant) return
    // l'écran encore affiché réécrit la journée de la première sous le compte de la seconde : vidé aussi au départ
    window.addEventListener('pagehide', essayerViderCles, { once: true })
    viderAppareil().finally(recharger)
  }
  const surReconnexion = () => { seDesabonner ??= store.subscribe(juger) }
  window.addEventListener(SESSION_RESTORED_EVENT, surReconnexion)
  return () => { window.removeEventListener(SESSION_RESTORED_EVENT, surReconnexion); seDesabonner?.() }
}

// ── Branchements ─────────────────────────────────────────────────────────────

/** « Non envoyée : … » : DE QUELLE tâche il s'agit, puis le motif. */
export function titreDeLOp(op) {
  const { titre, corps } = op.payload ?? {}
  return titre ?? corps?.lignes?.[0]?.titre ?? corps?.phrase?.textes?.[0] ?? ''
}

/** Une décision sur la file (rejeu, conflit tranché) : les écrans ouverts se relisent une fois. */
export const relireLesEcrans = () => window.dispatchEvent(new CustomEvent(EVENEMENT_CREEES, { detail: { rejeu: true } }))

/** Raccord F2 — des gestes faits hors ligne viennent d'arriver, ou d'être refusés : l'écran se relit (il montre alors ce
 *  que le serveur a) et « Partira dès le retour du réseau » s'en va : c'est parti. */
export function direRejeu(res) {
  if (!res || (res.flushed ?? 0) + (res.failed ?? 0) === 0) return
  fermerToastSi(MESSAGE_EN_FILE)
  relireLesEcrans()
}

/**
 * Au retour du réseau (`online`) la file se rejoue ; à la déconnexion (`taqinor:auth-logout`) file ET cache sont
 * vidés. `surJetees(n)` est appelé quand des ops d'un autre compte ont été retirées. Rend le débranchement.
 */
export function brancherRejeu({ surJetees, f = fileTaches() } = {}) {
  if (typeof window === 'undefined') return () => {}
  const surEnLigne = async () => {
    const res = await rejouerFile(f)
    if (res?.jetees.length) surJetees?.(res.jetees.length)
    direRejeu(res)
  }
  const surDeconnexion = () => viderAppareil(f)
  window.addEventListener('online', surEnLigne)
  window.addEventListener(EVENEMENT_DECONNEXION, surDeconnexion)
  return () => {
    window.removeEventListener('online', surEnLigne)
    window.removeEventListener(EVENEMENT_DECONNEXION, surDeconnexion)
  }
}

const lireVersion = () => version
/** Le nombre de changements vus de la file : l'écran se relit quand il bouge (`useSyncExternalStore`). */
export function useVersionFile() {
  return useSyncExternalStore(observerFile, lireVersion, lireVersion)
}
