import { useEffect, useState } from 'react'
import { lirePriseEnMain } from './priseEnMainApi'

/* La prise en main de l'employé connecté, ou `null` tant qu'il n'y a rien à montrer :
   chargement, erreur (route absente), compte non accordé ou interrupteur éteint.
   `lire` est remplaçable (tests, page de preuve) et doit être stable. */
export default function usePriseEnMain(lire = lirePriseEnMain) {
  const [donnees, setDonnees] = useState(null)
  useEffect(() => {
    let vivant = true
    Promise.resolve()
      .then(lire)
      .then((d) => { if (vivant) setDonnees(d?.accorde && d.paliers?.length ? d : null) })
      .catch(() => { if (vivant) setDonnees(null) })
    return () => { vivant = false }
  }, [lire])
  return donnees
}
