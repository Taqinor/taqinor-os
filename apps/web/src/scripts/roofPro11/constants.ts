/**
 * Constantes géométriques et de rendu partagées par les modules roofPro11.
 * Extraites de roof-tool-pro11.ts (split modulaire 2026-06-20) — valeurs INCHANGÉES.
 */
export const GOLD = '#f3cc66';
export const OBSTACLE_RED = '#ff6b6b'; // rouge des obstacles (couches 2D) — jeton partagé
export const MOROCCO_CENTER: [number, number] = [-7.09, 31.79];
export const FLOOR_HEIGHT_M = 3;
export const PITCH_VIEW = 58;
export const DECK_THK = 0.06;
export const FLOORS = 2;
export const OBSTACLE_BOX_H_M = 0.8; // hauteur du volume d'obstacle rendu en 3D
export const OBSTACLE_TAP_PX = 8; // en deçà : un clic/tap, au-delà : un glissé
export const VERTEX_GRAB_PX = 14; // rayon de saisie d'un sommet du tracé (W92, doigt ⊃ pastille)
export const DOUBLE_TAP_PX = 24; // deux taps/clics d'un même geste « terminer » : moins de 24 px d'écart (atelier et capture)
export const LAYOUT_GRAB_PX = 12; // W80 — seuil pixel du glissé-déplacer d'un panneau (touch + souris), doigt ⊃ pastille
export const DEG2RAD = Math.PI / 180;
import { WGS84_RADIUS } from '../../lib/geo';
export { WGS84_RADIUS };
export const DEG2M = DEG2RAD * WGS84_RADIUS;
