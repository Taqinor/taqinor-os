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
    const cadre = cadrageZoneLibre([[...e.anneau]], clientWidth, clientHeight, e.margesPx, { zoomMax: ZOOM_MAX_FERMETURE_ATELIER });
    if (cadre) return { ...cadre, pitch: e.carte.getPitch() };
  }
  return { center: e.centre, zoom: e.anneau.length >= 3 ? zoomToFitRing([...e.anneau]) : e.carte.getZoom(), pitch: PITCH_VIEW };
}
