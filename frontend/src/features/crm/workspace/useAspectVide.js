/* L5F-228 — un champ vide de la fiche a UN aspect : « + Ajouter », en gris. Posé ici
   pour toutes les sections d'un coup ; le formulaire de création garde ses exemples.
   La consigne d'une saisie remplacée reste au survol (`title`). Un champ date n'accepte
   pas de texte : à l'ordinateur `ValeurLue` le couvre ; au téléphone, vide, il est marqué
   `data-vide` et la feuille de la fiche écrit le même « + Ajouter » jusqu'au focus. */
import { useEffect } from 'react'

const VIDE = '+ Ajouter'
const SAISIES = ['text', 'tel', 'email', 'url', 'search', 'number', 'textarea']
const OPTION_VIDE = /^(—|Aucune? |Non renseigné|Choisir)/

// Une date à moitié tapée (`badInput`) n'est pas vide : ses chiffres restent visibles.
function marquerDates(racine) {
  racine.querySelectorAll('.lw-section-body input[type="date"]').forEach((el) => {
    el.toggleAttribute('data-vide', !el.value && !el.validity.badInput && !el.readOnly && !el.matches(':disabled'))
  })
}

function unifier(racine) {
  marquerDates(racine)
  racine.querySelectorAll('.lw-section-body :is(input, textarea)').forEach((el) => {
    if (!SAISIES.includes(el.type) || el.readOnly || el.matches(':disabled')) return
    if (el.placeholder === VIDE) return
    if (el.placeholder && !el.title) el.title = el.placeholder
    el.placeholder = VIDE
  })
  racine.querySelectorAll('.lw-section-body option[value=""]').forEach((o) => {
    if (OPTION_VIDE.test(o.textContent) && !o.closest('select').matches(':disabled')) o.textContent = VIDE
  })
}

export default function useAspectVide(ref) {
  // Sans dépendances : un rendu peut poser un champ neuf. L'observateur couvre les
  // listes arrivées sans que la fiche soit rendue à nouveau.
  useEffect(() => {
    const racine = ref.current
    if (!racine) return undefined
    unifier(racine)
    const obs = new MutationObserver(() => unifier(racine))
    obs.observe(racine, { childList: true, subtree: true })
    // Une date saisie ou effacée change sa valeur sans toucher l'arbre de la page.
    const dates = () => marquerDates(racine)
    racine.addEventListener('input', dates)
    racine.addEventListener('focusout', dates)
    return () => {
      obs.disconnect()
      racine.removeEventListener('input', dates)
      racine.removeEventListener('focusout', dates)
    }
  })
}
