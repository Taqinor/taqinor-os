// F27 — un export en deux sorties : « à lire » (présenté) ou « données »
// (une ligne d'en-têtes, ni filtre ni total). `onExporter(sortie)` rend une
// promesse ; un rejet s'écrit ici.
import { useState } from 'react'
import { Download } from 'lucide-react'
import {
  Button, DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, Spinner,
} from '../../../ui'

const EXPORT_RATE = "L'export n'a pas pu être fait. Réessayez."

export default function BoutonExport({ onExporter, label = 'Exporter Excel', disabled = false, raison }) {
  const [occupe, setOccupe] = useState(false)
  const [rate, setRate] = useState(false)

  // `onExporter` est appelé AVANT tout `await` : le geste (iOS) reste ouvert.
  const exporter = (sortie) => {
    setRate(false)
    setOccupe(true)
    Promise.resolve(onExporter(sortie))
      .catch(() => setRate(true))
      .finally(() => setOccupe(false))
  }

  return (
    // Titre sur l'enveloppe : un bouton grisé ne reçoit pas le survol.
    <span className="inline-flex flex-col items-end gap-1" title={disabled ? raison : undefined}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" disabled={disabled || occupe}>
            {occupe ? <Spinner /> : <Download />} {label}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => exporter('lire')}>À lire (présenté)</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => exporter('donnees')}>Données (à filtrer)</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {rate && <span role="alert" className="text-sm text-destructive">{EXPORT_RATE}</span>}
    </span>
  )
}
