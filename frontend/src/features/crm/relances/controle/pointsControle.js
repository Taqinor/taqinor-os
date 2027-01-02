// L5S-160 — le compte « à voir » du contrôle, redit par la tuile du rail : la page qui a LU le contrôle le publie,
// le rail l'affiche, aucune lecture de plus. Étapes en retard + fiches sans suite, comme le titre du contrôle.
// Rien n'est publié d'une lecture filtrée, en panne, ou d'un compte qui n'a rien à suivre ; en partant, la page retire le sien.
import { useEffect, useSyncExternalStore } from 'react'

let compte = null
const abonnes = new Set()
const poser = (n) => { compte = n; abonnes.forEach((rappel) => rappel()) }
const abonner = (rappel) => { abonnes.add(rappel); return () => abonnes.delete(rappel) }

export const pointsDuControle = (donnees) => (
  (Number(donnees.exceptions?.en_retard?.total) || 0) + (Number(donnees.exceptions?.sans_prochaine_etape?.total) || 0)
)

export function usePublierPoints(donnees, lisible) {
  const n = lisible && donnees && donnees.raison !== 'hors_role' ? pointsDuControle(donnees) : null
  useEffect(() => {
    if (n === null) return undefined
    poser(n)
    return () => poser(null)
  }, [n])
}

export const usePointsControle = () => useSyncExternalStore(abonner, () => compte, () => null)
