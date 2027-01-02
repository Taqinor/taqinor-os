// En-tête de la liste : titre, nombre et actions. Sur téléphone, l'affichage et
// l'export passent dans « Autres actions » pour laisser la place aux tickets.
import { Link2, MoreHorizontal } from 'lucide-react'
import { Button, Segmented, toast, Popover, PopoverTrigger, PopoverContent } from '../../ui'
import { useIsMobile } from '../../ui/ResponsiveDialog'
import { BoutonExportExcel } from '../../pages/sav/SavCommun'
import NouveauTicket from './NouveauTicketDialog'

const AFFICHAGES = [
  { value: 'table', label: 'Table' },
  { value: 'kanban', label: 'Kanban' },
  { value: 'calendrier', label: 'Calendrier' },
]

// VX79 — lien INTERNE de l'ERP (jamais un lien public), pour un collègue.
async function copierLien(ticket) {
  const url = `${window.location.origin}/sav?id=${ticket.id}`
  try { await navigator.clipboard?.writeText(url) } catch { console.warn('TicketsPage (copierLien) : presse-papier indispo') }
  toast.success('Lien du ticket copié.')
}

export function EnteteTickets({ nombre, affichage, onAffichage, peutCreer, onOuvrir, ticketOuvert, ids }) {
  const telephone = useIsMobile()
  // L295 — bascule Table / Kanban / Calendrier.
  const actions = (
    <>
      <Segmented size="sm" className="max-sm:[&_button]:min-h-11" value={affichage}
                 onChange={onAffichage} options={AFFICHAGES} />
      <BoutonExportExcel cible="tickets" ids={ids} />
    </>
  )
  return (
    <header className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h1 className="font-display text-2xl font-bold tracking-tight">Tickets SAV</h1>
        <p className="text-sm text-muted-foreground">{nombre} ticket{nombre > 1 ? 's' : ''}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {peutCreer && <NouveauTicket onOuvrir={onOuvrir} />}{/* T4-V2-025 */}
        {ticketOuvert && (
          <Button variant="ghost" size="sm" className="max-sm:min-h-11" onClick={() => copierLien(ticketOuvert)}
                  title="Copier le lien interne de ce ticket (à envoyer à un collègue)">
            <Link2 /> Copier le lien
          </Button>
        )}
        {telephone ? (
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="min-h-11 min-w-11" aria-label="Autres actions">
                <MoreHorizontal />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="flex w-auto flex-col items-stretch gap-2">{actions}</PopoverContent>
          </Popover>
        ) : actions}
      </div>
    </header>
  )
}

export default EnteteTickets
