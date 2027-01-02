// L5F-247 — la page des leads ouverte par son adresse : sa première page part au démarrage de
// l'application, avant la session, le menu et les compteurs. Même calcul que l'écran
// (`etatDOuverture`) : s'il finit par demander autre chose, cette lecture est ignorée.
import { archivedParam } from '../../../features/crm/stages'
import { amorcerLeads, avecOrdre, ordreDeLecture } from '../../../features/crm/store/premiereLecture'
import { etatDOuverture } from './urlFilters'

export function lireLeadsAuDemarrage({ pathname, search } = window.location) {
  if (!/^\/crm\/leads\/?$/.test(pathname)) return
  // Même seuil que `useIsMobile` ; LeadsPage décide de la vue d'ouverture avec lui.
  const telephone = window.matchMedia?.('(max-width: 767px)').matches ?? false
  const { view, filters } = etatDOuverture(new URLSearchParams(search), telephone)
  amorcerLeads(avecOrdre(archivedParam(filters.archived), ordreDeLecture(view, filters.tri)))
  // Le code de l'écran aussi, sans attendre la session ; un échec se redit à l'ouverture de la route.
  import('./LeadsPage').catch(() => {})
}
