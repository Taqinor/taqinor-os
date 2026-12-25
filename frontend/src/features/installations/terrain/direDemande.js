import { formatNumber } from '../../../lib/format'

/* La demande de matériel envoyée, dite de la même façon au moment de l'envoi et à la
   relecture de l'arrêt (`demande_materiel` de Ma journée). `null` sans demande. */
export function direDemande(demande) {
  if (!demande) return null
  const n = demande.autres > 0 ? demande.autres : 0
  const reste = n ? ` et ${n} autre${n > 1 ? 's' : ''} article${n > 1 ? 's' : ''}` : ''
  return `Demande de matériel envoyée : ${formatNumber(demande.quantite, { maxDecimals: 2 })} × ${demande.designation}${reste}`
}
