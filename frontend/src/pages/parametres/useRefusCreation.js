import { useState } from 'react'
import { erreursDeReponse } from './valeursAvant'
import useDirtyGuard from '../../ui/useDirtyGuard'

/* Refus d'un formulaire de création, à dire sous son champ. `saisie` : le texte
   en cours, pour prévenir avant de quitter. */
export default function useRefusCreation(saisie = '') {
  useDirtyGuard(Boolean(saisie.trim()))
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
