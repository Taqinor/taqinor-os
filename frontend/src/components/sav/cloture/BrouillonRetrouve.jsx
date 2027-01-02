import { Button } from '../../../ui/Button'
import { formatDateTime } from '../../../lib/format'

// D11 — on tranche avant de continuer : rien n'est écrasé sans le dire.
export default function BrouillonRetrouve({ savedAt, onReprendre, onEffacer }) {
  return (
    <section aria-label="Brouillon retrouvé" className="flex flex-col gap-3 rounded-md border border-border p-3 text-sm">
      <h3 className="font-semibold">Brouillon retrouvé</h3>
      <p className="text-muted-foreground">
        Texte gardé sur ce téléphone le {formatDateTime(savedAt)}. Les photos non envoyées sont à reprendre.
      </p>
      <Button type="button" className="min-h-11" onClick={onReprendre}>Reprendre</Button>
      <Button type="button" variant="outline" className="min-h-11" onClick={onEffacer}>Effacer</Button>
    </section>
  )
}
