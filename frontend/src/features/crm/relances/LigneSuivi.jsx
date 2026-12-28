import { useState } from 'react'
import PastilleRetard from '../signes/PastilleRetard'
import SigneEtat from '../signes/SigneEtat'
import RondPersonne from '../signes/RondPersonne'
import { heureDue, heureTraite, lireBrouillon } from './brouillonTouche'
import RelanceEtapeRow from './RelanceEtapeRow'

/* L5S-138 — la ligne de la file : le nom, l'heure promise ou le retard, la phrase du serveur.
   Sous elle s'ouvrent les panneaux de `RelanceEtapeRow`, avec les mêmes gestionnaires. */

// Un seul signal de retard par ligne. Rien n'est calculé ici : `jours_retard` est servi ou absent.
function Quand({ etape }) {
  if (etape.statut && etape.statut !== 'a_faire') {
    const a = heureTraite(etape.traite_le)
    return (
      <span className="cs-ligne__quand">
        {[etape.statut_libelle, a && `à ${a}`, etape.traite_par_nom].filter(Boolean).join(' ')}
      </span>
    )
  }
  if (etape.overdue) {
    return (
      <span className="cs-ligne__quand">
        {Number.isInteger(etape.jours_retard) && etape.jours_retard >= 1
          ? <PastilleRetard jours={etape.jours_retard} />
          : <SigneEtat etat="regler">En retard</SigneEtat>}
      </span>
    )
  }
  if (etape.rappel_convenu_le) {
    const h = heureTraite(etape.due_at)
    return <span className="cs-ligne__quand">{h ? <>promis au client, <bdi dir="ltr">{h}</bdi></> : 'promis au client'}</span>
  }
  const h = heureDue(etape)
  return h ? <span className="cs-ligne__quand"><bdi dir="ltr">{h}</bdi></span> : null
}

export default function LigneSuivi(props) {
  const { etape, whatsappExemple = false, readOnly = false } = props
  // CAD80 — un brouillon laissé rouvre la ligne avec sa saisie.
  const [ouvert, setOuvert] = useState(
    () => whatsappExemple || (!readOnly && Boolean(lireBrouillon(etape.id))),
  )
  return (
    <li className="cs-ligne" data-testid="relance-etape-row" data-ligne={etape.id}>
      <div className="cs-ligne__rang">
        <span className="cs-ligne__rond"><RondPersonne nom={etape.lead_nom} decoratif /></span>
        <div className="cs-ligne__texte">
          <div className="cs-ligne__tete">
            <bdi className="cs-ligne__nom">{etape.lead_nom}</bdi>
            <Quand etape={etape} />
          </div>
          <button type="button" className="cs-ligne__phrase" aria-expanded={ouvert} onClick={() => setOuvert((v) => !v)}>
            {etape.libelle}
          </button>
        </div>
      </div>
      {ouvert && (
        <ul className="cs-ligne__dessous" data-dessous>
          <RelanceEtapeRow {...props} compact />
        </ul>
      )}
    </li>
  )
}
