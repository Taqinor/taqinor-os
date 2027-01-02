import { useState } from 'react'
import { Button, Input } from '../ui'

/* DT-56 — après l'envoi, un nom parlant pour « IMG_1234.jpg ». Les fichiers sont
   déjà sur la fiche : on prend ces noms, on les corrige, ou on garde les anciens. */
export default function NomsProposes({ noms }) {
  const [enCours, setEnCours] = useState(false)
  const { liste, corriger, poser, garder } = noms
  if (!liste.length) return null
  const valider = async (e) => {
    e.preventDefault()
    setEnCours(true)
    await poser()
    setEnCours(false)
  }
  return (
    <form onSubmit={valider} aria-label="Noms proposés" className="grid gap-2 rounded-lg border border-border bg-card p-3 text-sm">
      <p className="font-medium text-foreground">{liste.length > 1 ? 'Des noms plus parlants ?' : 'Un nom plus parlant ?'}</p>
      {liste.map((f) => (
        <Input key={f.id} aria-label={`Nouveau nom de ${f.ancien}`} value={f.nom} maxLength={200} required
          onChange={(e) => corriger(f.id, e.target.value)} />
      ))}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" variant="outline" loading={enCours}>Renommer</Button>
        <Button type="button" size="sm" variant="ghost" disabled={enCours} onClick={garder}>
          {liste.length > 1 ? 'Garder les noms d’origine' : 'Garder le nom d’origine'}
        </Button>
      </div>
    </form>
  )
}
