/* Rejeu 31 (4) — l'emplacement pleine largeur de « Le devis portera » dans la carte « Prêt à envoyer ? » : la carte le
   pose sous ses contrôles et le partage à son `pied` ; l'aperçu (monté dans le pied, à côté du bouton) s'y rend.
   Aucun emplacement (aperçu monté ailleurs) : l'aperçu reste où il est monté. */
import { createContext } from 'react'

export const EmplacementApercuDevis = createContext(null)
