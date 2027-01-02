// FG83 — Réclamations garantie fournisseur (flux RMA) : trace les échanges
// avec le fournisseur (Huawei / VEICHI / fabricant panneaux) depuis le
// signalement jusqu'à la résolution (remplacement/avoir/réparation/refus).
// Même patron d'écran que ContratsMaintenance (création + édition inline +
// DataTable).
import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import {
  Plus, Pencil, Check, X, ShieldAlert, Undo2,
} from 'lucide-react'
import savApi from '../../api/savApi'
import useDroitBureau from '../../features/sav/useDroitBureau'
import stockApi from '../../api/stockApi'
import { fetchAllPages } from '../../utils/fetchAllPages'
import {
  TooltipProvider,
  Button,
  StatusPill,
  Card,
  EmptyState,
  Input,
  Textarea,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  Form, FormField,
  DataTable,
  toast,
} from '../../ui'
import DossierFabricant from '../../components/sav/DossierFabricant'
import { ErreurChargement, ErreurFormulaire, OptionsEquipement, SqueletteListe } from './SavCommun'

const STATUTS = [
  { value: 'ouvert', label: 'Ouvert' },
  { value: 'envoye', label: 'Envoyé au fournisseur' },
  { value: 'en_attente', label: 'En attente de retour' },
  { value: 'resolu', label: 'Résolu' },
  { value: 'refuse', label: 'Refusé' },
]
const STATUT_LABELS = Object.fromEntries(STATUTS.map((s) => [s.value, s.label]))
const STATUT_TONES = {
  ouvert: 'neutral', envoye: 'info', en_attente: 'warning',
  resolu: 'success', refuse: 'danger',
}

const RESOLUTIONS = [
  { value: '', label: '—' },
  { value: 'remplacement', label: 'Remplacement' },
  { value: 'avoir', label: 'Avoir' },
  { value: 'reparation', label: 'Réparation' },
  { value: 'refuse', label: 'Refusé' },
]

const formatDateFR = (iso) => {
  if (!iso) return '—'
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00`)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('fr-FR')
}

// ASAV52 — liste lue EN ENTIER (toutes les pages DRF), jamais la page 1 prise
// pour le total.
const lireTout = (appel, params = {}) => fetchAllPages(
  (page) => appel({ ...params, page, page_size: 200 }).then((r) => r.data),
).then((res) => (Array.isArray(res) ? res : (res?.results ?? [])))

export function WarrantyClaimStatutPill({ claim }) {
  const tone = STATUT_TONES[claim?.statut] ?? 'neutral'
  const label = STATUT_LABELS[claim?.statut] ?? claim?.statut ?? '—'
  return <StatusPill tone={tone} label={label} />
}

export default function WarrantyClaimsPage() {
  const [rows, setRows] = useState([])
  const [equipements, setEquipements] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [statutFiltre, setStatutFiltre] = useState('')

  const [form, setForm] = useState({
    equipement: '', description: '', rma_ref: '', date_signalement: '',
    fournisseur: '',
  })
  // ASAV36 — fournisseurs de la société, liste COMPLÈTE (toutes les pages).
  const [fournisseurs, setFournisseurs] = useState([])
  const [formError, setFormError] = useState(null)
  const [edit, setEdit] = useState(null) // { id, statut, resolution, rma_ref }
  const [dossierId, setDossierId] = useState(null) // XS-F10 — dossier ouvert
  const peutEcrire = useDroitBureau() // D8 — le technicien lit, le bureau écrit

  const load = () => {
    setLoading(true)
    setLoadError(false)
    return lireTout(savApi.getWarrantyClaims, statutFiltre ? { statut: statutFiltre } : {})
      .then(setRows)
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false))
  }

  // ENF28 — chargement différé d'une microtâche (aucun setState synchrone dans
  // l'effet) ; l'effet-événement lit toujours la fonction courante.
  const chargerListe = useEffectEvent(load)
  useEffect(() => { Promise.resolve().then(() => chargerListe()) }, [statutFiltre])
  useEffect(() => {
    lireTout(savApi.getEquipements)
      .then(setEquipements).catch(() => {})
  }, [])

  useEffect(() => {
    lireTout(stockApi.getFournisseurs).then(setFournisseurs).catch(() => {})
  }, [])

  // ASAV118 — fournisseur du produit de l'équipement, s'il est dans la liste.
  const fournisseurDe = (id) => fournisseurs.find(
    (f) => f.id === equipements.find((e) => String(e.id) === id)?.produit_fournisseur)?.id

  const visibleRows = useMemo(() => rows, [rows])

  // ACNC35 — « Créer » désactivé pendant sa requête (une réclamation par envoi).
  const [envoiCreation, setEnvoiCreation] = useState(false)
  const create = async () => {
    if (envoiCreation) return
    if (!form.equipement) {
      setFormError('Équipement requis.')
      return
    }
    setFormError(null)
    setEnvoiCreation(true)
    try {
      const payload = {
        equipement: form.equipement,
        description: form.description || '',
      }
      if (form.rma_ref) payload.rma_ref = form.rma_ref
      if (form.fournisseur) payload.fournisseur_id_ext = Number(form.fournisseur)
      if (form.date_signalement) payload.date_signalement = form.date_signalement
      await savApi.saveWarrantyClaim(null, payload)
      setForm({ equipement: '', description: '', rma_ref: '', date_signalement: '', fournisseur: '' })
      toast.success('Réclamation garantie créée')
      load()
    } catch (e) {
      setFormError(e?.response?.data?.detail ?? 'Création impossible.')
    } finally { setEnvoiCreation(false) }
  }

  const startEdit = (row) => setEdit({
    id: row.id, statut: row.statut, resolution: row.resolution ?? '',
    rma_ref: row.rma_ref ?? '',
    // ASAV38 — valeurs d'origine : on n'envoie que les champs ÉDITÉS.
    orig: {
      statut: row.statut, resolution: row.resolution ?? '', rma_ref: row.rma_ref ?? '',
    },
  })
  const saveEdit = async () => {
    try {
      // ASAV38 — seuls les champs édités partent ; les dates d'état
      // (envoi / résolution) sont posées par le SERVEUR (ASAV37), relues
      // ensuite : l'écran n'écrit plus aucune date d'état.
      const payload = {}
      if (edit.statut !== edit.orig.statut) payload.statut = edit.statut
      if (edit.rma_ref !== edit.orig.rma_ref) payload.rma_ref = edit.rma_ref
      if (edit.resolution !== edit.orig.resolution && edit.resolution) {
        payload.resolution = edit.resolution
      }
      await savApi.saveWarrantyClaim(edit.id, payload)
      setEdit(null)
      toast.success('Réclamation mise à jour')
      load()
    } catch { toast.error('Mise à jour impossible.') }
  }

  const columns = [
    {
      id: 'equipement', header: 'Équipement', width: 200,
      accessor: (r) => `${r.equipement_produit ?? '—'} — ${r.equipement_serie ?? 'sans série'}`,
    },
    {
      id: 'fournisseur', header: 'Fournisseur', width: 150,
      accessor: (r) => r.fournisseur_nom_cache || 'non renseigné',
    },
    {
      id: 'rma_ref', header: 'Réf. RMA', width: 130,
      cell: (_v, row) => (edit?.id === row.id ? (
        <Input className="h-8" value={edit.rma_ref}
               onChange={(e) => setEdit((s) => ({ ...s, rma_ref: e.target.value }))} />
      ) : (row.rma_ref || '—')),
      exportValue: (row) => row.rma_ref || '',
    },
    {
      id: 'statut', header: 'Statut', width: 180,
      cell: (_v, row) => (edit?.id === row.id ? (
        <Select value={edit.statut} onValueChange={(v) => setEdit((e) => ({ ...e, statut: v }))}>
          <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
          <SelectContent>
            {STATUTS.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
          </SelectContent>
        </Select>
      ) : <WarrantyClaimStatutPill claim={row} />),
      exportValue: (row) => STATUT_LABELS[row.statut] ?? row.statut,
    },
    {
      id: 'resolution', header: 'Résolution', width: 160,
      cell: (_v, row) => (edit?.id === row.id ? (
        <Select value={edit.resolution || '__none'}
                onValueChange={(v) => setEdit((e) => ({ ...e, resolution: v === '__none' ? '' : v }))}>
          <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__none">—</SelectItem>
            {RESOLUTIONS.filter((r) => r.value).map((r) => (
              <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (row.resolution_display || '—')),
      exportValue: (row) => row.resolution_display || '',
    },
    {
      id: 'date_signalement', header: 'Signalé le', width: 120,
      accessor: (r) => formatDateFR(r.date_signalement),
    },
    {
      id: 'date_envoi_fournisseur', header: 'Envoyé le', width: 120,
      accessor: (r) => formatDateFR(r.date_envoi_fournisseur),
    },
    {
      id: 'date_resolution', header: 'Résolu le', width: 120,
      accessor: (r) => formatDateFR(r.date_resolution),
    },
    {
      id: 'actions', header: '', width: 210, pinned: 'right', sortable: false, searchable: false, hideable: false,
      cell: (_v, row) => (edit?.id === row.id ? (
        <span className="flex items-center gap-1.5">
          <Button variant="outline" size="sm" onClick={saveEdit}><Check /> Enregistrer</Button>
          <Button variant="ghost" size="sm" onClick={() => setEdit(null)}><X /></Button>
        </span>
      ) : (
        <span className="flex items-center gap-1.5">
          {peutEcrire && <Button variant="ghost" size="sm" onClick={() => startEdit(row)} title="Éditer">
            <Pencil /> Éditer
          </Button>}
          <Button variant="ghost" size="sm" onClick={() => setDossierId(row.id)}>
            <Undo2 /> Dossier
          </Button>
        </span>
      )),
    },
  ]

  return (
    <TooltipProvider delayDuration={200}>
      <div className="ui-root mx-auto flex max-w-6xl flex-col gap-5 p-1">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight">
              Réclamations garantie fournisseur (RMA)
            </h1>
            <p className="text-sm text-muted-foreground">
              {visibleRows.length} réclamation{visibleRows.length > 1 ? 's' : ''}
            </p>
          </div>
          <Select value={statutFiltre || '__all'}
                  onValueChange={(v) => setStatutFiltre(v === '__all' ? '' : v)}>
            <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all">Tous les statuts</SelectItem>
              {STATUTS.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </header>

        {/* ── Création ── */}
        {peutEcrire && <Card className="p-4">
          <Form onSubmit={(e) => { e.preventDefault(); create() }}
                className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_2fr_2fr_1fr_1fr_auto]">
            <FormField label="Équipement">
              <Select value={form.equipement ? String(form.equipement) : '__none'}
                      onValueChange={(v) => setForm((f) => ({
                        ...f, equipement: v === '__none' ? '' : v, fournisseur: String(fournisseurDe(v) ?? f.fournisseur) }))}>
                <SelectTrigger><SelectValue placeholder="— Équipement —" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none">— Équipement —</SelectItem>
                  <OptionsEquipement equipements={equipements} />
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Fournisseur" hint="optionnel">
              <Select value={form.fournisseur ? String(form.fournisseur) : '__none'}
                      onValueChange={(v) => setForm((f) => ({ ...f, fournisseur: v === '__none' ? '' : v }))}>
                <SelectTrigger aria-label="Fournisseur"><SelectValue placeholder="— Fournisseur —" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none">— Fournisseur —</SelectItem>
                  {fournisseurs.map((f) => (
                    <SelectItem key={f.id} value={String(f.id)}>{f.nom}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Description">
              <Textarea rows={1} value={form.description}
                        onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
            </FormField>
            <FormField label="Réf. RMA" hint="optionnel">
              <Input value={form.rma_ref}
                     onChange={(e) => setForm((f) => ({ ...f, rma_ref: e.target.value }))} />
            </FormField>
            <FormField label="Signalé le" hint="optionnel">
              <Input type="date" value={form.date_signalement}
                     onChange={(e) => setForm((f) => ({ ...f, date_signalement: e.target.value }))} />
            </FormField>
            <Button type="submit" loading={envoiCreation}><Plus /> Créer</Button>
          </Form>
          <ErreurFormulaire message={formError} />
        </Card>}

        {dossierId && (
          <DossierFabricant key={dossierId} reclamationId={dossierId}
                            onFermer={() => setDossierId(null)} onChange={load} />
        )}

        {loading ? (
          <SqueletteListe lignes={5} />
        ) : loadError ? (
          <ErreurChargement description="Les réclamations n'ont pas pu être chargées. Réessayez." onRetry={load} />
        ) : visibleRows.length === 0 ? (
          <EmptyState
            icon={ShieldAlert}
            title="Aucune réclamation"
            description={peutEcrire
              ? 'Créez une réclamation garantie fournisseur (RMA) ci-dessus.'
              : 'Le bureau les crée : votre compte les lit seulement.'}
          />
        ) : (
          <DataTable codeExport="sav_export" data={visibleRows} columns={columns} getRowId={(row) => row.id}
            searchable={false}
            exportName="warranty-claims"
            emptyTitle="Aucune réclamation"
          />
        )}
      </div>
    </TooltipProvider>
  )
}
