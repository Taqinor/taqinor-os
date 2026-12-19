import { useSyncExternalStore } from 'react'

/* L5 coque-cadre — « téléphone » = viewport < 768 px, la même borne que la coque
   Chantiers (61-coque.css : le rail s'efface sous 768 px). Sert à choisir le cadre
   d'une route `plein: 'bureau'` : écran plein sur bureau, cadre mobile de l'ERP
   (barre d'onglets du bas) sur téléphone. Sans `matchMedia` (jsdom) : bureau. */
export const REQUETE_TELEPHONE = '(max-width: 767px)'

const requete = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function'
  ? window.matchMedia(REQUETE_TELEPHONE)
  : null)

function abonner(rappel) {
  const mq = requete()
  if (!mq) return () => {}
  if (mq.addEventListener) {
    mq.addEventListener('change', rappel)
    return () => mq.removeEventListener('change', rappel)
  }
  mq.addListener?.(rappel)
  return () => mq.removeListener?.(rappel)
}

const lire = () => Boolean(requete()?.matches)

export default function useEstTelephone() {
  return useSyncExternalStore(abonner, lire, () => false)
}
