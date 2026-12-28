// Règles PURES de la carte lead (LeadCard) : signal, prochaine action, retard,
// ancienneté. Aucun JSX, aucun état : testées sans monter la carte.
import {
  CONTACTED_STAGE,
  FOLLOW_UP_STAGE,
  NEW_STAGE,
  PIPELINE_STAGES,
  QUOTE_SENT_STAGE,
} from '../../../../features/crm/stages'
// LB14 — rampe « rotting » réutilisée TELLE QUELLE (module pur, testable node).
// Les seuils sont indexés sur l'ORDRE de PIPELINE_STAGES (jamais une clé
// d'étape en dur) — renommer une étape reste impossible sans passer par stages.js.
import { rottingLevel, thresholdsForIndex } from '../../../../features/crm/workspace/rotting'
import { fuseauMaroc, todayLocalIso } from '../../../../lib/dateLocale'

export const formatDateFr = (iso) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('fr-FR')

// F5/MRY16 — vrai si `iso` tombe le même JOUR qu'aujourd'hui, en Casablanca
// (jamais le fuseau du navigateur — même motif que heureToucheFr ci-dessous).
// `en-CA` formate nativement en AAAA-MM-JJ : deux jours se comparent alors
// par simple égalité de chaîne (même patron que jourPasse plus bas).
export const estAujourdhuiCasa = (iso) => {
  const t = new Date(iso)
  if (Number.isNaN(t.getTime())) return false
  const jour = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: fuseauMaroc(d) }).format(d)
  return jour(t) === jour(new Date())
}

// MRY16 — heure Casablanca de la prochaine touche de cadence (comme
// `RelancesDuJourWidget.jsx heureDue`, fuseau EXPLICITE — jamais l'heure
// locale du navigateur). `null` si absente/invalide (aucune touche program-
// mée pour ce lead, le badge ne rend alors rien). F5 — une touche qui n'est
// PAS aujourd'hui ajoute le jour de semaine court devant l'heure (« lun.
// 08:30 »), sinon un badge affichant seulement une heure passée pouvait se
// lire comme « en retard aujourd'hui » alors qu'elle vise un autre jour ;
// une touche du jour garde l'heure seule (le cas le plus fréquent).
export const heureToucheFr = (iso) => {
  if (!iso) return null
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return null
  const heure = new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit', minute: '2-digit', timeZone: fuseauMaroc(t),
  }).format(t)
  if (estAujourdhuiCasa(iso)) return heure
  const jourCourt = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'short', timeZone: fuseauMaroc(t),
  }).format(t)
  return `${jourCourt} ${heure}`
}

// Vrai si le jour `AAAA-MM-JJ` précède le jour du MAROC, jamais celui du poste.
// Ne dit PAS qu'un lead est en retard : seul `toucheEnRetard` le dit.
export const jourPasse = (iso) => iso < todayLocalIso()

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

/* APX2 — LE BUDGET DE SIGNAUX (fondateur 2026-08-01, « we see a lot of leads
   at once »).
   ---------------------------------------------------------------------------
   La carte au repos tient en TROIS lignes ≤76 px. Le contrat LB13 « 4 zones »
   est explicitement REMPLACÉ : rien ne disparaît, tout se CONDENSE.

   La règle dure : la ligne d'action (précédence D3, inchangée) doit rester
   DISTINGUABLE SANS SURVOL. On ne peut donc pas simplement la cacher — son
   TEXTE part dans la zone révélée, mais son ÉTAT reste au repos sous forme
   d'une icône colorée sur L2, jamais supprimée. `signalFor` est la fonction
   pure qui traduit la ligne d'action en {tone, glyph, label} : une seule
   source pour le texte révélé ET l'icône au repos — impossible qu'ils
   divergent. */
export const SIGNAL_TONES = {
  perdu: 'perdu',
  danger: 'danger',
  warning: 'warning',
  info: 'info',
  success: 'success',
  muted: 'muted',
}

/** signalFor — état condensé de la ligne d'action (même précédence que le
    rendu ci-dessous). Retourne null quand il n'y a RIEN à signaler. */
export function signalFor({ perdu, relanceEnRetard, rappelDemande, dernierDevisExpire, nextActivityState, slaMinutes, slaEnRetard, factureManquante, action }) {
  if (perdu) return { tone: SIGNAL_TONES.perdu, glyph: '✗', label: 'Perdu' }
  if (relanceEnRetard) return { tone: SIGNAL_TONES.danger, glyph: '⚠', label: 'Relance en retard' }
  if (rappelDemande) return { tone: SIGNAL_TONES.info, glyph: '☎', label: 'Rappel demandé' }
  if (dernierDevisExpire) return { tone: SIGNAL_TONES.warning, glyph: '⌛', label: 'Devis expiré' }
  if (nextActivityState) {
    const tone = nextActivityState === 'overdue'
      ? SIGNAL_TONES.danger
      : nextActivityState === 'today' ? SIGNAL_TONES.warning : SIGNAL_TONES.success
    return { tone, glyph: '⏰', label: 'Activité planifiée' }
  }
  if (slaMinutes != null) {
    return {
      tone: slaEnRetard ? SIGNAL_TONES.danger : SIGNAL_TONES.warning,
      glyph: '⏱',
      label: 'À contacter — premier contact en attente',
    }
  }
  if (factureManquante) return { tone: SIGNAL_TONES.warning, glyph: '↯', label: 'Facture à renseigner' }
  if (action) return { tone: SIGNAL_TONES.muted, glyph: '→', label: action.label }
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
