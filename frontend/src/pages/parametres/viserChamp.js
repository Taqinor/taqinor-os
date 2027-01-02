// Place le curseur sur un champ de la section qu'on vient d'ouvrir. Le champ
// peut arriver après une lecture serveur : on l'attend, sans dépasser `delai`.
// Renvoie la fonction qui abandonne l'attente.
export default function viserChamp(selecteur, delai = 5000) {
  const viser = () => {
    const champ = document.querySelector(selecteur)
    if (!champ) return false
    // Un champ rangé dans un bloc replié : le bloc s'ouvre d'abord.
    const replie = champ.closest('details:not([open])')
    if (replie) replie.open = true
    champ.scrollIntoView?.({ block: 'center' })
    champ.focus()
    // Lecture seule : un champ inerte ne prend pas le curseur, son bloc oui.
    if (document.activeElement !== champ && champ.parentElement) {
      champ.parentElement.tabIndex = -1
      champ.parentElement.focus({ preventScroll: true })
    }
    return true
  }
  if (viser()) return undefined
  const guetteur = new MutationObserver(() => { if (viser()) arreter() })
  const minuterie = setTimeout(() => arreter(), delai)
  function arreter() {
    guetteur.disconnect()
    clearTimeout(minuterie)
  }
  guetteur.observe(document.body, { childList: true, subtree: true })
  return arreter
}
