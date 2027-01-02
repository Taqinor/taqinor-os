import { useState } from 'react'
import documentsApi from '../../../api/documentsApi'
import { apiErrorMessage } from '../../../lib/apiError'
import {
  Button, Checkbox, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '../../../ui'
import { toast } from '../../../ui/confirm'

/* DT-53 — le dossier de remise se compose : tout est coché, on écarte ce qu'on
   ne remet pas. Le serveur dit ce qui existe ; rien n'est créé pour l'occasion. */
export default function DossierRemise({ installation: { id, reference }, pret, motif, ouvrirApercu }) {
  const [pieces, setPieces] = useState(null) // null : fenêtre fermée
  const [ecartees, setEcartees] = useState(() => new Set())
  const [lecture, setLecture] = useState(false)

  const choisir = async () => {
    setLecture(true)
    try {
      const { data } = await documentsApi.piecesDossierRemise(id)
      setEcartees(new Set())
      setPieces(data)
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Le contenu du dossier n’a pas pu être lu. Réessayez.'))
    } finally { setLecture(false) }
  }
  const basculer = (cle) => setEcartees((avant) => {
    const suite = new Set(avant)
    if (!suite.delete(cle)) suite.add(cle)
    return suite
  })
  const ouvrir = () => {
    const gardees = pieces.map((p) => p.cle).filter((cle) => !ecartees.has(cle))
    setPieces(null)
    ouvrirApercu('Dossier de remise', `dossier-remise-${reference}.pdf`, () => documentsApi.dossierRemise(id, gardees))
  }

  return (
    <>
      <Button size="sm" variant="outline" disabled={!pret} title={motif} loading={lecture} onClick={choisir}>
        Dossier de remise
      </Button>
      {pieces && (
        <Dialog open onOpenChange={(ouverte) => { if (!ouverte) setPieces(null) }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Dossier de remise</DialogTitle>
              <DialogDescription>
                La fiche de l’installation ouvre le dossier. Décochez ce que vous ne remettez pas au client.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-1">
              {pieces.map(({ cle, libelle }) => (
                <label key={cle} className="flex min-h-11 items-center gap-2 text-sm">
                  <Checkbox style={{ minHeight: 0 }} checked={!ecartees.has(cle)} onCheckedChange={() => basculer(cle)} /> {libelle}
                </label>
              ))}
            </div>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setPieces(null)}>Annuler</Button>
              <Button onClick={ouvrir}>Ouvrir le dossier</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
