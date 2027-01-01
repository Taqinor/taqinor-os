// Socle Reporting (S2) — choix de période en haut de page, dates écrites.
import { Segmented } from '../../../ui'
import { PERIODES, bornesDe, cleDe, libellePeriode } from './periodes'

const CHAMP = 'min-h-9 rounded-md border border-border bg-background px-2 text-sm text-foreground'

export default function SelecteurPeriode({ periode, onChange, libelleTout, saisie = periode }) {
  // `saisie` : ce que l'utilisateur a choisi, quand `periode` montre une durée par
  // défaut. Changer une date ne fige jamais l'autre borne par défaut.
  // `libelleTout` : l'écran sans choix montre une durée par défaut, pas tout l'historique.
  const options = libelleTout
    ? PERIODES.map((p) => (p.value === 'tout' ? { ...p, label: libelleTout } : p)) : PERIODES
  const borne = (cle) => (e) => onChange({ ...saisie, [cle]: e.target.value })
  return (
    <div className="mb-4 flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="max-w-full overflow-x-auto">
          <Segmented aria-label="Période" className="[&_button]:whitespace-nowrap max-sm:[&_button]:px-2" options={options} value={cleDe(saisie.from || saisie.to ? periode : saisie)}
            onChange={(cle) => onChange(bornesDe(cle))} />
        </div>
        <input type="date" aria-label="Du" className={CHAMP} value={periode.from}
          max={saisie.to || undefined} onChange={borne('from')} />
        <input type="date" aria-label="Au" className={CHAMP} value={periode.to}
          min={saisie.from || undefined} onChange={borne('to')} />
      </div>
      <p className="text-sm text-muted-foreground" role="status">{libellePeriode(periode)}</p>
    </div>
  )
}
