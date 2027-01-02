// Le menu des Paramètres à gauche d'un écran à adresse propre (journal,
// sauvegardes, export…) : on passe d'un réglage à l'autre sans revenir en arrière.
import { useLocation, useNavigate } from 'react-router-dom'
import SettingsSidebar from './SettingsSidebar'
import { useMenuReglages } from './menuReglages'

export default function CadreReglages({ children }) {
  const { groupes } = useMenuReglages()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  return (
    <div className="mx-auto flex max-w-[1280px] flex-col gap-2 p-6 max-md:p-4 md:flex-row md:items-start">
      <SettingsSidebar groups={groupes} activeTab={pathname}
        onSelect={cle => navigate(cle === 'accueil' ? '/parametres' : `/parametres?onglet=${cle}`)} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}
