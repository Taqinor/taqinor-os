import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { CalendarClock, HardHat, LayoutGrid, MoreHorizontal } from 'lucide-react'
import { useActiveApp, HOME_MENU_PATH } from '../../../lib/apps/ActiveAppContext'
import { VoletSurPlace } from '../InterventionFieldExecution'

/* fin-tel (TelJournee, cadre) — barre du bas de la maquette TelJournee.dc.html :
   « Ma journée / Mes chantiers / Plus », montée par l'écran sur téléphone (la
   barre d'onglets de l'ERP et la barre du haut y sont masquées). Une entrée
   n'apparaît que si sa destination EXISTE pour ce profil (mêmes entrées de
   navigation que l'ERP, `useActiveApp`) : sans « Chantiers » dans ses écrans,
   « Mes chantiers » n'est pas rendu. « Plus » liste TOUS les autres écrans de
   l'app et la sortie vers toutes les apps : rien n'est retiré. */
const JOURNEE = '/ma-journee'
const CHANTIERS = '/chantiers'

export default function BarreJournee() {
  const app = useActiveApp()
  const [plus, setPlus] = useState(false)
  const items = app?.items ?? []
  const chantiers = items.some((i) => i.to === CHANTIERS)
  const autres = items.filter((i) => i.to !== JOURNEE && !(chantiers && i.to === CHANTIERS))
  const onglet = ({ isActive }) => `ch-barre__onglet${isActive ? ' is-actif' : ''}`
  return (
    <>
      <nav className="ch-barre" aria-label="Navigation du téléphone">
        <NavLink to={JOURNEE} end className={onglet}>
          <CalendarClock className="size-6" aria-hidden="true" /><span>Ma journée</span>
        </NavLink>
        {chantiers && (
          <NavLink to={CHANTIERS} end className={onglet}>
            <HardHat className="size-6" aria-hidden="true" /><span>Mes chantiers</span>
          </NavLink>)}
        <button type="button" className="ch-barre__onglet" aria-haspopup="dialog" onClick={() => setPlus(true)}>
          <MoreHorizontal className="size-6" aria-hidden="true" /><span>Plus</span>
        </button>
      </nav>
      <VoletSurPlace titre="Plus" ouvert={plus} onFermer={() => setPlus(false)}
        description={app?.label ? `Les autres écrans de ${app.label}.` : 'Les autres écrans.'}>
        <ul className="ch-barre__plus">
          {autres.map((i) => (
            <li key={i.to}>
              <Link to={i.to} onClick={() => setPlus(false)}>
                <span className="ch-barre__picto" aria-hidden="true">{i.icon}</span>{i.label}
              </Link>
            </li>))}
          <li>
            <Link to={HOME_MENU_PATH} onClick={() => setPlus(false)}>
              <span className="ch-barre__picto" aria-hidden="true"><LayoutGrid className="size-5" /></span>Toutes les apps
            </Link>
          </li>
        </ul>
      </VoletSurPlace>
    </>
  )
}
