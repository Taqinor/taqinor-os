// ENF22 — filtres du fil Historique (constante + logique pure), séparés du composant
// TimelineTab.jsx (règle react-refresh/only-export-components). L5 CRM fiche : le canal d'une entrée
// (L5F-262) et sa date en colonne vivent ici aussi, testables sans DOM.
import { dateHeureSociete, fuseauSociete, todayLocalIso } from '../../../lib/dateLocale'
// L5F-222 — quatre filtres. « Échanges » (ouvert par défaut) : ce qu'une personne a fait (ou le client). Le reste
// (champs modifiés, conception recalculée, notes du système) tient sur une ligne, et « Tout le détail » montre tout.
export const TIMELINE_FILTERS = [
  { key: 'echanges', label: 'Échanges', compte: true },
  { key: 'notes', label: 'Notes', compte: true },
  { key: 'appels', label: 'Appels', compte: true },
  { key: 'tout', label: 'Tout le détail' },
]

// Un geste du CLIENT est écrit par le système (`apps.ventes.services` → `journal_systeme`) : on le reconnaît à son
// début, celui des écrivains serveur. Il reste un échange, jamais un « événement automatique ».
const DEBUTS_ACTIONS_CLIENT = [
  'Le client ',
  'Lead rouvert — le client a recontacté',
  'Ancienne version ',
  'Rappel demandé — opposition',
]

const estActionClient = (body) => DEBUTS_ACTIONS_CLIENT.some((debut) => (body || '').startsWith(debut))
  || (body || '').includes(' a consulté la salle de vente')

export function estAutomatique(entree) {
  if (entree?.kind === 'modification') return true
  return estNoteSysteme(entree) && !entree.pinned && !entree.attachment_url && !estActionClient(entree.body)
}

export function matchesTimelineFilter(entree, filtre) {
  if (filtre === 'notes') return entree.kind === 'note' && !estNoteSysteme(entree)
  if (filtre === 'appels') return entree.kind === 'appel'
  if (filtre === 'echanges') return !estAutomatique(entree)
  return true
}

// Le nombre d'une puce : la création du lead est montrée dans « Échanges » mais ne compte pas comme un échange.
export function compterFiltre(entrees, filtre) {
  return entrees.filter((e) => matchesTimelineFilter(e, filtre) && e.kind !== 'creation').length
}

// « 14 événements automatiques (conception recalculée, champs modifiés) » : le nombre et ce qu'ils sont.
export function libelleAutomatiques(entrees) {
  const conception = entrees.filter((e) => e.field === 'conception_version')
  const champs = entrees.filter((e) => e.kind === 'modification')
  const autres = entrees.length - conception.length - champs.length
  const quoi = [
    conception.length && 'conception recalculée',
    champs.length && (champs.length > 1 ? 'champs modifiés' : 'champ modifié'),
    autres && (autres > 1 ? 'notes du système' : 'note du système'),
  ].filter(Boolean).join(', ')
  const pluriel = entrees.length > 1 ? 's' : ''
  return `${entrees.length} événement${pluriel} automatique${pluriel} (${quoi})`
}

// ── L5F-262 — le canal d'une entrée (un rond par canal, `RondCanal`) ────────
const REPONDU = new Set(['joint', 'interesse', 'refuse', 'visite_acceptee'])
const CANAL_DEVIS = {
  devis_sent: 'devis-envoye', devis_opened: 'devis-ouvert', devis_signed: 'devis-signe', devis_refused: 'devis-refuse',
}

// Une note « système » : le serveur sert `user_nom: null` (aucun auteur) ou un `field` (ex. conception recalculée).
// Clé absente = on ne sait pas : traitée comme une note écrite par une personne.
// La création du lien questionnaire est écrite au nom de qui a cliqué, mais c'est le texte du serveur.
const LIEN_QUESTIONNAIRE_RE = /^Lien questionnaire (créé|mis à jour) \(sections : /
// De même la trace d'un point de contact ajouté (`leads_views.py`, `perform_create`).
const POINT_CONTACT_RE = /^Point de contact ajouté : /
export function estNoteSysteme(entree) {
  return entree?.kind === 'note' && (Boolean(entree.field) || LIEN_QUESTIONNAIRE_RE.test(entree.body ?? '')
    || POINT_CONTACT_RE.test(entree.body ?? '')
    || ('user_nom' in entree && !entree.user_nom))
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
