// Paramètres › Devis › numérotation : un bloc replié par pièce, dont la ligne
// dit le préfixe, la largeur et quand le numéro repart.
import {
  Input, Label, Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
import { ancre } from './ancres'
import { ErreurChamp } from './peComponents'
import EchecLecture from './EchecLecture'
import Pli from './Pli'
import { DOC_TYPES } from './peConstants'
import { aChange, useRefusDevis } from './plisDevis'

const REPART = {
  monthly: 'repart chaque mois', yearly: 'repart chaque année', none: 'ne repart jamais',
}
const reglagesDe = (f, k) => ({
  prefixe: f.doc_prefixes?.[k] ?? '',
  largeur: f.doc_numbering?.[k]?.padding ?? 4,
  reset: f.doc_numbering?.[k]?.reset ?? 'monthly',
})

/** `lu` : le formulaire tel qu'enregistré (`null` tant qu'il n'est pas lu). */
export default function NumerotationPieces({
  form, lu, setPrefix, setNumbering, numberingPreview, echec, relire, profileError,
}) {
  const refusDe = useRefusDevis(profileError)
  const refus = `${refusDe('doc_prefixes')} ${refusDe('doc_numbering')}`.trim()
  // Le refus nomme la pièce entre guillemets : son bloc s'ouvre.
  const nommee = DOC_TYPES.some(([k]) => refus.includes(`« ${k} »`))
  return (
    <>
      <h4 {...ancre('Numérotation des pièces')} className="mb-1 mt-3 text-xs font-semibold text-foreground">
        Numérotation des pièces
      </h4>
      <EchecLecture erreur={echec} onRetry={relire}
                    precision="L’aperçu montre seulement le format, pas le prochain numéro réel." />
      {DOC_TYPES.map(([k, lbl]) => {
        const r = reglagesDe(form, k)
        const modifie = Boolean(lu) && aChange(reglagesDe(lu, k), r)
        return (
          <Pli key={k} titre={lbl} niveau="h5" className="border-t border-border"
               valeurs={`${r.prefixe || 'Préfixe habituel'}, ${r.largeur} chiffres, ${REPART[r.reset] ?? r.reset}`}
               aEnregistrer={modifie} signal={profileError}
               ouvre={nommee ? refus.includes(`« ${k} »`) : Boolean(refus) && modifie}>
            <div className="pe-grid-3">
              <div className="flex flex-col gap-1">
                <Label htmlFor={`pe-prefixe-${k}`} className="text-[10.5px] font-normal text-muted-foreground">Préfixe</Label>
                <Input id={`pe-prefixe-${k}`} aria-label={`Préfixe, ${lbl}`} value={r.prefixe}
                       onChange={e => setPrefix(k, e.target.value)} />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor={`pe-largeur-${k}`} className="text-[10.5px] font-normal text-muted-foreground">Largeur (1 à 12 chiffres)</Label>
                <Input id={`pe-largeur-${k}`} aria-label={`Largeur (1 à 12 chiffres), ${lbl}`} type="number" step="any"
                       value={r.largeur}
                       onChange={e => setNumbering(k, 'padding', e.target.value)} />
              </div>
              <div className="flex flex-col gap-1">
                <Label className="text-[10.5px] font-normal text-muted-foreground">Réinitialisation</Label>
                <Select value={r.reset} onValueChange={v => setNumbering(k, 'reset', v)}>
                  <SelectTrigger aria-label={`Réinitialisation, ${lbl}`}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="monthly">Mensuelle</SelectItem>
                    <SelectItem value="yearly">Annuelle</SelectItem>
                    <SelectItem value="none">Continue</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="mt-0.5 font-mono text-[10.5px] text-muted-foreground">
              Aperçu : {numberingPreview(k)}
            </div>
          </Pli>
        )
      })}
      <ErreurChamp champ="doc_prefixes" />
      <ErreurChamp champ="doc_numbering" />
      <p className="mt-2.5 text-[11px] text-muted-foreground">
        Les numéros déjà émis ne changent pas ; seuls les nouveaux suivent ces
        réglages. « Mensuelle » repart à 1 chaque mois (comportement actuel),
        « Annuelle » chaque année, « Continue » ne repart jamais. La
        numérotation reste sans trou et sans collision.
      </p>
    </>
  )
}
