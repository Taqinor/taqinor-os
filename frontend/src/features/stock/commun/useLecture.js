import { useCallback, useEffect, useRef, useState } from 'react'

/* Une lecture du serveur : `{ donnees, erreur, chargement, lueA, relire }`. `lire` doit être stable (useCallback ou
   fonction de `lectures`) ; `null` = rien à lire. Une relecture qui échoue garde les derniers chiffres ET l'erreur :
   l'écran dit alors que les chiffres sont ceux de `lueA`. La réponse d'une demande dépassée est ignorée. */
export default function useLecture(lire) {
  const [etat, setEtat] = useState({ de: null, donnees: null, erreur: null, lueA: null })
  const numero = useRef(0)
  const relire = useCallback(async () => {
    if (!lire) return null
    const mien = ++numero.current
    try {
      const donnees = await lire()
      if (mien === numero.current) setEtat({ de: lire, donnees, erreur: null, lueA: Date.now() })
      return donnees
    } catch (erreur) {
      if (mien === numero.current) setEtat((e) => (e.de === lire ? { ...e, erreur } : { de: lire, donnees: null, erreur, lueA: null }))
      return null
    }
  }, [lire])
  useEffect(() => {
    relire()
    return () => { numero.current += 1 }
  }, [relire])
  // Le réseau revient : une lecture en panne se refait seule.
  const enPanne = etat.de === lire && Boolean(etat.erreur) && !etat.erreur.response
  useEffect(() => {
    if (!enPanne) return undefined
    window.addEventListener('online', relire)
    return () => window.removeEventListener('online', relire)
  }, [enPanne, relire])
  const aJour = etat.de === lire
  return {
    donnees: aJour ? etat.donnees : null, erreur: aJour ? etat.erreur : null, lueA: aJour ? etat.lueA : null,
    chargement: Boolean(lire) && !aJour, relire,
  }
}
