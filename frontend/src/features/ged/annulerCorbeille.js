import gedApi from '../../api/gedApi'
import { toast } from '../../ui'
import { toastSiMuet } from './listesGed'

/* DT-05 — la mise à la corbeille part d'un seul clic : le message qui la
   confirme offre « Annuler », assez longtemps pour s'en servir. */
export const DUREE_ANNULER_MS = 10000

export function annoncerCorbeille(ids, message, recharger) {
  const annuler = async () => {
    const retours = await Promise.allSettled(ids.map((id) => gedApi.restaurerCorbeille(id)))
    const echecs = retours.filter((r) => r.status === 'rejected')
    if (echecs.length) toastSiMuet(echecs[0].reason, 'Restauration impossible.')
    else toast.success(ids.length > 1 ? 'Documents remis à leur place.' : 'Document remis à sa place.')
    recharger()
  }
  toast.success(message, {
    duration: DUREE_ANNULER_MS, action: { label: 'Annuler', onClick: annuler },
  })
}
