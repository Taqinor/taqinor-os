import { messageRefus, refusServeur } from '../commun/refusServeur'

/* Le téléchargement d'un document : décodage du refus serveur (corps BLOB compris), délai
   et options partagés par « Documents » et chaque écran qui télécharge un fichier. */

/** Une erreur serveur -> `[{champ, message}]`, triée pour un affichage
    STABLE. Couvre les DEUX formes vues sur ce module : un objet
    `{champ: message}` et une LISTE de chaînes. Jamais un message générique
    tant qu'un détail existe. ERR-ACON-ERREUR-OBJET-AFFICHEE — l'objet passe
    par LE décodeur du module (`commun/refusServeur`) : l'enveloppe `error` du
    handler global n'est jamais un champ (elle s'affichait « [object Object] »)
    et `detail` est le motif, pas un champ. */
function detailsErreur(donnee) {
  if (Array.isArray(donnee)) {
    return donnee.map((message, index) => ({ champ: String(index + 1), message: String(message) }))
  }
  if (donnee && typeof donnee === 'object') {
    const { message, champs } = refusServeur({ response: { data: donnee } })
    const lignes = Object.entries(champs)
      .map(([champ, texte]) => ({ champ, message: texte }))
      .sort((a, b) => a.champ.localeCompare(b.champ))
    if (message && !Object.values(champs).includes(message)) {
      lignes.unshift({ champ: '', message })
    }
    if (lignes.length) return lignes
  }
  return [{ champ: '', message: 'Le serveur a refusé la demande, sans détail lisible.' }]
}

/* ACAL768 — le délai d'un téléchargement de document : le serveur attend lui-
   même 120 s (gunicorn `--timeout 120`, docker-compose.yml ; nginx
   `proxy_read_timeout 120s`, backend/nginx/nginx.conf) ; la coupure générale
   à 20 s de `api/axios.js` tuait le rapport d'étude PDF avant. */
export const DELAI_TELECHARGEMENT_MS = 120000
export const MINUTES_DE_DELAI = DELAI_TELECHARGEMENT_MS / 60000
/* Lot 69 — passé ce délai de préparation, la carte dit que cela dure plus longtemps que prévu et propose de relancer
   (même idée que `cal-calcul-stagne` de la Production, dont les 3 minutes dépassent ici les 2 minutes du délai de
   téléchargement : la carte aurait déjà reçu son refus). Aucune durée n'est promise. */
export const DELAI_PREPARATION_LONGUE_MS = 90000
export const OPTIONS_TELECHARGEMENT = { timeout: DELAI_TELECHARGEMENT_MS, suppressErrorToast: true }

/* ACAL2174 — une préparation longue (rapport d'étude) répond 202 « en cours » : la même demande est répétée
   jusqu'au fichier (200) ou au refus (rejet axios, seul cas où l'écran offre « Relancer »). Le serveur clôt
   lui-même en échec une préparation sans issue : aucun plafond ici. `enFond` est appelé au premier 202 : dès lors
   l'écran ne promet plus de durée maximale (DOC-ATTENTE-2, le 202 n'en sert aucune). */
export const INTERVALLE_ETAT_MS = 3000
/* Coupures réseau d'affilée tolérées PENDANT l'attente avant de rendre l'erreur. */
const COUPURES_TOLEREES = 3

export async function attendreLeDocument(demander, { abandon = () => false, enFond = () => {} } = {}) {
  let reponse = await demander()
  let coupures = 0
  if (reponse?.status === 202) enFond()
  while (reponse?.status === 202) {
    await new Promise((suite) => { setTimeout(suite, INTERVALLE_ETAT_MS) })
    if (abandon()) return null
    try {
      reponse = await demander()
      coupures = 0
    } catch (erreur) {
      coupures += 1
      if (erreur?.response || coupures >= COUPURES_TOLEREES) throw erreur
    }
  }
  return reponse
}

/** Le corps JSON d'une erreur axios dont la réponse est un BLOB
    (`responseType: 'blob'` — c'est le cas de tout téléchargement de ce
    panneau) : le corps d'erreur voyage lui aussi en blob, il faut le relire
    en texte avant de le parser. Sans réponse du tout (réseau coupé), un motif
    générique — jamais un plantage muet. */
export async function erreurDeTelechargement(erreur, { delai = false } = {}) {
  // ACAL769 — un dépassement du délai de téléchargement dit quoi faire (la
  // durée vient de `DELAI_TELECHARGEMENT_MS`) ; aucun toast global (l'appel
  // porte `suppressErrorToast`).
  if (delai && erreur?.code === 'ECONNABORTED') {
    return [{
      champ: '',
      message: `Le serveur n'a pas fini de préparer ce document en ${MINUTES_DE_DELAI} minutes. `
        + "Réessayez dans une minute ; si cela se répète, signalez-le en donnant l'heure.",
    }]
  }
  const donnees = erreur?.response?.data
  if (typeof Blob !== 'undefined' && donnees instanceof Blob) {
    try {
      return detailsErreur(JSON.parse(await donnees.text()))
    } catch {
      return [{ champ: '', message: 'Réponse du serveur illisible.' }]
    }
  }
  if (donnees) return detailsErreur(donnees)
  return [{ champ: '', message: 'Le serveur est resté injoignable.' }]
}

/** DOC-ECHEC-FIN-CHANTIER / DOC-ECHEC-2 — l'échec de la composition du dossier de fin de chantier (POST), dit selon sa
    cause : « à temps » pour un vrai dépassement du délai seulement, coupure réseau, ou panne du serveur (son motif s'il en
    sert un). Jamais un numéro d'erreur. Un refus du serveur (400, 403, 409…) reste dit tel qu'il est servi. */
export async function erreurDeComposition(erreur) {
  const statut = erreur?.response?.status
  if (statut && statut < 500) return erreurDeTelechargement(erreur)
  const peutEtre = ' Le dossier a peut-être quand même été rangé : vérifiez la GED, puis réessayez.'
  let cause
  if (erreur?.code === 'ECONNABORTED') cause = 'Le dossier n’a pas pu être composé à temps.'
  else if (!statut) cause = 'Connexion interrompue avant la réponse du serveur.'
  else cause = messageRefus(erreur, 'Le serveur n’a pas pu composer ce document.')
  return [{ champ: '', message: cause + peutEtre }]
}
