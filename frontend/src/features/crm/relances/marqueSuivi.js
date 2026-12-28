import { createContext } from 'react'

/* SE13 — ce que la disposition dit à une ligne de la file : laquelle est marquée, si le panneau
   « Prochaine action » est à l'écran, et l'appel qu'il demande à la ligne d'ouvrir. */
export const MarqueSuivi = createContext(null)

export const LIGNE = '[data-testid="relance-etape-row"]'

// Les panneaux ouverts sous une ligne portent la même accroche : ils ne comptent pas.
export const lignesDuCadre = (cadre) => [...cadre.querySelectorAll(LIGNE)]
  .filter((el) => !el.closest('[data-dessous]'))
