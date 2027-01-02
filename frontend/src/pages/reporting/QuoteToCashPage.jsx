import { useMemo } from 'react'
import { Banknote, Clock, Percent, TrendingUp } from 'lucide-react'
import ventesApi from '../../api/ventesApi'
import { formatMAD } from '../../lib/format'
import { Card, CardContent, EmptyState } from '../../ui'
import { PageHeader } from '../../ui/PageHeader'
import { Table } from './Table'
import KpiCard from './KpiCard'
import { useChargementRapport } from './useChargementRapport'
import StateBlock from '../../components/StateBlock'
import { usePeriode } from '../../features/reporting/socle/usePeriode'
import { pct, jours } from '../../features/reporting/socle/formats'
import SelecteurPeriode from '../../features/reporting/socle/SelecteurPeriode'
import { periodeEnPhrase } from '../../features/reporting/socle/periodes'

/* ============================================================================
   WIR84 — Écran consommateur des trois agrégateurs Quote-to-Cash de `ventes`.
   ----------------------------------------------------------------------------
   Décision : on CÂBLE (on ne replie pas dans `/reporting/`). Les trois
   endpoints étaient complets et testés côté serveur mais n'avaient AUCUN
   appelant — les dashboards existants consomment `/reporting/dashboard/`, qui
   n'expose ni le DSO, ni le cycle quote-to-cash, ni les buckets d'encaissement,
   ni l'analyse de facturation par mois × client × statut. Les replier aurait
   dupliqué cette logique dans `reporting` pour un gain nul.

   Sources (lecture seule, scopées société côté serveur) :
     - GET /ventes/dashboard/                  (FG45) — conversion, DSO, cycle
     - GET /ventes/insights/cash-flow/         (FG47) — buckets d'encaissement
     - GET /ventes/etats/analyse-facturation/  (ZFAC10) — mois × client × statut

   Aucun coût d'achat (`prix_achat`) n'est exposé ici : les trois agrégateurs
   ne renvoient que des montants de vente (HT/TVA/TTC) et des compteurs.
   ========================================================================== */

const mad = (v) => formatMAD(v, { decimals: 0 })

// Libellés d'affichage des buckets de cash-flow (clés serveur → français).
const BUCKET_LABELS = [
  ['en_retard', 'En retard'],
  ['cette_semaine', 'Cette semaine'],
  ['semaine_suivante', 'Semaine suivante'],
  ['ce_mois', 'Ce mois'],
  ['mois_suivant', 'Mois suivant'],
  ['au_dela', 'Au-delà'],
  ['sans_echeance', 'Sans échéance'],
]

const isoLocal = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()]
  .map((n) => String(n).padStart(2, '0')).join('-')

// Défaut de `ventes/dashboard/` : les 365 jours jusqu'à la date de fin (à
// défaut aujourd'hui). Une fin choisie seule garde cette durée.
const fenetreDe = ({ from, to }) => {
  const fin = to ? new Date(`${to}T00:00:00`) : new Date()
  const debut = new Date(fin.getFullYear(), fin.getMonth(), fin.getDate() - 365)
  return { from: from || isoLocal(debut), to: to || isoLocal(fin) }
}

export default function QuoteToCashPage() {
  // `ventes/dashboard/` et l'analyse de facturation lisent `start`+`end` (les
  // deux ensemble) ; leurs défauts diffèrent. La prévision d'encaissement est
  // une photo à ce jour : aucune période. Chaque source échoue pour elle seule
  // (l'analyse est réservée responsable/admin).
  const { periode, changer } = usePeriode()
  const choisie = Boolean(periode.from || periode.to)
  const fenetre = fenetreDe(periode)
  const bornes = useMemo(
    () => (choisie ? { start: fenetre.from, end: fenetre.to } : undefined),
    [choisie, fenetre.from, fenetre.to])
  const tableau = useChargementRapport(ventesApi.getDashboardQuoteToCash, bornes)
  const prevision = useChargementRapport(ventesApi.getCashFlowForecast)
  const facturation = useChargementRapport(ventesApi.getAnalyseFacturation, bornes)
  const dash = tableau.data
  const cash = prevision.data
  const analyse = facturation.data && (Array.isArray(facturation.data) ? facturation.data : [])
  const dates = periodeEnPhrase(fenetre)
  const periodeAnalyse = choisie ? dates : 'Mois en cours'

  const bucketRows = useMemo(() => {
    const b = cash?.buckets || {}
    return BUCKET_LABELS
      .filter(([key]) => b[key])
      .map(([key, label]) => ({
        key,
        label,
        montant: b[key].montant,
        count: b[key].count,
      }))
  }, [cash])

  return (
    <div className="page">
      <PageHeader
        title="Quote-to-Cash"
        subtitle="Conversion devis → facture → encaissement, DSO, cycle moyen, prévision d'encaissement et analyse de facturation."
      />

      <SelecteurPeriode periode={fenetre} onChange={changer} saisie={periode} libelleTout="12 derniers mois" />

      {/* ── KPI (FG45) ─────────────────────────────────────────────────── */}
      <StateBlock loading={tableau.loading} error={tableau.error} onRetry={tableau.recharger}
        errorText="Le tableau de bord Quote-to-Cash n'a pas pu être chargé." />
      {dash && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <KpiCard
              icon={<Percent size={18} aria-hidden="true" />}
              label="Taux d'acceptation"
              value={pct(dash.devis?.taux_acceptation_pct)}
              periode={`Devis envoyés ${dates}`}
              hint={`${dash.devis?.acceptes_periode ?? 0} / ${dash.devis?.envoyes_periode ?? 0} devis envoyés`}
              definition="Devis acceptés divisés par les devis envoyés sur la période (date d'envoi)."
            />
            <KpiCard
              icon={<TrendingUp size={18} aria-hidden="true" />}
              label="Valeur pipeline"
              value={mad(dash.devis?.valeur_pipeline)}
              base="brut, TTC"
              periode={`Devis créés ${dates}`}
              definition="Total TTC des devis envoyés encore ouverts, créés sur la période. Non pondéré par une probabilité."
            />
            <KpiCard
              icon={<Clock size={18} aria-hidden="true" />}
              label="DSO"
              value={jours(dash.dso_jours)}
              periode={`Factures émises ${dates}`}
              definition="Restant dû des factures de la période, divisé par leur montant facturé, fois le nombre de jours."
            />
            <KpiCard
              icon={<Clock size={18} aria-hidden="true" />}
              label="Cycle quote-to-cash"
              value={jours(dash.cycle_moyen_jours)}
              periode={`Devis créés ${dates}`}
              definition="Moyenne des jours entre la création d'un devis signé et son dernier paiement (200 devis au plus)."
            />
            <KpiCard
              icon={<Banknote size={18} aria-hidden="true" />}
              label="Facturé"
              value={mad(dash.factures?.montant_facture)}
              base="brut, TTC"
              periode={`Factures émises ${dates}`}
              definition="Factures émises, en retard ou payées (ni brouillons ni annulées). Les avoirs ne sont pas déduits."
            />
            <KpiCard
              icon={<Banknote size={18} aria-hidden="true" />}
              label="Encaissé"
              value={mad(dash.factures?.montant_encaisse)}
              base="TTC"
              periode={`Paiements reçus ${dates}`}
              definition="Paiements non rejetés reçus sur la période, escompte compris."
            />
          </div>

          <Card className="mt-4">
            <CardContent className="p-0 sm:p-0">
              <Table
                aria-label="Pipeline par commercial"
                caption={`Devis envoyés encore ouverts par commercial. Devis créés ${dates}`}
                columns={[
                  { key: 'commercial', header: 'Commercial' },
                  { key: 'devis_actifs', header: 'Devis actifs', align: 'right' },
                  {
                    key: 'valeur_pipeline',
                    header: 'Valeur pipeline brute TTC',
                    align: 'right',
                    cell: (r) => formatMAD(r.valeur_pipeline),
                  },
                ]}
                rows={dash.par_commercial || []}
                getRowKey={(r, i) => `${r.commercial}-${i}`}
                empty={<EmptyState title="Aucun devis actif" />}
              />
            </CardContent>
          </Card>
        </>
      )}

      {/* ── Prévision d'encaissement (FG47) ────────────────────────────── */}
      <StateBlock loading={prevision.loading} error={prevision.error} onRetry={prevision.recharger}
        errorText="La prévision de trésorerie n'a pas pu être chargée." />
      {cash && (
        <Card className="mt-4">
          <CardContent className="p-0 sm:p-0">
            <Table
              aria-label="Prévision d'encaissement"
              caption="Restant dû par échéance, à ce jour : ne suit pas la période"
              columns={[
                { key: 'label', header: 'Échéance' },
                { key: 'count', header: 'Factures', align: 'right' },
                { key: 'montant', header: 'Montant dû TTC', align: 'right', cell: (r) => formatMAD(r.montant) },
              ]}
              rows={bucketRows}
              getRowKey={(r) => r.key}
              empty={<EmptyState title="Aucune facture ouverte" />}
              footer={(
                <tr>
                  <td className="px-3 py-2 font-semibold">Total en cours</td>
                  <td className="px-3 py-2" />
                  <td className="px-3 py-2 text-right font-semibold">{formatMAD(cash.total_en_cours)}</td>
                </tr>
              )}
            />
          </CardContent>
        </Card>
      )}

      {/* ── Analyse de facturation (ZFAC10) ────────────────────────────── */}
      <StateBlock loading={facturation.loading} error={facturation.error}
        onRetry={facturation.recharger}
        errorText="L'analyse de facturation n'a pas pu être chargée (réservée aux responsables et administrateurs)." />
      {analyse && (
        <Card className="mt-4">
          <CardContent className="p-0 sm:p-0">
            <Table
              aria-label="Analyse de facturation"
              caption={`Factures non annulées (brouillons compris) par mois, client et statut. ${periodeAnalyse}`}
              columns={[
                { key: 'mois', header: 'Mois' },
                { key: 'client_nom', header: 'Client' },
                { key: 'statut', header: 'Statut' },
                { key: 'nb_factures', header: 'Nb', align: 'right' },
                { key: 'total_ht', header: 'Total HT', align: 'right', cell: (r) => formatMAD(r.total_ht) },
                { key: 'total_ttc', header: 'Total TTC', align: 'right', cell: (r) => formatMAD(r.total_ttc) },
              ]}
              rows={analyse}
              getRowKey={(r, i) => `${r.mois}-${r.client_id}-${r.statut}-${i}`}
              empty={<EmptyState title="Aucune facture" description={periodeAnalyse} />}
            />
          </CardContent>
        </Card>
      )}
    </div>
  )
}
