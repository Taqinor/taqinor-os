/**
 * Lot 13 (seuil) — la grille RETENUE sous le seuil d'accès solaire : le pavage privé des emplacements écartés.
 * L'optimiseur rend CETTE grille par le chemin ordinaire de `scene3d::renderScene` (sans jeu de cellules) : le plan,
 * le compte (`layoutOptimalCount`) et l'état de disposition mémorisés — donc exportés par `serializeLayout` et écrits
 * à l'enregistrement — sont ceux de la pose DESSINÉE, jamais ceux d'avant le seuil. Les cellules sont copiées : un
 * décalage de remplissage appliqué au plan ne touche pas le pavage d'origine.
 */
import type { PanelGrid } from '../../lib/estimatorBrainV2';

export function grilleSansEcartes(grid: PanelGrid, ecartes: ReadonlySet<number>): PanelGrid {
  const panels = grid.panels.filter((_, i) => !ecartes.has(i)).map((p) => ({ ...p }));
  const kwc = grid.panels.length > 0 ? (grid.kwc * panels.length) / grid.panels.length : 0;
  return { ...grid, panels, count: panels.length, kwc };
}
