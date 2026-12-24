import { createContext } from 'react'

/** ACAL437 — la hauteur que le squelette du panneau ouvert dans le rail réserve pendant le chargement, lue à une seule
    source : `hauteurMin` de `onglets.js` (`null` hors rail ou sans réserve). Une erreur ou un état vide n'en lit rien. */
export const ReserveOngletContext = createContext(null)
