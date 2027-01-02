// VX82 — préfixe `(N)` sur le titre d'onglet quand des notifications attendent.
// La cloche vit dans l'en-tête, montée pour toute la durée de l'application : on
// retire puis réapplique juste le préfixe, sans toucher au titre que la page pose
// elle-même (`useDocumentTitle`), dans quelque ordre que les deux tournent.
import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

export default function useTitreCompte(total) {
  const { pathname } = useLocation()
  useEffect(() => {
    const nu = document.title.replace(/^\(\d+\+?\)\s*/, '')
    document.title = total > 0 ? `(${total > 99 ? '99+' : total}) ${nu}` : nu
  }, [total, pathname])
}
