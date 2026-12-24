// N91/F21 — instance partagée de l'outbox de capture terrain + types d'op.
//
// Un SEUL outbox pour toute l'app (la file est globale au terminal). Les
// panneaux de capture l'importent et y filent leurs actions ; le hook
// `useFieldOutbox` câble le flush automatique au retour du réseau.

import installationsApi from '../../../api/installationsApi'
import { FieldOutbox, BinaryOutbox, OutboxQuotaError, conflitEnErreur, repliHorsLigne } from './outbox'
import { notifyOfflineOutboxChange, purgeModuleOutboxes } from '../../../lib/offlineOutbox'
import { createFieldOutboxStore, createBinaryOutboxStore } from './idbStore'
import { suivreEnvoi } from './envoisEnCours'

// Types d'opérations — DOIVENT correspondre aux clés de FIELD_OP_HANDLERS du
// backend (apps/installations/field_sync.py). Centralisés ici pour éviter les
// chaînes magiques disséminées dans les panneaux.
export const FIELD_OPS = {
  DEPART_DEPOT: 'intervention.depart_depot',
  CHECKIN: 'intervention.checkin',
  RETOUR: 'intervention.retour',
  COCHER_MATERIEL: 'intervention.cocher_materiel',
  COCHER_OUTIL: 'intervention.cocher_outil',
  SERIAL: 'intervention.serial',
  CONSOMMATION_LIGNE: 'intervention.consommation_ligne',
  RESERVE: 'intervention.reserve',
  COCHER_SAFETY: 'intervention.cocher_safety',
  SIGNER_CLIENT: 'intervention.signer_client',
  COCHER_CHECKLIST: 'chantier.cocher_checklist',
}

// `sender` : envoie un paquet au point de synchro et renvoie {results}.
async function sender(ops) {
  const r = await installationsApi.syncField(ops)
  // ACHT33 — une op `conflit` reste EN FILE (valeur serveur visible), elle
  // n'est jamais comptée comme appliquée.
  return conflitEnErreur(r.data)
}

export const fieldOutbox = new FieldOutbox({
  store: createFieldOutboxStore(),
  sender,
})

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
}
/** Les types de cette file qui ne sont pas des photos : comptés comme des envois ordinaires. */
export const SANS_PHOTO = [BINARY_OPS.CHOIX_PHOTOS_CLIENT, BINARY_OPS.MOT_POUR_DEMAIN]

/** Laisse le mot au journal du chantier (de l'intervention sans chantier). */
export const laisserMot = ({ chantier, intervention, corps }) => (chantier
  ? installationsApi.noterMuet(chantier, corps) : installationsApi.noterInterventionMuet(intervention, corps))

/* Une réponse perdue n'est pas un échec : le mot est peut-être déjà au journal. On relit avant de renvoyer, avec dix
   minutes de tolérance entre l'horloge du téléphone et celle du serveur. */
const TOLERANCE_HORLOGE_MS = 10 * 60000
async function rejouerMot(meta) {
  const lu = await (meta.chantier ? installationsApi.getHistoriqueMuet(meta.chantier)
    : installationsApi.getInterventionHistoriqueMuet(meta.intervention)).catch(() => null)
  const depuis = new Date(meta.saisi_le).getTime() - TOLERANCE_HORLOGE_MS
  const deja = Array.isArray(lu?.data)
    && lu.data.some((a) => a.body === meta.corps && new Date(a.created_at).getTime() >= depuis)
  return deja ? null : laisserMot(meta)
}

const _binaryStore = createBinaryOutboxStore()

async function binaryUploader(entry) {
  if (entry.op_type === BINARY_OPS.CHOIX_PHOTOS_CLIENT) {
    return installationsApi.choisirPhotosClient(entry.meta.intervention, entry.meta.photos)
  }
  if (entry.op_type === BINARY_OPS.MOT_POUR_DEMAIN) return rejouerMot(entry.meta)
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
  notifyOfflineOutboxChange()
  requestBackgroundSync()
}

/** Garde le mot pour demain ; il part seul au retour du réseau. `mot` = `{ intervention, chantier, corps, saisi_le }`. */
export async function filerMot(mot) {
  await binaryOutbox.enqueue(BINARY_OPS.MOT_POUR_DEMAIN, mot,
    { bytes: new ArrayBuffer(0), name: 'mot', type: 'application/json' })
  notifyOfflineOutboxChange()
  requestBackgroundSync()
}

export { OutboxQuotaError }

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
// la détection de conflit côté serveur.
export async function withOfflineFallback(onlineCall, opType, payload, meta = {}) {
  // ADEP45 — `onlineCall(clientOpId)` reçoit la clé d'idempotence, réutilisée
  // pour la mise en file (voir `repliHorsLigne`). Les appels qui ne l'utilisent
  // pas (last-write-wins) l'ignorent : comportement inchangé.
  return suivreEnvoi(() => repliHorsLigne({
    outbox: fieldOutbox, onlineCall, opType, payload, meta,
    apresMiseEnFile: () => {
      // NTMOB24 — le badge d'en-tête ET les badges de liste se rafraîchissent
      // aussitôt (l'utilisateur voit sa modification « en attente » sur la ligne).
      notifyOfflineOutboxChange()
      requestBackgroundSync()
    },
  }))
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
