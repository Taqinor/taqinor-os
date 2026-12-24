import { useContext, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import OfflineSyncIndicator from '../offline/OfflineSyncIndicator'
import { ContexteCoque } from './contexteCoque'
import { dateLongue } from '../fiche/dates'
import { todayLocalIso } from '../../../lib/dateLocale'

/* L5 coque-cadre — en-tête du module (maquettes Main/Chantiers/Matériel/Planning),
   posé UNE fois par la coque quand une vue du rail remplit la fenêtre (`plein:
   'bureau'`). ACHT1525 — comme la maquette, aucune icône de grille ici : la sortie
   vers le reste de l'ERP (`/apps`) est la première ligne de « Plus », dans le rail.
   La recherche est celle de l'écran (portail dans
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
}

const majuscule = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)

export default function EnteteModule({ chemin, poserEmplacement, poserActions }) {
  const date = majuscule(dateLongue(todayLocalIso()))
  return (
    <header className="ch-entete" data-testid="ch-entete-module">
      <span className="ch-entete__titre">{TITRES[chemin] ?? 'Chantiers'}</span>
      {date && <span className="ch-entete__date">{date}</span>}
      <span className="ch-entete__espace" />
      <div className="ch-entete__outils" ref={poserEmplacement} />
      {/* ACHT1525 — la maquette a ici le bouton « Nouveau chantier », non affiché (D-CHL5-12) :
          sa place reste réservée, la recherche garde donc la position de la maquette. */}
      <div className="ch-entete__reserve">
        <div className="ch-entete__actions" ref={poserActions} />
        <OfflineSyncIndicator />
      </div>
    </header>
  )
}

/* Ce que l'écran pose dans l'en-tête du module (sa recherche). Hors plein cadre :
   rien, l'écran garde ses propres outils. */
export function DansEnteteModule({ children }) {
  const cible = useContext(ContexteCoque)?.emplacementRecherche
  return cible ? createPortal(children, cible) : null
}

/* Un geste propre à l'écran (« Autres vues » du Planning) : à la place du bouton de la
   maquette, à droite. La recherche ne bouge donc pas d'un écran à l'autre. */
export function ActionEnteteModule({ children }) {
  const cible = useContext(ContexteCoque)?.emplacementActions
  return cible ? createPortal(children, cible) : null
}

/* « Tout est à jour · 08:41 » de la maquette : `heure` = celle de la dernière lecture
   réussie de l'écran. Pas encore connue : rien n'est écrit, la place reste tenue. */
export function AJourModule({ heure }) {
  return (
    <span className="ch-entete__ajour">
      {heure ? (<>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M20 6L9 17l-5-5" /></svg>
        {`Tout est à jour · ${heure}`}
      </>) : null}
    </span>
  )
}

const Loupe = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" focusable="false">
    <circle cx="11" cy="11" r="6.5" /><path d="M16 16l4 4" />
  </svg>
)

/* Même champ, pour l'écran qui n'a pas de filtre à lui (Aujourd'hui) : il ouvre la
   recherche de tout l'ERP, que Ctrl K ouvre aussi. */
export function BoutonRechercheModule({ libelle, texte, onOuvrir }) {
  return (
    <button type="button" className="ch-entete__champ ch-entete__champ--bouton" onClick={onOuvrir} aria-label={libelle} aria-keyshortcuts="Control+K">
      <Loupe />
      <span className="ch-entete__texte">{texte}</span>
      <kbd className="ch-entete__touche">Ctrl K</kbd>
    </button>
  )
}

/* Champ de recherche de l'en-tête (maquette : 380 px, loupe, pastille « Ctrl K »).
   Contrôlé par l'écran. ACHT1525 — la pastille dit vrai : Ctrl K (ou ⌘ K) pose le
   curseur dans CE champ. Si le curseur y est déjà, le raccourci est laissé à la
   recherche de tout l'ERP (CommandPalette), qui reste donc à deux frappes. */
export function ChampRechercheModule({ valeur, onChange, libelle, placeholder }) {
  const champ = useRef(null)
  useEffect(() => {
    const surTouche = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || (e.key !== 'k' && e.key !== 'K')) return
      const cible = champ.current
      if (!cible || document.activeElement === cible) return
      e.preventDefault()
      e.stopPropagation()
      cible.focus()
      cible.select?.()
    }
    // Phase de capture : avant l'écouteur de la recherche de tout l'ERP (fenêtre, phase de remontée).
    window.addEventListener('keydown', surTouche, true)
    return () => window.removeEventListener('keydown', surTouche, true)
  }, [])
  return (
    <label className="ch-entete__champ">
      <Loupe />
      <input ref={champ} type="search" aria-label={libelle} aria-keyshortcuts="Control+K" placeholder={placeholder} value={valeur ?? ''} onChange={(e) => onChange(e.target.value)} />
      <kbd className="ch-entete__touche" aria-hidden="true">Ctrl K</kbd>
    </label>
  )
}
