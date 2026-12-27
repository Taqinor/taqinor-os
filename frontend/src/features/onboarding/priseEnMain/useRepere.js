/* Le repère d'un geste (`data-aide`) sur l'écran d'un dossier : tant que la personne s'exerce,
   seul un EXEMPLE le porte — on ne désigne jamais un vrai client pour s'exercer (A6-05, Z28).
   Tant que la réponse n'est pas lue, un vrai dossier n'en porte pas non plus. */
import useFonctionAllumee from './useFonctionAllumee'
import { useMoi } from './commun'
import { lirePriseEnMain } from './priseEnMainApi'

const eteinte = () => null

export default function useRepere() {
  const allumee = useFonctionAllumee()
  const moi = useMoi(allumee ? lirePriseEnMain : eteinte)
  return (ancre, exemple) => (exemple || !allumee || moi === null || moi?.pret ? ancre : undefined)
}
