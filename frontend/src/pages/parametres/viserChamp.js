// Place le curseur sur un champ de la section qu'on vient d'ouvrir. Le champ
// peut arriver après une lecture serveur : on l'attend, sans dépasser `delai`.
// Pendant ce temps, une liste qui se charge au-dessus le pousse hors de l'écran :
// on l'y ramène, jusqu'au premier geste de la personne.
// Renvoie la fonction qui abandonne.
const GESTES = ['wheel', 'touchstart', 'pointerdown', 'keydown']

export default function viserChamp(selecteur, delai = 5000) {
  let vise = null
  let hauteur = 0
  const hautDe = (champ) => champ.getBoundingClientRect().top
  const montrer = () => {
    vise.scrollIntoView?.({ block: 'center' })
    hauteur = hautDe(vise)
  }
  const viser = () => {
    const champ = document.querySelector(selecteur)
    if (!champ) return
    vise = champ
    // Un champ rangé dans des blocs repliés : ils s'ouvrent tous d'abord.
    for (let replie; (replie = champ.closest('details:not([open])'));) replie.open = true
    montrer()
    champ.focus()
    // Lecture seule : un champ inerte ne prend pas le curseur, son bloc oui.
    if (document.activeElement !== champ && champ.parentElement) {
      champ.parentElement.tabIndex = -1
      champ.parentElement.focus({ preventScroll: true })
    }
  }
  const suivre = () => {
    // Redessiné entre-temps : l'ancien champ n'est plus dans la page.
    if (!vise?.isConnected) viser()
    else if (Math.abs(hautDe(vise) - hauteur) > 1) montrer()
  }
  const guetteur = new MutationObserver(suivre)
  const minuterie = setTimeout(() => arreter(), delai)
  function arreter() {
    guetteur.disconnect()
    clearTimeout(minuterie)
    GESTES.forEach(g => window.removeEventListener(g, arreter, true))
  }
  GESTES.forEach(g => window.addEventListener(g, arreter, true))
  viser()
  guetteur.observe(document.body, { childList: true, subtree: true, characterData: true })
  return arreter
}
