import { Link } from 'react-router-dom'
import { Button, Card } from '../../ui'
import { formatDateTime } from '../../lib/format'

/** TR-71 — ce qu'ouvre l'alerte « nouvel appareil » (`?alerte=<séance>`) : c'était moi, ou pas. */
export default function AlerteAppareil({ appareil, occupe, onMoi, onPasMoi }) {
  let corps
  if (!appareil) {
    corps = (
      <>
        <p className="text-sm">Cet appareil est déjà déconnecté. Si ce n&apos;était pas vous, changez votre mot de passe.</p>
        <div><Button asChild variant="outline" className="min-h-11"><Link to="/mon-compte">Changer mon mot de passe</Link></Button></div>
      </>
    )
  } else if (appareil.is_current) {
    corps = <p className="text-sm">C&apos;est l&apos;appareil que vous utilisez en ce moment. Vous n&apos;avez rien à faire.</p>
  } else {
    corps = (
      <>
        <p className="text-sm">
          <strong>{appareil.appareil}</strong>, le {formatDateTime(appareil.created_at)}. Était-ce vous ?
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="destructive" className="min-h-11" loading={occupe} disabled={occupe} onClick={onPasMoi}>Ce n&apos;était pas moi</Button>
          <Button variant="outline" className="min-h-11" disabled={occupe} onClick={onMoi}>C&apos;était moi</Button>
        </div>
        <p className="text-sm text-muted-foreground">
          « Ce n&apos;était pas moi » ferme tous vos autres appareils, puis vous fait choisir un nouveau mot de passe.
        </p>
      </>
    )
  }
  return (
    <Card role="region" aria-label="Nouvelle connexion" className="flex flex-col gap-3 border-2 border-warning p-4">
      <h2 className="text-base font-semibold">Nouvelle connexion à votre compte</h2>
      {corps}
    </Card>
  )
}
