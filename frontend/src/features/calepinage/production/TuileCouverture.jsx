import { formatPercent } from '../../../lib/format'
import { Stat } from '../../../ui'
import { partServie, raisonPartAbsente } from './chiffresServis'

/* ACAL709 — « De la consommation » : la part de la consommation couverte par
   le solaire (`chiffresServis.js::partServie`, règle COUV-AUTO : autoconsommé
   ÷ consommation). Valeur SERVIE, jamais recalculée ; fraction × 100 pour le
   pourcentage seulement. `null` ⇒ « non calculée » + motif servi, jamais 0. */

/* R104-3 — le motif est celui de `raisonPartAbsente` : il suit le verdict de la simulation (`resultat`). */
export default function TuileCouverture({ autoconsommation, resultat = null }) {
  const taux = partServie(autoconsommation)
  const connu = taux !== null
  const batterie = connu && autoconsommation?.energie?.apres_batterie === true
  let hint = connu ? 'Part de la consommation couverte par le solaire' : raisonPartAbsente(resultat ?? { autoconsommation })
  if (batterie) hint += ' (batterie comprise)'
  return (
    <div data-testid="acal709-couverture">
      <Stat
        label="De la consommation"
        value={connu ? formatPercent(taux * 100, { decimals: 0 }) : 'non calculée'}
        hint={hint}
      />
    </div>
  )
}
