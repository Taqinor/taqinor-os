// Colonnes de la liste des tickets. `mobileHidden` : la carte du téléphone ne
// garde que référence, client, état, délai et technicien.
import {
  TICKET_OPEN_STATUSES, TICKET_PRIORITE_LABELS, SOUS_GARANTIE_LABELS, statusLabel, ticketAgeDays,
} from '../../features/sav/ticketStatuses'
import { ticketSlaEcheance, ticketSlaTri } from '../../pages/sav/ticketsLogique'
import { Badge } from '../../ui'
import { BadgeARenseigner, StatutPill, PrioriteBadge, TicketDelai } from './TicketBadges'
import { motifAttente, relanceDepassee, texteBadgeAttente } from './attente'

// L'âge ne compte que pour un ticket ouvert d'au moins un jour.
function ageOuvert(row) {
  const age = ticketAgeDays(row)
  return age != null && TICKET_OPEN_STATUSES.includes(row.statut) && !row.annule ? age : null
}

function delaiExporte(row) {
  const e = ticketSlaEcheance(row)
  const age = ageOuvert(row)
  const ageTxt = age != null ? `${age} j` : '—'
  if (!e) return ageTxt
  if (e.depasse) return `${ageTxt} · ${e.ouvert ? `en retard de ${Math.abs(e.jours)} j` : 'hors délai'}`
  return `${ageTxt} · échéance ${e.dueIso}`
}

export const COLONNES_TICKETS = [
  {
    id: 'reference',
    header: 'Référence',
    width: 130,
    cell: (_v, row) => (
      <span className="flex items-center gap-1.5 whitespace-nowrap font-medium"
            title={ageOuvert(row) >= 1 ? `Ouvert depuis ${ageOuvert(row)} j` : undefined}>
        {row.reference}
        {row.annule && <Badge tone="neutral">Annulé</Badge>}
      </span>
    ),
    accessor: (r) => r.reference,
  },
  {
    id: 'client_nom',
    header: 'Client',
    width: 170,
    cell: (v) => <span className="block max-w-[200px] truncate" title={v}>{v}</span>,
    accessor: (r) => r.client_nom ?? '—',
  },
  { id: 'installation_reference', header: 'Chantier', width: 120, mobileHidden: true, accessor: (r) => r.installation_reference ?? '—' },
  {
    id: 'statut',
    header: 'Statut',
    width: 120,
    searchable: false,
    // D5 — sous le statut, la relance d'un ticket ouvert en attente.
    cell: (_v, row) => (
      <span className="flex flex-col items-start gap-1">
        <StatutPill statut={row.statut} />
        {TICKET_OPEN_STATUSES.includes(row.statut) && !row.annule && motifAttente(row) && (
          <Badge tone={relanceDepassee(row.attente_retour_le) ? 'danger' : 'neutral'}>
            {texteBadgeAttente(row)}
          </Badge>
        )}
        <BadgeARenseigner ticket={row} />
      </span>
    ),
    exportValue: (row) => statusLabel(row.statut),
  },
  {
    // L298/APX30 — triable par échéance : `accessor` rend les jours restants
    // (négatif = retard), les tickets sans échéance restent en fin de liste.
    id: 'sla',
    header: 'Délai',
    width: 250,
    searchable: false,
    sortable: true,
    accessor: (row) => ticketSlaTri(row),
    cell: (_v, row) => (
      <span className="flex items-center gap-1 [&>span]:whitespace-nowrap">
        <TicketDelai ticket={row} />
      </span>
    ),
    exportValue: delaiExporte,
  },
  { id: 'type', header: 'Type', width: 110, mobileHidden: true, accessor: (r) => r.type_display ?? r.type },
  {
    id: 'priorite',
    header: 'Priorité',
    width: 100,
    searchable: false,
    mobileHidden: true,
    cell: (_v, row) => <PrioriteBadge value={row.priorite} />,
    exportValue: (row) => TICKET_PRIORITE_LABELS[row.priorite] ?? row.priorite,
  },
  {
    id: 'garantie',
    header: 'Garantie',
    width: 90,
    searchable: false,
    mobileHidden: true,
    accessor: (r) => r.sous_garantie_effectif_display ?? SOUS_GARANTIE_LABELS[r.sous_garantie_effectif] ?? '—',
  },
  { id: 'technicien_nom', header: 'Technicien', width: 120, accessor: (r) => r.technicien_nom ?? 'Non assigné' },
]

// « Type » et « Garantie » sont masquées par défaut (« Technicien » doit tenir à
// 1440 px sans défiler) : le menu « Colonnes » les réaffiche.
export const COLONNES_AU_DEPART = {
  order: COLONNES_TICKETS.map((c) => c.id), hidden: { type: true, garantie: true }, pinned: {}, widths: {},
}
