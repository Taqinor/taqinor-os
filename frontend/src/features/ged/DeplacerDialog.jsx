/* DT-48 — « Déplacer vers… » : un document change de dossier sans souris, et
   « Annuler » le remet où il était. */
import { useState } from 'react'
import { Folder, Loader2 } from 'lucide-react'
import gedApi from '../../api/gedApi'
import {
  Button, Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, toast,
} from '../../ui'
import { DUREE_ANNULER_MS } from './annulerCorbeille'
import { toastSiMuet } from './listesGed'
import { buildFolderTree, flattenVisible } from './tree.js'

/** Déplace, ou dit pourquoi le serveur a refusé. */
async function deplacer(doc, folder) {
  const { data } = await gedApi.operationsLot({ documents: [doc.id], operation: 'deplacer', params: { folder } })
  const refus = data?.erreurs?.[0]
  if (refus) throw new Error(refus.erreur ?? refus.detail ?? 'Déplacement refusé.')
}

function annoncer(doc, dossier, onDone) {
  const annuler = () => deplacer(doc, doc.folder)
    .then(() => { toast.success('Document remis dans son dossier.'); onDone() })
    .catch((err) => toastSiMuet(err, err.message))
  toast.success(`« ${doc.nom} » est maintenant dans « ${dossier.nom} ».`, {
    duration: DUREE_ANNULER_MS, action: { label: 'Annuler', onClick: annuler },
  })
}

export default function DeplacerDialog({ document: doc, folders, onClose, onDone }) {
  const [enCours, setEnCours] = useState(null)
  const dossiers = flattenVisible(buildFolderTree(folders), new Set(folders.map((f) => f.id)))
  const vers = async (dossier) => {
    setEnCours(dossier.id)
    try {
      await deplacer(doc, dossier.id)
      annoncer(doc, dossier, onDone)
      onClose()
      onDone()
    } catch (err) {
      toastSiMuet(err, err.message)
      setEnCours(null)
    }
  }
  return (
    <Dialog open onOpenChange={(ouvert) => { if (!ouvert) onClose() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Déplacer vers…</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">{doc.nom}</DialogDescription>
        </DialogHeader>
        <ul aria-label="Dossiers de l'armoire" className="grid max-h-[50vh] gap-0.5 overflow-y-auto">
          {dossiers.map((d) => (
            <li key={d.id}>
              <Button type="button" variant="ghost" size="sm" className="w-full justify-start" style={{ paddingInlineStart: `${d.depth * 16 + 8}px` }}
                disabled={d.id === doc.folder || enCours != null} onClick={() => vers(d)}>
                {enCours === d.id ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Folder className="size-4" aria-hidden="true" />}
                <span className="truncate">{d.nom}{d.id === doc.folder ? ' (dossier actuel)' : ''}</span>
              </Button>
            </li>
          ))}
        </ul>
        <DialogFooter>
          <DialogClose asChild><Button type="button" variant="ghost">Annuler</Button></DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
