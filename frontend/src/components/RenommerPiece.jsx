/* Renommer une pièce déjà sur la fiche. L'extension dit le type du fichier : elle
   reste (le serveur la tient aussi), on ne saisit que le nom. */
import { useState } from 'react'
import recordsApi from '../api/recordsApi'
import { Fenetre } from '../features/ged/Fenetre'
import { Button, DialogFooter, Input } from '../ui'

/** Le nom lu, sans le créneau d'une photo de terrain, coupé avant l'extension. */
function decouper(nom) {
  const lu = nom.replace(/^slot:[^|]*\|/, '')
  const point = lu.lastIndexOf('.')
  return point > 0 ? [lu.slice(0, point), lu.slice(point)] : [lu, '']
}

export default function RenommerPiece({ piece, onClose, onRenommee }) {
  const [base, extension] = decouper(piece.nom)
  const [saisie, setSaisie] = useState(base)
  const [enCours, setEnCours] = useState(false)
  let nom = saisie.trim()
  if (extension && nom.toLowerCase().endsWith(extension.toLowerCase())) nom = nom.slice(0, -extension.length)
  const vide = !nom.replace(/[ .]/g, '')

  const enregistrer = async () => {
    if (vide || enCours) return
    setEnCours(true)
    try {
      await recordsApi.renommerAttachment(piece.id, `${nom}${extension}`)
    } catch {
      setEnCours(false) // le refus est annoncé par l'intercepteur axios ; la saisie reste
      return
    }
    onRenommee()
    onClose()
  }

  // Pas de <form> : le volet vit dans celui d'une fiche, qu'« Entrée » enregistrerait.
  return (
    <Fenetre titre={`Renommer « ${base}${extension} »`} onClose={onClose}
      description={extension ? `L’extension ${extension} est gardée.` : 'Le fichier ne change pas.'}>
      <Input autoFocus aria-label={`Nouveau nom de ${piece.nom}`} value={saisie} maxLength={200 - extension.length}
        onChange={(e) => setSaisie(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); enregistrer() } }} />
      {vide && <p role="alert" className="text-sm text-destructive">Donnez un nom au fichier.</p>}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>Annuler</Button>
        <Button type="button" onClick={enregistrer} loading={enCours} disabled={vide}>Enregistrer</Button>
      </DialogFooter>
    </Fenetre>
  )
}
