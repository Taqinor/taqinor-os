// Paramètres › Devis › « Pompage agricole » : un seul bloc replié dont la ligne
// dit les valeurs en cours. Chaque prix reste avec sa source et sa date.
import { Input } from '../../ui'
import { Field } from './peComponents'
import Pli from './Pli'
import { REGLAGES_POMPAGE, REPERES_ENERGIE, joursDepuisReleve, _rempli } from './peConstants'
import { aChange, useRefusDevis } from './plisDevis'

const CHAMPS = ['agricole_pump_hours', ...REGLAGES_POMPAGE.map(r => r.champ)]
const REFUSABLES = [...CHAMPS, 'reperes_energie_agricole']

// L'ordre de la ligne fermée : les réglages, puis les prix.
const DITS = {
  agricole_pump_hours: v => `repli ${v} h par jour`,
  agricole_part_debit_forage_pct: v => `débit ${v} %`,
  agricole_marge_cable_descente_m: v => `câble ${v} m`,
  agricole_salissure_supp_pct: v => `salissure ${v} %`,
}
const PRIX_COURTS = {
  butane_12kg_detail: 'butane', butane_12kg_non_subventionne: 'butane sans subvention',
  gasoil_litre: 'gasoil',
}

function valeursPompage(form) {
  const reglages = CHAMPS.filter(c => _rempli(form[c])).map(c => DITS[c](form[c]))
  const prix = REPERES_ENERGIE
    .map(({ cle }) => [cle, form.reperes_energie_agricole?.[cle]?.valeur])
    .filter(([, v]) => _rempli(v))
    .map(([cle, v]) => `${PRIX_COURTS[cle]} ${v} DH`)
  const dit = [...reglages, ...(prix.length ? prix : ['prix du butane et du gasoil à renseigner'])]
    .join(', ')
  return dit[0].toUpperCase() + dit.slice(1)
}

/** `lu` : le formulaire tel qu'enregistré (`null` tant qu'il n'est pas lu). */
export default function PompageAgricole({ form, set, setRepere, lu, profileError }) {
  const refusDe = useRefusDevis(profileError)
  const reperes = form.reperes_energie_agricole || {}
  const modifie = Boolean(lu) && [...CHAMPS, 'reperes_energie_agricole']
    .some(c => aChange(lu[c], form[c]))
  const refusReperes = refusDe('reperes_energie_agricole')
  return (
    <Pli titre="Pompage agricole" className="mt-2.5 border-t border-border"
         valeurs={valeursPompage(form)} aEnregistrer={modifie}
         ouvre={REFUSABLES.some(c => refusDe(c))} signal={profileError}>
      <div className="pe-grid-2">
        <Field label="Heures de repli / jour si l'irradiation du site est indisponible (agricole)"
               htmlFor="pe-pump-hours">
          <Input id="pe-pump-hours" type="number" step="any" name="agricole_pump_hours"
                 value={form.agricole_pump_hours} onChange={set} />
        </Field>
      </div>
      {/* AGR108 — réglages pompage société SANS défaut (AGR107) : un champ
          vide reste vide et part `null` ; l'indication sourcée est affichée
          À CÔTÉ, jamais pré-remplie. */}
      <div className="pe-grid-2 mt-2.5" data-testid="reglages-pompage">
        {REGLAGES_POMPAGE.map(({ champ, libelle, indication }) => (
          <Field key={champ} label={libelle} htmlFor={`pe-${champ}`}>
            <Input id={`pe-${champ}`} type="number" step="any" name={champ}
                   value={form[champ] ?? ''} onChange={set} />
            <p className="text-[11px] text-muted-foreground">{indication}</p>
          </Field>
        ))}
      </div>
      {/* AGR209 — REPÈRES énergie agricole datés et sourcés. Une indication
          montrée À CÔTÉ du champ du générateur, seulement si elle a une
          source ; aucun moteur ne la lit comme prix. Aucun défaut, aucun repli
          numérique ; « relevé il y a N jours » sans seuil. */}
      <div className="mt-2.5 flex flex-col gap-2" data-testid="reperes-energie">
        <p className="text-[11px] text-muted-foreground">
          Indication datée montrée à côté du champ du générateur ; le prix
          retenu est celui DÉCLARÉ par le client. Un repère sans source
          n&apos;est pas affiché au générateur.
        </p>
        {refusReperes && (
          <p role="alert" data-testid="erreur-reperes_energie_agricole"
             className="text-xs text-destructive">{refusReperes}</p>
        )}
        {REPERES_ENERGIE.map(({ cle, libelle, interne }) => {
          const r = reperes[cle] || {}
          const jours = joursDepuisReleve(r.releve_le)
          return (
            <div key={cle} role="group" aria-label={`Repère : ${libelle}`}
                 className="grid grid-cols-1 gap-2 rounded-lg border border-border p-2 sm:grid-cols-[1.5fr_1.5fr_1fr]"
                 data-testid={`repere-${cle}`}>
              <Field label={libelle} htmlFor={`pe-repere-${cle}-valeur`}>
                <Input id={`pe-repere-${cle}-valeur`} type="number" step="any"
                       value={r.valeur ?? ''}
                       onChange={e => setRepere(cle, 'valeur', e.target.value)} />
                {interne && (
                  <p className="text-[11px] text-muted-foreground">
                    Interne, jamais sur un devis.
                  </p>
                )}
              </Field>
              <Field label="Source" htmlFor={`pe-repere-${cle}-source`}>
                <Input id={`pe-repere-${cle}-source`}
                       value={r.source ?? ''}
                       onChange={e => setRepere(cle, 'source', e.target.value)} />
              </Field>
              <Field label="Relevé le" htmlFor={`pe-repere-${cle}-date`}>
                <Input id={`pe-repere-${cle}-date`} type="date"
                       value={r.releve_le ?? ''}
                       onChange={e => setRepere(cle, 'releve_le', e.target.value)} />
                {jours !== null && (
                  <p className="text-[11px] text-muted-foreground">
                    relevé il y a {jours} jour{jours > 1 ? 's' : ''}
                  </p>
                )}
              </Field>
            </div>
          )
        })}
      </div>
    </Pli>
  )
}
