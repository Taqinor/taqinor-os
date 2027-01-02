// DT-36 — les pièces d'une fiche en UNE liste (D-PP-19) : jointes à la fiche, à
// ses devis, factures et chantiers, ou classées dans la bibliothèque. Chaque
// ligne dit d'où elle vient ; rien n'est déplacé.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Eye, Link2, Share2, Trash2, Unlink } from 'lucide-react'
import gedApi from '../api/gedApi'
import { useDroitGed, usePeutEnvoyerUnLien } from '../features/ged/droits'
import PiecesDemandees from '../features/ged/PiecesDemandees'
import { LierDocumentDialog } from '../features/ged/LierDialog'
import { toastSiMuet } from '../features/ged/listesGed'
import useLier from '../features/ged/useLier'
import PartageDialog from '../features/ged/PartageDialog'
import { Button, IconButton } from '../ui'
import { FileUpload } from '../ui/FileUpload'
import ZoneDeDepot from '../features/ged/ZoneDeDepot'
import NomDeFichier from '../ui/NomDeFichier'
import useEstTelephone from '../hooks/useEstTelephone'
import { useAjoutPieces, useSuppressionPiece } from '../hooks/usePiecesJointes'
import { annonceAnnulable } from './annonceAnnulable'
import BoutonsPhotoFichier from './BoutonsPhotoFichier'
import { estPhoto, provenance } from './provenancePiece'
import NomsProposes from './NomsProposes'
import SuiviEnvois from './SuiviEnvois'
import Vignette from './Vignette'
import VisionneusePhoto from './VisionneusePhoto'

const estVente = (p) => ['ventes.devis', 'facturation.facture'].includes(p.origine?.model)
const FILTRES = [
  ['tout', 'Tout', () => true],
  ['ventes', 'Devis et factures', (p) => estVente(p) && !estPhoto(p)],
  ['photos', 'Photos', estPhoto],
  ['autres', 'Autres documents', (p) => !estVente(p) && !estPhoto(p)],
]
function Apercu({ piece, onPhoto }) {
  const contenu = <><Eye className="size-4" aria-hidden="true" /> Aperçu</>
  const nom = `Aperçu de ${piece.nom}`
  if (estPhoto(piece)) {
    return <Button type="button" size="sm" variant="outline" aria-label={nom} onClick={onPhoto}>{contenu}</Button>
  }
  return (
    <Button size="sm" variant="outline" className="max-md:min-h-11" asChild>
      <a href={piece.url} target="_blank" rel="noopener noreferrer" aria-label={nom}>{contenu}</a>
    </Button>
  )
}

function Ligne({ piece: p, onPhoto, onSupprimer, onRetirer, onPartager }) {
  return (
    <li className="flex flex-wrap items-center gap-2 py-2 text-sm">
      <Vignette source={p.source} id={p.id} mime={p.mime} />
      <a href={p.url} target="_blank" rel="noopener noreferrer" aria-label={p.nom}
        className="att-name grid min-w-[10rem] flex-1 content-center text-foreground hover:underline">
        <NomDeFichier nom={p.nom} className="font-medium" />
        <span className="text-xs text-muted-foreground">{provenance(p)}</span>
      </a>
      <Apercu piece={p} onPhoto={onPhoto} />
      {onPartager && p.source === 'document' && (
        <Button type="button" size="sm" variant="outline" aria-label={`Partager ${p.nom}`} onClick={onPartager}>
          <Share2 className="size-4" aria-hidden="true" /> Partager
        </Button>
      )}
      {onRetirer && (
        <Button type="button" size="sm" variant="ghost" aria-label={`Retirer ${p.nom} de la fiche`} onClick={onRetirer}>
          <Unlink className="size-4" aria-hidden="true" /> Retirer de la fiche
        </Button>
      )}
      {p.peut_retirer && (
        <IconButton type="button" variant="ghost" label={`Supprimer ${p.nom}`} onClick={onSupprimer}><Trash2 /></IconButton>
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
    annonceAnnulable(`« ${piece.nom} » n'est plus sur la fiche. Il reste dans la bibliothèque.`,
      () => gedApi.createLien({ document: piece.id, model, id }).then(apres, toastSiMuet))
  }, (err) => toastSiMuet(err, 'Le document n’a pas pu être retiré.'))
}

export default function VoletPieces({ model, id, onChange }) {
  const telephone = useEstTelephone()
  const { pieces, etat, lire } = usePieces(model, id)
  const [filtre, setFiltre] = useState('tout')
  const [photo, setPhoto] = useState(null)
  const [lier, setLier] = useState(false)
  const [partage, setPartage] = useState(null)
  const peutLier = useDroitGed('ged_gerer')
  const peutPartager = usePeutEnvoyerUnLien()
  const apres = useCallback(() => { lire(); onChange?.() }, [lire, onChange])
  const { envois, noms, deposer } = useAjoutPieces(model, id, apres)
  const [relier] = useLier(apres)
  const supprimer = useSuppressionPiece(apres)
  const visibles = useMemo(() => pieces.filter(FILTRES.find(([cle]) => cle === filtre)[2]), [pieces, filtre])
  const photos = visibles.filter(estPhoto)

  return (
    <section aria-label="Pièces" className="flex flex-col gap-3">
      {telephone ? <BoutonsPhotoFichier {...deposer} /> : <FileUpload {...deposer} aria-label="Fichiers à joindre" tabIndex={-1} multiple busy={envois.enCours}><ZoneDeDepot /></FileUpload>}
      <SuiviEnvois envois={envois} onRelier={peutLier ? (doc) => relier(doc, model, { id, label: 'cette fiche' }) : null} />
      <NomsProposes noms={noms} />
      {peutLier && (
        <Button type="button" size="sm" variant="outline" className="self-start" onClick={() => setLier(true)}>
          <Link2 className="size-4" aria-hidden="true" /> Lier un document existant
        </Button>
      )}
      <PiecesDemandees model={model} id={id} pieces={pieces} />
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
            onPartager={peutPartager ? () => setPartage(p) : null}
            onRetirer={peutLier && p.lien ? () => retirer(p, { model, id, apres }) : null}
            onSupprimer={() => supprimer({ id: p.id, nom: p.nom, model: p.origine?.model ?? model })} />
        ))}
      </ul>
      {pieces.some((p) => p.lien || p.peut_retirer) && (
        <p className="text-xs text-muted-foreground">
          « Retirer de la fiche » garde le document dans la bibliothèque. « Supprimer » retire la pièce jointe elle-même.
        </p>
      )}
      {partage && <PartageDialog document={partage} onClose={() => setPartage(null)} />}
      {lier && <LierDocumentDialog model={model} id={id} onLie={apres} onClose={() => setLier(false)} />}
      <VisionneusePhoto index={photo} onIndex={setPhoto} onFermer={() => setPhoto(null)}
        photos={photos.map((p) => ({ url: p.url, filename: p.nom, legende: provenance(p) }))} />
    </section>
  )
}
