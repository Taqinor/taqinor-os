/* D-ACAL-321 / 322 — ce que l'hôte de « Quel matériel garder ? » fait d'un choix. La mise à jour du devis ne touche ni la
   pompe ni le variateur (le serveur NOTE le choix, `choisi`) ; les panneaux se règlent dans le dessin, que cette mise à
   jour suit : eux seuls ne la retiennent pas. */
/** Lot 90 (B69, B72) — où amener qui doit répondre à « Quel matériel garder ? ». */
export const ID_QUESTION_MATERIEL = 'cal-question-materiel'

const HORS_MISE_A_JOUR = ['pompe', 'variateur']

export const suitLaMiseAJour = (element) => !HORS_MISE_A_JOUR.includes(element)

/** Le choix `garde` (`{element: cote}`) appelle-t-il une mise à jour du devis ? */
export const choixAMettreAJour = (garde) => Object.keys(garde).some(suitLaMiseAJour)

/** Les écarts sur lesquels rien n'est encore choisi. */
export const ecartsSansChoix = (ecarts) => ecarts.filter((e) => !e.choisi)

/** Un matériel en écart attend un choix : la mise à jour du devis ne passe pas avant lui. */
export const choixAttendu = (ecarts) => ecartsSansChoix(ecarts).some((e) => e.element !== 'panneau')
