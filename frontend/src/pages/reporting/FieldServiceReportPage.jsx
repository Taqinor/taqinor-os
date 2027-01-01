import { Gauge, RotateCcw, Timer } from 'lucide-react'
import reportingApi from '../../api/reportingApi'
import PageHeader from '../../components/layout/PageHeader'
import { Table } from './Table'
import KpiCard from './KpiCard'
import { useChargementRapport } from './useChargementRapport'
import { ChargementPage } from '../../ui/ChargementPage'
import { StateBlock } from '../../components/StateBlock'
import { usePeriode } from '../../features/reporting/socle/usePeriode'
import SelecteurPeriode from '../../features/reporting/socle/SelecteurPeriode'

/* ============================================================================
   XFSM16 — Analytics field service consolidés (`reporting/reports/field/`).
   ----------------------------------------------------------------------------
   Résolus en une visite, délai de résolution, ponctualité, pannes revenues,
   temps de trajet et sur site. Lecture seule, réservé responsable/admin.
   ========================================================================== */

const pct = (v) => (v == null ? '—' : `${v} %`)
const jours = (v) => (v == null ? '—' : `${v} j`)
const min = (v) => (v == null ? '—' : `${v} min`)

export default function FieldServiceReportPage() {
  const { periode, params, changer } = usePeriode()
  // parametres-requete: from, to
  const { data, loading, error, recharger } = useChargementRapport(reportingApi.fieldServiceReport, params)

  return (
    <div className="page">
      <PageHeader
        title="Analytics terrain"
        subtitle="Résolutions en une visite, délais, ponctualité, pannes revenues et temps de trajet, par technicien."
      />
      <SelecteurPeriode periode={periode} onChange={changer} />

      {loading ? (
        <ChargementPage />
      ) : error || !data ? (
        <StateBlock error="Impossible de charger les analytics terrain." onRetry={recharger} />
      ) : (
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap gap-3">
            <KpiCard icon={<Gauge />} label="Interventions" value={data.total_interventions}
              definition="Interventions prévues sur la période, hors annulées." />
            <KpiCard icon={<Gauge />} label="Résolus en une visite" value={pct(data.first_time_fix?.pct_ftf)}
              definition="Part des tickets résolus qui n’ont qu’une seule intervention rattachée." />
            <KpiCard icon={<Timer />} label="Délai moyen de résolution" value={jours(data.mttr_jours_moyen)}
              definition="Moyenne des jours entre la création du ticket et sa résolution, pour les tickets résolus." />
            <KpiCard icon={<Gauge />} label="Arrivées à l’heure" value={pct(data.ponctualite?.taux_pct)}
              definition="Part des arrivées sur site dans le créneau promis, quand un créneau était fixé." />
            <KpiCard icon={<RotateCcw />} label="Pannes revenues" value={pct(data.recidive?.taux_pct)}
              definition="Part des tickets marqués comme le retour d’une panne après une intervention." />
            <KpiCard icon={<Timer />} label="Trajet moyen" value={min(data.temps_trajet_vs_site?.trajet_moyen_min)}
              definition="Durée moyenne du trajet aller, sur les interventions où elle est relevée." />
            <KpiCard icon={<Timer />} label="Durée moyenne sur site" value={min(data.temps_trajet_vs_site?.duree_sur_site_moyenne_min)}
              definition="Durée moyenne passée sur site, sur les interventions où elle est relevée." />
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold">Par technicien</h3>
            <Table
              aria-label="Analytics terrain par technicien"
              columns={[
                { key: 'technicien', header: 'Technicien' },
                { key: 'total_tickets', header: 'Tickets', align: 'right' },
                { key: 'ftf', header: 'Résolus en une visite', align: 'right', cell: (r) => pct(r.pct_ftf) },
                { key: 'mttr', header: 'Résolution (jours)', align: 'right', cell: (r) => jours(r.mttr_jours) },
                { key: 'recidive', header: 'Pannes revenues', align: 'right', cell: (r) => pct(r.taux_recidive_pct) },
                { key: 'trajet', header: 'Trajet moyen', align: 'right', cell: (r) => min(r.trajet_moyen_min) },
                { key: 'sursite', header: 'Sur site (moyenne)', align: 'right', cell: (r) => min(r.duree_sur_site_moyenne_min) },
              ]}
              rows={data.par_technicien || []}
              getRowKey={(r) => r.technicien_id ?? r.technicien}
              empty={<p className="text-sm text-muted-foreground">Aucune intervention sur la période.</p>}
            />
          </div>
        </div>
      )}
    </div>
  )
}
