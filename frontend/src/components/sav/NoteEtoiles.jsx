/* XS-S9 — note de satisfaction : de vrais boutons radio (flèches du clavier,
   lecteur d'écran), chaque étoile sur une cible de 48 px. */
import { Star } from 'lucide-react'

const libelle = (n) => `${n} étoile${n > 1 ? 's' : ''}`

export default function NoteEtoiles({ note, onChange }) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="sr-only">Note de satisfaction</legend>
      <div className="flex justify-between">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="cursor-pointer">
            <input
              type="radio"
              name="note-satisfaction"
              value={n}
              checked={note === n}
              onChange={() => onChange(n)}
              className="peer sr-only"
              aria-label={libelle(n)}
            />
            <span className="flex size-12 items-center justify-center rounded-lg peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring">
              <Star
                aria-hidden="true"
                className={`size-8 ${n <= note ? 'fill-warning text-warning' : 'fill-none text-muted-foreground'}`}
              />
            </span>
          </label>
        ))}
      </div>
      <p role="status" className="min-h-5 text-center text-sm text-muted-foreground">
        {note ? `${libelle(note)} sur 5` : ''}
      </p>
    </fieldset>
  )
}
