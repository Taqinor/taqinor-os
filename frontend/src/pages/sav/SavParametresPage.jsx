// ZSAV2/ZMFG1/ZMFG2/XSAV14/XSAV23 — Paramètres SAV : référentiels édités par
// responsable/admin (catégories de ticket, causes/remèdes de panne, réponses
// types/macros, équipes de maintenance, catégories d'équipement). Page
// autonome (même patron que WarrantyClaimsPage) plutôt qu'un nouvel onglet
// dans la grosse page Paramètres (surface de risque plus faible).
import { useEffect, useState } from 'react'
import { Plus, Pencil, Check, X } from 'lucide-react'
import savApi from '../../api/savApi'
import { fetchAllPages } from '../../utils/fetchAllPages'
import api from '../../api/axios'
import {
  TooltipProvider, Card, Tabs, TabsList, TabsTrigger, TabsContent,
  Button, Input, Textarea, Select, SelectTrigger, SelectValue, SelectContent,
  SelectItem, EmptyState, Skeleton, Switch, toast,
} from '../../ui'
import { BoutonsEdition } from './SavCommun'
import SimpleRefListEditor from './SimpleRefListEditor'
import ReglageDelaisMarques from '../../components/sav/ReglageDelaisMarques'
import { useConfirm } from '../../providers/confirm-context'
import { toastErreurNonAffichee } from '../../lib/toast'
import useDroitMetier from '../../features/sav/useDroitMetier'
import { useCanModifierParametres } from '../../features/parametres/useCanModifierParametres'
import ReglageTextesClient from './ReglageTextesClient'

// ASAV52 — liste lue EN ENTIER (toutes les pages DRF), jamais la page 1 prise
// pour le total.
const lireTout = (appel, params = {}) => fetchAllPages(
  (page) => appel({ ...params, page, page_size: 200 }).then((r) => r.data),
).then((res) => (Array.isArray(res) ? res : (res?.results ?? [])))

// ── Réponses types (macros) — titre + corps + statut optionnel ──
const STATUT_OPTIONS = [
  { value: '', label: '— Aucun changement de statut —' },
  { value: 'planifie', label: 'Planifié' },
  { value: 'en_cours', label: 'En cours' },
  { value: 'resolu', label: 'Résolu' },
  { value: 'cloture', label: 'Clôturé' },
]

// XS-F10 : les délais par marque ont leur propre carte, jamais réécrits d'ici.
const sansDelaisMarques = (form) => Object.fromEntries(
  Object.entries(form).filter(([cle]) => cle !== 'delais_garantie_marques'))

function ReponsesTypeSection() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState({ titre: '', corps: '', nouveau_statut: '' })
  const [edit, setEdit] = useState(null)

  const load = () => lireTout(savApi.getReponsesType).then(setRows)
    .catch(() => {}).finally(() => setLoading(false))

  const charger = () => { setLoading(true); return load() }

  useEffect(() => { load() }, [])

  const add = async () => {
    if (!form.titre.trim() || !form.corps.trim()) return
    try {
      await savApi.saveReponseType(null, form)
      setForm({ titre: '', corps: '', nouveau_statut: '' })
      toast.success('Réponse type ajoutée')
      charger()
    } catch (e) { toast.error(e?.response?.data?.detail ?? 'Ajout impossible.') }
  }
  const startEdit = (r) => setEdit({ id: r.id, titre: r.titre, corps: r.corps, nouveau_statut: r.nouveau_statut ?? '' })
  const saveEdit = async () => {
    try {
      await savApi.saveReponseType(edit.id, {
        titre: edit.titre, corps: edit.corps, nouveau_statut: edit.nouveau_statut,
      })
      setEdit(null)
      toast.success('Réponse type mise à jour')
      charger()
    } catch { toast.error('Mise à jour impossible.') }
  }
  const toggleArchive = async (r) => {
    try { await savApi.saveReponseType(r.id, { archived: !r.archived }); charger() }
    catch { toast.error('Bascule impossible.') }
  }

  if (loading) return <Skeleton className="h-32 w-full" />

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Insérables en un clic dans le chatter d'un ticket. Placeholders
        disponibles : <code>{'{client}'}</code> <code>{'{reference}'}</code>{' '}
        <code>{'{technicien}'}</code> <code>{'{date}'}</code>.
      </p>
      <Card className="flex flex-col gap-2 p-4">
        <Input placeholder="Titre" value={form.titre}
               onChange={(e) => setForm((f) => ({ ...f, titre: e.target.value }))} />
        <Textarea rows={3} placeholder="Corps du message"
                  value={form.corps}
                  onChange={(e) => setForm((f) => ({ ...f, corps: e.target.value }))} />
        <Select value={form.nouveau_statut || '__none'}
                onValueChange={(v) => setForm((f) => ({ ...f, nouveau_statut: v === '__none' ? '' : v }))}>
          <SelectTrigger className="w-64"><SelectValue /></SelectTrigger>
          <SelectContent>
            {STATUT_OPTIONS.map((s) => (
              <SelectItem key={s.value || '__none'} value={s.value || '__none'}>{s.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button type="button" size="sm" className="self-start" onClick={add}>
          <Plus /> Ajouter
        </Button>
      </Card>
      {rows.length === 0 ? <EmptyState title="Aucune réponse type" /> : (
        <ul className="flex flex-col gap-2">
          {rows.map((r) => (
            <li key={r.id} className="rounded-lg border border-border bg-card p-3 text-sm">
              {edit?.id === r.id ? (
                <div className="flex flex-col gap-2">
                  <Input value={edit.titre} onChange={(e) => setEdit((s) => ({ ...s, titre: e.target.value }))} />
                  <Textarea rows={3} value={edit.corps} onChange={(e) => setEdit((s) => ({ ...s, corps: e.target.value }))} />
                  <BoutonsEdition onSave={saveEdit} onCancel={() => setEdit(null)} />
                </div>
              ) : (
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{r.titre}</p>
                    <p className="whitespace-pre-wrap text-muted-foreground">{r.corps}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button size="sm" variant="ghost" onClick={() => startEdit(r)}><Pencil /></Button>
                    <Button size="sm" variant="ghost" onClick={() => toggleArchive(r)}>
                      {r.archived ? 'Réactiver' : 'Archiver'}
                    </Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ── Équipes de maintenance (ZMFG1) — nom + actif, sans gestion des membres
// (réservée à une itération future : ce référentiel simple débloque déjà le
// filtre équipe + le tableau de bord ZMFG4). ──
function EquipesMaintenanceSection() {
  return (
    <SimpleRefListEditor
      loadFn={savApi.getEquipesMaintenance}
      saveFn={savApi.saveEquipeMaintenance}
      nameField="nom"
      label="équipe"
      emptyLabel="Aucune équipe"
      isArchived={(r) => !r.actif}
      archivePayload={() => ({ actif: false })}
      unarchivePayload={() => ({ actif: true })}
    />
  )
}

// ── Catégories d'équipement (ZMFG2/ZMFG7/WIR117) — nom + alias e-mail +
// équipe responsable. L'alias e-mail route un message entrant (FG373) vers un
// ticket correctif pré-catégorisé (câblé dans apps.py) ; l'équipe responsable
// est affectée automatiquement. Jusqu'ici seul `nom` était éditable. ──
function CategoriesEquipementSection() {
  const peutGerer = useDroitMetier('equipement_gerer') // ADRG132 — écriture serveur
  const [rows, setRows] = useState([])
  const [equipes, setEquipes] = useState([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState({ nom: '', alias_email: '', equipe_responsable: '' })
  const [busy, setBusy] = useState(false)
  const [edits, setEdits] = useState({})

  const load = () => lireTout(savApi.getCategoriesEquipement)
    .then(setRows)
    .catch(() => {})
    .finally(() => setLoading(false))

  useEffect(() => {
    load()
    lireTout(savApi.getEquipesMaintenance)
      .then(setEquipes)
      .catch(() => {})
  }, [])

  const add = async () => {
    const nom = form.nom.trim()
    if (!nom) return
    setBusy(true)
    try {
      await savApi.saveCategorieEquipement(null, {
        nom,
        alias_email: form.alias_email.trim() || null,
        equipe_responsable: form.equipe_responsable || null,
      })
      setForm({ nom: '', alias_email: '', equipe_responsable: '' })
      toast.success("Catégorie d'équipement ajoutée")
      setLoading(true); load()
    } catch (e) {
      toast.error(e?.response?.data?.alias_email ?? e?.response?.data?.detail ?? 'Ajout impossible.')
    } finally { setBusy(false) }
  }

  const rowEdit = (row) => edits[row.id] ?? {
    alias_email: row.alias_email ?? '',
    equipe_responsable: row.equipe_responsable ? String(row.equipe_responsable) : '',
  }
  const setRowEdit = (id, patch) =>
    setEdits((e) => ({ ...e, [id]: { ...rowEdit({ id, ...e[id] }), ...patch } }))

  const saveRow = async (row) => {
    const e = rowEdit(row)
    try {
      await savApi.saveCategorieEquipement(row.id, {
        alias_email: e.alias_email.trim() || null,
        equipe_responsable: e.equipe_responsable || null,
      })
      toast.success('Catégorie mise à jour')
      setEdits((prev) => { const n = { ...prev }; delete n[row.id]; return n })
      setLoading(true); load()
    } catch (err) {
      toast.error(err?.response?.data?.alias_email ?? err?.response?.data?.detail ?? 'Enregistrement impossible.')
    }
  }

  if (loading) return <Skeleton className="h-24 w-full" />

  return (
    <div className="flex flex-col gap-3">
      {peutGerer && <div className="grid items-end gap-2 sm:grid-cols-[2fr_2fr_2fr_auto]">
        <Input placeholder="Nouvelle catégorie…" value={form.nom}
               onChange={(e) => setForm((f) => ({ ...f, nom: e.target.value }))}
               onKeyDown={(e) => { if (e.key === 'Enter') add() }} />
        <Input type="email" placeholder="Alias e-mail (optionnel)…" value={form.alias_email}
               onChange={(e) => setForm((f) => ({ ...f, alias_email: e.target.value }))} />
        <Select value={form.equipe_responsable || '__none'}
                onValueChange={(v) => setForm((f) => ({ ...f, equipe_responsable: v === '__none' ? '' : v }))}>
          <SelectTrigger><SelectValue placeholder="— Équipe responsable —" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__none">— Aucune équipe —</SelectItem>
            {equipes.map((eq) => (
              <SelectItem key={eq.id} value={String(eq.id)}>{eq.nom}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button type="button" size="sm" loading={busy} onClick={add}><Plus /> Ajouter</Button>
      </div>}
      {rows.length === 0 ? (
        <EmptyState title="Aucune catégorie d'équipement" />
      ) : (
        <ul className="flex flex-col gap-1.5">
          {rows.map((r) => {
            const e = rowEdit(r)
            return (
              <li key={r.id}
                  className="grid items-end gap-2 rounded-lg border border-border bg-card px-3 py-2 sm:grid-cols-[2fr_2fr_2fr_auto]">
                <span className="text-sm font-medium">{r.nom}</span>
                <Input type="email" aria-label={`Alias e-mail — ${r.nom}`}
                       placeholder="Alias e-mail…" value={e.alias_email}
                       onChange={(ev) => setRowEdit(r.id, { alias_email: ev.target.value })} />
                <Select value={e.equipe_responsable || '__none'}
                        onValueChange={(v) => setRowEdit(r.id, { equipe_responsable: v === '__none' ? '' : v })}>
                  <SelectTrigger aria-label={`Équipe responsable — ${r.nom}`}>
                    <SelectValue placeholder="— Équipe —" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none">— Aucune équipe —</SelectItem>
                    {equipes.map((eq) => (
                      <SelectItem key={eq.id} value={String(eq.id)}>{eq.nom}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {peutGerer && <Button type="button" size="sm" variant="outline" onClick={() => saveRow(r)}>
                  <Check /> Enregistrer
                </Button>}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

// ── Compatibilités pièces (XSAV25/WIR117) — mappe une pièce catalogue comme
// compatible avec un produit d'équipement, pour que le picker de pièces du
// ticket la propose EN PREMIER. CRUD minimal (ajout + suppression). ──
function CompatibilitesPieceSection() {
  const [rows, setRows] = useState([])
  const [produits, setProduits] = useState([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState({ produit_equipement: '', piece: '', note: '' })
  const [busy, setBusy] = useState(false)
  const confirmer = useConfirm()

  const load = () => lireTout(savApi.getCompatibilitesPiece)
    .then(setRows)
    .catch(() => {})
    .finally(() => setLoading(false))

  useEffect(() => {
    load()
    lireTout((params) => api.get('/stock/produits/', { params }))
      .then(setProduits)
      .catch(() => {})
  }, [])

  const add = async () => {
    if (!form.produit_equipement || !form.piece) return
    setBusy(true)
    try {
      await savApi.saveCompatibilitePiece(null, {
        produit_equipement: form.produit_equipement,
        piece: form.piece,
        note: form.note.trim(),
      })
      setForm({ produit_equipement: '', piece: '', note: '' })
      toast.success('Compatibilité ajoutée')
      setLoading(true); load()
    } catch (e) {
      toast.error(e?.response?.data?.detail ?? 'Ajout impossible.')
    } finally { setBusy(false) }
  }

  // AERR82 — confirmation qui nomme la compatibilité ; l'échec garde le seul toast global.
  const remove = async (r) => {
    const nom = `${r.produit_equipement_nom ?? `#${r.produit_equipement}`} → ${r.piece_nom ?? `#${r.piece}`}`
    if (!await confirmer({ title: `Supprimer la compatibilité ${nom} ?`, confirmLabel: 'Supprimer', destructive: true })) return
    try {
      await savApi.deleteCompatibilitePiece(r.id)
      setLoading(true); load()
    } catch (err) { toastErreurNonAffichee(err, 'Suppression impossible.') }
  }

  const produitOptions = (placeholder) => (
    <SelectContent>
      <SelectItem value="__none">{placeholder}</SelectItem>
      {produits.map((p) => (
        <SelectItem key={p.id} value={String(p.id)}>{p.nom}{p.sku ? ` (${p.sku})` : ''}</SelectItem>
      ))}
    </SelectContent>
  )

  if (loading) return <Skeleton className="h-24 w-full" />

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        Associez une pièce catalogue à un produit d'équipement : le picker de
        pièces du ticket (équipement lié) proposera ces pièces en premier.
      </p>
      <div className="grid items-end gap-2 sm:grid-cols-[2fr_2fr_2fr_auto]">
        <Select value={form.produit_equipement || '__none'}
                onValueChange={(v) => setForm((f) => ({ ...f, produit_equipement: v === '__none' ? '' : v }))}>
          <SelectTrigger aria-label="Produit d'équipement">
            <SelectValue placeholder="— Produit d'équipement —" />
          </SelectTrigger>
          {produitOptions("— Produit d'équipement —")}
        </Select>
        <Select value={form.piece || '__none'}
                onValueChange={(v) => setForm((f) => ({ ...f, piece: v === '__none' ? '' : v }))}>
          <SelectTrigger aria-label="Pièce compatible">
            <SelectValue placeholder="— Pièce compatible —" />
          </SelectTrigger>
          {produitOptions('— Pièce compatible —')}
        </Select>
        <Input placeholder="Note (optionnel)…" value={form.note}
               onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />
        <Button type="button" size="sm" loading={busy}
                disabled={!form.produit_equipement || !form.piece} onClick={add}>
          <Plus /> Ajouter
        </Button>
      </div>
      {rows.length === 0 ? (
        <EmptyState title="Aucune compatibilité" />
      ) : (
        <ul className="flex flex-col gap-1.5">
          {rows.map((r) => (
            <li key={r.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm">
              <span>
                <span className="font-medium">{r.produit_equipement_nom ?? `#${r.produit_equipement}`}</span>
                {' → '}
                {r.piece_nom ?? `#${r.piece}`}
                {r.note ? ` · ${r.note}` : ''}
              </span>
              <Button type="button" size="sm" variant="ghost" onClick={() => remove(r)}>
                <X /> Supprimer
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ── WIR30 — Réglages SLA / automatisation SAV (SavSlaSettings, singleton par
// société). 14 champs déjà exposés côté serveur (GET/POST /sav/sla-settings/,
// SavSlaSettingsViewSet.list()/create() = upsert du singleton) mais sans
// aucune surface frontend jusqu'ici. Notamment `generation_auto_visites`, qui
// bloque la génération auto des visites préventives déjà planifiée au beat
// (YSERV5, sav.generer_visites_dues_quotidien) tant qu'aucune société ne
// l'active ici — et `sla_warning_days`/`escalade_activee`, qui pilotent le
// scan pré-alertes désormais lui aussi planifié (WIR30).
const SLA_SETTINGS_DEFAULTS = {
  sla_response_days: 1,
  sla_resolution_days: 7,
  sla_breach_enabled: false,
  notifications_client_sav: false,
  sla_jours_ouvres: false,
  sla_warning_days: 0,
  escalade_activee: false,
  affectation_auto_sav: false,
  auto_cloture_jours: 0,
  recidive_fenetre_jours: 30,
  generation_auto_visites: false,
  visites_avance_jours: 7,
  worksheets_maintenance_actifs: false,
  sla_par_priorite: null,
  horaires_ouvres: null,
  sla_heures_ouvrees_actif: false,
}

const SLA_TOGGLES = [
  // ASAV56 (D-ASAV-5 Q2 a) — le SLA est TOUJOURS calculé et affiché ;
  // l'interrupteur ne gouverne que les notifications.
  { key: 'sla_breach_enabled', label: 'Notifier le technicien au dépassement du SLA (le SLA reste toujours calculé et affiché)' },
  { key: 'notifications_client_sav', label: 'Notifications client aux transitions du ticket' },
  { key: 'sla_jours_ouvres', label: "Calculer l'échéance SLA en jours ouvrés" },
  { key: 'escalade_activee', label: 'Escalader au responsable à la violation du SLA' },
  { key: 'affectation_auto_sav', label: 'Affectation automatique des tickets à la création' },
  { key: 'generation_auto_visites', label: 'Génération automatique des visites préventives dues' },
  { key: 'worksheets_maintenance_actifs', label: 'Feuilles de maintenance (worksheets) actives' },
]

const SLA_NUMBER_FIELDS = [
  { key: 'sla_response_days', label: 'Délai de première réponse (jours)' },
  { key: 'sla_resolution_days', label: 'Délai de résolution cible (jours)' },
  { key: 'sla_warning_days', label: 'Pré-alerte SLA (jours avant échéance, 0 = désactivée)' },
  { key: 'auto_cloture_jours', label: 'Auto-clôture des tickets résolus (jours, 0 = désactivée)' },
  { key: 'recidive_fenetre_jours', label: 'Fenêtre de récidive (jours)' },
  { key: 'visites_avance_jours', label: 'Avance de génération des visites (jours)' },
]

// ASAV56 — éditeur du SLA PAR PRIORITÉ (`sla_par_priorite`) et des horaires
// ouvrés (`horaires_ouvres`) : chaque réglage affiché a l'éditeur de ses
// données. Clés par priorité : response / resolution (jours) et
// resolution_heures (chemin heures ouvrées, NTSRV11).
const SLA_PRIORITES = [
  { key: 'urgente', label: 'Urgente' },
  { key: 'haute', label: 'Haute' },
  { key: 'normale', label: 'Normale' },
  { key: 'basse', label: 'Basse' },
]
const JOURS_SEMAINE = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
const HORAIRES_DEFAUT = { jours: [0, 1, 2, 3, 4], debut: '08:00', fin: '18:00' }

function SlaParPrioriteEditor({ value, onChange, avecHeures }) {
  const par = value ?? {}
  const setCell = (prio, cle) => (e) => {
    const brut = e.target.value
    const suivant = { ...par, [prio]: { ...(par[prio] ?? {}) } }
    if (brut === '') delete suivant[prio][cle]
    else suivant[prio][cle] = Number(brut)
    if (Object.keys(suivant[prio]).length === 0) delete suivant[prio]
    onChange(Object.keys(suivant).length ? suivant : null)
  }
  return (
    <div className="flex flex-col gap-2 border-t border-border pt-3">
      <span className="text-sm font-medium">SLA par priorité (vide = délai général ci-dessus)</span>
      <div className="grid gap-2">
        {SLA_PRIORITES.map((p) => (
          <div key={p.key} className="grid items-end gap-2 sm:grid-cols-[6rem_1fr_1fr_1fr]">
            <span className="text-sm">{p.label}</span>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Première réponse (jours)
              <Input type="number" min="0" step="any" aria-label={`${p.label} — première réponse (jours)`}
                     value={par[p.key]?.response ?? ''} onChange={setCell(p.key, 'response')} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Résolution (jours)
              <Input type="number" min="0" step="any" aria-label={`${p.label} — résolution (jours)`}
                     value={par[p.key]?.resolution ?? ''} onChange={setCell(p.key, 'resolution')} />
            </label>
            {avecHeures && (
              <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                Résolution (heures ouvrées)
                <Input type="number" min="0" step="any" aria-label={`${p.label} — résolution (heures ouvrées)`}
                       value={par[p.key]?.resolution_heures ?? ''} onChange={setCell(p.key, 'resolution_heures')} />
              </label>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

function HorairesOuvresEditor({ value, onChange }) {
  const h = { ...HORAIRES_DEFAUT, ...(value ?? {}) }
  const basculer = (j) => {
    const jours = h.jours.includes(j) ? h.jours.filter((x) => x !== j) : [...h.jours, j].sort()
    onChange({ ...h, jours })
  }
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border p-2.5 text-sm">
      <span className="font-medium">Horaires ouvrés</span>
      <div className="flex flex-wrap gap-3">
        {JOURS_SEMAINE.map((nom, j) => (
          <label key={nom} className="flex items-center gap-1">
            <input type="checkbox" checked={h.jours.includes(j)} onChange={() => basculer(j)} />
            {nom}
          </label>
        ))}
      </div>
      <div className="flex flex-wrap gap-3">
        <label className="flex items-center gap-2">
          De
          <Input type="time" className="w-32" aria-label="Début des horaires ouvrés" value={h.debut}
                 onChange={(e) => onChange({ ...h, debut: e.target.value })} />
        </label>
        <label className="flex items-center gap-2">
          à
          <Input type="time" className="w-32" aria-label="Fin des horaires ouvrés" value={h.fin}
                 onChange={(e) => onChange({ ...h, fin: e.target.value })} />
        </label>
      </div>
    </div>
  )
}

// ADRG46 (D-ADRG-5) — délais SLA et réglages service client = réglages de
// toute la société : écriture sous `parametres_modifier` (garde serveur
// `SavSlaSettingsViewSet`), lecture seule sinon.
function EnregistrerOuLectureSeule({ peutModifier, saving, onClick }) {
  if (!peutModifier) {
    return (
      <p data-testid="sla-lecture-seule" className="text-xs text-muted-foreground">
        Lecture seule — le droit « Modifier » des paramètres est requis pour enregistrer.
      </p>
    )
  }
  return (
    <Button type="button" size="sm" className="self-start" loading={saving} onClick={onClick}>
      Enregistrer
    </Button>
  )
}

function SlaAutomationSection() {
  const peutModifier = useCanModifierParametres()
  const [form, setForm] = useState(SLA_SETTINGS_DEFAULTS)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api.get('/sav/sla-settings/')
      .then((r) => setForm((f) => ({ ...f, ...(r.data ?? {}) })))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const setField = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))
  const setNumberField = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const save = async () => {
    setSaving(true)
    try {
      const r = await api.post('/sav/sla-settings/', sansDelaisMarques(form))
      setForm((f) => ({ ...f, ...(r.data ?? {}) }))
      toast.success('Réglages SLA enregistrés')
    } catch {
      toast.error("Échec de l'enregistrement des réglages SLA.")
    } finally { setSaving(false) }
  }

  if (loading) return <Skeleton className="h-32 w-full" />

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Délais SLA et automatisations SAV, par société. Chaque automatisation
        reste désactivée (comportement actuel inchangé) tant qu'elle n'est pas
        activée explicitement ici.
      </p>
      <Card className="flex flex-col gap-4 p-4">
        <fieldset disabled={!peutModifier} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
        <div className="grid gap-3 sm:grid-cols-2">
          {SLA_NUMBER_FIELDS.map((f) => (
            <label key={f.key} className="flex flex-col gap-1 text-sm text-foreground">
              {f.label}
              <Input type="number" min="0" step="1" value={form[f.key] ?? 0}
                     onChange={setNumberField(f.key)} />
            </label>
          ))}
        </div>
        <div className="flex flex-col gap-2 border-t border-border pt-3">
          {SLA_TOGGLES.map((t) => (
            <div key={t.key}
                 className="flex items-center justify-between gap-2 rounded-lg border border-border p-2.5 text-sm text-foreground">
              <span>{t.label}</span>
              <Switch aria-label={t.label} checked={!!form[t.key]}
                      onCheckedChange={setField(t.key)} />
            </div>
          ))}
        </div>
        <SlaParPrioriteEditor value={form.sla_par_priorite}
                              avecHeures={!!form.sla_heures_ouvrees_actif}
                              onChange={setField('sla_par_priorite')} />
        {/* « Heures ouvrées » n'est proposé qu'AVEC son éditeur d'horaires. */}
        <div className="flex flex-col gap-2 border-t border-border pt-3">
          <div className="flex items-center justify-between gap-2 rounded-lg border border-border p-2.5 text-sm text-foreground">
            <span>Décompter le SLA en heures ouvrées</span>
            <Switch aria-label="Décompter le SLA en heures ouvrées" checked={!!form.sla_heures_ouvrees_actif}
                    onCheckedChange={setField('sla_heures_ouvrees_actif')} />
          </div>
          <HorairesOuvresEditor value={form.horaires_ouvres} onChange={setField('horaires_ouvres')} />
        </div>
        </fieldset>
        <EnregistrerOuLectureSeule peutModifier={peutModifier} saving={saving} onClick={save} />
      </Card>
    </div>
  )
}

// ── NTSRV33 — Service client : les réglages du groupe NTSRV rassemblés en UN
// endroit au lieu d'être dispersés. Aucun modèle de réglages parallèle : ce
// panneau lit et écrit le MÊME enregistrement `SavSlaSettings` (même endpoint
// `/sav/sla-settings/`, upsert partiel côté serveur) que l'onglet
// « SLA / Automatisation » et que la fonctionnalité derrière chaque drapeau.
// C'est le critère d'acceptation : pas de doublon de state.
//
// Deux drapeaux nommés au plan n'existent DÉLIBÉRÉMENT pas ici :
//   * l'e-mail entrant (NTSRV1) n'a pas de drapeau `SavSlaSettings` — il est
//     piloté par l'intégration `core.IntegrationConfig` (type e-mail entrant,
//     `actif`), la source unique du canal. En recopier un second ici serait
//     exactement le doublon de state que ce panneau existe pour éviter.
//   * `nps_actif` arrive avec le NPS transactionnel (NTSRV14), pas encore bâti.
const SERVICE_CLIENT_TOGGLES = [
  {
    key: 'affectation_par_competence',
    label: 'Affecter uniquement des techniciens qualifiés',
    aide: "N'affecte automatiquement un ticket qu'aux techniciens portant les "
      + 'compétences exigées par sa catégorie (repli sur la charge seule si '
      + "aucun technicien qualifié). Sans effet tant que l'affectation "
      + "automatique n'est pas activée dans SLA / Automatisation.",
  },
  {
    key: 'csat_detaille_actif',
    label: 'Enquête de satisfaction détaillée',
    aide: 'Ajoute au formulaire public trois sous-notes optionnelles '
      + '(rapidité, courtoisie, résolution). Désactivé : le formulaire reste '
      + "celui d'aujourd'hui, une seule note globale.",
  },
]

function ServiceClientSection() {
  const peutModifier = useCanModifierParametres()
  const [form, setForm] = useState({
    affectation_par_competence: false,
    csat_detaille_actif: false,
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api.get('/sav/sla-settings/')
      .then((r) => setForm((f) => {
        const recu = r.data ?? {}
        const suivant = { ...f }
        SERVICE_CLIENT_TOGGLES.forEach((t) => {
          if (recu[t.key] !== undefined) suivant[t.key] = !!recu[t.key]
        })
        return suivant
      }))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const setField = (key) => (value) => setForm((f) => ({ ...f, [key]: !!value }))

  const save = async () => {
    setSaving(true)
    try {
      // Envoi PARTIEL (upsert côté serveur) : ce panneau n'écrase jamais les
      // réglages de l'onglet SLA / Automatisation.
      const r = await api.post('/sav/sla-settings/', sansDelaisMarques(form))
      const recu = r.data ?? {}
      setForm((f) => {
        const suivant = { ...f }
        SERVICE_CLIENT_TOGGLES.forEach((t) => {
          if (recu[t.key] !== undefined) suivant[t.key] = !!recu[t.key]
        })
        return suivant
      })
      toast.success('Réglages service client enregistrés')
    } catch {
      toast.error("Échec de l'enregistrement des réglages service client.")
    } finally { setSaving(false) }
  }

  if (loading) return <Skeleton className="h-32 w-full" />

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Les options du service client omnicanal, par société. Chacune reste
        désactivée (comportement actuel inchangé) tant qu'elle n'est pas
        activée ici.
      </p>
      <Card className="flex flex-col gap-4 p-4">
        <fieldset disabled={!peutModifier} className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
          {SERVICE_CLIENT_TOGGLES.map((t) => (
            <div key={t.key}
                 className="flex items-start justify-between gap-3 rounded-lg border border-border p-2.5 text-sm text-foreground">
              <span className="flex flex-col gap-0.5">
                <span>{t.label}</span>
                <span className="text-xs text-muted-foreground">{t.aide}</span>
              </span>
              <Switch aria-label={t.label} checked={!!form[t.key]}
                      onCheckedChange={setField(t.key)} />
            </div>
          ))}
        </fieldset>
        <p className="text-xs text-muted-foreground">
          Le canal e-mail entrant s'active dans Paramètres → Intégrations
          (boîte e-mail entrante) : c'est la source unique du canal, elle n'est
          pas recopiée ici.
        </p>
        <EnregistrerOuLectureSeule peutModifier={peutModifier} saving={saving} onClick={save} />
      </Card>
    </div>
  )
}

// ── WIR119/ZMFG6 — Modèles de feuille de maintenance (worksheets). CRUD du
// modèle (nom, type applicable, actif) + de ses champs typés (JSON `champs`).
const WS_TYPE_APPLICABLE = [
  ['tous', 'Tous types'], ['preventif', 'Préventif'], ['correctif', 'Correctif'],
]
const WS_TYPE_CHAMP = [
  ['texte', 'Texte'], ['nombre', 'Nombre'], ['case', 'Case à cocher'], ['mesure', 'Mesure'],
  ['point', 'Point à vérifier'],
]

function WorksheetModelesSection() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [nom, setNom] = useState('')
  const [typeApplicable, setTypeApplicable] = useState('tous')
  const [busyId, setBusyId] = useState(null)

  const load = () => lireTout(savApi.getWorksheetModeles)
    .then(setRows)
    .catch(() => {}).finally(() => setLoading(false))
  const charger = () => { setLoading(true); return load() }
  useEffect(() => { load() }, [])

  const add = async () => {
    if (!nom.trim()) return
    try {
      await savApi.saveWorksheetModele(null, {
        nom: nom.trim(), type_ticket_applicable: typeApplicable, champs: [], actif: true,
      })
      setNom(''); setTypeApplicable('tous')
      toast.success('Modèle ajouté')
      charger()
    } catch (e) { toast.error(e?.response?.data?.detail ?? 'Ajout impossible.') }
  }

  const patchChamps = async (modele, champs) => {
    setBusyId(modele.id)
    try { await savApi.saveWorksheetModele(modele.id, { champs }); charger() }
    catch (e) { toast.error(e?.response?.data?.detail ?? 'Mise à jour impossible.') }
    finally { setBusyId(null) }
  }
  const toggleActif = async (modele) => {
    try { await savApi.saveWorksheetModele(modele.id, { actif: !modele.actif }); charger() }
    catch { toast.error('Bascule impossible.') }
  }
  const del = async (modele) => {
    if (!window.confirm(`Supprimer le modèle « ${modele.nom} » ?`)) return
    try { await savApi.deleteWorksheetModele(modele.id); charger() }
    catch (e) { toast.error(e?.response?.data?.detail ?? 'Suppression impossible.') }
  }

  if (loading) return <Skeleton className="h-32 w-full" />

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Le technicien remplit ces champs typés sur le ticket (panneau « Feuille
        de maintenance »). Activez la fonctionnalité dans l'onglet SLA /
        Automatisation pour la rendre visible sur les tickets.
      </p>
      <Card className="flex flex-col gap-2 p-4">
        <Input placeholder="Nom du modèle" value={nom} onChange={(e) => setNom(e.target.value)} />
        <Select value={typeApplicable} onValueChange={setTypeApplicable}>
          <SelectTrigger className="w-64"><SelectValue /></SelectTrigger>
          <SelectContent>
            {WS_TYPE_APPLICABLE.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button type="button" size="sm" className="self-start" onClick={add}><Plus /> Ajouter</Button>
      </Card>
      {rows.length === 0 ? <EmptyState title="Aucun modèle de feuille" /> : (
        <ul className="flex flex-col gap-2">
          {rows.map((m) => (
            <WorksheetModeleRow key={m.id} modele={m} busy={busyId === m.id}
              onPatchChamps={(champs) => patchChamps(m, champs)}
              onToggleActif={() => toggleActif(m)} onDelete={() => del(m)} />
          ))}
        </ul>
      )}
    </div>
  )
}

function WorksheetModeleRow({ modele, busy, onPatchChamps, onToggleActif, onDelete }) {
  const [cle, setCle] = useState('')
  const [libelle, setLibelle] = useState('')
  const [typeChamp, setTypeChamp] = useState('texte')
  const [requis, setRequis] = useState(false)
  const champs = modele.champs ?? []

  const addChamp = () => {
    if (!cle.trim() || !libelle.trim()) return
    const next = [...champs, { cle: cle.trim(), libelle: libelle.trim(), type: typeChamp, requis }]
    onPatchChamps(next)
    setCle(''); setLibelle(''); setTypeChamp('texte'); setRequis(false)
  }
  const removeChamp = (i) => onPatchChamps(champs.filter((_, idx) => idx !== i))

  return (
    <li className="rounded-lg border border-border bg-card p-3 text-sm" data-testid={`ws-modele-${modele.id}`}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="font-medium">{modele.nom}</span>
        <span className="text-xs text-muted-foreground">{modele.type_ticket_applicable}</span>
        <div className="ml-auto flex items-center gap-2">
          <Switch checked={modele.actif} disabled={busy}
            onCheckedChange={onToggleActif}
            aria-label={`${modele.actif ? 'Désactiver' : 'Activer'} le modèle ${modele.nom}`} />
          <Button size="sm" variant="ghost" onClick={onDelete}>Supprimer</Button>
        </div>
      </div>
      {champs.length > 0 && (
        <ul className="mb-2 flex flex-col gap-1">
          {champs.map((c, i) => (
            <li key={`${c.cle}-${i}`} className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{c.libelle}</span>
              <span>({c.type}{c.requis ? ', requis' : ''})</span>
              <Button size="sm" variant="ghost" className="ml-auto" disabled={busy}
                onClick={() => removeChamp(i)}><X /></Button>
            </li>
          ))}
        </ul>
      )}
      {champs.filter((c) => c.type === 'point').length > 10 && (
        <p className="mb-2 text-xs text-muted-foreground" role="status">
          Une longue liste se coche sans regarder.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <Input className="w-32" placeholder="Clé" value={cle} onChange={(e) => setCle(e.target.value)} />
        <Input className="flex-1" placeholder="Libellé" value={libelle} onChange={(e) => setLibelle(e.target.value)} />
        <Select value={typeChamp} onValueChange={setTypeChamp}>
          <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
          <SelectContent>
            {WS_TYPE_CHAMP.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
          </SelectContent>
        </Select>
        <label className="flex items-center gap-1 text-xs">
          <input type="checkbox" checked={requis} onChange={(e) => setRequis(e.target.checked)} /> requis
        </label>
        <Button type="button" size="sm" disabled={busy} onClick={addChamp}><Plus /> Champ</Button>
      </div>
    </li>
  )
}

export default function SavParametresPage() {
  const [tab, setTab] = useState('categories-ticket')

  return (
    <TooltipProvider delayDuration={200}>
      <div className="ui-root mx-auto flex max-w-4xl flex-col gap-5 p-1">
        <header>
          <h1 className="font-display text-2xl font-bold tracking-tight">Paramètres SAV</h1>
          <p className="text-sm text-muted-foreground">
            Référentiels après-vente : catégories, causes/remèdes de panne,
            réponses types, équipes.
          </p>
        </header>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="flex w-full flex-wrap justify-start">
            <TabsTrigger value="categories-ticket">Catégories de ticket</TabsTrigger>
            <TabsTrigger value="causes-remedes">Causes / remèdes de panne</TabsTrigger>
            <TabsTrigger value="reponses-type">Réponses types</TabsTrigger>
            <TabsTrigger value="equipes">Équipes de maintenance</TabsTrigger>
            <TabsTrigger value="categories-equipement">Catégories d'équipement</TabsTrigger>
            <TabsTrigger value="feuilles-maintenance">Feuilles de maintenance</TabsTrigger>
            <TabsTrigger value="compatibilites-piece">Pièces compatibles</TabsTrigger>
            <TabsTrigger value="sla-automatisation">SLA / Automatisation</TabsTrigger>
            <TabsTrigger value="service-client">Service client</TabsTrigger>
            <TabsTrigger value="messages-client">Messages au client</TabsTrigger>
          </TabsList>

          <TabsContent value="categories-ticket">
            <SimpleRefListEditor
              loadFn={savApi.getCategoriesTicket}
              saveFn={savApi.saveCategorieTicket}
              nameField="libelle"
              label="catégorie"
              emptyLabel="Aucune catégorie"
              isArchived={(r) => !r.actif}
              archivePayload={() => ({ actif: false })}
              unarchivePayload={() => ({ actif: true })}
            />
          </TabsContent>

          <TabsContent value="causes-remedes">
            <div className="grid gap-6 sm:grid-cols-2">
              <div>
                <h3 className="mb-2 font-display text-base font-semibold">Causes</h3>
                <SimpleRefListEditor
                  loadFn={savApi.getCausesDefaillance}
                  saveFn={savApi.saveCauseDefaillance}
                  nameField="nom"
                  label="cause"
                  emptyLabel="Aucune cause"
                  isArchived={(r) => r.archived}
                  archivePayload={() => ({ archived: true })}
                  unarchivePayload={() => ({ archived: false })}
                />
              </div>
              <div>
                <h3 className="mb-2 font-display text-base font-semibold">Remèdes</h3>
                <SimpleRefListEditor
                  loadFn={savApi.getRemedesDefaillance}
                  saveFn={savApi.saveRemedeDefaillance}
                  nameField="nom"
                  label="remède"
                  isArchived={(r) => r.archived}
                  archivePayload={() => ({ archived: true })}
                  unarchivePayload={() => ({ archived: false })}
                />
              </div>
            </div>
          </TabsContent>

          <TabsContent value="reponses-type">
            <ReponsesTypeSection />
          </TabsContent>

          <TabsContent value="equipes">
            <EquipesMaintenanceSection />
          </TabsContent>

          <TabsContent value="categories-equipement">
            <CategoriesEquipementSection />
          </TabsContent>

          <TabsContent value="feuilles-maintenance">
            <WorksheetModelesSection />
          </TabsContent>

          <TabsContent value="compatibilites-piece">
            <CompatibilitesPieceSection />
          </TabsContent>

          <TabsContent value="sla-automatisation">
            <SlaAutomationSection />
            <ReglageDelaisMarques />
          </TabsContent>

          <TabsContent value="service-client">
            <ServiceClientSection />
          </TabsContent>

          <TabsContent value="messages-client">
            <ReglageTextesClient />
          </TabsContent>
        </Tabs>
      </div>
    </TooltipProvider>
  )
}
