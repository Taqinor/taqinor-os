/* NT-53 — ce que l'annonce envoie : sa cible, et rien d'autre. */
export const AUCUNE_CIBLE = { type: 'tous', ids: [] }
export const cibleIncomplete = ({ type, ids }) => type !== 'tous' && ids.length === 0
export const cibleEnvoyee = ({ type, ids }) => ({
  cible_type: type,
  cible_roles: type === 'role' ? ids : [],
  cible_personnes: type === 'personnes' ? ids : [],
})
export const cibleDe = (a) => ({
  type: a.cible_type ?? 'tous',
  ids: (a.cible_type === 'role' ? a.cible_roles : a.cible_type === 'personnes' ? a.cible_personnes : null) ?? [],
})

/* « Qui reçoit quoi » : un niveau d'accès, un rôle ou une personne. */
export const NIVEAUX = [
  { value: 'admin', label: 'Direction (accès complet)' },
  { value: 'responsable', label: 'Responsables' },
  { value: 'normal', label: 'Toutes les autres personnes' },
]
export const CIBLE_PAR_DEFAUT = 'niveau:responsable'
const CHAMPS = { niveau: 'target_role', role: 'target_company_role', personne: 'target_user' }
export const corpsDeRegle = (cible) => {
  const [genre, valeur] = cible.split(':')
  return { [CHAMPS[genre]]: genre === 'niveau' ? valeur : Number(valeur) }
}
