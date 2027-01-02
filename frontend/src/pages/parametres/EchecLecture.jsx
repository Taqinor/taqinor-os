import { AlertCircle } from 'lucide-react'
import { Button } from '../../ui'

/* TP-09/10/11 — échec de lecture d'un bloc : dit près du bloc, avec
   « Réessayer ». Un refus d'accès (403) est normal pour certains rôles : il se
   dit calmement, sans alerte ni bouton. Rien ne s'affiche sans échec. */
export default function EchecLecture({ erreur, onRetry, precision = null }) {
  if (!erreur) return null
  if (erreur?.response?.status === 403) {
    return (
      <p className="py-2 text-xs text-muted-foreground">
        Votre rôle ne donne pas accès à cette liste.
      </p>
    )
  }
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2 py-2">
      <AlertCircle className="size-4 text-destructive" aria-hidden="true" />
      <span className="text-sm text-destructive">Chargement impossible.</span>
      {precision && <span className="text-xs text-muted-foreground">{precision}</span>}
      <Button type="button" size="sm" variant="outline" onClick={onRetry}>Réessayer</Button>
    </div>
  )
}
