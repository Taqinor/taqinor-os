// PACT99 — Documents clients (portail). `apps.portail.DocumentClientPortail`
// dépose déjà AUTOMATIQUEMENT en GED tout document lié à un client ou un
// lead (récepteurs `apps/portail/receivers.py`, WIR94) ; le champ `traite`
// est en lecture seule côté serializer — seule l'action serveur
// `marquer_traite` peut le poser. À noter honnêtement, contrairement à la
// règle générale du portail : ni le client ni l'équipe n'ont d'écran de
// DÉPÔT ; cet écran construit UNIQUEMENT le côté ERP (consultation + marquage
// traité), le dépôt côté client reste hors périmètre.
import { useEffect, useState } from 'react'
import { formatDateTime } from '../../../lib/format'
import { Check, FileText } from 'lucide-react'
import portailApi from '../../../api/portailApi'
import { chargerToutesLesPages } from './chargerToutesLesPages'
import { useConfirmDialog } from '../../../ui/confirm'
import EtatChargementAdmin from './EtatChargementAdmin'
import { Button, EmptyState, StatusPill, DataTable, toast } from '../../../ui'

const formatDateHeure = (iso) => formatDateTime(iso)

// Libellés FR — copiés tels quels du TextChoices serveur (DocumentClientPortail.TypeDoc).
const TYPE_LABELS = { facture_onee: 'Facture ONEE', plan: 'Plan / schéma', autre: 'Autre' }

export default function DocumentsClientPortailAdmin() {
  const { confirm } = useConfirmDialog()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [busyId, setBusyId] = useState(null)

  // ADOC32 — toutes les pages de l'enveloppe DRF, jamais la seule page 1.
  const fetchDocumentsClient = () => chargerToutesLesPages(
    (page, pageSize) => portailApi.admin.documentsClient.liste({ page, page_size: pageSize }),
    { setRows, setLoadError, setLoading },
  )

  const load = () => {
    setLoading(true)
    setLoadError(false)
    return fetchDocumentsClient()
  }

  useEffect(() => { fetchDocumentsClient() }, [])

  const marquerTraite = async (row) => {
    if (!(await confirm({
      title: `Marquer traité : ${row.libelle || TYPE_LABELS[row.type_document] || 'ce document'} de ${row.client_nom || row.lead_nom || 'ce client'} ?`,
      description: 'À faire quand le document est repris dans l’étude. Cet écran ne permet pas de revenir en arrière.',
      confirmLabel: 'Marquer traité',
      destructive: false,
    }))) return
    setBusyId(row.id)
    try {
      await portailApi.admin.documentsClient.marquerTraite(row.id)
      toast.success('Document marqué traité')
      load()
    } catch (e) {
      toast.error(e?.response?.data?.detail ?? 'Marquage impossible.')
    } finally {
      setBusyId(null)
    }
  }

  const columns = [
    { id: 'client', header: 'Client', width: 160, accessor: (r) => r.client_nom || '—' },
    { id: 'lead', header: 'Lead', width: 160, accessor: (r) => r.lead_nom || '—' },
    { id: 'type_document', header: 'Type', width: 140, accessor: (r) => TYPE_LABELS[r.type_document] ?? r.type_document },
    { id: 'libelle', header: 'Libellé', width: 180, accessor: (r) => r.libelle || '—' },
    {
      // AUD148 (b) — le lien pointait sur l'URL BRUTE du `FileField`
      // (`/media/compta/portail_docs/…`), morte par construction : le backend
      // ne définit ni `MEDIA_URL` ni `MEDIA_ROOT`, aucune route ne sert
      // `/media/` et `frontend/nginx.conf` n'a aucune `location /media/`. On
      // pointe désormais sur le téléchargement GED AUTHENTIFIÉ servi par le
      // serveur (`lien_ged`), et on n'expose plus jamais d'URL de média
      // statique.
      id: 'fichier', header: 'Fichier', width: 110, sortable: false,
      cell: (_v, row) => (row.lien_ged ? (
        <a href={row.lien_ged} target="_blank" rel="noreferrer" className="text-primary underline">
          Voir le fichier
        </a>
      ) : '—'),
    },
    { id: 'ged', header: 'GED', width: 90, accessor: (r) => (r.document_ged ? 'Classé' : '—') },
    {
      id: 'traite', header: 'Statut', width: 110, sortable: false,
      cell: (_v, row) => (
        <StatusPill tone={row.traite ? 'success' : 'warning'}
                    label={row.traite ? 'Traité' : 'À traiter'} />
      ),
      exportValue: (row) => (row.traite ? 'Traité' : 'À traiter'),
    },
    { id: 'date_depot', header: 'Déposé le', width: 170, accessor: (r) => formatDateHeure(r.date_depot) },
    {
      id: 'actions', header: '', width: 150, pinned: 'right', sortable: false, searchable: false, hideable: false,
      cell: (_v, row) => (row.traite ? null : (
        <Button variant="outline" size="sm" disabled={busyId === row.id}
                onClick={() => marquerTraite(row)}>
          <Check /> Marquer traité
        </Button>
      )),
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Documents déposés par le client depuis le portail (factures ONEE,
        plans…), intégrés automatiquement en GED. « Marquer traité » signale
        qu'un document a été intégré à l'étude — le dépôt lui-même reste hors
        périmètre de cet écran (aucun formulaire de dépôt côté ERP).
      </p>

      <EtatChargementAdmin loading={loading} loadError={loadError} onRetry={load}
                           erreur="Les documents client n'ont pas pu être chargés. Réessayez.">
        {rows.length === 0 ? (
          <EmptyState icon={FileText} title="Aucun document"
                      description="Aucun document n'a encore été déposé depuis le portail client." />
        ) : (
          <DataTable data={rows} columns={columns} getRowId={(r) => r.id}
                     searchable={false} exportName="documents-client-portail"
                     emptyTitle="Aucun document" />
        )}
      </EtatChargementAdmin>
    </div>
  )
}
