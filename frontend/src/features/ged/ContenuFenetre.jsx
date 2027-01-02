/* DT-48, ACC-2 — fermer une fenêtre rend la main au bouton qui l'a ouverte.
   Radix ne le fait que pour un `DialogTrigger` ; nos fenêtres s'ouvrent depuis
   un état, et le curseur repartait en haut de la page. */
import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { DialogContent } from '../../ui'

/** Le bouton en cause ; pour un geste de menu, celui qui a ouvert le menu. */
function ouvreur() {
  const actif = document.activeElement
  const menu = actif?.closest('[role="menu"]')
  return menu ? document.getElementById(menu.getAttribute('aria-labelledby')) : actif
}

// Monté avec la fenêtre : lu avant qu'un champ n'y prenne le curseur.
function Retenir({ noter }) {
  const [element] = useState(ouvreur)
  useLayoutEffect(() => noter(element), [noter, element])
  return null
}

export default function ContenuFenetre({ children, ...props }) {
  const ouvert = useRef(null)
  const noter = useCallback((element) => { ouvert.current = element }, [])
  const rendre = (e) => {
    if (!ouvert.current?.isConnected || ouvert.current === document.body) return
    e.preventDefault()
    ouvert.current.focus()
  }
  return <DialogContent onCloseAutoFocus={rendre} {...props}>{children}<Retenir noter={noter} /></DialogContent>
}
