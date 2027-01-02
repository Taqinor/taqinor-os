// PACT101 — Demandes de ticket (portail). `apps.portail.DemandeTicketPortail`
// capture une demande du client ; l'action serveur `prendre_en_charge` fait
// passer la demande à « Prise en charge » et LIE le ticket SAV CHOISI dans la
// liste des tickets de ce client (PT-36 : plus de numéro interne à taper ;
// `ticket_id`, optionnel côté serveur — il n'en crée jamais un lui-même). Le formulaire d'ouverture côté client reste hors
// périmètre : cet écran construit uniquement la prise en charge ERP. Le lien
// affiché après coup vient du `ticket_id` renvoyé par la RÉPONSE serveur —
// jamais un ticket fictif construit côté client.
import { useEffect, useState } from 'react'
import { formatDate, formatDateTime } from '../../../lib/format'
import { Check, X, Ticket as TicketIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import portailApi from '../../../api/portailApi'
import savApi from '../../../api/savApi'
import { chargerToutesLesPages } from './chargerToutesLesPages'
import EtatChargementAdmin from './EtatChargementAdmin'
import {
  Button, EmptyState, StatusPill, Input, DataTable, toast,
} from '../../../ui'

// Ce qu'on reconnaît d'un ticket : référence, état, jour, et le début de la panne.
const libelleTicket = (t) => {
  const debut = (t.description || '').replace(/\s+/g, ' ').trim()
  return [t.reference, t.statut_display, formatDate(t.date_creation),
    debut.length > 60 ? `${debut.slice(0, 60)}…` : debut].filter(Boolean).join(' · ')
}

/* PT-36 — les tickets du client de la demande (lus par la liste SAV, filtrée par client). */
function ChoixTicket({ row, edit, onChoisir, onRelire }) {
  if (edit.erreur) {
    return (
      <span className="text-sm text-destructive" role="alert">
        Tickets non chargés. <Button variant="link" size="sm" onClick={onRelire}>Réessayer</Button>
      </span>
    )
  }
  if (!edit.tickets) return <span className="text-sm text-muted-foreground" role="status">Chargement…</span>
  if (edit.tickets.length === 0) {
    return (
      <span className="min-w-0 text-sm text-muted-foreground">
        Aucun ticket pour ce client : <Link to="/sav" className="text-primary underline">créez-le dans Après-vente</Link>.
      </span>
    )
  }
  return (
    <select aria-label={`Ticket SAV à lier — ${row.sujet}`} value={edit.ticketId}
            onChange={(e) => onChoisir(e.target.value)}
            className="min-h-11 w-full min-w-0 sm:h-8 sm:min-h-0 sm:w-44 rounded-md border border-border bg-background px-2 text-sm">
      <option value="">Choisir le ticket…</option>
      {edit.tickets.map((t) => <option key={t.id} value={String(t.id)}>{libelleTicket(t)}</option>)}
    </select>
  )
}

const formatDateHeure = (iso) => formatDateTime(iso)

// Libellés FR — copiés tels quels du TextChoices serveur (DemandeTicketPortail.Statut).
const STATUT_LABELS = {
  soumise: 'Soumise', prise_en_charge: 'Prise en charge', resolue: 'Résolue', refusee: 'Refusée',
}
const STATUT_TONES = {
  soumise: 'warning', prise_en_charge: 'info', resolue: 'success', refusee: 'danger',
}

export default function DemandesTicketPortailAdmin() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [edit, setEdit] = useState(null) // { id, ticketId, mode: 'prise' | 'lier' }
  const [busyId, setBusyId] = useState(null)

  // ADOC32 — toutes les pages de l'enveloppe DRF, jamais la seule page 1.
  const fetchDemandesTicket = () => chargerToutesLesPages(
    (page, pageSize) => portailApi.admin.demandesTicket.liste({ page, page_size: pageSize }),
    { setRows, setLoadError, setLoading },
  )

  const load = () => {
    setLoading(true)
    setLoadError(false)
    return fetchDemandesTicket()
  }

  useEffect(() => { fetchDemandesTicket() }, [])

  // Lu à l'ouverture du choix, une seule fois pour les deux rendus (table et cartes).
  const choisirTicket = (row, mode) => {
    setEdit({ id: row.id, ticketId: row.ticket_id ? String(row.ticket_id) : '', mode })
    const poser = (suite) => setEdit((s) => (s?.id === row.id && s.mode === mode ? { ...s, ...suite } : s))
    chargerToutesLesPages((page, pageSize) => savApi.getTickets(
      { client: row.client_id, ouvert: 'tous', annule: 'sans', page, page_size: pageSize }))
      .then((tickets) => poser({ tickets }))
      .catch(() => poser({ erreur: true }))
  }

  // ASOC98 — mode 'refus' : refus motivé, le client lit « Refusée » et le motif.
  const confirmerPriseEnCharge = async (row) => {
    const ticketId = Number(edit?.ticketId)
    const refus = edit?.mode === 'refus'
    if (!ticketId && !refus) return
    setBusyId(row.id)
    const lier = edit?.mode === 'lier'
    try {
      if (refus) {
        await portailApi.admin.demandesTicket.refuser(row.id, { motif: edit.motif })
      } else if (lier) {
        await portailApi.admin.demandesTicket.lierTicket(row.id, { ticket_id: ticketId })
      } else {
        await portailApi.admin.demandesTicket.prendreEnCharge(row.id, { ticket_id: ticketId })
      }
      setEdit(null)
      toast.success(refus ? 'Demande refusée' : lier ? 'Ticket lié modifié' : 'Demande prise en charge')
      load()
    } catch (e) {
      toast.error(e?.response?.data?.motif?.[0] ?? e?.response?.data?.detail
        ?? (lier ? 'Modification impossible.' : 'Prise en charge impossible.'))
    } finally {
      setBusyId(null)
    }
  }

  // ADOC118 — la liaison reste corrigeable tant que la demande n'est ni
  // résolue ni refusée (le serveur répond 409 au-delà).
  const liaisonModifiable = (row) => !['resolue', 'refusee'].includes(row.statut)
  const boutonRefuser = (row) => (
    <Button variant="ghost" size="sm" className="min-h-11 sm:min-h-0"
            onClick={() => setEdit({ id: row.id, motif: '', mode: 'refus' })}>
      Refuser
    </Button>
  )

  const columns = [
    { id: 'client', header: 'Client', width: 160, accessor: (r) => r.client_nom || '—' },
    { id: 'chantier', header: 'Chantier', width: 200, accessor: (r) => r.chantier_nom || '—' },
    { id: 'sujet', header: 'Sujet', width: 200, accessor: (r) => r.sujet },
    {
      // F2 — ce que le client a écrit, en entier, lignes gardées.
      id: 'description', header: 'Message', width: 280, exportValue: (r) => r.description || '',
      cell: (_v, r) => <span className="block whitespace-pre-wrap break-words text-sm">{r.description || '—'}</span>,
    },
    {
      id: 'statut', header: 'Statut', width: 130, sortable: false,
      cell: (_v, row) => (
        <StatusPill tone={STATUT_TONES[row.statut] ?? 'neutral'}
                    label={STATUT_LABELS[row.statut] ?? row.statut} />
      ),
      exportValue: (row) => STATUT_LABELS[row.statut] ?? row.statut,
    },
    { id: 'date_creation', header: 'Créée le', width: 170, accessor: (r) => formatDateHeure(r.date_creation) },
    {
      id: 'actions', header: 'Ticket SAV', width: 260, sortable: false, searchable: false, hideable: false,
      cell: (_v, row) => {
        if (row.ticket_id && edit?.id !== row.id) {
          return (
            <span className="flex flex-wrap items-center gap-2 whitespace-normal">
              <Link to={`/sav?id=${row.ticket_id}`} className="text-primary underline">
                Voir le ticket SAV{row.ticket_reference ? ` ${row.ticket_reference}` : ''}
              </Link>
              {liaisonModifiable(row) && (
                <Button variant="ghost" size="sm" className="min-h-11 sm:min-h-0"
                        onClick={() => choisirTicket(row, 'lier')}>
                  Modifier le ticket lié
                </Button>
              )}
              {liaisonModifiable(row) && boutonRefuser(row)}
            </span>
          )
        }
        if (!row.ticket_id && row.statut !== 'soumise') return null
        if (edit?.id === row.id) {
          return (
            <span className="flex w-full flex-wrap items-center gap-1.5 whitespace-normal">
              {edit.mode === 'refus' ? (
                <Input aria-label={`Motif du refus — ${row.sujet}`} className="min-h-11 w-full min-w-0 sm:h-8 sm:min-h-0 sm:w-40"
                       placeholder="Motif du refus" value={edit.motif}
                       onChange={(e) => setEdit((s) => ({ ...s, motif: e.target.value }))} />
              ) : (
                <ChoixTicket row={row} edit={edit} onRelire={() => choisirTicket(row, edit.mode)}
                             onChoisir={(ticketId) => setEdit((s) => ({ ...s, ticketId }))} />
              )}
              <Button size="sm" variant="outline" className="min-h-11 sm:min-h-0"
                      disabled={busyId === row.id
                        || (edit.mode === 'refus' ? !edit.motif.trim() : !Number(edit.ticketId))}
                      onClick={() => confirmerPriseEnCharge(row)}>
                <Check /> Confirmer
              </Button>
              <Button size="sm" variant="ghost" className="min-h-11 min-w-11 sm:min-h-0 sm:min-w-0" aria-label="Annuler"
                      onClick={() => setEdit(null)}><X /></Button>
            </span>
          )
        }
        return (
          <span className="flex flex-wrap items-center gap-2 whitespace-normal">
            <Button variant="outline" size="sm" className="min-h-11 sm:min-h-0" onClick={() => choisirTicket(row, 'prise')}>
              Prendre en charge
            </Button>
            {boutonRefuser(row)}
          </span>
        )
      },
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Les problèmes que les clients signalent depuis leur espace. Créez
        d'abord le ticket dans Après-vente → Tickets SAV, puis « Prendre en
        charge » pour le relier à la demande : le client suit alors sa réponse.
      </p>

      <EtatChargementAdmin loading={loading} loadError={loadError} onRetry={load}
                           erreur="Les demandes de ticket n'ont pas pu être chargées. Réessayez.">
        {rows.length === 0 ? (
          <EmptyState icon={TicketIcon} title="Aucune demande"
                      description="Aucune demande de ticket n'a encore été soumise depuis le portail client." />
        ) : (
          <DataTable data={rows} columns={columns} getRowId={(r) => r.id}
                     searchable={false} exportName="demandes-ticket-portail"
                     emptyTitle="Aucune demande" />
        )}
      </EtatChargementAdmin>
    </div>
  )
}
