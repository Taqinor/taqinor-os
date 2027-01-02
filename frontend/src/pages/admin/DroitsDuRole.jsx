import { useState } from 'react'
import { Check, ChevronDown, Search, X } from 'lucide-react'
import { Button, Checkbox, Input } from '../../ui'
import { cn } from '../../lib/cn'
import { nomDuDroit } from './droitsParDomaine'
import { chercherDroits, niveauDuDomaine } from './lectureRole'

const MONTRES = 10

function Jauge({ niveau }) {
  return (
    <span className="hidden shrink-0 gap-1 sm:flex" aria-hidden="true">
      {[1, 2, 3].map((n) => (
        <span key={n} className={cn('h-1.5 w-4 rounded-full', n <= niveau ? 'bg-foreground' : 'bg-border')} />
      ))}
    </span>
  )
}

function Droit({ droit, tenu, onChange, manque }) {
  if (onChange) {
    return (
      <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-foreground sm:min-h-9">
        <Checkbox checked={tenu} onCheckedChange={() => onChange(droit.code)} />
        <span>
          {droit.label}
          {manque && <span className="block text-[13px] text-muted-foreground">Demande aussi : {manque.map(nomDuDroit).join(', ')}</span>}
        </span>
      </label>
    )
  }
  const Icone = tenu ? Check : X
  return (
    <p className={cn('flex items-start gap-2.5 py-1.5 text-sm', tenu ? 'text-foreground' : 'text-muted-foreground')}>
      <Icone className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span><span className="sr-only">{tenu ? 'Oui : ' : 'Non : '}</span>{droit.label}</span>
    </p>
  )
}

function Domaine({ groupe, complet, droits, ouvert, onOuvrir, onChange, onTout, manques }) {
  const { ouverts, niveau, mot } = niveauDuDomaine(complet, droits)
  const toutPris = groupe.codes.every((c) => droits.has(c.code))
  return (
    <section className="border-b border-border">
      <button type="button" aria-expanded={ouvert} onClick={onOuvrir}
        className="flex min-h-12 w-full items-center gap-3 rounded-md px-1 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span className="min-w-0 flex-1 font-medium text-foreground">{groupe.label}</span>
        <Jauge niveau={niveau} />
        <span className={cn('w-16 shrink-0', niveau ? 'font-medium text-foreground' : 'text-muted-foreground')}>{mot}</span>
        <span className="w-14 shrink-0 text-right text-[13px] text-muted-foreground">{ouverts} sur {complet.codes.length}</span>
        <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition', ouvert && 'rotate-180')} aria-hidden="true" />
      </button>
      {ouvert && (
        <div className="px-1 pb-3">
          {groupe.codes.map((d) => <Droit key={d.code} droit={d} tenu={droits.has(d.code)} onChange={onChange} manque={manques?.get(d.code)} />)}
          {onTout && groupe.codes.length > 1 && (
            <Button type="button" size="sm" variant="ghost" className="mt-1"
              onClick={() => onTout(groupe.codes.map((c) => c.code), !toutPris)}>
              {toutPris ? 'Tout décocher' : 'Tout cocher'}
            </Button>
          )}
        </div>
      )}
    </section>
  )
}

/** TR-43 — les droits rangés par domaine, repliés, avec « 4 sur 6 » et une recherche.
 *  Sans `onChange`, l'écran se lit : aucune case. */
export default function DroitsDuRole({ groupes, permissions, onChange, onTout, manques }) {
  const [texte, setTexte] = useState('')
  const [ouverts, setOuverts] = useState(() => new Set())
  const [tous, setTous] = useState(false)
  const droits = new Set(permissions)
  const cherche = texte.trim() !== ''
  const trouves = chercherDroits(groupes, texte)
  const montres = cherche || tous ? trouves : trouves.slice(0, MONTRES)
  const caches = trouves.length - montres.length
  const total = groupes.reduce((n, g) => n + g.codes.length, 0)
  const pris = groupes.reduce((n, g) => n + g.codes.filter((c) => droits.has(c.code)).length, 0)

  const basculer = (label) => setOuverts((avant) => {
    const apres = new Set(avant)
    if (!apres.delete(label)) apres.add(label)
    return apres
  })

  return (
    <section aria-label="Droits par domaine" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-display text-base font-semibold">Par domaine</h3>
        <p className="text-sm text-muted-foreground">{pris} droits ouverts sur {total}</p>
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input type="search" aria-label="Chercher un droit" placeholder="Chercher un droit : exporter, prix…"
          className="pl-9" value={texte} onChange={(e) => setTexte(e.target.value)} />
      </div>
      {trouves.length === 0 && <p className="text-sm text-muted-foreground">Aucun droit ne porte ce mot.</p>}
      <div className="grid gap-x-8 xl:grid-cols-2 xl:items-start">
        {montres.map((g) => (
          <Domaine key={g.label} groupe={g} complet={groupes.find((x) => x.label === g.label)} droits={droits}
            ouvert={cherche || ouverts.has(g.label)} onOuvrir={() => basculer(g.label)}
            onChange={onChange} onTout={onTout} manques={manques} />
        ))}
      </div>
      {(caches > 0 || (tous && !cherche)) && (
        <Button type="button" variant="outline" className="self-start" onClick={() => setTous(!tous)}>
          {tous ? 'Montrer moins de domaines' : `Voir les ${caches} autres domaines`}
        </Button>
      )}
    </section>
  )
}
