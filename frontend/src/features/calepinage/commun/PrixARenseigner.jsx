import { Link } from 'react-router-dom'
import { useHasPermission, useIsAdmin, useIsAdminOrResponsable } from '../../../hooks/useHasPermission'
import { ROUTE_PARAMETRES_PRESTATIONS_CI } from '../../stock/catalogue'
import { phrasePrixARenseigner } from './prixARenseigner.helpers'

/* Lot 73 (P87-1) — le refus « prix à renseigner » dit court : le compte, la liste servie (`prix_manquants`) repliée, et
   le lien vers le réglage pour qui a le droit de le modifier (mêmes droits que l'écriture des paramètres). */
export default function PrixARenseigner({ postes, testId, titre = true }) {
  const admin = useIsAdmin()
  const palier = useIsAdminOrResponsable()
  const modifie = useHasPermission('parametres_modifier')
  return (
    <div className="cal-prix" data-testid={testId}>
      {titre && <p>{phrasePrixARenseigner(postes.length)}</p>}
      <details>
        <summary>Voir la liste</summary>
        <ul>{postes.map((poste) => <li key={poste}>{poste}</li>)}</ul>
      </details>
      {admin || (palier && modifie)
        ? <Link className="cal-pan-lien underline" to={ROUTE_PARAMETRES_PRESTATIONS_CI}>Les renseigner : Paramètres › Devis › Prestations commerce et industrie</Link>
        : <p>À régler par un administrateur.</p>}
    </div>
  )
}
