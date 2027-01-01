// Pastilles et badges d'un ticket SAV (statut, garantie, priorité, horloges SLA),
// partagés par la liste (TicketsPage) et la fiche (TicketDetail).
import {
  Clock,
} from 'lucide-react'
import {
  // APX30 — la liste des statuts OUVERTS vient de la source unique
  // (features/sav/ticketStatuses), jamais d'un littéral recopié ici.
  TICKET_OPEN_STATUSES,
  TICKET_PRIORITE_LABELS,
  SOUS_GARANTIE_LABELS,
  statusLabel,
  ticketAgeDays,
} from '../../features/sav/ticketStatuses'
import {
  Badge,
  StatusPill,
} from '../../ui'
import {
  ticketSlaEcheance,
} from '../../pages/sav/ticketsLogique'

// L298 — niveau SLA → présentation (badge ton + libellé « ouvert depuis X j »).

// Statut de ticket → ton StatusPill (cycle de vie ticketStatuses.js : couche
// indépendante du funnel lead et des statuts de document). La couleur n'est
// jamais le seul signal — le libellé reste explicite.
const TICKET_STATUS_TONES = {
  nouveau: 'neutral',
  planifie: 'info',
  en_cours: 'warning',
  resolu: 'success',
  cloture: 'success',
}
export function StatutPill({ statut }) {
  return <StatusPill tone={TICKET_STATUS_TONES[statut] ?? 'neutral'} label={statusLabel(statut)} />
}

const GARANTIE_TONES = { oui: 'success', non: 'danger', a_determiner: 'neutral' }
export function GarantieIndicator({ value, display }) {
  return (
    <Badge tone={GARANTIE_TONES[value] ?? 'neutral'}>
      Sous garantie : {display ?? SOUS_GARANTIE_LABELS[value] ?? value}
    </Badge>
  )
}

const PRIORITE_TONES = { basse: 'neutral', normale: 'info', haute: 'warning', urgente: 'danger' }
export function PrioriteBadge({ value }) {
  return <Badge tone={PRIORITE_TONES[value] ?? 'neutral'}>{TICKET_PRIORITE_LABELS[value] ?? value}</Badge>
}

// L298/L6 — badge SLA/âge des tickets ouverts (calculé à la lecture, sans
// scheduler). Couleur escaladée pour les ouverts en retard. Rien sur les autres.
export function TicketSlaBadge({ ticket }) {
  const age = ticketAgeDays(ticket)
  // ASAV46 — le ton « en retard » vient du SEUL serveur (`sla_breach`) ; l'âge
  // reste informatif et neutre (un ticket dans ses délais n'est jamais rouge).
  const enRetard = !!ticket?.sla_breach
  if (age == null
      || !['nouveau', 'planifie', 'en_cours'].includes(ticket?.statut)
      || ticket?.annule) return null
  return (
    <Badge tone={enRetard ? 'danger' : 'neutral'}>
      <Clock className="size-3" aria-hidden="true" /> ouvert depuis {age} j
      {enRetard ? ' · SLA dépassé' : ''}
    </Badge>
  )
}

/* ============================================================================
   APX30 — SLA PAR TICKET : échéance, compte-à-rebours, rouge PERSISTANT.
   ----------------------------------------------------------------------------
   État vérifié : l'écran ne montrait qu'un badge « ouvert depuis X j » ; les %
   de SLA n'existaient qu'en agrégat admin (SavSlaReportPage). MAIS le
   serializer expose DÉJÀ tout ce qu'il faut — `sla_due_at`,
   `sla_due_at_effectif`, `sla_breach`, `jours_pause`, `en_attente_client`,
   `attente_depuis`, `date_premiere_reponse` : cette tâche est 100 % frontend,
   AUCUN travail backend, AUCUNE requête nouvelle.

   DEUX HORLOGES DISTINCTES, jamais confondues (Odoo Helpdesk) :
     1. la PREMIÈRE RÉPONSE — `date_premiere_reponse` (posée quand l'équipe
        contacte le client). Tant qu'elle est nulle sur un ticket ouvert, elle
        est DUE : c'est la promesse la plus visible pour le client.
     2. la RÉSOLUTION — `sla_due_at_effectif` (échéance décalée du temps déjà
        passé « en attente client », XSAV5), avec repli sur `sla_due_at`.

   HONNÊTETÉ SUR LA PRÉCISION : `sla_due_at` est un DateField. On rend donc
   « avant le <date> » et « −N j », jamais une heure — le libellé d'exemple
   du plan (« répondre avant 16h ») supposerait un DateTimeField qui n'existe
   pas. Inventer une heure serait mentir sur une donnée d'engagement.

   LE ROUGE PERSISTE APRÈS RÉSOLUTION : `sla_breach` reste vrai une fois le
   ticket résolu/clôturé, et le chip « SLA dépassé » reste rendu. C'est la
   traçabilité — un dépassement ne s'efface pas parce qu'on a fini par
   répondre.
   ========================================================================== */

/** Chip d'échéance de RÉSOLUTION — rendu en ligne, en carte et au détail. */
export function TicketSlaEcheanceChip({ ticket }) {
  const e = ticketSlaEcheance(ticket)
  if (!e) return null
  // Dépassement : rouge, et il RESTE après résolution/clôture.
  if (e.depasse) {
    return (
      <Badge tone="danger">
        <Clock className="size-3" aria-hidden="true" />
        {e.ouvert ? `SLA dépassé — ${Math.abs(e.jours)} j` : 'SLA dépassé'}
      </Badge>
    )
  }
  if (!e.ouvert) return null
  if (e.enPause) {
    return (
      <Badge tone="neutral" title={`Horloge en pause (attente client) — échéance décalée au ${e.dueIso}`}>
        <Clock className="size-3" aria-hidden="true" /> en pause
      </Badge>
    )
  }
  return (
    <Badge
      tone={e.jours <= 1 ? 'warning' : 'neutral'}
      title={`À résoudre avant le ${e.dueIso}`}
    >
      <Clock className="size-3" aria-hidden="true" />
      {e.jours === 0 ? "à résoudre aujourd'hui" : `à résoudre sous ${e.jours} j`}
    </Badge>
  )
}

/** Chip de PREMIÈRE RÉPONSE — l'autre horloge, jamais confondue avec la
    résolution : elle disparaît dès que la première réponse est posée. */
export function TicketPremiereReponseChip({ ticket }) {
  if (!ticket || ticket.annule) return null
  if (ticket.date_premiere_reponse) return null
  if (!TICKET_OPEN_STATUSES.includes(ticket.statut)) return null
  return (
    <Badge tone="warning" title="Aucune première réponse n’a encore été enregistrée pour ce ticket">
      1ʳᵉ réponse à faire
    </Badge>
  )
}
