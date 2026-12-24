/* R105-9 — « enregistré sur ce téléphone » se lisait sur un ordinateur. Le mot juste selon l'appareil qui affiche l'écran :
   au doigt (`pointer: coarse`) un téléphone, ou une tablette à partir de 640 px de large (la même borne que la coque,
   `coque/useTablette.js::REQUETE_TABLETTE`) ; sinon un ordinateur. Sans `matchMedia` (rien ne le dit) : « cet appareil »,
   le mot du reste du module — jamais un appareil deviné. `fenetre` est injectée pour les tests. */
const AU_DOIGT = '(pointer: coarse)'
const LARGEUR_TABLETTE = '(min-width: 640px) and (min-height: 500px)'

/** « ce téléphone », « cette tablette », « cet ordinateur » — ou « cet appareil » quand rien ne permet de le dire. */
export function nomDeCetAppareil(fenetre = typeof window === 'undefined' ? null : window) {
  if (typeof fenetre?.matchMedia !== 'function') return 'cet appareil'
  const vrai = (requete) => { try { return fenetre.matchMedia(requete)?.matches === true } catch { return false } }
  if (!vrai(AU_DOIGT)) return 'cet ordinateur'
  return vrai(LARGEUR_TABLETTE) ? 'cette tablette' : 'ce téléphone'
}
