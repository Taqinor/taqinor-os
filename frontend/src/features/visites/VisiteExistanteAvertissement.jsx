// D-CHL5-74 — l'avertissement « Une visite existe le … » et le seul bouton qui
// la remplace. Rien n'est écrit tant qu'il n'est pas touché.
import { AlertTriangle } from 'lucide-react'
import { Button } from '../../ui'

export default function VisiteExistanteAvertissement({ message, onRemplacer, disabled = false }) {
  if (!message) return null
  return (
    <div role="alert" className="rounded-md border-2 border-warning p-3 text-sm" data-testid="visite-existante">
      <p className="flex items-center gap-2 font-semibold">
        <AlertTriangle size={18} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
        {message}
      </p>
      <p className="mt-1">Rien n’a été changé. La remplacer la déplace au créneau saisi ici.</p>
      <Button type="button" variant="outline" className="mt-3 min-h-12" disabled={disabled} onClick={onRemplacer}>
        Remplacer la visite
      </Button>
    </div>
  )
}
