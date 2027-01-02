// Cycle de vie des tickets SAV — couche INDÉPENDANTE de l'entonnoir lead
// (STAGES.py) et des statuts de document devis/facture. Liste FERMÉE, en ordre
// d'entonnoir. « annulé » est un drapeau (avec motif), pas une étape.

import { lireConfigStatuts, trierPar } from './listesCommun.js'

export const TICKET_STATUSES = [
  'nouveau',
  'planifie',
  'en_cours',
  'resolu',
  'cloture',
]

export const TICKET_STATUS_LABELS = {
  nouveau: 'Nouveau',
  planifie: 'Planifié',
  en_cours: 'En cours',
  resolu: 'Résolu',
  cloture: 'Clôturé',
}

export const TICKET_STATUS_COLORS = {
  nouveau: '#64748b',
  planifie: '#3b82f6',
  en_cours: '#f59e0b',
  resolu: '#16a34a',
  cloture: '#15803d',
}

export const TICKET_OPEN_STATUSES = ['nouveau', 'planifie', 'en_cours']

export const TICKET_TYPES = [
  { value: 'correctif', label: 'Correctif' },
  { value: 'preventif', label: 'Préventif' },
]
export const TICKET_TYPE_LABELS = { correctif: 'Correctif', preventif: 'Préventif' }

export const TICKET_PRIORITES = [
  { value: 'basse', label: 'Basse' },
  { value: 'normale', label: 'Normale' },
  { value: 'haute', label: 'Haute' },
  { value: 'urgente', label: 'Urgente' },
]
export const TICKET_PRIORITE_LABELS = {
  basse: 'Basse', normale: 'Normale', haute: 'Haute', urgente: 'Urgente',
}
// Libellé du bouton de priorité en lot (TICKET_PRIORITES = objets {value,label}).
export const prioriteBulkLabel = (p) => `Priorité → ${p.label}`
const PRIO_RANK = { basse: 0, normale: 1, haute: 2, urgente: 3 }

export const SOUS_GARANTIE_OPTIONS = [
  { value: 'oui', label: 'Oui' },
  { value: 'non', label: 'Non' },
  { value: 'a_determiner', label: 'À déterminer' },
]
export const SOUS_GARANTIE_LABELS = {
  oui: 'Oui', non: 'Non', a_determiner: 'À déterminer',
}

// ── Couche de configuration N58 (libellé/ordre/visibilité, par société) ──────
// PUREMENT COSMÉTIQUE : surcharge le libellé affiché et l'ordre d'affichage,
// JAMAIS les clés canoniques (`TICKET_STATUSES`) ni la machine à états. Tant
// qu'aucune config n'est chargée, tout retombe sur les défauts codés en dur.
let _configLabels = null // { cle: libelle }
let _configOrder = null // { cle: ordre }

// Applique la liste effective renvoyée par l'API
// (parametresApi.getStatutsEffective('sav')). `null`/`[]` = réinitialise.
export function applyTicketStatutConfig(rows) {
  [_configLabels, _configOrder] = lireConfigStatuts(rows, TICKET_STATUSES)
}

export function statusLabel(key) {
  if (_configLabels && _configLabels[key]) return _configLabels[key]
  return TICKET_STATUS_LABELS[key] ?? key ?? '—'
}
export function statusColor(key) {
  return TICKET_STATUS_COLORS[key] ?? '#64748b'
}

// Position dans l'entonnoir — pour TRIER les statuts dans l'ordre du funnel,
// jamais alphabétiquement. Les inconnus vont en fin. L'ordre configuré (N58)
// surcharge l'ordre canonique pour l'AFFICHAGE uniquement.
export function statusOrder(key) {
  if (_configOrder && typeof _configOrder[key] === 'number') return _configOrder[key]
  const i = TICKET_STATUSES.indexOf(key)
  return i === -1 ? TICKET_STATUSES.length : i
}

export const EMPTY_TICKET_FILTERS = {
  q: '',
  statut: '',
  type: '',
  priorite: '',
  technicien: '',
  sous_garantie: '',
  ouvert: 'ouverts', // 'ouverts' | 'tous'
  annule: '', // '' (sans annulés en mode ouvert) | 'only' | 'sans'
  urgent_garantie: false, // puce « urgent & sous garantie »
}

export function filterTickets(items, filters) {
  const f = { ...EMPTY_TICKET_FILTERS, ...(filters ?? {}) }
  const q = f.q.trim().toLowerCase()
  return (items ?? []).filter((it) => {
    // Filtre d'annulation explicite (le backend supporte ?annule=only|sans).
    if (f.annule === 'only' && !it.annule) return false
    if (f.annule === 'sans' && it.annule) return false
    if (f.ouvert === 'ouverts'
        && (!TICKET_OPEN_STATUSES.includes(it.statut)
            || (it.annule && f.annule !== 'only'))) return false
    if (f.statut && it.statut !== f.statut) return false
    if (f.type && it.type !== f.type) return false
    if (f.priorite && it.priorite !== f.priorite) return false
    if (f.technicien && (it.technicien_nom ?? '') !== f.technicien) return false
    if (f.sous_garantie && (it.sous_garantie_effectif ?? '') !== f.sous_garantie) return false
    // Puce rapide « urgent & sous garantie » : priorité haute/urgente ET
    // garantie effective = oui.
    if (f.urgent_garantie
        && !(['haute', 'urgente'].includes(it.priorite)
             && (it.sous_garantie_effectif ?? '') === 'oui')) return false
    if (!q) return true
    return (
      (it.reference ?? '').toLowerCase().includes(q) ||
      (it.client_nom ?? '').toLowerCase().includes(q) ||
      (it.installation_reference ?? '').toLowerCase().includes(q) ||
      (it.description ?? '').toLowerCase().includes(q)
    )
  })
}

// ── L298 — âge / SLA d'un ticket (calculé à la lecture, sans planificateur) ──
// Jours écoulés depuis date_ouverture (ou date_creation en repli). Null si
// aucune date exploitable. Âge purement informatif (le retard SLA vient du serveur).
export function ticketAgeDays(ticket, now = new Date()) {
  const raw = ticket?.date_ouverture || ticket?.date_creation
  if (!raw) return null
  const d = new Date(`${String(raw).slice(0, 10)}T00:00:00`)
  if (Number.isNaN(d.getTime())) return null
  const days = Math.floor((now - d) / 86400000)
  return days < 0 ? 0 : days
}

// ── L306/L314 — comptes par statut (ordre d'entonnoir respecté) ──────────────
// Retourne [{ key, label, count }] pour les 5 statuts canoniques, triés funnel.
export function statusCounts(items) {
  const counts = {}
  for (const k of TICKET_STATUSES) counts[k] = 0
  for (const it of items ?? []) {
    if (it && Object.prototype.hasOwnProperty.call(counts, it.statut)) {
      counts[it.statut] += 1
    }
  }
  return [...TICKET_STATUSES]
    .sort((a, b) => statusOrder(a) - statusOrder(b))
    .map((key) => ({ key, label: statusLabel(key), count: counts[key] }))
}

// ACSV106 — les compteurs comptent INDÉPENDAMMENT du filtre de statut et du
// filtre « Ouverts seulement » (sinon « Résolu » lisait toujours 0) ; les autres
// filtres s'appliquent, les annulés restent exclus sauf filtre d'annulation.
export function statusCountsIndependants(items, filters) {
  return statusCounts(filterTickets(items, { ...filtresToutesColonnes(filters), statut: '' }))
}

// Le Kanban montre TOUS les statuts en colonnes : même population que les compteurs,
// sinon « Résolu » lit 0 dans sa colonne et 2 au compteur juste au-dessus.
export function filtresToutesColonnes(filters) {
  const f = { ...EMPTY_TICKET_FILTERS, ...(filters ?? {}) }
  return { ...f, ouvert: 'tous', annule: f.annule || (f.ouvert === 'ouverts' ? 'sans' : '') }
}

// ACSV106 — clic sur un compteur : (dé)sélectionne le statut ; un statut hors
// « ouverts » bascule l'affichage sur « Tous » pour que la liste le montre.
export function filtresPourStatut(filters, statut) {
  const cible = filters.statut === statut ? '' : statut
  const ouvert = cible && !TICKET_OPEN_STATUSES.includes(cible) ? 'tous' : filters.ouvert
  return { ...filters, statut: cible, ouvert }
}

// Tri funnel-aware : par statut (ordre d'entonnoir) ou par priorité, sinon clé.
export function sortTickets(items, key, dir) {
  if (key === 'statut') return trierPar(items, dir, (t) => statusOrder(t.statut))
  if (key === 'priorite') return trierPar(items, dir, (t) => PRIO_RANK[t.priorite] ?? 1)
  return trierPar(items, dir, (t) => t[key] ?? '')
}

/* T4-U2-016 — le droit « gérer le SAV » (`sav_gerer`, grille des rôles) ouvre un ticket ; rôles qui le portent PAR
   DÉFAUT (apps/roles/permissions_registre.py) — la grille reste modifiable dans Paramètres. Une seule phrase, lue par la
   liste des tickets (/sav) et par la fiche du chantier (onglet « Interventions ») : plus de renvoi circulaire. */
export const SAV_CREATION_RESERVEE = 'Ouvrir un ticket SAV est réservé aux rôles qui ont le droit « Gérer le SAV » '
  + '(par défaut : Directeur, Administrateur, Commercial responsable, techniciens). Demandez-le à l’un d’eux, ou à '
  + 'l’administrateur d’ajouter ce droit à votre rôle (Paramètres → Rôles).'

/** La phrase de la liste des tickets VIDE : filtres, droit d'ouvrir un ticket (où), ou pas (qui peut). */
export function descriptionListeVide(avecFiltres, peutOuvrir) {
  if (avecFiltres) return 'Aucun ticket ne correspond aux filtres.'
  return peutOuvrir
    ? "Aucun ticket ouvert pour le moment. Un ticket s'ouvre depuis la fiche du chantier, onglet « Interventions »."
    : `Aucun ticket ouvert pour le moment. ${SAV_CREATION_RESERVEE}`
}
