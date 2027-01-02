// N1 — les liens d'une demande de signature, et ce que le serveur a vraiment
// fait : courriel parti, ou rien, et c'est alors au bureau d'envoyer le lien.
import { Copy } from 'lucide-react'
import {
  Button, Dialog, DialogFooter, DialogHeader, DialogTitle, Input, toast,
} from '../../../ui'
import { copierAdresse } from '../dureeLien'
import { liensDe } from './liensSignature'
import ContenuFenetre from '../ContenuFenetre'

async function copier(lien) {
  if (await copierAdresse(lien)) toast.success('Lien de signature copié.')
  else toast.error('Copie impossible : sélectionnez le lien et copiez-le.')
}

function LienDe({ personne: p }) {
  return (
    <li className="grid gap-1.5">
      <span className="font-medium">{p.nom}</span>
      {p.parti === true && <span className="text-muted-foreground">Le courriel est parti à {p.email}.</span>}
      {p.parti === false && (
        <span role="alert" className="text-destructive">
          Aucun courriel n&apos;est parti. Copiez ce lien et envoyez-le vous-même à cette personne.
        </span>
      )}
      <Input readOnly value={p.lien} aria-label={`Lien de signature de ${p.nom}`} onFocus={(e) => e.target.select()} />
      <Button type="button" variant={p.parti === false ? 'default' : 'outline'} className="justify-self-start"
        aria-label={`Copier le lien de signature de ${p.nom}`} onClick={() => copier(p.lien)}>
        <Copy aria-hidden="true" /> Copier le lien
      </Button>
    </li>
  )
}

export default function LiensASigner({ demande }) {
  const liens = liensDe(demande)
  return (
    <div className="grid gap-3 text-sm">
      {demande.routage === 'sequentiel' && liens.length > 1 && (
        <p className="text-muted-foreground">
          Chaque signataire signe à son tour : un lien ouvert trop tôt demande de revenir plus tard.
        </p>
      )}
      <ul className="grid gap-4">{liens.map((p) => <LienDe key={p.cle} personne={p} />)}</ul>
    </div>
  )
}

export function LiensASignerDialog({ demande, titre, onClose }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <ContenuFenetre>
        <DialogHeader><DialogTitle>{titre}</DialogTitle></DialogHeader>
        <LiensASigner demande={demande} />
        <DialogFooter><Button variant="outline" onClick={onClose}>Terminer</Button></DialogFooter>
      </ContenuFenetre>
    </Dialog>
  )
}
