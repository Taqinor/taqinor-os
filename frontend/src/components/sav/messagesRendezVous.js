// D18 — quel message un changement de date de rendez-vous appelle-t-il ?
// Rien pour une date passée (visite notée après coup) ni si rien ne change.
import { todayLocalIso } from '../../lib/dateLocale'

export function messageRdv(ticket, avant, apres, aujourdhui = todayLocalIso()) {
  const ancienne = avant || null
  const nouvelle = apres || null
  if (ancienne === nouvelle) return null
  if ((nouvelle ?? ancienne) < aujourdhui) return null
  let cas = 'rdv_annule'
  if (nouvelle) cas = ancienne ? 'rdv_deplace' : 'rdv_pose'
  return { id: ticket.id, reference: ticket.reference, cas, ancienne, nouvelle }
}

/* En lot : seuls les tickets sans échec ont changé de date (ou été annulés). */
export function messagesDuLot(lignes, operations, echecs) {
  const refuses = new Set(echecs.map((e) => String(e.id)))
  const changes = lignes.filter((l) => !refuses.has(String(l.id)))
  return operations.flatMap(([operation, extra]) => {
    if (operation !== 'date_tournee' && operation !== 'annuler') return []
    const apres = operation === 'annuler' ? null : extra.date_tournee
    return changes.map((l) => messageRdv(l, l.date_tournee, apres)).filter(Boolean)
  })
}
