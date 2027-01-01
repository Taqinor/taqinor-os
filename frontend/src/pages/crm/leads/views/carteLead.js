// Règles PURES de la carte lead (LeadCard) : prochaine action, retard,
// ancienneté. Aucun JSX, aucun état : testées sans monter la carte.
import {
  CONTACTED_STAGE,
  FOLLOW_UP_STAGE,
  NEW_STAGE,
  PIPELINE_STAGES,
  QUOTE_SENT_STAGE,
  devisRetenu,
} from '../../../../features/crm/stages'
import { prochaineActionListe } from './prochaineActionListe'
// LB14 — rampe « rotting » réutilisée TELLE QUELLE (module pur, testable node).
// Les seuils sont indexés sur l'ORDRE de PIPELINE_STAGES (jamais une clé
// d'étape en dur) — renommer une étape reste impossible sans passer par stages.js.
import { rottingLevel, thresholdsForIndex } from '../../../../features/crm/workspace/rotting'

// LE retard de relance, pour la carte comme pour les groupes : le verdict du
// SERVEUR, en jours ouvrés. `jours_ouvres_retard` quand il est servi, sinon
// `touche_en_retard`. L'écran ne le recalcule jamais depuis une date.
export const toucheEnRetard = (lead) => (
  typeof lead?.jours_ouvres_retard === 'number'
    ? lead.jours_ouvres_retard > 0
    : !!lead?.touche_en_retard
)

// QX31 — Speed-to-lead : minutes écoulées depuis `date_creation` (timestamp
// ISO), ou null si absente/invalide. Composant présentation pure (pas de
// setInterval) : le libellé se recalcule à chaque rendu naturel de la carte
// (filtre, recherche, mise à jour du store après une action) — le board n'a
// AUCUN rafraîchissement périodique, le libellé peut donc rester figé tant
// que rien ne re-rend la carte. C'est assumé : une précision à la minute ne
// vaut pas un timer par carte.
export const minutesDepuis = (iso) => {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  const minutes = Math.floor((Date.now() - d.getTime()) / 60000)
  return minutes >= 0 ? minutes : null
}

// Libellé FR compact : « il y a 12 min », « il y a 2 h », « il y a 3 j ».
export const formatDepuis = (minutes) => {
  if (minutes < 60) return `il y a ${minutes} min`
  const heures = Math.floor(minutes / 60)
  if (heures < 24) return `il y a ${heures} h`
  const jours = Math.floor(heures / 24)
  return `il y a ${jours} j`
}

// Action suggérée selon l'étape du lead (libellé + indice « cliquable »).
// QUOTE_SENT/FOLLOW_UP sans relance → invite à planifier une relance.
export const prochaineAction = (lead) => {
  const stage = lead?.stage
  if (stage === NEW_STAGE) return { label: 'À contacter', planifier: false }
  if (stage === CONTACTED_STAGE) return { label: 'Envoyer un devis', planifier: false }
  if ((stage === QUOTE_SENT_STAGE || stage === FOLLOW_UP_STAGE) && !lead?.relance_date) {
    return { label: 'Planifier une relance', planifier: true }
  }
  return null
}

// ── LB13/LB14 — pill d'âge (rotting) : ancienneté dans l'étape courante.
//    Absorbe l'ancien « Inactif N j » + l'horloge. LB14 la teintera via
//    data-rot (workspace/rotting.js) ; ici, valeur brute neutre.
export function ancienneteEtape(lead, perdu) {
  const ageJours =
    typeof lead.stage_since_days === 'number' && lead.stage_since_days >= 0
      ? lead.stage_since_days
      : null
  // LB14 — niveau de « rotting » (ok|warning|danger) selon l'ancienneté dans
  // l'étape courante. Jamais de rot sur un lead perdu, ni sur SIGNED/COLD
  // (thresholdsForIndex renvoie null → rottingLevel = 'ok').
  const rot = perdu
    ? 'ok'
    : rottingLevel(lead.stage_since_days, thresholdsForIndex(PIPELINE_STAGES.indexOf(lead.stage)))
  return { ageJours, rot }
}

// Où en est le devis de la fiche (`devisRetenu` : le plus récent qui n'est ni
// refusé ni remplacé). Un pictogramme pour le brouillon et l'envoyé seulement :
// accepté, expiré, ou aucun devis, pas de pictogramme.
const MOTS_DEVIS = { brouillon: 'Devis en brouillon', envoye: 'Devis envoyé' }
export const etatDevisCarte = (lead) => {
  const statut = devisRetenu(lead)?.statut
  return MOTS_DEVIS[statut] ? { statut, mots: MOTS_DEVIS[statut] } : null
}

// La troisième ligne de la carte écrit elle-même « Rappel demandé » quand elle
// n'a rien de plus pressé ; sinon la carte le pose sur sa propre ligne.
export const rappelDitEnL3 = (lead, minutesNouveau) => (
  prochaineActionListe(lead).etat === 'rien'
  && !(minutesNouveau != null && !lead.next_activity)
  && !lead.parc_etat
)

// « Devis expiré » porte sur le devis le plus récent de la fiche (le premier
// servi). Il se tait quand la carte a plus pressé à dire : fiche perdue,
// relance en retard, rappel demandé.
export const devisExpireAMarquer = (lead, perdu) => (
  !perdu
  && lead?.devis?.[0]?.statut === 'expire'
  && lead.contact_preference !== 'phone_ok'
  && prochaineActionListe(lead).etat !== 'retard'
)
