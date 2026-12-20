// ACAL1820 — la BOÎTE d'un obstacle de toiture (zone active et zones voisines : une définition). Volume semi-transparent
// à la vraie taille, arêtes visibles. Dans l'atelier ERP (`ombres`) : posée SUR la dalle (un pan en pente la relève ;
// elle était enfouie sous le plan incliné) et elle PORTE et REÇOIT les ombres du soleil affiché (LANGAGE.md § 4 :
// « sur la carte, chaque objet porte l'ombre du soleil affiché »). Site public : la boîte d'avant, inchangée.
import * as THREE from 'three';
import { OBSTACLE_BOX_H_M } from './constants';
import { PENTE_HAUTEURS_PLEINES_DEG } from './oeilCamera'; // ACAL2069
import { CALQUE_COTE_OBSTACLE } from './cotesAretes'; // ACAL2143
export { obstaclesSurLeToit, pansDuToit } from './obstacleHorsToit'; // ACAL2143 — hors du toit : aucun volume

export interface PoseObstacle {
  /** Centre de l'obstacle dans le repère de la scène (m). */
  x: number;
  y: number;
  /** Hauteur de la face haute du mur (m) — l'assise d'avant. */
  murM: number;
  /** Dessus de la dalle (m), quand l'hôte la connaît : une valeur (au centre), ou le plan `(x, y) => z` de la dalle — la
   *  boîte s'assoit alors au coin le plus BAS de son emprise (obstacle 3D : sur un pan en pente, elle ne flotte plus côté égout). */
  dessusDalleM?: number | ((x: number, y: number) => number) | null;
  teinte: number;
  opacite: number;
  opaciteAretes?: number;
  /** Atelier ERP : assise sur la dalle + ombres portées et reçues. */
  ombres: boolean;
}

/** ACAL2143 — nom des dalles de la scène (pan actif, pans voisins, pans nus) : la surface RÉELLE où s'assoient les boîtes. */
export const NOM_DALLE = 'dalle';
/** Jeu d'assise d'une boîte au-dessus de la dalle (m) — celui d'hier. */
const JEU_ASSISE_M = 0.05;
/** ACAL2143 — ce qu'une boîte assise retient pour se reposer à chaque image (demi-emprise, hauteur, assise de son pan). */
type Assise = { demiX: number; demiY: number; h: number; zRepli: number };

/** La boîte (et ses arêtes) d'un obstacle `{widthM, lengthM, heightM?}`. Hauteur SAISIE, sinon le repli visuel. */
export function boiteObstacle(o: { widthM: number; lengthM: number; heightM?: number | null }, p: PoseObstacle): THREE.Mesh {
  const h = o.heightM ?? OBSTACLE_BOX_H_M;
  const geo = new THREE.BoxGeometry(o.widthM, o.lengthM, h);
  const mat = new THREE.MeshStandardMaterial({ color: p.teinte, metalness: 0.1, roughness: 0.7, transparent: true, opacity: p.opacite, depthWrite: false });
  const mesh = new THREE.Mesh(geo, mat);
  const d = p.dessusDalleM;
  const dalle = typeof d === 'function'
    ? Math.min(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => d(p.x + sx * o.widthM / 2, p.y + sy * o.lengthM / 2)))
    : d;
  const assise = p.ombres && Number.isFinite(dalle) ? Math.max(p.murM, dalle as number) : p.murM;
  mesh.position.set(p.x, p.y, assise + h / 2 + JEU_ASSISE_M);
  if (p.ombres) mesh.userData.assiseObstacle = { demiX: o.widthM / 2, demiY: o.lengthM / 2, h, zRepli: mesh.position.z } satisfies Assise; // ACAL2143
  mesh.renderOrder = 3;
  mesh.castShadow = p.ombres;
  mesh.receiveShadow = p.ombres;
  mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: p.teinte, transparent: true, opacity: p.opaciteAretes ?? 0.95 })));
  return mesh;
}

/** obstacle 3D — une cote par vue : en vue Plan (inclinaison 0, `cibleVue('dessus')`), la carte pose la cote « L × l m » à côté
 *  de l'obstacle (couche rp9-obs-label) ; l'étiquette 3D de la boîte n'apparaît qu'en vue inclinée. */
export function cotesObstaclesSelonVue(boites: Iterable<THREE.Object3D>, penteDeg: number): void {
  for (const b of boites) for (const c of b.children) if ((c as THREE.Sprite).isSprite) c.visible = penteDeg > 0;
}

/** ACAL2069 + obstacle 3D — appelée à chaque image : en vue Plan (pente < `PENTE_HAUTEURS_PLEINES_DEG`), les porteurs d'ombre
 *  invisibles des murs et des jupes ne projettent pas (sinon liseré sombre sous le bord haut de la dalle) ; la 3D inclinée garde
 *  l'ombre des murs. Une cote d'obstacle par vue (`cotesObstaclesSelonVue`). */
export function selonLaVue(racine: THREE.Object3D | null, boites: Iterable<THREE.Object3D>, penteDeg: number, carte?: CoteCarte): void {
  racine?.traverse((o) => { if (o.name === 'ombre-murs' || o.name === 'ombre-jupe') o.castShadow = penteDeg >= PENTE_HAUTEURS_PLEINES_DEG; });
  cotesObstaclesSelonVue(boites, penteDeg);
  if (carte) coteCarteSelonVue(carte, penteDeg); // ACAL2143
  asseoirSurLesDalles(racine); // ACAL2143
}

/** ACAL2143 (2046) — deux étiquettes : en vue inclinée, la cote de la carte (rp9-obs-label, au sol) restait sous le sprite de la
 *  boîte. Lot 51 (2046, 2012) — la carte pose cette cote à l'altitude 0 : sous une boîte relevée sur le toit (mur 6 m), elle tombe
 *  à 88–96 px SOUS l'empreinte en vue rasante (zoom 20, 60–75°). Elle se tait donc pour CHAQUE obstacle qui a une boîte, sprite
 *  ou non (sans sprite : lecture seule, client — aucune cote voulue) ; sans boîte (hors du toit, posé au sol) elle reste.
 *  Filtre posé seulement quand il change. */
export interface CoteCarte { map: { getLayer?(id: string): unknown; setFilter?(id: string, f: unknown): unknown }; boites: ReadonlyMap<string | number, THREE.Object3D> }
const filtresPoses = new WeakMap<object, string>();
export function coteCarteSelonVue({ map, boites }: CoteCarte, penteDeg: number): void {
  if (!map.getLayer?.(CALQUE_COTE_OBSTACLE)) return;
  const ids = penteDeg > 0 ? [...boites.keys()] : [];
  const cle = JSON.stringify(ids);
  if (filtresPoses.get(map) === cle) return;
  filtresPoses.set(map, cle);
  map.setFilter?.(CALQUE_COTE_OBSTACLE, ids.length ? ['!', ['in', ['get', 'id'], ['literal', ids]]] : null);
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();

/** ACAL2143 — z du dessus de la plus haute dalle qui couvre (x, y), dans le repère de leur parent ; NaN hors de toute dalle. */
export function dessusDesDalles(dalles: readonly THREE.Mesh[], x: number, y: number): number {
  let haut = NaN;
  for (const d of dalles) {
    d.updateMatrix();
    const pos = d.geometry.attributes.position as THREE.BufferAttribute;
    const ix = d.geometry.index;
    const n = ix ? ix.count : pos.count;
    for (let t = 0; t + 2 < n; t += 3) {
      _a.fromBufferAttribute(pos, ix ? ix.getX(t) : t).applyMatrix4(d.matrix);
      _b.fromBufferAttribute(pos, ix ? ix.getX(t + 1) : t + 1).applyMatrix4(d.matrix);
      _c.fromBufferAttribute(pos, ix ? ix.getX(t + 2) : t + 2).applyMatrix4(d.matrix);
      const den = (_b.y - _c.y) * (_a.x - _c.x) + (_c.x - _b.x) * (_a.y - _c.y);
      if (Math.abs(den) < 1e-12) continue; // triangle vu de chant : il ne couvre rien
      const u = ((_b.y - _c.y) * (x - _c.x) + (_c.x - _b.x) * (y - _c.y)) / den;
      const v = ((_c.y - _a.y) * (x - _c.x) + (_a.x - _c.x) * (y - _c.y)) / den;
      if (u < -1e-9 || v < -1e-9 || 1 - u - v < -1e-9) continue;
      const z = u * _a.z + v * _b.z + (1 - u - v) * _c.z;
      if (!(z <= haut)) haut = z;
    }
  }
  return haut;
}

/** ACAL2143 — à chaque image, chaque boîte assise (atelier ERP, lien de confiance) touche, à son point le plus BAS (4 coins et
 *  centre), le dessus de la dalle RÉELLE sous elle, celle d'un pan voisin comprise : sur un toit à deux pans, la boîte à cheval
 *  sur le faîtage (ou posée sur l'autre pan) suivait le plan de SA zone prolongé et flottait. Suit aussi le glissé en direct
 *  (obstaclesUi ne déplace que x et y). Hors de toute dalle (position hors contour) : l'assise de son pan. Les dalles et les
 *  boîtes ont le même parent (la racine de la scène). */
export function asseoirSurLesDalles(racine: THREE.Object3D | null): void {
  if (!racine) return;
  const dalles: THREE.Mesh[] = [];
  const boites: THREE.Object3D[] = [];
  racine.traverse((o) => { if (o.name === NOM_DALLE && (o as THREE.Mesh).isMesh) dalles.push(o as THREE.Mesh); else if (o.userData.assiseObstacle) boites.push(o); });
  for (const b of boites) {
    const a = b.userData.assiseObstacle as Assise;
    const sous = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]
      .map(([sx, sy]) => dessusDesDalles(dalles, b.position.x + sx * a.demiX, b.position.y + sy * a.demiY))
      .filter(Number.isFinite);
    b.position.z = sous.length ? Math.min(...sous) + a.h / 2 + JEU_ASSISE_M : a.zRepli;
  }
}
