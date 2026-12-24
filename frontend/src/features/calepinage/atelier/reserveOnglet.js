import { createContext } from 'react'

/* ACAL437 — LA HAUTEUR RÉSERVÉE SOUS LE SQUELETTE D'UN ONGLET LOURD (repli de chargement du code, puis lecture du
   panneau) : ce qui suit ne remonte pas avant l'arrivée du contenu. Contenu, état vide ou erreur ne réservent rien. Valeurs prises sur les rendus relevés à l'écran (px) :
   Production 1 103 à 2 520, Pertes 2 671, Schéma 1 391, Dossiers 144 — sous le squelette lui-même (192). Un onglet
   absent d'ici ne réserve rien. */
const HAUTEURS = { production: 1100, pertes: 2600, schema: 1390, dossiers: 192 }

export function styleReserve(cle) {
  return HAUTEURS[cle] ? { minHeight: `${HAUTEURS[cle]}px` } : undefined
}

/** La hauteur à réserver par le squelette du panneau ouvert dans le rail (`null` hors rail ou sans réserve). */
export const ReserveOngletContext = createContext(null)
