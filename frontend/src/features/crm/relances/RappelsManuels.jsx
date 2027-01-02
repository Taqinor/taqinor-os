// D-SUIVI-24 — les fiches dont le seul retard est un rappel posé à la main : aucune étape, donc aucun geste d'étape et
// hors des comptes de la file ; la ligne ouvre la fiche.
import { Link } from 'react-router-dom'
import { jourCourt } from './datesSuivi'

export default function RappelsManuels({ rappels }) {
  if (!rappels?.length) return null
  return (
    <section className="cs-manuels" aria-label="Rappels posés à la main" data-testid="rappels-manuels">
      <h4 className="cs-groupe__titre">Rappels posés à la main <span className="cs-groupe__compte"><span aria-hidden="true">·</span> {rappels.length}</span></h4>
      <ul>
        {rappels.map((r) => (
          <li key={r.lead}>
            <Link to={`/crm/leads?lead=${r.lead}`} className="cs-manuels__fiche focus-ring">
              <bdi className="font-semibold">{r.lead_nom}</bdi>
              <span>En retard, rappel prévu {jourCourt(r.relance_date)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
