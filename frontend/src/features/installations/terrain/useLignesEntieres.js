import { useCallback, useLayoutEffect, useState } from 'react'

const PLUS = 12 // une ligne serrée (48 px) ne dépasse pas celle de la maquette (60 px)

/* « Ma journée » au téléphone : la forme de la maquette tant qu'elle tient ; sinon (`serre`, ou des noms d'articles longs
   qui passent à la ligne sous le pied) la forme serrée. Le pied collant (matériel manquant, bouton doré, onglets) tombe où il
   tombe. La place libre au-dessus de lui se partage entre les lignes (`--mj-aere`) : ni bande blanche quand tout tient,
   ni ligne coupée en deux par le pied quand il en reste. Rend le nombre de lignes encore sous le pied.
   `repere` : un élément DANS l'écran (la racine porte déjà la `ref` de « tirer pour actualiser »). */
export default function useLignesEntieres(repere, actif, serre) {
  const [plusBas, setPlusBas] = useState(0)
  const lireEcran = useCallback(() => repere.current?.closest('.ch-journee'), [repere])
  const zoneQuiDefile = () => repere.current?.closest('.layout-content')
  const compter = useCallback(() => {
    const racine = lireEcran()
    const pied = racine?.querySelector('.ch-journee__zone-or')
    const limite = pied?.getBoundingClientRect().top ?? Infinity
    setPlusBas(actif && pied ? [...racine.querySelectorAll('.ch-journee__ligne')]
      .filter((l) => l.getBoundingClientRect().bottom > limite + 2).length : 0)
  }, [actif, lireEcran])
  const ajuster = useCallback(() => {
    const racine = lireEcran()
    if (!racine) return
    racine.style.removeProperty('--mj-aere')
    if (!serre) racine.removeAttribute('data-serre')
    const pied = racine.querySelector('.ch-journee__zone-or')
    if (actif && pied) {
      const defile = zoneQuiDefile()?.scrollTop ?? 0
      const limite = pied.getBoundingClientRect().top
      const mesurer = () => [...racine.querySelectorAll('.ch-journee__ligne')].map((l) => l.getBoundingClientRect().bottom + defile)
      if (!serre) {
        if (Math.max(0, ...mesurer()) <= limite + 1) { compter(); return }
        racine.setAttribute('data-serre', 'true')
      }
      const ecart = Number.parseFloat(getComputedStyle(racine).rowGap) || 0
      const bas = mesurer()
      const entieres = bas.filter((b) => b <= limite + 1)
      // Tout tient : l'écart ordinaire reste avant le pied ; sinon la ligne suivante commence sous lui.
      const libre = limite - Math.max(0, ...entieres) - (entieres.length === bas.length ? ecart : 0)
      const plus = entieres.length ? Math.min(PLUS, Math.floor((libre / entieres.length) * 10) / 10) : 0
      if (plus > 0) racine.style.setProperty('--mj-aere', `${plus}px`)
    }
    compter()
  }, [actif, compter, lireEcran, serre])
  // Après chaque rendu : une donnée de plus change le nombre ou la hauteur des lignes.
  useLayoutEffect(ajuster)
  useLayoutEffect(() => {
    const zone = zoneQuiDefile()
    if (!actif || !zone) return undefined
    zone.addEventListener('scroll', compter, { passive: true })
    window.addEventListener('resize', ajuster)
    document.fonts?.ready?.then(ajuster)
    return () => { zone.removeEventListener('scroll', compter); window.removeEventListener('resize', ajuster) }
  })
  const descendre = () => {
    const zone = zoneQuiDefile()
    zone?.scrollTo({ top: zone.scrollHeight, behavior: 'smooth' })
  }
  return { plusBas, descendre }
}
