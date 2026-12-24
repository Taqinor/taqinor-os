// Nouveau fichier car : règle partagée par deux écrans qui s'importent déjà l'un l'autre
// (« Sur le toit » et « Fin de journée »).
import { INTERVENTION_STATUSES, interventionStatusRank } from '../statuses'

/* Rejeu P4-1 (défaut 8) — LA règle « la journée est-elle finie ? » d'un arrêt :
    - 'finie'  : intervention « Terminée », ou retour au dépôt noté un jour
      intermédiaire (jour N sur M, N < M : la pose reprend demain) ;
    - 'retour' : retour noté, mais l'intervention n'est pas « Terminée » (dernier
      jour, refus du serveur) : il reste des gestes à compléter ;
    - null     : la journée continue, ou a repris (départ du dépôt APRÈS le retour).
   `etatJournee` de MaJourneePage dit la même chose hors reprise : un test les compare. */
export function etatJournee(stop) {
  if (!stop) return null
  // Un statut absent ou inconnu a le rang le plus haut : il ne finit pas une journée.
  if (INTERVENTION_STATUSES.includes(stop.statut) && interventionStatusRank(stop.statut) >= interventionStatusRank('terminee')) return 'finie'
  if (!stop.retour_depot_le) return null
  if (stop.depart_depot_le && new Date(stop.depart_depot_le) > new Date(stop.retour_depot_le)) return null
  const jc = stop.jour_chantier
  return jc?.n > 0 && jc.n < jc.total ? 'finie' : 'retour'
}
