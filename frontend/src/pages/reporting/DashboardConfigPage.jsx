import { useEffect, useMemo, useState } from 'react'
import { LayoutGrid, Plus } from 'lucide-react'
import api from '../../api/axios'
import coreApi from '../../api/coreApi'
import { colonneSupprimer } from './colonneSupprimer'
import reportingApi from '../../api/reportingApi'
import fetchAllPages, { lireToutesLesPages } from '../../utils/fetchAllPages'
import {
  Badge, Button, Card, CardContent, Checkbox, DataTable, EmptyState, Label, Segmented, Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
import { ResponsiveDialog } from '../../ui/ResponsiveDialog'
import { useConfirmDialog, toast } from '../../ui/confirm'
import { isDirty } from '../../ui/form-utils'
import { useNavigationGuard } from '../../hooks/useNavigationGuard'
import DashboardFilterBar from '../../features/reporting/DashboardFilterBar'
import RepartitionLangueWidget from '../../features/reporting/RepartitionLangueWidget'
import { ChargementPage } from '../../ui/ChargementPage'
import { PageHeader } from '../../ui/PageHeader'
import { StateBlock } from '../../components/StateBlock'

/* WR8 — Gestionnaire de configuration de tableau de bord (FG96).
   CRUD des configs par UTILISATEUR ou par PALIER de rôle : choix des cartes
   affichées. Réservé responsable/admin (gate route). company forcée serveur.

   XPLT9 — monte aussi `DashboardFilterBar` (jusque-là construit mais jamais
   monté nulle part) : un sélecteur de dashboard FG381 (`core.Dashboard`)
   au-dessus de sa barre de filtres globaux (plage de dates, commercial,
   canal, catégorie produit), persistés dans `layout.globalFilters`. */

// Libellés FR des clés de cartes (miroir de ALL_DASHBOARD_CARDS côté backend).
// source-choix: reporting.models.ALL_DASHBOARD_CARDS
const CARD_LABELS = {
  kpis: 'Indicateurs clés',
  ca_mensuel: "Chiffre d’affaires par mois",
  top_produits: 'Top produits',
  statuts_factures: 'Statuts factures',
  conversion: 'Conversion',
  stock_alerte: 'Alertes stock',
  creances: 'Créances',
  pipeline: 'Pipeline',
  commercial: 'Commercial',
  // WIR22 — badge du contrôle d'intégrité inter-documents (YSERV13).
  integrite: "Contrôle d'intégrité",
  // WIR100 — KPI fédérés (ARC40) : tuiles agrégées des modules actifs.
  kpi_federes: 'Indicateurs des modules',
  sante_donnees: 'Santé des données',
}
const ALL_CARDS = Object.keys(CARD_LABELS)

const TIERS = [
  { value: 'admin', label: 'Administrateur' },
  { value: 'responsable', label: 'Responsable' },
  { value: 'normal', label: 'Normal' },
]
const TIER_LABEL = Object.fromEntries(TIERS.map((t) => [t.value, t.label]))

// Provenance servie par `dashboard-config/effective/`.
const SOURCE_LABELS = {
  per_user: 'Réglage personnel',
  role_default: 'Réglage de votre rôle',
  python_default: 'Réglage d’origine',
  global_default: 'Réglage d’origine',
}

const SCOPES = [
  { value: 'tier', label: 'Palier de rôle' },
  { value: 'user', label: 'Utilisateur' },
]

export default function DashboardConfigPage() {
  const { confirmDelete } = useConfirmDialog()
  const [configs, setConfigs] = useState([])
  const [users, setUsers] = useState([])
  const [effective, setEffective] = useState(null)
  const [loading, setLoading] = useState(true)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [scope, setScope] = useState('tier')
  const [tier, setTier] = useState('normal')
  const [userId, setUserId] = useState('')
  const [cards, setCards] = useState([...ALL_CARDS])
  const [saving, setSaving] = useState(false)

  // VX169 — garde de navigation IN-APP : le dialogue de création réinitialise
  // toujours les mêmes valeurs par défaut (`openCreate`) — comparer à celles-ci
  // suffit à détecter une saisie perdue si l'utilisateur navigue en interne.
  const dirty = dialogOpen && isDirty(
    { scope: 'tier', tier: 'normal', userId: '', cards: ALL_CARDS },
    { scope, tier, userId, cards },
  )
  useNavigationGuard(dirty)

  // XPLT9 — dashboards FG381 (`core.Dashboard`) disponibles pour le filtre
  // global, et le dashboard actuellement sélectionné. `selectedLayout` est un
  // ÉTAT LOCAL (pas un simple dérivé) car `DashboardFilterBar` le met à jour
  // en écriture optimiste (`onLayoutChange`) avant confirmation serveur —
  // resynchronisé depuis `dashboards` UNIQUEMENT quand la sélection change
  // (pas à chaque refetch de la liste, pour ne jamais écraser une frappe en
  // cours dans la barre de filtres).
  const [dashboards, setDashboards] = useState([])
  const [selectedDashboardId, setSelectedDashboardId] = useState('')
  const [selectedLayout, setSelectedLayout] = useState(null)

  const [dashboardsEnEchec, setDashboardsEnEchec] = useState(false)
  // « Réessayer » relance toutes les lectures de l'écran.
  const [essai, setEssai] = useState(0)
  useEffect(() => {
    let active = true
    coreApi.dashboards.list()
      .then((r) => {
        if (!active) return
        setDashboards(r.data?.results ?? r.data ?? [])
        setDashboardsEnEchec(false)
      })
      .catch(() => { if (active) setDashboardsEnEchec(true) })
    return () => { active = false }
  }, [essai])
  const reessayer = () => setEssai((n) => n + 1)

  const selectDashboard = (id) => {
    setSelectedDashboardId(id)
    const found = dashboards.find((d) => String(d.id) === String(id))
    setSelectedLayout(found?.layout ?? {})
  }

  const userName = useMemo(() => {
    const map = new Map(users.map((u) => [u.id, u]))
    return (id) => map.get(id)?.username || `Utilisateur #${id}`
  }, [users])

  // AERR130 — relecture en échec : la liste reste, l'écran le dit (Réessayer).
  const [configsEnEchec, setConfigsEnEchec] = useState(false)
  const reload = () => fetchAllPages((page, { page_size: pageSize } = {}) =>
    reportingApi.listDashboardConfigs({ page, page_size: pageSize }).then((r) => r.data))
    .then((rows) => { setConfigs(Array.isArray(rows) ? rows : (rows?.results ?? [])); setConfigsEnEchec(false) })
    .catch(() => setConfigsEnEchec(true))

  useEffect(() => {
    let active = true
    // ENF15 — toutes les pages des listes paginées (jamais la seule page 1).
    Promise.all([
      lireToutesLesPages((p) => reportingApi.listDashboardConfigs(p)),
      reportingApi.effectiveDashboardConfig(),
      lireToutesLesPages((p) => api.get('/users/', { params: p })),
    ])
      .then(([c, e, u]) => {
        if (!active) return
        setConfigs(c)
        setEffective(e.data)
        setUsers(u)
        setConfigsEnEchec(false)
      })
      .catch(() => { if (active) setConfigsEnEchec(true) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [essai])

  const openCreate = () => {
    setScope('tier')
    setTier('normal')
    setUserId('')
    setCards([...ALL_CARDS])
    setDialogOpen(true)
  }

  const toggleCard = (key) =>
    setCards((cur) => cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key])

  const submit = (e) => {
    e.preventDefault()
    setSaving(true)
    // Config soit per-user (user, menu_tier vide) soit de palier (user null,
    // menu_tier) — jamais les deux (validé côté serveur).
    const payload = scope === 'user'
      ? { user: userId, cards }
      : { menu_tier: tier, cards }
    reportingApi.saveDashboardConfig(null, payload)
      .then(() => {
        toast.success('Configuration enregistrée.')
        setDialogOpen(false)
        reload()
      })
      .catch(() => toast.error('Échec de l’enregistrement de la configuration.'))
      .finally(() => setSaving(false))
  }

  const remove = async (cfg) => {
    const label = cfg.user ? userName(cfg.user) : (TIER_LABEL[cfg.menu_tier] || cfg.menu_tier)
    const ok = await confirmDelete({
      title: 'Supprimer cette configuration ?',
      description: `La configuration « ${label} » sera supprimée.`,
    })
    if (!ok) return
    reportingApi.deleteDashboardConfig(cfg.id)
      .then(() => {
        toast.success('Configuration supprimée.')
        setConfigs((l) => l.filter((c) => c.id !== cfg.id))
        reload()
      })
      .catch(() => toast.error('Suppression impossible.'))
  }

  const columns = [
    {
      id: 'scope', header: 'Portée', width: 160,
      accessor: (r) => (r.user ? 'Utilisateur' : 'Palier'),
      cell: (v, r) => (
        <Badge tone={r.user ? 'info' : 'primary'}>
          {r.user ? 'Utilisateur' : 'Palier de rôle'}
        </Badge>
      ),
    },
    {
      id: 'cible', header: 'Cible',
      accessor: (r) => (r.user ? userName(r.user) : (TIER_LABEL[r.menu_tier] || r.menu_tier)),
    },
    {
      id: 'cards', header: 'Cartes activées',
      accessor: (r) => (r.cards || []).length,
      cell: (v, r) => (
        <span className="text-sm text-muted-foreground">
          {(r.cards || []).map((k) => CARD_LABELS[k] || k).join(', ') || 'Aucune'}
        </span>
      ),
    },
    colonneSupprimer(remove, 70),
  ]

  return (
    <div className="page">
      <PageHeader
        title="Configuration des tableaux de bord"
        subtitle="Choisissez les cartes affichées par utilisateur ou par palier de rôle."
      />

      {effective && (
        <Card className="mb-4">
          <CardContent className="flex flex-wrap items-center gap-2 p-4" data-testid="effective-config">
            <span className="text-sm font-semibold">Ma configuration effective</span>
            <Badge tone="neutral">{SOURCE_LABELS[effective.source] || effective.source}</Badge>
            <span className="text-sm text-muted-foreground">
              {(effective.cards || []).map((k) => CARD_LABELS[k] || k).join(', ')}
            </span>
          </CardContent>
        </Card>
      )}

      {/* XPLT9 — sélecteur de dashboard FG381 + sa barre de filtres globaux
          (plage de dates, commercial, canal, catégorie produit), persistés
          dans `layout.globalFilters`. */}
      <StateBlock
        error={dashboardsEnEchec && 'Impossible de lire la liste des tableaux de bord.'}
        onRetry={reessayer}
      />
      {dashboards.length > 0 && (
        <Card className="mb-4">
          <CardContent className="flex flex-col gap-3 p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm font-semibold">Filtres globaux d’un tableau de bord</span>
              <Select value={selectedDashboardId} onValueChange={selectDashboard}>
                <SelectTrigger className="w-64" aria-label="Choisir un tableau de bord">
                  <SelectValue placeholder="Choisir un tableau de bord…" />
                </SelectTrigger>
                <SelectContent>
                  {dashboards.map((d) => (
                    <SelectItem key={d.id} value={String(d.id)}>{d.titre}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {/* Le serveur lit `layout.global_filters`, la barre écrit
                `globalFilters` : ces filtres n'agissent sur aucun chiffre. */}
            <p className="text-sm text-muted-foreground">
              Ces filtres sont enregistrés avec le tableau de bord, mais ils ne
              changent pas encore les chiffres affichés.
            </p>
            {selectedDashboardId && (
              <DashboardFilterBar
                dashboardId={Number(selectedDashboardId)}
                layout={selectedLayout}
                onLayoutChange={setSelectedLayout}
                onReload={() => {}}
              />
            )}
            {/* NTI18N53 — widget « Répartition des clients par langue documentaire ». */}
            {selectedDashboardId && (
              <RepartitionLangueWidget
                dashboardId={Number(selectedDashboardId)}
                layout={selectedLayout}
                onLayoutChange={setSelectedLayout}
              />
            )}
          </CardContent>
        </Card>
      )}

      <div className="mb-4 flex justify-end">
        <Button onClick={openCreate}><Plus /> Nouvelle configuration</Button>
      </div>

      {configsEnEchec && (
        <p role="status" className="mb-3 text-sm text-muted-foreground">
          Configurations pas à jour — lecture impossible.{' '}
          <Button size="sm" variant="outline" onClick={reessayer}>Réessayer</Button>
        </p>
      )}
      {loading ? (
        <ChargementPage />
      ) : configs.length === 0 ? (!configsEnEchec && (
        <EmptyState
          icon={LayoutGrid}
          title="Aucune configuration"
          description="Sans configuration, chaque utilisateur voit les cartes par défaut de son rôle."
          className="my-6"
        />
      )) : (
        <DataTable
          data={configs}
          columns={columns}
          getRowId={(row) => row.id}
          searchable={false}
          pageSize={25}
          aria-label="Configurations de tableau de bord"
        />
      )}

      {/* Dialogue de création */}
      <ResponsiveDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title="Nouvelle configuration de tableau de bord"
        description="Une config est soit par palier de rôle, soit par utilisateur (jamais les deux)."
      >
        <form onSubmit={submit} noValidate className="flex flex-col gap-3">
          <div>
            <Label>Portée</Label>
            <div className="mt-1">
              <Segmented options={SCOPES} value={scope} onChange={setScope} aria-label="Portée de la configuration" />
            </div>
          </div>

          {scope === 'tier' ? (
            <div>
              <Label htmlFor="dc-tier">Palier de rôle</Label>
              <Select value={tier} onValueChange={setTier} aria-label="Palier de rôle">
                <SelectTrigger id="dc-tier"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {TIERS.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div>
              <Label htmlFor="dc-user">Utilisateur</Label>
              <Select value={userId} onValueChange={setUserId} aria-label="Utilisateur">
                <SelectTrigger id="dc-user"><SelectValue placeholder="Choisir un utilisateur…" /></SelectTrigger>
                <SelectContent>
                  {users.map((u) => <SelectItem key={u.id} value={String(u.id)}>{u.username}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}

          <div>
            <Label>Cartes affichées</Label>
            <div className="mt-1 grid grid-cols-2 gap-2">
              {ALL_CARDS.map((key) => (
                <label key={key} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={cards.includes(key)} onCheckedChange={() => toggleCard(key)} />
                  {CARD_LABELS[key]}
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Annuler</Button>
            <Button type="submit" loading={saving} disabled={scope === 'user' && !userId}>Créer</Button>
          </div>
        </form>
      </ResponsiveDialog>
    </div>
  )
}
