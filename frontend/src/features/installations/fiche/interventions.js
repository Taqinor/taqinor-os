import { todayLocalIso } from '../../../lib/dateLocale'
import { interventionEtatLabel, interventionStatusLabel } from '../statuses'
import { dateLongue } from './dates'

/* Nommer une intervention sans ambiguïté : son type, sa date, son état. Un
   chantier porte souvent plusieurs poses ; « Pose » seul a fait annuler la
   mauvaise. Tout vient des valeurs servies. */
export const etatIntervention = (iv) => (iv?.annulee ? 'Annulée'
  : iv?.rentree_au_depot ? interventionEtatLabel(iv)
  : iv?.statut_display ?? (iv?.statut ? interventionStatusLabel(iv.statut) : 'à renseigner'))

export function nommerIntervention(iv) {
  const type = iv?.type_intervention_display ?? iv?.type_intervention ?? 'Intervention'
  const jour = iv?.date_realisee || iv?.date_prevue
  const quand = dateLongue(jour) ? `du ${dateLongue(jour)} ${jour.slice(0, 4)}` : 'sans date'
  return `${type} ${quand}, état « ${etatIntervention(iv)} »`
}

export const poseAVenir = (iv) => iv?.type_intervention === 'pose' && !iv.annulee && !iv.date_realisee
  && !['terminee', 'validee'].includes(iv.statut) && Boolean(iv.date_prevue) && iv.date_prevue >= todayLocalIso()

/* Pour le dialogue d'annulation, qui dit « <type> — elle quittera le planning » : le
   type y devient l'intervention nommée, précédée d'un avertissement si c'est une pose à venir. */
export const pourAnnulation = (iv) => iv && ({
  ...iv,
  type_intervention_display: `${poseAVenir(iv) ? 'Attention, cette pose est encore à venir : ' : ''}${nommerIntervention(iv)}`,
})

/* ACHT1503 — un collègue dans une liste de choix : le `nom` servi (contrat
   crm/assignable_users), jamais l'identifiant de connexion ; le repli neutre est celui du serveur. */
export const nomDuCollegue = (u) => u?.nom?.trim() || [u?.first_name, u?.last_name].filter(Boolean).join(' ').trim()
  || u?.email?.trim() || "un membre de l'équipe"
