// Fiche ticket — l'en-tête (titre, garantie, annulation) et l'enveloppe.
import {
  ShieldCheck,
} from 'lucide-react'
import {
  Button,
  Badge,
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription,
  confirmLeaveIfDirty,
} from '../../ui'
import {
  formatDateFR,
  texteARenseigner,
} from '../../pages/sav/ticketsLogique'
import {
  StatutPill,
  TicketSlaBadge,
  TicketSlaEcheanceChip,
  TicketPremiereReponseChip,
} from './TicketBadges'

// La section « Cause et remède » de la fiche, ouverte par le bandeau ci-dessous.
export const CAUSE_ET_REMEDE = 'sav-cause-remede'
const ouvrirCauseEtRemede = () => {
  const section = document.getElementById(CAUSE_ET_REMEDE)
  if (!section) return
  section.open = true
  section.scrollIntoView?.({ block: 'center' })
  section.querySelector('[role="combobox"]')?.focus()
}

/** Résolu sans cause ni remède : on le dit, et on mène aux deux champs. */
export function BandeauARenseigner({ current, peutGerer }) {
  const texte = texteARenseigner(current)
  if (!texte) return null
  return (
    <div role="status" className="flex flex-wrap items-center gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
      <span className="min-w-0 flex-1 basis-48 font-medium">{texte}</span>
      {peutGerer && (
        <Button type="button" size="sm" variant="outline" className="max-sm:min-h-11" onClick={ouvrirCauseEtRemede}>
          Renseigner
        </Button>
      )}
    </div>
  )
}

/** Titre de la fiche : référence, statut, annulation et horloges. */
export function TitreTicket({ current }) {
  return (
    <>
      Ticket SAV — {current.reference ?? ''}
      <StatutPill statut={current.statut} />
      {current.annule && <Badge tone="danger">Annulé</Badge>}
      <TicketSlaBadge ticket={current} />
      {/* APX30 — les deux horloges, au détail comme en ligne et en carte. */}
      <TicketPremiereReponseChip ticket={current} />
      <TicketSlaEcheanceChip ticket={current} />
    </>
  )
}

/** L299/L1 — mention de garantie de l'équipement lié, sous le titre. */
export function MentionGarantie({ current, finGarantie, baseGarantie }) {
  return finGarantie ? (
    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <ShieldCheck className="size-3.5" aria-hidden="true" />
      {/* D3 — cette date ne dit rien de la main-d'œuvre ni du déplacement. */}
      <span>Matériel :</span>
      <span>
        {current.sous_garantie_effectif === 'non'
          ? `Garantie expirée le ${formatDateFR(finGarantie)}${baseGarantie}`
          : `Garantie jusqu'au ${formatDateFR(finGarantie)}${baseGarantie}`}
      </span>
    </span>
  ) : null
}

/** Bandeau d'un ticket annulé (motif, réactivation). */
export function BandeauAnnule({ current, peutGerer, reactiver }) {
  return (
    <div role="alert"
         className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
      <span>
        <strong>Ticket annulé.</strong>
        {current.motif_annulation ? ` Motif : ${current.motif_annulation}` : ''}
      </span>
      {peutGerer && <Button size="sm" variant="outline" onClick={reactiver}>Réactiver</Button>}
    </div>
  )
}

/** Enveloppe de la fiche : panneau latéral persistant ou tiroir plein écran. */
export function CadreDetail({
  isDesktopSplit, reference, titleContent, headerContent, brouillonEnCours, onClose, children,
}) {
  // ── Desktop (≥1280px) : panneau latéral persistant à côté de la liste. ──
  if (isDesktopSplit) {
    return (
      <aside
        aria-label={`Détail du ticket ${reference ?? ''}`}
        /* APX30 — 26rem → 32rem : le panneau porte désormais deux chips SLA de
           plus en tête, et les sections de détail y respiraient mal. */
        /* XS-S4 — hauteur bornée : le panneau défile lui-même, l’en-tête de
           décision reste en haut. */
        className="flex w-[32rem] shrink-0 flex-col gap-4 overflow-y-auto rounded-xl border border-border bg-card p-4 xl:sticky xl:top-1 xl:max-h-[calc(100dvh-7rem)] xl:self-start"
      >
        <div className="flex flex-col gap-1.5 border-b border-border pb-3">
          <div className="flex flex-wrap items-center gap-2 font-display text-lg font-semibold">
            {titleContent}
          </div>
          {headerContent}
        </div>
        {children}
      </aside>
    )
  }

  // ── Mobile/tablette (<1280px) : tiroir Sheet plein-tiroir (fallback inchangé). ──
  return (
    <Sheet open onOpenChange={(o) => { if (!o) confirmLeaveIfDirty(brouillonEnCours).then((ok) => ok && onClose()) }}>
      <SheetContent side="right" className="w-[min(46rem,calc(100%-1.5rem))] sm:max-w-3xl">
        <SheetHeader>
          <SheetTitle className="flex flex-wrap items-center gap-2">
            {titleContent}
          </SheetTitle>
          <SheetDescription className="sr-only">
            Suivi, équipement, interventions, pièces et historique du ticket.
          </SheetDescription>
          {headerContent}
        </SheetHeader>
        {children}
      </SheetContent>
    </Sheet>
  )
}
