import { todayLocalIso } from '../../../lib/dateLocale'
import { dateCourte } from './dates'

/* Un message envoyé au client, dans le fil servi : son genre, ou à défaut son
   détail, qui commence par le canal (« WhatsApp · lu, pas encore de réponse »). */
export const estMessageClient = (e) => e?.genre === 'message_client' || /^whatsapp(?!\p{L})/iu.test(e?.detail ?? '')

const SANS_CONFIRMATION = /Pose du [^:]+ : le client n['’]a pas encore confirmé\./

/* Maquette Fiche : « Il n'a pas encore répondu au message du 16. ». Dit seulement
   quand le serveur dit la pose non confirmée ET que le fil porte un message au
   client ; sinon la phrase servie reste. Un autre mois que le mois courant est nommé. */
export function detailAvecMessage(detail, fil) {
  if (typeof detail !== 'string' || !SANS_CONFIRMATION.test(detail)) return detail
  const jour = (fil?.entrees ?? []).filter(estMessageClient).map((e) => String(e.date_heure ?? '').slice(0, 10)).sort().at(-1)
  const court = dateCourte(jour)
  if (!court) return detail
  const dit = jour.slice(0, 7) === todayLocalIso().slice(0, 7) ? court.split(' ')[0] : court
  return detail.replace(SANS_CONFIRMATION, `Il n'a pas encore répondu au message du ${dit}${dit.endsWith('.') ? '' : '.'}`)
}
