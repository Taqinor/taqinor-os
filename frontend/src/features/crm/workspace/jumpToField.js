/* ROUND 5 — LE saut canonique vers une section / un champ du centre.
   ---------------------------------------------------------------------------
   Il en existait DEUX, et ils ne faisaient pas la même chose :
     • `SectionsPane.jumpTo` dépliait la section cible avant de scroller ;
     • `DevisTab.jumpToMissingField` NE dépliait PAS — un champ dans une
       section repliée n'est même pas dans le DOM, alors `getElementById`
       renvoyait null et on retombait sur un scroll jusqu'à l'en-tête. Cliquer
       « facture hiver » amenait donc parfois AU champ, parfois seulement à un
       titre replié : le même geste, deux résultats. Le commentaire de l'époque
       l'assumait comme une limite de périmètre ; elle disparaît ici.

   UN seul chemin, et il DÉPLIE TOUJOURS avant de scroller. Le dépli passe par
   le bouton d'en-tête de la section — l'affordance publique, celle que
   l'utilisatrice actionnerait elle-même : aucun état n'a besoin d'être
   remonté, et le choix est persisté exactement comme un dépli manuel (c'est
   bien un choix d'utilisateur : elle a cliqué pour aller là).

   Module DOM pur (aucun React) : testable et réutilisable des deux côtés. */

export const EVENEMENT_MONTRER = 'lw:montrer-champ'

/**
 * jumpToField — déplie, amène en vue, puis focalise.
 *
 * @param {{section?: string, field?: string, root?: Element|Document}} cible
 *   `section` = `data-nav-id` du registre SectionsPane ; `field` = id DOM
 *   `lf-*` du champ (optionnel : sans lui on s'arrête à l'en-tête de section).
 * @returns {boolean} faux si la cible est introuvable (rien n'a été fait).
 */
export function jumpToField({ section, field, root } = {}) {
  const scope = root || (typeof document !== 'undefined' ? document : null)
  if (!scope) return false
  const ancre = section ? scope.querySelector(`[data-nav-id="${section}"]`) : null
  if (!ancre && !field) return false

  // L5F-240 — la fiche peut tenir la cible repliée dans une ligne (téléphone) : elle l'ouvre d'abord.
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EVENEMENT_MONTRER, { detail: { section, field } }))
  }

  // (1) DÉPLIER — toujours, et avant tout le reste.
  const trouver = () => (field && typeof document !== 'undefined'
    ? (document.getElementById(field) || document.querySelector(`[data-field-anchor="${field}"]`)) : null)
  // Un champ déjà sous les yeux (carte Énergie, bandeau) n'ouvre rien ; un champ d'un
  // groupe fermé ouvre la section qui le PORTE.
  const champ = trouver()
  const ferme = champ?.closest('[hidden]')
  const hote = (ferme && champ.closest('[data-nav-id]')) || ancre
  const entete = (!champ || ferme) ? hote?.querySelector('.lw-section-head') : null
  if (entete && entete.getAttribute('aria-expanded') === 'false') entete.click()

  const aller = () => {
    const el = trouver()
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el.focus()
      return
    }
    ancre?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(aller)
  else aller()
  return true
}

export default jumpToField
