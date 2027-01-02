import { useState } from 'react'
import { Button, Input } from '../../ui'

/* La note d'un ticket. PT-35 — cochée, elle est aussi lue par le client sur sa page de
   suivi ; par défaut elle reste interne. */
export default function NoteTicket({ texte, onTexte, peutGerer, onNoter }) {
  const [pourLeClient, setPourLeClient] = useState(false)

  const noter = async () => { if (await onNoter(pourLeClient)) setPourLeClient(false) }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Input placeholder="Écrire une note…" value={texte}
               onChange={(e) => onTexte(e.target.value)}
               onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); noter() } }} />
        {peutGerer && <Button type="button" variant="outline" onClick={noter}>Noter</Button>}
      </div>
      {peutGerer && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={pourLeClient} onChange={(e) => setPourLeClient(e.target.checked)} />
          Le client lit cette note sur sa page de suivi
        </label>
      )}
    </div>
  )
}
