// DT-50 — ce que la fiche attend d'une personne sans compte : la ligne
// « attendue », le lien à lui envoyer, puis « reçue » quand le fichier arrive.
import { useCallback, useEffect, useState } from 'react'
import { CircleCheck, Clock, Copy, FilePlus2, X } from 'lucide-react'
import gedApi from '../../api/gedApi'
import { Button, IconButton, Input, Label } from '../../ui'
import { toast, useConfirmDialog } from '../../ui/confirm'
import { formatDate } from '../../lib/format'
import DialogueFormulaire from './advanced/DialogueFormulaire'
import { usePeutEnvoyerUnLien } from './droits'
import { copierAdresse } from './dureeLien'
import { toastSiMuet } from './listesGed'
import PiecesAttendues from './PiecesAttendues'

async function copierLien(adresse, debut = '') {
  const url = `${window.location.origin}${adresse}`
  if (await copierAdresse(url)) toast.success(`${debut}Lien copié, à envoyer à la personne.`)
  // Presse-papiers refusé par le navigateur : l'adresse se lit et se copie à la main.
  else toast.message(`${debut}Adresse à envoyer : ${url}`)
}

function DemanderDialog({ model, id, piece, onClose, onCree }) {
  const [libelle, setLibelle] = useState(piece)
  const [echeance, setEcheance] = useState('')
  const [envoi, setEnvoi] = useState(false)

  const demander = async () => {
    setEnvoi(true)
    try {
      const { data } = await gedApi.demanderPiece({ model, id, libelle: libelle.trim(), echeance: echeance || null })
      onCree()
      onClose()
      await copierLien(data.adresse, 'Demande créée. ')
    } catch (err) { toastSiMuet(err, 'La demande n’a pas pu être créée.') } finally { setEnvoi(false) }
  }

  return (
    <DialogueFormulaire titre="Demander une pièce" libelle="Demander et copier le lien"
      onClose={onClose} submit={demander} saving={envoi || !libelle.trim()}
      libelleEnCours={envoi ? 'Création…' : 'Demander et copier le lien'}>
      <p className="text-sm text-muted-foreground">
        La personne dépose son fichier par le lien, sans compte. Il arrive sur cette fiche.
      </p>
      <div className="grid gap-1.5">
        <Label htmlFor="piece-demandee">Quelle pièce ?</Label>
        <Input id="piece-demandee" maxLength={200} placeholder="Carte d'identité, recto et verso"
          value={libelle} onChange={(e) => setLibelle(e.target.value)} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="piece-echeance">Pour quand ? (facultatif)</Label>
        <Input id="piece-echeance" type="date" className="w-auto justify-self-start"
          value={echeance} onChange={(e) => setEcheance(e.target.value)} />
      </div>
    </DialogueFormulaire>
  )
}

const aujourdhui = () => new Date().toLocaleDateString('sv-SE')

function etatDe(d) {
  if (d.recue) return 'reçue'
  if (!d.echeance) return 'attendue'
  return d.echeance < aujourdhui() ? `en retard, attendue le ${formatDate(d.echeance)}` : `attendue pour le ${formatDate(d.echeance)}`
}

function LigneDemandee({ demande: d, fichier, onAnnuler }) {
  const Icone = d.recue ? CircleCheck : Clock
  return (
    <li className="flex flex-wrap items-center gap-2 rounded-md border border-dashed border-border px-3 py-2 text-sm">
      <Icone className={`size-4 shrink-0 ${d.recue ? 'text-success' : 'text-warning'}`} aria-hidden="true" />
      <span className="min-w-[8rem] flex-1 [overflow-wrap:anywhere]">
        <span className="font-medium">{d.libelle}</span>
        <span className="text-muted-foreground"> · {etatDe(d)}{fichier ? ` : ${fichier}` : ''}</span>
      </span>
      {d.adresse && (
        <Button type="button" size="sm" variant="outline" aria-label={`Copier le lien : ${d.libelle}`}
          onClick={() => copierLien(d.adresse)}>
          <Copy aria-hidden="true" /> Copier le lien
        </Button>
      )}
      {d.peut_annuler && (
        <IconButton type="button" variant="ghost" label={`Annuler la demande : ${d.libelle}`} onClick={onAnnuler}><X /></IconButton>
      )}
    </li>
  )
}

/** `pieces` : celles que la fiche montre ; quand elles changent, ce qui manque se relit. */
export default function PiecesDemandees({ model, id, pieces }) {
  const [lu, setLu] = useState({ demandes: [], panne: false })
  const [demandee, setDemandee] = useState(null) // libellé proposé ; null : fenêtre fermée
  const peutDemander = usePeutEnvoyerUnLien()
  const { confirm } = useConfirmDialog()
  const lire = useCallback(() => gedApi.getPiecesDemandees({ model, id })
    .then((r) => setLu({ demandes: r.data, panne: false }))
    .catch(() => setLu((avant) => ({ ...avant, panne: true }))), [model, id])
  useEffect(() => { lire() }, [lire])

  const attendues = lu.demandes.filter((d) => !d.recue)
  const recues = lu.demandes.filter((d) => d.recue)
  const nomDuFichier = (d) => (pieces ?? []).find((p) => p.source === 'document' && p.id === d.document)?.nom

  const annuler = async (demande) => {
    const ok = await confirm({
      title: 'Annuler cette demande ?',
      description: `« ${demande.libelle} » ne sera plus attendue et le lien envoyé ne marchera plus.`,
      confirmLabel: 'Annuler la demande', cancelLabel: 'Garder', destructive: true,
    })
    if (!ok) return
    try { await gedApi.annulerDemandePiece(demande.id) } catch (err) {
      toastSiMuet(err, 'La demande n’a pas pu être annulée.')
    }
    lire()
  }

  return (
    <>
      {model === 'installations.installation' && (
        <PiecesAttendues model={model} id={id} pieces={pieces} demandes={lu.demandes}
          onDemander={peutDemander ? setDemandee : null} />
      )}
      {peutDemander && (
        <Button type="button" size="sm" variant="outline" className="self-start" onClick={() => setDemandee('')}>
          <FilePlus2 aria-hidden="true" /> Demander une pièce
        </Button>
      )}
      {lu.panne && (
        <div role="alert" className="flex items-center gap-2 text-sm text-destructive">
          Pièces demandées non chargées.
          <Button type="button" size="sm" variant="outline" onClick={lire}>Réessayer</Button>
        </div>
      )}
      {attendues.length > 0 && (
        <ul className="grid gap-1.5" aria-label="Pièces demandées">
          {attendues.map((d) => <LigneDemandee key={d.id} demande={d} onAnnuler={() => annuler(d)} />)}
        </ul>
      )}
      {recues.length > 0 && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
            <CircleCheck className="size-4 shrink-0 text-success" aria-hidden="true" />
            {recues.length > 1 ? `${recues.length} pièces demandées reçues` : '1 pièce demandée reçue'}
          </summary>
          <ul className="grid gap-1.5" aria-label="Pièces demandées reçues">
            {recues.map((d) => <LigneDemandee key={d.id} demande={d} fichier={nomDuFichier(d)} />)}
          </ul>
        </details>
      )}
      {demandee !== null && (
        <DemanderDialog model={model} id={id} piece={demandee} onClose={() => setDemandee(null)} onCree={lire} />
      )}
    </>
  )
}
