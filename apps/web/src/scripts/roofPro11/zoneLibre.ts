/**
 * Le cadrage du toit dans la zone LIBRE de la carte : les pixels couverts par les pièces flottantes (bandeau du haut, rail
 * à gauche, panneau de droite, barre d'outils en bas) sont retranchés avant de cadrer, puis le centre est décalé pour que
 * le toit se pose au milieu de la zone libre. PUR : une seule formule, partagée par `cadrageToit.ts::cadrerToit` (cadrage
 * d'une étape) et `vueFermetureToit.ts::cibleFermetureToit` (fermeture du contour) — aucune seconde formule.
 */
import { WGS84_RADIUS } from '../../lib/geo';
import { cadrageAnneaux, type LngLat, type OptionsCadrage } from '../../lib/roof';

export interface MargesCouvertes { haut: number; gauche: number; droite: number; bas: number }

// ACAL551 (reprise) — les marges que l'hôte a mesurées en dernier pour UNE carte (`apiCamera.cadrerToit`), lues par la bulle
// de cause du glissé (`silhouetteGlisse.ts`) sans passer par l'éditeur : le cadrage du toit et la bulle bornent la même zone.
const margesParCarte = new WeakMap<object, MargesCouvertes>();

/** Retient (ou oublie, `undefined`) les marges mesurées pour `carte`. */
export function retenirMargesCarte(carte: object, marges: MargesCouvertes | undefined): void {
  if (marges) margesParCarte.set(carte, marges);
  else margesParCarte.delete(carte);
}

/** Les dernières marges mesurées pour `carte`, `undefined` sans mesure (plein écran, site public). */
export const margesCarte = (carte: unknown): MargesCouvertes | undefined =>
  (carte !== null && typeof carte === 'object' ? margesParCarte.get(carte) : undefined);

/** Le centre de la carte qui place `centre` au milieu de la zone visible, décalée de (`dxPx`, `dyPx`) pixels (vers l'est,
 *  vers le bas) du centre de la carte. Vue du dessus, cap nul (mètres par pixel de MapLibre, tuiles 512 px). */
export function centreDecale(centre: LngLat, zoom: number, dxPx: number, dyPx: number): LngLat {
  const lat = centre[1];
  const metresParPixel = (2 * Math.PI * WGS84_RADIUS * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** zoom);
  const degres = (px: number, cos = 1) => (px * metresParPixel) / ((Math.PI / 180) * WGS84_RADIUS * cos);
  return [centre[0] - degres(dxPx, Math.cos((lat * Math.PI) / 180)), lat + degres(dyPx)];
}

/** Une marge bornée à 60 % de la dimension (jamais une zone libre disparue). */
export const borneMarge = (px: number | undefined, total: number): number => Math.max(0, Math.min(px ?? 0, total * 0.6));

/**
 * Cadre `anneaux` dans la zone libre d'une carte de `largeurPx` × `hauteurPx` dont `marges` est couvert. `null` sans
 * anneau d'au moins 3 sommets ou sans taille de carte (rien à cadrer, jamais une valeur inventée). Sans marge : le cadrage
 * de toute la carte, `cadrageAnneaux` tel quel.
 */
export function cadrageZoneLibre(
  anneaux: readonly LngLat[][],
  largeurPx: number,
  hauteurPx: number,
  marges: MargesCouvertes | undefined,
  options: OptionsCadrage = {},
): { center: LngLat; zoom: number } | null {
  const haut = borneMarge(marges?.haut, hauteurPx);
  const bas = borneMarge(marges?.bas, hauteurPx);
  const gauche = borneMarge(marges?.gauche, largeurPx);
  const droite = borneMarge(marges?.droite, largeurPx);
  const cible = cadrageAnneaux(anneaux, Math.max(1, largeurPx - gauche - droite), Math.max(1, hauteurPx - haut - bas), options);
  if (!cible) return null;
  const [dx, dy] = [(gauche - droite) / 2, (haut - bas) / 2];
  return dx !== 0 || dy !== 0 ? { ...cible, center: centreDecale(cible.center, cible.zoom, dx, dy) } : cible;
}
