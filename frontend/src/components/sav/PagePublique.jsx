/* Pièces communes aux pages publiques du SAV (/suivi/:token, /e/:token). */
import { Button } from '../../ui'

export function LienInvalide() {
  return (
    <div role="alert" className="flex flex-col gap-2">
      <p className="text-lg font-semibold">Ce lien n&apos;est pas valide</p>
      <p>Redemandez le lien à TAQINOR.</p>
    </div>
  )
}

export function Panne({ onReessayer }) {
  return (
    <div className="flex flex-col gap-3">
      <p role="alert">
        La page n&apos;a pas pu se charger. Vérifiez votre connexion puis réessayez.
      </p>
      <Button type="button" onClick={onReessayer}>Réessayer</Button>
    </div>
  )
}
