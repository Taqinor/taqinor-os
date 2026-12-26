/* La réponse « moi » pour les écrans du terrain : null tant qu'il n'y a rien à
   montrer (non accordé, fonction éteinte). Sans réseau, la dernière copie. */
import useFonctionAllumee from '../../onboarding/priseEnMain/useFonctionAllumee'
import usePriseEnMain from '../../onboarding/priseEnMain/usePriseEnMain'
import { lirePriseEnMain } from '../../onboarding/priseEnMain/priseEnMainApi'

export default function useAideTerrain() {
  return usePriseEnMain(useFonctionAllumee() ? lirePriseEnMain : null)
}
