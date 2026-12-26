import { garder, relu } from '../../commun/memoire'

/* Stock L5 — la saisie gardée sur CET appareil (« Garder » sans réponse du serveur) : une seule par commande et par
   compte, la dernière remplace. Ni prix ni photo. Le préfixe `stock-gestes:` est vidé à la déconnexion. */
export const nomLocal = (user, commande) => `stock-gestes:brouillon:${user?.active_company_id ?? user?.company_id ?? ''}:${user?.id ?? ''}:${commande}`
export const lireLocal = (nom) => relu(nom)
/** Faux s'il n'y tient pas : on ne dit jamais « gardé » à tort. */
export const ecrireLocal = (nom, entree) => garder(nom, entree)
export const oublierLocal = (nom) => garder(nom, null)
/** La saisie sans ses photos (un fichier ne se garde pas). */
export const sansPhotos = (saisie) => Object.fromEntries(Object.entries(saisie).map(([id, ligne]) => [id, { ...ligne, photos: [] }]))
