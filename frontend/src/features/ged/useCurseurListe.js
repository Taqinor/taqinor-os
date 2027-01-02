/* DT-48 — au clavier, retirer une ligne ne perd pas le curseur : il passe à la
   ligne qui prend sa place. */
import { useCallback, useEffect, useRef } from 'react'

export default function useCurseurListe(documents) {
  const parti = useRef(null)
  useEffect(() => {
    if (!parti.current || documents.some((d) => d.id === parti.current.id)) return
    const suivant = documents[Math.min(parti.current.rang, documents.length - 1)]
    parti.current = null
    if (suivant && document.activeElement === document.body) {
      document.querySelector(`[data-document="${suivant.id}"]`)?.focus()
    }
  }, [documents])
  /** À appeler quand `id` va quitter la liste. */
  return useCallback((id) => {
    parti.current = { id, rang: documents.findIndex((d) => d.id === id) }
  }, [documents])
}
