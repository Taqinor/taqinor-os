// PACT98 — Paiements de facture (portail) : le rapprochement impossible
// jusqu'ici. `apps.portail.PaiementFacturePortail` est créé quand un client
// initie un virement depuis son portail (statut `initie`) ; le SEUL workflow
// serveur est `rapprocher` (marque PAYÉ, idempotent depuis `initie`
// uniquement) — sans écran, un virement reçu ne pouvait jamais être confirmé
// dans l'ERP. Trou (c) à respecter : le statut `echoue` existe dans le
// modèle mais n'est posé par AUCUN code serveur — cet écran ne propose donc
// QUE « Rapprocher », jamais un bouton « Rejeter » sans service derrière.
// AUD146 — le `?statut=` envoyé ci-dessous était IGNORÉ par le serveur (aucun
// `DjangoFilterBackend`, aucun `get_queryset`) : la file « À rapprocher »
// affichait en réalité tous les statuts. L'écran était déjà correct ; c'est
// `PaiementFacturePortailViewSet.get_queryset` qui honore désormais le
// paramètre (et refuse en 400 une valeur inconnue plutôt que de tout rendre).
import { useCallback, useEffect, useState } from 'react'
import { formatDateTime } from '../../../lib/format'
import { Check, Banknote } from 'lucide-react'
import portailApi from '../../../api/portailApi'
import useDroitMetier from '../../sav/useDroitMetier'
import VirementsAnnonces from './VirementsAnnonces'
import { chargerToutesLesPages } from './chargerToutesLesPages'
import { useConfirmDialog } from '../../../ui/confirm'
import EtatChargementAdmin from './EtatChargementAdmin'
import { formatMAD } from '../../../lib/format'
import {
  Button, EmptyState, StatusPill,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem, DataTable, toast,
} from '../../../ui'

const formatDateHeure = (iso) => formatDateTime(iso)

// Libellés FR — copiés tels quels des TextChoices serveur (PaiementFacturePortail.Statut/Methode).
const STATUT_LABELS = { initie: 'Initié', paye: 'Payé', echoue: 'Échoué' }
const METHODE_LABELS = { carte: 'Carte (CMI)', virement: 'Virement' }
const STATUT_TONES = { initie: 'warning', paye: 'success', echoue: 'danger' }

export default function PaiementsFacturePortailAdmin() {
  const { confirm } = useConfirmDialog()
  const peutEncaisser = useDroitMetier('encaisser')
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [statutFiltre, setStatutFiltre] = useState('initie')
  const [busyId, setBusyId] = useState(null)

  // ADOC32 — toutes les pages de l'enveloppe DRF, jamais la seule page 1.
  const fetchPaiements = useCallback(() => chargerToutesLesPages(
    (page, pageSize) => portailApi.admin.paiementsFacture.liste(statutFiltre ? { statut: statutFiltre, page, page_size: pageSize } : { page, page_size: pageSize }),
    { setRows, setLoadError, setLoading },
  ), [statutFiltre])

  const load = () => {
    setLoading(true)
    setLoadError(false)
    return fetchPaiements()
  }

  useEffect(() => { fetchPaiements() }, [fetchPaiements])

  const rapprocher = async (row) => {
    if (!(await confirm({
      title: `Confirmer la réception de ${formatMAD(row.montant)} pour la facture ${row.facture_reference || 'sans référence'}${row.client_nom ? ` de ${row.client_nom}` : ''} ?`,
      description: 'Le paiement passe à « Payé » : à faire seulement quand le virement est visible sur le compte de la société. Cet écran ne permet pas de revenir en arrière.',
      confirmLabel: 'Le virement est reçu',
      cancelLabel: 'Pas encore',
      destructive: false,
    }))) return
    setBusyId(row.id)
    try {
      await portailApi.admin.paiementsFacture.rapprocher(row.id)
      toast.success('Paiement rapproché')
      load()
    } catch (e) {
      toast.error(e?.response?.data?.detail ?? 'Rapprochement impossible.')
    } finally {
      setBusyId(null)
    }
  }

  const columns = [
    { id: 'client_nom', header: 'Client', width: 170, accessor: (r) => r.client_nom || '—' },
    { id: 'facture', header: 'Facture', width: 160, accessor: (r) => r.facture_reference || '—' },
    { id: 'montant', header: 'Montant', width: 130, accessor: (r) => formatMAD(r.montant) },
    { id: 'methode', header: 'Méthode', width: 130, accessor: (r) => METHODE_LABELS[r.methode] ?? r.methode },
    {
      id: 'statut', header: 'Statut', width: 110, sortable: false,
      cell: (_v, row) => (
        <StatusPill tone={STATUT_TONES[row.statut] ?? 'neutral'}
                    label={STATUT_LABELS[row.statut] ?? row.statut} />
      ),
      exportValue: (row) => STATUT_LABELS[row.statut] ?? row.statut,
    },
    { id: 'reference', header: 'Référence', width: 150, accessor: (r) => r.reference || '—' },
    { id: 'paye_le', header: 'Payé le', width: 170, accessor: (r) => formatDateHeure(r.paye_le) },
    { id: 'date_creation', header: 'Créé le', width: 170, accessor: (r) => formatDateHeure(r.date_creation) },
    {
      id: 'actions', header: '', width: 140, pinned: 'right', sortable: false, searchable: false, hideable: false,
      // Enregistre un règlement : le serveur exige le droit d'encaisser.
      cell: (_v, row) => (row.statut === 'initie' && peutEncaisser ? (
        <Button variant="outline" size="sm" disabled={busyId === row.id}
                onClick={() => rapprocher(row)}>
          <Check /> Rapprocher
        </Button>
      ) : null),
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <VirementsAnnonces />

      <h2 className="font-display text-lg font-semibold">Paiements en ligne</h2>
      <p className="text-sm text-muted-foreground">
        Les paiements que les clients ont lancés depuis leur espace. Quand
        l'argent est arrivé en banque, « Rapprocher » marque le paiement Payé.
        {!peutEncaisser && ' Enregistrer un règlement demande le droit « Encaisser », que votre rôle n\'a pas.'}
      </p>

      <div className="flex items-center gap-2">
        <Select value={statutFiltre || '__all'}
                onValueChange={(v) => {
                  setLoading(true)
                  setLoadError(false)
                  setStatutFiltre(v === '__all' ? '' : v)
                }}>
          <SelectTrigger aria-label="Statut" className="w-56"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__all">Tous les statuts</SelectItem>
            <SelectItem value="initie">À rapprocher (Initié)</SelectItem>
            <SelectItem value="paye">Payé</SelectItem>
            <SelectItem value="echoue">Échoué</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <EtatChargementAdmin loading={loading} loadError={loadError} onRetry={load}
                           erreur="Les paiements n'ont pas pu être chargés. Réessayez.">
        {rows.length === 0 ? (
          <EmptyState icon={Banknote} title="Aucun paiement"
                      description="Aucun paiement pour ce filtre." />
        ) : (
          <DataTable data={rows} columns={columns} getRowId={(r) => r.id}
                     searchable={false} exportName="paiements-facture-portail"
                     emptyTitle="Aucun paiement" />
        )}
      </EtatChargementAdmin>
    </div>
  )
}
