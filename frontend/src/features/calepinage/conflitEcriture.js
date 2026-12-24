/* ============================================================================
   Lot 2 critique #32 — DEUX 409 très différents sur une écriture de conception :

   * `{code: 'document_modifie'}` (ou 428, jeton absent) : le document a changé
     AILLEURS — on relit et on recommence ;
   * le VERROU (devis accepté, calepinage archivé) : `{roof_layout: [motif]}`
     (ou un autre champ, ou `{detail}`) — le motif du SERVEUR se lit tel quel,
     jamais « a changé ailleurs » (relire n'y changerait rien).
   ========================================================================== */

/** Le message à montrer pour un verrou dont le serveur n'a rien dit. */
export const MOTIF_VERROU_PAR_DEFAUT = 'Conception en lecture seule : elle ne peut pas être modifiée.'

/** Phrase de la lecture seule passée par l'atelier (prop `lectureSeule`). */
export const RAISON_LECTURE_SEULE = 'Lecture seule : la conception ne peut pas être modifiée.'

/** P89-3 — le compte n'a pas le droit d'enregistrer (`permissions.peut_modifier` du design-context). */
export const RAISON_SANS_DROIT_MODIFIER = 'Vous consultez ce calepinage : seul un compte qui gère les calepinages (commercial ou direction) peut le modifier.'

/** Les mots de l'atelier ouvert sur la variante d'un devis (`contexte.variante`, `?devis=`). */
export const RAISON_VARIANTE = 'Vous êtes sur une variante du calepinage.'

/** La raison d'un dossier archivé quand le serveur n'en sert pas : sa phrase à lui (`archivage.MESSAGE_ARCHIVE`). */
const RAISON_ARCHIVE = 'Calepinage archivé : restaurez-le avant toute modification.'

/** VAR-OUTILS-FERMES — pourquoi l'écriture est fermée : `{etat, raison}`. La raison est dite pareil partout ; chaque
    écran écrit SON geste de sortie d'après `etat` : `sans_droit`, `archive`, `revisable`, `fige`, `variante`, `''`.
    Un gel que le serveur laisse franchir (Directeur) n'est pas ce qui ferme l'atelier : sa raison est alors écartée. */
export function fermetureAtelier(contexte) {
  const archive = contexte?.archive === true
  const franchi = !archive && contexte?.calepinage?.devis_lie?.conception_franchissable === true
  const servie = franchi ? '' : (contexte?.raison_lecture_seule ?? '').trim() || (archive ? RAISON_ARCHIVE : '')
  if (contexte?.permissions?.peut_modifier === false) return { etat: 'sans_droit', raison: servie || RAISON_SANS_DROIT_MODIFIER }
  if (servie) {
    const revisable = contexte.revision_possible === true ? 'revisable' : 'fige'
    return { etat: archive ? 'archive' : revisable, raison: servie }
  }
  if (contexte?.variante) return { etat: 'variante', raison: RAISON_VARIANTE }
  return { etat: '', raison: RAISON_LECTURE_SEULE }
}

/** Le geste qui rouvre l'écriture, quand il existe (`etat` de `fermetureAtelier`) ; la variante a son lien, à l'écran. */
export const SORTIES_FERMETURE = {
  sans_droit: 'Demandez la modification à un compte commercial ou direction.',
  archive: '« Restaurer le dossier », en haut de l’atelier, le rend de nouveau modifiable.',
  revisable: '« Réviser (nouvelle version) » rouvre l’écriture.',
}

/** Le motif d'un bouton fermé : la raison de l'atelier et le geste pour en sortir. Sans `fermeture` : la phrase générique. */
export function motifFermeture(fermeture) {
  const { etat, raison } = fermeture ?? fermetureAtelier(null)
  const sortie = etat === 'variante' ? 'Ouvrez le calepinage principal pour modifier.' : SORTIES_FERMETURE[etat]
  return sortie ? `${raison}${/[.!?…]$/.test(raison) ? '' : '.'} ${sortie}` : raison
}

/** La raison dite sur chaque commande fermée : celle de l'atelier (`fermetureAtelier`), avec le geste pour en sortir. */
export function raisonLectureSeule(contexte) {
  return motifFermeture(fermetureAtelier(contexte))
}

/**
 * `null` quand l'erreur n'est pas un conflit d'écriture ; sinon
 * `{documentModifie: true}` ou `{documentModifie: false, motif}`.
 */
export function lireConflit(erreur) {
  const statut = erreur?.response?.status
  const data = erreur?.response?.data
  if (statut === 428) return { documentModifie: true }
  if (statut !== 409) return null
  if (data?.code === 'document_modifie') return { documentModifie: true }
  if (data && typeof data === 'object') {
    const premier = [data.roof_layout, data.detail, ...Object.values(data)]
      .map((v) => (Array.isArray(v) ? v[0] : v))
      .find((v) => typeof v === 'string' && v.trim())
    if (premier) return { documentModifie: false, motif: premier.trim() }
  }
  return { documentModifie: false, motif: MOTIF_VERROU_PAR_DEFAUT }
}
