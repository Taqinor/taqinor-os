import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Plus, Trash2 } from 'lucide-react'
import api from '../../api/axios'
import reportingApi from '../../api/reportingApi'
import {
  Badge, Button, DataTable, EmptyState, IconButton, Input, Label, MultiSelect,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  Switch,
} from '../../ui'
import { ResponsiveDialog } from '../../ui/ResponsiveDialog'
import { useConfirmDialog, toast } from '../../ui/confirm'
import toutesLesPages from './toutesLesPages'
import { comptesProposes } from './comptesEquipe'
import { ChargementPage } from '../../ui/ChargementPage'
import PiedModaleFormulaire from '../../ui/PiedModaleFormulaire'
import { useBrouillon } from './useBrouillonGarde'
import { confirmLeaveIfDirty, isAnyFormDirty } from '../../ui/useDirtyGuard'
import { useResultatEnregistrement } from './enregistrement'
import { useEcritureSure } from './ecrituresConcurrentes'
import { ErreursChamps } from './valeursAvant'
import { Field } from './peComponents'

import EchecLecture from './EchecLecture'
import useEchecsLecture from './useEchecsLecture'
import { useNavigationGuard } from '../../hooks/useNavigationGuard'
import { nomPersonne } from './nomPersonne'

/* ============================================================================
   XPLT6 — CRUD des alertes de seuil sur KPI AGRÉGÉS (`reporting/kpi-alertes/`).
   ----------------------------------------------------------------------------
   Catalogue FERMÉ (miroir de `KpiAlerte.Kpi` côté backend) : encours échu
   total, valeur de stock totale. Chaque alerte compare le KPI calculé
   au seuil configuré (opérateur >, >=, <, <=) et notifie une fois par
   franchissement (job Beat quotidien, `deja_notifie` géré serveur — lecture
   seule ici). Réservé responsable/admin (reflète `IsResponsableOrAdmin`).
   ========================================================================== */

const KPI_LABELS = {
  dso: 'DSO (délai moyen de recouvrement, jours)',
  encours_echu_total: 'Encours client échu total (MAD)',
  valeur_stock_totale: 'Valeur de stock totale (MAD)',
}
// Proposés à la saisie : les seuls que le serveur accepte (`dso` n'est gardé
// que pour afficher une ancienne ligne).
const KPI_OPTIONS = ['encours_echu_total', 'valeur_stock_totale']

// VX236 — la valeur d'une alerte affichait un chiffre sans jamais mener à sa
// source : chaque KPI pointe vers l'écran qui le calcule réellement (DSO et
// encours échu → balance âgée ; valeur de stock → l'écran stock).
const KPI_SOURCE_ROUTE = {
  dso: '/reporting/balance-agee',
  encours_echu_total: '/reporting/balance-agee',
  valeur_stock_totale: '/stock',
}

const OPERATEUR_LABELS = { sup: '>', sup_egal: '≥', inf: '<', inf_egal: '≤' }
const OPERATEUR_OPTIONS = Object.keys(OPERATEUR_LABELS)

const ROLE_OPTIONS = [
  { value: '', label: 'Aucun rôle (utilisateurs précis uniquement)' },
  { value: 'normal', label: 'Normal' },
  { value: 'responsable', label: 'Responsable' },
  { value: 'admin', label: 'Administrateur' },
]

function nouvelleAlerte() {
  return {
    nom: '', kpi: KPI_OPTIONS[0], operateur: 'sup', seuil: '',
    destinataire_role: '', destinataires_utilisateurs: [], actif: true,
  }
}

const NOMS = {
  nom: 'Nom', kpi: 'Indicateur', operateur: 'Opérateur', seuil: 'Seuil',
  destinataire_role: 'Rôle destinataire', destinataires_utilisateurs: 'Utilisateurs destinataires',
  actif: 'Alerte active',
}

// Triés : le même choix coché dans un autre ordre n'est pas un changement.
const tri = (ids) => [...ids].sort((a, b) => a - b)

const versForm = (alerte) => ({
  nom: alerte.nom || '',
  kpi: alerte.kpi,
  operateur: alerte.operateur,
  seuil: alerte.seuil ?? '',
  destinataire_role: alerte.destinataire_role || '',
  destinataires_utilisateurs: tri(alerte.destinataires_utilisateurs || []),
  actif: alerte.actif,
})

const versCorps = (saisie) => ('seuil' in saisie
  ? { ...saisie, seuil: saisie.seuil === '' ? null : saisie.seuil } : saisie)

export default function KpiAlertesPage() {
  // Cet écran se quitte par une route : la saisie serait perdue sans question.
  useNavigationGuard(isAnyFormDirty)
  const { confirmDelete } = useConfirmDialog()
  const [alertes, setAlertes] = useState([])
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [echecs, suivre] = useEchecsLecture() // TP-11

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(nouvelleAlerte)
  const [saving, setSaving] = useState(false)
  const { recaler, modifie, lu } = useBrouillon(form, { actif: dialogOpen })
  const { erreurs, reussir, echouer, effacer } = useResultatEnregistrement(form)
  const verifier = useEcritureSure()

  const userOptions = useMemo(
    () => comptesProposes(users, editing?.destinataires_utilisateurs ?? []).map((u) => ({ value: u.id, label: nomPersonne(u) })),
    [users, editing],
  )

  const reload = () => suivre('alertes',
    toutesLesPages((params) => reportingApi.listKpiAlertes(params)).then(setAlertes))
  const lireUsers = () => suivre('users',
    toutesLesPages((params) => api.get('/users/', { params })).then(setUsers))

  useEffect(() => {
    Promise.all([reload(), lireUsers()]).then(() => setLoading(false))
    // mount-only : `reload` et `lireUsers` sont recréés à chaque rendu.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chargement unique au montage (D-ENF22)
  }, [])

  const ouvrir = (alerte, saisie) => {
    setEditing(alerte)
    setForm(saisie)
    recaler()
    reussir() // oublie les refus de la fiche précédente
    effacer()
    setDialogOpen(true)
  }
  const openCreate = () => ouvrir(null, nouvelleAlerte())
  const openEdit = (alerte) => ouvrir(alerte, versForm(alerte))

  const fermer = () => confirmLeaveIfDirty(modifie)
    .then((ok) => { if (ok) setDialogOpen(false) })

  const submit = async (e) => {
    e.preventDefault()
    if (editing && !modifie) return
    setSaving(true)
    try {
      if (editing) {
        const changes = await verifier({
          lire: () => toutesLesPages((params) => reportingApi.listKpiAlertes(params))
            .then((rows) => {
              const alerte = rows.find((a) => a.id === editing.id)
              return alerte && versForm(alerte)
            }),
          lu, saisi: form, noms: NOMS,
        })
        if (!changes) return
        await reportingApi.updateKpiAlerte(editing.id, versCorps(changes))
      } else {
        await reportingApi.createKpiAlerte(versCorps(form))
      }
      toast.success(editing ? 'Alerte mise à jour.' : 'Alerte créée.')
      setDialogOpen(false)
      reload()
    } catch (err) {
      echouer(err)
      toast.error(err?.response?.data?.detail || 'Échec de l’enregistrement.')
    } finally {
      setSaving(false)
    }
  }

  const remove = async (alerte) => {
    const ok = await confirmDelete({
      title: 'Supprimer cette alerte ?',
      description: `L'alerte « ${alerte.nom || KPI_LABELS[alerte.kpi]} » sera supprimée.`,
    })
    if (!ok) return
    reportingApi.deleteKpiAlerte(alerte.id)
      .then(() => { toast.success('Alerte supprimée.'); reload() })
      .catch(() => toast.error('Suppression impossible.'))
  }

  const columns = useMemo(() => [
    {
      id: 'nom', header: 'Alerte',
      accessor: (r) => r.nom || r.kpi_label || KPI_LABELS[r.kpi],
      cell: (v, r) => (
        <div>
          <div className="font-medium">{r.nom || r.kpi_label || KPI_LABELS[r.kpi]}</div>
          <div className="text-xs text-muted-foreground">{r.kpi_label || KPI_LABELS[r.kpi]}</div>
        </div>
      ),
    },
    {
      id: 'seuil', header: 'Condition', width: 180,
      accessor: (r) => `${r.operateur_label || OPERATEUR_LABELS[r.operateur]} ${r.seuil}`,
    },
    {
      id: 'derniere_valeur', header: 'Dernière valeur', width: 150,
      accessor: (r) => (r.derniere_valeur ?? '—'),
      // VX236 — la valeur ouvre sa source (balance âgée / stock) au lieu de
      // rester un chiffre affiché sans suite.
      cell: (v, r) => (r.derniere_valeur == null
        ? '—'
        : (
          <Link to={KPI_SOURCE_ROUTE[r.kpi] || '/reporting'} className="text-primary-text hover:underline">
            {r.derniere_valeur}
          </Link>
        )),
    },
    {
      id: 'actif', header: 'Statut', width: 120,
      accessor: (r) => (r.actif ? 'Active' : 'Inactive'),
      cell: (v, r) => <Badge tone={r.actif ? 'success' : 'neutral'}>{r.actif ? 'Active' : 'Inactive'}</Badge>,
    },
    {
      id: 'actions', header: '', width: 100, align: 'right',
      accessor: () => '',
      cell: (v, r) => (
        <div className="flex justify-end gap-1">
          <Button size="sm" variant="ghost" onClick={() => openEdit(r)}>Modifier</Button>
          <IconButton variant="ghost" label="Supprimer" onClick={() => remove(r)}>
            <Trash2 />
          </IconButton>
        </div>
      ),
    },
  // eslint-disable-next-line react-hooks/exhaustive-deps -- callbacks recréés par rendu (D-ENF22)
  ], [])

  return (
    <div className="page pe-ecran">
      <div className="page-header">
        <h1 className="page-title">Alertes KPI</h1>
        <div className="page-subtitle">
          Seuils configurables sur des indicateurs agrégés (encours échu,
          valeur de stock) — notification au franchissement.
        </div>
      </div>

      <div className="mb-4 flex justify-end">
        <Button onClick={openCreate}><Plus /> Nouvelle alerte</Button>
      </div>

      <EchecLecture erreur={echecs.users} onRetry={lireUsers} />

      {loading ? (
        <ChargementPage />
      ) : echecs.alertes ? (
        <EchecLecture erreur={echecs.alertes} onRetry={reload} />
      ) : alertes.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title="Aucune alerte KPI"
          description="Créez une alerte pour être notifié quand un indicateur agrégé franchit un seuil."
          className="my-6"
        />
      ) : (
        <DataTable
          data={alertes}
          columns={columns}
          getRowId={(row) => row.id}
          searchable={false}
          pageSize={25}
          aria-label="Alertes KPI"
        />
      )}

      <ResponsiveDialog
        open={dialogOpen}
        onOpenChange={(o) => { if (!o) fermer() }}
        title={editing ? 'Modifier l’alerte KPI' : 'Nouvelle alerte KPI'}
        description="Le KPI est calculé automatiquement (job quotidien) et comparé au seuil."
      >
        <ErreursChamps.Provider value={erreurs}>
        <form onSubmit={submit} noValidate className="flex flex-col gap-3">
          <Field label="Nom (optionnel)" htmlFor="ka-nom" champ="nom">
            <Input
              id="ka-nom" value={form.nom}
              autoFocus
              onChange={(e) => setForm((f) => ({ ...f, nom: e.target.value }))}
              placeholder="Ex. Retards trop élevés"
            />
          </Field>

          <Field label="Indicateur" htmlFor="ka-kpi" champ="kpi">
            <Select value={form.kpi} onValueChange={(v) => setForm((f) => ({ ...f, kpi: v }))}>
              <SelectTrigger id="ka-kpi"><SelectValue /></SelectTrigger>
              <SelectContent>
                {KPI_OPTIONS.map((k) => <SelectItem key={k} value={k}>{KPI_LABELS[k]}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>

          <div className="flex gap-3">
            <div className="w-28">
              <Field label="Opérateur" htmlFor="ka-op" champ="operateur">
              <Select value={form.operateur} onValueChange={(v) => setForm((f) => ({ ...f, operateur: v }))}>
                <SelectTrigger id="ka-op"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {OPERATEUR_OPTIONS.map((o) => <SelectItem key={o} value={o}>{OPERATEUR_LABELS[o]}</SelectItem>)}
                </SelectContent>
              </Select>
              </Field>
            </div>
            <div className="flex-1">
              <Field label="Seuil" htmlFor="ka-seuil" champ="seuil">
              <Input
                id="ka-seuil" type="number" step="any" noValidate
                value={form.seuil}
                onChange={(e) => setForm((f) => ({ ...f, seuil: e.target.value }))}
              />
              </Field>
            </div>
          </div>

          <Field label="Destinataires — rôle" htmlFor="ka-role" champ="destinataire_role">
            <Select
              value={form.destinataire_role || 'none'}
              onValueChange={(v) => setForm((f) => ({ ...f, destinataire_role: v === 'none' ? '' : v }))}
            >
              <SelectTrigger id="ka-role"><SelectValue /></SelectTrigger>
              <SelectContent>
                {ROLE_OPTIONS.map((r) => (
                  <SelectItem key={r.value || 'none'} value={r.value || 'none'}>{r.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field label="Destinataires — utilisateurs précis" htmlFor="ka-users" champ="destinataires_utilisateurs">
            <MultiSelect
              id="ka-users"
              options={userOptions}
              value={form.destinataires_utilisateurs}
              onChange={(vals) => setForm((f) => ({ ...f, destinataires_utilisateurs: tri(vals) }))}
              placeholder="Choisir des utilisateurs…"
            />
          </Field>

          <div className="flex items-center gap-2">
            <Switch
              checked={form.actif}
              onCheckedChange={(v) => setForm((f) => ({ ...f, actif: v }))}
              id="ka-actif"
            />
            <Label htmlFor="ka-actif">Alerte active</Label>
          </div>

          {editing ? (
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={fermer}>Annuler</Button>
              {modifie && (
                <Button type="submit" loading={saving} disabled={!form.seuil}>Enregistrer</Button>
              )}
            </div>
          ) : (
            <PiedModaleFormulaire onAnnuler={fermer} saving={saving} desactive={!form.seuil} />
          )}
        </form>
        </ErreursChamps.Provider>
      </ResponsiveDialog>
    </div>
  )
}
