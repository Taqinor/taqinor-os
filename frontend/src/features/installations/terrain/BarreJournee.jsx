import { useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { LayoutGrid, MoreHorizontal, Sun } from 'lucide-react'
import { useActiveApp, HOME_MENU_PATH } from '../../../lib/apps/ActiveAppContext'
import { VoletSurPlace } from '../InterventionFieldExecution'

/* fin-tel (TelJournee, cadre) — barre du bas de la maquette TelJournee.dc.html :
   « Ma journée / Mes chantiers / Plus », montée par l'écran sur téléphone (la
   barre d'onglets de l'ERP et la barre du haut y sont masquées). Une entrée
   n'apparaît que si sa destination EXISTE pour ce profil (mêmes entrées de
   navigation que l'ERP, `useActiveApp`) : sans « Chantiers » dans ses écrans,
   « Mes chantiers » n'est pas rendu. « Plus » liste TOUS les autres écrans de
   l'app et la sortie vers toutes les apps : rien n'est retiré.
   ACHT1342 — pictos de la maquette (soleil, colonnes), l'onglet courant porte
   sa pastille navy ; `actions` = gestes de l'écran rangés en tête de « Plus »
   (« Fin de journée », absent de la maquette, y reste joignable).
   ACHT1341 (lot 3, écart 1) — une action porte `to` (lien) OU `onClick` (geste
   fait sur l'écran, ex. « Carte et liste du jour ») : la feuille se referme,
   puis l'écran agit. */
const JOURNEE = '/ma-journee'
const CHANTIERS = '/chantiers'
// Les trois colonnes libres de la maquette (la bibliothèque les met dans un carré).
const COLONNES = (
  <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
    <rect x="3.5" y="4.5" width="5" height="15" rx="1.5" /><rect x="10" y="4.5" width="5" height="10" rx="1.5" />
    <rect x="16.5" y="4.5" width="4" height="7" rx="1.5" />
  </svg>)

export default function BarreJournee({ actions = [] }) {
  const app = useActiveApp()
  const { pathname } = useLocation()
  const [plus, setPlus] = useState(false)
  const items = app?.items ?? []
  const chantiers = items.some((i) => i.to === CHANTIERS)
  const autres = items.filter((i) => i.to !== JOURNEE && !(chantiers && i.to === CHANTIERS))
  // Un écran rangé sous « Plus » (Matériel…) allume « Plus » : on sait toujours où l'on est.
  const dansPlus = autres.some((i) => i.to === pathname)
  const onglet = ({ isActive }) => `ch-barre__onglet${isActive ? ' is-actif' : ''}`
  const picto = (icone) => <span className="ch-barre__pastille" aria-hidden="true">{icone}</span>
  return (
    <>
      <nav className="ch-barre" aria-label="Navigation du téléphone">
        <NavLink to={JOURNEE} end className={onglet}>
          {picto(<Sun className="size-5" />)}<span>Ma journée</span>
        </NavLink>
        {chantiers && (
          <NavLink to={CHANTIERS} end className={onglet}>
            {picto(COLONNES)}<span>Mes chantiers</span>
          </NavLink>)}
        <button type="button" className={onglet({ isActive: dansPlus })} aria-haspopup="dialog" onClick={() => setPlus(true)}>
          {picto(<MoreHorizontal className="size-5" />)}<span>Plus</span>
        </button>
      </nav>
      <VoletSurPlace titre="Plus" ouvert={plus} onFermer={() => setPlus(false)}
        description={app?.label ? `Les autres écrans de ${app.label}.` : 'Les autres écrans.'}>
        <ul className="ch-barre__plus">
          {[...actions, ...autres].map((i) => (
            <li key={i.to ?? i.label}>
              {i.to ? (
                <Link to={i.to} onClick={() => setPlus(false)}>
                  <span className="ch-barre__picto" aria-hidden="true">{i.icon}</span>{i.label}
                </Link>
              ) : (
                <button type="button" onClick={() => { setPlus(false); i.onClick() }}>
                  <span className="ch-barre__picto" aria-hidden="true">{i.icon}</span>{i.label}
                </button>)}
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
