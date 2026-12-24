import { useSelector } from 'react-redux'
import { estAutoriseEntree } from '../../../router/moduleGating'
import { LECTURE_CHANTIERS } from '../gardesLecture'

/* « Ouvrir le planning » depuis la fiche : il faut le droit d'ouvrir l'écran (la garde
   de SA route) ET pouvoir y agir sur ce chantier (`peut_modifier` servi). Le
   Technicien n'y planifie rien : le lien le menait à un écran sans issue. */
export default function usePeutOuvrirPlanning(installation) {
  const role = useSelector((s) => s.auth?.role) || 'normal'
  const permissions = useSelector((s) => s.auth?.permissions)
  const roleNom = useSelector((s) => s.auth?.role_nom)
  return installation?.peut_modifier !== false && estAutoriseEntree(LECTURE_CHANTIERS, role, permissions, roleNom)
}
