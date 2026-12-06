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
import { sondeReseau, URL_SONDE, publierEtatReseau } from '../../lib/sondeReseau'
import {
  createElement as h, useCallback, useEffect, useRef, useState,
} from 'react'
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
import { safeGet, safeRemove, safeSet } from '../../lib/safeStorage'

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
export const CONFIG_ENVOI_VISITE = { silencieuxExpiration: true, suppressErrorToast: true }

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
  // Finale L5 (K12, C1) + AVIS343 — les octets sont lus AVANT tout envoi, quel que
  // soit `navigator.onLine` (iOS et WebKit le laissent vrai réseau coupé) : sous
  // WebKit, relire le fichier après un envoi échoué ne rendait rien et la photo
  // était perdue (« Échec ») au lieu de partir en file. L'envoi part de ces octets.
  const name = compresse.name || `${slotCode}.jpg`
  const type = compresse.type || 'image/jpeg'
  const lire = (f) => Promise.resolve().then(() => f.arrayBuffer())
  let bytes = await lire(compresse).catch(() => lire(fichier)).catch(() => null)
  const envoi = bytes && typeof File === 'function' ? new File([bytes], name, { type }) : compresse
  try {
    const data = await visitesApi.uploadVisitePhoto(visiteId, {
      slotCode, fichier: envoi, gpsLat, gpsLng,
    })
    return { queued: false, data }
  } catch (err) {
    if (err?.response) throw err // refus applicatif : jamais filé en silence
    // Illisible avant l'envoi : dernier essai (l'original) ; un échec se voit (« Échec »).
    if (!bytes) bytes = await lire(compresse).catch(() => lire(fichier))
    const clientOpId = await binaryOutbox.enqueue(
      BINARY_OPS.PHOTO_VISITE,
      { visite: Number(visiteId), slot_code: slotCode, gps_lat: gpsLat, gps_lng: gpsLng },
      { bytes, name, type },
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

// ── AVIS71 — HORS LIGNE FIABLE SUR IPHONE (K12) ────────────────────────────
// iOS n'a ni synchro d'arrière-plan ni `navigator.onLine` digne de foi (il
// ment dans les deux sens). D'où quatre règles :
//   1. le stockage est demandé PERSISTANT (`navigator.storage.persist()`) pour
//      que Safari n'évince pas la file au bout de quelques jours ;
//   2. la file se vide au retour au premier plan, au retour d'une page mise en
//      cache (`pageshow`), au réseau (`online`) et à la réouverture de l'appli —
//      SANS consulter `navigator.onLine` : un vidage sans réseau ne coûte rien,
//      les ops restent en file ;
//   3. « Hors ligne » ne s'affiche qu'après l'échec d'une VRAIE requête
//      (`sondeReseau`), jamais sur la seule foi de `navigator.onLine` ;
//   4. le texte tapé est gardé en brouillon local à chaque frappe et restauré
//      après fermeture de l'appli (`lireBrouillon` / `ecrireBrouillon`).

let _persistance = null

/** Demande (une fois) un stockage persistant. Ne lève jamais ; `true` si accordé. */
export function demanderStockagePersistant(
  storage = typeof navigator !== 'undefined' ? navigator.storage : undefined,
) {
  if (_persistance) return _persistance
  _persistance = (async () => {
    try {
      if (!storage || typeof storage.persist !== 'function') return false
      if (typeof storage.persisted === 'function' && await storage.persisted()) return true
      return !!(await storage.persist())
    } catch {
      return false
    }
  })()
  return _persistance
}

/** Tests seulement : oublie la demande déjà faite. */
export function _oublierPersistance() { _persistance = null }

// Sonde réseau : partagée avec le bandeau général (`ui/OfflineState`) — une
// seule définition de « le réseau répond-il ? » pour toute l'appli.
export { sondeReseau, URL_SONDE }

/**
 * AVIS20/AVIS71 — iPhone n'a pas de synchro d'arrière-plan : la file se vide à
 * l'installation (réouverture de l'appli), au RETOUR AU PREMIER PLAN
 * (`visibilitychange` visible, `pageshow`) et au retour du réseau (`online`).
 * Renvoie la fonction de désinstallation (à appeler au démontage).
 */
export function installerVidageAuPremierPlan({ vider = viderFilesVisites, persister = demanderStockagePersistant } = {}) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {}
  persister()
  // Un vidage raté (réseau absent) laisse les ops en file : rien à afficher,
  // l'état par élément et l'en-tête le disent déjà.
  const lancer = () => { Promise.resolve(vider()).catch(() => undefined) }
  const auPremierPlan = () => {
    if (document.visibilityState === 'visible') lancer()
  }
  document.addEventListener('visibilitychange', auPremierPlan)
  window.addEventListener('pageshow', lancer)
  window.addEventListener('online', lancer)
  lancer() // l'appli vient d'être (ré)ouverte : ce qui attend part maintenant
  return () => {
    document.removeEventListener('visibilitychange', auPremierPlan)
    window.removeEventListener('pageshow', lancer)
    window.removeEventListener('online', lancer)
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

// ── AVIS71 — brouillons du texte tapé ──────────────────────────────────────
const PREFIXE_BROUILLON = 'taqinor:visites:brouillon:'

/** Texte gardé sur l'appareil pour `cle` (ex. `retour:12`), ou `null`. */
export function lireBrouillon(cle) {
  const v = safeGet(PREFIXE_BROUILLON + cle)
  return v && typeof v.texte === 'string' ? v.texte : null
}

/** Garde le texte à chaque frappe. `false` si l'appareil a refusé (quota, privé). */
export function ecrireBrouillon(cle, texte) {
  return safeSet(PREFIXE_BROUILLON + cle, { texte: String(texte ?? ''), savedAt: new Date().toISOString() },
    { prefix: PREFIXE_BROUILLON })
}

/** Le texte est envoyé ou mis en file (IndexedDB) : le brouillon n'a plus lieu d'être. */
export function effacerBrouillon(cle) {
  safeRemove(PREFIXE_BROUILLON + cle)
}

// ── AVIS71 — compteur de la file des visites (en-tête des écrans) ───────────
/** `{enAttente, echecs}` : ops visites (JSON) + photos de visite en file. */
export async function compterFileVisites() {
  const json = await getModuleOutbox(MODULE_VISITES).pending().catch(() => [])
  const photos = (await binaryOutbox.pending().catch(() => []))
    .filter((op) => op.op_type === BINARY_OPS.PHOTO_VISITE)
  const tout = [...json, ...photos]
  const echecs = tout.filter((op) => !!op.serverError).length
  return { enAttente: tout.length - echecs, echecs }
}

/**
 * Phrase d'état de la file, en langage d'action (web.dev) : ce qui est arrivé
 * et ce que l'appli va faire. `null` quand il n'y a rien à dire.
 */
export function phraseFileVisites({ enAttente = 0, echecs = 0, enLigne = true } = {}) {
  const s = (n) => (n > 1 ? 's' : '')
  if (echecs > 0) {
    return { cle: 'echec', texte: `${echecs} envoi${s(echecs)} refusé${s(echecs)} — touchez Réessayer`, action: 'Réessayer' }
  }
  if (!enLigne) {
    // « Hors ligne » est dit UNE fois, par le bandeau général (même état
    // vérifié, `lib/sondeReseau`) : ici seulement ce qui attend sur l'appareil.
    return enAttente > 0
      ? { cle: 'hors_ligne', texte: `${enAttente} élément${s(enAttente)} enregistré${s(enAttente)} sur l’appareil — envoi au retour du réseau`, action: null }
      : null
  }
  if (enAttente > 0) {
    return { cle: 'attente', texte: `${enAttente} en attente d’envoi`, action: 'Envoyer maintenant' }
  }
  return null
}

/**
 * Hook : compteur + état réseau VÉRIFIÉ. `enLigne` part à `true` et ne passe à
 * `false` qu'après l'échec d'une vraie requête (`sonde`).
 */
export function useFileVisites({ sonde = sondeReseau } = {}) {
  const [compte, setCompte] = useState({ enAttente: 0, echecs: 0 })
  const [enLigne, setEnLigne] = useState(true)
  const [envoi, setEnvoi] = useState(false)
  const vivant = useRef(true)

  const relire = useCallback(() => compterFileVisites()
    .then((c) => { if (vivant.current) setCompte(c) })
    .catch(() => undefined), [])

  const verifier = useCallback(() => Promise.resolve(sonde())
    .then((ok) => { publierEtatReseau(ok); if (vivant.current) setEnLigne(!!ok) })
    .catch(() => undefined), [sonde])

  const envoyer = useCallback(async () => {
    setEnvoi(true)
    try {
      await viderFilesVisites()
      await verifier()
    } finally {
      if (vivant.current) setEnvoi(false)
      await relire()
    }
  }, [relire, verifier])

  useEffect(() => {
    vivant.current = true
    relire()
    const desabonner = onOfflineOutboxChange(relire)
    const auReseau = () => { verifier() }
    const auPremierPlan = () => { if (document.visibilityState === 'visible') verifier() }
    window.addEventListener('online', auReseau)
    window.addEventListener('offline', auReseau)
    document.addEventListener('visibilitychange', auPremierPlan)
    return () => {
      vivant.current = false
      desabonner()
      window.removeEventListener('online', auReseau)
      window.removeEventListener('offline', auReseau)
      document.removeEventListener('visibilitychange', auPremierPlan)
    }
  }, [relire, verifier])

  // Des éléments restent en file après un vidage : on vérifie le réseau pour
  // dire « Hors ligne » seulement si c'est vrai.
  useEffect(() => {
    if (compte.enAttente > 0) verifier()
  }, [compte.enAttente, verifier])

  return { ...compte, enLigne, envoi, envoyer }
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

// ── Finale L5 (K12, C2) — journée hors ligne : la dernière lecture de « Ma
// journée » et de chaque visite est gardée sur l'appareil ; sans réseau (aucune
// réponse du serveur) l'écran s'ouvre sur cette copie et le DIT. Un refus du
// serveur (403, 404) n'est jamais masqué par la copie. Vidée à la déconnexion.
const PREFIXE_CACHE = 'taqinor:visites:cache:'

async function lireAvecCopie(cle, lecture) {
  try {
    const res = await lecture()
    safeSet(PREFIXE_CACHE + cle, { data: res.data, savedAt: new Date().toISOString() },
      { prefix: PREFIXE_CACHE })
    return { data: res.data, depuisCopie: false }
  } catch (err) {
    if (err?.response) throw err
    const copie = safeGet(PREFIXE_CACHE + cle)
    if (copie?.data) return { data: copie.data, depuisCopie: true, savedAt: copie.savedAt }
    throw err
  }
}

export const lireVisiteAvecCopie = (id) => lireAvecCopie(`visite:${id}`, () => visitesApi.getVisite(id))
export const lireMaJourneeAvecCopie = () => lireAvecCopie('ma-journee', () => visitesApi.getMaJournee())

/** Garde d'avance les visites de la journée (en ligne, sans bloquer l'écran). */
export async function garderVisitesDeLaJournee(visites, { max = 12 } = {}) {
  for (const v of (visites || []).slice(0, max)) {
    try { await lireVisiteAvecCopie(v.id) } catch { return }
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('taqinor:auth-logout', () => {
    let cles = []
    try { cles = Object.keys(window.localStorage) } catch { return }
    for (const cle of cles) {
      if (cle.startsWith(PREFIXE_CACHE)) safeRemove(cle)
    }
  })
}
