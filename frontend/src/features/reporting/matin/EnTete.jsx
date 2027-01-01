// L5 lot 7 — en-tête commun : titre, période unique, comparaison, dates écrites.
import { Link } from 'react-router-dom'
import { PageHeader } from '../../../ui/PageHeader'
import SelecteurPeriode from '../socle/SelecteurPeriode'
import { aJour, intervalle, majuscule } from './format'

const COMPARAISONS = [
  ['avant', "Comparer : période d'avant"],
  ['an', 'Comparer : an dernier'],
  ['aucun', 'Sans comparaison'],
]

export default function EnTete({ titre, reglages, donnees, ancien, complement, children }) {
  const { periode, changer, comparer, changerComparaison } = reglages
  return (
    <PageHeader title={titre} headingAs="h1" headingClassName="text-2xl" className="mb-4"
      actions={(
        <>
          {children}
          <SelecteurPeriode avecLibre periode={periode} onChange={changer} affichee={donnees?.periode} />
          <select aria-label="Comparaison" value={comparer} onChange={(e) => changerComparaison(e.target.value)}
            className="min-h-9 rounded-md border border-border bg-background px-2 text-sm text-foreground">
            {COMPARAISONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </>
      )}>
      <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-sm text-muted-foreground" role="status">
          {donnees?.periode && (
            <>
              <strong className="text-foreground">{majuscule(intervalle(donnees.periode, { annee: true }))}</strong>
              {donnees.comparaison && `, comparé ${intervalle(donnees.comparaison, { annee: true }).replace(/^le /, 'au ')}`}
              {complement ? `. ${complement}` : ''}
            </>
          )}
        </p>
        <p className="flex gap-4 text-xs text-muted-foreground">
          <span>{aJour(donnees?.calcule_le)}</span>
          {ancien && <Link to={ancien} className="inline-flex min-h-6 items-center text-foreground underline underline-offset-4">Ancien écran</Link>}
        </p>
      </div>
    </PageHeader>
  )
}
