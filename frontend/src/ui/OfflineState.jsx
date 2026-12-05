import { useEffect, useState } from 'react'
import { WifiOff } from 'lucide-react'
import { cn } from '../lib/cn'
import {
  sondeReseau, lireEtatReseau, publierEtatReseau, abonnerEtatReseau,
} from '../lib/sondeReseau'

/**
 * Hook : statut en ligne / hors ligne. AVIS71 — `navigator.onLine` et
 * l'événement `offline` ne sont qu'un INDICE (iOS ment) : on ne passe « hors
 * ligne » qu'après l'échec d'une vraie requête (`sonde`).
 */
export function useOnlineStatus({ sonde = sondeReseau } = {}) {
  const [online, setOnline] = useState(lireEtatReseau)
  useEffect(() => {
    const desabonner = abonnerEtatReseau(setOnline)
    const verifier = () => Promise.resolve(sonde())
      .then((ok) => publierEtatReseau(ok))
      .catch(() => undefined)
    if (typeof navigator !== 'undefined' && navigator.onLine === false) verifier()
    window.addEventListener('online', verifier)
    window.addEventListener('offline', verifier)
    return () => {
      desabonner()
      window.removeEventListener('online', verifier)
      window.removeEventListener('offline', verifier)
    }
  }, [sonde])
  return online
}

/* G30 — Bannière hors-ligne discrète (au lieu d'une page d'erreur navigateur).
   Ne s'affiche que lorsque la connexion est VRAIMENT perdue (requête ratée). */
export function OfflineBanner({ className, sonde }) {
  const online = useOnlineStatus(sonde ? { sonde } : undefined)
  if (online) return null
  return (
    <div
      role="status"
      className={cn(
        'flex items-center justify-center gap-2 bg-warning px-3 py-1.5 text-sm font-medium text-warning-foreground',
        className,
      )}
    >
      <WifiOff className="size-4" aria-hidden="true" />
      Hors ligne — les changements seront synchronisés au retour de la connexion.
    </div>
  )
}

export default OfflineBanner
