import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'

/** Vrai pendant l'impression. Le navigateur fige la page au retour de `beforeprint` :
    le rendu complet doit donc être terminé à cet instant (`flushSync`). */
export default function useImpression() {
  const [enImpression, setEnImpression] = useState(false)
  useEffect(() => {
    const avant = () => flushSync(() => setEnImpression(true))
    const apres = () => setEnImpression(false)
    window.addEventListener('beforeprint', avant)
    window.addEventListener('afterprint', apres)
    return () => {
      window.removeEventListener('beforeprint', avant)
      window.removeEventListener('afterprint', apres)
    }
  }, [])
  return enImpression
}
