// Dialogue de résolution / clôture de la fiche ticket (ASAV54). Le lien
// d'enquête préparé par l'assistant n'est envoyé à personne : il reste visible
// et copiable sur la fiche une fois le dialogue fermé.
import { useState } from 'react'
import { Button, Dialog, DialogContent, DialogHeader, DialogTitle, toast } from '../../ui'
import TicketClotureWizard from './TicketClotureWizard'

export default function ClotureTicket({
  ticket, cible, onFermer, onTermine, onRefusNonFacture,
}) {
  const [lienEnquete, setLienEnquete] = useState('')

  const copier = async () => {
    try {
      await navigator.clipboard.writeText(lienEnquete)
      toast.success('Lien d\'enquête copié.')
    } catch {
      toast.error('Copie impossible : sélectionnez le lien.')
    }
  }

  return (
    <>
      {lienEnquete && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>Lien d'enquête à envoyer au client :</span>
          <code className="break-all text-xs text-muted-foreground">{lienEnquete}</code>
          <Button type="button" variant="outline" size="sm" onClick={copier}
                  aria-label="Copier le lien d'enquête">
            Copier
          </Button>
        </div>
      )}
      <Dialog open={!!cible} onOpenChange={(o) => { if (!o) onFermer() }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle>Assistant de {cible === 'resolu' ? 'résolution' : 'clôture'}</DialogTitle></DialogHeader>
          {cible && (
            <TicketClotureWizard
              ticket={ticket}
              statutCible={cible}
              onAnnuler={onFermer}
              onRefusNonFacture={onRefusNonFacture}
              onTermine={async (resultat) => {
                setLienEnquete(resultat?.lienEnquete || '')
                onFermer()
                await onTermine()
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
