import { Button } from '../../../ui'
import { cn } from '../../../lib/cn'

/* Une panne se dit et se relance : le même bloc sur tous les écrans du suivi.
   `children` nomme ce qui n'a pas chargé, « Réessayer » relance CE chargement.
   `role="alert"` pour un bloc qui n'a rien à montrer ; `role="status"` quand
   l'ancien contenu reste affiché dessous. */
export default function BlocPanne({
  children, onReessayer, role = 'alert', className, ...reste
}) {
  return (
    <div role={role} className={cn('flex flex-wrap items-center gap-2', className)} {...reste}>
      <span className="text-sm text-muted-foreground">{children}</span>
      <Button type="button" size="sm" variant="outline" onClick={() => onReessayer()}>
        Réessayer
      </Button>
    </div>
  )
}
