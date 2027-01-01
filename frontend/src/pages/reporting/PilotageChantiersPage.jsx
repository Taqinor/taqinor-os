import { Link } from 'react-router-dom'
import { Clock, HardHat, ReceiptText, RotateCcw, Sun, Timer } from 'lucide-react'
import api from '../../api/axios'
import { PageHeader } from '../../ui/PageHeader'
import { Table } from './Table'
import KpiCard from './KpiCard'
import { ChargementPage } from '../../ui/ChargementPage'
import { formatDate, formatNumber } from '../../lib/format'
import { StateBlock } from '../../components/StateBlock'
import { usePeriode } from '../../features/reporting/socle/usePeriode'
import { jours, pct } from '../../features/reporting/socle/formats'
import SelecteurPeriode from '../../features/reporting/socle/SelecteurPeriode'
import { periodeEnPhrase } from '../../features/reporting/socle/periodes'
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


// Deux appels indépendants : la panne de l'un n'efface pas l'autre.
const chargerRapport = (params) => api.get('/reporting/reports/chantier/', { params })
// YSERV7 — endpoint existant (installations), aucun backend nouveau.
const chargerAFacturer = () => api.get('/installations/chantiers/a-facturer/')

// Une puissance ou une date inconnue se dit, elle ne se remplace pas.
const indiceKwc = (k) => {
  if (!k) return undefined
  return k.nb_puissance_inconnue > 0
    ? `${k.nb_puissance_inconnue} devis sur ${k.nb_devis} sans puissance connue, non comptés`
    : `${k.nb_devis} devis signé${k.nb_devis > 1 ? 's' : ''}`
}

const indiceDelai = (d) => {
  if (!d) return undefined
  const morceaux = [`moyenne ${jours(d.jours_moyen)}`]
  if (d.nb_sans_date > 0) morceaux.push(`${d.nb_sans_date} chantier${d.nb_sans_date > 1 ? 's' : ''} sans date`)
  if (d.nb_dates_incoherentes > 0) morceaux.push(`${d.nb_dates_incoherentes} avec une pose datée avant la signature`)
  return morceaux.join(' · ')
}

const COLONNES_DELAI = [
  {
    key: 'reference', header: 'Chantier',
    cell: (r) => <Link to={`/chantiers?id=${r.installation_id}`}>{r.reference}</Link>,
  },
  { key: 'client', header: 'Client' },
  { key: 'date_signature', header: 'Signature', cell: (r) => (r.date_signature ? formatDate(r.date_signature) : '—') },
  { key: 'date_fin_pose', header: 'Fin de pose', cell: (r) => (r.date_fin_pose ? formatDate(r.date_fin_pose) : 'non datée') },
  { key: 'jours', header: 'Délai', align: 'right', cell: (r) => (r.jours == null ? 'non mesuré' : jours(r.jours)) },
]

export default function PilotageChantiersPage() {
  const { periode, params, changer } = usePeriode()
  // parametres-requete: from, to
  const rapport = useChargementRapport(chargerRapport, params)
  const facturation = useChargementRapport(chargerAFacturer)
  const report = rapport.data
  const kwc = report?.kwc_signes
  const delai = report?.delai_signature_pose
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
            {/* `null` = compte sans lecture des ventes : la carte disparaît. */}
            {kwc !== null && <KpiCard className="flex-1 min-w-[200px]"
              icon={<Sun />}
              label="kWc signés"
              value={kwc?.total_kwc == null ? '—' : `${formatNumber(kwc.total_kwc)} kWc`}
              periode={periodeEnPhrase(periode)}
              hint={indiceKwc(kwc)}
              definition="Puissance des devis signés en vigueur, à la date de signature."
            />}
            <KpiCard className="flex-1 min-w-[200px]"
              icon={<Timer />}
              label="Délai signature → fin de pose (médiane)"
              value={jours(delai?.jours_median)}
              periode={`signatures ${periodeEnPhrase(periode)}`}
              hint={indiceDelai(delai)}
              definition="Jours entre la signature du devis et la fin de pose du chantier ; chantiers annulés exclus."
            />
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
              periode="à ce jour, sur la fin de pose prévue"
              definition="Chantiers dont la fin de pose prévue est dépassée et qui ne sont ni installés ni annulés. Sans date de fin, la date de pose prévue compte."
            />
            <KpiCard className="flex-1 min-w-[200px]"
              icon={<ReceiptText />}
              label="Tranches à facturer en attente"
              value={facturation.error ? '—' : aFacturer.length}
              periode="à ce jour"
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
              <p className="mb-2 text-xs text-muted-foreground">Chantiers ouverts {periodeEnPhrase(periode)}.</p>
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
              <h3 className="mb-2 text-sm font-semibold">Signature → fin de pose, par chantier</h3>
              <Table
                aria-label="Délai entre signature et fin de pose par chantier"
                columns={COLONNES_DELAI}
                rows={delai?.chantiers || []}
                getRowKey={(r) => r.installation_id}
                empty={<p className="text-sm text-muted-foreground">Aucun chantier signé sur la période.</p>}
              />
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold">Chantiers en retard</h3>
              <Table
                aria-label="Chantiers en retard sur la fin de pose prévue"
                columns={[
                  {
                    key: 'reference', header: 'Chantier',
                    cell: (r) => <Link to={`/chantiers?id=${r.installation_id}`}>{r.reference}</Link>,
                  },
                  { key: 'client', header: 'Client' },
                  { key: 'date_pose_prevue', header: 'Pose prévue', cell: (r) => formatDate(r.date_pose_prevue) },
                  { key: 'jours_retard', header: 'Retard sur la fin prévue', align: 'right', cell: (r) => jours(r.jours_retard) },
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
