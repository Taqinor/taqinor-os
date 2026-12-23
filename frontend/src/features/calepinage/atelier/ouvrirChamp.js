import { useEffect } from 'react'

/* ACAL397 — `?champ=<id>` : à l'arrivée sur un onglet, le panneau fait défiler
   jusqu'à l'élément d'`id` `champ` et lui donne le focus. Un `champ` sans
   élément n'ouvre que le panneau, sans erreur. Le panneau est chargé en
   différé : des essais brefs avant d'abandonner.
   ACAL2132 — un champ rangé dans une section dépliée à l'arrivée (« Décisions » sous « Réglages avancés ») n'existe
   qu'après le module différé de la section PUIS sa lecture serveur : plus d'une seconde sur une vraie pile. Les essais
   couvrent donc 10 s, et s'arrêtent dès que la personne agit (clic, touche) : le focus ne lui est jamais repris.
   ACAL2141 — plus de sondage (un essai toutes les 100 ms, retardé par une page chargée) : un observateur du DOM rend la
   case DÈS son montage, l'attente court 20 s d'horloge, et s'arrête toujours au premier geste. */
export const PARAM_CHAMP = 'champ'

const ATTENTE_MAX_MS = 20_000
/** R92-06 — le volet qui porte la case se déplie en animant sa hauteur (`animate-accordion-down`) : amenée pendant
    l'animation, la case restait sous le pli. On la ramène une fois le dépliage fini, tant qu'elle garde le focus. */
const DUREE_VOLET_MS = 400

/** L62A-G3-03 — un élément plus haut que la fenêtre (une section entière de réglages) se lit depuis son début : centré, il
    ouvrait l'écran au milieu de la section, des milliers de pixels sous son titre. Un champ court reste centré. */
function blocPour(el) {
  const haut = el?.getBoundingClientRect?.()?.height ?? 0
  const fenetre = globalThis.innerHeight || document.documentElement?.clientHeight || 0
  return fenetre > 0 && haut > fenetre ? 'start' : 'center'
}

/** UNE définition du défilement vers un élément (ACAL1714 : le rail s'en sert aussi pour amener son panneau en vue). */
export function amenerDansLaVue(el, block = blocPour(el)) {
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

/** Attend l'élément d'`id` donné : `surTrouve(el)` dès qu'il est dans le DOM, `surAbandon()` s'il n'y est pas au bout de
    l'attente ; un geste de la personne (clic, touche) arrête tout sans rien appeler. Rend la fonction d'arrêt. */
export function attendreElement(id, { surTrouve = null, surAbandon = null } = {}) {
  let observateur = null
  let minuteur = null
  const arreter = () => {
    observateur?.disconnect()
    clearTimeout(minuteur)
    document.removeEventListener('pointerdown', geste, true)
    document.removeEventListener('keydown', geste, true)
  }
  function geste(evenement) { if (evenement.isTrusted !== false) arreter() }
  const chercher = () => {
    const el = document.getElementById(id)
    if (el) { arreter(); surTrouve?.(el) }
    return Boolean(el)
  }
  if (chercher()) return arreter
  observateur = new MutationObserver(chercher)
  observateur.observe(document.body, { childList: true, subtree: true })
  minuteur = setTimeout(() => { arreter(); surAbandon?.() }, ATTENTE_MAX_MS)
  document.addEventListener('pointerdown', geste, true)
  document.addEventListener('keydown', geste, true)
  return arreter
}

export function useOuvrirChamp(champ, cleOnglet) {
  useEffect(() => {
    if (!champ) return undefined
    let apresVolet = null
    const arreter = attendreElement(champ, { surTrouve: (el) => {
      amenerDansLaVue(el)
      donnerLeFocus(el)
      apresVolet = window.setTimeout(() => { if (document.activeElement === el) amenerDansLaVue(el) }, DUREE_VOLET_MS)
    } })
    return () => { arreter(); window.clearTimeout(apresVolet) }
  }, [champ, cleOnglet])
}
