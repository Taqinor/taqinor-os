import { useMemo, useState } from 'react'
import { PageHeader } from '../../ui/PageHeader'
import { TrendingUp, Award, Target, Clock, AlertCircle } from 'lucide-react'
import reportingApi from '../../api/reportingApi'
import { formatNumber } from '../../lib/format'
import {
  Card, CardContent, CardTitle, Skeleton, EmptyState, Segmented, Badge,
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
import { pct, jours } from '../../features/reporting/socle/formats'
import SelecteurPeriode from '../../features/reporting/socle/SelecteurPeriode'
import { periodeEnPhrase } from '../../features/reporting/socle/periodes'

// Ton de barre d'entonnoir selon le taux de conversion (tokens du kit charts).
const barTone = (pctVal) => {
  if (pctVal >= 60) return 'success'
  if (pctVal >= 30) return 'warning'
  return 'info'
}

const TABS = [
  { value: 'funnel', label: 'Entonnoir & vélocité' },
  { value: 'winloss', label: 'Gains / Pertes' },
]

export default function CommercialDashboard() {
  const [tab, setTab] = useState('funnel')
  // Seuls le tableau et les gains/pertes lisent `from`/`to` au serveur ; la
  // vélocité par étape (`pipeline/velocity/`) porte sur tout l'historique.
  const { periode, params, changer } = usePeriode()
  const dates = periodeEnPhrase(periode)
  // parametres-requete: from, to
  const tableau = useChargementRapport(reportingApi.commercialDashboard, params)
  // parametres-requete: from, to
  const gains = useChargementRapport(reportingApi.winLossBySource, params)
  const etapes = useChargementRapport(reportingApi.funnelVelocity)
  const dash = tableau.data
  const winLoss = gains.data
  const velocity = etapes.data?.velocity || []
  const leadsCrees = `Leads créés ${dates}`
  const devisAcceptes = `Devis acceptés ${dates}`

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

  return (
    <div className="ui-root page flex flex-col gap-6">
      {/* En-tête */}
      <PageHeader className="mb-0" title="Tableau commercial" />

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
            definition="Moyenne des jours entre le premier contact noté sur le lead et la signature du devis. Un devis dont le lead n'a pas de premier contact noté n'y entre pas." />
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
                <CardContent className="pt-4 sm:pt-5">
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
                <CardContent className="pt-4 sm:pt-5">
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
                <CardContent className="pt-4 sm:pt-5">
                  <CardTitle className="mb-2 text-sm uppercase tracking-wide text-muted-foreground">
                    Vélocité de vente
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">
                    {devisAcceptes}. Délai moyen premier contact → signature :
                    <strong className="ml-1.5 text-foreground">{jours(dash.sales_velocity?.avg_days)}</strong>
                    {dash.sales_velocity?.sample_count > 0 && (
                      <span className="ml-2 text-muted-foreground">
                        ({dash.sales_velocity.sample_count} devis)
                      </span>
                    )}
                    {dash.sales_velocity?.non_mesures > 0 && (
                      <span className="ml-2">
                        {`Sans premier contact noté : ${dash.sales_velocity.non_mesures} devis, non mesurés.`}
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
                <CardContent className="pt-4 sm:pt-5">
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
                <CardContent className="pt-4 sm:pt-5">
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
                <CardContent className="pt-4 sm:pt-5">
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
                <CardContent className="pt-4 sm:pt-5">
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
