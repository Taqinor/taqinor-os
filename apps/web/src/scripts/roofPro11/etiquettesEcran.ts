// ACAL2121 — où tombent, À L'ÉCRAN, les cotes « L × l m » des obstacles (contrat partagé avec la spec e2e du téléphone :
// `window.__rp9EtiquettesEcran()` → [{ texte, x, y, largeur, hauteur }] en px CSS du viewport, comme getBoundingClientRect).
import { metresParPixel, ancreCoteObstacle } from './snap';
import * as THREE from 'three';
import type { LngLat } from '../../lib/roof';

/** Écart minimal (px) entre deux libellés de la carte (cote d'obstacle, texte de bande interdite) : décidé ICI, une fois. */
export const ECART_ETIQUETTES_PX = 6;
const TAILLE_TEXTE_PX = 13; // text-size de la couche rp9-obs-label
const HAUTEUR_LIGNE = 1.2;

export interface BoiteEcran { texte: string; x: number; y: number; largeur: number; hauteur: number }

/** Boîte écran d'un sprite posé à plat dans le plan est/nord (un Sprite à caméra identité s'étale en ENU avant la matrice
 *  `m`, colonne-major ENU → clip) : enveloppe des quatre coins projetés. null derrière la caméra. */
export function projeterEtiquette3d(texte: string, c: { x: number; y: number; z: number }, largeurM: number, hauteurM: number,
  m: ArrayLike<number>, largeur: number, hauteur: number): BoiteEcran | null {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const x = c.x + (sx * largeurM) / 2;
    const y = c.y + (sy * hauteurM) / 2;
    const w = m[3] * x + m[7] * y + m[11] * c.z + m[15];
    if (!(w > 0)) return null;
    xs.push((((m[0] * x + m[4] * y + m[8] * c.z + m[12]) / w) * 0.5 + 0.5) * largeur);
    ys.push((0.5 - ((m[1] * x + m[5] * y + m[9] * c.z + m[13]) / w) * 0.5) * hauteur);
  }
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { texte, x, y, largeur: Math.max(...xs) - x, hauteur: Math.max(...ys) - y };
}

/** Vue Plan : la cote est le texte de la couche carte (taille fixe en px, posée à `DECALAGE_COTE_OBSTACLE` du centre, sous
 *  l'obstacle ou au-dessus selon `ancreCoteObstacle`). Boîte calculée avec la même formule que la couche. */
export function boiteCotePlan(texte: string, centrePx: { x: number; y: number }, r0: number, zoom: number,
  ancre: 'top' | 'bottom', largeurTexte: number): BoiteEcran {
  const decalage = 0.3 * TAILLE_TEXTE_PX + r0 * 2 * 2 ** Math.floor(zoom);
  const hauteur = TAILLE_TEXTE_PX * HAUTEUR_LIGNE;
  return { texte, x: centrePx.x - largeurTexte / 2, y: ancre === 'top' ? centrePx.y + decalage : centrePx.y - decalage - hauteur,
    largeur: largeurTexte, hauteur };
}

/** Décale `b` à la verticale (loin de `autres`) jusqu'à `ECART_ETIQUETTES_PX` de chacun de ceux qui le chevauchent. */
export function ecarterDesBandes(b: BoiteEcran, autres: readonly BoiteEcran[], ecart = ECART_ETIQUETTES_PX): BoiteEcran {
  let y = b.y;
  for (const a of autres) {
    const dehors = a.x >= b.x + b.largeur + ecart || a.x + a.largeur <= b.x - ecart;
    if (dehors || y >= a.y + a.hauteur + ecart || y + b.hauteur <= a.y - ecart) continue;
    y = y + b.hauteur / 2 < a.y + a.hauteur / 2 ? a.y - ecart - b.hauteur : a.y + a.hauteur + ecart;
  }
  return { ...b, y };
}

export interface SpriteEcran { texte: string; x: number; y: number; z: number; largeurM: number; hauteurM: number }

export interface EntreeEtiquettes {
  obstacles: readonly { id: string | number; centerLng: number; centerLat: number; lengthM: number; widthM: number }[];
  /** id → sprite de cote en 3D : position monde ENU, taille en mètres (absent = pas de sprite). */
  sprites: ReadonlyMap<string | number, SpriteEcran>;
  penteDeg: number;
  m: ArrayLike<number> | null;
  zoom: number;
  toit: readonly LngLat[];
  projeter: (p: LngLat) => { x: number; y: number };
  cadre: { left: number; top: number; width: number; height: number };
  largeurTexte: (texte: string) => number;
  dims: (o: { lengthM: number; widthM: number }) => string;
}

/** Les cotes d'obstacle VISIBLES à l'écran : sprite 3D en vue inclinée, texte de la carte en vue Plan ; seulement celles
 *  dont la boîte touche le cadre. */
export function etiquettesObstaclesEcran(e: EntreeEtiquettes): BoiteEcran[] {
  const { left, top, width, height } = e.cadre;
  const sortie: BoiteEcran[] = [];
  for (const o of e.obstacles) {
    const texte = e.dims(o);
    let b: BoiteEcran | null = null;
    const s = e.sprites.get(o.id);
    if (e.penteDeg > 0 && s && e.m) b = projeterEtiquette3d(s.texte, s, s.largeurM, s.hauteurM, e.m, width, height);
    else if (e.penteDeg <= 0) {
      const r0 = Math.hypot(o.lengthM / 2, o.widthM / 2) / metresParPixel(o.centerLat, 0);
      b = boiteCotePlan(texte, e.projeter([o.centerLng, o.centerLat]), r0, e.zoom, ancreCoteObstacle(o.centerLat, e.toit as LngLat[]), e.largeurTexte(texte));
    }
    if (!b || b.x + b.largeur <= 0 || b.y + b.hauteur <= 0 || b.x >= width || b.y >= height) continue;
    sortie.push({ ...b, x: b.x + left, y: b.y + top });
  }
  return sortie;
}

/** Ce que la scène fournit au crochet `window.__rp9EtiquettesEcran` (relu à chaque appel). */
export interface SourceCroche {
  map: { getCanvas(): HTMLCanvasElement; getPitch(): number; getZoom(): number; project(p: [number, number]): { x: number; y: number } };
  boites: ReadonlyMap<string | number, THREE.Object3D>;
  obstacles: EntreeEtiquettes['obstacles'];
  toit: readonly LngLat[];
  m: ArrayLike<number> | null;
  dims: EntreeEtiquettes['dims'];
}
type FenetreCroche = { __rp9EtiquettesEcran?: () => BoiteEcran[] };

export function installerCroche(source: () => SourceCroche): void {
  (window as unknown as FenetreCroche).__rp9EtiquettesEcran = () => {
    const s = source();
    const mesure = document.createElement('canvas').getContext('2d');
    if (mesure) mesure.font = `bold ${TAILLE_TEXTE_PX}px sans-serif`;
    const sprites = new Map<string | number, SpriteEcran>();
    for (const [id, mesh] of s.boites) {
      const sp = mesh.children.find((c) => (c as THREE.Sprite).isSprite && c.visible) as THREE.Sprite | undefined;
      const o = s.obstacles.find((x) => x.id === id);
      if (!sp || !o) continue;
      mesh.updateWorldMatrix(true, false);
      const p = sp.getWorldPosition(new THREE.Vector3());
      sprites.set(id, { texte: s.dims(o), x: p.x, y: p.y, z: p.z, largeurM: sp.scale.x, hauteurM: sp.scale.y });
    }
    return etiquettesObstaclesEcran({ obstacles: s.obstacles, sprites, penteDeg: s.map.getPitch(), m: s.m, zoom: s.map.getZoom(), toit: s.toit,
      cadre: s.map.getCanvas().getBoundingClientRect(), projeter: (p) => s.map.project(p as [number, number]),
      largeurTexte: (t) => mesure?.measureText(t).width ?? t.length * 8, dims: s.dims });
  };
}
export function retirerCroche(): void { if (typeof window !== 'undefined') delete (window as unknown as FenetreCroche).__rp9EtiquettesEcran; }

/** ACAL2121 — l'ordre des couches de texte de la carte, du plus bas au plus haut : le texte de la bande, puis la cote de
 *  l'obstacle. Ces deux couches montent AU-DESSUS de la couche 3D (ajoutée après elles, elle masquait la cote en vue Plan). */
export const COUCHES_TEXTE_AU_DESSUS = ['rp9-zones-label', 'rp9-obs-label'] as const;
/** Réglage de collision commun aux deux textes : l'écart minimal vient de `ECART_ETIQUETTES_PX`, seul. */
export const REGLAGE_ECART_TEXTE = { 'text-padding': ECART_ETIQUETTES_PX } as const;
export function remonterEtiquettes(map: { getLayer(id: string): unknown; moveLayer(id: string): void }): void {
  for (const id of COUCHES_TEXTE_AU_DESSUS) if (map.getLayer(id)) map.moveLayer(id);
}
