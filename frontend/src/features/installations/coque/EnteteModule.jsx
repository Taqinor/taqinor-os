import { useContext } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import OfflineSyncIndicator from '../offline/OfflineSyncIndicator'
import { ContexteCoque } from './contexteCoque'
import { dateLongue } from '../fiche/dates'
import { todayLocalIso } from '../../../lib/dateLocale'

/* L5 coque-cadre — en-tête du module (maquettes Main/Chantiers/Matériel/Planning),
   posé UNE fois par la coque quand une vue du rail remplit la fenêtre (`plein:
   'bureau'`). Le retour au reste de l'ERP reste à un geste : le premier bouton
   mène à la grille des applications (`/apps`, même cible que « Toutes les apps »
   de la barre latérale). La recherche est celle de l'écran (portail dans
   l'emplacement) ; l'état de synchronisation est `OfflineSyncIndicator`, muet
   quand tout est à jour. Aucun bouton « Nouveau chantier » : pas de création
   sans devis servie (D8 du contrat de sortie, à confirmer). */

// Le titre est celui du module sur ses deux vues d'entrée (maquettes Main et
// Chantiers), celui de la vue ailleurs.
const TITRES = {
  '/chantiers/aujourdhui': 'Chantiers',
  '/chantiers': 'Chantiers',
  '/planification': 'Planning',
  '/chantiers/materiel': 'Matériel',
  '/parc': 'Parc posé',
  '/chantiers/demandes-achat': "Demandes d'achat",
}

const majuscule = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)

export default function EnteteModule({ chemin, poserEmplacement }) {
  const date = majuscule(dateLongue(todayLocalIso()))
  return (
    <header className="ch-entete" data-testid="ch-entete-module">
      <Link to="/apps" className="ch-entete__apps" aria-label="Toutes les applications" title="Toutes les applications">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" focusable="false">
          <rect x="4" y="4" width="6" height="6" rx="1.5" /><rect x="14" y="4" width="6" height="6" rx="1.5" />
          <rect x="4" y="14" width="6" height="6" rx="1.5" /><rect x="14" y="14" width="6" height="6" rx="1.5" />
        </svg>
      </Link>
      <span className="ch-entete__titre">{TITRES[chemin] ?? 'Chantiers'}</span>
      {date && <span className="ch-entete__date">{date}</span>}
      <span className="ch-entete__espace" />
      <div className="ch-entete__outils" ref={poserEmplacement} />
      <OfflineSyncIndicator />
    </header>
  )
}

/* Ce que l'écran pose dans l'en-tête du module (sa recherche). Hors plein cadre :
   rien, l'écran garde ses propres outils. */
export function DansEnteteModule({ children }) {
  const cible = useContext(ContexteCoque)?.emplacementRecherche
  return cible ? createPortal(children, cible) : null
}

/* Champ de recherche de l'en-tête (maquette : 380 px, loupe). Contrôlé par l'écran. */
export function ChampRechercheModule({ valeur, onChange, libelle, placeholder }) {
  return (
    <label className="ch-entete__champ">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" focusable="false">
        <circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" />
      </svg>
      <input type="search" aria-label={libelle} placeholder={placeholder} value={valeur ?? ''} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}
