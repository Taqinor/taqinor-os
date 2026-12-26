/* La fiche d'exemple de l'employé connecté, pour les écrans qui la proposent (accueil, file,
   carte du téléphone). `actif` = l'écran sait l'employé accordé et qu'il est Commercial ; faux,
   ou fonction éteinte : AUCUN appel. `fiche` : `undefined` tant que la route n'a pas répondu (ou
   si elle refuse), `null` sans fiche, sinon `{ lead, client, etape, nom, telephone, avis }`. */
import { useCallback, useEffect, useState } from 'react'
import { creerFicheExemple, lireFicheExemple, retirerFicheExemple } from './priseEnMainApi'
import useFonctionAllumee from './useFonctionAllumee'

export default function useFicheExemple(actif) {
  const allumee = useFonctionAllumee()
  const lit = Boolean(actif) && allumee
  const [fiche, setFiche] = useState(undefined)

  useEffect(() => {
    if (!lit) return undefined
    let vivant = true
    Promise.resolve()
      .then(lireFicheExemple)
      .then((d) => { if (vivant) setFiche(d?.fiche) })
      .catch(() => { if (vivant) setFiche(undefined) })
    return () => { vivant = false }
  }, [lit])

  const creer = useCallback(async () => {
    const d = await creerFicheExemple()
    setFiche(d.fiche)
    return d.fiche
  }, [])
  const retirer = useCallback(async () => {
    await retirerFicheExemple()
    setFiche(null)
  }, [])

  return { fiche: lit ? fiche : undefined, creer, retirer }
}
