import { useEffect, useMemo, useState } from 'react'
import { Plus, Trash2, History } from 'lucide-react'
import { ListShell } from '../../../ui/module'
import {
  Button, Dialog, DialogHeader, DialogTitle, Label, Input,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem, StatusPill,
  toast,
} from '../../../ui'
import { formatDateTime } from '../../../lib/format'
import gedApi from '../../../api/gedApi'
import {
  errMessage, toutesLesPages, useChargementGed, actionAvecToast, actionsActivation,
} from './shared.js'
import { PiedFermer } from './ChampsGed.jsx'
import DialogueFormulaire from './DialogueFormulaire.jsx'
import ConditionOperateurValeur, { conditionLisible, groupeCondition } from './ConditionOperateurValeur.jsx'
import { toastSiMuet } from '../listesGed'
import { CARTES_AU_DOIGT } from '../../../components/annonceAnnulable'
import { useConfirmDialog } from '../../../ui/confirm'
import ContenuFenetre from '../ContenuFenetre'

/* ============================================================================
   PACT132 — Règles de dossier : action automatique au dépôt (XGED19).
   ----------------------------------------------------------------------------
   Une règle évalue une condition SIMPLE champ/valeur (v1, `core.rules`, une
   feuille unique) contre les métadonnées d'un document déposé dans son
   dossier, et déclenche une SÉQUENCE d'actions ordonnée si elle matche —
   best-effort côté serveur (une action en échec est journalisée sans jamais
   bloquer l'upload). Le journal des dernières exécutions vient de l'action
   dédiée `regles-dossier/<id>/executions/` (lecture seule).
   ========================================================================== */

const OPERATEURS = [
  { value: 'eq', label: 'égal à' },
  { value: 'ne', label: 'différent de' },
  { value: 'gt', label: 'supérieur à' },
  { value: 'gte', label: 'supérieur ou égal à' },
  { value: 'lt', label: 'inférieur à' },
  { value: 'lte', label: 'inférieur ou égal à' },
  { value: 'in', label: 'est l’une de ces valeurs (séparées par des virgules)' },
  { value: 'not_in', label: 'n’est aucune de ces valeurs (séparées par des virgules)' },
  { value: 'contains', label: 'contient' },
  { value: 'startswith', label: 'commence par' },
  { value: 'exists', label: 'est renseigné' },
]

const TYPES_ACTION = [
  { value: 'tag', label: 'Ajouter une étiquette' },
  { value: 'deplacer', label: 'Déplacer vers un dossier' },
  { value: 'proprietaire', label: 'Assigner un propriétaire' },
  { value: 'demander_approbation', label: 'Demander une approbation' },
  { value: 'demander_signature', label: 'Demander une signature' },
]

const compteActions = (n) => (n ? `${n} action${n > 1 ? 's' : ''}` : 'Aucune action')

function actionLabel(type) {
  return TYPES_ACTION.find((t) => t.value === type)?.label || type
}

export default function ReglesDossierPage() {
  const { confirmDelete } = useConfirmDialog()
  const [regles, setRegles] = useState([])
  const [dossiers, setDossiers] = useState([])
  const [tags, setTags] = useState([])
  const [users, setUsers] = useState([])
  const [showCreate, setShowCreate] = useState(false)
  const [journalFor, setJournalFor] = useState(null)

  const { loading, error, load } = useChargementGed(async () => {
    const [r, d, t, u] = await Promise.all([
      // ADOC31 — toutes les pages, jamais la seule première.
      toutesLesPages(gedApi.getReglesDossier),
      toutesLesPages(gedApi.getDossiers),
      toutesLesPages(gedApi.getTags),
      toutesLesPages(gedApi.getUsers),
    ])
    setRegles(r.data)
    setDossiers(d.data)
    setTags(t.data)
    setUsers(u.data)
  }, 'Impossible de charger les règles de dossier.')

  const columns = useMemo(() => [
    { id: 'nom', header: 'Règle', accessor: (r) => r.nom },
    { id: 'folder', header: 'Dossier', accessor: (r) => r.folder_nom, width: 160 },
    { id: 'condition', header: 'Condition', accessor: (r) => conditionLisible(r.condition_group, OPERATEURS) },
    {
      id: 'actions_count', header: 'Actions', width: 120,
      accessor: (r) => r.actions?.length ?? 0, cell: (n) => compteActions(n),
    },
    { id: 'ordre', header: 'Ordre', width: 80, accessor: (r) => r.ordre },
    {
      id: 'actif', header: 'État', width: 100,
      accessor: (r) => (r.actif ? 'actif' : 'inactif'),
      cell: (v) => <StatusPill status={v} tone={v === 'actif' ? 'success' : 'neutral'} label={v === 'actif' ? 'Active' : 'Inactive'} />,
    },
  ], [])

  const toggleActif = (r) => actionAvecToast(
    () => gedApi.updateRegleDossier(r.id, { actif: !r.actif }),
    r.actif ? 'Règle désactivée.' : 'Règle activée.', load)

  const supprimer = async (r) => await confirmDelete({ title: 'Supprimer cette règle de dossier ?', description: `La règle « ${r.nom} » sera supprimée.` }) && actionAvecToast(
    () => gedApi.deleteRegleDossier(r.id), 'Règle supprimée.', load)

  const rowActions = (r) => [
    { id: 'journal', label: 'Historique', icon: History, onClick: () => setJournalFor(r) },
    ...actionsActivation(r, toggleActif, supprimer),
  ]

  return (
    <>
      <ListShell
        className={CARTES_AU_DOIGT}
        title="Règles de dossier"
        subtitle="Quand un document déposé dans un dossier remplit la condition, les actions prévues se font toutes seules."
        actions={<Button onClick={() => setShowCreate(true)}><Plus /> Nouvelle règle</Button>}
        columns={columns} rows={regles} loading={loading} error={error}
        rowActions={rowActions} searchable exportName="regles-dossier"
        emptyTitle="Aucune règle de dossier" emptyDescription="Créez une règle pour automatiser le classement au dépôt."
      />

      {showCreate && (
        <CreateRegleDialog
          dossiers={dossiers} tags={tags} users={users}
          onClose={() => setShowCreate(false)}
          onDone={() => { setShowCreate(false); load() }}
        />
      )}
      {journalFor && (
        <JournalDialog regle={journalFor} onClose={() => setJournalFor(null)} />
      )}
    </>
  )
}

// ── Dialogues ─────────────────────────────────────────────────────────────

function CreateRegleDialog({ dossiers, tags, users, onClose, onDone }) {
  const [folderId, setFolderId] = useState('')
  const [nom, setNom] = useState('')
  const [ordre, setOrdre] = useState('0')
  const [champ, setChamp] = useState('')
  const [operateur, setOperateur] = useState('eq')
  const [valeur, setValeur] = useState('')
  const [actions, setActions] = useState([])
  // Formulaire d'ajout d'une action.
  const [typeAction, setTypeAction] = useState('tag')
  const [paramTag, setParamTag] = useState('')
  const [paramFolder, setParamFolder] = useState('')
  const [paramUser, setParamUser] = useState('')
  const [paramNom, setParamNom] = useState('')
  const [paramEmail, setParamEmail] = useState('')
  const [saving, setSaving] = useState(false)

  const ajouterAction = () => {
    let params = {}
    if (typeAction === 'tag') {
      if (!paramTag) { toast.error('Choisissez une étiquette.'); return }
      params = { tag: paramTag }
    } else if (typeAction === 'deplacer') {
      if (!paramFolder) { toast.error('Choisissez un dossier cible.'); return }
      params = { folder: paramFolder }
    } else if (typeAction === 'proprietaire') {
      if (!paramUser) { toast.error('Choisissez un utilisateur.'); return }
      params = { user: paramUser }
    } else if (typeAction === 'demander_signature') {
      if (!paramNom.trim() || !paramEmail.trim()) { toast.error('Nom et adresse e-mail du signataire requis.'); return }
      params = { signataire_nom: paramNom.trim(), signataire_email: paramEmail.trim() }
    }
    setActions((list) => [...list, { type: typeAction, params }])
    setParamTag(''); setParamFolder(''); setParamUser(''); setParamNom(''); setParamEmail('')
  }

  const retirerAction = (i) => setActions((list) => list.filter((_, idx) => idx !== i))

  const submit = async () => {
    if (!folderId) { toast.error('Choisissez un dossier.'); return }
    if (!nom.trim()) { toast.error('Nom requis.'); return }
    if (!champ) { toast.error('Indiquez sur quoi porte la règle.'); return }
    if (operateur !== 'exists' && !valeur.trim()) { toast.error('Indiquez la valeur attendue : vide, la règle viserait tous les documents.'); return }
    if (!actions.length) { toast.error('Ajoutez au moins une action : sans action, la règle ne fait rien.'); return }
    setSaving(true)
    try {
      await gedApi.createRegleDossier({
        folder: folderId,
        nom: nom.trim(),
        ordre: Number(ordre) || 0,
        condition_group: groupeCondition(champ, operateur, valeur),
        actions,
      })
      toast.success('Règle créée.')
      onDone()
    } catch (err) { toastSiMuet(err) } finally { setSaving(false) }
  }

  return (
    <DialogueFormulaire titre="Nouvelle règle de dossier" onClose={onClose} submit={submit} saving={saving}>
      <div>
        <Label>Dossier</Label>
        <Select value={folderId} onValueChange={setFolderId}>
          <SelectTrigger aria-label="Choisir un dossier"><SelectValue placeholder="Choisir un dossier…" /></SelectTrigger>
          <SelectContent>
            {dossiers.map((d) => <SelectItem key={d.id} value={String(d.id)}>{d.nom}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label>Nom de la règle</Label>
        <Input aria-label="Nom de la règle" value={nom} onChange={(e) => setNom(e.target.value)} />
      </div>
      <div>
        <Label>Ordre de passage</Label>
        <Input type="number" step="1" value={ordre} onChange={(e) => setOrdre(e.target.value)} />
      </div>

      <p className="text-sm font-medium text-foreground">Condition (la règle s’applique quand elle est remplie)</p>
      <ConditionOperateurValeur
        setChamp={setChamp} operateurs={OPERATEURS} operateur={operateur}
        setOperateur={setOperateur} valeur={valeur} setValeur={setValeur}
      />

      <p className="text-sm font-medium text-foreground">Actions (faites l’une après l’autre)</p>
      {actions.length > 0 && (
        <ul className="flex flex-col gap-1">
          {actions.map((a, i) => (
            <li key={i} className="flex items-center justify-between text-sm">
              <span>{i + 1}. {actionLabel(a.type)}
                {a.type === 'tag' && ` — ${tags.find((t) => t.slug === a.params.tag)?.nom || a.params.tag}`}
                {a.type === 'deplacer' && ` — ${dossiers.find((d) => String(d.id) === String(a.params.folder))?.nom || a.params.folder}`}
                {a.type === 'proprietaire' && ` — ${users.find((u) => String(u.id) === String(a.params.user))?.username || a.params.user}`}
                {a.type === 'demander_signature' && ` — ${a.params.signataire_nom}`}
              </span>
              <Button variant="ghost" size="icon" type="button" aria-label={`Retirer l'action ${i + 1}`} onClick={() => retirerAction(i)}>
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <Label>Type d'action</Label>
          <Select value={typeAction} onValueChange={setTypeAction}>
            <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
            <SelectContent>
              {TYPES_ACTION.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {typeAction === 'tag' && (
          <Select value={paramTag} onValueChange={setParamTag}>
            <SelectTrigger aria-label="Choisir une étiquette" className="w-40"><SelectValue placeholder="Étiquette…" /></SelectTrigger>
            <SelectContent>
              {tags.map((t) => <SelectItem key={t.id} value={t.slug}>{t.nom}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        {typeAction === 'deplacer' && (
          <Select value={paramFolder} onValueChange={setParamFolder}>
            <SelectTrigger aria-label="Choisir un dossier cible" className="w-40"><SelectValue placeholder="Dossier…" /></SelectTrigger>
            <SelectContent>
              {dossiers.map((d) => <SelectItem key={d.id} value={String(d.id)}>{d.nom}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        {typeAction === 'proprietaire' && (
          <Select value={paramUser} onValueChange={setParamUser}>
            <SelectTrigger aria-label="Choisir un utilisateur" className="w-40"><SelectValue placeholder="Utilisateur…" /></SelectTrigger>
            <SelectContent>
              {users.map((u) => <SelectItem key={u.id} value={String(u.id)}>{u.username || u.email}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        {typeAction === 'demander_signature' && (
          <>
            <Input placeholder="Nom du signataire" value={paramNom} className="w-40" onChange={(e) => setParamNom(e.target.value)} />
            <Input placeholder="Adresse e-mail" type="email" value={paramEmail} className="w-44" onChange={(e) => setParamEmail(e.target.value)} />
          </>
        )}
        <Button variant="outline" size="sm" type="button" onClick={ajouterAction}>
          <Plus /> Ajouter l'action
        </Button>
      </div>
    </DialogueFormulaire>
  )
}

function JournalDialog({ regle, onClose }) {
  const [executions, setExecutions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    gedApi.getExecutionsRegleDossier(regle.id)
      .then((res) => setExecutions(res.data))
      .catch((err) => setError(errMessage(err, 'Impossible de charger l’historique.')))
      .finally(() => setLoading(false))
  }, [regle.id])

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <ContenuFenetre>
        <DialogHeader><DialogTitle>Historique — {regle.nom}</DialogTitle></DialogHeader>
        {loading && <p className="text-sm text-muted-foreground">Chargement…</p>}
        {error && <p className="text-sm text-destructive">{error}</p>}
        {!loading && !error && executions.length === 0 && (
          <p className="text-sm text-muted-foreground">Cette règle n’a encore été appliquée à aucun document.</p>
        )}
        {!loading && executions.length > 0 && (
          <ul className="flex flex-col gap-2">
            {executions.map((e) => (
              <li key={e.id} className="text-sm">
                <span className="font-medium">{e.document_nom || `#${e.document}`}</span>
                {' — '}
                <StatusPill status={e.declenchee ? 'declenchee' : 'non_declenchee'}
                  tone={e.declenchee ? 'success' : 'neutral'}
                  label={e.declenchee ? 'Déclenchée' : 'Non déclenchée'} />
                {' '}
                <span className="text-muted-foreground">{formatDateTime(e.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
        <PiedFermer onClose={onClose} />
      </ContenuFenetre>
    </Dialog>
  )
}
