/**
 * ACAL1422 — la caméra après « Terminer le tracé » / « Créer le toit ».
 *
 * Site public : inchangé (cadrage plafonné à 19, vue inclinée `PITCH_VIEW`). Atelier ERP : la vue COURANTE est gardée
 * (Plan reste Plan) et le toit est cadré avec le plafond de zoom de l'atelier (`cadrageAnneaux`, même formule que
 * `cadrerToit`), au lieu de reculer à ~8 % de la carte. PUR : aucune carte, rien d'écrit au document.
 */
import { zoomToFitRing, type LngLat } from '../../lib/roof';
import { PITCH_VIEW } from './constants';
import { cadrageZoneLibre, type MargesCouvertes } from './zoneLibre';

/** Le plafond de zoom de l'atelier ERP (le même que `useAtelierBoot.js::ZOOM_MAX_CADRAGE_ATELIER`). */
export const ZOOM_MAX_FERMETURE_ATELIER = 22;

/** ACAL1422 (reprise 2) — à la fermeture du contour, la plus grande dimension du toit occupe 80 % de la plus petite cote de
 *  la zone LIBRE (jamais plus : le toit reste entièrement dans la zone libre, quelle que soit sa forme). Marges de l'étape
 *  Toit à 1440 × 900 (lues dans le CSS, pas mesurées au navigateur) : les boîtes que l'hôte mesure (`cadrageZoneLibre.js`) sont
 *  bandeau 72 / rail 92 / panneau 400 (les variables CSS `--cal-libre-*` y ajoutent l'écart de 16 : 88 / 108 / 416), et la barre
 *  d'outils posée SUR la carte, comptée dans `bas` (`cadrageZoneLibre.js:28`), mesure 84 (`bottom: 28px` + 56 de haut,
 *  `56-coque-responsive.css:107`, `50-coque-atelier.css:551`). Zone libre : 948 × 744 px (916 × 728 avec les variables).
 *  Pour qu'un toit de 9 m fasse ≥ 40 % de la largeur de la CARTE (576 px) il faut une part ≥ 0,79 de 728 px ; à 0,72 il n'en
 *  faisait que 524 (36,4 %). À 0,80 le cadrage demande 582 px : le plafond de zoom 22 (celui de MapLibre) le ramène à 579. */
export const PART_FERMETURE_ATELIER = 0.8;

export interface EntreeFermeture {
  anneau: readonly LngLat[];
  centre: LngLat;
  /** La carte : lue (taille, pente) seulement pour l'atelier ERP — le site public ne s'en sert pas. */
  carte: { getZoom(): number; getPitch(): number; getContainer(): { clientWidth: number; clientHeight: number } };
  /** Atelier ERP (vrai) ou site public (faux). */
  erp: boolean;
  /** Les pixels de la carte COUVERTS par les pièces flottantes (bandeau, rail, panneau de droite, barre du bas), tels que
   *  l'hôte les mesure (`cadrageZoneLibre.js::margesCouvertes`) : le toit est cadré dans la zone LIBRE. Absent : toute la carte. */
  margesPx?: MargesCouvertes;
}

export function cibleFermetureToit(e: EntreeFermeture): { center: LngLat; zoom: number; pitch: number } {
  if (e.erp) {
    const { clientWidth, clientHeight } = e.carte.getContainer();
    const cadre = cadrageZoneLibre([[...e.anneau]], clientWidth, clientHeight, e.margesPx, { zoomMax: ZOOM_MAX_FERMETURE_ATELIER, part: PART_FERMETURE_ATELIER });
    if (cadre) return { ...cadre, pitch: e.carte.getPitch() };
  }
  return { center: e.centre, zoom: e.anneau.length >= 3 ? zoomToFitRing([...e.anneau]) : e.carte.getZoom(), pitch: PITCH_VIEW };
}
