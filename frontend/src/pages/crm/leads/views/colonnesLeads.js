// Registre des colonnes du tableau des leads : chaque colonne est décrite UNE
// fois (nom, largeur, tri, cellule). Ajouter une colonne = ajouter une entrée :
// `texte` pour une cellule simple, `Cellule` pour un composant de LigneLead.jsx.
import {
  AideScore, CelluleActions, CelluleDernierContact, CelluleFacture, CelluleLead, CellulePriorite,
  CelluleProchaineActivite, CelluleRelance, CelluleResponsable, CelluleScore,
  CelluleStade, CelluleTags, CelluleTelephone,
} from './LigneLead'
import { PIPELINE_STAGES } from '../../../../features/crm/stages'
import { fullName } from './outilsLigneLead'
import { comparerProchaineAction } from './prochaineActionListe'

// Priorité : haute > normale > basse (ordre croissant = haute d'abord).
const PRIO_RANK = { haute: 0, normale: 1, basse: 2 }

// LB18 — modèle de colonnes déclaré UNE fois : alimente le `<colgroup>`
// (largeurs fixes) puis `useColumnPrefs`/`ColumnManager`. L'ordre est celui de
// la maquette ; `masqueeParDefaut` : au choix, absente du premier affichage.
// `hideable: false` = Nom et Étape, jamais proposées au choix.
// `tri` : comparateur ascendant ; `premierSens` : sens du premier clic ;
// `titre` : nom complet au survol ; `classeEntete` : classe du <th>.
export const LIST_COLUMNS = [
  {
    id: 'lead', header: 'Nom', width: 168, hideable: false,
    classeEntete: 'lv-sticky-name', Cellule: CelluleLead,
    tri: (a, b) => fullName(a).localeCompare(fullName(b), 'fr'),
  },
  {
    id: 'ville', header: 'Ville', width: 78, classeEntete: 'm-hide',
    texte: ({ lead }) => lead.ville || '—',
    tri: (a, b) => (a.ville ?? '').localeCompare(b.ville ?? '', 'fr'),
  },
  {
    id: 'stage', header: 'Étape', width: 144, hideable: false, Cellule: CelluleStade,
    tri: (a, b) =>
      PIPELINE_STAGES.indexOf(a.stage) - PIPELINE_STAGES.indexOf(b.stage),
  },
  {
    id: 'next_activity', header: 'Prochaine action', width: 192, classeEntete: 'm-hide',
    Cellule: CelluleProchaineActivite, tri: comparerProchaineAction,
  },
  {
    id: 'telephone', header: 'Téléphone', width: 146, classeEntete: 'm-hide',
    Cellule: CelluleTelephone,
    tri: (a, b) =>
      (a.telephone ?? '').localeCompare(b.telephone ?? '', 'fr'),
  },
  {
    id: 'owner', header: 'Suivi par', width: 130, classeEntete: 'm-hide',
    Cellule: CelluleResponsable,
    tri: (a, b) =>
      (a.owner_nom ?? '').localeCompare(b.owner_nom ?? '', 'fr'),
  },
  {
    id: 'facture', header: 'Hiver, MAD', titre: "Facture d'hiver, en MAD par mois",
    width: 86, classeEntete: 'm-hide lv-dte', Cellule: CelluleFacture,
  },
  {
    // Décision du fondateur : hors des colonnes par défaut tant que la liste
    // ne sert pas la date ; « Colonnes » permet de l'ajouter.
    id: 'dernier_contact', header: 'Dernier contact', width: 108, masqueeParDefaut: true,
    classeEntete: 'm-hide lv-dte', Cellule: CelluleDernierContact,
  },
  {
    // VX47 — aide contextuelle : « d'où vient ce chiffre » n'est expliqué nulle
    // part côté écran (scoring.py reste opaque).
    id: 'score', header: 'Score', width: 90, classeEntete: 'm-hide', masqueeParDefaut: true,
    Cellule: CelluleScore, Aide: AideScore, premierSens: 'desc',
    tri: (a, b) => (a.score ?? 0) - (b.score ?? 0),
  },
  {
    id: 'canal', header: 'Canal', width: 140, classeEntete: 'm-hide', masqueeParDefaut: true,
    texte: ({ canalLibelle }) => canalLibelle ?? '—',
    tri: (a, b, canaux) =>
      (canaux[a.canal] ?? '').localeCompare(canaux[b.canal] ?? '', 'fr'),
  },
  {
    id: 'priorite', header: 'Priorité', width: 90, classeEntete: 'm-hide', masqueeParDefaut: true,
    Cellule: CellulePriorite,
    tri: (a, b) =>
      (PRIO_RANK[a.priorite] ?? 1) - (PRIO_RANK[b.priorite] ?? 1),
  },
  {
    id: 'relance', header: 'Relance', width: 120, masqueeParDefaut: true, Cellule: CelluleRelance,
    tri: (a, b) =>
      String(a.relance_date).localeCompare(String(b.relance_date)),
  },
  {
    id: 'tags', header: 'Tags', width: 160, classeEntete: 'm-hide', masqueeParDefaut: true,
    Cellule: CelluleTags,
  },
  // Décision du fondateur : « Actions » est affichée d'emblée, au téléphone
  // aussi (la maquette ne la montre pas). « Colonnes » permet de la masquer.
  { id: 'actions', header: 'Actions', width: 114, Cellule: CelluleActions },
]

// Comparateurs ascendants par colonne triable.
export const SORTERS = Object.fromEntries(
  LIST_COLUMNS.filter((c) => c.tri).map((c) => [c.id, c.tri]),
)
