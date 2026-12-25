import { useLayoutEffect, useState } from 'react'

const PLUS = 12 // une ligne serrée (48 px) ne dépasse pas celle de la maquette (60 px)

/* « Ma journée » au téléphone : la forme de la maquette tant qu'elle tient ; sinon (`serre`, ou des noms d'articles longs
   qui passent à la ligne sous le pied) la forme serrée. Le pied collant (matériel manquant, bouton doré, onglets) tombe où il
   tombe. La place libre au-dessus de lui se partage entre les lignes (`--mj-aere`) : ni bande blanche quand tout tient,
   ni ligne coupée en deux par le pied quand il en reste. Rend le nombre de lignes encore sous le pied.
   `repere` : un élément DANS l'écran (la racine porte déjà la `ref` de « tirer pour actualiser »). */
const basDesLignes = (racine) => [...racine.querySelectorAll('.ch-journee__ligne')].map((l) => l.getBoundingClientRect().bottom)
const hautDuPied = (racine) => racine.querySelector('.ch-journee__zone-or')?.getBoundingClientRect().top

function ajuster(racine, defile, actif, serre) {
  racine.style.removeProperty('--mj-aere')
  if (!serre) racine.removeAttribute('data-serre')
  const limite = hautDuPied(racine)
  if (!actif || limite === undefined) return
  const mesurer = () => basDesLignes(racine).map((b) => b + defile)
  if (!serre) {
    if (Math.max(0, ...mesurer()) <= limite + 1) return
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

export default function useLignesEntieres(repere, actif, serre) {
  const [plusBas, setPlusBas] = useState(0)
  // Après chaque rendu : une donnée de plus change le nombre ou la hauteur des lignes.
  useLayoutEffect(() => {
    const racine = repere.current?.closest('.ch-journee')
    if (!racine) return undefined
    const zone = racine.closest('.layout-content')
    const compter = () => {
      const limite = hautDuPied(racine)
      setPlusBas(actif && limite !== undefined ? basDesLignes(racine).filter((b) => b > limite + 2).length : 0)
    }
    const tout = () => { ajuster(racine, zone?.scrollTop ?? 0, actif, serre); compter() }
    tout()
    if (!actif) return undefined
    let monte = true
    document.fonts?.ready?.then(() => { if (monte) tout() })
    zone?.addEventListener('scroll', compter, { passive: true })
    window.addEventListener('resize', tout)
    return () => { monte = false; zone?.removeEventListener('scroll', compter); window.removeEventListener('resize', tout) }
  })
  const descendre = () => {
    const zone = repere.current?.closest('.layout-content')
    zone?.scrollTo({ top: zone.scrollHeight, behavior: 'smooth' })
  }
  return { plusBas, descendre }
}
