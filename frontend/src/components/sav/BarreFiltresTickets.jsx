// XS-S8 — recherche, listes de filtres et étiquettes des filtres actifs.
import { useState } from 'react'
import { SlidersHorizontal, X, Zap } from 'lucide-react'
import {
  SOUS_GARANTIE_OPTIONS, TICKET_PRIORITES, TICKET_STATUSES, TICKET_TYPES, statusLabel,
} from '../../features/sav/ticketStatuses'
import {
  Button, Input, Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
import { etiquettesFiltres } from './useFiltresTickets'

// Une liste à choix unique ; `vide` ajoute l'option « aucun filtre ».
function ListeFiltre({ nom, valeur, vide, options, onChange }) {
  return (
    <Select value={vide ? (valeur || '__all') : valeur} onValueChange={(v) => onChange(v === '__all' ? '' : v)}>
      <SelectTrigger aria-label={nom} className="w-auto min-w-[130px] max-sm:min-h-11 max-sm:flex-1 max-sm:px-2 max-sm:text-sm">
        <SelectValue placeholder={vide} />
      </SelectTrigger>
      <SelectContent>
        {vide && <SelectItem value="__all">{vide}</SelectItem>}
        {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}

function listes(techniciens) {
  return [
    { cle: 'statut', nom: 'Statut', vide: 'Tous statuts', options: TICKET_STATUSES.map((k) => ({ value: k, label: statusLabel(k) })) },
    { cle: 'type', nom: 'Type', vide: 'Tous types', options: TICKET_TYPES },
    { cle: 'priorite', nom: 'Priorité', vide: 'Toutes priorités', options: TICKET_PRIORITES },
    { cle: 'technicien', nom: 'Technicien', vide: 'Tous techniciens', options: techniciens.map((t) => ({ value: t, label: t })) },
    { cle: 'sous_garantie', nom: 'Garantie', vide: 'Garantie (tous)', options: SOUS_GARANTIE_OPTIONS.map((o) => ({ value: o.value, label: `Sous garantie : ${o.label}` })) },
    { cle: 'ouvert', nom: 'Périmètre', options: [{ value: 'ouverts', label: 'Ouverts seulement' }, { value: 'tous', label: 'Tous (incl. clôturés/annulés)' }] },
    { cle: 'annule', nom: 'Annulés', vide: 'Annulés (tous)', options: [{ value: 'only', label: 'Annulés seulement' }, { value: 'sans', label: 'Sans annulés' }] },
  ]
}

function Etiquettes({ filtres, onRetirer, onEffacer }) {
  const actives = etiquettesFiltres(filtres)
  if (!actives.length) return null
  return (
    <div role="group" aria-label="Filtres actifs" className="flex flex-wrap items-center gap-2">
      {actives.map((e) => (
        <button key={e.cle} type="button" aria-label={`Retirer le filtre ${e.texte}`}
                onClick={() => onRetirer(e.cle, e.defaut)}
                className="focus-ring inline-flex min-h-7 max-w-full items-center gap-1.5 rounded-full bg-muted px-3 text-xs max-sm:min-h-11">
          <span className="truncate">{e.texte}</span>
          <X className="size-3.5 shrink-0" aria-hidden="true" />
        </button>
      ))}
      <Button type="button" variant="link" size="sm" className="max-sm:min-h-11" onClick={onEffacer}>Tout effacer</Button>
    </div>
  )
}

// Sur téléphone, les listes se déplient à la demande : la liste des tickets
// reste à l'écran. Au-delà, elles sont toujours visibles.
export function BarreFiltresTickets({ filtres, setF, effacer, techniciens, children }) {
  const [deplie, setDeplie] = useState(false)
  const nombre = etiquettesFiltres(filtres).filter((e) => e.cle !== 'q').length
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-[180px] flex-1 sm:min-w-[220px]">
          <Input className="max-sm:min-h-11" placeholder="Rechercher (référence, client, chantier, description)…"
                 value={filtres.q} onChange={(e) => setF('q', e.target.value)} />
        </div>
        <Button type="button" variant="outline" size="sm" className="min-h-11 sm:hidden"
                aria-expanded={deplie} onClick={() => setDeplie((d) => !d)}>
          <SlidersHorizontal /> {nombre ? `Filtres (${nombre})` : 'Filtres'}
        </Button>
        <div className={deplie ? 'contents' : 'contents max-sm:hidden'}>
          {/* L305 — puce rapide « urgent & sous garantie ». */}
          <Button variant={filtres.urgent_garantie ? 'default' : 'outline'} size="sm" className="max-sm:min-h-11"
                  onClick={() => setF('urgent_garantie', !filtres.urgent_garantie)}>
            <Zap /> Urgent & sous garantie
          </Button>
          {listes(techniciens).map((l) => (
            <ListeFiltre key={l.cle} nom={l.nom} vide={l.vide} options={l.options}
                         valeur={filtres[l.cle]} onChange={(v) => setF(l.cle, v)} />
          ))}
          {children}
        </div>
      </div>
      <Etiquettes filtres={filtres} onRetirer={setF} onEffacer={effacer} />
    </div>
  )
}

export default BarreFiltresTickets
