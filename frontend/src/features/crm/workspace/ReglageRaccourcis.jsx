import { useState } from 'react'
import { DropdownMenuCheckboxItem } from '../../../ui'
import { lireRaccourcis, ecrireRaccourcis } from './reglageRaccourcis'

/* L5F-232 — l'interrupteur « Raccourcis clavier », à poser dans un
   `DropdownMenuContent` (le menu « ⋯ » du bandeau de la fiche). Aucune prop. */
export default function ReglageRaccourcis() {
  const [actifs, setActifs] = useState(lireRaccourcis)
  return (
    <DropdownMenuCheckboxItem
      className="lw-raccourcis"
      checked={actifs}
      onCheckedChange={(v) => { setActifs(v); ecrireRaccourcis(v) }}
      // le menu reste ouvert : on voit la coche changer
      onSelect={(e) => e.preventDefault()}
    >
      Raccourcis clavier
    </DropdownMenuCheckboxItem>
  )
}
