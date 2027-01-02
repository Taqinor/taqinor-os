// L5S-158 — ouvrir la fiche : à côté de la file quand elle le permet ; sinon, et pour un nouvel onglet, la page Leads.
import { useContext } from 'react'
import { Link } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { MarqueSuivi } from './marqueSuivi'

export default function LienFiche({ etape, children, ...reste }) {
  const { ouvrirFiche, enOuverture } = useContext(MarqueSuivi) ?? {}
  // F8 — signe posé dès le toucher, tant que la fiche n'est pas à l'écran.
  const occupe = enOuverture != null && enOuverture === etape.lead
  const ouvrir = (e) => {
    if (!ouvrirFiche || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    ouvrirFiche(etape)
  }
  return (
    <Link to={`/crm/leads?lead=${etape.lead}`} onClick={ouvrir} aria-busy={occupe || undefined} {...reste}>
      {children}
      {occupe && <Loader2 className="ml-1 inline-block h-4 w-4 shrink-0 animate-spin align-text-bottom" aria-hidden="true" />}
    </Link>
  )
}
