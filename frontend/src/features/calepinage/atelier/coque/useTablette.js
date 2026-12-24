import { useEffect, useState } from 'react'

// P89-9 — la tablette : au doigt, plus large qu'un téléphone et sous le bureau. Elle seule replie les commandes
// secondaires derrière un « Plus » nommé (D-ACAL-283 : 22 commandes visibles au plus).
export const REQUETE_TABLETTE = '(pointer: coarse) and (min-width: 640px) and (min-height: 500px) and (max-width: 1279px)'

const media = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function'
  ? window.matchMedia(REQUETE_TABLETTE) : null)

export default function useTablette() {
  const [tablette, setTablette] = useState(() => !!media()?.matches)
  useEffect(() => {
    const mq = media()
    if (!mq?.addEventListener) return undefined
    const suivre = () => setTablette(!!mq.matches)
    suivre()
    mq.addEventListener('change', suivre)
    return () => mq.removeEventListener('change', suivre)
  }, [])
  return tablette
}
