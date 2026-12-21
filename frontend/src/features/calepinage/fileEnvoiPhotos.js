/* ACAL892 — la file d'envoi HORS LIGNE des photos de site du calepinage.
   La file binaire de l'ERP (`createBinaryOutboxStore`, IndexedDB) ne rend qu'un magasin clé/valeur : l'ORDRE, le REJEU
   et le COMPTE sont écrits ici, sur le modèle de `installations/offline/fieldOutbox.js`. `ajouterPhoto` reste l'écrivain.
   Les entrées portent leur propre type (`calepinage.photo`) : le rejeu ne touche que les siennes. Un refus serveur
   (réponse HTTP) retire la photo de la file et nomme le champ fautif ; une coupure réseau la laisse en file.
   ACAL1810 — le RELEVÉ de visite tapé hors ligne passe par la MÊME file (type `calepinage.releve`, un seul par calepinage :
   le dernier relevé terminé remplace le précédent) et le même rejeu : aucun second système. */
import calepinageApi from '../../api/calepinageApi'
import { createBinaryOutboxStore } from '../../lib/offlineStore'
import { store } from '../../store'
import {
  BINARY_MAX_BYTES, BINARY_MAX_OPS, OutboxQuotaError, espaceDisponible, majAtomique, makeOpId,
} from '../../lib/offlineOutbox'
import { refusServeur } from './commun/refusServeur'

export const OP_PHOTO_CALEPINAGE = 'calepinage.photo'
export const OP_RELEVE_CALEPINAGE = 'calepinage.releve'

/* Lot 69 — le serveur garde une clé d'idempotence 24 à 48 h : un élément resté en file plus de 20 h au rejeu peut, dans de
   rares cas (réponse perdue puis clé expirée), être pris deux fois. L'écran le DIT, sans rien bloquer. */
export const SEUIL_ELEMENT_ANCIEN_MS = 20 * 3600 * 1000
export const MENTION_ELEMENT_ANCIEN = 'ajouté il y a plus de 20 heures — vérifiez après l’envoi qu’il n’apparaît pas deux fois'
const estAncien = (o) => {
  const depuis = Date.parse(o?.queuedAt)
  return Number.isFinite(depuis) && Date.now() - depuis > SEUIL_ELEMENT_ANCIEN_MS
}

let magasin = null
const file = () => { magasin ??= createBinaryOutboxStore().store; return magasin }
const miennes = (ops, id, type = OP_PHOTO_CALEPINAGE) => ops.filter((o) => o.op_type === type && (id == null || String(o.meta?.calepinageId) === String(id)))

/* ACAL1949 — une entrée gardée (photo ou relevé) appartient à l'utilisateur CONNECTÉ quand il l'a gardée
   (`meta.utilisateurId`) : sur un poste partagé, B ne voit, ne remplace ni ne rejoue jamais ce que A a gardé ; cela
   repart à la reconnexion de A (le relevé avec sa clé `client_op_id`, en `Idempotency-Key`). La déconnexion vide la file
   (`providers/session-bridge.js::emitAuthLogout`). */
/* Revue ACAL1949 (point 5) — l'identifiant seul ne suffit pas : juste après « Se connecter » (Login.jsx) ou une
   reconnexion après expiration (SessionProvider.jsx), le store ne porte que `{ username }` tant que `/auth/me/` (lancé
   sans attendre) n'a pas répondu — et jamais s'il échoue (réseau perdu juste après la connexion, cas du chantier). On
   note donc l'identifiant ET le nom d'utilisateur (unique, AbstractUser) : deux identifiants connus se comparent entre
   eux (un renommage ne déshérite personne), sinon les noms. */
const identiteCourante = () => {
  try {
    const u = store.getState()?.auth?.user
    return { id: u?.id ?? null, nom: u?.username || null }
  } catch { return { id: null, nom: null } }
}
const identiteConnue = (i) => i.id != null || !!i.nom
const signature = (i) => ({ utilisateurId: i.id, utilisateurNom: i.nom })
/** Revue ACAL1949 (point 3) — une entrée gardée SANS utilisateur (avant cette règle, ou sans session connue) est une
    « ancienne » : jamais rejouée seule, jamais jetée en silence ; l'utilisateur connecté la voit et choisit (l'envoyer
    sous son compte, ou la supprimer). */
const estAncienne = (o) => o?.meta?.utilisateurId == null && !o?.meta?.utilisateurNom
/** Gardée par l'utilisateur connecté. Session pas encore connue : RIEN n'est à lui — rien n'est rejoué, retiré ni
    proposé tant que la session n'est pas là (point 5). */
const duCompte = (o) => {
  const i = identiteCourante()
  if (!identiteConnue(i) || estAncienne(o)) return false
  if (i.id != null && o.meta.utilisateurId != null) return String(i.id) === String(o.meta.utilisateurId)
  return !!i.nom && o.meta.utilisateurNom === i.nom
}
/** Revue ACAL1949 (point 4) — les photos de l'utilisateur connecté seulement (même règle que le relevé). */
const photosDuCompte = (ops, id) => miennes(ops, id).filter(duCompte)

/** Le corps multipart de `ajouterPhoto` (mêmes champs que le dépôt en ligne). Le nom du fichier est celui que la file
    garde (`photo.jpg` à défaut) : le premier envoi et son rejeu portent le MÊME nom, donc la même empreinte serveur. */
function corpsPhoto(fichier, { genre, prise_le: priseLe, legende }) {
  const corps = new FormData()
  if (fichier?.name) corps.append('photo', fichier)
  else corps.append('photo', fichier, 'photo.jpg')
  corps.append('genre', genre)
  corps.append('prise_le', priseLe)
  if (legende) corps.append('legende', legende)
  return corps
}

/** Le nombre de photos en attente (celles de ce calepinage si `calepinageId`), lu dans la file : survit au rechargement. */
export async function compterEnAttente(calepinageId) {
  return photosDuCompte(await file().load(), calepinageId).length
}

/** T4-X8-003 — les genres des photos en attente (dans l'ordre de la file) : survivent au rechargement, l'écran les montre. */
export async function genresEnAttente(calepinageId) {
  return photosDuCompte(await file().load(), calepinageId).map((o) => o.meta?.genre).filter(Boolean)
}

/** ACAL1836 — l'image gardée de chaque genre en attente (la plus récente), pour la vignette de la tuile : `{ genre: Blob }`. */
export async function apercusEnAttente(calepinageId) {
  const apercus = {}
  for (const o of photosDuCompte(await file().load(), calepinageId)) {
    if (o.meta?.genre && o.bytes) apercus[o.meta.genre] = new Blob([o.bytes], { type: o.type || 'image/jpeg' })
  }
  return apercus
}

async function mettreEnFile(calepinageId, fichier, champs, cle = makeOpId()) {
  const bytes = await fichier.arrayBuffer()
  const dispo = await espaceDisponible(bytes.byteLength)
  const courantes = await file().load()
  if (!dispo || courantes.length >= BINARY_MAX_OPS || courantes.reduce((n, o) => n + (o.size || 0), 0) + bytes.byteLength > BINARY_MAX_BYTES) {
    throw new OutboxQuotaError('File d’envoi pleine : reconnectez-vous au réseau pour la vider avant d’ajouter une photo.')
  }
  const entree = {
    client_op_id: cle, op_type: OP_PHOTO_CALEPINAGE,
    meta: { calepinageId, ...champs, ...signature(identiteCourante()) },
    bytes, name: fichier.name || 'photo.jpg', type: fichier.type || 'image/jpeg', size: bytes.byteLength,
    queuedAt: new Date().toISOString(),
  }
  await majAtomique(file(), (cur) => [...cur, entree])
}

/** Dépose en ligne ; hors ligne (ou coupure : aucune réponse du serveur), range en file. `{ enFile }` ou `{ enFile: false, res }` ; un refus serveur est relancé.
    La clé d'idempotence est choisie AVANT le premier envoi et devient le `client_op_id` de l'entrée si la photo passe en
    file : une coupure APRÈS que le serveur a rangé la photo (réponse perdue) ne la fait pas ranger deux fois au rejeu. */
export async function deposerOuMettreEnFile(calepinageId, fichier, champs) {
  const cle = makeOpId()
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    await mettreEnFile(calepinageId, fichier, champs, cle)
    return { enFile: true }
  }
  try {
    const res = await calepinageApi.calepinages.ajouterPhoto(calepinageId, corpsPhoto(fichier, champs), { idempotencyKey: cle })
    return { enFile: false, res }
  } catch (err) {
    if (err?.response) throw err
    await mettreEnFile(calepinageId, fichier, champs, cle)
    return { enFile: true }
  }
}

/** Une réponse qui ne juge pas l'envoi (session expirée, serveur en cours de redémarrage, trop de requêtes) : la garder
    en file et réessayer plus tard. ACAL1949 (revue) — de même le 409 « la MÊME requête est déjà en cours » que
    `core/idempotency.py::IdempotencyEnCours` sert avec `code: 'idempotency_en_cours'` (deux onglets rejouent la même
    clé) : l'autre envoi peut encore échouer, l'entrée reste ; le rejeu suivant reçoit la réponse mémorisée. Tout AUTRE
    409 (même clé, corps différent : `IdempotencyConflict`, sans ce code) reste un vrai refus, dit à l'écran. */
const reponsePassagere = (reponse) => {
  const statut = reponse?.status
  if (statut === 409) return reponse?.data?.code === 'idempotency_en_cours'
  return statut === 401 || statut === 408 || statut === 429 || statut >= 500
}

/* UN seul vidage de la file des photos à la fois. Dans la page : deux appels simultanés (écran monté + retour du réseau,
   deux écrans ouverts) partagent le MÊME vidage et sa réponse. Entre onglets et après un rechargement : le vidage entier
   tourne sous le verrou `navigator.locks` ; l'onglet suivant attend, relit la file et ne renvoie que ce qui y reste.
   Sans `navigator.locks` (navigateur ancien), une chaîne de promesses sérialise les vidages de la page. */
export const VERROU_VIDAGE_PHOTOS = 'taqinor-envoi-photos-calepinage'
const vidagesEnCours = new Map()
let chaineVidages = Promise.resolve()
const sousVerrouDeVidage = (travail) => {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
  if (locks && typeof locks.request === 'function') return locks.request(VERROU_VIDAGE_PHOTOS, travail)
  const tour = chaineVidages.then(travail)
  chaineVidages = tour.catch(() => {})
  return tour
}

/** Rejoue DANS L'ORDRE : `{ envoyees, refusees: [{message, champs, genre}], restantes }` ; sans réseau ou sur une réponse
    PASSAGÈRE (ACAL1974 : un 502 pendant un deploy rangeait la photo parmi les « refusées »), on s'arrête et la file
    reste intacte ; seul un vrai refus du serveur retire la photo et la dit. Un seul vidage à la fois (voir plus haut). */
export function rejouerFile(calepinageId) {
  const i = identiteCourante()
  const cle = `${i.id ?? ''}|${i.nom ?? ''}:${calepinageId ?? '*'}`
  if (vidagesEnCours.has(cle)) return vidagesEnCours.get(cle)
  const vidage = sousVerrouDeVidage(() => viderLaFile(calepinageId)).finally(() => { vidagesEnCours.delete(cle) })
  vidagesEnCours.set(cle, vidage)
  return vidage
}

async function viderLaFile(calepinageId) {
  let envoyees = 0
  const refusees = []
  const anciennes = [] // les genres des photos envoyées après plus de 20 h en file (mention à l'écran)
  for (const op of photosDuCompte(await file().load(), calepinageId)) {
    try {
      const fichier = new File([op.bytes], op.name, { type: op.type })
      await calepinageApi.calepinages.ajouterPhoto(op.meta.calepinageId, corpsPhoto(fichier, op.meta),
        { idempotencyKey: op.client_op_id })
      envoyees += 1
      if (estAncien(op) && op.meta?.genre) anciennes.push(op.meta.genre)
    } catch (err) {
      if (!err?.response || reponsePassagere(err.response)) break
      refusees.push({ ...refusServeur(err), genre: op.meta?.genre ?? null }) // ACAL1974 — la tuile du genre dit le refus
    }
    await majAtomique(file(), (cur) => cur.filter((o) => o.client_op_id !== op.client_op_id))
  }
  return { envoyees, refusees, anciennes, restantes: await compterEnAttente(calepinageId) }
}

const releveDuCompte = (o, id) => miennes([o], id, OP_RELEVE_CALEPINAGE).length > 0 && duCompte(o)
const relevesDuCompte = (ops, id) => ops.filter((o) => releveDuCompte(o, id))
const ancienneDe = (o, id) => estAncienne(o)
  && (miennes([o], id, OP_RELEVE_CALEPINAGE).length > 0 || miennes([o], id, OP_PHOTO_CALEPINAGE).length > 0)

/** Les entrées « anciennes » de ce calepinage : `{ releve: bool, photos: n }` (rien sans session connue). */
export async function anciennesEnFile(calepinageId) {
  if (!identiteConnue(identiteCourante())) return { releve: false, photos: 0 }
  const anciennes = (await file().load()).filter((o) => ancienneDe(o, calepinageId))
  return {
    releve: anciennes.some((o) => o.op_type === OP_RELEVE_CALEPINAGE),
    photos: anciennes.filter((o) => o.op_type === OP_PHOTO_CALEPINAGE).length,
  }
}

/** « Envoyer sous mon compte » : les anciennes de ce calepinage deviennent celles de l'utilisateur connecté (même clé
    d'idempotence) ; le rejeu ordinaire les envoie ensuite. */
export async function adopterAnciennes(calepinageId) {
  const i = identiteCourante()
  if (!identiteConnue(i)) return
  await majAtomique(file(), (cur) => cur.map((o) => (ancienneDe(o, calepinageId)
    ? { ...o, meta: { ...o.meta, ...signature(i) } } : o)))
}

/** « Supprimer » : retire les anciennes de ce calepinage, sur le geste explicite de l'utilisateur connecté. */
export async function supprimerAnciennes(calepinageId) {
  if (!identiteConnue(identiteCourante())) return
  await majAtomique(file(), (cur) => cur.filter((o) => !ancienneDe(o, calepinageId)))
}

/** ACAL1810 — garde le relevé terminé (corps de `corpsDuReleve`, id du relevé à corriger ou `null` pour en créer un) :
    le relevé déjà en file de ce calepinage (et de cet utilisateur) est REMPLACÉ, jamais doublé. Pas d'octets : le corps
    tient dans `meta`. `cle` : celle du premier envoi en ligne coupé (réponse perdue), reprise en `client_op_id` pour que
    le rejeu rende le relevé déjà créé au lieu d'en créer un second ; à défaut, une clé neuve. */
export async function mettreReleveEnFile(calepinageId, { corps, releveId = null, cle = null }) {
  const courantes = await file().load()
  const sansLeMien = courantes.filter((o) => !releveDuCompte(o, calepinageId))
  if (sansLeMien.length >= BINARY_MAX_OPS) {
    throw new OutboxQuotaError('File d’envoi pleine : reconnectez-vous au réseau pour la vider avant de terminer le relevé.')
  }
  const entree = {
    client_op_id: cle || makeOpId(), op_type: OP_RELEVE_CALEPINAGE,
    meta: { calepinageId, releveId, corps, ...signature(identiteCourante()) },
    bytes: new ArrayBuffer(0), name: 'releve.json', type: 'application/json', size: 0, queuedAt: new Date().toISOString(),
  }
  await majAtomique(file(), (cur) => [...cur.filter((o) => !releveDuCompte(o, calepinageId)), entree])
}

/** Un relevé de ce calepinage attend-il le réseau ? (lu dans la file : survit au rechargement). */
export async function releveEnAttente(calepinageId) {
  return relevesDuCompte(await file().load(), calepinageId).length > 0
}

/** Retire le relevé en file : l'envoi en ligne vient de réussir, le garder le renverrait une seconde fois. */
export async function oublierReleveEnFile(calepinageId) {
  await majAtomique(file(), (cur) => cur.filter((o) => !releveDuCompte(o, calepinageId)))
}

/** ACAL1949 — vide TOUS les relevés gardés ; les photos ne sont pas touchées. La purge de la DÉCONNEXION ne passe pas
    par ici : `providers/session-bridge.js::emitAuthLogout` vide la file par type, même si ce module n'a jamais été
    chargé dans la page. */
export async function viderRelevesEnFile() {
  await majAtomique(file(), (cur) => cur.filter((o) => o.op_type !== OP_RELEVE_CALEPINAGE))
}

const rejeuxReleve = new Map()

/** Rejoue le relevé en file : `{ envoye, releve, refus: {message, champs} | null, restantes }`. Sans réseau on s'arrête et
    la file reste intacte ; un refus du serveur (réponse HTTP) retire l'entrée et la dit ; deux rejeux simultanés (retour du
    réseau + ouverture de l'écran) n'en font qu'UN : le relevé part une seule fois. */
export function rejouerReleve(calepinageId) {
  const i = identiteCourante()
  const cle = `${i.id ?? ''}|${i.nom ?? ''}:${calepinageId}`
  if (rejeuxReleve.has(cle)) return rejeuxReleve.get(cle)
  const rejeu = (async () => {
    let envoye = false
    let releve = null
    let refus = null
    let ancien = false
    for (const op of relevesDuCompte(await file().load(), calepinageId)) {
      try {
        const { calepinageId: id, releveId, corps } = op.meta
        const res = await (releveId
          ? calepinageApi.calepinages.corrigerReleve(id, releveId, corps)
          : calepinageApi.calepinages.enregistrerReleve(id, corps, { idempotencyKey: op.client_op_id }))
        envoye = true
        if (estAncien(op)) ancien = true
        releve = res?.data?.releve ?? null
      } catch (err) {
        // Sans réponse (réseau coupé) ou sur une réponse PASSAGÈRE (session expirée, serveur en cours de
        // redémarrage, trop de requêtes) : le relevé RESTE en file et repartira ; seul un vrai refus du serveur
        // le retire et le dit (critique de la vague B : un 502 pendant un deploy effaçait le relevé).
        if (!err?.response || reponsePassagere(err.response)) break
        refus = refusServeur(err)
      }
      await majAtomique(file(), (cur) => cur.filter((o) => o.client_op_id !== op.client_op_id))
    }
    return { envoye, releve, refus, ancien, restantes: relevesDuCompte(await file().load(), calepinageId).length }
  })().finally(() => { rejeuxReleve.delete(cle) })
  rejeuxReleve.set(cle, rejeu)
  return rejeu
}
