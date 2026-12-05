// VTA10 — BRANCHEMENT de l'app Visites sur la primitive offline de la
// plateforme (NTMOB1). Ce fichier ne contient AUCUN moteur : pas de file, pas
// de stockage, pas de politique de rejeu, pas de badge. Tout cela vit déjà
// dans `lib/offlineOutbox.js` / `lib/offlineStore.js` et dans l'unique file
// binaire (`features/installations/offline/fieldOutbox.js`, EZ8) — un deuxième
// outbox ou un deuxième compteur est INTERDIT (décision VX105).
//
// Ce qu'on branche :
//   * les MESURES (JSON) → file de module `visites` (`queueIfOffline`), dont
//     la contrepartie serveur est `offlinesync` (handler `visite.mesures`) ;
//   * les PHOTOS (binaire) → l'unique `binaryOutbox`, rejouées par l'endpoint
//     multipart existant `POST /visites/visites/<id>/photos/`.
//
// Dans les deux cas : on tente D'ABORD en ligne ; seule une panne RÉSEAU
// (aucune réponse serveur) met en file. Une erreur applicative 4xx est
// relancée — l'utilisateur doit la voir, jamais l'enterrer dans une file.
import { createElement as h, useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Smartphone, UploadCloud } from 'lucide-react'
import {
  getModuleOutbox, queueIfOffline, notifyOfflineOutboxChange, flushModuleOutboxes,
  onOfflineOutboxChange,
} from '../../lib/offlineOutbox'
import {
  BINARY_OPS, binaryOutbox, OutboxQuotaError, requestBackgroundSync,
} from '../installations/offline/fieldOutbox'
import { compressImage } from '../../ui/file-utils'
import { errorMessageFrom, toastError } from '../../lib/toast'
import { apiErrorMessageServi } from '../../lib/apiError'
import { PHOTO_GRAND_COTE_MAX, PHOTO_QUALITE_JPEG } from '../pwa/qualitePhoto'
import visitesApi from '../../api/visitesApi'

export const MODULE_VISITES = 'visites'

// Types d'op JSON — DOIVENT correspondre aux clés enregistrées côté serveur
// (`apps/offlinesync/handlers.py`).
//
// AVIS20 — toute la FIN de visite part aussi en file (K12) : jalons de
// progression, qualification, retour terrain, Terminer. Moitié serveur : un
// handler par type dans `apps/offlinesync/handlers.py` (lane serveur). Tant
// qu'il manque, l'op rejouée est REFUSÉE par le serveur et reste visible en
// « Échec — Réessayer » : jamais perdue.
export const VISITE_OPS = {
  MESURES: 'visite.mesures',
  JALON: 'visite.jalon',
  QUALIFICATION: 'visite.qualification',
  RETOUR_TERRAIN: 'visite.retour_terrain',
  TERMINER: 'visite.terminer',
}

// Jalons de progression : clé de l'op → méthode en ligne de `visitesApi`.
export const JALONS = {
  demarrer_route: 'demarrerRouteVisite',
  arriver: 'arriverVisite',
}

export { OutboxQuotaError }

/**
 * AVIS301 — option des écritures de visite : un envoi SANS réponse finale (délai dépassé,
 * passerelle 502/503/504) part en file et l'écran le dit par son état de synchro ;
 * l'intercepteur global n'y ajoute ni « connexion expirée » ni l'erreur de passerelle.
 */
export const CONFIG_ENVOI_VISITE = Object.freeze({ silencieuxExpiration: true, suppressErrorToast: true })

/**
 * AVIS301 — le toast global étant coupé, un REFUS de l'application (relancé par
 * `queueIfOffline`) est montré ici, comme l'intercepteur le faisait (401/404 exceptés).
 */
async function envoyerOuFiler(visiteId, appel, opType, payload) {
  try {
    return await queueIfOffline(MODULE_VISITES, appel, opType, payload, { target: visiteId })
  } catch (err) {
    const statut = err?.response?.status
    const enCours = statut === 409 && err.response.data?.code === 'idempotency_en_cours'
    if (statut && statut !== 401 && statut !== 404 && !enCours) {
      toastError(err.response.data?.erreurs ? await apiErrorMessageServi(err) : errorMessageFrom(err))
    }
    throw err
  }
}

/**
 * AANA42 — la VERSION de la visite que le terminal a lue (`updated_at` de
 * l'agrégat) est la base de la garde de conflit (NTMOB2, résolveur AANA40) :
 * le serveur refuse d'écraser une mesure corrigée au bureau depuis cette
 * lecture. Seule la PREMIÈRE op en file d'une visite la porte : dès qu'elle
 * s'applique elle rafraîchit `updated_at`, donc les suivantes (même visite,
 * même hors-ligne, même technicien) verraient un faux conflit sur leur propre
 * travail — elles dépendent de la décision prise sur la première.
 */
async function baseDeLaFile(visiteId, baseUpdatedAt) {
  if (!baseUpdatedAt) return {}
  try {
    const deja = (await getModuleOutbox(MODULE_VISITES).pending()).some(
      (op) => op.op_type === VISITE_OPS.MESURES && String(op.target) === String(visiteId))
    return deja ? {} : { base_updated_at: baseUpdatedAt }
  } catch {
    return { base_updated_at: baseUpdatedAt } // doute : on garde la garde
  }
}

/**
 * Enregistre les mesures d'une catégorie. En ligne : `PATCH .../mesures/` et
 * on renvoie l'agrégat serveur. Hors ligne : l'op part en file et on renvoie
 * `{ queued: true }` — l'écran le DIT, il ne fait pas semblant d'avoir
 * enregistré. `baseUpdatedAt` = `visite.updated_at` tel que lu par l'écran.
 */
export async function enregistrerMesures(visiteId, categorie, valeurs, baseUpdatedAt) {
  const base = await baseDeLaFile(visiteId, baseUpdatedAt)
  return envoyerOuFiler(
    visiteId,
    () => visitesApi.patchVisiteMesures(visiteId, categorie, valeurs, CONFIG_ENVOI_VISITE),
    VISITE_OPS.MESURES,
    { visite: Number(visiteId), categorie, valeurs, ...base },
  )
}

/**
 * Envoie une photo de checklist. La photo est COMPRESSÉE avant tout (VX77/
 * NTMOB16 — `compressImage`, la même fonction que partout ailleurs dans
 * l'app, jamais une deuxième recette). AVPH1 : réglée pour la visite à bord
 * long ≤ PHOTO_GRAND_COTE_MAX (2560 px) et JPEG q0.85 — une plaque de
 * compteur réduite à 1600 px en q0.75 devenait illisible ; on garde ≥ 2000 px.
 * Sur panne RÉSEAU elle rejoint la file binaire UNIQUE ; `OutboxQuotaError`
 * (file pleine / stockage saturé) remonte avec son message français prêt à
 * afficher, pour que l'échec soit VISIBLE et non silencieux.
 */
export async function envoyerPhotoVisite(visiteId, { slotCode, fichier, gpsLat, gpsLng }) {
  const compresse = await compressImage(fichier, {
    maxDimension: PHOTO_GRAND_COTE_MAX, quality: PHOTO_QUALITE_JPEG,
  })
  try {
    const data = await visitesApi.uploadVisitePhoto(visiteId, {
      slotCode, fichier: compresse, gpsLat, gpsLng,
    })
    return { queued: false, data }
  } catch (err) {
    if (err?.response) throw err // refus applicatif : jamais filé en silence
    const bytes = await compresse.arrayBuffer()
    const clientOpId = await binaryOutbox.enqueue(
      BINARY_OPS.PHOTO_VISITE,
      { visite: Number(visiteId), slot_code: slotCode, gps_lat: gpsLat, gps_lng: gpsLng },
      {
        bytes,
        name: compresse.name || `${slotCode}.jpg`,
        type: compresse.type || 'image/jpeg',
      },
    )
    notifyOfflineOutboxChange()
    requestBackgroundSync()
    return { queued: true, clientOpId }
  }
}

/**
 * AVIS20 — corps de la réponse axios : les actions de fin de visite rendent
 * `{queued: false, data: <agrégat>}` (l'agrégat lui-même, jamais la réponse
 * HTTP entière — sinon l'écran lirait `data.data`).
 */
async function corpsDe(promesse) {
  const reponse = await promesse
  return reponse?.data
}

/**
 * AVIS20 — position de l'appareil, au mieux : `{lat, lng, precision_m}` ou
 * `null` (refus, absence, délai). Jamais bloquante au-delà de `delaiMs`.
 */
export function positionAppareil({ delaiMs = 3000 } = {}) {
  return new Promise((resolve) => {
    const geo = typeof navigator !== 'undefined' ? navigator.geolocation : undefined
    if (!geo || typeof geo.getCurrentPosition !== 'function') { resolve(null); return }
    let fini = false
    const finir = (v) => { if (!fini) { fini = true; resolve(v) } }
    setTimeout(() => finir(null), delaiMs + 200)
    try {
      geo.getCurrentPosition(
        (pos) => finir({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          precision_m: pos.coords.accuracy ?? null,
        }),
        () => finir(null),
        { enableHighAccuracy: true, timeout: delaiMs, maximumAge: 60000 },
      )
    } catch { finir(null) }
  })
}

/**
 * AVIS20 — pointe un jalon (`demarrer_route` | `arriver`). En ligne : l'action
 * existante (horodatage SERVEUR, idempotente) ; le corps `{gps}` ne part que si
 * l'appareil a donné une position. Hors ligne : op `visite.jalon` en file.
 */
export async function pointerJalon(visiteId, jalon, gps = null) {
  const methode = JALONS[jalon]
  if (!methode) throw new Error(`Jalon inconnu : ${jalon}.`)
  const corps = gps ? { gps } : null
  return envoyerOuFiler(
    visiteId,
    () => corpsDe(visitesApi[methode](visiteId, corps || undefined, CONFIG_ENVOI_VISITE)),
    VISITE_OPS.JALON,
    { visite: Number(visiteId), jalon, ...(corps || {}) },
  )
}

/** AVIS20 — qualification de fin de visite (même corps que la route en ligne). */
export async function enregistrerQualification(visiteId, payload) {
  return envoyerOuFiler(
    visiteId,
    () => corpsDe(visitesApi.qualifierVisite(visiteId, payload, CONFIG_ENVOI_VISITE)),
    VISITE_OPS.QUALIFICATION,
    { visite: Number(visiteId), qualification: payload },
  )
}

/** AVIS20 — le texte « Retour terrain » (seul texte envoyé au lead). */
export async function enregistrerRetourTerrain(visiteId, texte) {
  return envoyerOuFiler(
    visiteId,
    () => corpsDe(visitesApi.updateVisite(visiteId, { retour_terrain: texte }, CONFIG_ENVOI_VISITE)),
    VISITE_OPS.RETOUR_TERRAIN,
    { visite: Number(visiteId), retour_terrain: texte },
  )
}

/**
 * AVIS20 — « Terminer ». Mis en file APRÈS ce qui y est déjà (ordre de la file
 * = ordre des gestes) ; le serveur rejoue la garde de complétude à l'application.
 */
export async function terminerVisite(visiteId) {
  return envoyerOuFiler(
    visiteId,
    () => corpsDe(visitesApi.terminerVisite(visiteId, CONFIG_ENVOI_VISITE)),
    VISITE_OPS.TERMINER,
    { visite: Number(visiteId) },
  )
}

/**
 * AVIS20 — vide la file photo PUIS la file de module (une photo doit arriver
 * avant le « Terminer » qui l'exige). Ne lève jamais : réseau absent = on
 * retentera au prochain retour au premier plan.
 */
export async function viderFilesVisites() {
  const photos = await binaryOutbox.flush().catch(() => null)
  const modules = await flushModuleOutboxes().catch(() => null)
  notifyOfflineOutboxChange()
  return { photos, modules }
}

/**
 * AVIS20 — iPhone n'a pas de synchro d'arrière-plan : la file se vide au
 * RETOUR AU PREMIER PLAN (`visibilitychange` visible) et au retour du réseau
 * (`online`). Renvoie la fonction de désinstallation (à appeler au démontage).
 */
export function installerVidageAuPremierPlan({ vider = viderFilesVisites } = {}) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {}
  const enLigne = () => typeof navigator === 'undefined' || navigator.onLine !== false
  const auPremierPlan = () => {
    if (document.visibilityState === 'visible' && enLigne()) vider()
  }
  const auReseau = () => { vider() }
  document.addEventListener('visibilitychange', auPremierPlan)
  window.addEventListener('online', auReseau)
  // AVIS49 — démarrage à froid : la page s'ouvre déjà en ligne, aucun événement ne
  // viendra ; on vide UNE fois à l'installation (T1-F1-012).
  if (enLigne()) vider()
  return () => {
    document.removeEventListener('visibilitychange', auPremierPlan)
    window.removeEventListener('online', auReseau)
  }
}

/**
 * AVIS49 — ops du module `visites` encore en file pour UNE visite (relues dans la file
 * persistée, démarrage à froid compris), dans l'ordre des gestes. Contrat lu par AVIS51 :
 * `[{ clientOpId, opType, payload, serverError }]` — `serverError` = message du refus
 * serveur, `null` tant que l'op attend simplement son envoi. Ne lève jamais.
 */
export async function opsEnAttente(visiteId) {
  const ops = await getModuleOutbox(MODULE_VISITES).pending().catch(() => [])
  return ops
    .filter((op) => String(op?.payload?.visite) === String(visiteId))
    .map((op) => ({
      clientOpId: op.client_op_id,
      opType: op.op_type,
      payload: op.payload,
      serverError: op.serverError || null,
    }))
}

// ── AVIS21 — ÉTAT DE SYNCHRO PAR ÉLÉMENT (web.dev hors ligne, K12) ──────────
// Chaque photo, mesure ou action dit où elle en est, en TEXTE + icône (jamais
// la couleur seule) : sur l'appareil, envoyée, ou en échec avec « Réessayer ».
// L'état d'une op en file est LU dans la file persistée (par `client_op_id`),
// jamais tenu dans React seul : après rechargement il est toujours juste.
// Aucun chargeur bloquant : l'état s'affiche à côté de l'élément.

export const LIBELLE_SYNCHRO = {
  envoi: 'Envoi en cours',
  appareil: 'Enregistré sur l’appareil',
  envoye: 'Envoyé',
  echec: 'Échec',
}

/**
 * État d'une op d'après la file : `appareil` (en attente), `echec` (refusée par
 * le serveur, gardée), `envoye` (retirée de la file = acceptée).
 */
export async function etatSynchro(clientOpId) {
  if (!clientOpId) return 'envoye'
  const json = await getModuleOutbox(MODULE_VISITES).pending().catch(() => [])
  const photos = await binaryOutbox.pending().catch(() => [])
  const op = [...json, ...photos].find((o) => o.client_op_id === clientOpId)
  if (!op) return 'envoye'
  return op.serverError ? 'echec' : 'appareil'
}

/** Hook : l'état d'une op en file, relu à chaque changement de file. */
export function useEtatSynchro(clientOpId) {
  const [etat, setEtat] = useState('appareil')
  useEffect(() => {
    if (!clientOpId) return undefined
    let vivant = true
    const lire = () => etatSynchro(clientOpId)
      .then((e) => { if (vivant) setEtat(e) })
      .catch(() => undefined)
    lire()
    const desabonner = onOfflineOutboxChange(lire)
    return () => { vivant = false; desabonner() }
  }, [clientOpId])
  return clientOpId ? etat : null
}

const ICONE_SYNCHRO = {
  envoi: UploadCloud, appareil: Smartphone, envoye: CheckCircle2, echec: AlertTriangle,
}

/**
 * Pastille d'état : `etat` direct (envoi / envoye / echec d'un appel en ligne)
 * ou `clientOpId` (op en file : état lu dans la file). `libelle` préfixe le
 * texte (« Photo 2 », « Mesures », « Terminer »). En échec : bouton
 * « Réessayer » ≥ 48 px (`onReessayer`, sinon on revide la file).
 */
export function EtatSynchro({ etat, clientOpId, libelle, onReessayer, className = '' }) {
  const lu = useEtatSynchro(clientOpId)
  const courant = lu || etat
  if (!courant) return null
  const Icone = ICONE_SYNCHRO[courant] || UploadCloud
  const texte = `${libelle ? `${libelle} : ` : ''}${LIBELLE_SYNCHRO[courant] ?? courant}`
  const reessayer = onReessayer || (clientOpId ? () => { viderFilesVisites() } : null)
  return h('span', {
    role: 'status',
    'data-testid': 'etat-synchro',
    'data-etat': courant,
    className: `inline-flex flex-wrap items-center gap-1.5 text-xs ${
      courant === 'echec' ? 'text-destructive' : 'text-muted-foreground'} ${className}`,
  },
  h(Icone, { size: 14, strokeWidth: 1.75, 'aria-hidden': 'true', className: 'shrink-0' }),
  h('span', null, texte),
  courant === 'echec' && reessayer ? h('button', {
    type: 'button',
    onClick: reessayer,
    className: 'min-h-12 rounded-md border border-border px-3 text-sm font-medium text-foreground',
  }, 'Réessayer') : null)
}
