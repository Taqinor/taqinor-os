import { Button, EmptyState } from '../../../ui'

/* RES-8 — une page de l'espace client qui n'a pas pu se charger : quoi faire, et le bouton
   pour le faire (sans lui, il fallait savoir recharger la page du téléphone). */
export default function EchecChargement({ title, quoi }) {
  return (
    <EmptyState
      title={title}
      description={`${quoi} Vérifiez votre connexion internet, puis réessayez.`}
      action={<Button variant="outline" onClick={() => window.location.reload()}>Réessayer</Button>}
    />
  )
}
