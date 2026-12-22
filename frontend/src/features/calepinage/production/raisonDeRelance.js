/* ACAL2155 — la simulation repart parce que la conception a changé : la cause SERVIE (`motif`, la même phrase que la note de
   calcul) est nommée. Sans cause servie, `null` : l'écran garde sa phrase générale. Rien d'inventé. */
export function raisonDeRelance(resultat) {
  const motif = typeof resultat?.motif === 'string' ? resultat.motif.trim() : ''
  if (resultat?.simulation_perimee !== true || !motif) return null
  return `La simulation est repartie d’elle-même : ${motif.replace(/\.$/, '')}.`
}
