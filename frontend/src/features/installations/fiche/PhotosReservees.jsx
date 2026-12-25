import { useSelector } from 'react-redux'
import { peutLireInterventions } from '../../../hooks/useHasPermission'

/* P46-05 — les pièces d'un chantier se lisent avec un code du module Chantiers (serveur :
   `records.serializers.module_refuse`). Un profil qui n'en porte aucun (Admin Ventes, Commercial) lit la fiche mais
   recevait un refus sec : on lui dit à qui demander, sans appeler la route. Tant que
   le profil n'est pas connu, l'écran habituel reste. */
export default function PhotosReservees({ children }) {
  const auth = useSelector((s) => s.auth)
  if (peutLireInterventions({ ...auth, user: { portee: 'interne' } })) return children
  return (
    <p className="text-sm text-muted-foreground">
      Les photos du chantier sont réservées à l’équipe du chantier et au Directeur : demandez-les au responsable du chantier.
    </p>
  )
}
