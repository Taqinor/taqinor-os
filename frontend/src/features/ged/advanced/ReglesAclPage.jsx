import { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { ListShell } from '../../../ui/module'
import {
  Button, Label, Input, Select, SelectTrigger, SelectValue, SelectContent,
  SelectItem, StatusPill, toast,
} from '../../../ui'
import gedApi from '../../../api/gedApi'
import rolesApi from '../../../api/rolesApi'
import {
  toutesLesPages, resumeCondition, useChargementGed, actionAvecToast, actionsActivation,
} from './shared.js'
import DialogueFormulaire from './DialogueFormulaire.jsx'
import { toastSiMuet } from '../listesGed'
import { useConfirmDialog } from '../../../ui/confirm'
import useDroitMetier from '../../sav/useDroitMetier'

/* ============================================================================
   PACT133 — Règles d'accès par métadonnée (XGED21, couche dynamique).
   ----------------------------------------------------------------------------
   Une règle accorde un niveau d'accès à un RÔLE (jamais un utilisateur nommé)
   si une condition simple champ/valeur matche les métadonnées d'un document
   (tags/type/custom_data) — recalculée à CHAQUE LECTURE (`selectors.
   acl_effective`), aucune ligne matérialisée. Sujet d'accès documentaire :
   le dépôt le documente lui-même comme « en attente d'arbitrage du fondateur »
   — cette tâche EST cet arbitrage.
   ========================================================================== */

const OPERATEURS = [
  { value: 'eq', label: '= égal à' },
  { value: 'ne', label: '≠ différent de' },
  { value: 'in', label: 'dans la liste (valeurs séparées par ,)' },
  { value: 'not_in', label: 'absent de la liste (valeurs séparées par ,)' },
  { value: 'contains', label: 'contient' },
  { value: 'startswith', label: 'commence par' },
  { value: 'exists', label: 'est renseigné' },
]

const NIVEAUX = [
  { value: 'lecture', label: 'Lecture' },
  { value: 'ecriture', label: 'Écriture' },
  { value: 'gestion', label: 'Gestion' },
]

// Informations d'un document que le serveur sait comparer.
const CHAMPS = [
  { value: 'tags', label: 'Étiquettes' },
  { value: 'nom', label: 'Nom du document' },
  { value: 'description', label: 'Description' },
  { value: 'texte_ocr', label: 'Texte lu dans le document' },
  { value: 'custom_data', label: 'Information personnalisée' },
]
const PREFIXE_PERSO = 'custom_data.'

function champLabel(champ) {
  if (champ?.startsWith(PREFIXE_PERSO)) return `Information « ${champ.slice(PREFIXE_PERSO.length)} »`
  return CHAMPS.find((c) => c.value === champ)?.label || champ
}

function conditionLisible(groupe) {
  const feuille = groupe?.conditions?.[0]
  return resumeCondition(
    feuille && { conditions: [{ ...feuille, field: champLabel(feuille.field) }] }, OPERATEURS)
}

function niveauLabel(niveau) {
  return NIVEAUX.find((n) => n.value === niveau)?.label || niveau
}

export default function ReglesAclPage() {
  const { confirmDelete } = useConfirmDialog()
  // ADRG80 — écrire une règle d'ACL exige `ged_gouvernance` (D-ADRG-8).
  const peutGouverner = useDroitMetier('ged_gouvernance')
  const [regles, setRegles] = useState([])
  const [roles, setRoles] = useState([])
  const [showCreate, setShowCreate] = useState(false)

  const { loading, error, load } = useChargementGed(async () => {
    const [r, ro] = await Promise.all([
      // ADOC31 — toutes les pages, jamais la seule première.
      toutesLesPages(gedApi.getReglesAclMetadonnee),
      toutesLesPages(rolesApi.getRoles),
    ])
    setRegles(r.data)
    setRoles(ro.data)
  }, 'Impossible de charger les règles d’accès.')

  const columns = useMemo(() => [
    { id: 'nom', header: 'Règle', accessor: (r) => r.nom },
    { id: 'condition', header: 'Condition', accessor: (r) => conditionLisible(r.condition_group) },
    { id: 'role', header: 'Rôle cible', accessor: (r) => r.role_nom, width: 160 },
    {
      id: 'niveau', header: 'Niveau', width: 110,
      accessor: (r) => r.niveau, cell: (v) => niveauLabel(v),
    },
    { id: 'priorite', header: 'Priorité', width: 90, accessor: (r) => r.priorite },
    {
      id: 'actif', header: 'État', width: 100,
      accessor: (r) => (r.actif ? 'actif' : 'inactif'),
      cell: (v) => <StatusPill status={v} tone={v === 'actif' ? 'success' : 'neutral'} label={v === 'actif' ? 'Active' : 'Inactive'} />,
    },
  ], [])

  const toggleActif = (r) => actionAvecToast(
    () => gedApi.updateRegleAclMetadonnee(r.id, { actif: !r.actif }),
    r.actif ? 'Règle désactivée.' : 'Règle activée.', load)

  const supprimer = async (r) => await confirmDelete({ title: 'Supprimer cette règle d’accès ?', description: `La règle « ${r.nom} » sera supprimée.` }) && actionAvecToast(
    () => gedApi.deleteRegleAclMetadonnee(r.id), 'Règle supprimée.', load)

  const rowActions = (r) => actionsActivation(r, toggleActif, supprimer)

  return (
    <>
      <ListShell
        title="Règles d'accès automatiques"
        subtitle="Donnez un accès à un rôle selon les étiquettes, le nom ou le contenu d'un document."
        actions={peutGouverner && <Button onClick={() => setShowCreate(true)}><Plus /> Nouvelle règle</Button>}
        columns={columns} rows={regles} loading={loading} error={error}
        rowActions={peutGouverner ? rowActions : undefined} searchable exportName="regles-acces"
        emptyTitle="Aucune règle d’accès" emptyDescription="Créez une règle pour accorder un accès automatique par rôle."
      />

      {showCreate && (
        <CreateRegleAclDialog
          roles={roles}
          onClose={() => setShowCreate(false)}
          onDone={() => { setShowCreate(false); load() }}
        />
      )}
    </>
  )
}

// ── Dialogue ──────────────────────────────────────────────────────────────

function CreateRegleAclDialog({ roles, onClose, onDone }) {
  const [nom, setNom] = useState('')
  const [sujet, setSujet] = useState('')
  const [nomPerso, setNomPerso] = useState('')
  const [operateur, setOperateur] = useState('eq')
  const [valeur, setValeur] = useState('')
  const [roleId, setRoleId] = useState('')
  const [niveau, setNiveau] = useState('lecture')
  const [priorite, setPriorite] = useState('0')
  const [saving, setSaving] = useState(false)

  const champ = sujet !== 'custom_data' ? sujet
    : (nomPerso.trim() ? `${PREFIXE_PERSO}${nomPerso.trim()}` : '')
  const choisirSujet = (v) => { setSujet(v); setOperateur(v === 'tags' ? 'contains' : 'eq') }

  const submit = async () => {
    if (!nom.trim()) { toast.error('Nom requis.'); return }
    if (!champ) { toast.error('Indiquez sur quoi porte la règle.'); return }
    if (!roleId) { toast.error('Choisissez un rôle cible.'); return }
    setSaving(true)
    try {
      const value = ['in', 'not_in'].includes(operateur)
        ? valeur.split(',').map((v) => v.trim()).filter(Boolean)
        : (operateur === 'exists' ? true : valeur)
      await gedApi.createRegleAclMetadonnee({
        nom: nom.trim(),
        condition_group: { op: 'and', conditions: [{ field: champ, operator: operateur, value }] },
        role: roleId,
        niveau,
        priorite: Number(priorite) || 0,
      })
      toast.success('Règle créée.')
      onDone()
    } catch (err) { toastSiMuet(err) } finally { setSaving(false) }
  }

  return (
    <DialogueFormulaire titre="Nouvelle règle d'accès" onClose={onClose} submit={submit} saving={saving}>
      <div>
        <Label>Nom de la règle</Label>
        <Input aria-label="Nom de la règle" value={nom} onChange={(e) => setNom(e.target.value)} />
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <Label>Sur quoi porte la règle</Label>
          <Select value={sujet} onValueChange={choisirSujet}>
            <SelectTrigger className="w-56" aria-label="Champ de la condition"><SelectValue placeholder="Choisir…" /></SelectTrigger>
            <SelectContent>
              {CHAMPS.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {sujet === 'custom_data' && (
          <div>
            <Label htmlFor="regle-info">Nom de l’information</Label>
            <Input id="regle-info" value={nomPerso} onChange={(e) => setNomPerso(e.target.value)} className="w-56" />
          </div>
        )}
        <div>
          <Label>Comparaison</Label>
          <Select value={operateur} onValueChange={setOperateur}>
            <SelectTrigger className="w-56" aria-label="Comparaison"><SelectValue /></SelectTrigger>
            <SelectContent>
              {OPERATEURS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {operateur !== 'exists' && (
          <div>
            <Label>Valeur</Label>
            <Input aria-label="Valeur de la condition" value={valeur} onChange={(e) => setValeur(e.target.value)} className="w-40" />
          </div>
        )}
      </div>
      {sujet === 'tags' && (
        <p className="text-xs text-muted-foreground">
          Écrivez l’étiquette en minuscules, sans accents, avec des tirets à la place des espaces.
        </p>
      )}
      <div>
        <Label>Rôle cible</Label>
        <Select value={roleId} onValueChange={setRoleId}>
          <SelectTrigger aria-label="Choisir un rôle cible"><SelectValue placeholder="Choisir un rôle…" /></SelectTrigger>
          <SelectContent>
            {roles.map((r) => <SelectItem key={r.id} value={String(r.id)}>{r.nom}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label>Niveau d'accès</Label>
        <Select value={niveau} onValueChange={setNiveau}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            {NIVEAUX.map((n) => <SelectItem key={n.value} value={n.value}>{n.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label>Priorité</Label>
        <Input type="number" step="1" value={priorite} onChange={(e) => setPriorite(e.target.value)} />
      </div>
    </DialogueFormulaire>
  )
}
