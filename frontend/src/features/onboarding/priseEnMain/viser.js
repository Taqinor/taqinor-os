/* B04 — un bouton « Le faire maintenant » ou « Y aller » a toujours un effet. Si le repère du
   geste (`data-aide`) est à l'écran, on le montre et on y pose le focus ; si l'on est déjà sur
   son écran sans repère, on le dit ; sinon le lien navigue. */
import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { chemin } from './commun'

const CACHE = '[hidden], [aria-hidden="true"], [inert]'
const SAISISSABLE = 'a[href], button, input, select, textarea, [tabindex]'

export const cibleDe = (geste) => [...document.querySelectorAll(`[data-aide="${geste.ancre}"]`)]
  .find((n) => !n.closest(CACHE)) ?? null

export function designer(cible) {
  // Un bouton éteint ne prend pas le focus : on montre ce qui l'entoure.
  const vise = cible.matches(':disabled') ? cible.parentElement : cible
  if (!vise.matches(SAISISSABLE)) vise.setAttribute('tabindex', '-1')
  vise.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
  vise.focus({ preventScroll: true })
  vise.style.outline = '3px solid #c99a2b'
  vise.style.outlineOffset = '3px'
  setTimeout(() => { vise.style.outline = ''; vise.style.outlineOffset = '' }, 6000)
}

/* `viser(geste, clic, fermer)` : `fermer` ferme ce qui recouvre l'écran avant de montrer.
   `absent` : le geste dont le repère manque sur l'écran où l'on est (null sinon). */
export function useViser() {
  const { pathname } = useLocation()
  const [manque, setManque] = useState(null)
  const viser = (geste, clic, fermer) => {
    const cible = cibleDe(geste)
    if (!cible && chemin(geste) !== pathname) { fermer?.(); return }
    clic.preventDefault()
    setManque(cible ? null : { geste, pathname })
    if (!cible) return
    if (!fermer) { designer(cible); return }
    fermer()
    setTimeout(() => designer(cible), 0) // la fermeture rend d'abord le focus à son bouton
  }
  return { absent: manque?.pathname === pathname ? manque.geste : null, viser }
}
