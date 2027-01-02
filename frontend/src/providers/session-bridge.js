import { createBinaryOutboxStore, createModuleOutboxStore } from '../lib/offlineStore'

// L57 — Pont entre la couche axios et le SessionProvider React. La couche API
// ne connaît pas React ; quand une session expire (401 non rejouable), elle
// émet un événement window que le SessionProvider écoute pour afficher une
// ré-authentification EN PLACE (sans rechargement → l'état du formulaire en
// cours est préservé).
export const SESSION_EXPIRED_EVENT = 'taqinor:session-expired'

// ── « Y avait-il vraiment une session ? » ────────────────────────────────────
// Une session ne peut EXPIRER que si elle a EXISTÉ. Le dépôt n'a qu'une seule
// source de vérité là-dessus : `auth.isAuthenticated` dans le store Redux
// (l'auth repose sur des cookies httpOnly — aucun jeton n'est lisible en JS).
// La couche API ne peut pas importer le store (cycle `store` → `authSlice` →
// `api/axios`), donc le store se BRANCHE ici au démarrage (`store/index.js`) et
// ce module se contente de RELAYER sa valeur vivante : jamais une copie tenue à
// jour à la main, qui finirait par diverger. Tant que rien n'est branché
// (module importé hors application), la réponse est « pas de session ».
let lireSessionActive = () => false

/** Branche la source de vérité d'authentification (appelé par `store/index.js`).
 *  `lecteur` est une FONCTION lue à l'instant de la décision — jamais un
 *  booléen figé au démarrage. */
export function brancherSourceDeSession(lecteur) {
  lireSessionActive = typeof lecteur === 'function' ? lecteur : () => false
}

/** Vrai si une session est ouverte selon la source de vérité branchée. */
export function sessionEstActive() {
  try {
    return Boolean(lireSessionActive())
  } catch {
    // Store pas encore prêt / state inattendu : on considère « pas de session »
    // (le repli sûr est de NE PAS déranger l'utilisateur avec une modale).
    return false
  }
}

/** Signale une session expirée (appelé par l'intercepteur axios). Idempotent
 *  côté écouteur : le provider ne montre qu'un seul modal. */
export function emitSessionExpired() {
  if (typeof window === 'undefined') return
  // Ne jamais demander une ré-auth sur l'écran de login lui-même.
  if (window.location?.pathname === '/login') return
  // Ni sur une page PUBLIQUE où personne n'était connecté : les providers
  // globaux (I18nProvider, `initVitals()`…) tirent des endpoints authentifiés
  // dès le montage, donc une vitrine comme `/ui` récoltait un 401 → la modale
  // « Session expirée » s'ouvrait par-dessus toute la page et son overlay
  // bloquait TOUS les clics. Un 401 sans session n'est pas une expiration :
  // c'est simplement « pas connecté » — le routeur, lui, mène au login.
  // `accesArrete` : la séance est déjà arrêtée pour une raison que se reconnecter ne lèverait pas.
  if (!sessionEstActive() || accesArrete) return
  window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT))
}

// La société est suspendue, ou le compte fermé, pendant le travail : le serveur le dit par un `code` stable. L'écran
// s'arrête une seule fois et dit pourquoi (AccesArrete), au lieu d'un avis par appel refusé, ou d'une demande de mot
// de passe à quelqu'un qui n'a plus de compte.
export const ACCES_ARRETE_EVENT = 'taqinor:acces-arrete'
const RAISONS_D_ARRET = ['societe_suspendue', 'compte_ferme', 'compte_sans_role']
let accesArrete = false
export const raisonDArret = (erreur) => RAISONS_D_ARRET.find((r) => r === erreur?.response?.data?.code)
/** Vrai si ce refus arrête la séance : l'écran le dit, l'appelant n'ajoute rien. */
export function signalerArret(erreur) {
  const raison = raisonDArret(erreur)
  if (!raison || typeof window === 'undefined') return false
  if (!sessionEstActive()) {
    arretAuDemarrage = raison
    return false
  }
  accesArrete = true
  window.dispatchEvent(new CustomEvent(ACCES_ARRETE_EVENT, { detail: raison }))
  return true
}
// L'application rouverte après coup : aucune séance à arrêter, c'est la page de connexion qui dit la raison, au lieu
// de laisser la personne essayer son mot de passe.
let arretAuDemarrage = null
export const raisonAuDemarrage = () => arretAuDemarrage
export function noterAccesRouvert() {
  accesArrete = false
  arretAuDemarrage = null
}

// Un appel vient d'être refusé faute de droit : le rôle a pu changer pendant la séance (useDroitsAJour relit le profil).
export const DROIT_REFUSE_EVENT = 'taqinor:droit-refuse'
export function emitDroitRefuse() {
  if (typeof window !== 'undefined' && sessionEstActive()) window.dispatchEvent(new CustomEvent(DROIT_REFUSE_EVENT))
}

// La reconnexion SUR PLACE a réussi (SessionProvider) : les écrans restés ouverts retirent leur phrase
// « session expirée » sans attendre le geste suivant (atelier de calepinage).
export const SESSION_RESTORED_EVENT = 'taqinor:session-restored'
export function emitSessionRestored() {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(SESSION_RESTORED_EVENT))
}

// AERR51 — une ÉCRITURE refusée par l'expiration n'est pas partie : posé par
// l'intercepteur juste avant `emitSessionExpired()`, lu (et remis à faux) par
// le SessionProvider après la reconnexion. Jamais de rejeu automatique.
let ecritureRefusee = false
export function noterEcritureRefusee(methode) {
  const m = (methode || 'get').toLowerCase()
  if (sessionEstActive() && !['get', 'head', 'options'].includes(m)) ecritureRefusee = true
}
export function prendreEcritureRefusee() {
  const v = ecritureRefusee
  ecritureRefusee = false
  return v
}

// LW45 — événement LOCAL (même onglet) de déconnexion, consommé par les
// caches "best effort" qui doivent se vider au logout sans dépendre de Redux
// (ex. `leadPrefetch.js`, module pur qui écoute directement `window`). Émis
// à CHAQUE déconnexion effective de CET onglet : le logout initié ici
// (`logoutUser` thunk) et le logout propagé depuis un AUTRE onglet
// (`subscribeToSessionLogout`, ci-dessous) — les deux terminent la session de
// cet onglet et doivent donc tous deux purger ses caches locaux.
export const AUTH_LOGOUT_EVENT = 'taqinor:auth-logout'

// ADCG52 — cache média du service worker (`MEDIA_CACHE` de `sw.js`, parité gardée
// par test) : aperçus GED, images KB, /media/ AUTHENTIFIÉS. Vidé à chaque
// déconnexion (poste partagé) ; le précache de la coquille, lui, est gardé.
export const SW_MEDIA_CACHE = 'taqinor-media-v1'

// Revue F2 #4 — données PERSONNELLES gardées dans le navigateur par le module Tâches (journée en cache, titres
// confidentiels compris ; brouillons de saisie et de planification ; file hors ligne) : vidées à CHAQUE
// déconnexion, quel que soit l'écran ouvert. Les écouteurs du module n'existent que s'il a été chargé ; ici,
// rien du module n'est importé (préfixes de clés et nom de file seulement : le paquet initial ne grossit pas).
// ACAL1949 — et le brouillon / pan en attente du RELEVÉ de visite (`calepinage/releve/useBrouillonReleve.js`).
export const PREFIXES_VIDES_A_LA_DECONNEXION = ['taches:', 'taqinor:draft:taches:', 'taqinor.releve.',
  // Accord GPS gardé par « Ma journée » : sur un téléphone partagé, il ne vaut que pour la session de son auteur.
  'taqinor.gps-accord.',
  // Stock L5 — brouillon du démarrage guidé : il peut porter les prix d'achat du fichier importé.
  'stock:demarrage:',
  // Stock L5 — clés des gestes restés sans réponse (`features/stock/ecrans/mouvements/clesGeste.js`).
  'stock-gestes:', 'stock-l5:',
  // Stock L5 — achats : tout ce qu'une version de l'écran a gardé des bons d'un compte.
  'stock-l5.achats.']
// Stock L5 — 'stock-gestes' : gestes de stock gardés sans réseau (`features/stock/commun/fileEnvois.js`).
export const FILES_VIDEES_A_LA_DECONNEXION = ['taches', 'stock-gestes']
// ACAL1949 (revue) — photos et relevés de visite gardés hors ligne par le CALEPINAGE (file binaire partagée) : vidés à
// chaque déconnexion, même quand aucun écran du calepinage n'a été ouvert depuis le rechargement (son module n'est
// atteint que par des écrans chargés à la demande). Types seulement : rien du module n'est importé ; les entrées des
// autres modules dans la même file ne sont pas touchées.
export const TYPES_BINAIRES_VIDES_A_LA_DECONNEXION = ['calepinage.photo', 'calepinage.releve']

function viderStockagesPersonnels() {
  try {
    const magasin = window.localStorage
    const cles = []
    for (let i = 0; i < magasin.length; i += 1) {
      const cle = magasin.key(i)
      if (typeof cle === 'string' && PREFIXES_VIDES_A_LA_DECONNEXION.some((p) => cle.startsWith(p))) cles.push(cle)
    }
    cles.forEach((cle) => magasin.removeItem(cle))
  } catch { /* stockage refusé (navigation privée stricte) : rien n'y a été gardé */ }
  for (const module of FILES_VIDEES_A_LA_DECONNEXION) {
    try {
      createModuleOutboxStore(module).save([])?.catch?.(() => {})
    } catch { /* magasin indisponible : rien à vider */ }
  }
  try {
    const { store } = createBinaryOutboxStore()
    const garder = (ops) => ops.filter((o) => !TYPES_BINAIRES_VIDES_A_LA_DECONNEXION.includes(o?.op_type))
    Promise.resolve(store.update ? store.update(garder) : store.load().then((ops) => store.save(garder(ops))))
      .catch(() => {})
  } catch { /* magasin indisponible : rien à vider */ }
}

/** Signale que CET onglet vient de se déconnecter (local ou propagé). */
export function emitAuthLogout() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(AUTH_LOGOUT_EVENT))
  viderStockagesPersonnels()
  try {
    // Best-effort, jamais bloquant : navigateur sans Cache API → rien à vider.
    globalThis.caches?.delete(SW_MEDIA_CACHE)?.catch?.(() => {})
  } catch { /* Cache API refusée (contexte non sécurisé) : rien à vider */ }
}

// VX162 — canal de diffusion CROSS-ONGLETS pour le logout. Avant : seul
// l'onglet où l'utilisateur clique « Déconnexion » se déconnecte ; sur un
// poste partagé (accueil/atelier), un onglet B continue de MUTER des données
// au nom d'un utilisateur délibérément déconnecté jusqu'à son PREMIER 401
// tardif. Fix : `logoutUser.fulfilled` publie sur ce canal, chaque onglet
// s'abonne (SessionProvider) et se déconnecte localement SANS attendre un
// échec réseau. Feature-detect : `BroadcastChannel` absent (vieux Safari) →
// no-op silencieux, comportement inchangé (repli sur le 401).
const SESSION_CHANNEL_NAME = 'taqinor-session'
const hasBroadcastChannel = typeof BroadcastChannel !== 'undefined'
const sessionChannel = hasBroadcastChannel ? new BroadcastChannel(SESSION_CHANNEL_NAME) : null

/** Publie un logout vers tous les AUTRES onglets (appelé par `logoutUser`
 *  une fois le logout local dispatché). */
export function broadcastLogout() {
  sessionChannel?.postMessage({ type: 'logout' })
}

/** S'abonne aux logouts publiés par d'autres onglets. Retourne une fonction
 *  de désabonnement (compatible cleanup d'effet React). No-op si
 *  `BroadcastChannel` est indisponible. */
export function subscribeToSessionLogout(onLogout) {
  if (!sessionChannel) return () => {}
  const handler = (event) => {
    if (event?.data?.type === 'logout') onLogout()
  }
  sessionChannel.addEventListener('message', handler)
  return () => sessionChannel.removeEventListener('message', handler)
}
