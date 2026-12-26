// D-CHL5-74 — un lead n'a qu'une visite à venir : le serveur refuse (409) d'en
// poser une seconde tant que l'utilisateur n'a pas confirmé le remplacement
// (`replanifier: true`). Rend sa phrase, ou '' pour toute autre erreur.
export function messageVisiteExistante(err) {
  const { status, data } = err?.response ?? {}
  return status === 409 && data?.code === 'visite_existante' ? String(data.detail ?? '') : ''
}
