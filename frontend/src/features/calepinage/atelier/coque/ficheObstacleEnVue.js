import { useEffect } from 'react'

/* M3 — au téléphone, toucher un obstacle sur la carte le choisit, mais sa fiche restait dans le panneau fermé (tiroir
   debout, panneau replié couché). L'outil de toit fait remonter la fiche dans sa zone défilante sans pouvoir ouvrir le
   panneau de la coque : la coque le fait. L'obstacle est « touché » quand l'outil (ré)écrit la fiche PENDANT un toucher de la
   carte (un toucher à côté ne l'écrit pas, un glissé n'est pas un toucher) : jamais sur un simple re-rendu. */
const AU_TELEPHONE = '(max-width: 639px), (orientation: landscape) and (max-height: 520px) and (max-width: 1023px)'
const SEUIL_GLISSE_PX = 10
const DELAI_ECRITURE_MS = 150 // l'outil choisit au toucher, parfois au clic de synthèse qui suit
const DELAI_OUVERTURE_MS = 350 // le tiroir a fini de monter

export function useFicheObstacleEnVue(corps, ouvrir) {
  useEffect(() => {
    if (typeof MutationObserver !== 'function') return undefined
    let geste = null
    const minuteurs = []
    const lacher = () => { geste?.veille.disconnect(); geste = null }
    const baisser = (e) => {
      lacher()
      const fiche = corps.current?.querySelector('#rp9-obs-edit')
      if (!fiche || !e.target?.closest?.('#rp9-map') || !window.matchMedia?.(AU_TELEPHONE).matches) return
      const g = { fiche, x: e.clientX, y: e.clientY, ecrite: false }
      g.veille = new MutationObserver(() => { g.ecrite = true })
      g.veille.observe(fiche, { attributes: true, childList: true, characterData: true, subtree: true })
      geste = g
    }
    const lever = (e) => {
      const g = geste
      if (!g) return
      if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > SEUIL_GLISSE_PX) { lacher(); return }
      minuteurs.push(window.setTimeout(() => {
        const ecrite = g.ecrite || g.veille.takeRecords().length > 0
        g.veille.disconnect()
        if (!ecrite || g.fiche.hidden) return
        ouvrir.current?.()
        minuteurs.push(window.setTimeout(() => {
          const zone = corps.current
          if (zone) zone.scrollTop += g.fiche.getBoundingClientRect().top - zone.getBoundingClientRect().top
        }, DELAI_OUVERTURE_MS))
      }, DELAI_ECRITURE_MS))
    }
    document.addEventListener('pointerdown', baisser, true)
    document.addEventListener('pointerup', lever, true)
    return () => {
      lacher()
      minuteurs.forEach((m) => window.clearTimeout(m))
      document.removeEventListener('pointerdown', baisser, true)
      document.removeEventListener('pointerup', lever, true)
    }
  }, [corps, ouvrir])
}
