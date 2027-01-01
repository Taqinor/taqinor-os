import { useMemo } from 'react'
import { AlertOctagon, Clock, ShieldCheck } from 'lucide-react'
import reportingApi from '../../api/reportingApi'
import { Badge } from '../../ui'
import PageHeader from '../../components/layout/PageHeader'
import { Table } from './Table'
import KpiCard from './KpiCard'
import { useChargementRapport } from './useChargementRapport'
import { ChargementPage } from '../../ui/ChargementPage'
import { StateBlock } from '../../components/StateBlock'
import { usePeriode } from '../../features/reporting/socle/usePeriode'
import SelecteurPeriode from '../../features/reporting/socle/SelecteurPeriode'
import { formatMAD } from '../../lib/format'

/* ============================================================================
   XSAV8 — Rapport de conformité SLA + KPI SAV avancés
   (`reporting/insights/sav-sla/`).
   ----------------------------------------------------------------------------
   % 1ère réponse / résolution dans les délais (par priorité et par
   technicien), délais moyens, ancienneté des tickets ouverts, part du
   préventif, ponctualité des visites préventives, réouvertures. Lecture seule,
   réservé responsable/admin. ========================================================================== */

const pct = (v) => (v == null ? '—' : `${v} %`)
const jours = (v) => (v == null ? '—' : `${v} j`)

// Coût réservé (permission prix_achat_voir) : un 403 cache le bloc, ce n'est pas une panne.
const chargerCoutMoyen = () => reportingApi.savTicketsCoutMoyen()
  .catch((e) => (e?.response?.status === 403 ? { data: null } : Promise.reject(e)))

export default function SavSlaPage() {
  const { periode, params, changer } = usePeriode()
  // parametres-requete: from, to
  const rapport = useChargementRapport(reportingApi.savSlaInsight, params)
  // WIR102 — analytique SAV : un appel par bloc, une panne n'éteint que le sien.
  // Le taux d'attache lit `date_debut`/`date_fin` ; pivot et coût moyen ne lisent rien.
  const fenetreAttache = useMemo(() => ({
    ...(params.from && { date_debut: params.from }),
    ...(params.to && { date_fin: params.to }),
  }), [params])
  const attache = useChargementRapport(reportingApi.savTauxAttache, fenetreAttache)
  const pivotage = useChargementRapport(reportingApi.savTicketsPivot)
  const couts = useChargementRapport(chargerCoutMoyen)

  const data = rapport.data
  const tauxAttache = attache.data
  const pivot = pivotage.data
  const coutMoyen = couts.data?.rows

  return (
    <div className="page">
      <PageHeader
        title="SLA SAV"
        subtitle="Respect des délais de réponse et de résolution, tickets ouverts, visites préventives, réouvertures."
      />
      <SelecteurPeriode periode={periode} onChange={changer} />

      <div className="flex flex-col gap-5">
        {rapport.loading ? (
          <ChargementPage />
        ) : rapport.error || !data ? (
          <StateBlock error="Impossible de charger le rapport SLA SAV." onRetry={rapport.recharger} />
        ) : (
          <>
            <div className="flex flex-wrap gap-3">
              <KpiCard icon={<ShieldCheck />} label="Total tickets" value={data.total_tickets}
                definition="Tickets SAV créés sur la période, hors annulés." />
              <KpiCard icon={<Clock />} label="Délai moyen 1ère réponse" value={jours(data.delai_moyen_premiere_reponse_jours)}
                definition="Moyenne des jours entre la création du ticket et la première réponse, pour les tickets qui en ont reçu une." />
              <KpiCard icon={<Clock />} label="Délai moyen de résolution" value={jours(data.delai_moyen_resolution_jours)}
                definition="Moyenne des jours entre la création du ticket et sa résolution, pour les tickets résolus." />
              <KpiCard icon={<ShieldCheck />} label="Part du préventif" value={pct(data.preventif_vs_correctif?.pct_preventif)}
                definition="Tickets préventifs rapportés au total des tickets préventifs et correctifs." />
              <KpiCard icon={<ShieldCheck />} label="Visites préventives à l’heure" value={pct(data.visites_preventives?.pct_a_heure)}
                definition="Part des visites préventives résolues au plus tard à la date de tournée prévue." />
              <KpiCard icon={<AlertOctagon />} label="Réouvertures / 100 tickets"
                value={data.reouverture?.taux_pour_100_tickets ?? '—'}
                definition="Nombre de réouvertures comptées pour 100 tickets." />
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold">Tickets encore ouverts, par ancienneté</h3>
              <div className="flex flex-wrap gap-3">
                <Badge tone="neutral">0-2 j : {data.backlog_vieilli?.buckets?.['0_2j'] ?? '—'}</Badge>
                <Badge tone="warning">3-7 j : {data.backlog_vieilli?.buckets?.['3_7j'] ?? '—'}</Badge>
                <Badge tone="danger">+7 j : {data.backlog_vieilli?.buckets?.plus_7j ?? '—'}</Badge>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold">Respect des délais par priorité</h3>
              <Table
                aria-label="Respect des délais par priorité"
                columns={[
                  { key: 'label', header: 'Priorité' },
                  { key: 'total', header: 'Total', align: 'right' },
                  { key: 'reponse', header: '% 1ère réponse OK', align: 'right', cell: (r) => pct(r.pct_premiere_reponse_ok) },
                  { key: 'resolution', header: '% résolution OK', align: 'right', cell: (r) => pct(r.pct_resolution_ok) },
                ]}
                rows={data.par_priorite || []}
                getRowKey={(r) => r.priorite}
                empty={<p className="text-sm text-muted-foreground">Aucun ticket sur la période.</p>}
              />
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold">Respect des délais par technicien</h3>
              <Table
                aria-label="Respect des délais par technicien"
                columns={[
                  { key: 'technicien', header: 'Technicien' },
                  { key: 'total', header: 'Total', align: 'right' },
                  { key: 'reponse', header: '% 1ère réponse OK', align: 'right', cell: (r) => pct(r.pct_premiere_reponse_ok) },
                  { key: 'resolution', header: '% résolution OK', align: 'right', cell: (r) => pct(r.pct_resolution_ok) },
                  { key: 'reouvertures', header: 'Réouvertures', align: 'right', cell: (r) => r.reouvertures ?? 0 },
                ]}
                rows={data.par_technicien || []}
                getRowKey={(r) => r.technicien_id ?? r.technicien}
                empty={<p className="text-sm text-muted-foreground">Aucun ticket sur la période.</p>}
              />
            </div>
          </>
        )}

        {/* WIR102 — taux d'attache contrat (YSERV10). */}
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap gap-3">
            <KpiCard
              icon={<ShieldCheck />}
              label="Taux d’attache contrat"
              value={tauxAttache?.total ? `${pct(tauxAttache.taux_pct)} (${tauxAttache.avec_contrat}/${tauxAttache.total})` : '—'}
              definition="Part des chantiers réceptionnés sur la période qui ont un contrat de maintenance actif démarré dans les 90 jours."
            />
          </div>
          <StateBlock error={attache.error && 'Impossible de charger le taux d’attache.'}
            onRetry={attache.recharger} />
        </div>

        {/* WIR102 — pivot tickets SAV (technicien × statut). */}
        <div>
          <h3 className="mb-2 text-sm font-semibold">Tickets par technicien et statut</h3>
          <p className="mb-2 text-xs text-muted-foreground">Tout l’historique : la période ne s’applique pas.</p>
          {pivotage.loading || pivotage.error ? (
            <StateBlock loading={pivotage.loading} error={pivotage.error && 'Impossible de charger les tickets par statut.'}
              onRetry={pivotage.recharger} />
          ) : (
            <Table
              aria-label="Pivot tickets SAV par technicien et statut"
              columns={[
                { key: 'technicien', header: 'Technicien', cell: (r) => r.label },
                ...(pivot?.col_keys || []).map((ck) => {
                  const ckKey = ck.join(',')
                  return {
                    key: `col_${ckKey}`,
                    header: ckKey || '—',
                    align: 'right',
                    cell: (r) => r.cells[ckKey] ?? 0,
                  }
                }),
                { key: 'total', header: 'Total', align: 'right', cell: (r) => r.total },
              ]}
              rows={(pivot?.row_keys || []).map((rk) => {
                const rowKey = rk.join(',')
                return {
                  id: rowKey,
                  label: rowKey || '—',
                  cells: pivot.cells?.[rowKey] || {},
                  total: pivot.row_totals?.[rowKey] ?? 0,
                }
              })}
              getRowKey={(r) => r.id}
              empty={<p className="text-sm text-muted-foreground">Aucun ticket.</p>}
            />
          )}
        </div>

        {/* WIR102 — coût interne moyen par technicien (permission prix_achat_voir ;
            masqué sans elle, le serveur renvoyant 403). */}
        {(couts.error || coutMoyen) && (
          <div>
            <h3 className="mb-2 text-sm font-semibold">Coût interne moyen par technicien</h3>
            <p className="mb-2 text-xs text-muted-foreground">Tout l’historique : la période ne s’applique pas.</p>
            {couts.error ? (
              <StateBlock error="Impossible de charger le coût interne." onRetry={couts.recharger} />
            ) : (
              <Table
                aria-label="Coût interne moyen par technicien"
                columns={[
                  { key: 'technicien', header: 'Technicien', cell: (r) => r.technicien_responsable__username || '—' },
                  { key: 'cout_moyen', header: 'Coût moyen', align: 'right', cell: (r) => (r.cout_moyen != null ? formatMAD(r.cout_moyen) : '—') },
                  { key: 'n', header: 'Tickets', align: 'right', cell: (r) => r.n ?? '—' },
                ]}
                rows={coutMoyen}
                getRowKey={(r) => r.technicien_responsable__username || 'na'}
                empty={<p className="text-sm text-muted-foreground">Aucune donnée.</p>}
              />
            )}
          </div>
        )}
      </div>
    </div>
  )
}
