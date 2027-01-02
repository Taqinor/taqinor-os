// CADV74 / ERR-ACVI9-KANBAN-FROID — les raisons d'une mise au Froid : codes
// Nurture et Archive du contrat `crm/contract_samples/lead.json` (`plus_tard_date`
// exige une date et ne range pas au Froid : hors liste). UNE liste pour le lot et
// pour les gestes unitaires (kanban, liste, fiche). Celles que l'ERP pose
// lui-même restent hors de `RAISONS_PROPOSEES`, la liste montrée à la personne.
export const RAISONS_FROID = [
  ['injoignable', 'Injoignable après plusieurs essais'],
  ['pas_maintenant_sans_date', 'Projet repoussé'],
  ['budget', 'Budget'],
  ['trop_cher', 'Trop cher pour lui'],
  ['concurrent', 'Concurrent'],
  ['achete_ailleurs', 'Déjà équipé'],
  ['non_proprietaire', 'Non propriétaire'],
  ['pas_de_toit', 'Pas de toit'],
  ['technique', 'Raison technique'],
  ['faux_numero', 'Faux numéro'],
  ['doublon', 'Doublon'],
  ['test', 'Fiche de test'],
  ['archive_odoo', 'Contact Odoo froid archivé'],
  ['liste_froide_sans_reponse', 'Liste froide : deux appels sans réponse'],
]
const INTERNES = ['test', 'archive_odoo', 'liste_froide_sans_reponse']
export const RAISONS_PROPOSEES = RAISONS_FROID.filter(([code]) => !INTERNES.includes(code))

/* L5F-302 — 409 de version (`code: 'conflit_version'`) : la fiche a changé, sans
   dire par qui (le `detail` du serveur l'attribue à « quelqu'un d'autre »). */
export const MESSAGE_FICHE_CHANGEE = 'La fiche a changé depuis son ouverture. Rechargez-la avant d\'enregistrer.'
const ficheChangee = (corps) => (corps?.code === 'conflit_version' ? MESSAGE_FICHE_CHANGEE : null)
export { ficheChangee }

/* Le refus serveur d'un changement d'étape, depuis le CORPS de la réponse : 409
   `{detail}`, `{stage: [...]}` ou `{parc_raison: [...]}` (ACVI9). Vide si aucun. */
export const refusEtape = (corps) => ficheChangee(corps) ?? [corps?.detail, corps?.stage?.[0], corps?.parc_raison?.[0], corps?.error]
  .find((m) => typeof m === 'string' && m) ?? ''
