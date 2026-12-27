/* La fiche d'exemple de l'employé connecté, pour les écrans qui la proposent (accueil, file,
   carte du téléphone). `actif` = l'écran a la réponse « moi » accordée (donc fonction allumée,
   cf. `usePriseEnMain` / `useModuleActif`) et l'employé n'est pas Technicien ; faux : AUCUN appel. `fiche` : `undefined` tant que la route n'a pas répondu (ou
   si elle refuse), `null` sans fiche, sinon `{ lead, client, etape, nom, telephone, avis }`. */
import { useCallback, useEffect, useState } from 'react'
import { creerFicheExemple, lireFicheExemple, retirerFicheExemple } from './priseEnMainApi'

// A2-09 — l'écran et la carte lisent chacun la fiche : un geste fait sur l'un se dit à l'autre.
const CHANGEE = 'pem:fiche-exemple'
// A4-03 — dit par « Mes préférences » : les boutons de la fiche ouverte doivent le reprendre.
export const NUMERO_ENREGISTRE = 'pem:numero-enregistre'
const annoncer = (fiche) => window.dispatchEvent(new CustomEvent(CHANGEE, { detail: fiche }))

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

  useEffect(() => {
    const suivre = (e) => setFiche(e.detail)
    window.addEventListener(CHANGEE, suivre)
    return () => window.removeEventListener(CHANGEE, suivre)
  }, [])

  const creer = useCallback(async () => {
    const d = await creerFicheExemple()
    setFiche(d.fiche)
    annoncer(d.fiche)
    return d.fiche
  }, [])
  const retirer = useCallback(async () => {
    await retirerFicheExemple()
    setFiche(null)
    annoncer(null)
  }, [])

  return { fiche: lit ? fiche : undefined, creer, retirer }
}
