// Place le curseur sur un champ de la section qu'on vient d'ouvrir. Le champ
// peut arriver après une lecture serveur : on l'attend, sans dépasser `delai`.
// Renvoie la fonction qui abandonne l'attente.
export default function viserChamp(selecteur, delai = 5000) {
  const viser = () => {
    const champ = document.querySelector(selecteur)
    if (!champ) return false
    champ.scrollIntoView?.({ block: 'center' })
    champ.focus()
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
