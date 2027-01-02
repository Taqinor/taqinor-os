import { useMemo, useState } from 'react'
import { PageHeader } from '../../ui/PageHeader'
import { Users } from 'lucide-react'
import reportingApi from '../../api/reportingApi'
import { DataTable, EmptyState, Segmented } from '../../ui'
import { BarArrondie, ChartEmpty } from '../../ui/charts'
import { formatNumber, formatPercent } from '../../lib/format'
import VoirEnTableau from '../../features/reporting/socle/VoirEnTableau'
import StateBlock from '../../components/StateBlock'
import { usePeriode } from '../../features/reporting/socle/usePeriode'
import SelecteurPeriode from '../../features/reporting/socle/SelecteurPeriode'
import { periodeEnPhrase } from '../../features/reporting/socle/periodes'
import { useChargementRapport } from './useChargementRapport'

/* WR8 — Cohortes / saisonnalité (FG98). Leads groupés par mois d'acquisition :
   taux de signature (devis signés ÷ envoyés) + délai premier contact → signature, depuis
   GET /reporting/insights/cohorts/ (?group_by=canal optionnel). Lecture seule,
   réservé responsable/admin (gate route). */

const GROUP_BY = [
  { value: '', label: 'Par mois' },
  { value: 'canal', label: 'Par mois & canal' },
]

export default function CohortsPage() {
  const [groupBy, setGroupBy] = useState('')
  const { periode, params, changer } = usePeriode()
  // parametres-requete: from, to, group_by
  const demande = useMemo(
    () => ({ ...params, ...(groupBy && { group_by: groupBy }) }), [params, groupBy])
  const { data, loading, error, recharger } = useChargementRapport(reportingApi.cohorts, demande)
  // Sans période choisie, le serveur prend douze mois glissants : on écrit les
  // dates qu'il RENVOIE, jamais « depuis le début ».
  const fenetre = data?.from && data?.to ? { from: data.from, to: data.to } : periode
  const leadsCrees = `Leads créés ${periodeEnPhrase(fenetre)}`

  const cohorts = useMemo(() => data?.cohorts ?? [], [data])

  // Une cohorte sans devis envoyé n'a pas de taux : hors du graphique, jamais 0 %.
  const chartData = useMemo(() => cohorts.filter((c) => c.taux_signature != null).map((c) => ({
    label: c.cohorte,
    value: Number(c.taux_signature),
  })), [cohorts])

  const columns = useMemo(() => [
    { id: 'cohorte', header: 'Cohorte', accessor: (r) => r.cohorte },
    {
      id: 'nb_leads', header: 'Leads', width: 100, align: 'right',
      accessor: (r) => Number(r.nb_leads) || 0,
    },
    {
      id: 'devis_envoyes', header: 'Devis envoyés', width: 130, align: 'right',
      accessor: (r) => Number(r.devis_envoyes) || 0,
    },
    {
      id: 'devis_signes', header: 'Dont signés', width: 120, align: 'right',
      accessor: (r) => Number(r.devis_signes) || 0,
    },
    {
      id: 'taux_signature', header: 'Taux signature', width: 150, align: 'right',
      accessor: (r) => (r.taux_signature == null ? -1 : Number(r.taux_signature)),
      cell: (v, r) => (r.taux_signature == null ? '—' : formatPercent(r.taux_signature, { decimals: 1 })),
    },
    {
      id: 'avg_days_to_sign', header: 'Délai moyen', width: 140, align: 'right',
      accessor: (r) => (r.avg_days_to_sign == null ? -1 : Number(r.avg_days_to_sign)),
      cell: (v, r) => (r.avg_days_to_sign == null
        ? '—'
        : `${formatNumber(r.avg_days_to_sign, { decimals: 1 })} j`),
    },
  ], [])

  return (
    <div className="page">
      <PageHeader headingAs="h1" title="Cohortes de leads"
        subtitle="Taux de signature et délai moyen par mois d’acquisition." />

      <SelecteurPeriode periode={fenetre} saisie={periode} libelleTout="12 derniers mois" onChange={changer} />
      <p className="mb-4 text-sm text-muted-foreground">
        Taux : devis signés divisés par les devis envoyés aux leads de la cohorte. Délai : du premier
        contact noté sur le lead à la signature ; un lead sans premier contact noté n’y entre pas.
      </p>

      <div className="mb-4 flex items-center justify-between gap-3">
        <span className="text-sm text-muted-foreground">Regroupement</span>
        <Segmented
          size="sm"
          options={GROUP_BY}
          value={groupBy}
          onChange={setGroupBy}
          aria-label="Regroupement des cohortes"
        />
      </div>

      {loading || error ? (
        <StateBlock loading={loading} error={error} onRetry={recharger}
          errorText="Impossible de charger les cohortes." />
      ) : cohorts.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Aucune cohorte"
          description={`Aucun lead. ${leadsCrees}`}
          className="my-6"
        />
      ) : (
        <div className="flex flex-col gap-6">
          <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
            <h3 className="mb-3 font-display text-base font-semibold tracking-tight">
              Taux de signature par cohorte (%)
            </h3>
            <p className="mb-3 text-xs text-muted-foreground">{leadsCrees}</p>
            {chartData.length > 0
              ? (
                <VoirEnTableau
                  titre="Taux de signature par cohorte" rows={chartData}
                  columns={[
                    { key: 'label', header: 'Cohorte', cell: (c) => c.label },
                    { key: 'value', header: 'Taux signature', align: 'right', cell: (c) => formatPercent(c.value, { decimals: 1 }) },
                  ]}
                >
                  <BarArrondie data={chartData} height={240} name="Taux signature" tooltipFormat={(v) => formatPercent(v, { decimals: 1 })} />
                </VoirEnTableau>
              )
              : <ChartEmpty />}
          </div>
          <DataTable
            data={cohorts}
            columns={columns}
            getRowId={(row) => row.cohorte}
            searchable={false}
            pageSize={30}
            aria-label="Cohortes de leads"
          />
        </div>
      )}
    </div>
  )
}
