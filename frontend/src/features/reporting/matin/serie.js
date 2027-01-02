// L5 lot 7 — le cumul encaissé jour après jour : le serveur ne sert que les
// jours où l'argent est arrivé ; entre deux, le cumul reste le même.
import { toNumber } from '../../../lib/format'
import { ajouterJours, ecartJours } from './format'

function cumuls(points, du, au) {
  const parJour = new Map(points.map((p) => [p.jour, toNumber(p.cumul)]))
  let cumul = 0
  return Array.from({ length: Math.max(0, ecartJours(du, au) + 1) }, (_, i) => {
    const jour = ajouterJours(du, i)
    if (parJour.has(jour)) cumul = parJour.get(jour)
    return cumul
  })
}

export function serieEncaisse({ encaisse, periode, comparaison, aujourdhui }) {
  const fin = aujourdhui && aujourdhui < periode.au ? aujourdhui : periode.au
  const courant = cumuls(encaisse.periode || [], periode.du, fin)
  const avant = comparaison ? cumuls(encaisse.avant || [], comparaison.du, comparaison.au) : []
  return Array.from({ length: Math.max(courant.length, avant.length) }, (_, i) => ({
    jour: i + 1, periode: courant[i] ?? null, avant: avant[i] ?? null,
  }))
}
