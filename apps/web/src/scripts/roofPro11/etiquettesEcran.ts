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

/** Lot 52 — nom de la cote « L × l m » de la boîte d'un obstacle en 3D (obstacle3d.ts::coteBoite). */
export const NOM_COTE_BOITE = 'cote-boite';
/** Lot 52 — les quatre coins (monde) de la cote telle qu'elle est dessinée : le plan unité [0, 1]² posé par sa matrice. */
export function coinsCoteBoite(cote: THREE.Object3D): THREE.Vector3[] {
  cote.updateWorldMatrix(true, false);
  return [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => new THREE.Vector3(u, v, 0).applyMatrix4(cote.matrixWorld));
}

/** Boîte écran d'un sprite posé à plat dans le plan est/nord (un Sprite à caméra identité s'étale en ENU avant la matrice
 *  `m`, colonne-major ENU → clip) : enveloppe des quatre coins projetés. null derrière la caméra. */
export function projeterEtiquette3d(texte: string, c: { x: number; y: number; z: number }, largeurM: number, hauteurM: number,
  m: ArrayLike<number>, largeur: number, hauteur: number): BoiteEcran | null {
  return projeterCoins(texte, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => ({ x: c.x + (sx * largeurM) / 2, y: c.y + (sy * hauteurM) / 2, z: c.z })),
    m, largeur, hauteur);
}
/** Boîte écran (enveloppe) de points du monde projetés par `m` ; null si l'un est derrière la caméra. */
export function projeterCoins(texte: string, coins: readonly { x: number; y: number; z: number }[], m: ArrayLike<number>, largeur: number,
  hauteur: number): BoiteEcran | null {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const { x, y, z } of coins) {
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (!(w > 0)) return null;
    xs.push((((m[0] * x + m[4] * y + m[8] * z + m[12]) / w) * 0.5 + 0.5) * largeur);
    ys.push((0.5 - ((m[1] * x + m[5] * y + m[9] * z + m[13]) / w) * 0.5) * hauteur);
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

/** `coins` (Lot 52) : les coins monde de la cote telle qu'elle est dessinée (`coinsCoteBoite`) ; sans eux, un sprite à plat. */
export interface SpriteEcran { texte: string; x: number; y: number; z: number; largeurM: number; hauteurM: number; coins?: readonly { x: number; y: number; z: number }[] }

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
    if (e.penteDeg > 0 && s && e.m) b = s.coins ? projeterCoins(s.texte, s.coins, e.m, width, height) : projeterEtiquette3d(s.texte, s, s.largeurM, s.hauteurM, e.m, width, height);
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
      const sp = mesh.children.find((c) => c.name === NOM_COTE_BOITE && c.visible); // Lot 52
      const o = s.obstacles.find((x) => x.id === id);
      if (!sp || !o) continue;
      const coins = coinsCoteBoite(sp);
      sprites.set(id, { texte: s.dims(o), ...coins[0], largeurM: 0, hauteurM: 0, coins });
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
/** ACAL2166 — le texte de bande (« Bande technique — interdite ») ne recouvre jamais une cote : il se retire de la carte plutôt que de se superposer. */
export const REGLAGE_TEXTE_ZONE = { ...REGLAGE_ECART_TEXTE, 'text-allow-overlap': false } as const;
export function remonterEtiquettes(map: { getLayer(id: string): unknown; moveLayer(id: string): void }): void {
  for (const id of COUCHES_TEXTE_AU_DESSUS) if (map.getLayer(id)) map.moveLayer(id);
}

// ── Lot 50 (b) — UN registre des boîtes déjà posées : la pastille « Chaîne n » / « Onduleur » (sprite 3D) et la cote « 12,0 m »
// d'une arête (texte de la carte) ne se recouvrent plus. Les pastilles se posent d'abord ; la cote glisse le long de SON côté, et à
// défaut se tait : c'est la moins importante (elle redit une longueur lisible au tracé, la pastille nomme la chaîne).
type BoitesPosees = () => BoiteEcran[];
const posees = new WeakMap<object, BoitesPosees>();
/** La scène déclare, par carte, les boîtes écran (px du conteneur) de ses pastilles. */
export function declarerEtiquettesPosees(map: object, boites: BoitesPosees): void { posees.set(map, boites); }
export function etiquettesPoseesDe(map: object): BoiteEcran[] { return posees.get(map)?.() ?? []; }

const COTE_CARACTERE_PX = 7.5; // texte gras 12 px
const COTE_MARGE_X_PX = 16; // 2 × 8 px de `icon-text-fit-padding`
const COTE_HAUTEUR_PX = 12 * HAUTEUR_LIGNE + 6;
/** Boîte écran de la pilule d'une cote d'arête centrée en `centre`. */
export function boiteCoteArete(texte: string, centre: { x: number; y: number }): BoiteEcran {
  const largeur = texte.length * COTE_CARACTERE_PX + COTE_MARGE_X_PX;
  return { texte, x: centre.x - largeur / 2, y: centre.y - COTE_HAUTEUR_PX / 2, largeur, hauteur: COTE_HAUTEUR_PX };
}
const seRecouvrent = (a: BoiteEcran, b: BoiteEcran, ecart: number): boolean =>
  !(a.x >= b.x + b.largeur + ecart || b.x >= a.x + a.largeur + ecart || a.y >= b.y + b.hauteur + ecart || b.y >= a.y + a.hauteur + ecart);

/** Les positions le long de l'arête essayées dans l'ordre : le milieu, puis de plus en plus loin de chaque côté. */
const POSITIONS_SUR_ARETE = [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.12, 0.88];
/** Pour chaque cote (extrémités écran de son arête) : la fraction `t` de l'arête où la poser (0,5 = le milieu) sans recouvrir une
 *  boîte de `occupees` ni une cote déjà placée ; `null` si nulle part (la cote se tait). */
export function placerCotesAretes(cotes: readonly { texte: string; a: { x: number; y: number }; b: { x: number; y: number } }[],
  occupees: readonly BoiteEcran[], ecart = ECART_ETIQUETTES_PX): (number | null)[] {
  const prises: BoiteEcran[] = [...occupees];
  return cotes.map((c) => {
    for (const t of POSITIONS_SUR_ARETE) {
      const boite = boiteCoteArete(c.texte, { x: c.a.x + (c.b.x - c.a.x) * t, y: c.a.y + (c.b.y - c.a.y) * t });
      if (prises.some((p) => seRecouvrent(boite, p, ecart))) continue;
      prises.push(boite);
      return t;
    }
    return null;
  });
}
