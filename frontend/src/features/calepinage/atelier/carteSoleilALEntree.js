import { useEffect } from 'react'
import { gestes } from './coque/etapes/panneaux/constructeur'

/* ACAL1981 / ACAL1984 — l'étape Panneaux montre l'ensoleillement de chaque panneau (maquette Panneaux) : la carte d'accès
   solaire est allumée à l'ENTRÉE de l'étape et éteinte à sa sortie (l'Électrique teint par chaîne, ACAL1621). Une seule
   définition, montée par l'écran guidé (`EtapePanneaux`) et par la coque en Expert, qui ne monte aucun écran d'étape : sans
   elle, après un rechargement en Expert, aucun panneau ne portait sa teinte (verre nu, sombre). Seule l'entrée allume :
   éteinte par l'utilisateur pendant l'étape, la carte le reste. Rien n'est enregistré (geste d'affichage). */

/** La bascule `#rp9-heatmap-toggle` (posée par le constructeur, tenue par `shadingUi.ts`) est-elle pressée ? */
export const carteSoleilAllumee = () => document.getElementById('rp9-heatmap-toggle')?.getAttribute('aria-pressed') === 'true'

/** `actif` vrai : la carte est allumée (si elle ne l'est pas déjà) ; `actif` repassé à faux ou démontage : éteinte si
    cette entrée l'avait allumée et qu'elle l'est encore. `rafraichir` (facultatif) relit l'écran tout de suite. */
export function useCarteSoleilALEntree(actif, rafraichir = null) {
  useEffect(() => {
    if (!actif || carteSoleilAllumee()) return undefined
    // Lot 90 (B60) — l'étape peut s'afficher avant que le constructeur n'écoute sa bascule : le geste se perdait, et la légende
    // restait éteinte une ouverture sur deux. Il est rejoué jusqu'à ce qu'elle réponde, puis plus jamais.
    const allumer = () => { gestes.carteSoleil(); rafraichir?.(); return carteSoleilAllumee() }
    const essai = allumer() ? null : setInterval(() => { if (carteSoleilAllumee() || allumer()) clearInterval(essai) }, 300)
    return () => { clearInterval(essai); if (carteSoleilAllumee()) gestes.carteSoleil() }
  }, [actif, rafraichir])
}
