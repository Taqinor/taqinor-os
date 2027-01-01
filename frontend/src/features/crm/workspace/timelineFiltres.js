// ENF22 — filtres du fil Historique (constante + logique pure), séparés du composant
// TimelineTab.jsx (règle react-refresh/only-export-components). L5 CRM fiche : le canal d'une entrée
// (L5F-262) et sa date en colonne vivent ici aussi, testables sans DOM.
import { dateHeureSociete, fuseauSociete, todayLocalIso } from '../../../lib/dateLocale'
export const TIMELINE_FILTERS = [
  { key: 'tous', label: 'Tous' },
  { key: 'notes', label: 'Notes' },
  { key: 'appels', label: 'Appels' },
  { key: 'emails', label: 'E-mails' },
  { key: 'devis', label: 'Devis' },
  { key: 'systeme', label: 'Système' },
]

// Ce que le CLIENT fait sur la page publique de son devis est écrit au chatter du lead en note SYSTÈME (kind « note »,
// aucun `field`) : seul le début du corps le distingue (apps/crm : devis_chatter.noter_devis_ouvert / noter_devis_reouvert,
// cadence_signaux.noter_version_remplacee_ouverte / notifier_signal_lecture / notify_client_contact_request,
// ventes.domain.declin_client.note_declin). Le filtre « Devis » les laisse passer — les entrées DÉJÀ stockées en
// production portent ces mêmes débuts, donc aucune réparation de données.
const DEBUTS_ACTIONS_CLIENT_DEVIS = [
  'Le client a ouvert le devis',
  'Le client a rouvert le devis',
  'Le client a commencé à lire la proposition',
  'Le client relit la section',
  'Le client demande à être contacté',
  'Le client décline la proposition',
  'Ancienne version ',
  'Rappel demandé — opposition',
]

function estActionClientSurDevis(kind, body) {
  return kind === 'note' && typeof body === 'string'
    && DEBUTS_ACTIONS_CLIENT_DEVIS.some((debut) => body.startsWith(debut))
}

// Logique pure co-localisée (même motif que `ChatterTimeline.parseMarketingTouch`) :
// testable sans DOM, sans réseau. `body` (optionnel) : le corps de l'entrée, lu seulement par le filtre « Devis ».
export function matchesTimelineFilter(kind, filterKey, body) {
  switch (filterKey) {
    case 'notes': return kind === 'note'
    case 'appels': return kind === 'appel'
    case 'emails': return kind === 'email'
    case 'devis': return (typeof kind === 'string' && kind.startsWith('devis_')) || estActionClientSurDevis(kind, body)
    case 'systeme': return kind === 'creation' || kind === 'modification'
    default: return true
  }
}

// ── L5F-262 — le canal d'une entrée (un rond par canal, `RondCanal`) ────────
const REPONDU = new Set(['joint', 'interesse', 'refuse', 'visite_acceptee'])
const CANAL_DEVIS = {
  devis_sent: 'devis-envoye', devis_opened: 'devis-ouvert', devis_signed: 'devis-signe', devis_refused: 'devis-refuse',
}

// Une note « système » : le serveur sert `user_nom: null` (aucun auteur) ou un `field` (ex. conception recalculée).
// Clé absente = on ne sait pas : traitée comme une note écrite par une personne.
export function estNoteSysteme(entree) {
  return entree?.kind === 'note' && (Boolean(entree.field) || ('user_nom' in entree && !entree.user_nom))
}

export function canalDeEntree(entree) {
  const kind = entree?.kind
  if (kind === 'appel') {
    if (entree.outcome === 'non_joint') return 'appel-sans-reponse'
    return REPONDU.has(entree.outcome) ? 'appel-repondu' : 'appel'
  }
  if (kind === 'note') {
    if (entree.pinned) return 'epinglee'
    return estNoteSysteme(entree) ? 'auto' : 'note'
  }
  if (kind === 'modification') return 'auto'
  if (kind === 'whatsapp' || kind === 'email' || kind === 'creation') return kind
  return CANAL_DEVIS[kind] ?? 'inconnu'
}

// ── La date d'une entrée, en colonne : « Ven. 25 » puis « 16:50 » ───────────
const JOURS = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.']
const DATE_NUE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1)

// Le jour civil d'un instant dans le fuseau de la société (une date nue est déjà un jour civil : jamais lue en UTC).
function jourCivil(iso, fuseau) {
  const nue = typeof iso === 'string' ? DATE_NUE_RE.exec(iso) : null
  if (nue) return { d: new Date(Number(nue[1]), Number(nue[2]) - 1, Number(nue[3])), nue: true }
  const instant = new Date(iso)
  if (Number.isNaN(instant.getTime())) return null
  const [an, mois, jour] = todayLocalIso(instant, fuseauSociete(instant, fuseau)).split('-').map(Number)
  return { d: new Date(an, mois - 1, jour), nue: false, instant }
}

export function horodatage(iso) {
  const t = Date.parse(DATE_NUE_RE.test(iso ?? '') ? `${iso}T00:00:00` : iso)
  return Number.isNaN(t) ? 0 : t
}

export function dateEnColonne(iso, fuseau) {
  const civil = jourCivil(iso, fuseau)
  if (!civil) return { jour: '', heure: '', titre: undefined, mois: '', moisEcrit: '', court: '' }
  const { d, nue, instant } = civil
  return {
    jour: `${JOURS[d.getDay()]} ${d.getDate()}`,
    heure: nue ? '' : instant.toLocaleTimeString('fr-FR', {
      hour: '2-digit', minute: '2-digit', timeZone: fuseauSociete(instant, fuseau),
    }),
    titre: nue ? d.toLocaleDateString('fr-FR') : dateHeureSociete(instant, fuseau),
    mois: `${d.getFullYear()}-${d.getMonth()}`,
    moisEcrit: majuscule(d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })),
    court: d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }),
  }
}
