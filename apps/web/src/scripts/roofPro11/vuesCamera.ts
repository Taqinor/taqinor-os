// ACAL435 — cinq vues de caméra prêtes (Dessus, Sud, 3/4, Face aux panneaux).
// `cibleVue` est PURE (aucune valeur de données) ; `appliquerVue` pose la cible sur la carte,
// en 600 ms, ou instantanément sous `prefers-reduced-motion`.
import { PITCH_VIEW } from './constants';

export type NomVue = 'dessus' | 'sud' | 'trois-quarts' | 'face-panneaux' | 'client';
export const CAP_TROIS_QUARTS_DEG = 45;
/** ACAL1314 / ACAL1838 (maquette v2) — « Montrer au client » : presque à hauteur d'homme, face aux panneaux, décalé pour voir
 *  aussi le pignon de droite (l'égout du dessin descend de 12° et le pignon remonte de 18° : ≈ 70° d'inclinaison, 32° d'écart). */
export const PITCH_CLIENT = 68;
export const ECART_CLIENT_DEG = 32;
export const DUREE_VUE_MS = 600;

export function cibleVue(nom: NomVue, azimutPanDeg: number): { pitch: number; bearing: number } {
  switch (nom) {
    case 'dessus':
      return { pitch: 0, bearing: 0 };
    case 'sud':
      return { pitch: PITCH_VIEW, bearing: 0 };
    case 'trois-quarts':
      return { pitch: PITCH_VIEW, bearing: CAP_TROIS_QUARTS_DEG };
    case 'client':
      return { pitch: PITCH_CLIENT, bearing: (((azimutPanDeg + 180 - ECART_CLIENT_DEG) % 360) + 360) % 360 };
    case 'face-panneaux':
      return { pitch: PITCH_VIEW, bearing: (((azimutPanDeg + 180) % 360) + 360) % 360 };
  }
}

interface CarteCamera {
  jumpTo(o: { pitch: number; bearing: number }): unknown;
  easeTo(o: { pitch: number; bearing: number; duration: number; essential?: boolean }): unknown;
}

export function appliquerVue(map: CarteCamera, nom: NomVue, azimutPanDeg: number, reducedMotion: boolean): void {
  const cible = cibleVue(nom, azimutPanDeg);
  if (reducedMotion) map.jumpTo(cible);
  else map.easeTo({ ...cible, duration: DUREE_VUE_MS, essential: true });
}
