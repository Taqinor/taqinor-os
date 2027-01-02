/* DT-20 — une panne et un refus ne se disent jamais « dossier vide ». Un refus
   (403) n'a pas de « Réessayer » : recommencer ne donnerait rien. */
import { Button, EmptyState } from '../../ui'

export default function EtatErreur({ erreur, onReessayer }) {
  if (erreur?.response?.status === 403) {
    return (
      <EmptyState title="Vous n'avez pas le droit d'ouvrir ces documents"
        description="Demandez l'accès à votre responsable." />
    )
  }
  return (
    <EmptyState title="Chargement impossible"
      description="Les documents n'ont pas pu être lus. Rien n'est perdu : réessayez."
      action={<Button onClick={onReessayer}>Réessayer</Button>} />
  )
}
