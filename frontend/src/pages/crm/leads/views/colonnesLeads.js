// Registre des colonnes du tableau des leads : chaque colonne est décrite UNE
// fois (nom, largeur, tri, cellule). Ajouter une colonne = ajouter une entrée :
// `texte` pour une cellule simple, `Cellule` pour un composant de LigneLead.jsx.
import {
  AideScore, CelluleActions, CelluleFacture, CelluleLead, CellulePriorite,
  CelluleProchaineActivite, CelluleRelance, CelluleResponsable, CelluleScore,
  CelluleStade, CelluleTags, CelluleTelephone,
} from './LigneLead'
import { PIPELINE_STAGES } from '../../../../features/crm/stages'
import { fullName } from './outilsLigneLead'

// Priorité : haute > normale > basse (ordre croissant = haute d'abord).
const PRIO_RANK = { haute: 0, normale: 1, basse: 2 }

// LB18 — modèle de colonnes déclaré UNE fois : alimente le `<colgroup>`
// (largeurs fixes — l'édition inline ne fait plus danser les colonnes
// voisines, P3 #14) puis, LB19, `useColumnPrefs`/`ColumnManager` (moteur
// ui/datatable, import direct — blueprint D4, zéro fork). `hideable: false`
// = colonnes cœur jamais proposées au choix (Lead/Stade/Relance/Actions) ;
// les autres reprennent EXACTEMENT l'ensemble qui portait `.m-hide` (repli
// responsive existant) — la visibilité PAR DÉFAUT du modèle est donc
// identique au rendu desktop actuel (toutes visibles).
// `tri` : comparateur ascendant d'une colonne triable ; `classeEntete` : classe
// du <th> ; `Aide` : aide contextuelle à côté du titre.
export const LIST_COLUMNS = [
  {
    id: 'lead', header: 'Lead', width: 220, hideable: false,
    classeEntete: 'lv-sticky-name', Cellule: CelluleLead,
    tri: (a, b) => fullName(a).localeCompare(fullName(b), 'fr'),
  },
  {
    id: 'stage', header: 'Stade', width: 150, hideable: false, Cellule: CelluleStade,
    tri: (a, b) =>
      PIPELINE_STAGES.indexOf(a.stage) - PIPELINE_STAGES.indexOf(b.stage),
  },
  {
    // VX47 — aide contextuelle : « d'où vient ce chiffre » n'est expliqué nulle
    // part côté écran (scoring.py reste opaque).
    id: 'score', header: 'Score', width: 90, classeEntete: 'm-hide',
    Cellule: CelluleScore, Aide: AideScore,
    tri: (a, b) => (a.score ?? 0) - (b.score ?? 0),
  },
  {
    id: 'telephone', header: 'Téléphone', width: 150, classeEntete: 'm-hide',
    Cellule: CelluleTelephone,
    tri: (a, b) =>
      (a.telephone ?? '').localeCompare(b.telephone ?? '', 'fr'),
  },
  {
    id: 'ville', header: 'Ville', width: 110, classeEntete: 'm-hide',
    texte: ({ lead }) => lead.ville || '—',
    tri: (a, b) => (a.ville ?? '').localeCompare(b.ville ?? '', 'fr'),
  },
  { id: 'facture', header: 'Facture', width: 110, classeEntete: 'm-hide', Cellule: CelluleFacture },
  {
    id: 'canal', header: 'Canal', width: 140, classeEntete: 'm-hide',
    texte: ({ canalLibelle }) => canalLibelle ?? '—',
    tri: (a, b, canaux) =>
      (canaux[a.canal] ?? '').localeCompare(canaux[b.canal] ?? '', 'fr'),
  },
  {
    id: 'owner', header: 'Responsable', width: 150, classeEntete: 'm-hide',
    Cellule: CelluleResponsable,
    tri: (a, b) =>
      (a.owner_nom ?? '').localeCompare(b.owner_nom ?? '', 'fr'),
  },
  {
    id: 'priorite', header: 'Priorité', width: 90, classeEntete: 'm-hide',
    Cellule: CellulePriorite,
    tri: (a, b) =>
      (PRIO_RANK[a.priorite] ?? 1) - (PRIO_RANK[b.priorite] ?? 1),
  },
  {
    id: 'relance', header: 'Relance', width: 120, hideable: false, Cellule: CelluleRelance,
    tri: (a, b) =>
      String(a.relance_date).localeCompare(String(b.relance_date)),
  },
  {
    id: 'next_activity', header: 'Prochaine activité', width: 190, classeEntete: 'm-hide',
    Cellule: CelluleProchaineActivite,
  },
  { id: 'tags', header: 'Tags', width: 160, classeEntete: 'm-hide', Cellule: CelluleTags },
  { id: 'actions', header: 'Actions', width: 190, hideable: false, Cellule: CelluleActions },
]

// Comparateurs ascendants par colonne triable.
export const SORTERS = Object.fromEntries(
  LIST_COLUMNS.filter((c) => c.tri).map((c) => [c.id, c.tri]),
)
