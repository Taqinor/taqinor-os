import { useState } from 'react'
import { Button } from '../../ui'
import savApi from '../../api/savApi'
import { useEstDirecteur } from '../../hooks/useHasPermission'
import { toast } from '../../ui/confirm'
import { frenchError } from '../../lib/frenchError'
import { estRefusFranchissable } from '../../lib/passeOutre'

/* Le directeur peut tout (règle fondateur du 03/12/2026) — « Supprimer le
   ticket », offert au SEUL Directeur. L'équipe ne voit rien de plus qu'avant
   (un ticket se clôture ou s'annule : le serveur lui répond toujours 405).

   La requête part sans question préalable : le serveur répond par un refus
   marqué `passe_outre`, et le dialogue COMMUN (intercepteur de `api/axios.js`)
   relit le refus et ce qui disparaît avec le ticket avant « Passer outre » —
   jamais réécrit ici. Un refus non franchissable (facture générée, pièce
   sortie du stock, intervention réalisée, RMA…) est dit ici, par la phrase du
   serveur ; un « Annuler » dans le dialogue du passe-outre ne dit rien. */
export default function SupprimerTicketDirecteur({ ticket, onDeleted }) {
  const estDirecteur = useEstDirecteur()
  const [busy, setBusy] = useState(false)
  if (!estDirecteur) return null

  const supprimer = async () => {
    setBusy(true)
    try {
      await savApi.deleteTicket(ticket.id, { suppressErrorToast: true })
      toast.success(`Ticket ${ticket.reference} supprimé.`)
      onDeleted?.()
    } catch (err) {
      // Le refus resté franchissable = « Annuler » dans le dialogue commun :
      // le Directeur a choisi de ne pas passer outre, rien à ajouter.
      if (!estRefusFranchissable(err)) {
        toast.error(frenchError(err, 'Suppression impossible. Réessayez.'))
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Button type="button" variant="destructive" loading={busy} onClick={supprimer}>
      Supprimer le ticket
    </Button>
  )
}
