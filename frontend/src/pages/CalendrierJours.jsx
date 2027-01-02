import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button, IconButton, Segmented } from '../ui'

// TT-63 — vues Jour et Semaine du Calendrier : une liste par jour, heures et titres entiers
// (aucune largeur fixe, rien à faire défiler de côté au téléphone).
const VUES = [
  { value: 'jour', label: 'Jour' }, { value: 'semaine', label: 'Semaine' }, { value: 'mois', label: 'Mois' },
]

export function VuesCalendrier({ vue, onChange }) {
  return (
    <Segmented options={VUES} value={vue} onChange={onChange}
      className="[&>button]:min-h-11 [&>button]:min-w-11" aria-label="Vue du calendrier" />
  )
}

const plus = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
const ecrire = (d, options) => d.toLocaleDateString('fr-FR', options)
const majuscule = (s) => s.charAt(0).toUpperCase() + s.slice(1)

function Evenement({ ev, heure, couleur, onOpen }) {
  return (
    <li>
      <button type="button" onClick={() => onOpen(ev)}
        className="flex min-h-11 w-full items-start gap-3 rounded-md border border-l-4 border-border bg-card px-3 py-2 text-left text-sm"
        style={{ borderLeftColor: couleur || 'var(--muted-foreground)' }}>
        {heure && <b className="shrink-0 tabular-nums">{heure}</b>}
        <span className="min-w-0 break-words">
          {ev.title}
          <span className="block text-xs text-muted-foreground">
            {[ev.type_label, ev.assignee_nom].filter(Boolean).join(' · ')}
          </span>
        </span>
      </button>
    </li>
  )
}

export default function CalendrierJours({ vue, jour, onJour, jours, byDay, cle, heure, couleurs, onOpen, sansVide }) {
  const pas = vue === 'jour' ? 1 : 7
  const titre = vue === 'jour'
    ? majuscule(ecrire(jour, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))
    : `Semaine du ${ecrire(jours.from, { day: 'numeric', month: 'long' })} au ${ecrire(jours.to, { day: 'numeric', month: 'long', year: 'numeric' })}`
  const liste = Array.from({ length: pas }, (_, i) => plus(jours.from, i))
  // Sans heure d'abord (journée), puis dans l'ordre des heures.
  const duJour = (d) => [...(byDay[cle(d)] || [])].sort((a, b) => heure(a).localeCompare(heure(b)))

  return (
    <div className="cal-root">
      <div className="cal-header">
        <div className="cal-nav">
          <IconButton variant="outline" className="size-11" onClick={() => onJour(plus(jour, -pas))}
            label={vue === 'jour' ? 'Jour précédent' : 'Semaine précédente'}>
            <ChevronLeft />
          </IconButton>
          <IconButton variant="outline" className="size-11" onClick={() => onJour(plus(jour, pas))}
            label={vue === 'jour' ? 'Jour suivant' : 'Semaine suivante'}>
            <ChevronRight />
          </IconButton>
        </div>
        <h3 className="cal-title">{titre}</h3>
        <div className="cal-header-tools">
          <Button type="button" size="sm" variant="outline" className="min-h-11" onClick={() => onJour(new Date())}>
            Aujourd&apos;hui
          </Button>
        </div>
      </div>

      {liste.map((d) => (
        <section key={cle(d)} aria-label={majuscule(ecrire(d, { weekday: 'long', day: 'numeric', month: 'long' }))}>
          {vue === 'semaine' && (
            <h4 className="mb-1 text-sm font-semibold">
              {majuscule(ecrire(d, { weekday: 'long', day: 'numeric', month: 'long' }))}
            </h4>
          )}
          {duJour(d).length === 0 ? (
            !sansVide && <p className="text-sm text-muted-foreground">Rien de prévu.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {duJour(d).map((ev) => (
                <Evenement key={ev.id} ev={ev} heure={heure(ev)}
                  couleur={couleurs[ev.type]} onOpen={onOpen} />
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  )
}
