import { useSelector } from 'react-redux'
import { useHasPermission, useHasRole } from '../../hooks/useHasPermission'

/* ADRG23/ADRG89 — un geste GED n'est offert qu'avec le code que sa route exige
   (`HasPermissionOrLegacy` : un compte hérité sans rôle fin suit son palier). */
export function useDroitGed(code) {
  const droit = useHasPermission(code)
  const palier = useHasRole(['admin', 'responsable'])
  const roleNom = useSelector((s) => s.auth.role_nom)
  return droit || (palier && !roleNom)
}

/* DT-40 (D-PP-20) — un lien qui sort de la société part d'un responsable ou de
   la direction ; les autres ajoutent des fichiers, sans rien envoyer. */
export function usePeutEnvoyerUnLien() {
  const gerer = useDroitGed('ged_gerer')
  const palier = useHasRole(['admin', 'responsable'])
  return gerer && palier
}

/* Couper un lien : la personne qui l'a créé, un responsable ou la direction. */
export function usePeutCouperUnLien() {
  const gerer = useDroitGed('ged_gerer')
  const responsable = usePeutEnvoyerUnLien()
  const moi = useSelector((s) => s.auth.user?.id)
  return (auteurId) => responsable || (gerer && moi != null && auteurId === moi)
}
