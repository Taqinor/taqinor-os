// Aide de test partagée : tailles de texte réellement écrites à l'écran.
// La classe la plus proche de chaque texte fait foi.
const PX = { 'text-xs': 12, 'text-sm': 14, 'text-base': 16, 'text-lg': 18, 'text-xl': 20, 'text-2xl': 24 }
export function tailles(racine) {
  const lire = (el) => {
    const classes = (el.getAttribute('class') || '').split(' ')
    const forcee = classes.map((c) => c.match(/^!text-\[(\d+)px\]$/)).find(Boolean)
    if (forcee) return Number(forcee[1])
    const ecrite = classes.map((c) => c.match(/^text-\[(\d+)px\]$/)).find(Boolean)
    return ecrite ? Number(ecrite[1]) : PX[classes.find((c) => PX[c])]
  }
  const vues = new Set()
  for (const el of racine.querySelectorAll('*')) {
    if (el.tagName !== 'INPUT' && ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue
    let ici = el
    while (ici && !lire(ici)) ici = ici.parentElement
    vues.add(ici ? lire(ici) : 16)
  }
  return [...vues].sort((a, b) => a - b)
}
