// XS-S3 — rangée des vues de la liste : icône, nom, nombre du serveur aligné à
// droite. Sans nombre disponible, le bouton reste là et reste cliquable.
import { cn } from '../../lib/cn'
import { VUES_TICKETS } from './vuesTickets'
import { StatutIcone } from './TicketBadges'

export function VuesTickets({ vue, compteurs, onChange }) {
  return (
    <div role="group" aria-label="Vues des tickets" className="flex flex-wrap gap-2 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:pb-1">
      {VUES_TICKETS.map((v) => {
        const Icone = v.icon
        const nombre = v.value ? compteurs?.[v.value] : undefined
        const active = vue === v.value
        return (
          <button key={v.value} type="button" aria-pressed={active} onClick={() => onChange(v.value)}
                  className={cn(
                    'focus-ring flex min-h-9 items-center gap-2 rounded-lg border px-3 text-sm max-sm:min-h-11 max-sm:shrink-0 max-sm:whitespace-nowrap',
                    active ? 'border-primary bg-primary/10 font-semibold' : 'border-border bg-card',
                  )}>
            <Icone className={cn('size-4 shrink-0', v.ton ?? 'text-muted-foreground')} aria-hidden="true" />
            <span>{v.label}</span>
            {typeof nombre === 'number' && (
              <span className="ml-auto pl-1 text-right font-semibold tabular-nums">{nombre}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}

// L306/L314 — comptes par statut (ordre funnel). Entre 1024 et
// 1440 px ils passent sous les vues ; plus étroit, la liste « Statut » les remplace.
export function ComptesStatut({ comptes, actif, onChoisir }) {
  return (
    <div role="group" aria-label="Comptes par statut" className="flex flex-wrap gap-1.5 max-lg:hidden min-[1440px]:ml-auto">
      {comptes.map((c) => (
        <button key={c.key} type="button" aria-pressed={actif === c.key} onClick={() => onChoisir(c.key)}
                className={cn('focus-ring flex min-h-7 items-center gap-1 rounded-full border px-2 text-xs',
                  actif === c.key ? 'border-primary bg-primary/10' : 'border-border bg-card')}>
          <StatutIcone statut={c.key} />
          {c.label}
          <span className="font-semibold">{c.count}</span>
        </button>
      ))}
    </div>
  )
}

export default VuesTickets
