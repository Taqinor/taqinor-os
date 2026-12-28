import { createContext } from 'react'

/* SE13 — ce qu'une ligne de la file dit à la disposition : qu'elle est ouverte (le doré s'éteint
   ailleurs), et comment « Prochaine action » lui demande son appel. `null` hors disposition. */
export const MarqueSuivi = createContext(null)

export const LIGNE = '[data-testid="relance-etape-row"]'

// Les panneaux ouverts sous une ligne portent la même accroche : ils ne comptent pas.
export const lignesDuCadre = (cadre) => [...cadre.querySelectorAll(LIGNE)]
  .filter((el) => !el.closest('[data-dessous]'))
