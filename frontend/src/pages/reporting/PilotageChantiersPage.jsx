import { Link } from 'react-router-dom'
import { Clock, HardHat, ReceiptText, RotateCcw } from 'lucide-react'
import api from '../../api/axios'
import PageHeader from '../../components/layout/PageHeader'
import { Table } from './Table'
import KpiCard from './KpiCard'
import { ChargementPage } from '../../ui/ChargementPage'
import { formatDate } from '../../lib/format'
import { StateBlock } from '../../components/StateBlock'
import { usePeriode } from '../../features/reporting/socle/usePeriode'
import SelecteurPeriode from '../../features/reporting/socle/SelecteurPeriode'
import { libellePeriode } from '../../features/reporting/socle/periodes'
import { useChargementRapport } from './useChargementRapport'

/* ============================================================================
   CHT27 — Cockpit KPI chantier (`reporting/reports/chantier/`).
   ----------------------------------------------------------------------------
   INSTRUMENTÉ, pas déclaratif : durée par étape (dérivé du chatter
   `InstallationActivity`, jamais des dates milestone), taux de reprise
   post-mise en service (DISTINCT du taux de récidive SAV par ticket),
   chantiers en retard vs `date_pose_prevue`. La quatrième tuile (tranches à
   facturer en attente) réutilise l'endpoint existant `installations/
   chantiers/a-facturer/` (YSERV7) — zéro second backend créé ici.
   Réservé responsable/admin. AUCUN prix d'achat / marge d'achat affiché.
   ========================================================================== */

const jours = (v) => (v == null ? '—' : `${v} j`)
const pct = (v) => (v == null ? '—' : `${v} %`)

// Deux appels indépendants : la panne de l'un n'efface pas l'autre.
const chargerRapport = (params) => api.get('/reporting/reports/chantier/', { params })
// YSERV7 — endpoint existant (installations), aucun backend nouveau.
const chargerAFacturer = () => api.get('/installations/chantiers/a-facturer/')

export default function PilotageChantiersPage() {
  const { periode, params, changer } = usePeriode()
  // parametres-requete: from, to
  const rapport = useChargementRapport(chargerRapport, params)
  const facturation = useChargementRapport(chargerAFacturer)
  const report = rapport.data
  const aFacturer = Array.isArray(facturation.data) ? facturation.data : []

  return (
    <div className="page">
      <PageHeader
        title="Pilotage chantiers"
        subtitle="Durée de chaque étape, retours en dépannage après mise en service, chantiers en retard, tranches à facturer."
      />
      <SelecteurPeriode periode={periode} onChange={changer} />

      {rapport.loading || facturation.loading ? (
        <ChargementPage />
      ) : (
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap gap-3">
            <KpiCard className="flex-1 min-w-[200px]"
              icon={<RotateCcw />}
              label="Dépannages après mise en service"
              value={pct(report?.taux_reprise_post_mes?.taux_pct)}
              periode="tout l’historique"
              hint={report ? `${report.taux_reprise_post_mes?.nb_avec_reprise}/${report.taux_reprise_post_mes?.nb_eligibles} chantiers · dans les ${report.taux_reprise_post_mes?.fenetre_jours} jours` : undefined}
              definition="Part des chantiers mis en service ayant eu un dépannage dans les jours suivants. Seuls comptent les chantiers dont ce délai est écoulé."
            />
            <KpiCard className="flex-1 min-w-[200px]"
              icon={<Clock />}
              label="Chantiers en retard"
              value={report?.chantiers_en_retard?.total ?? '—'}
              periode="tout l’historique"
              hint="à ce jour, sur la date de pose prévue"
              definition="Chantiers dont la pose prévue est dépassée et qui ne sont ni installés ni annulés."
            />
            <KpiCard className="flex-1 min-w-[200px]"
              icon={<ReceiptText />}
              label="Tranches à facturer en attente"
              value={facturation.error ? '—' : aFacturer.length}
              periode="tout l’historique"
              definition="Tranches d’échéancier dont le jalon est atteint et qui ne sont pas encore facturées."
            />
          </div>

          {rapport.error || !report ? (
            <StateBlock error="Impossible de charger le pilotage chantiers." onRetry={rapport.recharger} />
          ) : (
            <>
            <div>
              <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                <HardHat size={16} /> Durée par étape (jours, chantier signé → réceptionné)
              </h3>
              <p className="mb-2 text-xs text-muted-foreground">Chantiers ouverts : {libellePeriode(periode).toLowerCase()}.</p>
              <Table
                aria-label="Durée des étapes de chantier"
                columns={[
                  { key: 'label', header: 'Transition' },
                  { key: 'n', header: 'Chantiers mesurés', align: 'right' },
                  { key: 'median', header: 'Médiane', align: 'right', cell: (r) => jours(r.jours_median) },
                  { key: 'moyen', header: 'Moyenne', align: 'right', cell: (r) => jours(r.jours_moyen) },
                ]}
                rows={report.cycle_time?.segments || []}
                getRowKey={(r) => `${r.de}-${r.vers}`}
                empty={<p className="text-sm text-muted-foreground">Aucune transition mesurable sur la période.</p>}
              />
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold">Chantiers en retard</h3>
              <Table
                aria-label="Chantiers en retard vs date de pose prévue"
                columns={[
                  {
                    key: 'reference', header: 'Chantier',
                    cell: (r) => <Link to={`/chantiers?id=${r.installation_id}`}>{r.reference}</Link>,
                  },
                  { key: 'client', header: 'Client' },
                  { key: 'date_pose_prevue', header: 'Pose prévue', cell: (r) => formatDate(r.date_pose_prevue) },
                  { key: 'jours_retard', header: 'Retard', align: 'right', cell: (r) => jours(r.jours_retard) },
                ]}
                rows={report.chantiers_en_retard?.items || []}
                getRowKey={(r) => r.installation_id}
                empty={<p className="text-sm text-muted-foreground">Aucun chantier en retard.</p>}
              />
            </div>
            </>
          )}

          <div>
            <h3 className="mb-2 text-sm font-semibold">Tranches à facturer en attente</h3>
            {facturation.error ? (
              <StateBlock error="Impossible de charger les tranches à facturer." onRetry={facturation.recharger} />
            ) : (
              <Table
                aria-label="Tranches à facturer en attente"
                columns={[
                  {
                    key: 'reference', header: 'Chantier',
                    cell: (r) => <Link to={`/chantiers?id=${r.installation_id}`}>{r.reference}</Link>,
                  },
                  { key: 'jalon_libelle', header: 'Jalon' },
                  { key: 'tranche', header: 'Tranche', align: 'right' },
                ]}
                rows={aFacturer}
                getRowKey={(r, i) => r.jalon_id ?? i}
                empty={<p className="text-sm text-muted-foreground">Aucune tranche en attente.</p>}
              />
            )}
          </div>
        </div>
      )}
    </div>
  )
}
