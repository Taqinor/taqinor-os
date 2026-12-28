// LB52 — construction PURE des facettes de filtres actifs (chips
// « Dimension : valeur ✕ », patron Odoo web.SearchBar.Facets) : partagée par
// la rangée facettes desktop CONDITIONNELLE (LeadsPage — rend `null` à vide,
// patron Twenty ViewBarDetails/Linear) et le panneau Filtres mobile
// (FilterBar). Zéro React — testable `node --test`.
// Exclues : `q` (déjà dans l'input), `vue` et `mesLeads` (portés par la
// rangée des vues). Les filtres rapides du panneau ont leur facette.
import {
  EMPTY_FILTERS, PRIORITE_LABELS, SANS_RESPONSABLE, STAGE_LABELS, TYPE_INSTALLATION_LABELS,
} from '../../../features/crm/stages'

export const RELANCE_LABELS = {
  aujourdhui: "Aujourd'hui",
  retard: 'En retard',
  semaine: 'Cette semaine',
}

export function buildLeadFacets(filters, canalOptions = []) {
  const facets = []
  if (filters.stage) facets.push({ key: 'stage', dim: 'Étape', label: STAGE_LABELS[filters.stage] ?? filters.stage })
  if (filters.type_installation) facets.push({ key: 'type_installation', dim: 'Marché', label: TYPE_INSTALLATION_LABELS[filters.type_installation] ?? filters.type_installation })
  if (filters.canal) facets.push({ key: 'canal', dim: 'Canal', label: canalOptions.find((o) => o.value === filters.canal)?.label ?? filters.canal })
  if (filters.contact_preference) facets.push({ key: 'contact_preference', dim: 'Contact', label: filters.contact_preference === 'phone_ok' ? 'Rappel demandé' : 'WhatsApp uniquement' })
  if (filters.owner) facets.push({ key: 'owner', dim: 'Responsable', label: filters.owner === SANS_RESPONSABLE ? 'Sans responsable' : filters.owner })
  if (filters.ville) facets.push({ key: 'ville', dim: 'Ville', label: filters.ville })
  if (filters.priorite) facets.push({ key: 'priorite', dim: 'Priorité', label: PRIORITE_LABELS[filters.priorite] ?? filters.priorite })
  if (filters.tag) facets.push({ key: 'tag', dim: 'Tag', label: filters.tag })
  if (filters.relance) facets.push({ key: 'relance', dim: 'Relance', label: RELANCE_LABELS[filters.relance] ?? filters.relance })
  if (filters.touche) facets.push({ key: 'touche', dim: 'Touche', label: filters.touche === 'due' ? 'Due' : 'En retard' })
  if (filters.tentatives) facets.push({ key: 'tentatives', dim: 'Tentatives', label: '≥ 7' })
  if (filters.perdus !== EMPTY_FILTERS.perdus) facets.push({ key: 'perdus', dim: 'Perdus', label: filters.perdus === 'avec' ? 'Avec' : filters.perdus === 'sans' ? 'Sans' : 'Seuls' })
  if (filters.score) facets.push({ key: 'score', dim: 'Score', label: filters.score === 'chaud' ? 'Chaud' : 'Froid' })
  if ((filters.archived ?? 'actifs') !== EMPTY_FILTERS.archived) facets.push({ key: 'archived', dim: 'Archivés', label: filters.archived === 'tous' ? 'Inclus' : 'Seuls' })
  return facets
}

export default buildLeadFacets
