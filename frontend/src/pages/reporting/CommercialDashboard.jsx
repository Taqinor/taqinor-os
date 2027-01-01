import { useMemo, useState } from 'react'
import { TrendingUp, Award, Target, Clock, AlertCircle, Download } from 'lucide-react'
import reportingApi from '../../api/reportingApi'
import { formatMAD, formatNumber } from '../../lib/format'
import {
  Card, CardContent, CardTitle, Skeleton, EmptyState, Segmented, Button, Badge, toast,
  ErrorBoundary,
} from '../../ui'
// VX148 — `ChartEmpty` sur la carte de graphe vide (entonnoir) : 0 site
// d'appel dans `pages/**` malgré un kit déjà testé/thémé.
import { BarArrondie, ChartEmpty } from '../../ui/charts'
import { Table } from './Table'
import KpiCard from './KpiCard'
import VoirEnTableau from '../../features/reporting/socle/VoirEnTableau'
import { useChargementRapport } from './useChargementRapport'
import StateBlock from '../../components/StateBlock'
import { usePeriode } from '../../features/reporting/socle/usePeriode'
import SelecteurPeriode from '../../features/reporting/socle/SelecteurPeriode'
import { libellePeriode } from '../../features/reporting/socle/periodes'
import { rowsToCSV, exportFileName } from '../../ui/datatable/csv'

// ── Utilitaires d'affichage ────────────────────────────────────────────────
const pct = (v) => (v == null ? '—' : `${v} %`)
const jours = (v) => (v == null ? '—' : `${v} j`)
const mad = (v) => formatMAD(v, { decimals: 0 })

// Ton de barre d'entonnoir selon le taux de conversion (tokens du kit charts).
const barTone = (pctVal) => {
  if (pctVal >= 60) return 'success'
  if (pctVal >= 30) return 'warning'
  return 'info'
}

const TABS = [
  { value: 'funnel', label: 'Entonnoir & vélocité' },
  { value: 'leaderboard', label: 'Classement' },
  { value: 'winloss', label: 'Gains / Pertes' },
]

export default function CommercialDashboard() {
  const [tab, setTab] = useState('funnel')
  // Seuls le tableau et les gains/pertes lisent `from`/`to` au serveur ; la
  // vélocité par étape (`pipeline/velocity/`) porte sur tout l'historique.
  const { periode, params, changer } = usePeriode()
  const dates = libellePeriode(periode)
  // parametres-requete: from, to
  const tableau = useChargementRapport(reportingApi.commercialDashboard, params)
  // parametres-requete: from, to
  const gains = useChargementRapport(reportingApi.winLossBySource, params)
  const etapes = useChargementRapport(reportingApi.funnelVelocity)
  const dash = tableau.data
  const winLoss = gains.data
  const velocity = etapes.data?.velocity || []
  const leadsCrees = `Leads créés : ${dates}`
  const devisAcceptes = `Devis acceptés : ${dates}`

  // Données d'entonnoir prêtes pour BarArrondie (barres horizontales, ton dérivé).
  const funnelBars = useMemo(
    () => (dash?.funnel || []).map(f => ({
      label: f.label,
      value: f.conversion_pct ?? 0,
      count: f.count,
      color: barTone(f.conversion_pct ?? 0),
    })),
    [dash],
  )

  // VX29 — Export du classement (frontend-only : pas d'endpoint xlsx pour ce
  // tableau de bord ; le kit CSV est ouvert nativement par Excel via le BOM
  // UTF-8, sans dépendance ni changement backend). `prix_achat` jamais exposé.
  const exportLeaderboard = () => {
    const rows = dash?.leaderboard || []
    if (rows.length === 0) {
      toast.error('Aucun commercial à exporter.')
      return
    }
    const columns = [
      { id: 'rang', header: 'Rang', exportValue: (_r, i) => i + 1 },
      { id: 'commercial', header: 'Commercial' },
      { id: 'ca_ht', header: 'CA HT signé' },
      { id: 'nb_devis_signes', header: 'Devis signés' },
      { id: 'avg_deal_ht', header: 'Deal moyen HT' },
      { id: 'win_rate_pct', header: 'Taux victoire (%)' },
      { id: 'kwc', header: 'kWc' },
    ]
    const csv = rowsToCSV(rows.map((r, i) => ({ ...r, rang: i + 1 })), columns)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = exportFileName('classement-commercial', { ext: 'csv' })
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    toast.success('Classement exporté.')
  }

  return (
    <div className="ui-root page flex flex-col gap-6">
      {/* En-tête */}
      <div className="page-header">
        <h2 className="font-display text-2xl font-semibold tracking-tight">Tableau commercial</h2>
      </div>

      <SelecteurPeriode periode={periode} onChange={changer} />

      {/* KPIs rapides */}
      <StateBlock loading={tableau.loading} error={tableau.error} onRetry={tableau.recharger}
        errorText="Chiffres clés indisponibles." />
      {dash && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard icon={<Target className="size-4" />} label="Total leads" value={dash.total_leads}
            periode={leadsCrees}
            definition="Leads non archivés créés sur la période, perdus compris, dans votre périmètre." />
          <KpiCard icon={<Award className="size-4" />} label="Leads signés" value={dash.total_signes}
            periode={leadsCrees}
            definition="Parmi les leads créés sur la période : ceux à l'étape signée, non perdus." />
          <KpiCard icon={<TrendingUp className="size-4" />} label="Taux de victoire"
            value={dash.total_leads === 0 ? '—' : pct(dash.win_rate_pct)}
            periode={leadsCrees}
            definition="Leads signés divisés par les leads non perdus créés sur la période." />
          <KpiCard icon={<Clock className="size-4" />} label="Vélocité moyenne"
            value={jours(dash.sales_velocity?.avg_days)}
            periode={devisAcceptes}
            definition="Moyenne des jours entre la création du lead et l'acceptation du devis (délais de 0 à 730 jours)." />
        </div>
      )}

      {/* Onglets */}
      <Segmented value={tab} onChange={setTab} options={TABS} />

      {/* ── Onglet Entonnoir ─────────────────────────────────────────────── */}
      {/* VX205 — chaque onglet isolé dans SA PROPRE `ErrorBoundary` : un throw
          n'emporte que ce panneau, le Segmented (hors boundary) reste
          utilisable pour changer d'onglet. */}
      {tab === 'funnel' && (
        <ErrorBoundary>
          <div className="flex flex-col gap-4">
          <StateBlock loading={tableau.loading} error={tableau.error} onRetry={tableau.recharger}
            errorText="Impossible de charger le tableau de bord." />
          {dash && (
            <>
              <Card>
                <CardContent className="pt-4">
                  <CardTitle className="mb-4 text-sm uppercase tracking-wide text-muted-foreground">
                    Entonnoir de conversion
                  </CardTitle>
                  <p className="mb-3 text-xs text-muted-foreground">
                    Étape actuelle des leads non perdus. {leadsCrees}
                  </p>
                  {funnelBars.length === 0 ? (
                    <ChartEmpty
                      icon={Target}
                      title="Aucune donnée d'entonnoir"
                      description={`Aucun lead à placer dans le pipeline. ${leadsCrees}`}
                    />
                  ) : (
                    <VoirEnTableau
                      titre="Entonnoir de conversion" rows={funnelBars}
                      columns={[
                        { key: 'label', header: 'Étape', cell: (f) => f.label },
                        { key: 'count', header: 'Leads', align: 'right', cell: (f) => formatNumber(f.count) },
                        { key: 'value', header: 'Part des leads', align: 'right', cell: (f) => pct(f.value) },
                      ]}
                    >
                      <BarArrondie
                        data={funnelBars}
                        layout="vertical"
                        height={Math.max(160, funnelBars.length * 42)}
                        categoryWidth={130}
                        tooltipFormat={(value, _name, entry) =>
                          `${entry?.payload?.count ?? 0} leads · ${pct(value)}`}
                      />
                    </VoirEnTableau>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-4">
                  <CardTitle className="mb-4 text-sm uppercase tracking-wide text-muted-foreground">
                    Temps moyen par étape (goulots d'étranglement)
                  </CardTitle>
                  <p className="mb-3 text-xs text-muted-foreground">{leadsCrees}</p>
                  <Table
                    aria-label="Temps moyen par étape"
                    columns={[
                      { key: 'label', header: 'Étape' },
                      { key: 'avg_days', header: 'Durée moy.', align: 'right', cell: (r) => jours(r.avg_days) },
                      { key: 'sample_count', header: 'Échantillon', align: 'right' },
                    ]}
                    rows={dash.time_in_stage}
                    getRowKey={(r) => r.stage}
                    empty={<EmptyState icon={Clock} title="Aucune mesure" description="Pas encore de transitions d'étape mesurées." />}
                  />
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-4">
                  <CardTitle className="mb-2 text-sm uppercase tracking-wide text-muted-foreground">
                    Vélocité de vente
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">
                    {devisAcceptes}. Délai moyen lead → devis accepté :
                    <strong className="ml-1.5 text-foreground">{jours(dash.sales_velocity?.avg_days)}</strong>
                    {dash.sales_velocity?.sample_count > 0 && (
                      <span className="ml-2 text-muted-foreground">
                        ({dash.sales_velocity.sample_count} devis)
                      </span>
                    )}
                  </p>
                </CardContent>
              </Card>

            </>
          )}

              {/* WIR100(a) — Vélocité par étape (FG29) : durée moyenne de séjour
                  + leads actuellement en attente (goulots réels). */}
              <Card>
                <CardContent className="pt-4">
                  <CardTitle className="mb-1 text-sm uppercase tracking-wide text-muted-foreground">
                    Vélocité par étape
                  </CardTitle>
                  <p className="mb-3 text-xs text-muted-foreground">
                    Tout l'historique : ne suit pas la période. « En attente » compte aussi les leads perdus.
                  </p>
                  <StateBlock loading={etapes.loading} error={etapes.error} onRetry={etapes.recharger}
                    errorText="Vélocité par étape indisponible." />
                  {etapes.data && (
                    <Table
                      aria-label="Vélocité par étape"
                      columns={[
                        { key: 'label', header: 'Étape' },
                        { key: 'avg_days', header: 'Durée moy.', align: 'right', cell: (r) => jours(r.avg_days) },
                        { key: 'currently_in_stage', header: 'En attente', align: 'right' },
                        { key: 'sample_count', header: 'Échantillon', align: 'right' },
                      ]}
                      rows={velocity}
                      getRowKey={(r) => r.stage}
                      empty={<EmptyState icon={Clock} title="Aucune mesure" description="Pas encore de transitions d'étape mesurées." />}
                    />
                  )}
                </CardContent>
              </Card>
          </div>
        </ErrorBoundary>
      )}

      {/* ── Onglet Classement ─────────────────────────────────────────────── */}
      {tab === 'leaderboard' && (
        <ErrorBoundary>
          <StateBlock loading={tableau.loading} error={tableau.error} onRetry={tableau.recharger}
            errorText="Impossible de charger le classement." />
          {dash && (
            <Card>
              <CardContent className="pt-4">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <CardTitle className="text-sm uppercase tracking-wide text-muted-foreground">
                    Classement commerciaux
                  </CardTitle>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={exportLeaderboard}
                    disabled={(dash.leaderboard || []).length === 0}
                  >
                    <Download className="size-3.5" />
                    Exporter
                  </Button>
                </div>
                <p className="mb-3 text-xs text-muted-foreground">
                  Devis signés et montants : {devisAcceptes}. Taux de victoire : {leadsCrees}.
                </p>
                {dash.leaderboard.length === 0 ? (
                  <EmptyState
                    icon={Award}
                    title="Aucun devis signé"
                    description={`Aucun devis signé. ${devisAcceptes}`}
                  />
                ) : (
                  <Table
                    aria-label="Classement commerciaux"
                    columns={[
                      { key: 'rang', header: '#', cell: (_r, i) => <span className="text-muted-foreground">{i + 1}</span> },
                      { key: 'commercial', header: 'Commercial', cell: (r) => <span className="font-medium">{r.commercial}</span> },
                      { key: 'ca_ht', header: 'CA HT signé', align: 'right', cell: (r) => mad(r.ca_ht) },
                      { key: 'nb_devis_signes', header: 'Devis signés', align: 'right', cell: (r) => r.nb_devis_signes ?? '—' },
                      { key: 'avg_deal_ht', header: 'Deal moyen HT', align: 'right', cell: (r) => mad(r.avg_deal_ht) },
                      { key: 'win_rate_pct', header: 'Taux victoire', align: 'right', cell: (r) => pct(r.win_rate_pct) },
                      {
                        key: 'kwc',
                        header: 'kWc',
                        align: 'right',
                        cell: (r) => (parseFloat(r.kwc || 0) > 0 ? `${formatNumber(r.kwc, { decimals: 1 })} kWc` : '—'),
                      },
                    ]}
                    rows={dash.leaderboard}
                    getRowKey={(r) => r.commercial}
                  />
                )}
              </CardContent>
            </Card>
          )}
        </ErrorBoundary>
      )}

      {/* ── Onglet Gains / Pertes ─────────────────────────────────────────── */}
      {tab === 'winloss' && (
        <ErrorBoundary>
          <StateBlock loading={gains.loading} error={gains.error} onRetry={gains.recharger}
            errorText="Impossible de charger les données gains/pertes." />
          {winLoss && (
            <div className="flex flex-col gap-4">
              {/* Récapitulatif */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <KpiCard label="Total leads" value={winLoss.summary.nb_total} periode={leadsCrees}
                  definition="Leads non archivés créés sur la période, dans votre périmètre." />
                <KpiCard label="Gagnés (Signés)" value={winLoss.summary.nb_won} periode={leadsCrees}
                  definition="Leads à l'étape signée, non perdus." />
                <KpiCard label="Perdus" value={winLoss.summary.nb_lost} periode={leadsCrees}
                  definition="Leads marqués perdus." />
                <KpiCard label="Taux de clôture global"
                  value={winLoss.summary.nb_total === 0 ? '—' : pct(winLoss.summary.overall_close_rate_pct)}
                  periode={leadsCrees}
                  definition="Gagnés divisés par les leads non perdus." />
              </div>

              {/* Taux par canal marketing */}
              <Card>
                <CardContent className="pt-4">
                  <CardTitle className="mb-4 text-sm uppercase tracking-wide text-muted-foreground">
                    Taux de clôture par canal
                  </CardTitle>
                  <p className="mb-3 text-xs text-muted-foreground">{leadsCrees}</p>
                  <Table
                    aria-label="Taux de clôture par canal"
                    columns={[
                      { key: 'label', header: 'Canal' },
                      { key: 'total', header: 'Total', align: 'right' },
                      { key: 'won', header: 'Gagnés', align: 'right' },
                      { key: 'close_rate_pct', header: 'Taux', align: 'right', cell: (r) => <span className="font-medium">{pct(r.close_rate_pct)}</span> },
                    ]}
                    rows={winLoss.by_canal}
                    getRowKey={(r) => r.canal}
                    empty={<EmptyState icon={AlertCircle} title="Aucune donnée" description="Pas encore de leads rattachés à un canal." />}
                  />
                </CardContent>
              </Card>

              {/* Top motifs de perte */}
              <Card>
                <CardContent className="pt-4">
                  <CardTitle className="mb-4 text-sm uppercase tracking-wide text-muted-foreground">
                    Top motifs de perte
                  </CardTitle>
                  <p className="mb-3 text-xs text-muted-foreground">{leadsCrees}</p>
                  {winLoss.top_loss_reasons.length === 0 ? (
                    <EmptyState
                      icon={Award}
                      title="Aucune perte"
                      description={`Aucun lead perdu. ${leadsCrees}`}
                    />
                  ) : (
                    <div className="flex flex-col gap-2">
                      {winLoss.top_loss_reasons.map((r, i) => (
                        <div key={r.motif} className="flex items-center gap-3">
                          <span className="w-6 text-right text-xs text-muted-foreground">{i + 1}</span>
                          <span className="flex-1 text-sm">{r.motif}</span>
                          <Badge tone="danger">{r.count}</Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Par source technique */}
              <Card>
                <CardContent className="pt-4">
                  <CardTitle className="mb-4 text-sm uppercase tracking-wide text-muted-foreground">
                    Taux par source technique
                  </CardTitle>
                  <p className="mb-3 text-xs text-muted-foreground">{leadsCrees}</p>
                  <Table
                    aria-label="Taux par source technique"
                    columns={[
                      { key: 'label', header: 'Source' },
                      { key: 'total', header: 'Total', align: 'right' },
                      { key: 'won', header: 'Gagnés', align: 'right' },
                      { key: 'close_rate_pct', header: 'Taux', align: 'right', cell: (r) => <span className="font-medium">{pct(r.close_rate_pct)}</span> },
                    ]}
                    rows={winLoss.by_source_technique}
                    getRowKey={(r) => r.source}
                    empty={<EmptyState icon={AlertCircle} title="Aucune donnée" description="Pas encore de source technique renseignée." />}
                  />
                </CardContent>
              </Card>
            </div>
          )}
        </ErrorBoundary>
      )}
    </div>
  )
}
