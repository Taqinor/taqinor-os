import apiErp from './axios'
import { errorMessageFrom, toastError } from '../lib/toast'
import { calerHorloge } from '../features/taches/lib/horloge'
import { fetchAllPages } from '../utils/fetchAllPages'

/* ============================================================================
   TCH42 — Client d'API de l'app Tâches (`apps/taches`) : UNE fonction par route
   de `docs/taches/reference/api.md` §3 (106 couples méthode × chemin), plus les
   quatre lectures « toutes les pages » des listes paginées.

   Chemins : écrits en entier, SANS le préfixe `/api/django` (l'intercepteur
   d'`axios.js` le pose). Réponses : la réponse axios brute (`.data`), comme
   `outillageApi` ; aucune route ne renvoie un tableau nu (api.md §0).
   Contrats de réponse : `backend/django_core/apps/taches/contract_samples/*.json`.

   Quatre conventions de l'API prises en charge ici, une seule fois :
   - `Idempotency-Key` (« K » du tableau §3) : chaque écriture qui la porte en
     génère une, sauf si l'appelant en passe une (rejeu après coupure : même clé)
     ou `cle: null` (jamais d'en-tête) ;
   - `client_id` (« C ») : au corps, posé par l'appelant (un par tâche) ;
   - `proprietaire_attendu` : posé AUTOMATIQUEMENT au corps de `saisie-rapide/`,
     `planifier/` et `terminer/` quand `definirProprietaire(userId)` a été appelé
     (file hors ligne : une op d'un autre compte reçoit 409 `autre_compte`) ;
   - 409 distingués : `classerErreur(err)` rend le `code` (`conflit_version`,
     `nom_pris`, `proposition_expiree`, `autre_compte`, `deja_lie`, …), le
     `lock_version` à renvoyer et l'objet `actuel` du conflit de version.

   Auth : « S » = cookie JWT de l'ERP. Les trois routes « J » (capture, tuile,
   flux) n'acceptent QUE leur jeton d'usage : `capturer(corps, jeton)` et
   `lireTuile(jeton)` l'envoient en `Authorization: Bearer`, `lireFlux(jeton)` le
   porte dans l'URL.
   ========================================================================== */

// ── Conventions ───────────────────────────────────────────────────────────────

// ── Refus 409 nommés : dits par l'écran, jamais par le toast global (F2 acceptation) ──────────────────────────────
// Le pont global de l'ERP (`axios.js`, L53, hors de ce module) toaste tout rejet sauf 401/404 : un 409 que l'écran
// dit déjà (bandeau de conflit, erreur sous le champ) s'affichait deux fois. `api` ci-dessous enveloppe les 5 verbes
// de l'instance de l'ERP : pendant l'appel (synchrone : axios fusionne `defaults` dès l'appel), un 409 RÉSOUT
// (`validateStatus`), donc le pont ne le voit pas ; il est aussitôt rejeté ici avec la même forme d'erreur
// (`response`, `config`) que lisent `classerErreur`, la file hors ligne et les écrans. Nommé (`CODES_409`) ou
// `idempotency_en_cours` (que le pont ne toaste pas non plus) : silence ; tout autre 409 : le même toast que le pont.
// Un refus AU CHAMP que l'écran dit SOUS LE CHAMP (l'appelant passe `{ erreurSousLeChamp: true }` dans ses options)
// suit la même voie, sans aucun toast : le message ne se dit qu'une fois, là où il faut agir. Trois statuts portent un
// refus au champ (`apps/taches/entrees.py`) : le 400 (refus de FORME : nom trop long, adresse qui n'est pas https), le
// 409 `state_conflict` (refus d'ÉTAT, `{champ: […], detail, code: "state_conflict"}` : nom déjà pris, agenda externe
// injoignable / en doublon / au plafond, ★ déjà posées…) et le 404 `{champ: […], detail}` (un identifiant du corps qui
// ne désigne rien). Les deux derniers, quand le corps nomme un champ, sont rendus à l'appelant SOUS LA FORME D'UN 400 DE
// CHAMP (`response.status` 400, même corps ; le statut servi reste lisible dans `response.statutServeur`) : chaque écran
// qui disait un 400 sous son champ dit aussi ceux-là, sans rien changer chez lui. Sans l'option, rien ne change. Toute
// autre erreur (409 nommé ou sans champ, 5xx, délai, réseau) suit le pont exactement comme avant. Jamais
// `suppressErrorToast` sur une écriture (il tairait aussi les 5xx).
const garde409 = (statut) => (statut >= 200 && statut < 300) || statut === 409
const garde409Et400 = (statut) => garde409(statut) || statut === 400 || statut === 404

function refusResolu(reponse, { toaster }) {
  const erreur = Object.assign(new Error(`Request failed with status code ${reponse.status}`), {
    name: 'AxiosError', code: 'ERR_BAD_REQUEST', isAxiosError: true, response: reponse, config: reponse.config,
  })
  if (toaster) toastError(errorMessageFrom(erreur))
  return erreur
}

const nomme409 = (reponse) => CODES_409.includes(reponse.data?.code) || reponse.data?.code === 'idempotency_en_cours'

// Clés que l'enveloppe d'erreur de l'ERP pose à la racine de tout refus (`core/exceptions.py`) : jamais un champ.
const CLES_ENVELOPPE = new Set(['detail', 'code', 'error', 'lock_version', 'actuel'])
/** Le `code` racine d'un refus d'ÉTAT au champ (`apps/taches/entrees.py::CODE_REFUS_ETAT`). */
const CODE_REFUS_ETAT = 'state_conflict'

/** Vrai quand le corps NOMME un champ (une clé hors enveloppe portant ses messages, ou `lignes: {n: {…}}`). */
const nommeUnChamp = (corps) => Boolean(corps) && typeof corps === 'object'
  && Object.entries(corps).some(([cle, valeur]) => !CLES_ENVELOPPE.has(cle)
    && ((Array.isArray(valeur) && valeur.length > 0) || (valeur !== null && typeof valeur === 'object' && !Array.isArray(valeur))))

/** Un refus d'ÉTAT au champ (409 `state_conflict`, ou sans `code`) ou un 404 au champ : jamais un 409 nommé. */
function refusAuChamp(reponse) {
  const corps = reponse?.data
  if (!nommeUnChamp(corps)) return false
  if (reponse.status === 404) return true
  return reponse.status === 409 && (corps.code === undefined || corps.code === CODE_REFUS_ETAT)
}

/** La réponse d'un refus au champ rendue SOUS LA FORME D'UN 400 de champ (même corps, `statutServeur` = le vrai). */
const commeUn400 = (reponse) => ({ ...reponse, status: 400, statutServeur: reponse.status })

function appeler(verbe, args) {
  const config = args[verbe === 'get' || verbe === 'delete' ? 1 : 2]
  const sousLeChamp = Boolean(config?.erreurSousLeChamp)
  const defauts = apiErp.defaults
  const regle = defauts?.validateStatus
  if (defauts) defauts.validateStatus = sousLeChamp ? garde409Et400 : garde409
  let promesse
  try {
    promesse = apiErp[verbe](...args)
  } finally {
    if (defauts) defauts.validateStatus = regle // l'instance de l'ERP retrouve sa règle dès l'appel parti
  }
  return Promise.resolve(promesse).then((reponse) => {
    if (sousLeChamp && refusAuChamp(reponse)) throw refusResolu(commeUn400(reponse), { toaster: false })
    if (reponse?.status === 409) throw refusResolu(reponse, { toaster: !nomme409(reponse) })
    // 400 de forme, ou 404 sans champ (le pont ne toaste jamais un 404 non plus) : dits par l'écran
    if (sousLeChamp && (reponse?.status === 400 || reponse?.status === 404)) throw refusResolu(reponse, { toaster: false })
    calerHorloge(reponse?.data?.maintenant)
    return reponse
  })
}

const api = Object.fromEntries(['get', 'post', 'put', 'patch', 'delete'].map((verbe) => [verbe, (...args) => appeler(verbe, args)]))

let proprietaireAttendu = null

/** Pose le compte qui écrit (`proprietaire_attendu`). `null` : ne rien envoyer. */
export function definirProprietaire(userId) {
  proprietaireAttendu = Number.isInteger(userId) ? userId : null
}
// ATCH11 — à la déconnexion, le compte qui part est oublié (un geste fait hors coquille ne l'envoie plus)
if (typeof window !== 'undefined') window.addEventListener('taqinor:auth-logout', () => definirProprietaire(null))

/** Une clé d'idempotence neuve (UUID v4). */
export function nouvelleCle() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
}

/** F3 acceptation ERR 5 — une CRÉATION validée au doigt sur une carte du Copilote (`{ carteAssistant: true }`) :
 *  le serveur la range `source='assistant'` (A5). Jamais `X-Taqinor-Assistant`, qui masquerait la réponse. */
export const ENTETE_CARTE_ASSISTANT = 'X-Taqinor-Carte-Assistant'

/** `{ erreurSousLeChamp: true }` de l'appelant : son refus au champ (400, ou 409 au champ) ne passe pas par le toast
 *  global (voir `appeler`). */
const sousLeChamp = (options) => (options?.erreurSousLeChamp ? { erreurSousLeChamp: true } : undefined)

/** R3-025 — `{ suppressErrorToast: true }` d'un appelant qui DIT lui-même l'échec : le toast global de l'ERP ne le
 *  redit pas. Lectures (bandeau « Pas à jour ») et, TT-58, les écritures gardées hors ligne (coche, ajout). */
const silencieux = (options) => (options?.suppressErrorToast ? { suppressErrorToast: true } : {})

/** TT-59 — lectures dont TOUS les écrans disent la panne (« Pas à jour »), ou de fond (pastille, « vu ») : toujours muettes. */
const MUET = { suppressErrorToast: true }

const avecCle = (options = {}) => {
  const { cle, carteAssistant } = options ?? {}
  const headers = {}
  if (cle !== null) headers['Idempotency-Key'] = cle || nouvelleCle()
  if (carteAssistant) headers[ENTETE_CARTE_ASSISTANT] = '1'
  const config = { ...(Object.keys(headers).length > 0 ? { headers } : {}), ...sousLeChamp(options), ...silencieux(options) }
  return Object.keys(config).length > 0 ? config : undefined
}

const avecProprietaire = (corps, options = {}) => {
  const proprietaire = options.proprietaire === undefined ? proprietaireAttendu : options.proprietaire
  if (proprietaire == null || corps?.proprietaire_attendu !== undefined) return corps ?? {}
  return { ...(corps ?? {}), proprietaire_attendu: proprietaire }
}

const bearer = (jeton) => ({ headers: { Authorization: `Bearer ${jeton}` } })

/** Codes 409 portés par `erreurs.json` : jamais devinés sur le texte. */
export const CODES_409 = ['conflit_version', 'nom_pris', 'proposition_expiree', 'autre_compte', 'deja_lie', 'effacement_occupe', 'deja_close']

/**
 * Classe une erreur axios en une forme unique :
 *   { statut, code, message, champs, lockVersion, actuel }
 * `code` ∈ CODES_409 pour un 409 reconnu, `'idempotency_en_cours'` (l'écran
 * réessaie seul avec la même clé), `'validation'` (400 — dont, pour un appel
 * `erreurSousLeChamp`, les 409/404 au champ rendus sous sa forme), `'introuvable'`,
 * `'limite'` (429), `'reseau'` (aucune réponse) ou `'autre'`. `champs` = le corps
 * d'un 400 (`{champ: [messages]}`, ou `{lignes: {n: {champ: […]}}}`).
 */
export function classerErreur(err) {
  const reponse = err?.response
  if (!reponse) return { statut: 0, code: 'reseau', message: '', champs: null, lockVersion: null, actuel: null }
  const { status: statut, data } = reponse
  const corps = data && typeof data === 'object' ? data : {}
  const message = typeof corps.detail === 'string' ? corps.detail : ''
  let code = 'autre'
  if (statut === 409) code = typeof corps.code === 'string' ? corps.code : 'conflit'
  else if (statut === 400) code = 'validation'
  else if (statut === 404) code = 'introuvable'
  else if (statut === 429) code = 'limite'
  return {
    statut,
    code,
    message,
    champs: statut === 400 ? corps : null,
    lockVersion: Number.isInteger(corps.lock_version) ? corps.lock_version : null,
    actuel: corps.actuel ?? null,
  }
}

/** Vrai pour le 409 `conflit_version` (bandeau « Garder la mienne · Prendre l'autre »). */
export const estConflitVersion = (err) => classerErreur(err).code === 'conflit_version'

/** Vrai pour le 409 `autre_compte` (op de la file jetée). */
export const estAutreCompte = (err) => classerErreur(err).code === 'autre_compte'

// ── 3.1 Journée, rituels, agenda ──────────────────────────────────────────────

export const lireDetailsHorsLigne = () => api.get('/taches/journee/hors-ligne/', MUET)
export const lireAujourdhui = (params, options) => api.get('/taches/aujourdhui/', { params, ...silencieux(options) })
export const lireAilleurs = () => api.get('/taches/aujourdhui/ailleurs/')
export const lireBadge = () => api.get('/taches/badge/', MUET)
export const marquerVu = (corps) => api.post('/taches/vu/', corps ?? {}, MUET)
export const proposerJournee = (params) => api.get('/taches/journee/proposition/', { params })
export const lirePriorites = (params) => api.get('/taches/journee/priorites/', { params })
export const lirePoint = () => api.get('/taches/journee/point/')
export const garderJournee = (corps, options) => api.post('/taches/journee/planifier/', corps, avecCle(options))
export const marquerEssentiel = (corps, options) =>
  // parametres-requete: (aucun — le 3e argument est la config axios `erreurSousLeChamp`, jamais des paramètres de requête)
  api.post('/taches/journee/essentiel/', corps, ...[sousLeChamp(options)].filter(Boolean))
export const alleger = (corps, options) => api.post('/taches/journee/alleger/', corps, avecCle(options))
// Critique serveur n° 7 — `{ erreurSousLeChamp: true }` : le bilan hors délai (409 au champ `jour`) se dit DANS la feuille,
// sans toast ; sans l'option, le pont dit le `detail` du serveur.
export const lireCloture = (params, options) => api.get('/taches/journee/cloture/', { params, ...sousLeChamp(options) })
export const cloturerJournee = (corps, options) => api.post('/taches/journee/cloturer/', corps, avecCle(options))
export const lireAgenda = (params) => api.get('/taches/agenda/', { params, ...MUET })
export const rechercher = (params, options) => api.get('/taches/recherche/', { params, ...silencieux(options) })

// ── 3.2 Saisie, À trier, tâches ───────────────────────────────────────────────

export const saisieRapide = (corps, options) =>
  api.post('/taches/saisie-rapide/', avecProprietaire(corps, options), avecCle(options))
export const capturer = (corps, jeton) => api.post('/taches/capture/', corps, bearer(jeton))
export const listerTaches = (params, options) => api.get('/taches/taches/', { params, ...silencieux(options) })
export const creerTache = (corps, options) => api.post('/taches/taches/', corps, avecCle(options))
export const lireTache = (id) => api.get(`/taches/taches/${id}/`)
export const modifierTache = (id, corps, options) =>
  // parametres-requete: (aucun — le 3e argument est la config axios `erreurSousLeChamp`, jamais des paramètres de requête)
  api.patch(`/taches/taches/${id}/`, corps, ...[sousLeChamp(options)].filter(Boolean))
export const supprimerTache = (id) => api.delete(`/taches/taches/${id}/`)
export const planifierTache = (id, corps, options) =>
  api.post(`/taches/taches/${id}/planifier/`, avecProprietaire(corps, options), avecCle(options))
export const terminerTache = (id, corps, options) => (options?.suppressErrorToast
  ? api.post(`/taches/taches/${id}/terminer/`, avecProprietaire(corps, options), MUET)
  : api.post(`/taches/taches/${id}/terminer/`, avecProprietaire(corps, options)))
export const rouvrirTache = (id) => api.post(`/taches/taches/${id}/rouvrir/`, {})
export const trancherTache = (id, corps) => api.post(`/taches/taches/${id}/trancher/`, corps)
export const sauterTache = (id) => api.post(`/taches/taches/${id}/sauter/`, {})
export const attendreTache = (id, corps) =>
  // parametres-requete: (aucun — le 3e argument est la config axios `erreurSousLeChamp`, jamais des paramètres de requête)
  api.post(`/taches/taches/${id}/attendre/`, corps, { erreurSousLeChamp: true })
export const recevoirTache = (id) => api.post(`/taches/taches/${id}/recu/`, {})
export const reordonnerTache = (id, corps, options) =>
  // parametres-requete: (aucun — le 3e argument est la config axios `erreurSousLeChamp`, jamais des paramètres de requête)
  api.post(`/taches/taches/${id}/reordonner/`, corps, ...[sousLeChamp(options)].filter(Boolean))
export const restaurerTache = (id) => api.post(`/taches/taches/${id}/restaurer/`, {})
export const poserRappel = (id, corps, options) =>
  // parametres-requete: (aucun — le 3e argument est la config axios `erreurSousLeChamp`, jamais des paramètres de requête)
  api.post(`/taches/taches/${id}/rappels/`, corps, ...[sousLeChamp(options)].filter(Boolean))
export const apercuChangement = (id, corps) => api.post(`/taches/taches/${id}/changement/apercu/`, corps)
export const traiterLot = (corps, options) => api.post('/taches/taches/lot/', corps, avecCle(options))
export const lierActivite = (corps, options) => api.post('/taches/taches/lier-activite/', corps, avecCle(options))
export const convertirActivites = (corps) => api.post('/taches/convertir-activite/', corps)
export const retirerRappel = (id) => api.delete(`/taches/rappels/${id}/`)
export const repeterRappel = (id, corps, options) =>
  // parametres-requete: (aucun — le 3e argument est la config axios `erreurSousLeChamp`, jamais des paramètres de requête)
  api.post(`/taches/rappels/${id}/repeter/`, corps, ...[sousLeChamp(options)].filter(Boolean))
export const modifierRecurrence = (id, corps) => api.patch(`/taches/recurrences/${id}/`, corps)
/** La recherche de l'ERP (société, droits et rôle du compte) ; l'écran dit lui-même une panne, avec « Réessayer ». */
export const chercherFiches = (q) => api.get('/reporting/search/', { params: { q }, suppressErrorToast: true })
export const ajouterPoint = (corps) => api.post('/taches/checklist/', corps)
/** Un point, modifié tout de suite ou depuis la file hors ligne : sa clé le fait alors compter une seule fois. */
export const modifierPoint = (id, corps, options = { cle: null }) =>
  api.patch(`/taches/checklist/${id}/`, avecProprietaire(corps, options), avecCle(options))
export const retirerPoint = (id) => api.delete(`/taches/checklist/${id}/`)
export const reordonnerPoint = (id, corps) => api.post(`/taches/checklist/${id}/reordonner/`, corps)
export const listerEtiquettes = (params) => api.get('/taches/etiquettes/', { params })
export const creerEtiquette = (corps, options) =>
  // parametres-requete: (aucun — le 3e argument est la config axios `erreurSousLeChamp`, jamais des paramètres de requête)
  api.post('/taches/etiquettes/', corps, ...[sousLeChamp(options)].filter(Boolean))
export const modifierEtiquette = (id, corps, options) =>
  // parametres-requete: (aucun — le 3e argument est la config axios `erreurSousLeChamp`, jamais des paramètres de requête)
  api.patch(`/taches/etiquettes/${id}/`, corps, ...[sousLeChamp(options)].filter(Boolean))
export const supprimerEtiquette = (id) => api.delete(`/taches/etiquettes/${id}/`)
// parametres-requete: (aucun — l'argument est la config axios, jamais des paramètres de requête)
export const listerVues = (options) => api.get('/taches/vues/', ...[options].filter(Boolean))
export const creerVue = (corps, options) =>
  // parametres-requete: (aucun — le 3e argument est la config axios `erreurSousLeChamp`, jamais des paramètres de requête)
  api.post('/taches/vues/', corps, ...[sousLeChamp(options)].filter(Boolean))
export const modifierVue = (id, corps, options) =>
  // parametres-requete: (aucun — le 3e argument est la config axios `erreurSousLeChamp`, jamais des paramètres de requête)
  api.patch(`/taches/vues/${id}/`, corps, ...[sousLeChamp(options)].filter(Boolean))
export const supprimerVue = (id) => api.delete(`/taches/vues/${id}/`)
export const listerSupprimees = () => api.get('/taches/supprimees/')
export const listerGestes = () => api.get('/taches/gestes/')
export const annulerGeste = (id) => api.post(`/taches/gestes/${id}/annuler/`, {})
export const listerSuggestions = (options) => api.get('/taches/suggestions/', options?.suppressErrorToast ? MUET : undefined)
export const accepterSuggestion = (id, corps) => api.post(`/taches/suggestions/${id}/accepter/`, corps ?? {})
export const refuserSuggestion = (id) => api.post(`/taches/suggestions/${id}/refuser/`, {})

// ── 3.3 Projets, revue, modèles ───────────────────────────────────────────────

export const listerProjets = (params, options) => api.get('/taches/projets/', { params, ...silencieux(options) })
export const creerProjet = (corps, options) => api.post('/taches/projets/', corps, avecCle(options))
export const lireProjet = (id) => api.get(`/taches/projets/${id}/`)
export const modifierProjet = (id, corps, options) =>
  // parametres-requete: (aucun — le 3e argument est la config axios `erreurSousLeChamp`, jamais des paramètres de requête)
  api.patch(`/taches/projets/${id}/`, corps, ...[sousLeChamp(options)].filter(Boolean))
export const supprimerProjet = (id) => api.delete(`/taches/projets/${id}/`)
export const reordonnerProjet = (id, corps) => api.post(`/taches/projets/${id}/reordonner/`, corps)
export const trierProjetsParPriorite = () => api.post('/taches/projets/trier-par-priorite/', {})
export const lireVueProjet = (id, params, options) => api.get(`/taches/projets/${id}/vue/`, { params, ...silencieux(options) })
export const apercuPlanification = (id, corps) => api.post(`/taches/projets/${id}/planification/apercu/`, corps)
export const planifierProjet = (id, corps, options) =>
  api.post(`/taches/projets/${id}/planification/`, corps, avecCle(options))
export const decalerProjet = (id, corps, options) => api.post(`/taches/projets/${id}/decaler/`, corps, avecCle(options))
export const terminerProjet = (id, corps, options) =>
  // parametres-requete: (aucun — le 3e argument est la config axios `erreurSousLeChamp`, jamais des paramètres de requête)
  api.post(`/taches/projets/${id}/terminer/`, corps, ...[sousLeChamp(options)].filter(Boolean))
export const rouvrirProjet = (id) => api.post(`/taches/projets/${id}/rouvrir/`, {})
export const restaurerProjet = (id) => api.post(`/taches/projets/${id}/restaurer/`, {})
export const dupliquerProjet = (id, corps, options) =>
  api.post(`/taches/projets/${id}/dupliquer/`, corps, avecCle(options))
export const enregistrerModele = (id, corps, options) =>
  api.post(`/taches/projets/${id}/enregistrer-modele/`, corps, avecCle(options))
export const creerSection = (corps) => api.post('/taches/sections/', corps)
export const modifierSection = (id, corps) => api.patch(`/taches/sections/${id}/`, corps)
export const supprimerSection = (id) => api.delete(`/taches/sections/${id}/`)
export const reordonnerSection = (id, corps) => api.post(`/taches/sections/${id}/reordonner/`, corps)
export const listerModeles = (params) => api.get('/taches/modeles/', { params })
export const lireModele = (id) => api.get(`/taches/modeles/${id}/`)
export const renommerModele = (id, corps, options) =>
  // parametres-requete: (aucun — le 3e argument est la config axios `erreurSousLeChamp`, jamais des paramètres de requête)
  api.patch(`/taches/modeles/${id}/`, corps, ...[sousLeChamp(options)].filter(Boolean))
export const supprimerModele = (id) => api.delete(`/taches/modeles/${id}/`)
export const instancierModele = (id, corps, options) =>
  api.post(`/taches/modeles/${id}/instancier/`, corps, avecCle(options))
export const lireRevue = (params) => api.get('/taches/revue/projets/', { params, ...MUET })
export const deciderRevue = (projetId, corps, options) =>
  // parametres-requete: (aucun — le 3e argument est la config axios `erreurSousLeChamp`, jamais des paramètres de requête)
  api.put(`/taches/revue/projets/${projetId}/`, corps, ...[sousLeChamp(options)].filter(Boolean))

// ── 3.4 Rythme, réglages, iPhone, données ─────────────────────────────────────

export const lireRythme = () => api.get('/taches/rythme/', MUET)
export const poserMode = (corps) => api.post('/taches/rythme/', corps)
export const repondreProposition = (id, corps) => api.post(`/taches/rythme/propositions/${id}/repondre/`, corps)
export const poserPreference = (corps) => api.post('/taches/preferences/', corps)
export const retirerPreference = (cle) => api.delete(`/taches/preferences/${encodeURIComponent(cle)}/`)
export const lireReglages = () => api.get('/taches/reglages/', MUET)
export const modifierReglages = (corps) => api.patch('/taches/reglages/', corps)
export const lireReglagesSociete = () => api.get('/taches/reglages-societe/')
export const modifierReglagesSociete = (corps) => api.patch('/taches/reglages-societe/', corps)
export const listerJetons = () => api.get('/taches/jetons/')
export const creerJeton = (corps) => api.post('/taches/jetons/', corps)
export const revoquerJeton = (id) => api.post(`/taches/jetons/${id}/revoquer/`, {})
export const testerNotification = () => api.post('/taches/mon-iphone/test-notification/', {})
export const lireTuile = (jeton) => api.get('/taches/tuile/', bearer(jeton))
export const lireFlux = (jeton) => api.get(`/taches/flux/${jeton}.ics`, { responseType: 'text' })
export const lireEnteteCoach = () => api.get('/taches/coach/entete/')
export const exporterMesDonnees = () => api.get('/taches/mes-donnees/')
export const toutEffacer = (corps) => api.post('/taches/tout-effacer/', corps)
export const listerAgendasExternes = () => api.get('/taches/agendas-externes/', MUET)
export const ajouterAgendaExterne = (corps, options) => api.post('/taches/agendas-externes/', corps, avecCle(options))
export const modifierAgendaExterne = (id, corps, options) =>
  // parametres-requete: (aucun — le 3e argument est la config axios `erreurSousLeChamp`, jamais des paramètres de requête)
  api.patch(`/taches/agendas-externes/${id}/`, corps, ...[sousLeChamp(options)].filter(Boolean))
export const retirerAgendaExterne = (id) => api.delete(`/taches/agendas-externes/${id}/`)
export const rafraichirAgendaExterne = (id) => api.post(`/taches/agendas-externes/${id}/rafraichir/`, {})

// ── Listes paginées lues en entier (`StandardPagination`, 50 : api.md §0) ─────

const toutesLesPages = (lire, params, options) =>
  fetchAllPages((page, { page_size: pageSize } = {}) =>
    lire({ ...(params ?? {}), page, page_size: pageSize }, options).then((r) => r.data))
    .then((lignes) => (Array.isArray(lignes) ? lignes : (lignes?.results ?? [])))

export const listerToutesLesTaches = (params, options) => toutesLesPages(listerTaches, params, options)
export const listerTousLesProjets = (params, options) => toutesLesPages(listerProjets, params, options)
export const listerToutesLesEtiquettes = (params) => toutesLesPages(listerEtiquettes, params)
export const listerTousLesModeles = (params) => toutesLesPages(listerModeles, params)

/** TT-76 — la fiche liée à une tâche, par SA route (donc avec les droits du compte) ; un refus reste muet : la tâche
 *  se lit sans elle. */
const ROUTE_FICHE = {
  'crm.lead': '/crm/leads/', 'crm.client': '/crm/clients/', 'ventes.devis': '/ventes/devis/',
  'installations.installation': '/installations/chantiers/',
}
export const lireFicheLiee = (cible, id) => api.get(`${ROUTE_FICHE[cible]}${id}/`, { suppressErrorToast: true })
