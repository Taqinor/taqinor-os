// DT-42 — les filtres de la recherche : trois puces qui se cumulent, et « Tout effacer ».
import { useState } from 'react'
import { Check, ChevronDown, X } from 'lucide-react'
import { Button, Input, Label, Popover, PopoverContent, PopoverTrigger } from '../../ui'
import { dateDuJourMaroc } from '../../lib/dateLocale'
import { filtresPoses, TYPES } from './filtresRecherche'
import { ChoixDeFiche } from './LierDialog'

const ilYA = (jours) => {
  const jour = dateDuJourMaroc()
  jour.setDate(jour.getDate() - jours)
  return [jour.getFullYear(), jour.getMonth() + 1, jour.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}
const PERIODES = [
  ["Aujourd'hui", () => ilYA(0)], ['7 derniers jours', () => ilYA(6)], ['30 derniers jours', () => ilYA(29)],
  ['Cette année', () => `${dateDuJourMaroc().getFullYear()}-01-01`],
]

function Puce({ nom, pose, onEnlever, children }) {
  const [ouverte, setOuverte] = useState(false)
  return (
    <span className="inline-flex max-w-full items-center">
      <Popover open={ouverte} onOpenChange={setOuverte}>
        <PopoverTrigger asChild>
          <Button type="button" size="sm" variant={pose ? 'secondary' : 'outline'} className="min-w-0">
            <span className="truncate">{pose?.libelle ?? nom}</span>
            {!pose && <ChevronDown className="size-4" aria-hidden="true" />}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="grid gap-2" aria-label={`Filtrer par ${nom.toLowerCase()}`}>
          {children(() => setOuverte(false))}
        </PopoverContent>
      </Popover>
      {pose && (
        <Button type="button" size="sm" variant="ghost" aria-label={`Enlever le filtre ${pose.libelle}`} onClick={onEnlever}>
          <X className="size-4" aria-hidden="true" />
        </Button>
      )}
    </span>
  )
}

function Choix({ libelle, choisi, onClick }) {
  return (
    <Button type="button" variant="ghost" size="sm" className="justify-start" aria-pressed={choisi} onClick={onClick}>
      <Check className={`size-4${choisi ? '' : ' invisible'}`} aria-hidden="true" /> {libelle}
    </Button>
  )
}

function Dates({ criteres, onChanger, fermer }) {
  const alEnvers = criteres.depuis && criteres.jusqua && criteres.jusqua < criteres.depuis
  return (
    <>
      {PERIODES.map(([libelle, debut]) => (
        <Choix key={libelle} libelle={libelle} choisi={criteres.depuis === debut() && !criteres.jusqua}
          onClick={() => { onChanger({ depuis: debut(), jusqua: '' }); fermer() }} />
      ))}
      <div className="grid gap-2 border-t border-border pt-2">
        {[['depuis', 'Du'], ['jusqua', 'Au']].map(([cle, libelle]) => (
          <div key={cle} className="grid gap-1">
            <Label htmlFor={`ged-${cle}`}>{libelle}</Label>
            <Input id={`ged-${cle}`} type="date" value={criteres[cle]} onChange={(e) => onChanger({ [cle]: e.target.value })} />
          </div>
        ))}
        {alEnvers && <p role="alert" className="text-sm text-destructive">La date « Au » est avant la date « Du » : rien ne peut être trouvé.</p>}
      </div>
    </>
  )
}

export default function PucesRecherche({ criteres, onChanger, onEffacer, active }) {
  const poses = Object.fromEntries(filtresPoses(criteres).map((f) => [f.cle, f]))
  const puce = (cle, nom) => ({ nom, pose: poses[cle], onEnlever: () => onChanger(poses[cle].vide) })
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtres">
      <Puce {...puce('client', 'Client')}>
        {(fermer) => (
          <ChoixDeFiche seulement="client" placeholder="Nom du client"
            onChoisir={(_model, fiche) => { onChanger({ client: { id: fiche.id, nom: fiche.label } }); fermer() }} />
        )}
      </Puce>
      <Puce {...puce('type', 'Type')}>
        {(fermer) => TYPES.map(([type, libelle]) => (
          <Choix key={type} libelle={libelle} choisi={criteres.type === type} onClick={() => { onChanger({ type }); fermer() }} />
        ))}
      </Puce>
      <Puce {...puce('date', 'Date')}>
        {(fermer) => <Dates criteres={criteres} onChanger={onChanger} fermer={fermer} />}
      </Puce>
      {poses.tag && (
        <Button type="button" size="sm" variant="secondary" onClick={() => onChanger(poses.tag.vide)}
          aria-label={`Enlever le filtre ${poses.tag.libelle}`}>
          {poses.tag.libelle} <X className="size-4" aria-hidden="true" />
        </Button>
      )}
      {active && (
        <Button type="button" size="sm" variant="outline" onClick={onEffacer}>
          <X className="size-4" aria-hidden="true" /> Tout effacer
        </Button>
      )}
    </div>
  )
}
