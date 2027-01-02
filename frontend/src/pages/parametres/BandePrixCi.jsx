// Paramètres › Devis › contrôle INTERNE du prix au kWc (CIQ106, QXG6(b)) :
// jamais imprimé au client, servi au vendeur seulement. Un bloc replié.
import { Input } from '../../ui'
import { Field } from './peComponents'
import Pli from './Pli'
import { sourceManquante, MSG_SOURCE, _rempli } from './peConstants'
import { aChange, useRefusDevis } from './plisDevis'

const MONTANTS_BANDE_CI = [['min_ht', 'Minimum HT / kWc'], ['max_ht', 'Maximum HT / kWc']]

function valeursBande({ min_ht: min, max_ht: max }) {
  if (_rempli(min) && _rempli(max)) return `De ${min} à ${max} DH HT par kWc`
  if (_rempli(min)) return `Au moins ${min} DH HT par kWc`
  if (_rempli(max)) return `Au plus ${max} DH HT par kWc`
  return 'Aucun contrôle'
}

/** `lu` : le formulaire tel qu'enregistré (`null` tant qu'il n'est pas lu). */
export default function BandePrixCi({ bande, lu, onChange, profileError }) {
  const refus = useRefusDevis(profileError)('bande_prix_kwc_ci')
  const sansSource = sourceManquante(bande, MONTANTS_BANDE_CI)
  return (
    <Pli titre="Contrôle interne du prix au kWc (commerce et industrie)"
         className="border-t border-border" valeurs={valeursBande(bande)}
         aEnregistrer={Boolean(lu) && aChange(lu.bande_prix_kwc_ci, bande)}
         ouvre={sansSource || Boolean(refus)} signal={profileError}>
      <p className="mb-2 text-[11px] text-muted-foreground">
        Jamais imprimé au client. Bande issue de trois offres réelles ;
        vide = aucun contrôle. Hors de cette bande, le vendeur voit une alerte
        interne sur le devis ; jamais montré au client.
      </p>
      <div className="pe-grid-2" data-testid="bande-prix-kwc-ci">
        {MONTANTS_BANDE_CI.map(([k, lbl]) => (
          <Field key={k} label={lbl} htmlFor={`pe-bande-ci-${k}`}>
            <Input id={`pe-bande-ci-${k}`} type="number" step="any"
                   value={bande[k] ?? ''}
                   onChange={e => onChange(k, e.target.value)} />
          </Field>
        ))}
        <Field label="Bande prix/kWc — source" htmlFor="pe-bande-ci-source">
          <Input id="pe-bande-ci-source" value={bande.source ?? ''}
                 aria-invalid={sansSource}
                 onChange={e => onChange('source', e.target.value)} />
          {sansSource && (
            <p role="alert" className="text-[11px] text-destructive">{MSG_SOURCE}</p>
          )}
        </Field>
        <Field label="Bande prix/kWc — date" htmlFor="pe-bande-ci-date">
          <Input id="pe-bande-ci-date" type="date" value={bande.date ?? ''}
                 onChange={e => onChange('date', e.target.value)} />
        </Field>
      </div>
      {refus && (
        <p role="alert" data-testid="erreur-bande_prix_kwc_ci" className="mt-1 text-xs text-destructive">{refus}</p>
      )}
    </Pli>
  )
}
