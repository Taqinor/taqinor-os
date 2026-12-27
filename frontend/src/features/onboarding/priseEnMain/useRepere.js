/* Le repère d'un geste (`data-aide`) sur l'écran d'un dossier : tant que la personne s'exerce,
   seul un EXEMPLE le porte — on ne désigne jamais un vrai client pour s'exercer (A6-05, Z28).
   Tant que la réponse n'est pas lue, un vrai dossier n'en porte pas non plus. */
import useFonctionAllumee from './useFonctionAllumee'
import { phraseAConfirmer, useMoi } from './commun'
import { lirePriseEnMain } from './priseEnMainApi'

const eteinte = () => null

// La pose des repères, et ce qu’il reste à dire une fois les gestes faits : une seule lecture.
export function useRepereEtSuite() {
  const allumee = useFonctionAllumee()
  const moi = useMoi(allumee ? lirePriseEnMain : eteinte)
  const poser = (ancre, exemple) => (exemple || !allumee || moi === null || moi?.pret ? ancre : undefined)
  return [poser, phraseAConfirmer(moi)]
}

export default function useRepere() {
  return useRepereEtSuite()[0]
}
