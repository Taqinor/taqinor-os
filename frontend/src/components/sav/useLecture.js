// Lecture relançable d'un bloc de fiche : `etat` vaut chargement, ok ou panne.
// Chaque bloc lit pour lui : la panne de l'un ne cache pas les autres.
import { useEffect, useState } from 'react'

export function useLecture(lire) {
  const [essai, setEssai] = useState(0)
  const [lu, setLu] = useState({ essai: -1 })
  useEffect(() => {
    let annule = false
    const rendre = (r) => { if (!annule) setLu({ essai, ...r }) }
    Promise.resolve().then(lire).then(
      (donnees) => rendre({ etat: 'ok', donnees, luLe: Date.now() }),
      () => rendre({ etat: 'panne' }),
    )
    return () => { annule = true }
    // `lire` ne change qu'avec la fiche, et le bloc est alors remonté.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [essai])
  const courant = lu.essai === essai ? lu : { etat: 'chargement' }
  return { ...courant, relancer: () => setEssai((n) => n + 1) }
}
