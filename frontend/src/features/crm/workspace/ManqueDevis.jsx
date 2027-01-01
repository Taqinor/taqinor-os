// L5F-227 — « Il manque pour finir le devis : … », juste au-dessus de l'énergie.
// La liste vient de `manquantsDevis` (missingFields.js), les libellés sont ceux
// du serveur ; un clic met le curseur dans le champ.
import { Fragment } from 'react'
import { manquantsDevis, missingFieldTarget, missingChampPourLead } from './missingFields'
import { getField } from './draftCore'
import { jumpToField } from './jumpToField'

export default function ManqueDevis({ state }) {
  const manquants = manquantsDevis(state)
  if (manquants.length === 0) return null
  const aller = (champ) => {
    const cible = missingFieldTarget(missingChampPourLead(champ, state), getField(state, 'type_installation'))
    if (cible) jumpToField(cible)
  }
  return (
    <p className="lw-energie__manque" data-testid="lw-manque-devis">
      {'Il manque pour finir le devis : '}
      {manquants.map(({ champ, label }, i) => (
        <Fragment key={champ}>
          {i > 0 && ', '}
          <button type="button" className="lw-energie__lien" onClick={() => aller(champ)}>{label}</button>
        </Fragment>
      ))}
    </p>
  )
}
