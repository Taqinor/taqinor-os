/**
 * WJ2 — aperçu de la capture (RoofLayout illustratif). Module à part de
 * `proposition.ts`, qui est un fichier « mur » (garde C20) et ne grossit pas.
 */
import { wattPanneauUtilisable } from './estimatorPro';
import type { RoofLayout } from './proposition';

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/** Watt-crête d'un panneau — même constante que le reste du site (roofPro2). */
export const CAPTURE_PANEL_WATT = 720;

/**
 * WJ2 — Construit un RoofLayout à un seul pan (plat, plein sud illustratif)
 * depuis un contour de toit `[[lat,lng],…]` (≥ 3 sommets, tel que renvoyé par
 * `onCaptureChange`) et un kWc cible (estimation WJ1). Renvoie `null` si le
 * contour n'a pas assez de sommets ou si le kWc n'est pas un nombre positif —
 * la page dégrade alors proprement (pas de bouton « voir les panneaux »).
 */
export function capturePreviewLayout(
  outlineLatLng: Array<[number, number]>,
  kwc: number | null,
  /** D-ACAL-169 (a) — watt relayé par l'ERP ; fini et dans [100, 1000] W, sinon 720. */
  panelWatt?: number | null,
): RoofLayout | null {
  if (!Array.isArray(outlineLatLng) || outlineLatLng.length < 3) return null;
  if (!Number.isFinite(kwc) || (kwc as number) <= 0) return null;
  const vertices: Array<[number, number]> = [];
  for (const pt of outlineLatLng) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const [lat, lng] = pt;
    if (!isFiniteNum(lat) || !isFiniteNum(lng)) continue;
    vertices.push([lng, lat]); // RoofLayoutZone attend [lng,lat]
  }
  if (vertices.length < 3) return null;
  const panneauW = wattPanneauUtilisable(panelWatt, CAPTURE_PANEL_WATT);
  const neededPanels = Math.max(1, Math.ceil(((kwc as number) * 1000) / panneauW));
  return {
    version: 1,
    zones: [
      {
        id: 'capture-preview',
        label: 'Votre toit',
        vertices,
        obstacles: [],
        roofType: 'flat',
        pitchDeg: 0,
        facingAzimuthDeg: 176, // plein sud illustratif — aucune boussole réelle à cette étape
        neededPanels,
      },
    ],
  };
}
