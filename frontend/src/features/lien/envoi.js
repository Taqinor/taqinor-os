import { compressImage } from '../../ui/file-utils'

/* RES-5 — une photo de téléphone (3 à 5 Mo) ne passait jamais les 20 s accordées à une
   requête sur une connexion lente : elle est réduite, et l'envoi a deux minutes. */
export const ENVOI_FICHIER = { suppressErrorToast: true, timeout: 120000 }
// Petit fichier : tel quel. Un téléphone à court de mémoire peut ne jamais finir la réduction : l'original part alors.
export const photoReduite = (fichier) => (fichier?.size > 400000 ? Promise.race([
  compressImage(fichier), new Promise((fini) => { setTimeout(() => fini(fichier), 8000) }),
]) : Promise.resolve(fichier))

/* Sans réponse, personne ne sait si l'envoi est arrivé : on le dit, et renvoyer est sans
   risque (le serveur reconnaît un envoi refait). */
export const SANS_REPONSE = "Aucune réponse : nous ne savons pas si votre envoi est arrivé. Réessayez, il ne comptera qu'une fois."
const TROP = "Trop d'essais à la suite. Réessayez dans une minute."

export const messageDe = (erreurs, champ) => [erreurs?.[champ]].flat()[0] || null

/** Ce que le formulaire montre après un échec : les refus du serveur, champ par champ, sinon
    `{ echec, detail }` avec ce qu'il faut faire. */
export function refusDe(erreur, champs, souci) {
  const statut = erreur?.response?.status
  const recues = statut && statut < 500 && statut !== 429 ? erreur.response.data : null
  if ([...champs, 'detail'].some((c) => messageDe(recues, c))) return recues
  return { echec: true, detail: !statut ? SANS_REPONSE : statut === 429 ? TROP : souci }
}
