import { useEffect, useRef } from 'react'

/* FID6-5 — la réserve qu'on vient d'ajouter se voit sans défiler : la liste (seule zone qui défile sur la tablette)
   s'arrête sur elle. `attendre()` au moment d'« Ajouter » retient ce qui est déjà là ; la première ligne nouvelle qui
   paraît ensuite est amenée sous les yeux. Rien ne bouge au chargement, ni quand une réserve est levée ou relue. */
export default function useReserveVisible() {
  const liste = useRef(null)
  const connues = useRef(null)
  const lignes = () => [...(liste.current?.querySelectorAll('[data-cle]') ?? [])]
  useEffect(() => {
    if (!connues.current) return
    const nouvelle = lignes().find((l) => !connues.current.includes(l.dataset.cle))
    if (!nouvelle) return
    connues.current = null
    nouvelle.scrollIntoView?.({ block: 'nearest' })
  })
  return { liste, attendre: () => { connues.current = lignes().map((l) => l.dataset.cle) } }
}
