import { formatDate } from '../../lib/format'

/* DT-25 — les mots de « Détails » : aucun code du serveur à l'écran. */
const EVENEMENTS = {
  activite: 'Activité',
  changement_statut: 'Changement de statut',
  creation: 'Création',
  modification: 'Modification',
  note: 'Note',
  nouvelle_version: 'Nouvelle version',
  partage_cree: 'Lien de partage créé',
  signature_completee: 'Signature terminée',
  signature_prolongee: 'Signature prolongée',
  verrou_avertissement_force: 'Avertissement levé par un responsable',
  verrou_avertissement_leve: 'Avertissement levé',
  verrou_avertissement_pose: 'Avertissement posé',
}

const ORIGINES = {
  admin: 'Administrateur',
  aucune: 'Aucune règle',
  heritage_dossier: 'Hérité du dossier',
  override_document: 'Posé sur ce document',
  override_dossier: 'Posé sur ce dossier',
  regle_metadonnee: 'Règle automatique',
}

const ACCES = {
  apercu: 'Aperçu',
  consultation: 'Consultation',
  public: 'Ouvert par un lien',
  telechargement: 'Téléchargement',
  tentative_ko: 'Lien essayé sans succès',
}

const NIVEAUX = { aucune: 'Aucun accès', lecture: 'Lecture', ecriture: 'Écriture', gestion: 'Gestion' }

// Un code que l'écran ne connaît pas encore reste lisible : « partage_coupe » → « Partage coupe ».
const lisible = (code) => {
  const mots = String(code || '').replaceAll('_', ' ').trim()
  return mots ? mots[0].toUpperCase() + mots.slice(1) : '—'
}

export const libelleEvenement = (code) => EVENEMENTS[code] ?? lisible(code)
export const libelleAcces = (code) => ACCES[code] ?? lisible(code)
export const libelleOrigine = (code) => ORIGINES[code] ?? lisible(code)
export const libelleNiveau = (code) => NIVEAUX[code || 'aucune'] ?? lisible(code)

/* « Qui voit ce document » : `voit` dit ce que la personne trouve vraiment dans ses
   listes. Sans règle posée, c'est son rôle qui décide. */
const sansNiveau = (ligne) => !ligne.niveau || ligne.niveau === 'aucune'
export const libelleAccesDe = (ligne) => {
  if (!ligne.voit) return NIVEAUX.aucune
  return sansNiveau(ligne) ? 'Peut l’ouvrir' : libelleNiveau(ligne.niveau)
}
export const libelleRaison = (ligne) => (ligne.source === 'aucune' ? 'Selon son rôle' : libelleOrigine(ligne.source))

/** DT-52 — « avec 3 autres documents », pour un lien qui en porte plusieurs. */
export function avecLesAutres({ autres_documents: autres }, suite = '') {
  const n = autres?.length ?? 0
  return n ? `avec ${n} autre${n > 1 ? 's' : ''} document${n > 1 ? 's' : ''}${suite}` : ''
}

/** DT-51 — quand et combien de fois un lien a été ouvert ; les ouvertures
    d'avant le 02/01/2027 ont un nombre, pas de date. */
export function libelleOuvertures({ telechargements: fois, derniere_ouverture: derniere }) {
  if (!fois) return 'Jamais ouvert'
  if (!derniere) return `Ouvert ${fois} fois`
  return `Ouvert le ${formatDate(derniere)}${fois > 1 ? `, ${fois} fois en tout` : ''}`
}
