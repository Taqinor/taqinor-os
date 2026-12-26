/* La fiche d'exemple de l'employé connecté, pour les écrans qui la proposent (accueil, file,
   carte du téléphone). `actif` = l'écran a la réponse « moi » accordée (donc fonction allumée,
   cf. `usePriseEnMain` / `useModuleActif`) et l'employé n'est pas Technicien ; faux : AUCUN appel. `fiche` : `undefined` tant que la route n'a pas répondu (ou
   si elle refuse), `null` sans fiche, sinon `{ lead, client, etape, nom, telephone, avis }`. */
import { useCallback, useEffect, useState } from 'react'
import { creerFicheExemple, lireFicheExemple, retirerFicheExemple } from './priseEnMainApi'

export default function useFicheExemple(actif) {
  const lit = Boolean(actif)
  const [fiche, setFiche] = useState(undefined)

  useEffect(() => {
    if (!lit) return undefined
    let vivant = true
    Promise.resolve()
      .then(() => lireFicheExemple())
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
