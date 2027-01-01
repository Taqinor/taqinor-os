// Socle Reporting (S2) — choix de période en haut de page, dates écrites.
import { useState } from 'react'
import { Segmented } from '../../../ui'
import { PERIODES, bornesDe, cleDe, libellePeriode } from './periodes'

const CHAMP = 'min-h-9 rounded-md border border-border bg-background px-2 text-sm text-foreground'

const AVEC_LIBRE = [...PERIODES.filter((p) => p.value !== 'tout'), { value: 'libre', label: 'Libre' }]

// `avecLibre` : pas de « Tout » ; sans choix, « Ce mois » (le défaut du serveur) ;
// les dates ne se saisissent qu'en « Libre » et ne s'écrivent pas ici (la page
// écrit les bornes que le serveur renvoie, passées dans `affichee`).
function PeriodeAvecLibre({ periode, onChange, affichee }) {
  const [libre, setLibre] = useState(false)
  const posee = Boolean(periode.from || periode.to)
  const cle = posee ? cleDe(periode) : 'mois'
  const choisie = libre || !cle || cle === 'tout' ? 'libre' : cle
  const bornes = { from: periode.from || affichee?.du || '', to: periode.to || affichee?.au || '' }
  const choisir = (valeur) => {
    setLibre(valeur === 'libre')
    if (valeur !== 'libre') onChange(valeur === 'mois' ? { from: '', to: '' } : bornesDe(valeur))
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Segmented aria-label="Période" className="hidden sm:inline-flex [&_button]:whitespace-nowrap"
        options={AVEC_LIBRE} value={choisie} onChange={choisir} />
      <select aria-label="Choisir la période" className={`${CHAMP} sm:hidden`} value={choisie}
        onChange={(e) => choisir(e.target.value)}>
        {AVEC_LIBRE.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
      </select>
      {choisie === 'libre' && (
        <>
          <input type="date" aria-label="Du" className={CHAMP} value={bornes.from} max={bornes.to || undefined}
            onChange={(e) => onChange({ ...bornes, from: e.target.value })} />
          <input type="date" aria-label="Au" className={CHAMP} value={bornes.to} min={bornes.from || undefined}
            onChange={(e) => onChange({ ...bornes, to: e.target.value })} />
        </>
      )}
    </div>
  )
}

export default function SelecteurPeriode({ avecLibre, ...props }) {
  return avecLibre ? <PeriodeAvecLibre {...props} /> : <PeriodeSimple {...props} />
}

function PeriodeSimple({ periode, onChange, libelleTout, saisie = periode }) {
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
