// QJR532 (Groupe QJR5, D-QJR5-1 / D-QJR5-2) — UNE seule lecture des droits de
// geste d'un devis. L'écran ne redérive jamais la règle du statut : il LIT les
// champs servis par le backend (QJR516, contrat `devis_modifiabilite.json`).
// Jamais une clé de STAGES.py ici : ce sont les statuts de DOCUMENT.

// Miroir Installation.Statut ordonné (apps/installations/models_installation.py)
// — un chantier potentiellement engagé sur le terrain. Déménagé de
// DevisList.jsx (QJR532) : une seule copie.
export const CHANTIER_EN_COURS_STATUTS = [
  'signe', 'materiel_commande', 'planifie', 'en_cours', 'installe',
  // Statuts hérités équivalents (LEGACY_STATUT_MAP backend).
  'a_planifier', 'pose_en_cours', 'pose', 'raccordement_onee', 'mise_en_service',
]

// Un chantier ANNULÉ garde son statut d'avant : l'annulation est un drapeau à part (`annule`). Annulé, il n'est plus
// en cours et ne gèle plus rien.
export const chantierEnCours = (chantier) =>
  !!chantier && chantier.annule !== true && CHANTIER_EN_COURS_STATUTS.includes(chantier.statut)

// Passe-outre du directeur (03/12/2026) — le gel d'un devis EN VIGUEUR
// accepté, refusé ou expiré est la règle de l'équipe, jamais une impasse pour
// le Directeur : l'écran ne lui cache ni n'éteint l'édition ; le serveur
// décide (refus marqué → dialogue commun « Passer outre »). Une version
// remplacée ou archivée (is_active=false) reste de l'histoire, pour tous.
/** Le gel de ce devis est-il un gel par statut que le Directeur franchit ?
 *  APOD38 — la réponse est servie par le backend (`gel_par_statut`). */
export const gelFranchissable = (d) => d?.gel_par_statut === true

/** Un devis s'ouvre en Édition complète ssi le serveur le dit modifiable
 *  (ou, pour le Directeur, si son seul gel est un gel par statut). */
export const peutEditerDevis = (d, { estDirecteur = false } = {}) =>
  !!d && d.is_active !== false
  && (d.modifiable === true || (estDirecteur && gelFranchissable(d)))

/** « Réviser » (nouvelle version) ssi le serveur le dit révisable. */
export const peutReviserDevis = (d) =>
  !!d && d.revision_possible === true && d.is_active !== false

// ── QJR654 — LA table des statuts DOCUMENT d'un devis (couche règle #4) ─────
// Ordre, libellés et options de filtre, importés par tous les écrans qui les
// recopiaient (liste, board, cockpit lead, signature, tableau de bord, fiche
// produit, visite). Jamais une clé de STAGES.py (règle #2) : le funnel CRM et
// les statuts de document ne se mélangent pas.
export const DEVIS_STATUTS = ['brouillon', 'envoye', 'accepte', 'refuse', 'expire']

export const STATUT_DEVIS_LABELS = Object.freeze({
  brouillon: 'Brouillon',
  envoye: 'Envoyé',
  accepte: 'Accepté',
  refuse: 'Refusé',
  expire: 'Expiré',
})

/** Libellé d'un statut de devis ; repli sur la valeur brute (jamais un vide). */
export const libelleStatutDevis = (statut) => STATUT_DEVIS_LABELS[statut] ?? statut

/** Filtres segmentés : « Tous » + les cinq statuts, dans l'ordre. */
export const STATUT_DEVIS_FILTRES = [
  { value: 'tous', label: 'Tous' },
  ...DEVIS_STATUTS.map(value => ({ value, label: STATUT_DEVIS_LABELS[value] })),
]
