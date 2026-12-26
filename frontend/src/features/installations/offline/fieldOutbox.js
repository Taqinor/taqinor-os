// N91/F21 — instance partagée de l'outbox de capture terrain + types d'op.
//
// Un SEUL outbox pour toute l'app (la file est globale au terminal). Les
// panneaux de capture l'importent et y filent leurs actions ; le hook
// `useFieldOutbox` câble le flush automatique au retour du réseau.

import installationsApi from '../../../api/installationsApi'
import { apiErrorMessage, premiereErreurDeLaCoupure } from '../../../lib/apiError'
import { FieldOutbox, BinaryOutbox, OutboxQuotaError, conflitEnErreur, estConflit, repliHorsLigne } from './outbox'
import { notifyOfflineOutboxChange, purgeModuleOutboxes } from '../../../lib/offlineOutbox'
import { createFieldOutboxStore, createBinaryOutboxStore } from './idbStore'
import { suivreEnvoi } from './envoisEnCours'
import { noterMotEnvoye } from '../terrain/etatJournee'

// Types d'opérations — DOIVENT correspondre aux clés de FIELD_OP_HANDLERS du
// backend (apps/installations/field_sync.py). Centralisés ici pour éviter les
// chaînes magiques disséminées dans les panneaux.
export const FIELD_OPS = {
  DEPART_DEPOT: 'intervention.depart_depot',
  CHECKIN: 'intervention.checkin',
  RETOUR: 'intervention.retour',
  CONFIRMER_CHARGE: 'intervention.confirmer_charge',
  COCHER_MATERIEL: 'intervention.cocher_materiel',
  COCHER_OUTIL: 'intervention.cocher_outil',
  SERIAL: 'intervention.serial',
  CONSOMMATION_LIGNE: 'intervention.consommation_ligne',
  RESERVE: 'intervention.reserve',
  COCHER_SAFETY: 'intervention.cocher_safety',
  SIGNER_SAFETY: 'intervention.signer_safety',
  SIGNER_CLIENT: 'intervention.signer_client',
  COCHER_CHECKLIST: 'chantier.cocher_checklist',
}

// `sender` : envoie un paquet au point de synchro et renvoie {results}.
async function sender(ops) {
  // `cible` et `libelle` ne servent qu'au téléphone.
  const r = await installationsApi.syncField(ops.map((op) => {
    const envoi = { ...op }
    delete envoi.cible
    delete envoi.libelle
    return envoi
  }))
  // ACHT33 — une op `conflit` reste EN FILE (valeur serveur visible), elle
  // n'est jamais comptée comme appliquée.
  return conflitEnErreur(r.data)
}

export const fieldOutbox = new FieldOutbox({
  store: createFieldOutboxStore(),
  sender,
})

/* Tour 7 — un geste que la file garde se dit lui-même « enregistré, synchro au retour du réseau » : la coupure est alors
   déjà annoncée, et le message commun « Connexion perdue… réessayez » ne vient ni sur ce geste, ni sur les lectures de
   l'écran suivant. La première réponse du serveur rend la parole au message commun (`finDeCoupure`). */
const coupureDejaDite = () => { premiereErreurDeLaCoupure() }
const horsLigne = () => typeof navigator !== 'undefined' && navigator.onLine === false

/* Verdict du tour 6 — une écriture refusée en ligne n'est jamais montrée comme faite : elle est gardée dans la file,
   marquée refusée, avec son motif et l'heure du geste. La pastille la compte « en échec » et la réessaie. `cible` = ce
   que l'écriture vise : un nouvel essai sur la même cible remplace le refus gardé. */
async function oublierRefus(cible) {
  const gardes = (await fieldOutbox.pending()).filter((o) => o.cible === cible && o.serverError)
  for (const o of gardes) await fieldOutbox.discard(o.client_op_id)
  if (gardes.length) notifyOfflineOutboxChange()
}
async function garderRefus({ cible, libelle, opType, payload, clientOpId, clientTs, baseUpdatedAt, err }) {
  await fieldOutbox._mutate((cur) => [...cur, { client_op_id: clientOpId, op_type: opType, client_ts: clientTs, payload,
    ...(baseUpdatedAt && { base_updated_at: baseUpdatedAt }), cible, libelle, attempts: 1, serverError: apiErrorMessage(err, 'refusé par le serveur') }])
  notifyOfflineOutboxChange()
}

/** Remet en file tout ce que le serveur a refusé, sauf un conflit : le rejouer écraserait la valeur du bureau, cela se
    décide ligne par ligne. L'appelant vide la file ensuite. */
export async function remettreRefus() {
  for (const o of await fieldOutbox.failed()) if (!estConflit(o)) await fieldOutbox.rejouer(o.client_op_id)
  // La clé est partagée avec les photos de calepinage : elles gardent leur propre rejeu.
  await binaryOutbox._mutate((cur) => cur.map(({ serverError, ...o }) => (
    serverError && !Object.values(BINARY_OPS).includes(o.op_type) ? { ...o, serverError } : o)))
}

// Ops actuellement en erreur serveur (message + compteur de tentatives) —
// jamais retirées silencieusement, voir `Outbox.flush()` (VX119).
export async function failed() {
  return fieldOutbox.failed()
}

// ── EZ8 — file BINAIRE (photos) : MÊME outbox, MÊME badge ───────────────────
// Types d'op binaires (une seule aujourd'hui : la photo d'intervention). Le
// rejeu repasse par l'endpoint multipart EXISTANT `ajouterPhoto` — la file JSON
// `/installations/sync/` ne transporte pas de binaire, et EZ8 n'ajoute AUCUN
// endpoint.
export const BINARY_OPS = {
  PHOTO_INTERVENTION: 'intervention.photo',
  // VTA10 — photo de checklist de VISITE TERRAIN. Elle rejoint CETTE file, pas
  // une deuxième (décision VX105 ×3 : un seul outbox, un seul badge). Le rejeu
  // repasse par l'endpoint multipart EXISTANT de l'app Visites — aucun nouvel
  // endpoint. Les types connus sont déclarés ICI, statiquement : un type dont
  // l'uploader ne serait enregistré qu'au montage d'un écran serait refusé par
  // un flush survenu AVANT ce montage, et la photo marquée « refusée » à tort.
  PHOTO_VISITE: 'visite.photo',
  // Verdict du tour 3 — le choix des photos du client, sans binaire (`bytes` vide). Il passe par cette file parce que
  // `/installations/sync/` ne connaît pas ce geste : le rejeu reprend l'endpoint existant.
  CHOIX_PHOTOS_CLIENT: 'intervention.photos_client',
  // Verdict du tour 4 — le mot pour demain, sans binaire et pour la même raison.
  MOT_POUR_DEMAIN: 'intervention.mot_demain',
  // Réserve du chantier notée sans réseau sur la Réception (avec sa photo quand il y en a une) : la synchro de
  // terrain ne connaît que les réserves d'une intervention.
  RESERVE_CHANTIER: 'chantier.reserve',
}
/** Les types de cette file qui ne sont pas des photos : comptés comme des envois ordinaires. */
export const SANS_PHOTO = [BINARY_OPS.CHOIX_PHOTOS_CLIENT, BINARY_OPS.MOT_POUR_DEMAIN, BINARY_OPS.RESERVE_CHANTIER]

/** Laisse le mot au journal du chantier (de l'intervention sans chantier). Une réponse perdue n'est pas un échec : le
    renvoi porte la même `cle`, et le serveur n'écrit qu'une note par clé. Jamais de comparaison de textes : le journal
    relu masque les montants pour le technicien. */
export async function laisserMot({ chantier, intervention, corps, cle }) {
  const r = await (chantier ? installationsApi.noterMuet(chantier, corps, cle)
    : installationsApi.noterInterventionMuet(intervention, corps, cle))
  noterMotEnvoye(intervention, r?.data?.id)
  return r
}

/* La route des réserves du chantier n'a pas de clé d'idempotence : avant de créer, on relit. Une réserve identique
   apparue depuis la mise en file (`connues` = celles d'alors) est celle d'un premier essai resté sans réponse. */
async function envoyerReserve({ meta, bytes, name, type }) {
  const { chantier, corps, connues = [] } = meta
  const lues = (await installationsApi.getReservesChantier(chantier))?.data
  const deja = (Array.isArray(lues) ? lues : []).find((r) => !connues.includes(r.id) && r.description === corps.description
    && (r.responsable || '') === corps.responsable && (r.date_echeance || null) === corps.date_echeance)
  const reserve = deja ?? (await installationsApi.ajouterReserveChantier(chantier, corps))?.data
  if (bytes.byteLength && reserve?.id && !reserve.photo) {
    const { default: recordsApi } = await import('../../../api/recordsApi')
    const piece = (await recordsApi.uploadAttachment('installations.installation', chantier, new File([bytes], name, { type }))).data
    await installationsApi.joindrePhotoReserveChantier(chantier, reserve.id, piece.id)
  }
}

const _binaryStore = createBinaryOutboxStore()

// Tour 8 — photos et mots refusés par une PANNE du serveur (5xx) : eux seuls repartent d'eux-mêmes, un vrai refus attend.
const enPanne = new Set()
async function binaryUploader(entry) {
  try {
    const r = await envoyerBinaire(entry)
    enPanne.delete(entry.client_op_id)
    return r
  } catch (err) {
    if (err?.response?.status >= 500) enPanne.add(entry.client_op_id)
    else if (err?.response) enPanne.delete(entry.client_op_id)
    throw err
  }
}
async function envoyerBinaire(entry) {
  if (entry.op_type === BINARY_OPS.CHOIX_PHOTOS_CLIENT) {
    return installationsApi.choisirPhotosClient(entry.meta.intervention, entry.meta.photos)
  }
  if (entry.op_type === BINARY_OPS.MOT_POUR_DEMAIN) return laisserMot({ ...entry.meta, cle: entry.client_op_id })
  if (entry.op_type === BINARY_OPS.RESERVE_CHANTIER) return envoyerReserve(entry)
  const file = new File([entry.bytes], entry.name || 'photo.jpg',
    { type: entry.type || 'image/jpeg' })
  if (entry.op_type === BINARY_OPS.PHOTO_INTERVENTION) {
    return installationsApi.ajouterPhotoMuet(
      entry.meta.intervention, file, entry.meta.slot, undefined, entry.meta.geo)
  }
  if (entry.op_type === BINARY_OPS.PHOTO_VISITE) {
    // Import DYNAMIQUE : la file peut être vidée sans que l'app Visites ait
    // jamais été ouverte dans cette session.
    const { default: visitesApi } = await import('../../../api/visitesApi')
    return visitesApi.uploadVisitePhoto(entry.meta.visite, {
      slotCode: entry.meta.slot_code,
      fichier: file,
      gpsLat: entry.meta.gps_lat,
      gpsLng: entry.meta.gps_lng,
    })
  }
  const err = new Error('Type de charge binaire inconnu.')
  err.response = { data: { detail: 'Type de charge binaire inconnu.' } }
  throw err
}

export const binaryOutbox = new BinaryOutbox({
  store: _binaryStore.store,
  persistent: _binaryStore.persistent,
  uploader: binaryUploader,
  // REP-892 — la clé IndexedDB est partagée avec la file des photos de calepinage
  // (`calepinage.photo`, ACAL892) : le rejeu terrain ne touche QUE ses types.
  accepte: (entry) => Object.values(BINARY_OPS).includes(entry.op_type),
})

/* Tour 5 — toute photo passe par la file : une photo prise pendant un envoi demande un second passage au lieu
   d'attendre le prochain retour du réseau. Chaque appelant attend la fin du vidage complet. */
const viderUneFois = binaryOutbox.flush.bind(binaryOutbox)
let vidage = null
let encore = false
binaryOutbox.flush = () => {
  if (vidage) { encore = true; return vidage }
  vidage = (async () => {
    try {
      let total = await viderUneFois()
      while (encore) {
        encore = false
        const suite = await viderUneFois()
        total = { ...suite, flushed: total.flushed + suite.flushed, failed: total.failed + suite.failed }
      }
      return total
    } finally { vidage = null; encore = false }
  })()
  return vidage
}

/**
 * EZ8 — met une photo COMPRESSÉE en file (ArrayBuffer). `clientOpId` : la clé
 * choisie par l'appelant, pour suivre SA photo. Relaie `OutboxQuotaError` (message français prêt à afficher).
 */
export async function queuePhoto(blob, { intervention, slot, geo, clientOpId }) {
  const bytes = await blob.arrayBuffer()
  const id = await binaryOutbox.enqueue(
    BINARY_OPS.PHOTO_INTERVENTION,
    // La position et l'heure de la PRISE voyagent avec la photo, pas celles du renvoi.
    { intervention, slot, ...(geo && { geo }) },
    { bytes, name: blob.name || 'photo.jpg', type: blob.type || 'image/jpeg' },
    { clientOpId },
  )
  if (horsLigne()) coupureDejaDite()
  notifyOfflineOutboxChange()
  requestBackgroundSync()
  return id
}

const estChoixDe = (intervention) => (op) => op.op_type === BINARY_OPS.CHOIX_PHOTOS_CLIENT
  && String(op.meta?.intervention) === String(intervention)

/** Le choix de photos gardé sur le téléphone pour cette intervention (`null` = aucun). */
export async function choixPhotosEnFile(intervention) {
  return (await binaryOutbox.pending()).filter(estChoixDe(intervention)).at(-1)?.meta.photos ?? null
}

/** Oublie le choix gardé : le serveur en a reçu un plus récent. */
export async function oublierChoixPhotos(intervention) {
  const gardes = (await binaryOutbox.pending()).filter(estChoixDe(intervention))
  for (const op of gardes) await binaryOutbox.discard(op.client_op_id)
  if (gardes.length) notifyOfflineOutboxChange()
}

/** Garde le choix des photos du client. Le serveur REMPLACE le choix : seul le dernier attend. */
export async function filerChoixPhotos(intervention, photos) {
  const id = await binaryOutbox.enqueue(BINARY_OPS.CHOIX_PHOTOS_CLIENT, { intervention, photos },
    { bytes: new ArrayBuffer(0), name: 'choix', type: 'application/json' })
  for (const op of (await binaryOutbox.pending()).filter(estChoixDe(intervention))) {
    if (op.client_op_id !== id) await binaryOutbox.discard(op.client_op_id)
  }
  if (horsLigne()) coupureDejaDite()
  notifyOfflineOutboxChange()
  requestBackgroundSync()
}

/** Garde le mot pour demain ; il part seul au retour du réseau. `mot` = `{ intervention, chantier, corps, cle }` :
    la clé du premier essai sert au renvoi. */
export async function filerMot({ cle, ...mot }) {
  await binaryOutbox.enqueue(BINARY_OPS.MOT_POUR_DEMAIN, mot,
    { bytes: new ArrayBuffer(0), name: 'mot', type: 'application/json' }, { clientOpId: cle })
  if (horsLigne()) coupureDejaDite()
  notifyOfflineOutboxChange()
  requestBackgroundSync()
}

/** Garde une réserve du chantier (et sa photo) ; elle part seule au retour du réseau. */
export async function filerReserve({ chantier, corps, connues }, photo) {
  await binaryOutbox.enqueue(BINARY_OPS.RESERVE_CHANTIER, { chantier, corps, connues },
    { bytes: photo ? await photo.arrayBuffer() : new ArrayBuffer(0), name: photo?.name || 'reserve', type: photo?.type || 'application/json' })
  if (horsLigne()) coupureDejaDite()
  notifyOfflineOutboxChange()
  requestBackgroundSync()
}

/** Les réserves de ce chantier que le téléphone garde encore (avec le refus du serveur, s'il y en a un). */
export async function reservesEnFile(chantier) {
  return (await binaryOutbox.pending())
    .filter((op) => op.op_type === BINARY_OPS.RESERVE_CHANTIER && op.meta.chantier === chantier)
    .map((op) => ({ cle: op.client_op_id, ...op.meta.corps, photo: op.bytes.byteLength > 0, refus: op.serverError ?? null }))
}

export { OutboxQuotaError }

/* Tour 8 — ce qui n'est pas parti en ligne repart seul, de plus en plus espacé, sans attendre que l'écran soit rouvert.
   Une seule minuterie pour tous les compteurs montés. Ce que le serveur refuse encore après cinq essais attend le geste
   « N en échec ». Hors ligne, rien : le retour du réseau vide déjà la file. */
export const ATTENTES_REESSAI = [15, 30, 60, 120, 300]
let essais = 0
let minuterie = null
async function reessayer() {
  minuterie = null
  if (horsLigne()) return
  await binaryOutbox._mutate((cur) => cur.map(({ serverError, ...o }) => (
    serverError && !enPanne.has(o.client_op_id) ? { ...o, serverError } : o)))
  await fieldOutbox.flush()
  await binaryOutbox.flush()
  notifyOfflineOutboxChange()
}
/** `ops`, `photos` : le contenu des deux files, relu après chaque changement. */
export function planifierReessai(ops, photos) {
  const enAttente = [...ops, ...photos].some((o) => !o.serverError)
  const refuse = ops.some((o) => o.serverError && !estConflit(o)) || photos.some((o) => enPanne.has(o.client_op_id))
  if (!enAttente && !refuse) { clearTimeout(minuterie); minuterie = null; essais = 0; return }
  if (minuterie || horsLigne() || (!enAttente && essais >= ATTENTES_REESSAI.length)) return
  minuterie = setTimeout(() => { reessayer().catch(() => undefined) }, ATTENTES_REESSAI[Math.min(essais, ATTENTES_REESSAI.length - 1)] * 1000)
  essais += 1
}

// LW45 — purge à la DÉCONNEXION : sur un terminal PARTAGÉ (atelier, camionnette),
// les photos filées par le technicien A ne doivent pas partir sous le compte de
// B. Même événement window générique que le cache de pré-chargement (le module
// reste pur : aucun import Redux/React).
export const LOGOUT_EVENT = 'taqinor:auth-logout'
export function purgeOutboxes() {
  fieldOutbox.clear().catch(() => undefined)
  binaryOutbox.clear().catch(() => undefined)
  // NTMOB1 — les files des autres modules partent avec (même terminal partagé).
  purgeModuleOutboxes().catch(() => undefined)
}
if (typeof window !== 'undefined') {
  window.addEventListener(LOGOUT_EVENT, purgeOutboxes)
}

// Helper : tente l'appel ONLINE d'abord ; si le réseau échoue (pas de réponse
// serveur), met l'op en file pour synchro ultérieure et renvoie
// { queued: true }. Une vraie erreur applicative (réponse 4xx du serveur) est
// relancée — ce n'est pas un problème réseau, l'utilisateur doit la voir.
//
// ACHT33 — l'op filée est horodatée à la SAISIE (`client_ts`, pris AVANT
// l'appel en ligne : un timeout de 20 s ne décale pas l'instant du geste) ;
// `meta.baseUpdatedAt` = `date_modification` de l'enregistrement chargé, pour
// la détection de conflit côté serveur. `meta.refus` = `{ cible, libelle, saisie }` :
// un refus du serveur est gardé (voir `garderRefus`), puis relancé tel quel.
export async function withOfflineFallback(onlineCall, opType, payload, meta = {}) {
  // ADEP45 — `onlineCall(clientOpId)` reçoit la clé d'idempotence, réutilisée
  // pour la mise en file (voir `repliHorsLigne`). Les appels qui ne l'utilisent
  // pas (last-write-wins) l'ignorent : comportement inchangé.
  const { refus } = meta
  const clientTs = new Date().toISOString()
  let cle
  return suivreEnvoi(async () => {
    if (refus) await oublierRefus(refus.cible).catch(() => undefined)
    try {
      return await repliHorsLigne({
        // Téléphone hors ligne : l'appel échouerait à coup sûr, avec « réessayez » pour une saisie gardée.
        onlineCall: (clientOpId) => {
          cle = clientOpId
          coupureDejaDite() // avant l'appel : sans réponse, il finit dans la file
          if (horsLigne()) return Promise.reject(new Error('hors ligne'))
          return onlineCall(clientOpId)
        },
        outbox: fieldOutbox, opType, payload, meta,
        apresMiseEnFile: () => {
          // NTMOB24 — le badge d'en-tête ET les badges de liste se rafraîchissent
          // aussitôt (l'utilisateur voit sa modification « en attente » sur la ligne).
          notifyOfflineOutboxChange()
          requestBackgroundSync()
        },
      })
    } catch (err) {
      // Une session expirée (401) se reconnecte : ce n'est pas un refus de la saisie.
      // `saisie` : le formulaire garde le texte et dit le refus sous le champ ; seule une panne du serveur est gardée.
      const statut = err?.response?.status
      if (refus && statut && statut !== 401 && (!refus.saisie || statut >= 500)) {
        await garderRefus({ ...refus, opType, payload, clientOpId: cle, clientTs, baseUpdatedAt: meta.baseUpdatedAt, err })
          .then(() => { err.refusGarde = true }).catch(() => undefined)
      }
      throw err
    }
  })
}

// Demande au navigateur une Background Sync : il rejouera l'outbox au retour du
// réseau même si l'onglet est en arrière-plan. Best-effort — non supporté
// partout (le flush au focus / événement « online » reste le filet de sécurité).
export function requestBackgroundSync() {
  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.ready
        .then((reg) => reg.sync && reg.sync.register('field-outbox-sync'))
        .catch(() => undefined)
    }
  } catch { console.warn('fieldOutbox (requestBackgroundSync) : best-effort') }
}
