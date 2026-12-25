import { createContext, useContext } from 'react'
import { usePoseModifiee } from '../atelier/simulationFraiche'

/* UN-CHIFFRE-RESULTATS (rejeu 5, R5-3) — la pose à l'écran n'est pas l'enregistrée (le signal de l'en-tête,
   `usePoseModifiee`, aucune seconde détection) : chaque bloc de nombres servis le dit, une fois. Seul un écran qui
   pose `PoseEnregistree` l'affiche : l'étape Résultats le dit déjà elle-même. */
const Differe = createContext(false)

export function PoseEnregistree({ calepinageId, total = null, children }) {
  const modifiee = usePoseModifiee(calepinageId)
  return <Differe.Provider value={modifiee && total > 0}>{children}</Differe.Provider>
}

export default function MentionPoseEnregistree() {
  return useContext(Differe)
    ? <span className="block text-xs text-muted-foreground" data-zone="pose-enregistree">Chiffres de la pose enregistrée</span>
    : null
}
