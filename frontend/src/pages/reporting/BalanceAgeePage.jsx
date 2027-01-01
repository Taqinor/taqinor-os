import { useEffect, useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import { Link, useSearchParams } from 'react-router-dom'
import { FileText, Send, CheckCircle2, Download } from 'lucide-react'
import ventesApi from '../../api/ventesApi'
import reportingApi from '../../api/reportingApi'
import { downloadXlsx, filenameFromResponse } from '../../api/importApi'
import { useHasPermission, useIsAdminOrResponsable } from '../../hooks/useHasPermission'
import { openPdfBlob } from '../../utils/pdfBlob'
import { formatMAD } from '../../lib/format'
import { Button, Card, CardContent, Segmented, EmptyState } from '../../ui'
import { toast } from '../../ui/confirm'
import { Table } from './Table'
import { StateBlock } from '../../components/StateBlock'
import SqueletteLignesCarte from '../../ui/SqueletteLignesCarte'

const dh = (v) => formatMAD(v, { decimals: 2 })

// Segments client (filtrage d'AFFICHAGE sur les lignes déjà chargées — aucun
// appel API supplémentaire ; la balance complète reste récupérée en une fois).
const SEGMENTS = [
  { value: 'all', label: 'Tout', key: null },
  // APX35 — la tranche 0–30 j manquait : le cockpit financier pointe désormais
  // les QUATRE buckets, celui-ci compris (sinon son lien n'aurait résolu sur
  // rien).
  { value: '0_30', label: '0–30 j', key: 'b0_30' },
  { value: '31_60', label: '31–60 j', key: 'b31_60' },
  { value: '61_90', label: '61–90 j', key: 'b61_90' },
  { value: '90_plus', label: '90+ j', key: 'b90_plus' },
]

export default function BalanceAgeePage() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  // ERR62 — distinguer « serveur indisponible » de « aucun encours » : un
  // échec de chargement affiche un état d'erreur + bouton Réessayer au lieu
  // d'un tableau vide trompeur.
  const [loadError, setLoadError] = useState(false)
  // APX35 — la tranche n'avait AUCUN paramètre d'URL : la page était un
  // cul-de-sac non adressable. `?bucket=` la rend deep-linkable (le cockpit
  // financier y pointe ses 4 buckets) ; le filtrage reste purement un filtre
  // d'AFFICHAGE sur les lignes déjà chargées — aucun appel API nouveau.
  const [searchParams, setSearchParams] = useSearchParams()
  const [segment, setSegmentState] = useState(() => {
    const b = searchParams.get('bucket')
    return SEGMENTS.some((s) => s.value === b) ? b : 'all'
  })
  const setSegment = (value) => {
    setSegmentState(value)
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      if (value && value !== 'all') next.set('bucket', value)
      else next.delete('bucket')
      return next
    }, { replace: true })
  }
  // Serveur : `reporting_export` (repli hérité : compte sans rôle fin au
  // palier responsable/admin), même règle que l'export de /reporting.
  const aCodeExport = useHasPermission('reporting_export')
  const palierResponsable = useIsAdminOrResponsable()
  const sansRoleFin = !useSelector((s) => s.auth.role_nom)
  const peutExporter = aCodeExport || (sansRoleFin && palierResponsable)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')

  const load = () => ventesApi.getBalanceAgee()
    .then(r => { setRows(r.data); setLoadError(false) })
    .catch(() => setLoadError(true))
    .finally(() => setLoading(false))

  useEffect(() => { load() }, [])

  const releve = async (r) => {
    try {
      const res = await ventesApi.getClientRelevePdf(r.client_id)
      openPdfBlob(res.data, `Releve_${r.client_nom}.pdf`)
    } catch { toast.error('Relevé indisponible.') }
  }

  // Export .xlsx (une ligne par client, buckets + total) — borné société.
  const exporter = async () => {
    setExportError('')
    setExporting(true)
    try {
      const res = await reportingApi.balanceAgeeXlsx(segment)
      downloadXlsx(res.data, filenameFromResponse(res, 'balance-agee.xlsx'))
    } catch {
      setExportError("L'export n'a pas pu être fait. Réessayez.")
    } finally {
      setExporting(false)
    }
  }

  const filtered = useMemo(() => {
    const seg = SEGMENTS.find(s => s.value === segment)
    if (!seg?.key) return rows
    return rows.filter(r => Number(r[seg.key] || 0) > 0)
  }, [rows, segment])

  const sum = (k) => filtered.reduce((s, r) => s + Number(r[k] || 0), 0)

  return (
    <div className="ui-root page">
      {/* APX32 — la marge était un style INLINE en rem codé à la main : classe
          utilitaire (échelle d'espacement du thème) comme partout ailleurs. */}
      <div className="page-header mb-5">
        <h2>Balance âgée</h2>
        <div className="flex flex-wrap items-center gap-2">
          {!loading && rows.length > 0 && (
            <Segmented size="sm" value={segment} onChange={setSegment} options={SEGMENTS} />
          )}
          {/* Titre sur l'enveloppe : un bouton grisé ne reçoit pas le survol. */}
          {!loading && rows.length > 0 && (
            <span title={peutExporter ? undefined : "Droit d'export du reporting requis"}>
              <Button variant="outline" size="sm" onClick={exporter} disabled={exporting || !peutExporter}>
                <Download /> {exporting ? 'Export…' : 'Exporter'}
              </Button>
            </span>
          )}
        </div>
      </div>

      {exportError && (
        <div className="mb-3 rounded border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {exportError}
        </div>
      )}

      {loading ? (
        <SqueletteLignesCarte />
      ) : loadError ? (
        // VX67 — StateBlock unifie l'état d'erreur avec un bouton « Réessayer »
        // (relance le même `load` qu'au montage).
        <Card>
          <CardContent className="py-6">
            <StateBlock
              error="La balance âgée n'a pas pu être chargée (serveur indisponible ?)."
              onRetry={load}
            />
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0 sm:p-0">
            {/* J146 — migré vers le primitif Table partagé (plus de data-table). */}
            <Table
              aria-label="Balance âgée"
              getRowKey={(r) => r.client_id}
              columns={[
                { key: 'client_nom', header: 'Client', cell: (r) => <strong>{r.client_nom}</strong> },
                { key: 'b0_30', header: '0–30 j', align: 'right', cell: (r) => dh(r.b0_30) },
                { key: 'b31_60', header: '31–60 j', align: 'right', cell: (r) => dh(r.b31_60) },
                { key: 'b61_90', header: '61–90 j', align: 'right', cell: (r) => dh(r.b61_90) },
                { key: 'b90_plus', header: '90+ j', align: 'right', cellClassName: 'text-destructive', cell: (r) => dh(r.b90_plus) },
                { key: 'total', header: 'Total dû', align: 'right', cell: (r) => <strong>{dh(r.total)}</strong> },
                {
                  key: 'releve',
                  header: '',
                  align: 'right',
                  cell: (r) => (
                    <div className="flex justify-end gap-2">
                      {/* VX112 — drill-down vers les relances filtrées sur ce
                          client (mirroir du pré-filtre ?produit= de
                          MouvementsPage) : la balance âgée n'est plus un
                          cul-de-sac, elle mène à l'action de recouvrement. */}
                      <Button variant="outline" size="sm" asChild>
                        <Link to={`/ventes/relances?client=${r.client_id}`}>
                          <Send /> Relancer
                        </Link>
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => releve(r)}>
                        <FileText /> Relevé
                      </Button>
                    </div>
                  ),
                },
              ]}
              rows={filtered}
              empty={(
                <EmptyState
                  icon={CheckCircle2}
                  title="Aucun encours client"
                  description={segment === 'all'
                    ? 'Aucune facture impayée en attente de règlement.'
                    : 'Aucun encours dans cette tranche.'}
                  className="border-0 py-6"
                />
              )}
              footer={filtered.length > 0 && (
                <tr className="border-t border-border font-bold">
                  <td className="px-3 py-2" data-label="Total">Total</td>
                  <td className="px-3 py-2 text-right tabular-nums" data-label="0–30 j">{dh(sum('b0_30'))}</td>
                  <td className="px-3 py-2 text-right tabular-nums" data-label="31–60 j">{dh(sum('b31_60'))}</td>
                  <td className="px-3 py-2 text-right tabular-nums" data-label="61–90 j">{dh(sum('b61_90'))}</td>
                  <td className="px-3 py-2 text-right tabular-nums" data-label="90+ j">{dh(sum('b90_plus'))}</td>
                  <td className="px-3 py-2 text-right tabular-nums" data-label="Total dû">{dh(sum('total'))}</td>
                  <td className="px-3 py-2" />
                </tr>
              )}
            />
          </CardContent>
        </Card>
      )}
    </div>
  )
}
