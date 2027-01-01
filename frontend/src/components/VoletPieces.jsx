// DT-36 — les pièces d'une fiche en UNE liste (D-PP-19) : jointes à la fiche, à
// ses devis, factures et chantiers, ou classées dans la bibliothèque. Chaque
// ligne dit d'où elle vient ; rien n'est déplacé.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Camera, Eye, FileText, Link2, Trash2, Unlink } from 'lucide-react'
import gedApi from '../api/gedApi'
import { useDroitGed } from '../features/ged/droits'
import { LierDocumentDialog } from '../features/ged/LierDialog'
import { toastSiMuet } from '../features/ged/listesGed'
import { Button, IconButton, toast } from '../ui'
import { FileUpload } from '../ui/FileUpload'
import NomDeFichier from '../ui/NomDeFichier'
import useEstTelephone from '../hooks/useEstTelephone'
import { useAjoutPieces, useSuppressionPiece } from '../hooks/usePiecesJointes'
import { formatDate } from '../lib/format'
import BoutonsPhotoFichier from './BoutonsPhotoFichier'
import SuiviEnvois from './SuiviEnvois'
import VisionneusePhoto from './VisionneusePhoto'

const estPhoto = (p) => (p.mime || '').startsWith('image/')
const estVente = (p) => ['ventes.devis', 'facturation.facture'].includes(p.origine?.model)
const FILTRES = [
  ['tout', 'Tout', () => true],
  ['ventes', 'Devis et factures', (p) => estVente(p) && !estPhoto(p)],
  ['photos', 'Photos', estPhoto],
  ['autres', 'Autres documents', (p) => !estVente(p) && !estPhoto(p)],
]
const VIENT = {
  'ventes.devis': 'vient du', 'installations.installation': 'vient du', 'crm.lead': 'vient du',
  'crm.client': 'vient du', 'facturation.facture': 'vient de la',
}

/** « PDF · vient du chantier CHT-202701-0003 · Hamza, 2 janvier ». */
function provenance(p) {
  const type = estPhoto(p) ? 'Photo' : (p.mime === 'application/pdf' && 'PDF')
  const origine = p.origine
    ? `${VIENT[p.origine.model] ?? 'vient de'} ${p.origine.libelle}`
    : (p.source === 'document' && 'liée depuis la bibliothèque')
  return [type, origine, [p.auteur, formatDate(p.date)].filter(Boolean).join(', ')].filter(Boolean).join(' · ')
}

function Apercu({ piece, onPhoto }) {
  const contenu = <><Eye className="size-4" aria-hidden="true" /> Aperçu</>
  const nom = `Aperçu de ${piece.nom}`
  if (estPhoto(piece)) {
    return <Button type="button" size="sm" variant="outline" aria-label={nom} onClick={onPhoto}>{contenu}</Button>
  }
  return (
    <Button size="sm" variant="outline" asChild>
      <a href={piece.url} target="_blank" rel="noopener noreferrer" aria-label={nom}>{contenu}</a>
    </Button>
  )
}

function Ligne({ piece: p, onPhoto, onSupprimer, onRetirer }) {
  const Icone = estPhoto(p) ? Camera : FileText
  return (
    <li className="flex flex-wrap items-center gap-2 py-2 text-sm">
      <span className="grid size-9 shrink-0 place-items-center rounded-md bg-muted">
        <Icone className="size-4 text-muted-foreground" aria-hidden="true" />
      </span>
      <span className="min-w-[10rem] flex-1">
        <a href={p.url} target="_blank" rel="noopener noreferrer"
          className="att-name flex min-w-0 font-medium text-foreground hover:underline">
          <NomDeFichier nom={p.nom} />
        </a>
        <span className="block text-xs text-muted-foreground">{provenance(p)}</span>
      </span>
      <Apercu piece={p} onPhoto={onPhoto} />
      {onRetirer && (
        <Button type="button" size="sm" variant="ghost" aria-label={`Retirer ${p.nom} de la fiche`} onClick={onRetirer}>
          <Unlink className="size-4" aria-hidden="true" /> Retirer de la fiche
        </Button>
      )}
      {p.peut_retirer && (
        <IconButton variant="ghost" label={`Supprimer ${p.nom}`} onClick={onSupprimer}><Trash2 /></IconButton>
      )}
    </li>
  )
}

function Filtres({ pieces, filtre, onFiltre }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Montrer">
      {FILTRES.map(([cle, libelle, garde]) => (
        <Button key={cle} type="button" size="sm" variant={filtre === cle ? 'secondary' : 'outline'}
          aria-pressed={filtre === cle} onClick={() => onFiltre(cle)}>
          {libelle} <span className="text-muted-foreground">{pieces.filter(garde).length}</span>
        </Button>
      ))}
    </div>
  )
}

/** Les pièces de la fiche ; `etat` : lecture | pret | panne. */
function usePieces(model, id) {
  const [lu, setLu] = useState({ pieces: [], etat: 'lecture' })
  const lire = useCallback(() => gedApi.getPieces({ model, id })
    .then((r) => setLu({ pieces: r.data, etat: 'pret' }))
    .catch(() => setLu((avant) => ({ ...avant, etat: 'panne' }))), [model, id])
  useEffect(() => { lire() }, [lire])
  return { ...lu, lire }
}

/** DT-37 — coupe le lien : le document reste dans la bibliothèque. */
function retirer(piece, { model, id, apres }) {
  return gedApi.deleteLien(piece.lien).then(() => {
    apres()
    toast.success(`« ${piece.nom} » n'est plus sur la fiche. Il reste dans la bibliothèque.`, {
      action: {
        label: 'Annuler',
        onClick: () => gedApi.createLien({ document: piece.id, model, id }).then(apres, toastSiMuet),
      },
    })
  }, (err) => toastSiMuet(err, 'Le document n’a pas pu être retiré.'))
}

export default function VoletPieces({ model, id, onChange }) {
  const telephone = useEstTelephone()
  const { pieces, etat, lire } = usePieces(model, id)
  const [filtre, setFiltre] = useState('tout')
  const [photo, setPhoto] = useState(null)
  const [lier, setLier] = useState(false)
  const peutLier = useDroitGed('ged_gerer')
  const apres = useCallback(() => { lire(); onChange?.() }, [lire, onChange])
  const { envois, deposer } = useAjoutPieces(model, id, apres)
  const supprimer = useSuppressionPiece(apres)
  const visibles = useMemo(() => pieces.filter(FILTRES.find(([cle]) => cle === filtre)[2]), [pieces, filtre])
  const photos = visibles.filter(estPhoto)

  return (
    <section aria-label="Pièces" className="flex flex-col gap-3">
      {telephone ? <BoutonsPhotoFichier {...deposer} /> : <FileUpload {...deposer} multiple busy={envois.enCours} />}
      <SuiviEnvois envois={envois} />
      {peutLier && (
        <Button type="button" size="sm" variant="outline" className="self-start" onClick={() => setLier(true)}>
          <Link2 className="size-4" aria-hidden="true" /> Lier un document existant
        </Button>
      )}
      {pieces.length > 0 && <Filtres pieces={pieces} filtre={filtre} onFiltre={setFiltre} />}
      {etat === 'lecture' && <p role="status" className="text-sm text-muted-foreground">Chargement des pièces…</p>}
      {etat === 'panne' && (
        <div role="alert" className="flex items-center gap-2 text-sm text-destructive">
          Pièces jointes non chargées.
          <Button type="button" size="sm" variant="outline" onClick={lire}>Réessayer</Button>
        </div>
      )}
      {etat === 'pret' && visibles.length === 0 && (
        <p className="text-sm text-muted-foreground">{pieces.length ? 'Aucune pièce de ce type.' : 'Aucune pièce pour le moment.'}</p>
      )}
      <ul className="divide-y divide-border">
        {visibles.map((p) => (
          <Ligne key={`${p.source}-${p.id}`} piece={p} onPhoto={() => setPhoto(photos.indexOf(p))}
            onRetirer={peutLier && p.lien ? () => retirer(p, { model, id, apres }) : null}
            onSupprimer={() => supprimer({ id: p.id, nom: p.nom, model: p.origine?.model ?? model })} />
        ))}
      </ul>
      {pieces.some((p) => p.lien || p.peut_retirer) && (
        <p className="text-xs text-muted-foreground">
          « Retirer de la fiche » garde le document dans la bibliothèque. « Supprimer » retire la pièce jointe elle-même.
        </p>
      )}
      {lier && <LierDocumentDialog model={model} id={id} onLie={apres} onClose={() => setLier(false)} />}
      <VisionneusePhoto index={photo} onIndex={setPhoto} onFermer={() => setPhoto(null)}
        photos={photos.map((p) => ({ url: p.url, filename: p.nom, legende: provenance(p) }))} />
    </section>
  )
}
