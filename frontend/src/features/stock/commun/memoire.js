/* Ce qu'un écran garde sur cet appareil (clés d'envoi, brouillons). Stockage plein ou refusé (navigation privée) : rien
   n'est perdu à l'écran, seule la reprise après fermeture manque ; `false` le dit à qui veut en tenir compte. */
export function garder(cle, valeur) {
  try {
    if (valeur == null) localStorage.removeItem(cle)
    else localStorage.setItem(cle, JSON.stringify(valeur))
    return true
  } catch {
    return false
  }
}
export function relu(cle, defaut = null) {
  try { return JSON.parse(localStorage.getItem(cle)) ?? defaut } catch { return defaut }
}
