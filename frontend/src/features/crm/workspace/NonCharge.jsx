import { Button } from '../../../ui'

/* Une lecture ratée se dit : ce qui n'a pas été lu est nommé, avec le geste
   pour le relire. Jamais un « 0 » ni une liste vide à la place. */
export default function NonCharge({ quoi, onReessayer }) {
  return (
    <div className="gen-hint" role="status">
      <span>Non chargé : {quoi}. </span>
      <Button type="button" size="sm" variant="outline" onClick={onReessayer}>Réessayer</Button>
    </div>
  )
}
