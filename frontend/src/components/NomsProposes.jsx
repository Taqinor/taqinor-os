import { useState } from 'react'
import { Button, Input } from '../ui'

/* DT-56 — après l'envoi, un nom parlant pour « IMG_1234.jpg ». Les fichiers sont
   déjà sur la fiche : on prend ces noms, on les corrige, ou on garde les anciens.
   Pas de <form> : le panneau vit dans celui d'une fiche, qu'« Entrée » enregistrerait. */
export default function NomsProposes({ noms }) {
  const [enCours, setEnCours] = useState(false)
  const { liste, corriger, poser, garder } = noms
  if (!liste.length) return null
  const incomplet = liste.some((f) => !f.nom.trim())
  const valider = async () => {
    if (incomplet || enCours) return
    setEnCours(true)
    await poser()
    setEnCours(false)
  }
  return (
    <div role="form" aria-label="Noms proposés" className="grid gap-2 rounded-lg border border-border bg-card p-3 text-sm">
      <p className="font-medium text-foreground">{liste.length > 1 ? 'Des noms plus parlants ?' : 'Un nom plus parlant ?'}</p>
      {liste.map((f) => (
        <Input key={f.id} aria-label={`Nouveau nom de ${f.ancien}`} value={f.nom} maxLength={200} required
          onChange={(e) => corriger(f.id, e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); valider() } }} />
      ))}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" loading={enCours} disabled={incomplet} onClick={valider}>Renommer</Button>
        <Button type="button" size="sm" variant="ghost" disabled={enCours} onClick={garder}>
          {liste.length > 1 ? 'Garder les noms d’origine' : 'Garder le nom d’origine'}
        </Button>
      </div>
    </div>
  )
}
