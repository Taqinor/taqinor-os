import { useState } from 'react'
import { erreursDeReponse } from './valeursAvant'

/* Refus d'un formulaire de création, à dire sous son champ. */
export default function useRefusCreation() {
  const [refus, setRefus] = useState({})
  return {
    refus,
    effacer: () => setRefus({}),
    /** Vrai si le refus se dit sous un des `champs` à l'écran. */
    noter: (e, champs) => {
      const recus = erreursDeReponse(e)
      setRefus(recus)
      return champs.some((c) => recus[c])
    },
  }
}
