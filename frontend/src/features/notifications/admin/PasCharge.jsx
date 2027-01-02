import { Button } from '../../../ui'

/* Un bloc dont la lecture a échoué : jamais confondu avec un bloc vide. */
export default function PasCharge({ texte, reessayer }) {
  return (
    <p role="alert" className="flex flex-wrap items-center gap-3 text-sm">
      {texte}
      <Button type="button" variant="outline" className="min-h-11" onClick={reessayer}>Réessayer</Button>
    </p>
  )
}
