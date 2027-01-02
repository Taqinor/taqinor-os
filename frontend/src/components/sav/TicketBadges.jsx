// Pastilles et badges d'un ticket SAV (statut, garantie, priorité, horloges SLA),
// partagés par la liste (TicketsPage) et la fiche (TicketDetail).
import {
  CalendarClock, Check, ChevronDown, ChevronUp, ChevronsUp, CircleDashed, Clock, Lock, Minus, Wrench,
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
  texteARenseigner,
  ticketSlaEcheance,
} from '../../pages/sav/ticketsLogique'

// L298 — niveau SLA → présentation (badge ton + libellé « ouvert depuis X j »).

// XS-B3 — un état = le mot, une icône et la couleur d'un jeton. Le rouge est
// réservé au retard et à l'erreur : un ticket clôturé est gris.
const STATUT_SIGNES = {
  nouveau: { tone: 'neutral', Icone: CircleDashed, texte: 'text-muted-foreground' },
  planifie: { tone: 'info', Icone: CalendarClock, texte: 'text-info' },
  en_cours: { tone: 'warning', Icone: Wrench, texte: 'text-warning-text' },
  resolu: { tone: 'success', Icone: Check, texte: 'text-success-text' },
  cloture: { tone: 'neutral', Icone: Lock, texte: 'text-muted-foreground' },
}
const signeStatut = (statut) => STATUT_SIGNES[statut] ?? STATUT_SIGNES.nouveau

export function StatutIcone({ statut }) {
  const { Icone, texte } = signeStatut(statut)
  return <Icone className={`size-3.5 ${texte}`} aria-hidden="true" />
}

export function StatutPill({ statut }) {
  const { tone, Icone } = signeStatut(statut)
  return (
    <StatusPill tone={tone} dot={false}
      label={<><Icone className="size-3" aria-hidden="true" /> {statusLabel(statut)}</>} />
  )
}

export function BadgeARenseigner({ ticket }) {
  const texte = texteARenseigner(ticket)
  return texte ? <Badge tone="warning" className="h-auto whitespace-normal rounded-lg text-left">{texte}</Badge> : null
}

const GARANTIE_TONES = { oui: 'success', non: 'neutral', a_determiner: 'neutral' }
export function GarantieIndicator({ value, display }) {
  return (
    <Badge tone={GARANTIE_TONES[value] ?? 'neutral'}>
      Sous garantie : {display ?? SOUS_GARANTIE_LABELS[value] ?? value}
    </Badge>
  )
}

// XS-B3 — la priorité se lit par un signe (chevrons), pas par du rouge.
const PRIORITE_SIGNES = {
  basse: { tone: 'neutral', Icone: ChevronDown },
  normale: { tone: 'neutral', Icone: Minus },
  haute: { tone: 'warning', Icone: ChevronUp },
  urgente: { tone: 'warning', Icone: ChevronsUp },
}
export function PrioriteBadge({ value }) {
  const { tone, Icone } = PRIORITE_SIGNES[value] ?? PRIORITE_SIGNES.normale
  return (
    <Badge tone={tone} className={value === 'urgente' ? 'font-bold' : undefined}>
      <Icone className="size-3" aria-hidden="true" /> {TICKET_PRIORITE_LABELS[value] ?? value}
    </Badge>
  )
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
      {enRetard ? ' · en retard' : ''}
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
   ticket résolu/clôturé, et le chip « Hors délai » reste rendu. C'est la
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
        {e.ouvert ? `En retard de ${Math.abs(e.jours)} j` : 'Hors délai'}
      </Badge>
    )
  }
  if (!e.ouvert) return null
  if (e.enPause) {
    return (
      <Badge tone="neutral" title={`Horloge en pause (attente client) — échéance décalée au ${e.dueIso}`}>
        <Clock className="size-3" aria-hidden="true" /> En pause
      </Badge>
    )
  }
  return (
    <Badge
      tone={e.jours <= 1 ? 'warning' : 'neutral'}
      title={`À résoudre avant le ${e.dueIso}`}
    >
      <Clock className="size-3" aria-hidden="true" />
      {e.jours === 0 ? "À résoudre aujourd'hui" : `À résoudre sous ${e.jours} j`}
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

// Liste et Kanban : UNE pastille de délai (la plus urgente), et la 1ʳᵉ réponse
// à côté seulement si elle est due. La fiche garde le détail.
export function TicketDelai({ ticket }) {
  // ASAV46 — le verdict « en retard » du serveur vaut même sans date à compter.
  const retardSansDate = !!ticket?.sla_breach && !ticket.annule
    && TICKET_OPEN_STATUSES.includes(ticket.statut) && !ticketSlaEcheance(ticket)?.depasse
  return (
    <>
      {retardSansDate
        ? <Badge tone="danger"><Clock className="size-3" aria-hidden="true" /> En retard</Badge>
        : <TicketSlaEcheanceChip ticket={ticket} />}
      <TicketPremiereReponseChip ticket={ticket} />
    </>
  )
}
