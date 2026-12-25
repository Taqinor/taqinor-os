import { useEffect, useState } from 'react'
import { WifiOff } from 'lucide-react'
import { Button } from '../ui/Button'
import { sondeReseau } from '../lib/sondeReseau'

/* Tour 4 (T4-J1) — un écran jamais ouvert sur ce téléphone, demandé sans réseau : son code
   n'est pas là. On le dit, l'application reste ouverte (en-tête, retour) et l'écran se
   charge au retour du réseau. Jamais de rechargement sans réponse du réseau : il
   laisserait la page d'erreur du navigateur à la place de l'application. */
export default function EcranHorsLigne({ recharger = () => window.location.reload() }) {
  const [etat, setEtat] = useState(null) // null | 'essai' | 'echec'
  const reessayer = async () => {
    setEtat('essai')
    if (await sondeReseau()) recharger()
    else setEtat('echec')
  }
  // Rouvert alors que le réseau est déjà revenu : aucun événement ne viendra, on essaie tout de suite.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- un seul essai, au montage
    if (navigator.onLine !== false) reessayer()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- un seul essai, au montage
  }, [])
  useEffect(() => {
    window.addEventListener('online', reessayer)
    return () => window.removeEventListener('online', reessayer)
  })
  return (
    <div role="alert" className="ui-root page flex flex-col items-center justify-center gap-3 px-4 py-16 text-center">
      <WifiOff className="size-8 text-muted-foreground" aria-hidden="true" />
      <h2 className="font-display text-lg font-semibold">Hors ligne</h2>
      <p className="max-w-sm text-sm text-muted-foreground">
        Cet écran n’a pas encore été ouvert sur ce téléphone : il se chargera au retour du réseau.
        Vos saisies restent gardées.
      </p>
      {etat === 'echec' && <p role="status" className="text-sm font-medium">Toujours pas de réseau.</p>}
      <div className="mt-1 flex flex-wrap justify-center gap-2">
        <Button className="min-h-11" onClick={() => window.history.back()}>Revenir</Button>
        <Button className="min-h-11" variant="outline" onClick={reessayer} disabled={etat === 'essai'}>
          {etat === 'essai' ? 'Essai…' : 'Réessayer'}
        </Button>
      </div>
    </div>
  )
}
