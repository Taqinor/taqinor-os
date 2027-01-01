// XS-S3 — rangée des vues de la liste : icône, nom, nombre du serveur aligné à
// droite. Sans nombre disponible, le bouton reste là et reste cliquable.
import { cn } from '../../lib/cn'
import { VUES_TICKETS } from './vuesTickets'

export function VuesTickets({ vue, compteurs, onChange }) {
  return (
    <div role="group" aria-label="Vues des tickets" className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
      {VUES_TICKETS.map((v) => {
        const Icone = v.icon
        const nombre = v.value ? compteurs?.[v.value] : undefined
        const active = vue === v.value
        return (
          <button key={v.value} type="button" aria-pressed={active} onClick={() => onChange(v.value)}
                  className={cn(
                    'focus-ring flex min-h-9 items-center gap-2 rounded-lg border px-3 text-sm max-sm:min-h-11',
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

export default VuesTickets
