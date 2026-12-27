import { useContext, useEffect } from 'react'
import { createPortal } from 'react-dom'
import RechercheStock from './RechercheStock'
import { useLocation } from 'react-router-dom'
import { AttenteBureau } from '../commun/Pieces'
import { ContexteStock } from './contexteCoque'

/* Bandeau du bureau : titre de la vue, une phrase, la recherche de tout le stock, puis le geste de l'écran.
   La phrase et le geste sont ceux de l'écran (`SousTitre`, `ActionBandeau`), posés par portail. */
export default function Bandeau({ titre, principal, poserSousTitre, poserAction }) {
  // Un écran d'avant porte déjà son titre de page : le bandeau n'en pose pas un second.
  const { pathname } = useLocation()
  const Titre = principal ? 'h1' : 'span'
  return (
    <header className="st-bandeau" data-testid="st-bandeau">
      <Titre className="st-bandeau__titre">{titre}</Titre>
      <div className="st-bandeau__sous" ref={poserSousTitre} />
      <span className="st-bandeau__espace" />
      {/* « Réception » porte déjà son état d'envoi. */}
      {pathname === '/stock/recevoir' ? null : <AttenteBureau />}
      <RechercheStock />
      <div className="st-bandeau__action" ref={poserAction} />
    </header>
  )
}

export function SousTitre({ children }) {
  const cible = useContext(ContexteStock)?.placeSousTitre
  return cible ? createPortal(children, cible) : null
}

export function ActionBandeau({ children }) {
  const cible = useContext(ContexteStock)?.placeAction
  return cible ? createPortal(children, cible) : null
}

/* Un écran dont le titre n'est pas celui de sa vue (fiche d'un article, réception…). */
export function TitreBandeau({ children }) {
  const poser = useContext(ContexteStock)?.poserTitre
  useEffect(() => {
    poser?.(children)
    return () => poser?.(null)
  }, [poser, children])
  return null
}
