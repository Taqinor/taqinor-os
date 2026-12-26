/* La réponse « moi » pour les écrans du terrain : null tant qu'il n'y a rien à
   montrer (non accordé, fonction éteinte). Sans réseau, la dernière copie. */
import { useMemo } from 'react'
import useFonctionAllumee from '../../onboarding/priseEnMain/useFonctionAllumee'
import usePriseEnMain from '../../onboarding/priseEnMain/usePriseEnMain'
import { lirePriseEnMain } from '../../onboarding/priseEnMain/priseEnMainApi'

// `version` change : la réponse se relit (un geste vient d'être fait sur l'écran).
// `ecran` : le geste que prouve l'ouverture de l'écran (K6).
export default function useAideTerrain(version = 0, ecran = null) {
  const lire = useMemo(() => (version < 0 ? null : () => lirePriseEnMain()), [version])
  return usePriseEnMain(useFonctionAllumee() ? lire : null, ecran)
}
