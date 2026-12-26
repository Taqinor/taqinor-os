// Nouveau fichier car : règle partagée par deux écrans qui s'importent déjà l'un l'autre
// (« Sur le toit » et « Fin de journée »).
import { fuseauMaroc, todayLocalIso } from '../../../lib/dateLocale'
import { INTERVENTION_STATUSES, interventionStatusRank } from '../statuses'

/* Verdict du tour 2 — « Terminer la journée » se note aussi sur le téléphone. Comparer des heures ne suffit pas : un
   départ horodaté après le retour (horloge du téléphone ou du serveur décalée) faisait croire à une reprise, et la
   position continuait d'être relevée ; sans réseau, le retour attend dans la file et la copie ne le connaît pas. La
   note vaut pour CE jour et CE départ : un nouveau départ du dépôt rouvre la journée. */
const CLE = 'taqinor.fin-journee.'
export function noterJourneeTerminee(stop, mot = null) {
  try {
    localStorage.setItem(CLE + stop.id, JSON.stringify({
      jour: todayLocalIso(), depart: stop.depart_depot_le ?? null, mot,
      // L'instant de la PREMIÈRE note : renvoyer le mot plus tard ne déplace pas l'heure de fin.
      fin: journeeTermineeIci(stop)?.fin ?? new Date().toISOString(),
    }))
  } catch { console.warn('etatJournee : stockage indisponible') }
}
/** `{ jour, depart, mot, fin }` si la journée de cet arrêt a été terminée sur ce téléphone, sinon `null`. */
export function journeeTermineeIci(stop) {
  try {
    const n = JSON.parse(localStorage.getItem(CLE + stop.id) ?? 'null')
    return n && n.jour === todayLocalIso() && n.depart === (stop.depart_depot_le ?? null) ? n : null
  } catch { return null }
}

/* Tour 6 — le mot envoyé se retrouve au journal par son IDENTIFIANT, jamais par son texte : le serveur y masque les
   montants pour le technicien. */
const CLE_MOT = 'taqinor.mot-envoye.'
export function noterMotEnvoye(intervention, id) {
  if (id == null) return
  try { localStorage.setItem(CLE_MOT + intervention, String(id)) } catch { console.warn('etatJournee : stockage indisponible') }
}
export function motEnvoyeId(intervention) {
  try { return localStorage.getItem(CLE_MOT + intervention) } catch { return null }
}

/** Le mot pour demain écrit aujourd'hui et pas encore parti (brouillon de « Fin de journée »), sinon `null`. */
export const cleBrouillonMot = (id) => `taqinor.fin-mot.${id}`
export function brouillonDuMot(id, jour = todayLocalIso()) {
  try {
    const b = JSON.parse(localStorage.getItem(cleBrouillonMot(id)) ?? 'null')
    return b?.jour === jour && typeof b.texte === 'string' && b.texte.trim() ? b.texte : null
  } catch { return null }
}

/* LE SERVEUR DÉCIDE — chaque arrêt de la tournée porte `journee_terminee_le` (fin de CET arrêt, `null` s'il continue) et
   `suivi_arrete_le` (après cet instant, une position est refusée). Une clé présente fait foi, quelles que soient les
   heures de départ et d'arrivée ; seule la note de ce téléphone s'y ajoute (retour pas encore parti). La comparaison
   d'heures ci-dessous ne sert plus qu'à une copie gardée d'avant ces clés. */
const estServi = (stop) => 'journee_terminee_le' in stop
/** L'instant après lequel une position prise sur cet arrêt ne part plus (`null` : le suivi est ouvert). */
export function finDuSuivi(stop) {
  const fins = [stop?.journee_terminee_le, stop?.suivi_arrete_le].filter(Boolean)
  return fins.length ? fins.reduce((a, b) => (new Date(a) <= new Date(b) ? a : b)) : null
}

/* Verdict du tour 3 — un autre téléphone n'a pas la note : il ne lit que les heures du serveur. Un départ POSTÉRIEUR
   au retour est une reprise seulement s'il a eu lieu ; un départ encore à venir ne rouvre pas la journée. Dix minutes
   de tolérance pour une horloge de téléphone en retard. */
const TOLERANCE_HORLOGE_MS = 10 * 60000
const aRepris = ({ depart_depot_le: depart, retour_depot_le: retour }) => !!depart
  && new Date(depart) > new Date(retour) && new Date(depart).getTime() <= Date.now() + TOLERANCE_HORLOGE_MS

/* Rejeu P4-1 (défaut 8) — LA règle « la journée est-elle finie ? » d'un arrêt :
    - 'finie'  : intervention « Terminée », ou retour au dépôt noté un jour
      intermédiaire (jour N sur M, N < M : la pose reprend demain) ;
    - 'retour' : fin servie ou notée ici, mais l'intervention n'est pas « Terminée » (dernier
      jour, refus du serveur) : il reste des gestes à compléter ;
    - null     : la journée continue, ou a repris (départ du dépôt APRÈS le retour).
   Lue par « Ma journée », « Sur le toit » et « Fin de journée ». */
export function etatJournee(stop) {
  if (!stop) return null
  // Un statut absent ou inconnu a le rang le plus haut : il ne finit pas une journée.
  if (INTERVENTION_STATUSES.includes(stop.statut) && interventionStatusRank(stop.statut) >= interventionStatusRank('terminee')) return 'finie'
  const ici = journeeTermineeIci(stop)
  if (!ici && (estServi(stop) ? !stop.journee_terminee_le : !stop.retour_depot_le || aRepris(stop))) return null
  const jc = stop.jour_chantier
  return jc?.n > 0 && jc.n < jc.total ? 'finie' : 'retour'
}

/* ACHT61 / EZ6 — un départ ou une arrivée peut être enregistré alors que le changement de statut est refusé (« Tout est
   chargé » pas encore confirmé). L'heure déclarée AUJOURD'HUI fait alors foi pour dire où est l'équipe ; celle d'un
   autre jour, ou d'avant un retour au dépôt, ne dit rien. */
export const estDuJour = (instant) => !!instant
  && todayLocalIso(new Date(instant), fuseauMaroc(instant)) === todayLocalIso()
/** `{ statut, le }` : ce que l'équipe a déclaré aujourd'hui et que le statut ne dit pas encore, sinon `null`. */
export function declareAujourdhui(stop) {
  if (!stop || stop.annulee || etatJournee(stop)) return null
  const pas = [['sur_site', stop.arrivee_site_le], ['en_route', stop.depart_depot_le]].find(([, le]) => estDuJour(le)
    && !(stop.retour_depot_le && new Date(le) <= new Date(stop.retour_depot_le)))
  return pas && interventionStatusRank(stop.statut) < interventionStatusRank(pas[0]) ? { statut: pas[0], le: pas[1] } : null
}
/** Le serveur garde « À préparer » tant que « Tout est chargé » n'est pas confirmé (clé absente : on n'en dit rien). */
export const chargementAConfirmer = (stop) => stop?.statut === 'a_preparer'
  && 'preparation_confirmee' in stop && !stop.preparation_confirmee

/** L'instant de fin d'une journée terminée (`null` si elle continue) : le retour connu du serveur, ou celui noté ici
    quand le serveur n'en connaît pas encore, ou seulement un retour d'avant le dernier départ. */
export function finDeJourneeLe(stop) {
  if (!etatJournee(stop)) return null
  if (estServi(stop)) return stop.journee_terminee_le ?? journeeTermineeIci(stop)?.fin ?? null
  const { retour_depot_le: retour, depart_depot_le: depart } = stop
  const perime = !retour || (depart && new Date(depart) > new Date(retour))
  return (perime ? journeeTermineeIci(stop)?.fin : null) ?? retour ?? null
}
