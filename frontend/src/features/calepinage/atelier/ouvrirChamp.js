import { useEffect } from 'react'

/* ACAL397 — `?champ=<id>` : à l'arrivée sur un onglet, le panneau fait défiler
   jusqu'à l'élément d'`id` `champ` et lui donne le focus. Un `champ` sans
   élément n'ouvre que le panneau, sans erreur. Le panneau est chargé en
   différé : des essais brefs avant d'abandonner.
   ACAL2132 — un champ rangé dans une section dépliée à l'arrivée (« Décisions » sous « Réglages avancés ») n'existe
   qu'après le module différé de la section PUIS sa lecture serveur : plus d'une seconde sur une vraie pile. Les essais
   couvrent donc 10 s, et s'arrêtent dès que la personne agit (clic, touche) : le focus ne lui est jamais repris. */
export const PARAM_CHAMP = 'champ'

const ESSAIS = 100
const DELAI_MS = 100

/** UNE définition du défilement vers un élément (ACAL1714 : le rail s'en sert aussi pour amener son panneau en vue). */
export function amenerDansLaVue(el, block = 'center') {
  el?.scrollIntoView?.({ block })
}

/** R48-3 — le focus posé par « Régler » se VOIT : après un clic de souris, `:focus-visible` ne s'applique pas à une case
    focalisée par le code. La marque (anneau : `50-coque-atelier.css`) tombe dès que le focus s'en va. */
function donnerLeFocus(el) {
  el.focus?.()
  if (document.activeElement !== el) return
  el.dataset.champVise = ''
  el.addEventListener('blur', () => { delete el.dataset.champVise }, { once: true })
}

export function useOuvrirChamp(champ, cleOnglet) {
  useEffect(() => {
    if (!champ) return undefined
    let essai = 0
    let minuteur = null
    const geste = (evenement) => { if (evenement.isTrusted !== false) abandonner() }
    const abandonner = () => {
      clearTimeout(minuteur)
      document.removeEventListener('pointerdown', geste, true)
      document.removeEventListener('keydown', geste, true)
    }
    const chercher = () => {
      const el = document.getElementById(champ)
      if (el) {
        abandonner()
        amenerDansLaVue(el)
        donnerLeFocus(el)
        return
      }
      essai += 1
      if (essai < ESSAIS) minuteur = setTimeout(chercher, DELAI_MS)
      else abandonner()
    }
    document.addEventListener('pointerdown', geste, true)
    document.addEventListener('keydown', geste, true)
    chercher()
    return abandonner
  }, [champ, cleOnglet])
}
