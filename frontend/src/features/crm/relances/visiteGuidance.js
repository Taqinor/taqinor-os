// VISCAD (fondateur 15/09/2026) — « la visite technique devient une étape du
// suivi commercial » : coaching QUAND/COMMENT proposer la visite, câblé sur
// la cadence 'apres_devis' (le suivi après l'envoi du devis). Fichier PUR
// (aucun JSX, aucun appel réseau) — testable en `.test.mjs`, comme
// `lib/contactLinks.js`.
//
// La touche exposée par le contrat `relance_etape_v2.json` ne porte PAS de
// date de départ de cadence (`cadence_depart`) : impossible de calculer un
// « jour de cadence » depuis `due_date` seul. On dérive donc le jour
// approximatif de la touche depuis son `ordre`, via la MÊME table que le
// gabarit par défaut de la cadence apres_devis
// (`backend/django_core/apps/parametres/models_relance.py`
// `CADENCE_APRES_DEVIS_DEFAUT`) — jamais un chiffre réinventé ici : si le
// fondateur retouche cette cadence dans Paramètres, le repli ordinal
// ci-dessous (position 1 / 2-5 / 6+) reste correct même si les jours créditent.

import { SEGMENTS_PRO } from './appelGuidance.js'

// ordre (barreau apres_devis) -> jour approximatif du barreau par défaut.
const JOUR_PAR_ORDRE_APRES_DEVIS_DEFAUT = {
  1: 1, 2: 2, 3: 3, 4: 4, 5: 6, 6: 7, 7: 9, 8: 11, 9: 13, 10: 14,
}

/** Phase de proposition de la visite (1/2/3) pour une touche 'apres_devis'.
 *  `etape` : objet touche (`relance_etape_v2.json`) — seul `ordre` est utilisé.
 *  Repli ORDINAL (position dans la cadence, jamais un jour halluciné) quand
 *  l'ordre dépasse le gabarit par défaut (cadence personnalisée par la
 *  société) : 1er barreau = phase 1, 2ᵉ-5ᵉ = phase 2, 6ᵉ et au-delà = phase 3
 *  — même répartition que le gabarit par défaut (1 barreau J0-J1, 4 barreaux
 *  J2-J6, 5 barreaux J7+). */
export function phaseVisite(etape) {
  const ordre = etape?.ordre
  if (ordre == null) return 1
  const jour = JOUR_PAR_ORDRE_APRES_DEVIS_DEFAUT[ordre]
  if (jour != null) {
    if (jour <= 1) return 1
    if (jour <= 6) return 2
    return 3
  }
  // Repli ordinal — cadence personnalisée, ordre hors table par défaut.
  if (ordre <= 1) return 1
  if (ordre <= 5) return 2
  return 3
}

/** Contenu de coaching par phase — textes FR fournis par le fondateur
 *  (15/09/2026), jamais reformulés. */
export const PHASE_GUIDANCE = {
  1: {
    titre: 'Pas encore',
    texte: 'Pas encore — laissez le devis vivre. Répondez, écoutez.',
    script: null,
  },
  2: {
    titre: 'Semez la visite',
    texte: 'Semez la visite.',
    script: "Le chiffrage est basé sur vos factures et photos ; quand le "
      + "technicien passe, il confirme juste l'orientation du toit et la "
      + 'charpente pour verrouiller le prix, pas pour le changer.',
  },
  3: {
    titre: 'Proposez activement, en choix alternatif',
    texte: 'Proposez activement, en choix alternatif.',
    script: 'On a un créneau mardi matin ou jeudi après-midi — lequel vous arrange ?',
    jamais: 'jamais « voulez-vous qu\'on passe ? »',
  },
}

// Toujours affiché, quelle que soit la phase — signaux d'achat qui appellent
// une proposition IMMÉDIATE de visite (peu importe où on en est dans la
// cadence).
export const SIGNAUX_ACHAT = [
  "Questions sur le délai d'installation",
  'Questions sur les garanties',
  'Questions sur le financement',
  'Questions sur SA toiture / sa maison',
  'Demande de références ou de témoignages',
  'Toute question « comment ça se passe quand… » (installation, entretien, panne)',
]

export const REGLE_OBJECTION =
  'Toute objection technique se ferme par la visite, jamais par un débat au téléphone.'

// Règle fondateur (15/09/2026) : le rendez-vous ne vaut que si le DÉCIDEUR
// est là — une visite faite devant le gardien ou la bonne ne fait jamais
// avancer un dossier.
export const REGLE_VRAI_CLIENT =
  'La visite se fait avec le client lui-même — jamais le gardien ni la bonne. '
  + 'Confirmez sa présence au créneau choisi.'

// AGR532 — consignes AGRICOLES, AJOUTÉES à côté des textes du fondateur
// (jamais à leur place, jamais reformulés) : une exploitation n'a ni toit ni
// charpente, et le décideur n'est pas « la bonne ». ✎ Textes à valider par
// le fondateur (tâche manuelle) ; aucun chiffre.
export const PHASE_GUIDANCE_AGRICOLE = {
  1: PHASE_GUIDANCE[1],
  2: {
    ...PHASE_GUIDANCE[2],
    script: "Le chiffrage est basé sur ce que vous m'avez dit de votre pompe et "
      + "de votre forage ; quand le technicien passe, il mesure le niveau et le "
      + "débit de l'eau et confirme l'emplacement du champ de panneaux, pour "
      + 'verrouiller le prix, pas pour le changer.',
  },
  3: PHASE_GUIDANCE[3],
}

export const SIGNAUX_ACHAT_AGRICOLE = [
  'Questions sur le débit que la pompe donnera',
  'Questions sur la surface irriguée couverte',
  'Questions sur le forage (profondeur, niveau, autorisation)',
  "Questions sur le dossier d'aide (FDA)",
  'Questions sur les garanties',
  "Questions sur le délai d'installation",
]

export const REGLE_VRAI_CLIENT_AGRICOLE =
  "La visite se fait avec l'exploitant lui-même — jamais le gardien ni l'ouvrier. "
  + 'Confirmez sa présence au créneau choisi.'

// CIQ516 — consignes PROFESSIONNELLES (commercial / industriel), AJOUTÉES à
// côté des textes du fondateur (jamais à leur place, jamais reformulés) : un
// hôtel ou une usine n'a ni « charpente » ni « maison », et le décideur n'est
// pas « la bonne ». ✎ Textes à valider par le fondateur ; aucun chiffre.
export const PHASE_GUIDANCE_PRO = {
  1: PHASE_GUIDANCE[1],
  2: {
    ...PHASE_GUIDANCE[2],
    // CSV7 — même discours que le bandeau du PDF « Devis préliminaire — les prix pourront
    // être ajustés après la visite technique » : jamais « pas pour le changer ».
    script: 'Le devis que vous avez reçu est préliminaire, établi à partir de ce '
      + "que vous m'avez dit de votre facture. Quand le technicien passe, il "
      + "relève la structure du bâtiment, l'accès à la toiture et le tableau "
      + "électrique général, et c'est avec ça qu'on confirme le prix définitif "
      + '— il peut être ajusté.',
  },
  3: PHASE_GUIDANCE[3],
}

export const SIGNAUX_ACHAT_PRO = [
  'À vérifier : le retour sur investissement',
  'À vérifier : le financement',
  "À vérifier : l'arrêt de l'activité pendant les travaux",
  'À vérifier : l\'assurance du bâtiment',
  'À vérifier : l\'accord du propriétaire des murs',
  "À vérifier : le délai d'installation",
]

export const REGLE_VRAI_CLIENT_PRO =
  'La visite se fait avec le décideur ou son responsable technique — jamais '
  + "avec l'accueil seul. Confirmez sa présence au créneau choisi."

/** AGR532 / CIQ516 — les consignes de visite selon le segment du lead
 *  (`etape.lead_segment`, contrat `relance_etape_v2.json`) : agricole → les
 *  constantes agricoles ; commercial / industriel → les constantes
 *  professionnelles ; tout autre segment → les textes du fondateur, tels
 *  quels. */
export function guidanceVisite(segment) {
  if (SEGMENTS_PRO.includes(segment)) {
    return {
      phases: PHASE_GUIDANCE_PRO,
      signaux: SIGNAUX_ACHAT_PRO,
      regleObjection: REGLE_OBJECTION,
      regleVraiClient: REGLE_VRAI_CLIENT_PRO,
    }
  }
  if (segment === 'agricole') {
    return {
      phases: PHASE_GUIDANCE_AGRICOLE,
      signaux: SIGNAUX_ACHAT_AGRICOLE,
      regleObjection: REGLE_OBJECTION,
      regleVraiClient: REGLE_VRAI_CLIENT_AGRICOLE,
    }
  }
  return {
    phases: PHASE_GUIDANCE,
    signaux: SIGNAUX_ACHAT,
    regleObjection: REGLE_OBJECTION,
    regleVraiClient: REGLE_VRAI_CLIENT,
  }
}

// R2-04 — l'étape « Planifier la visite » (`cle` 'planifier',
// `parametres/models_relance.py CLE_PLANIFIER`) née d'une demande du CLIENT
// porte ce libellé (`crm/cadence_signaux.py LIBELLE_DEMANDE_VISITE_CLIENT`) et
// sa note « Le client a demandé une visite : <créneaux>. » (les DERNIERS
// créneaux). Le client a déjà choisi : plus de « proposez en choix alternatif ».
export const LIBELLE_DEMANDE_VISITE_CLIENT = 'Le client a demandé une visite'

/** Les créneaux demandés par le client, lus dans la note de l'étape
 *  (« jeudi 17 matin, vendredi 18 après-midi »), '' si la note n'en porte
 *  pas, `null` si l'étape n'est pas née d'une demande du client. */
export function creneauxDemandeClient(etape) {
  if (etape?.cle !== 'planifier' || etape?.libelle !== LIBELLE_DEMANDE_VISITE_CLIENT) return null
  const note = String(etape.note ?? '').trim()
  if (!note.startsWith(LIBELLE_DEMANDE_VISITE_CLIENT)) return ''
  return note.slice(LIBELLE_DEMANDE_VISITE_CLIENT.length).replace(/^\s*:\s*/, '').replace(/\.\s*$/, '').trim()
}

/** Le coaching d'une étape née d'une demande du client, ou `null` (les autres
 *  origines gardent leur coaching par phase). */
export function guidanceDemandeClient(etape) {
  const creneaux = creneauxDemandeClient(etape)
  if (creneaux == null) return null
  return {
    titre: 'Le client a demandé une visite',
    texte: creneaux
      ? `Appelez pour fixer la date parmi ses créneaux : ${creneaux}`
      : 'Appelez pour fixer la date de la visite qu’il a demandée.',
    script: null,
  }
}

// T2-05 — l'étape « Planifier la visite » close PARCE QUE la visite vient
// d'être planifiée (`crm/cadence_visite.py` : statut `annulee`, note
// `MOTIF_VISITE_PLANIFIEE` « visite planifiée ») : c'est le geste de la
// commerciale, il se lit « Faite », jamais « Annulée (moteur) ». Toute autre
// annulation moteur garde son libellé. `null` hors de ce cas.
export function libelleFaiteParPlanification(etape) {
  if (etape?.statut !== 'annulee' || etape?.cle !== 'planifier' || etape?.note !== 'visite planifiée') return null
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(etape.visite_prevue_le ?? ''))
  return m ? `Faite — visite planifiée le ${m[3]}/${m[2]}/${m[1]}` : 'Faite — visite planifiée'
}

// Statut RÉEL des visites du module `apps/visites` (VISCAD1, distinct des
// statuts RelanceEtape) — tons de badge SEULEMENT, le LIBELLÉ affiché reste
// TOUJOURS `statut_libelle` (rendu serveur, jamais réinventé ici).
export const STATUT_VISITE_TONE = {
  brouillon: 'outline',
  en_cours: 'info',
  terminee: 'success',
  validee: 'success',
  a_refaire: 'warning',
}

// Une visite compte comme « passée » (repliable avec l'historique de la
// frise) une fois son cycle terrain conclu — jamais tant qu'elle reste à
// planifier/en cours/à refaire.
export function visitePassee(visite) {
  return visite?.statut === 'terminee' || visite?.statut === 'validee'
}
