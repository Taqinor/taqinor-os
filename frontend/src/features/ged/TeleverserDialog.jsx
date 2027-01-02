/* Téléverser dans un dossier de la bibliothèque — un ou plusieurs fichiers
   (DT-31) : chacun a son état, celui qui ne passe pas dit pourquoi. */
import { useCallback, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import gedApi from '../../api/gedApi'
import useEnvois from '../../hooks/useEnvois'
import { photoAEnvoyer } from '../../lib/photoAEnvoyer'
import { nomPropose } from '../../lib/nomParlant'
import { documentDejaLa } from './dejaLa'
import SuiviEnvois from '../../components/SuiviEnvois'
import {
  Button, Dialog, DialogHeader, DialogTitle, DialogDescription,
  DialogFooter, DialogClose, Input, Textarea, FileUpload, toast,
} from '../../ui'
import { buildFolderTree, flattenVisible } from './tree.js'
import ContenuFenetre from './ContenuFenetre'
import ZoneDeDepot from './ZoneDeDepot'

const MAX_SIZE = 10 * 1024 * 1024
const alleger = (file) => photoAEnvoyer(file, MAX_SIZE)
/* La colonne ne s'élargit jamais avec un nom long, et la liste d'envoi (dont le
   nom est coupé ailleurs, `NomDeFichier`) le montre ici sur plusieurs lignes. */
const NOMS_ENTIERS = 'grid-cols-[minmax(0,1fr)] [overflow-wrap:anywhere] [&_span[title]]:!block '
  + '[&_span[title]>span]:!inline [&_span[title]>span]:!whitespace-normal'

/** Sans dossier ouvert : la personne dit où ranger, avant d'envoyer. */
function ChoixDossier({ folders, folder, onChoisir }) {
  const dossiers = flattenVisible(buildFolderTree(folders), new Set(folders.map((f) => f.id)))
  return (
    <label className="grid gap-1 text-sm font-medium">
      Dossier
      <select className="form-control" value={folder?.id ?? ''}
        onChange={(e) => onChoisir(folders.find((f) => String(f.id) === e.target.value) ?? null)}>
        <option value="">Choisir un dossier…</option>
        {dossiers.map((d) => <option key={d.id} value={d.id}>{'\u00a0\u00a0'.repeat(d.depth)}{d.nom}</option>)}
      </select>
    </label>
  )
}

/** Plusieurs fichiers d'un coup : ceux dont le nom ne dit rien reçoivent celui
    du dossier, relu ici avant l'envoi ; les autres gardent le leur. */
function NomsDuDepot({ proposes, garder, onGarder }) {
  const combien = proposes.length
  if (!combien) return null
  return (
    <div className="grid gap-1 rounded-lg border border-border p-3 text-sm">
      <p className="font-medium">
        {garder ? 'Les noms d’origine sont gardés.' : combien > 1 ? `${combien} noms plus clairs proposés` : '1 nom plus clair proposé'}
      </p>
      {!garder && (
        <ul aria-label="Noms proposés" className="grid max-h-40 gap-1 overflow-y-auto text-muted-foreground">
          {proposes.map((nom, i) => <li key={`${i}-${nom}`} className="break-words">{nom}</li>)}
        </ul>
      )}
      <Button type="button" size="sm" variant="ghost" className="justify-self-start max-md:min-h-11" onClick={() => onGarder(!garder)}>
        {garder ? 'Prendre les noms proposés' : 'Garder les noms d’origine'}
      </Button>
    </div>
  )
}

function Formulaire({ folder, onUploaded, fermer, onRelier, children }) {
  const [choix, setChoix] = useState([])
  const [refus, setRefus] = useState([])
  const [nom, setNom] = useState('')
  const [garder, setGarder] = useState(false)
  const [description, setDescription] = useState('')
  const envoyerUn = useCallback((file, _avancement, champs) => (
    gedApi.uploadDocument({ folder: folder.id, file, ...champs })), [folder])
  const ecartes = useRef(0)
  const apres = useCallback((arrives, rates) => {
    onUploaded?.()
    if (rates || ecartes.current) return // la liste reste : elle dit ce qui manque
    const ou = children ? ` dans « ${folder.nom} »` : ''
    toast.success(arrives > 1 ? `${arrives} documents téléversés${ou}.` : `Document téléversé${ou}.`)
    fermer()
  }, [onUploaded, fermer, children, folder])
  const envois = useEnvois(envoyerUn, apres, documentDejaLa, alleger)

  const choisir = (fichiers, refuses) => {
    setChoix(fichiers)
    setGarder(false)
    setRefus(refuses)
    setNom(fichiers.length === 1 ? (nomPropose(fichiers[0].name, folder?.nom) ?? fichiers[0].name) : '')
  }
  const plusieurs = choix.length > 1
  const proposer = (fichier) => (plusieurs ? nomPropose(fichier.name, folder?.nom) : null)
  const submit = (e) => {
    e.preventDefault()
    if (!choix.length || !folder || envois.enCours) return
    ecartes.current = refus.length
    // Une seule série : chaque fichier part avec le nom relu à l'écran.
    choix.forEach((fichier, i) => envois.ajouter([fichier], {
      contexte: { nom: (plusieurs ? (!garder && proposer(fichier)) || '' : nom.trim()), description: description.trim() },
      refus: i ? [] : refus,
    }))
    choisir([], [])
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-[minmax(0,1fr)] gap-3">
      {children}
      <FileUpload accept="application/pdf,image/png,image/jpeg,image/webp" multiple
        maxSize={MAX_SIZE} allegees aria-label="Fichiers à téléverser" tabIndex={-1} disabled={envois.enCours} onChoix={choisir}>
        <ZoneDeDepot />
      </FileUpload>
      {refus.map(({ file, error }) => <p key={file.name} role="alert" className="text-sm text-destructive">{error}</p>)}
      {choix.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {choix.length === 1 ? 'Fichier choisi' : `${choix.length} fichiers choisis`} :{' '}
          <span className="break-words font-medium text-foreground">{choix.map((f) => f.name).join(', ')}</span>
        </p>
      )}
      <NomsDuDepot proposes={choix.map(proposer).filter(Boolean)} garder={garder} onGarder={setGarder} />
      {choix.length <= 1 && (
        <Input aria-label="Nom du document" className="max-md:min-h-11"
          placeholder="Nom du document (par défaut : nom du fichier)"
          value={nom} onChange={(e) => setNom(e.target.value)} />
      )}
      {/* DT-56 — un nom parlant est proposé ; l'ancien se reprend d'un geste. */}
      {choix.length === 1 && nom !== choix[0].name && (
        <Button type="button" size="sm" variant="ghost" className="justify-self-start" onClick={() => setNom(choix[0].name)}>
          Garder le nom d’origine
        </Button>
      )}
      <Textarea aria-label="Description" rows={2}
        placeholder="Description (optionnel)"
        value={description} onChange={(e) => setDescription(e.target.value)} />
      <SuiviEnvois envois={envois} onRelier={onRelier} />
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="ghost">Fermer</Button>
        </DialogClose>
        <Button type="submit" disabled={!choix.length || !folder || envois.enCours}>
          {envois.enCours ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
          Téléverser
        </Button>
      </DialogFooter>
    </form>
  )
}

/** `onRelier(document)` : relier à une fiche le document identique déjà rangé. */
export default function TeleverserDialog({ open, onOpenChange, folder, folders = [], onUploaded, onRelier }) {
  const [choisi, setChoisi] = useState(null)
  const dossier = folder ?? choisi
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ContenuFenetre className={NOMS_ENTIERS}>
        <DialogHeader>
          <DialogTitle>Téléverser des documents</DialogTitle>
          <DialogDescription>{folder ? `Dans le dossier « ${folder.nom} ».` : 'Choisissez le dossier, puis les fichiers.'}</DialogDescription>
        </DialogHeader>
        {/* Monté à l'ouverture : chaque envoi repart d'un formulaire vide. */}
        <Formulaire folder={dossier} onUploaded={onUploaded} fermer={() => onOpenChange(false)} onRelier={onRelier}>
          {folder ? null : <ChoixDossier folders={folders} folder={choisi} onChoisir={setChoisi} />}
        </Formulaire>
      </ContenuFenetre>
    </Dialog>
  )
}
