import { createElement, useCallback, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import FeuilleJournee from './ImpressionJournee'

/** `imprimer` pose la feuille sur `body`, imprime, puis la retire : l'écran reste intact, Ctrl+P aussi. */
export default function useImpressionJournee(donnees, contexte) {
  const [impression, setImpression] = useState(false)
  const imprimer = useCallback(() => {
    flushSync(() => setImpression(true))
    window.addEventListener('afterprint', () => setImpression(false), { once: true })
    window.print()
  }, [])
  const feuille = impression && donnees
    ? createPortal(createElement(FeuilleJournee, { donnees, contexte }), document.body) : null
  return { imprimer, feuille }
}
