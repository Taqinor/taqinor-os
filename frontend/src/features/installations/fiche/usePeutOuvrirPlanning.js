import { useSelector } from 'react-redux'
import { estAutoriseEntree } from '../../../router/moduleGating'
import useDroitMetier from '../../sav/useDroitMetier'
import { LECTURE_CHANTIERS } from '../gardesLecture'

/* « Ouvrir le planning » depuis la fiche : il faut le droit d'ouvrir l'écran (la garde
   de SA route) ET pouvoir y agir (`peut_modifier` servi, codes d'écriture
   que le planning exige). Le Technicien et l'Admin Ventes n'y placent rien : le lien les
   menait à un écran sans issue ; la prochaine action dit alors qui s'en charge. */
export default function usePeutOuvrirPlanning(installation) {
  const role = useSelector((s) => s.auth?.role) || 'normal'
  const permissions = useSelector((s) => s.auth?.permissions)
  const roleNom = useSelector((s) => s.auth?.role_nom)
  const gerer = useDroitMetier('installation_gerer')
  const intervenir = useDroitMetier('intervention_gerer')
  return gerer && intervenir && installation?.peut_modifier !== false && estAutoriseEntree(LECTURE_CHANTIERS, role, permissions, roleNom)
}
