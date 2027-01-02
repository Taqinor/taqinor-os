// Geste d'une touche de relance (Fait / Sauter / Reporter) — la partie commune
// aux trois écrans qui les portent : `RelancesDuJourWidget`, `RelancesSuiviPage`
// et `CadenceFrise`. Une seule copie (garde `check_duplicats_litteraux.py`) :
// un refus NOMMÉ par le serveur se lit ici, une fois, quel que soit le statut.
import crmApi from '../../../api/crmApi'
import suiviApi from './suiviApi'
import { toastError } from '../../../lib/toast'

/** Envoie le geste choisi sur la touche `id` (`fait` | `sauter` | `reporter`). */
async function lancerGesteTouche(action, id, payload) {
  let res
  if (action === 'fait') res = await crmApi.marquerRelanceEtapeFait(id, payload)
  else if (action === 'sauter') res = await crmApi.marquerRelanceEtapeSautee(id, payload)
  else if (action === 'reporter') res = await (payload.note ? suiviApi.reporterAvecNote : crmApi.reporterRelanceEtape)(id, payload)
  return res
}

/** Vrai quand le serveur a NOMMÉ son refus : 403 (rôle), ou 400/409 portant
 *  `erreurs` (par champ) ou un `detail` non vide (dont « Cette étape est déjà
 *  traitée »). La ligne l'affiche sous le geste ; le panneau reste ouvert. */
export function estRefusNomme(err) {
  const statut = err?.response?.status
  const detail = err?.response?.data?.detail
  return statut === 403 || Boolean(erreursDuRefus(err))
    || ((statut === 400 || statut === 409) && typeof detail === 'string' && detail !== '')
}

/** Les refus PAR CHAMP d'une réponse 400/409, ou `null`. Le serveur les range
 *  sous `erreurs`, mais répond parfois les champs À LA RACINE (une date de
 *  rappel illisible : `{rappel_le: '…'}`) — reconnus à leur clé connue. */
export function erreursDuRefus(err) {
  const statut = err?.response?.status
  const donnees = err?.response?.data
  if (statut !== 400 && statut !== 409) return null
  if (Object.keys(donnees?.erreurs ?? {}).length > 0) return donnees.erreurs
  const racine = Object.entries(donnees ?? {}).filter(([cle, v]) => (
    !['detail', 'code', 'non_field_errors'].includes(cle)
    && [v].flat().every((m) => typeof m === 'string' && m)))
  return racine.some(([cle]) => CLES_DE_CHAMP.includes(cle)) ? Object.fromEntries(racine) : null
}

// Le nom À L'ÉCRAN du champ que chaque clé de refus désigne. `etape` (état de
// la touche) et toute clé inconnue ne sont pas des champs : message inchangé.
const CHAMPS_REFUSES = {
  outcome: 'Réponse',
  reponse: 'Réponse',
  raison_attente: 'Raison de l’attente',
  motif_refus: 'Motif du refus',
  perdu_junk: 'Motif junk',
  motif_perte: 'Motif de perte',
  langue: 'Langue du client',
  note: 'Note',
}
const CLES_DE_CHAMP = [...Object.keys(CHAMPS_REFUSES),
  'rappel_le', 'rappel_heure', 'etape', 'frein_principal', 'mode']

/** « champ » : message — inchangé si le serveur nomme déjà son champ. */
export function nommerRefus(champ, message) {
  const texte = String([message].flat()[0])
  return texte.startsWith('«') ? texte : `« ${champ} » : ${texte}`
}

/** Les `erreurs` d'un refus, chacune préfixée du nom de son champ.
 *  `libelleDate` : le libellé de la date dans le panneau ouvert. L'heure se
 *  signale au même endroit que la date, sous son propre nom. */
export function nommerErreurs(erreurs, libelleDate) {
  if (!erreurs) return erreurs
  const champs = { ...CHAMPS_REFUSES, rappel_le: libelleDate, rappel_heure: 'Heure', due_at: libelleDate }
  const nommees = Object.fromEntries(Object.entries(erreurs).map(([cle, message]) => (
    [cle, champs[cle] && message ? nommerRefus(champs[cle], message) : message])))
  const date = [...new Set([nommees.rappel_le, nommees.rappel_heure, nommees.due_at].filter(Boolean))]
  if (date.length) nommees.rappel_le = date.join(' ')
  return nommees
}

// Le champ de la ligne où chaque clé de refus se place.
const EMPLACEMENTS = {
  rappel_le: 'rappel', motif_refus: 'motif', perdu_junk: 'motif', motif_perte: 'motif',
  raison_attente: 'raison', frein_principal: 'frein', langue: 'langue',
}

/** Les champs que le panneau ouvert MONTRE, donc où un refus peut se lire. */
function champsMontres(panneau, reponse) {
  if (panneau === 'sauter') return []
  if (panneau === 'reporter') return ['rappel']
  return [...(reponse?.date ? ['rappel'] : []), 'motif', 'raison', 'frein', 'langue']
}

/** Répartit les `erreurs` nommées : chaque champ montré sous son champ, TOUT le
 *  reste (inconnu, ou champ absent du panneau) dans `general`. `muet` : rien à
 *  montrer nulle part, à l'appelant de dire la phrase du statut. */
export function repartirRefus(erreurs, panneau, reponse) {
  const montres = champsMontres(panneau, reponse)
  const places = {}
  const general = []
  for (const [cle, message] of Object.entries(erreurs ?? {})) {
    if (cle === 'rappel_heure' || cle === 'due_at') continue // déjà joint à la date
    const textes = [message].flat().filter((m) => typeof m === 'string' && m)
    const place = EMPLACEMENTS[cle]
    if (!textes.length) continue
    if (place && montres.includes(place)) places[place] = textes.join(' ')
    else general.push(...textes)
  }
  return {
    ...places,
    general: [...new Set(general)].join(' '),
    muet: !general.length && !Object.keys(places).length,
  }
}

/** Traite un geste de bout en bout pour un écran : `setBusyId(id)` pendant
 *  l'appel (remis à `null` ensuite, succès ou échec), `surSucces(res)` après la
 *  réponse (relecture de la liste, retrait de la touche…), puis renvoie
 *  `res.data`. Échec : un refus NOMMÉ est relancé tel quel à la ligne (elle
 *  l'affiche sous le geste, le panneau reste ouvert) ; réseau, 5xx et réponse
 *  sans message passent par `surPanne` (la file le dit sur la ligne, L5S-148), à défaut par le
 *  toast — l'échec n'est jamais muet. */
export async function traiterGesteTouche({
  action, id, payload, setBusyId, surSucces, surPanne = () => toastError('Action impossible pour le moment.'),
}) {
  setBusyId(id)
  try {
    const res = await lancerGesteTouche(action, id, payload)
    surSucces?.(res)
    return res?.data
  } catch (err) {
    if (!estRefusNomme(err)) surPanne(err)
    throw err
  } finally {
    setBusyId(null)
  }
}
