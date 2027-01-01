// Dialogue de résolution / clôture de la fiche ticket (ASAV54). Le lien
// d'enquête préparé par l'assistant n'est envoyé à personne : il reste visible
// et copiable sur la fiche une fois le dialogue fermé. Après un envoi partiel,
// fermer le dialogue fait relire le ticket (`onTermine`).
import { useRef, useState } from 'react'
import {
  Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, toast,
} from '../../ui'
import TicketClotureWizard from './TicketClotureWizard'

export default function ClotureTicket({
  ticket, cible, canal, onFermer, onTermine, onRefusNonFacture,
}) {
  const [lienEnquete, setLienEnquete] = useState('')
  const partiel = useRef(false)
  const enEnvoi = useRef(false)

  // Les champs d'appareil servis par le serveur : produit et numéro de série.
  const appareil = [ticket?.equipement_produit, ticket?.equipement_serie].filter(Boolean).join(' — ')

  // Pendant un envoi, la fenêtre reste : un échec doit pouvoir se dire.
  const fermer = () => {
    if (enEnvoi.current) { toast.info('Envoi en cours, un instant.'); return }
    onFermer()
    if (!partiel.current) return
    partiel.current = false
    onTermine()
  }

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
          <Button type="button" variant="outline" className="min-h-11" onClick={copier}
                  aria-label="Copier le lien d'enquête">
            Copier
          </Button>
        </div>
      )}
      <Dialog open={!!cible} onOpenChange={(o) => { if (!o) fermer() }}>
        {/* XS-S9 — la croix de fermeture fait 44 px comme les autres actions. */}
        <DialogContent className="sm:max-w-lg [&>[aria-label=Fermer]]:flex [&>[aria-label=Fermer]]:size-11 [&>[aria-label=Fermer]]:items-center [&>[aria-label=Fermer]]:justify-center">
          <DialogHeader>
            <DialogTitle>{cible === 'resolu' ? 'Résoudre' : 'Clôturer'} {ticket?.reference}</DialogTitle>
            {appareil && <p className="text-sm text-muted-foreground">{appareil}</p>}
            <DialogDescription className="sr-only">
              Assistant de {cible === 'resolu' ? 'résolution' : 'clôture'}
            </DialogDescription>
          </DialogHeader>
          {cible && (
            <TicketClotureWizard
              ticket={ticket}
              statutCible={cible}
              canalPropose={canal}
              onAnnuler={fermer}
              onRefusNonFacture={onRefusNonFacture}
              onEnvoiEnCours={(oui) => { enEnvoi.current = oui }}
              onEnvoiPartiel={() => { partiel.current = true }}
              onTermine={async (resultat) => {
                partiel.current = false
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
