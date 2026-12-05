/* Lot 13 (CAL224) — les panneaux du CHANTIER, sortis de `panneauxAtelier.js`.
   La pose réelle (CALX367) se saisit après la pose, jamais pendant la conception :
   elle forme son propre morceau, chargé à l'ouverture de son onglet, au lieu de
   peser sur chaque ouverture de l'atelier. Elle n'emprunte aucun module local au
   reste de l'atelier, donc la sortir ne crée pas de morceau partagé de plus.
   Réexports seulement : le contenu du panneau ne change pas. */
export { default as P_PoseReelle } from './PoseReelle'
