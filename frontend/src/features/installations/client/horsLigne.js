/* PC4-06 — « aucune réponse » n'est pas « le serveur a répondu une panne » : la page du
   client parle alors de la connexion, sans s'accuser. `usePagePublique` ne garde que le corps
   du refus : l'échec sans réponse y est marqué ici, l'état `panne` reste le même. */
const MARQUE = 'sans_reponse'
export const avecHorsLigne = (lire) => (token) => lire(token).catch((err) => {
  if (err?.response?.status) throw err
  throw Object.assign(new Error('Aucune réponse'), { response: { data: { [MARQUE]: true } } })
})
export const estHorsLigne = (erreur) => erreur?.[MARQUE] === true
export const TITRE_HORS_LIGNE = "La page n'a pas pu se charger"
export const PHRASE_HORS_LIGNE = 'Vérifiez votre connexion internet, puis réessayez.'
