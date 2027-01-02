import { useEffect, useMemo, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import {
  RefreshCw, Wallet, Clock, Users, Package, BarChart3, AlertTriangle, Download,
} from 'lucide-react'
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend,
} from 'recharts'
import { fetchDashboard } from '../features/reporting/store/reportingSlice'
import reportingApi from '../api/reportingApi'
import api from '../api/axios'
import { downloadXlsx } from '../api/importApi'
import { formatDate, formatMAD, formatNumber, formatPercent, toNumber } from '../lib/format'
import {
  Button, Card, CardHeader, CardTitle, CardContent, CardDescription,
  Badge, StatusPill, Segmented, Skeleton, EmptyState, Progress,
} from '../ui'
import { toast } from '../ui/confirm'
// VX28 — un seul langage de graphique (kit ui/charts) + un seul PageHeader.
// Le camembert « Répartition des factures » reste en recharts natif (le kit ne
// fournit pas de primitive Pie) ; l'aire CA et les barres top-produits passent
// au kit.
import {
  AreaSansAxe, BarArrondie, ChartTooltip, ChartEmpty, CaCompareChart, CaCompareToggle,
} from '../ui/charts'
import { categoricalColor } from '../ui/charts/chart-theme'
import KpiCard from './reporting/KpiCard'
import VoirEnTableau from '../features/reporting/socle/VoirEnTableau'
import { PageHeader } from '../ui/PageHeader'
import { Table } from './reporting/Table'
import KpiP2pCard from '../features/reporting/KpiP2pCard'
import { useHasPermission, useIsAdminOrResponsable, useCanLireTableauDeBord } from '../hooks/useHasPermission'

// ── Formatage monétaire (MAD, sans décimales) ────────────────────────────────
// K149 — toutes les figures passent par les utilitaires F19 (Intl fr-MA / MAD).
const mad = (v) => formatMAD(v, { decimals: 0 })

// K149 — Montant COMPACT pour les tuiles KPI (« 1,2 M MAD », « 320 k MAD »).
// Notation compacte fr-MA + suffixe MAD ; tiret cadratin si valeur invalide.
const dhCompact = (v) => {
  const n = toNumber(v)
  if (n === null) return '—'
  const body = new Intl.NumberFormat('fr-MA', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(n)
  return `${body} MAD`
}

// ── Barre de conversion (J146 — composant Progress partagé) ──────────────────
function ConversionBar({ label, value, max, tone }) {
  // AANA57 — effectifs seuls : aucun pourcentage calculé ici (le seul taux du
  // tunnel est `conversion.taux_acceptation_pct`, servi) ; largeur bornée à 100 %.
  const largeur = max > 0 ? Math.min(value / max, 1) * 100 : 0
  return (
    <div className="mb-3">
      <div className="mb-1 flex items-center justify-between text-sm text-muted-foreground">
        <span>{label}</span>
        <span className="font-semibold tabular-nums text-foreground">{formatNumber(value)}</span>
      </div>
      <Progress value={largeur} tone={tone} aria-label={label} aria-valuetext={formatNumber(value)} />
    </div>
  )
}

// « du 1er au 15 janvier » pour le mois en cours, sinon les deux dates.
function periodeLisible(du, au) {
  if (!du || !au) return undefined
  if (du.slice(0, 7) !== au.slice(0, 7) || !du.endsWith('-01')) {
    return `du ${formatDate(du)} au ${formatDate(au)}`
  }
  const jour = Number(au.slice(8))
  const mois = new Date(`${du}T12:00:00`).toLocaleDateString('fr-MA', { month: 'long' })
  return jour === 1 ? `le 1er ${mois}` : `du 1er au ${jour} ${mois}`
}

// ── Valeur du pipeline (T7) — section auto-chargée (lecture seule) ───────────
function StageTable({ title, rows, keyField, labelField, entete, unite }) {
  // J146 — migré vers le primitif Table partagé (plus de <table data-table>).
  // L878 — le primitif enveloppe toujours sa table d'un conteneur scrollable.
  return (
    <div>
      <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </div>
      <Table
        aria-label={title}
        getRowKey={(s) => s[keyField]}
        columns={[
          { key: labelField, header: entete, cell: (s) => s[labelField] },
          { key: 'count', header: unite, align: 'right', cellClassName: 'text-muted-foreground', cell: (s) => formatNumber(s.count) },
          { key: 'valeur', header: 'Valeur TTC', align: 'right', cellClassName: 'font-semibold', cell: (s) => mad(s.valeur) },
        ]}
        rows={rows}
      />
    </div>
  )
}

function PipelineSection() {
  const [p, setP] = useState(null)
  // 'loading' | 'ok' | 'error' — distingue le chargement d'un échec de fetch.
  const [phase, setPhase] = useState('loading')
  const [tentative, setTentative] = useState(0)
  useEffect(() => {
    reportingApi.getPipeline()
      .then((r) => { setP(r.data); setPhase('ok') })
      .catch(() => { setP(null); setPhase('error') })
  }, [tentative])
  if (phase === 'error') {
    return (
      <Card className="mb-6">
        <CardHeader><CardTitle>Valeur du pipeline</CardTitle></CardHeader>
        <CardContent>
          <p className="text-sm text-destructive">
            Valeur du pipeline indisponible
          </p>
          <Button variant="outline" size="sm" className="mt-2"
            onClick={() => { setPhase('loading'); setTentative((n) => n + 1) }}>
            <RefreshCw /> Réessayer
          </Button>
        </CardContent>
      </Card>
    )
  }
  if (!p) return null

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>Valeur du pipeline</CardTitle>
        <CardDescription>
          Tout l'historique. Prévision pondérée (devis TTC, sinon montant estimé du lead) :{' '}
          <strong className="text-foreground tabular-nums">{mad(p.prevision_ponderee)}</strong>
          {' · '}Gagnés : <strong className="text-foreground tabular-nums">{formatNumber(p.gagnes.count)}</strong>{' '}
          ({mad(p.gagnes.valeur)} TTC)
          {p.gagnes.sans_devis_signe > 0
            && ` · dont ${formatNumber(p.gagnes.sans_devis_signe)} sans devis signé, comptés sans valeur`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid gap-5 md:grid-cols-2">
          <StageTable title="Par étape" rows={p.par_etape} keyField="stage" labelField="label" entete="Étape" unite="Leads" />
          <div className="space-y-4">
            <StageTable title="Devis par statut" rows={p.devis_par_statut} keyField="statut" labelField="label" entete="Statut" unite="Devis" />
            {p.perdus_par_motif.length > 0 && (
              <div>
                <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Pertes par motif
                </div>
                <Table
                  aria-label="Pertes par motif"
                  getRowKey={(m) => m.motif}
                  columns={[
                    { key: 'motif', header: 'Motif', cell: (m) => m.motif },
                    { key: 'count', header: 'Leads', align: 'right', cellClassName: 'text-muted-foreground', cell: (m) => formatNumber(m.count) },
                    { key: 'valeur', header: 'Valeur TTC', align: 'right', cell: (m) => mad(m.valeur) },
                  ]}
                  rows={p.perdus_par_motif}
                />
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

// ── Squelette de chargement ──────────────────────────────────────────────────
function LoadingState() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((unused, i) => (
          <Card key={i} className="p-4 sm:p-5">
            <Skeleton className="h-3 w-1/2" />
            <Skeleton className="mt-3 h-7 w-2/3" />
            <Skeleton className="mt-2 h-3 w-1/3" />
          </Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((unused, i) => (
          <Card key={i}>
            <CardHeader><Skeleton className="h-4 w-1/3" /></CardHeader>
            <CardContent><Skeleton className="h-52 w-full" /></CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

export function Component() {
  const dispatch = useDispatch()
  // ADRG73 — l'export Excel exige `reporting_export` (serveur : DroitDeLaGrille,
  // repli hérité : compte sans rôle fin au palier responsable/admin).
  const aCodeExport = useHasPermission('reporting_export')
  const palierResponsable = useIsAdminOrResponsable()
  const sansRoleFin = !useSelector((s) => s.auth.role_nom)
  // ADRG145 — `GET reporting/dashboard/` exige la lecture des ventes (ADRG120, 1 définition).
  const peutLireTableau = useCanLireTableauDeBord()
  const peutExporter = peutLireTableau && (aCodeExport || (sansRoleFin && palierResponsable))
  const { data, loading, error } = useSelector((s) => s.reporting)

  // Fenêtre d'affichage du CA mensuel (filtrage CLIENT sur les données déjà
  // chargées — aucun appel API supplémentaire, comportement inchangé).
  const [caWindowMonths, setCaWindowMonths] = useState('12')
  // VX41 — comparaison togglable « période précédente » (off par défaut).
  const [caCompare, setCaCompare] = useState(false)
  // WIR100(b) — KPI fédérés (ARC40) : tuiles agrégées des modules actifs.
  const [kpiFederes, setKpiFederes] = useState(null)
  const [kpiFederesEchec, setKpiFederesEchec] = useState(false)
  const [kpiFederesTentative, setKpiFederesTentative] = useState(0)

  useEffect(() => {
    if (peutLireTableau) dispatch(fetchDashboard())
  }, [dispatch, peutLireTableau])

  useEffect(() => {
    reportingApi.kpiFederes()
      .then(r => { setKpiFederes(r.data?.tuiles || []); setKpiFederesEchec(false) })
      // 403 = compte hors palier (`IsResponsableOrAdmin`) : le bloc reste absent.
      .catch(e => { setKpiFederes(null); setKpiFederesEchec(e?.response?.status !== 403) })
  }, [kpiFederesTentative])

  const caWindow = useMemo(() => {
    if (!data?.ca_mensuel) return []
    const n = caWindowMonths === 'all' ? data.ca_mensuel.length : Number(caWindowMonths)
    return data.ca_mensuel.slice(-n)
  }, [data, caWindowMonths])

  // VX41 — la comparaison n'est honnête que pour la fenêtre 6 mois : le
  // backend `_ca_mensuel` renvoie toujours exactement 12 mois calendaires
  // (voir apps/reporting/views.py), donc les 6 mois qui précèdent la fenêtre
  // affichée existent déjà dans `data.ca_mensuel` — zéro appel API. Pour les
  // fenêtres 12 mois/Tout, il n'existe PAS de 12 mois précédents chargés :
  // on masque le bascule plutôt que d'inventer une donnée (checked-facts-only).
  const caCompareAvailable = caWindowMonths === '6' && (data?.ca_mensuel?.length ?? 0) >= 12
  const caWindowCompare = useMemo(() => {
    if (!caCompareAvailable) return []
    const precedent = data.ca_mensuel.slice(0, 6)
    return caWindow.map((m, i) => ({ ...m, caPrecedent: precedent[i]?.ca ?? 0 }))
  }, [caWindow, caCompareAvailable, data])

  // Export .xlsx (KPIs + créances clients), scopé société côté serveur.
  const exportDashboard = () => api
    .get('/reporting/dashboard/',
      { params: { export: 'xlsx' }, responseType: 'blob', suppressErrorToast: true })
    .then((r) => downloadXlsx(r.data, 'reporting-dashboard.xlsx'))
    .catch(() => { toast.error("L'export n'a pas pu être fait. Réessayez.") })

  const cartesKpiFederes = kpiFederesEchec ? (
    <Card className="mb-4">
      <CardHeader><CardTitle>KPI fédérés</CardTitle></CardHeader>
      <CardContent>
        <p className="text-sm text-destructive">Indicateurs fédérés indisponibles</p>
        <Button variant="outline" size="sm" className="mt-2"
          onClick={() => { setKpiFederesEchec(false); setKpiFederesTentative((n) => n + 1) }}>
          <RefreshCw /> Réessayer
        </Button>
      </CardContent>
    </Card>
  ) : kpiFederes && kpiFederes.length > 0 && (
    <Card className="mb-4">
      <CardHeader><CardTitle>KPI fédérés</CardTitle></CardHeader>
      <CardContent>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpiFederes.map((t) => (
            <KpiCard
              key={t.id}
              label={t.label}
              value={t.unite ? `${formatNumber(t.valeur)} ${t.unite}` : formatNumber(t.valeur)}
            />
          ))}
        </div>
      </CardContent>
    </Card>
  )

  if (!peutLireTableau) {
    return (
      <div className="ui-root page" style={{ maxWidth: 1200 }}>
        <PageHeader title="Reporting & Analytics" icon={BarChart3} />
        <EmptyState icon={AlertTriangle} title="Tableau réservé aux rôles des ventes" description="Votre rôle n'a pas accès au tableau de bord des ventes." />
        {cartesKpiFederes}
      </div>
    )
  }

  if (loading) {
    return (
      <div className="ui-root page" style={{ maxWidth: 1200 }}>
        {/* VX28 — PageHeader unifié. */}
        <PageHeader title="Reporting & Analytics" icon={BarChart3} />
        <LoadingState />
      </div>
    )
  }

  if (error) {
    return (
      <div className="ui-root page" style={{ maxWidth: 1200 }}>
        {/* VX28 — PageHeader unifié. */}
        <PageHeader title="Reporting & Analytics" icon={BarChart3} />
        <EmptyState
          icon={AlertTriangle}
          title="Données indisponibles"
          description={error}
          action={<Button onClick={() => dispatch(fetchDashboard())}><RefreshCw /> Réessayer</Button>}
        />
      </div>
    )
  }

  if (!data) return null

  const {
    kpis = {},
    top_produits = [],
    statuts_factures = [],
    conversion = {},
    stock_alerte = [],
    creances = [],
  } = data
  const caVide = caWindow.every((m) => m.ca === 0)

  return (
    <div className="ui-root page" style={{ maxWidth: 1200 }}>
      {/* VX28 — PageHeader unifié : titre + actions (export/actualiser). */}
      <PageHeader
        title="Reporting & Analytics"
        icon={BarChart3}
        actions={(
          <>
            {peutExporter && (
              <Button variant="outline" size="sm" onClick={exportDashboard}>
                <Download /> Exporter Excel
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => dispatch(fetchDashboard())}>
              <RefreshCw /> Actualiser
            </Button>
          </>
        )}
      />

      <PipelineSection />

      {/* ── KPIs ── */}
      <div className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          icon={<Wallet className="size-5" />} label="Encaissé" value={dhCompact(kpis.ca_paye)}
          base="TTC" periode={periodeLisible(kpis.ca_paye_du, kpis.ca_paye_au)}
          definition="Argent reçu des clients, à la date du paiement, toutes taxes comprises ; paiements rejetés exclus."
          vers="/ventes/paiements" libelleVers="Voir les paiements"
        />
        <KpiCard
          icon={<Clock className="size-5" />} label="En attente" value={dhCompact(kpis.ca_attente)}
          base="TTC" periode="à ce jour"
          definition="Total dû de la balance âgée : factures ouvertes à relancer, paiements et avoirs déduits ; factures contestées et retenues de garantie seules exclues."
          vers="/reporting/balance-agee" libelleVers="Voir la balance âgée"
        />
        <KpiCard
          icon={<Users className="size-5" />} label="Clients en base" value={formatNumber(kpis.nb_clients)}
          periode="à ce jour" definition="Tous les clients enregistrés, avec ou sans activité."
          vers="/crm" libelleVers="Ouvrir le CRM"
        />
        {/* `null` = le compte n'a pas droit à la valeur du stock de la société : tuile absente. */}
        {kpis.valeur_stock != null && (
          <KpiCard
            icon={<Package className="size-5" />} label="Valeur du stock" value={dhCompact(kpis.valeur_stock)}
            periode="à ce jour" definition="Quantité en stock × prix de vente, produits non archivés."
            vers="/stock" libelleVers="Voir le stock"
          />
        )}
      </div>

      {/* ── Graphiques ligne 1 ── */}
      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        {/* CA mensuel */}
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-3">
            <div>
              <CardTitle>Encaissé par mois</CardTitle>
              <CardDescription>
                TTC, au mois du paiement : {caWindow.length} derniers mois.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              {/* VX41 — comparaison « période précédente », uniquement quand la
                  fenêtre 6 mois laisse assez d'historique déjà chargé pour
                  l'afficher honnêtement (voir caCompareAvailable). */}
              {caCompareAvailable && (
                <CaCompareToggle caCompare={caCompare} setCaCompare={setCaCompare} />
              )}
              <Segmented
                size="sm"
                value={caWindowMonths}
                onChange={setCaWindowMonths}
                options={[
                  { value: '6', label: '6 mois' },
                  { value: '12', label: '12 mois' },
                  { value: 'all', label: 'Tout' },
                ]}
              />
            </div>
          </CardHeader>
          <CardContent>
            {caVide ? (
              <ChartEmpty
                icon={BarChart3}
                title="Aucun encaissement"
                description={`Aucun paiement reçu ces ${caWindow.length} derniers mois.`}
              />
            ) : caCompare && caCompareAvailable ? (
              <VoirEnTableau
                titre="Encaissé par mois" rows={caWindowCompare}
                columns={[
                  { key: 'mois', header: 'Mois', cell: (m) => m.mois },
                  { key: 'ca', header: 'Encaissé TTC', align: 'right', cell: (m) => mad(m.ca) },
                  { key: 'caPrecedent', header: 'Encaissé TTC, période précédente', align: 'right', cell: (m) => mad(m.caPrecedent) },
                ]}
              >
                <CaCompareChart data={caWindowCompare} height={220} format={(v) => mad(v)} />
              </VoirEnTableau>
            ) : (
              <VoirEnTableau
                titre="Encaissé par mois" rows={caWindow}
                columns={[
                  { key: 'mois', header: 'Mois', cell: (m) => m.mois },
                  { key: 'ca', header: 'Encaissé TTC', align: 'right', cell: (m) => mad(m.ca) },
                ]}
              >
                <AreaSansAxe
                  data={caWindow}
                  dataKey="ca"
                  xKey="mois"
                  tone="info"
                  name="Encaissé TTC"
                  height={220}
                  tooltipFormat={(v) => mad(v)}
                />
              </VoirEnTableau>
            )}
          </CardContent>
        </Card>

        {/* Top produits */}
        <Card>
          <CardHeader>
            <CardTitle>Top 5 produits vendus (quantité)</CardTitle>
            <CardDescription>Factures payées, tout l'historique.</CardDescription>
          </CardHeader>
          <CardContent>
            {top_produits.length === 0 ? (
              <ChartEmpty
                icon={Package}
                title="Aucune vente"
                description="Aucune vente enregistrée."
              />
            ) : (
              <VoirEnTableau
                titre="Top 5 produits vendus" rows={top_produits}
                columns={[
                  { key: 'nom', header: 'Produit', cell: (p) => p.nom },
                  { key: 'qte', header: 'Qté vendue', align: 'right', cell: (p) => formatNumber(p.qte) },
                ]}
              >
                <BarArrondie
                  data={top_produits}
                  dataKey="qte"
                  categoryKey="nom"
                  layout="vertical"
                  tone="primary"
                  name="Qté vendue"
                  height={220}
                  categoryWidth={100}
                  tooltipFormat={(v) => `${formatNumber(v)} unités`}
                />
              </VoirEnTableau>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Graphiques ligne 2 ── */}
      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        {/* Statuts factures */}
        <Card>
          <CardHeader>
            <CardTitle>Répartition des factures</CardTitle>
            <CardDescription>Nombre de factures par statut, tout l'historique.</CardDescription>
          </CardHeader>
          <CardContent>
            {statuts_factures.length === 0 ? (
              <ChartEmpty icon={BarChart3} title="Aucune facture" />
            ) : (
              <VoirEnTableau
                titre="Répartition des factures" rows={statuts_factures}
                columns={[
                  { key: 'name', header: 'Statut', cell: (s) => s.name },
                  { key: 'value', header: 'Factures', align: 'right', cell: (s) => formatNumber(s.value) },
                ]}
              >
                {/* Dessin seul : la légende et le tableau portent les valeurs. */}
                <div aria-hidden="true">
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart accessibilityLayer={false}>
                    <Pie
                      rootTabIndex={-1}
                      data={statuts_factures}
                      cx="50%" cy="50%"
                      innerRadius={55} outerRadius={80}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {statuts_factures.map((entry, i) => (
                        <Cell key={entry.name} fill={categoricalColor(i)} />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTooltip format={(v) => formatNumber(v)} />} />
                    <Legend iconType="circle" iconSize={10} wrapperStyle={{ fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
                </div>
              </VoirEnTableau>
            )}
          </CardContent>
        </Card>

        {/* Conversion */}
        <Card>
          <CardHeader>
            <CardTitle>Tunnel de conversion</CardTitle>
            <CardDescription>Effectifs : tout l'historique. Taux : devis envoyés sur 365 jours.</CardDescription>
          </CardHeader>
          <CardContent>
            <ConversionBar label="Devis créés" value={conversion.nb_devis} max={conversion.nb_devis} tone="info" />
            <ConversionBar label="Devis acceptés" value={conversion.nb_acceptes} max={conversion.nb_devis} tone="success" />
            <ConversionBar label="Factures émises" value={conversion.nb_factures} max={conversion.nb_devis} tone="primary" />
            {/* AANA29 — taux SERVI par le backend (contrat AANA1,
                conversion.taux_acceptation_pct) : jamais recalculé ici. L'ancienne
                formule factures ÷ devis dépassait 100 %. */}
            {conversion.taux_acceptation_pct != null && (
              <div className="mt-4 rounded-lg bg-muted px-3.5 py-2.5 text-sm text-muted-foreground">
                Devis acceptés / envoyés :{' '}
                <strong className="tabular-nums text-foreground">
                  {formatPercent(conversion.taux_acceptation_pct)}
                </strong>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Stock critique */}
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-2">
            <CardTitle>Stock sous seuil d'alerte</CardTitle>
            <Badge tone={stock_alerte.length > 0 ? 'warning' : 'success'}>{stock_alerte.length}</Badge>
          </CardHeader>
          <CardContent>
            {stock_alerte.length === 0 ? (
              <EmptyState
                icon={Package}
                title="Stocks au-dessus du seuil"
                description="Tous les stocks sont au-dessus du seuil."
                className="border-0 py-6"
              />
            ) : (
              <div className="flex flex-col gap-1.5">
                {stock_alerte.map((p, i) => {
                  const rupture = p.quantite_stock <= 0
                  return (
                    <div
                      key={i}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm ${
                        rupture ? 'border-destructive/30 bg-destructive/10' : 'border-warning/30 bg-warning/10'
                      }`}
                    >
                      <span className="min-w-0 flex-1 truncate font-medium text-foreground">{p.nom}</span>
                      <StatusPill
                        tone={rupture ? 'danger' : 'warning'}
                        dot={false}
                        label={rupture ? 'Rupture' : `${p.quantite_stock} / ${p.seuil_alerte}`}
                      />
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── WIR100(b) — KPI fédérés (ARC40) : tuiles agrégées des providers
          `kpi_providers` des modules actifs (rh/paie/contrats/compta…). ── */}
      {cartesKpiFederes}

      {/* ── AANA45 — Achats → paiement (KPI P2P, lecture seule, valeurs servies). ── */}
      <KpiP2pCard />

      {/* ── Créances clients ── */}
      {creances.length > 0 && (
        <Card className="mb-4">
          <CardHeader>
            <CardTitle>Créances clients (factures impayées)</CardTitle>
            <CardDescription>
              Reste dû TTC à ce jour, mêmes factures que la balance âgée : les 10 plus gros débiteurs au maximum.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table
              aria-label="Créances clients"
              columns={[
                { key: 'client', header: 'Client', cellClassName: 'font-medium', cell: (c) => c.client },
                { key: 'nb_factures', header: 'Nb factures', align: 'right', cellClassName: 'text-muted-foreground', cell: (c) => formatNumber(c.nb_factures) },
                { key: 'montant_total', header: 'Reste dû TTC', align: 'right', cellClassName: 'font-semibold text-destructive', cell: (c) => mad(c.montant_total) },
                {
                  key: 'jours_retard_max',
                  header: 'Retard max',
                  align: 'right',
                  cell: (c) => (c.jours_retard_max > 0
                    ? <StatusPill tone="danger" dot={false} label={`${c.jours_retard_max} j`} />
                    : <span className="text-muted-foreground">—</span>),
                },
              ]}
              rows={creances}
            />
          </CardContent>
        </Card>
      )}
    </div>
  )
}
