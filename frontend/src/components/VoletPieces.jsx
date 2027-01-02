// DT-36 — les pièces d'une fiche en UNE liste (D-PP-19) : jointes à la fiche, à
// ses devis, factures et chantiers, ou classées dans la bibliothèque. Chaque
// ligne dit d'où elle vient ; rien n'est déplacé.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Eye, Link2, Pencil, Share2, Trash2, Unlink } from 'lucide-react'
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
import RenommerPiece from './RenommerPiece'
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
  const contenu = <><Eye className="size-4 max-sm:hidden" aria-hidden="true" /> Aperçu</>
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

/** DT-48 — la cible d'une case fait 32 px, 44 au doigt. */
function Case({ nom, ...props }) {
  return (
    <label className="grid size-8 shrink-0 cursor-pointer place-items-center max-md:size-11">
      <input type="checkbox" aria-label={`Sélectionner ${nom}`} {...props} />
    </label>
  )
}

function Ligne({ piece: p, coche, onCocher, onPhoto, onSupprimer, onRenommer, onRetirer, onPartager }) {
  return (
    <li className="flex flex-wrap items-center gap-2 py-2 text-sm">
      <div className="flex min-w-[13rem] flex-1 items-center gap-2 max-sm:basis-full">
        {onCocher && <Case nom={p.nom} checked={coche} onChange={onCocher} />}
        <Vignette source={p.source} id={p.id} mime={p.mime} />
        <a href={p.url} target="_blank" rel="noopener noreferrer" aria-label={p.nom}
          className="att-name grid min-w-0 flex-1 content-center text-foreground hover:underline">
          <NomDeFichier nom={p.nom} className="font-medium" />
          <span className="text-xs text-muted-foreground">{provenance(p)}</span>
        </a>
      </div>
      {/* Les gestes d'une pièce restent ensemble : une seule rangée sous le nom quand la place manque
          (au téléphone, les mots sans les dessins, pour que quatre gestes y tiennent). */}
      <div role="group" aria-label={`Gestes sur ${p.nom}`}
        className="flex max-w-full items-center gap-1 [&>*]:max-md:min-h-11 [&>*]:max-sm:px-2">
        <Apercu piece={p} onPhoto={onPhoto} />
        {onPartager && (
          <Button type="button" size="sm" variant="outline" aria-label={`Partager ${p.nom}`} onClick={onPartager}>
            <Share2 className="size-4 max-sm:hidden" aria-hidden="true" /> Partager
          </Button>
        )}
        {onRetirer && (
          <Button type="button" size="sm" variant="ghost" aria-label={`Retirer ${p.nom} de la fiche`} onClick={onRetirer}>
            <Unlink className="size-4 max-sm:hidden" aria-hidden="true" /> Retirer de la fiche
          </Button>
        )}
        {onRenommer && (
          <Button type="button" size="sm" variant="ghost" aria-label={`Renommer ${p.nom}`} onClick={onRenommer}>
            <Pencil className="size-4 max-sm:hidden" aria-hidden="true" /> Renommer
          </Button>
        )}
        {p.peut_retirer && (
          <IconButton type="button" variant="ghost" className="max-md:min-w-11" label={`Supprimer ${p.nom}`}
            onClick={onSupprimer}><Trash2 /></IconButton>
        )}
      </div>
    </li>
  )
}

/** DT-52 — les documents cochés partent dans UN lien (une pièce jointe ne s'envoie pas). */
function useChoix(pieces, actif) {
  const [coches, setCoches] = useState(() => new Set())
  const documents = pieces.filter((p) => p.source === 'document')
  const cochable = actif && documents.length > 1
  return {
    cochable,
    choisis: cochable ? documents.filter((d) => coches.has(d.id)) : [],
    estCoche: (id) => coches.has(id),
    basculer: (id) => setCoches((avant) => {
      const suite = new Set(avant)
      if (!suite.delete(id)) suite.add(id)
      return suite
    }),
    vider: () => setCoches(new Set()),
  }
}

function BarreChoix({ nombre, onPartager, onVider }) {
  if (!nombre) return null
  const s = nombre > 1 ? 's' : ''
  return (
    <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-lg bg-muted px-3 py-2">
      <span role="status" className="text-sm font-medium">{nombre} document{s} choisi{s}</span>
      <div className="ml-auto flex flex-wrap items-center gap-1 [&>*]:max-md:min-h-11">
        <Button type="button" size="sm" variant="ghost" onClick={onVider}>Tout décocher</Button>
        <Button type="button" size="sm" variant="outline" onClick={onPartager}>
          <Share2 className="size-4" aria-hidden="true" /> Partager
        </Button>
      </div>
    </div>
  )
}

function Aide({ pieces, peutPartager }) {
  const gestes = pieces.some((p) => p.lien || p.peut_retirer)
  const sansLien = peutPartager && pieces.some((p) => p.source === 'piece')
  if (!gestes && !sansLien) return null
  return (
    <p className="text-xs text-muted-foreground">
      {gestes && '« Retirer de la fiche » garde le document dans la bibliothèque. « Supprimer » retire la pièce jointe elle-même. '}
      {sansLien && 'Seuls les documents de la bibliothèque s’envoient par un lien.'}
    </p>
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
  const [partage, setPartage] = useState(null) // { document, autres }
  const [aRenommer, setARenommer] = useState(null)
  const peutLier = useDroitGed('ged_gerer')
  const peutPartager = usePeutEnvoyerUnLien()
  const apres = useCallback(() => { lire(); onChange?.() }, [lire, onChange])
  const { envois, noms, deposer } = useAjoutPieces(model, id, apres)
  const [relier] = useLier(apres)
  const supprimer = useSuppressionPiece(apres)
  const choix = useChoix(pieces, peutPartager)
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
      <BarreChoix nombre={choix.choisis.length} onVider={choix.vider}
        onPartager={() => setPartage({ document: choix.choisis[0], autres: choix.choisis.slice(1) })} />
      <ul className="divide-y divide-border">
        {visibles.map((p) => (
          <Ligne key={`${p.source}-${p.id}`} piece={p} onPhoto={() => setPhoto(photos.indexOf(p))}
            coche={choix.estCoche(p.id)}
            onCocher={choix.cochable && p.source === 'document' ? () => choix.basculer(p.id) : null}
            onPartager={peutPartager && p.source === 'document' ? () => setPartage({ document: p }) : null}
            onRenommer={p.source === 'piece' && p.peut_retirer ? () => setARenommer(p) : null}
            onRetirer={peutLier && p.lien ? () => retirer(p, { model, id, apres }) : null}
            onSupprimer={() => supprimer({ id: p.id, nom: p.nom, model: p.origine?.model ?? model })} />
        ))}
      </ul>
      <Aide pieces={pieces} peutPartager={peutPartager} />
      {partage && <PartageDialog {...partage} onClose={() => setPartage(null)} />}
      {aRenommer && <RenommerPiece piece={aRenommer} onRenommee={apres} onClose={() => setARenommer(null)} />}
      {lier && <LierDocumentDialog model={model} id={id} onLie={apres} onClose={() => setLier(false)} />}
      <VisionneusePhoto index={photo} onIndex={setPhoto} onFermer={() => setPhoto(null)}
        photos={photos.map((p) => ({ url: p.url, filename: p.nom, legende: provenance(p) }))} />
    </section>
  )
}
