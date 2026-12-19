import { Link } from 'react-router-dom'
import { dateLongue } from '../fiche/dates'
import { todayLocalIso } from '../../../lib/dateLocale'

/* L5 coque-cadre — en-tête du module (maquettes Main/Chantiers/Matériel/Planning),
   posé UNE fois par la coque quand une vue du rail remplit la fenêtre (`plein:
   'bureau'`). Le retour au reste de l'ERP reste à un geste : le premier bouton
   mène à la grille des applications (`/apps`, même cible que « Toutes les apps »
   de la barre latérale). */

// Le titre est celui du module sur ses deux vues d'entrée (maquettes Main et
// Chantiers), celui de la vue ailleurs.
const TITRES = {
  '/chantiers/aujourdhui': 'Chantiers',
  '/chantiers': 'Chantiers',
  '/planification': 'Planning',
  '/chantiers/materiel': 'Matériel',
  '/parc': 'Parc posé',
}

const majuscule = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)

export default function EnteteModule({ chemin }) {
  const date = majuscule(dateLongue(todayLocalIso()))
  return (
    <header className="ch-entete">
      <Link to="/apps" className="ch-entete__apps" aria-label="Toutes les applications" title="Toutes les applications">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" focusable="false">
          <rect x="4" y="4" width="6" height="6" rx="1.5" /><rect x="14" y="4" width="6" height="6" rx="1.5" />
          <rect x="4" y="14" width="6" height="6" rx="1.5" /><rect x="14" y="14" width="6" height="6" rx="1.5" />
        </svg>
      </Link>
      <span className="ch-entete__titre">{TITRES[chemin] ?? 'Chantiers'}</span>
      {date && <span className="ch-entete__date">{date}</span>}
      <span className="ch-entete__espace" />
    </header>
  )
}
