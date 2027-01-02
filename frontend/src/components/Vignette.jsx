// DT-46 — une photo montre sa vignette ; tout autre fichier garde une icône.
import { useState } from 'react'
import { Camera, FileText } from 'lucide-react'
import { estPhoto } from './provenancePiece'

/** `source` : 'piece' (jointe à une fiche) ou 'document' (bibliothèque). */
export default function Vignette({ source, id, mime }) {
  const [absente, setAbsente] = useState(false)
  const photo = estPhoto({ mime })
  const Icone = photo ? Camera : FileText
  return (
    <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-md bg-muted">
      {photo && !absente
        ? <img src={`/api/django/ged/vignettes/${source}/${id}/`} alt="" loading="lazy" className="size-full object-cover" onError={() => setAbsente(true)} />
        : <Icone className="size-4 text-muted-foreground" aria-hidden="true" />}
    </span>
  )
}
