/** Le nom d'une personne de la société ; son identifiant seulement à défaut. */
export const nomPersonne = (u) => [u?.first_name, u?.last_name].filter(Boolean).join(' ') || u?.nom || u?.username || ''
