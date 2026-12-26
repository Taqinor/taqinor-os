/* Conflit d'affectation (`conflits-affectation/`) : `count` compte toutes les interventions
   du créneau, `interventions` ne porte que celles que le compte ouvre (ACHT2034). */

/** Les chantiers que le compte lit, sans doublon. */
export const chantiersDuConflit = (c) => [
  ...new Set((c.interventions ?? []).map((i) => i.chantier).filter(Boolean))].join(', ')

/** L'autre côté du conflit quand le serveur le compte sans le nommer ; '' si tout est nommé. */
export function autresChantiersDuConflit(c) {
  const tus = (c.count ?? 0) - (c.interventions ?? []).length
  if (tus <= 0) return ''
  const ressource = c.type === 'camionnette' ? 'la même camionnette' : 'la même équipe'
  return tus === 1
    ? `un autre chantier occupe ${ressource} ce jour-là`
    : `${tus} autres chantiers occupent ${ressource} ce jour-là`
}
