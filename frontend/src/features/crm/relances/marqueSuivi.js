import { createContext } from 'react'
import { formatPhoneMA } from '../../../lib/format'

// Un numéro marocain à indicatif se lit comme on le compose (« 06 … ») ; `tel:` garde le numéro servi.
export const numeroLisible = (numero) => formatPhoneMA(String(numero).replace(/^\s*(\+|00)?212[\s-]*0?/, '0'))

/* SE13 — ce qu'une ligne de la file dit à la disposition : qu'elle est ouverte (le doré s'éteint
   ailleurs), et comment « Prochaine action » lui demande son appel. `null` hors disposition. */
export const MarqueSuivi = createContext(null)

/* L5S-212 — vrai là où aucun bouton n'est doré : appel en cours, ou doré tenu par un autre panneau. */
export const SansDore = createContext(false)

/* L5S-212 — vrai dans la file : un choix pris (`BoutonChoix`) ne s'y marque pas en doré. */
export const ChoixSobres = createContext(false)

export const LIGNE = '[data-testid="relance-etape-row"]'

// Les panneaux ouverts sous une ligne portent la même accroche : ils ne comptent pas.
export const lignesDuCadre = (cadre) => [...cadre.querySelectorAll(LIGNE)]
  .filter((el) => !el.closest('[data-dessous]'))

/* Vrai dans une pièce repliée : son bouton dit déjà le titre, la pièce ne l'affiche pas une seconde fois. */
export const PieceRepliee = createContext(false)

/* L5S-145 — le temps, en ms, que met une ligne faite à se replier. */
export const DUREE_REPLI = 200
