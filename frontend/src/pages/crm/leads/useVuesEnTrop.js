/* Mesure la rangée des vues et dit lesquelles passent dans « Autres listes »
   (règle : `vuesEnTrop`, vuesLeads.js). */
import { useLayoutEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { vuesEnTrop } from './vuesLeads'

// Ce que la rangée pose côte à côte ; `data-vue-cle` = peut en sortir.
const PIECES = '.lp-rangee-vues > button, .lvp-trigger, .lp-pipeline-total, .fb-bar > button, .vs-group'
const ECART = 6
const MARGE = 4

function mesurer(barre) {
  const vues = [...barre.querySelectorAll(PIECES)]
    .filter((el) => el.offsetWidth)
    .map((el) => {
      const cle = el.dataset.vueCle
      return {
        cle,
        largeur: el.offsetWidth,
        fixe: !cle || cle === 'a_traiter' || el.getAttribute('aria-pressed') === 'true',
      }
    })
  return [...vuesEnTrop(vues, barre.clientWidth - MARGE, ECART)].join(' ')
}

export default function useVuesEnTrop() {
  const [barre, setBarre] = useState(null)
  const [cles, setCles] = useState('')
  // Relue quand le contenu change (libellés, nombres, vue active) et quand la
  // place change (fenêtre, menu latéral, police chargée).
  useLayoutEffect(() => {
    if (!barre || typeof ResizeObserver === 'undefined') return undefined
    // Appliqué avant l'affichage : sinon la rangée passait sur deux lignes le
    // temps d'une image, et la liste sautait de 48 px à la fin de la lecture.
    const relire = () => { const suivantes = mesurer(barre); flushSync(() => setCles(suivantes)) }
    const taille = new ResizeObserver(relire)
    const contenu = new MutationObserver(relire)
    taille.observe(barre)
    contenu.observe(barre, {
      subtree: true, childList: true, characterData: true, attributeFilter: ['aria-pressed'],
    })
    document.fonts?.ready.then(relire)
    return () => { taille.disconnect(); contenu.disconnect() }
  }, [barre])
  return { refBarre: setBarre, enTrop: new Set(cles ? cles.split(' ') : []) }
}
