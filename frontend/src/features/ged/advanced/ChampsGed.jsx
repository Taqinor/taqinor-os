import { Link } from 'react-router-dom'
import {
  Button, Combobox, DialogFooter, Label, Textarea, Select, SelectTrigger, SelectValue,
  SelectContent, SelectItem,
} from '../../../ui'

/* Champs de formulaire GED partagés par les dialogues des écrans avancés
   (approbation, rétention, tags, checklist, planifications) : choix d'un
   document et commentaire optionnel. Un seul endroit — jamais recopiés. */

/* F7 — sans document à choisir, le champ le dit et mène au dépôt ; `null` =
   liste pas encore lue (lente ou en panne) : jamais annoncée vide. */
function SansDocument({ documents }) {
  if (!documents) return <p role="status" className="text-sm text-muted-foreground">La liste des documents n’est pas encore chargée.</p>
  return (
    <div role="status" className="flex flex-col items-start gap-2 text-sm text-muted-foreground">
      <p>Aucun document pour le moment. Ajoutez-en un, puis revenez ici.</p>
      <Button asChild variant="outline" size="sm"><Link to="/ged">Ajouter un document</Link></Button>
    </div>
  )
}

/* Deux documents du même nom se distinguent par leur dossier. */
const choixDeDocuments = (documents) => {
  const vus = new Set()
  const doubles = new Set(documents.map((d) => d.nom).filter((nom) => vus.has(nom) || !vus.add(nom)))
  return documents.map((d) => ({
    value: String(d.id),
    label: doubles.has(d.nom) && d.folder_nom ? `${d.nom} (dossier ${d.folder_nom})` : d.nom,
  }))
}

export function ChampDocument({
  documents, documentId, setDocumentId, disabled, ariaLabel,
}) {
  if (!documents?.length) return <div><Label>Document</Label><SansDocument documents={documents} /></div>
  return (
    <div>
      <Label>Document</Label>
      <Combobox options={choixDeDocuments(documents)} value={documentId || null} onChange={setDocumentId}
        disabled={disabled} clearable={false} aria-label={ariaLabel} placeholder="Choisir un document…"
        searchPlaceholder="Chercher par nom…" emptyText="Aucun document ne porte ce nom." />
    </div>
  )
}

export function ChampCommentaire({ commentaire, setCommentaire }) {
  return (
    <div>
      <Label>Commentaire (optionnel)</Label>
      <Textarea value={commentaire} onChange={(e) => setCommentaire(e.target.value)} rows={3} />
    </div>
  )
}

export function ChampDescription({ description, setDescription }) {
  return (
    <div>
      <Label>Description (optionnelle)</Label>
      <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
    </div>
  )
}

export function ChampCabinet({
  label = 'Armoire', cabinets, cabinetId, setCabinetId, ariaLabel,
}) {
  return (
    <div>
      <Label>{label}</Label>
      <Select value={cabinetId} onValueChange={setCabinetId}>
        <SelectTrigger aria-label={ariaLabel}><SelectValue placeholder="Choisir une armoire…" /></SelectTrigger>
        <SelectContent>
          {cabinets.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.nom}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )
}

/** Pied d'un dialogue de consultation : un seul bouton « Fermer ». */
export function PiedFermer({ onClose }) {
  return (
    <DialogFooter>
      <Button variant="outline" onClick={onClose}>Fermer</Button>
    </DialogFooter>
  )
}
