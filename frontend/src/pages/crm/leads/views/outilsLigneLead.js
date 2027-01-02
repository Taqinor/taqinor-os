// Fonctions et listes pures d'une ligne du tableau des leads.
import {
  PIPELINE_STAGES,
  STAGE_LABELS, isFroidRefuse, libelleEtapeProposee,
  PRIORITE_LABELS,
} from '../../../../features/crm/stages'

// Options des sélecteurs d'édition en place (libellés FR depuis stages.js).
// LB4 — options d'étape calculées PAR LIGNE (dépendent de l'étape courante du
// lead, pas une liste plate partagée) — le chemin clavier/souris de la liste
// obtient la MÊME réponse que le drag kanban (bug #8).
// ORDRE FONDATEUR 2026-08-01 — les options ARRIÈRE ne sont plus grisées :
// reculer est légitime, sous confirmation (voir `onSave` de la cellule Stade).
// Reste grisée la seule option qui ne veut rien dire : l'étape COURANTE.
// L'invariant du bug #8 tient toujours — les surfaces (drag et liste)
// composent les deux mêmes prédicats de stages.js, aucune ne redérive
// un rang de funnel localement.
export const stageOptionsFor = (currentStage) => PIPELINE_STAGES.map((s) => ({
  value: s,
  label: libelleEtapeProposee(currentStage, s),
  disabled: s === currentStage || isFroidRefuse(currentStage, s),
}))
export const PRIORITE_OPTIONS = [
  { value: 'basse', label: PRIORITE_LABELS.basse },
  { value: 'normale', label: PRIORITE_LABELS.normale },
  { value: 'haute', label: PRIORITE_LABELS.haute },
]

// Le nom affiché d'un lead : la règle unique de stages.js.
export { nomLead as fullName } from '../../../../features/crm/stages'
