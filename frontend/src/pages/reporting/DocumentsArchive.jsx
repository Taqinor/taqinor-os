import { useCallback, useEffect, useState } from 'react'
import { FolderOpen, AlertTriangle, Download, Eye } from 'lucide-react'
import api from '../../api/axios'
import reportingApi from '../../api/reportingApi'
import { downloadBlobInGesture } from '../../utils/downloadBlob'
import { Button, Card, CardHeader, CardTitle, CardContent, Badge, Skeleton, EmptyState } from '../../ui'
import { Table } from './Table'
import { typeLabel, sortDocsDesc, dateLue } from './archiveDocs'
import PdfPreviewSheet from '../../features/ventes/PdfPreviewSheet'

// N32 — Archive documentaire (par client ou par chantier). Composant
// réutilisable : agrège tous les documents générés (devis, factures, avoirs,
// bons de commande + documents post-vente) et pointe vers les endpoints de
// téléchargement EXISTANTS, qui régénèrent le PDF à la demande. Lecture seule.
//
// Props :
//   - kind : 'client' | 'chantier'
//   - id   : identifiant du client ou du chantier
//
// Utilisable comme page (via les wrappers ArchiveClientPage / ArchiveChantierPage)
// ou intégrable en panneau dans la fiche client / chantier.
export default function DocumentsArchive({ kind, id }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [exporting, setExporting] = useState(false)
  const [apercu, setApercu] = useState(null) // document ouvert dans l'aperçu
  const [essai, setEssai] = useState(0)

  useEffect(() => {
    let alive = true
    const run = async () => {
      await Promise.resolve()
      if (!alive) return
      setLoading(true)
      setError(null)
      try {
        const r = kind === 'chantier'
          ? await reportingApi.getArchiveChantier(id)
          : await reportingApi.getArchiveClient(id)
        if (alive) setData(r.data)
      } catch {
        if (alive) setError('La liste des documents n’a pas pu être lue. Réessayez dans un instant, ou demandez au bureau.')
      }
      if (alive) setLoading(false)
    }
    if (id != null) run()
    return () => { alive = false }
  }, [kind, id, essai])

  // `download_url` commence par /api/ ; l'intercepteur axios ne le préfixe pas.
  const url = apercu?.download_url
  const lirePdf = useCallback(
    async (signal) => (await api.get(url, { responseType: 'blob', signal })).data, [url])

  // L864 — « Tout exporter (.xlsx) » : la liste filtrée (type/référence/date),
  // scopée société côté serveur, jamais de prix d'achat.
  const exportXlsx = async () => {
    const pending = downloadBlobInGesture()
    setExporting(true)
    setError(null)
    try {
      const path = kind === 'chantier'
        ? `/reporting/archive/chantier/${id}/`
        : `/reporting/archive/client/${id}/`
      const r = await api.get(path, {
        params: { export: 'xlsx' }, responseType: 'blob',
      })
      pending.deliver(r.data, `archive-${kind}-${id}.xlsx`)
    } catch {
      setError("L’export n’a pas pu être généré.")
    } finally {
      setExporting(false)
    }
  }

  if (loading) {
    return (
      <Card>
        <CardHeader><Skeleton className="h-4 w-40" /></CardHeader>
        <CardContent className="space-y-2">
          {Array.from({ length: 4 }).map((unused, i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))}
        </CardContent>
      </Card>
    )
  }

  if (error && !data) {
    return (
      <EmptyState
        icon={AlertTriangle}
        tone="error"
        title="Archive indisponible"
        description={error}
        action={<Button variant="outline" size="sm" onClick={() => setEssai((n) => n + 1)}>Réessayer</Button>}
      />
    )
  }
  if (!data) return null

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-2">
        <CardTitle>Documents</CardTitle>
        <div className="flex items-center gap-2">
          <Badge tone="neutral">{data.count}</Badge>
          {data.documents.length > 0 && (
            <Button variant="outline" size="sm" onClick={exportXlsx}
                    loading={exporting} disabled={exporting}>
              {!exporting && <Download />}
              {exporting ? 'Export…' : 'Tout exporter (.xlsx)'}
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {/* L860 — échec d'export montré inline (jamais alert). */}
        {error && (
          <div className="form-error-box" role="alert" style={{ marginBottom: 12 }}>
            {error}
          </div>
        )}
        {data.documents.length === 0 ? (
          <EmptyState
            icon={FolderOpen}
            title="Aucun document"
            description="Aucun document n’a encore été généré pour cette fiche."
            className="border-0 py-6"
          />
        ) : (
          /* J146 — migré vers le primitif Table partagé (plus de data-table). */
          <Table
            aria-label="Documents archivés"
            columns={[
              { key: 'type', header: 'Type', cell: (d) => typeLabel(d) },
              { key: 'reference', header: 'Référence', cell: (d) => d.reference || '—' },
              { key: 'date', header: 'Date', cellClassName: 'tabular-nums', cell: (d) => dateLue(d.date) },
              {
                key: 'action',
                header: '',
                align: 'right',
                cell: (d) => (!(d.has_pdf ?? !!d.download_url) ? (
                  // L863 — bon de commande sans PDF : affordance claire.
                  <span className="text-xs text-muted-foreground">Pas de PDF</span>
                ) : d.peut_ouvrir === false ? (
                  // Le serveur refuserait ce document à ce compte : pas de bouton qui échoue.
                  <span className="text-xs text-muted-foreground">Pas accessible avec votre compte</span>
                ) : (
                  <Button variant="outline" size="sm" onClick={() => setApercu(d)}>
                    <Eye /> Aperçu
                  </Button>
                )),
              },
            ]}
            rows={sortDocsDesc(data.documents)}
          />
        )}
      </CardContent>

      {/* Un refus du serveur se lit dans la fenêtre, avec sa raison. */}
      <PdfPreviewSheet
        open={!!apercu}
        onOpenChange={(ouvert) => { if (!ouvert) setApercu(null) }}
        title={apercu ? [typeLabel(apercu), apercu.reference].filter(Boolean).join(' ') : ''}
        description="Téléchargeable ou ouvrable dans un onglet."
        filename={apercu ? `${apercu.reference || typeLabel(apercu)}.pdf` : undefined}
        fetchBlob={lirePdf}
        geste={apercu?.type === 'devis' ? 'voir_pdf_devis' : undefined}
      />
    </Card>
  )
}
