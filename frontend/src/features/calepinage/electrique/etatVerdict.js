/* ACAL935 — LA source unique des mots et du ton de l'état du dossier
   électrique (`etat` ∈ pret | a_completer | bloquant, `points` : le nombre de
   points concernés, servis par `etat_dossier_electrique.py`, ACAL934).

   Le cadre de génération du devis et le résumé de l'affectation des chaînes
   lisent CE module : aucun autre fichier n'écrit « Prêt », « À compléter » ni
   « Bloquant ». Mots alignés sur `maquettes/Electrique.dc.html`. */

const ETATS = {
  pret: { ton: 'success' },
  a_completer: { ton: 'warning' },
  bloquant: { ton: 'danger' },
}

/* Lot 22 (compte-pose-vivante) — un compte non servi (`null`, absent, illisible) ou nul n'est PAS « 0 point » : le
   serveur sert `points: null` à la racine quand son compte n'est pas celui du dossier publié. `null` = aucun nombre. */
function nombrePoints(points) {
  if (points === null || points === undefined || points === '') return null
  const n = Number(points)
  return Number.isFinite(n) && n > 0 ? n : null
}

/** `{libelle, ton}` d'un état servi, ou `null` quand l'état n'est pas connu
    (jamais un mot deviné). */
export function libelleEtat(etat, points) {
  return libelleDe(etat, points)
}

/** Lot 90 (D-ACAL-378) — un compte dit SA portée : « À compléter : 2 points (électrique) » au résumé de l'affectation,
    « … : 5 points (toutes les étapes) » sur la carte du devis. Sans nombre, rien à préciser. */
export const PORTEE_ELECTRIQUE = 'électrique'
export const PORTEE_TOUTES_ETAPES = 'toutes les étapes'
export const avecPortee = (libelle, portee) => (/\d/.test(libelle ?? '') ? `${libelle} (${portee})` : libelle)

/** ACAL1535 / R42 — l'état à afficher pour une proposition : UN seul nombre de points, celui du dossier enregistré.
    - le verdict à chaud dit « prêt » et le dossier enregistré (`publication`, servi par `evaluer-electrique` sans corps)
      reste « à compléter » ou « bloquant » : le résumé ne contredit pas le dossier ;
    - les deux disent « à compléter » : le NOMBRE est celui du dossier (le compte du rail et de « Prêt à envoyer ? »,
      `points_a_regler` côté serveur) — le verdict à chaud compte les informations manquantes brutes (6 pour 4 lignes à régler) ;
    - le verdict à chaud dit « à compléter » et le dossier est « bloquant » : le dossier, plus grave, l'emporte ;
    - sinon (dont un bloquant de la PROPOSITION elle-même) : le verdict à chaud, avec son nombre.
    Reprise R42 — un verdict à chaud « prêt » ou « à compléter » ne parle JAMAIS sans le dossier : tant que la
    publication n'est pas lue (`lecture` = 'en_cours'), un état de lecture neutre ; si elle n'a pas pu être lue
    (`lecture` = 'echec', ou lue sans état), une phrase claire — aucun nombre dans les deux cas (le compte à chaud
    `len(manquantes)` n'est pas le compte du dossier). `lecture` est rendu sur l'objet pour que l'écran offre « Réessayer ».
    `null` quand aucun des deux états n'est lu. */
export const COMPTE_EN_LECTURE = 'Lecture du compte des points à régler en cours…'
export const COMPTE_ILLISIBLE = 'Le compte des points à régler n’a pas pu être lu'
export const COMPTE_A_RELIRE = 'Compte des points à régler à relire'
export const COMPTE_NON_RELU = 'Le compte des points à régler n’a pas pu être relu après l’enregistrement'

/** Lot 22 (compte-pose-vivante) — le compte du rail est PÉRIMÉ (`useEtatLecturePret` : 'a_relire' = pose changée à
    l'écran, 'en_cours' = relecture après l'enregistrement) : l'état garde son mot, JAMAIS un nombre lu sur l'ancienne
    pose — le même silence que le rail et « Prêt à envoyer ? ». « Bloquant » reste dit (sans nombre) ; « prêt » et
    « à compléter » attendent le dossier relu. */
export function etatPerime(verdict, lecture) {
  if (verdict?.etat === 'bloquant') return libelleDe('bloquant', null)
  if (verdict?.etat !== 'pret' && verdict?.etat !== 'a_completer') return null
  // Reprise de c29a438e8 — la relecture d'après l'enregistrement a échoué : dit en clair, jamais un ancien nombre.
  if (lecture === 'non_relu') return { libelle: COMPTE_NON_RELU, ton: 'warning', lecture: 'non_relu' }
  return lecture === 'en_cours'
    ? { libelle: COMPTE_EN_LECTURE, ton: 'neutral', lecture: 'en_cours' }
    : { libelle: COMPTE_A_RELIRE, ton: 'neutral', lecture: 'a_relire' }
}

export function etatAffiche(verdict, publication, lecture = 'lue') {
  const dossier = publication?.etat
  if ((verdict?.etat === 'pret' || verdict?.etat === 'a_completer') && !ETATS[dossier]) {
    return lecture === 'en_cours'
      ? { libelle: COMPTE_EN_LECTURE, ton: 'neutral', lecture: 'en_cours' }
      : { libelle: COMPTE_ILLISIBLE, ton: 'warning', lecture: 'echec' }
  }
  if (verdict?.etat === 'pret' && (dossier === 'a_completer' || dossier === 'bloquant')) {
    return libelleDe(dossier, publication.points)
  }
  if (verdict?.etat === 'a_completer' && (dossier === 'a_completer' || dossier === 'bloquant')) {
    return libelleDe(dossier, publication.points)
  }
  return libelleDe(verdict?.etat, verdict?.points)
}

function libelleDe(etat, points) {
  if (!ETATS[etat]) return null
  const n = nombrePoints(points)
  const libelles = {
    pret: 'Prêt',
    a_completer: n == null ? 'À compléter' : `À compléter : ${n} point${n > 1 ? 's' : ''}`,
    // R6-N3 — un nombre de POINTS DU DOSSIER (motifs de son verdict), à ne pas lire comme un compte de contrôles de la liste.
    bloquant: n == null ? 'Bloquant' : `Bloquant : ${n} point${n > 1 ? 's' : ''} du dossier`,
  }
  return { libelle: libelles[etat], ton: ETATS[etat].ton }
}
