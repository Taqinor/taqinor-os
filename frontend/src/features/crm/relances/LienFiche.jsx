// L5S-158 — ouvrir la fiche : à côté de la file quand elle le permet ; sinon, et pour un nouvel onglet, la page Leads.
import { useContext } from 'react'
import { Link } from 'react-router-dom'
import { MarqueSuivi } from './marqueSuivi'

export default function LienFiche({ etape, children, ...reste }) {
  const ouvrirFiche = useContext(MarqueSuivi)?.ouvrirFiche
  const ouvrir = (e) => {
    if (!ouvrirFiche || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    ouvrirFiche(etape)
  }
  return <Link to={`/crm/leads?lead=${etape.lead}`} onClick={ouvrir} {...reste}>{children}</Link>
}
