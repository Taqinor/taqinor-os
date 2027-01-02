/* DT-14 — gestes d'une ligne de document : deux boutons visibles au plus, le
   reste sous « … », chacun avec un libellé qui dit ce qu'il fait. */
import {
  AppWindow, Download, Eye, FileSignature, FileUp, FolderInput, Info, Link2, Lock, LockOpen, MoreVertical,
  Pencil, ScanText, Share2, ShieldAlert, ShieldOff, Trash2, Workflow,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import gedApi from '../../api/gedApi'
import { Button, DropdownMenuItem, DropdownMenuSeparator } from '../../ui'
import MenuActionsLigne from '../../ui/MenuActionsLigne'
import { downloadBlobInGesture, filenameFromResponse } from '../../utils/downloadBlob'
import { adresseFaireSigner } from './advanced/useArriveeSignature'
import { usePeutEnvoyerUnLien } from './droits'
import { toastSiMuet, toutesLesPages } from './listesGed'

/** Télécharge la version en vigueur ; l'onglet éventuel s'ouvre dans le geste. */
function telecharger(doc) {
  const fichier = downloadBlobInGesture()
  return toutesLesPages(gedApi.getVersions, { document: doc.id })
    .then((versions) => {
      const courante = [...versions].sort((a, b) => (b.version || 0) - (a.version || 0))[0]
      if (!courante) throw new Error('aucune version')
      return gedApi.telechargerVersion(courante.id)
    })
    .then((res) => fichier.deliver(res.data, filenameFromResponse(res, doc.nom)))
    .catch((err) => { fichier.win?.close(); toastSiMuet(err, 'Ce document n’a aucun fichier à télécharger.') })
}

function Geste({ icone, libelle, onSelect, ...props }) {
  const Icone = icone
  return <DropdownMenuItem onSelect={onSelect} {...props}><Icone /> {libelle}</DropdownMenuItem>
}

/* ADRG75 — réserver et prévenir exigent `ged_gerer` ; lever reste ouvert. */
function GestesDeVerrou({ doc, gestes, peutGerer }) {
  const prevenu = doc.est_verrouille_avertissement
  return (
    <>
      {doc.is_locked && <Geste icone={LockOpen} libelle="Libérer le document" onSelect={() => gestes.liberer(doc)} />}
      {!doc.is_locked && peutGerer && (
        <Geste icone={Lock} libelle="Réserver : moi seul le remplace" onSelect={() => gestes.reserver(doc)} />
      )}
      {prevenu && <Geste icone={ShieldOff} libelle="Retirer l'avertissement" onSelect={() => gestes.prevenir(doc)} />}
      {!prevenu && peutGerer && (
        <Geste icone={ShieldAlert} libelle="Avertir : ne pas modifier" onSelect={() => gestes.prevenir(doc)} />
      )}
    </>
  )
}

export default function DocumentActions({ doc, gestes, peutGerer }) {
  const peutPartager = usePeutEnvoyerUnLien()
  const aller = useNavigate()
  return (
    <div className="flex flex-wrap items-center gap-0.5 md:flex-nowrap md:justify-end">
      {peutPartager ? (
        <Button size="sm" variant="ghost" aria-label={`Partager ${doc.nom}`} onClick={() => gestes.partager(doc)}>
          <Share2 className="size-4" aria-hidden="true" /> Partager
        </Button>
      ) : (
        <Button size="sm" variant="ghost" aria-label={`Aperçu de ${doc.nom}`} onClick={() => gestes.apercu(doc)}>
          <Eye className="size-4" aria-hidden="true" /> Aperçu
        </Button>
      )}
      <Button size="sm" variant="ghost" aria-label={`Télécharger ${doc.nom}`} onClick={() => telecharger(doc)}>
        <Download className="size-4" aria-hidden="true" /> Télécharger
      </Button>
      <MenuActionsLigne declencheur={
        <Button size="sm" variant="ghost" className="max-md:min-w-11" aria-label={`Plus d'actions pour ${doc.nom}`}>
          <MoreVertical className="size-4" aria-hidden="true" />
        </Button>
      }>
        {peutPartager && <Geste icone={Eye} libelle="Aperçu" onSelect={() => gestes.apercu(doc)} />}
        {peutPartager && <Geste icone={FileSignature} libelle="Faire signer…" onSelect={() => aller(adresseFaireSigner(doc))} />}
        {peutGerer && <>
          <Geste icone={Link2} libelle="Lier à une fiche…" onSelect={() => gestes.lier(doc)} />
          <Geste icone={FolderInput} libelle="Déplacer vers…" onSelect={() => gestes.deplacer(doc)} />
        </>}
        <Geste icone={Info} libelle="Détails" onSelect={() => gestes.details(doc)} />
        {peutGerer && <>
          <DropdownMenuSeparator />
          <Geste icone={Pencil} libelle="Modifier…" onSelect={() => gestes.modifier(doc)} />
          <Geste icone={FileUp} libelle="Nouvelle version…" onSelect={() => gestes.nouvelleVersion(doc)} />
          {gestes.office && <Geste icone={AppWindow} libelle="Ouvrir dans l'éditeur (Office)" onSelect={() => gestes.office(doc)} />}
          {gestes.ocr && <Geste icone={ScanText} libelle="Lire le texte du scan (OCR)" onSelect={() => gestes.ocr(doc)} />}
          <Geste icone={Workflow} libelle="Cycle de vie…" onSelect={() => gestes.cycleVie(doc)} />
          <DropdownMenuSeparator />
        </>}
        <GestesDeVerrou doc={doc} gestes={gestes} peutGerer={peutGerer} />
        {peutGerer && <>
          <DropdownMenuSeparator />
          <Geste icone={Trash2} libelle="Mettre à la corbeille" className="text-destructive"
            onSelect={() => gestes.corbeille(doc)} />
        </>}
      </MenuActionsLigne>
    </div>
  )
}
