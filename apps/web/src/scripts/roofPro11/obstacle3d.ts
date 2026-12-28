// ACAL1820 — la BOÎTE d'un obstacle de toiture (zone active et zones voisines : une définition). Volume semi-transparent
// à la vraie taille, arêtes visibles. Dans l'atelier ERP (`ombres`) : posée SUR la dalle (un pan en pente la relève ;
// elle était enfouie sous le plan incliné) et elle PORTE et REÇOIT les ombres du soleil affiché (LANGAGE.md § 4 :
// « sur la carte, chaque objet porte l'ombre du soleil affiché »). Site public : la boîte d'avant, inchangée.
import * as THREE from 'three';
import type { Obstacle } from '../../lib/obstacles';
import { DEG2M, DEG2RAD, OBSTACLE_BOX_H_M } from './constants';
import { contourDegagement, COUCHE_DEGAGEMENT } from './obstacleDegagement'; // W2
import { PENTE_HAUTEURS_PLEINES_DEG } from './oeilCamera'; // ACAL2069
import { CALQUE_COTE_OBSTACLE } from './cotesAretes'; // ACAL2143
import { chapeauCheminee, eclatPresentation } from './jeuPresentation';
import { ECART_ETIQUETTES_PX, NOM_COTE_BOITE } from './etiquettesEcran'; // Lot 52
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
/** W2 — nom du pointillé 3D du dégagement, enfant de sa boîte ; son jeu au-dessus de la dalle (m). */
const NOM_TRAIT = 'degagement';
const JEU_TRAIT_M = 0.03;

/** W2 — le contour du dégagement, en mètres autour du centre de l'obstacle, découpé tous les 25 cm (il épouse un faîtage). */
function pointilleDegagement(o: Obstacle, h: number): THREE.Line | null {
  const contour = o.centerLat == null ? null : contourDegagement(o);
  if (!contour) return null;
  const kx = DEG2M * Math.max(1e-6, Math.cos(o.centerLat * DEG2RAD));
  const sommets = contour.map(([lng, lat]) => new THREE.Vector3((lng - o.centerLng) * kx, (lat - o.centerLat) * DEG2M, -h / 2 - JEU_ASSISE_M));
  const points = sommets.flatMap((a, i) => {
    const b = sommets[i + 1];
    if (!b) return [a];
    const n = Math.max(1, Math.ceil(a.distanceTo(b) / 0.25));
    return Array.from({ length: n }, (_, k) => a.clone().lerp(b, k / n));
  });
  const trait = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineDashedMaterial({ color: 0xff6b6b, dashSize: 0.18, gapSize: 0.14 }));
  trait.computeLineDistances();
  trait.name = NOM_TRAIT;
  trait.visible = false; // montré en vue inclinée seulement (`selonLaVue`) ; en Plan, la couche de la carte le dit
  return trait;
}

/** W2 — chaque point du pointillé se pose sur la dalle sous lui ; hors de toute dalle, au pied de la boîte. */
function poserPointille(dalles: readonly THREE.Mesh[], b: THREE.Object3D, h: number): void {
  const trait = b.children.find((c) => c.name === NOM_TRAIT) as THREE.Line | undefined;
  if (!trait) return;
  const pos = trait.geometry.attributes.position as THREE.BufferAttribute;
  let change = false;
  for (let i = 0; i < pos.count; i++) {
    const dessus = dessusDesDalles(dalles, b.position.x + pos.getX(i), b.position.y + pos.getY(i));
    const z = Math.fround(Number.isFinite(dessus) ? dessus + JEU_TRAIT_M - b.position.z : -h / 2 - JEU_ASSISE_M);
    if (pos.getZ(i) !== z) { pos.setZ(i, z); change = true; }
  }
  if (!change) return;
  pos.needsUpdate = true;
  trait.geometry.computeBoundingSphere();
  trait.computeLineDistances();
}

/** La boîte (et ses arêtes) d'un obstacle `{widthM, lengthM, heightM?}`. Hauteur SAISIE, sinon le repli visuel. */
export function boiteObstacle(o: { widthM: number; lengthM: number; heightM?: number | null }, p: PoseObstacle): THREE.Mesh {
  const h = o.heightM ?? OBSTACLE_BOX_H_M;
  const geo = new THREE.BoxGeometry(o.widthM, o.lengthM, h);
  const mat = new THREE.MeshStandardMaterial({ color: p.teinte, metalness: 0.1, roughness: 0.7, transparent: true, opacity: p.opacite, depthWrite: false, ...(p.opacite >= 1 ? eclatPresentation(p.teinte) : {}) }); // ACAL1314 — la cheminée du client n'est pas noire à l'ombre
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
  const chapeau = p.opacite >= 1 ? chapeauCheminee(o, h) : null; // ACAL1838
  if (chapeau) mesh.add(chapeau);
  const trait = p.ombres ? pointilleDegagement(o as Obstacle, h) : null; // W2
  if (trait) mesh.add(trait);
  return mesh;
}

/** obstacle 3D — une cote par vue : en vue Plan (inclinaison 0, `cibleVue('dessus')`), la carte pose la cote « L × l m » à côté
 *  de l'obstacle (couche rp9-obs-label) ; l'étiquette 3D de la boîte n'apparaît qu'en vue inclinée. */
export function cotesObstaclesSelonVue(boites: Iterable<THREE.Object3D>, penteDeg: number): void {
  for (const b of boites) for (const c of b.children) if (c.name === NOM_COTE_BOITE) c.visible = penteDeg > 0;
}

/** Lot 52 — hauteur à l'écran (px CSS) de la cote d'une boîte : lisible de 390 à 1440 de large, à toute pente et tout zoom. */
export const COTE_BOITE_HAUTEUR_PX = 22;

/** Étiquette de taille (« L × l m ») dessinée sur un canevas, posée SUR la boîte d'obstacle (Change B), enfant du mesh : suit la
 *  boîte au glissé ; sans test de profondeur (lisible par-dessus la 3D). Lot 52 (2046) — un plan unité [0, 1]² que
 *  `poserCotesBoites` pose face à l'écran à chaque image, et non plus un THREE.Sprite : la scène n'a qu'une matrice de projection
 *  (scene3d.ts), et le sprite s'y couchait dans le plan est/nord — en vue rasante (60–80°), 0,1 à 3 px de haut. */
export function coteBoite(text: string): THREE.Mesh {
  const fontPx = 60;
  const padX = 26;
  const padY = 16;
  const font = `bold ${fontPx}px "Inter", system-ui, -apple-system, Segoe UI, sans-serif`;
  const measure = document.createElement('canvas').getContext('2d');
  if (measure) measure.font = font;
  const textW = measure ? measure.measureText(text).width : text.length * fontPx * 0.55;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(textW + padX * 2);
  canvas.height = fontPx + padY * 2;
  const ctx2d = canvas.getContext('2d');
  if (ctx2d) {
    ctx2d.font = font;
    ctx2d.textAlign = 'center';
    ctx2d.textBaseline = 'middle';
    const r = 18;
    const w = canvas.width;
    const h = canvas.height;
    ctx2d.beginPath();
    ctx2d.moveTo(r, 0);
    ctx2d.arcTo(w, 0, w, h, r);
    ctx2d.arcTo(w, h, 0, h, r);
    ctx2d.arcTo(0, h, 0, 0, r);
    ctx2d.arcTo(0, 0, w, 0, r);
    ctx2d.closePath();
    ctx2d.fillStyle = 'rgba(7, 11, 29, 0.84)';
    ctx2d.fill();
    ctx2d.lineWidth = 2;
    ctx2d.strokeStyle = 'rgba(243, 204, 102, 0.7)'; // teinte laiton (GOLD) discrète
    ctx2d.stroke();
    ctx2d.lineWidth = 6;
    ctx2d.strokeStyle = 'rgba(7, 11, 29, 0.95)';
    ctx2d.strokeText(text, w / 2, h / 2 + 2);
    ctx2d.fillStyle = '#ffffff';
    ctx2d.fillText(text, w / 2, h / 2 + 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  mat.addEventListener('dispose', () => tex.dispose()); // texture canvas unique : libérée avec son matériau
  const cote = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0), mat);
  cote.name = NOM_COTE_BOITE;
  cote.userData.rapport = canvas.width / canvas.height;
  cote.matrixAutoUpdate = false; // posée par poserCotesBoites
  cote.frustumCulled = false;
  cote.renderOrder = 20;
  return cote;
}

const _clip = new THREE.Matrix4();
const _versMonde = new THREE.Matrix4();
const _versBoite = new THREE.Matrix4();
const _v4 = new THREE.Vector4();

/** Lot 52 (2046, rejeu 21) — appelée à chaque image : la cote visible de chaque boîte se pose FACE À L'ÉCRAN, à
 *  `COTE_BOITE_HAUTEUR_PX` de haut, centrée sur le milieu de l'arête haute de la boîte projetée (celle du DESSUS de la boîte : toit
 *  + hauteur de l'obstacle, la plus haute à l'écran), son bord bas à `ECART_ETIQUETTES_PX` au-dessus du bout le plus haut de cette
 *  arête ; poussée dans le cadre. `m` : matrice ENU → clip de la scène (colonne-major) ; `largeur`, `hauteur` : le cadre (px). */
export function poserCotesBoites(boites: Iterable<THREE.Object3D>, m: ArrayLike<number>, largeur: number, hauteur: number): void {
  _clip.fromArray(Array.from(m));
  _versMonde.copy(_clip).invert();
  for (const b of boites) {
    const cote = b.children.find((c) => c.name === NOM_COTE_BOITE && c.visible);
    const g = (b as THREE.Mesh).geometry;
    if (!cote || !g || !(largeur > 0 && hauteur > 0)) continue;
    if (!g.boundingBox) g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    b.updateWorldMatrix(true, false);
    const dessus = [[min.x, min.y], [max.x, min.y], [max.x, max.y], [min.x, max.y]].map(([x, y]) => {
      _v4.set(x, y, max.z, 1).applyMatrix4(b.matrixWorld).applyMatrix4(_clip);
      return { x: (_v4.x / _v4.w * 0.5 + 0.5) * largeur, y: (0.5 - _v4.y / _v4.w * 0.5) * hauteur, z: _v4.z / _v4.w, w: _v4.w };
    });
    if (dessus.some((p) => !(p.w > 0))) continue; // derrière la caméra
    const i = [0, 1, 2, 3].reduce((k, j) => (dessus[j].y + dessus[(j + 1) % 4].y < dessus[k].y + dessus[(k + 1) % 4].y ? j : k), 0);
    const [a, c] = [dessus[i], dessus[(i + 1) % 4]];
    const bout = a.y <= c.y ? a : c;
    const h = COTE_BOITE_HAUTEUR_PX;
    const w = h * ((cote.userData.rapport as number) || 4);
    const gauche = Math.min(Math.max((a.x + c.x) / 2 - w / 2, 0), largeur - w);
    const bas = Math.max(bout.y - ECART_ETIQUETTES_PX, h);
    const monde = (x: number, y: number) => {
      _v4.set((x / largeur) * 2 - 1, 1 - (y / hauteur) * 2, bout.z, 1).applyMatrix4(_versMonde);
      return new THREE.Vector3(_v4.x / _v4.w, _v4.y / _v4.w, _v4.z / _v4.w);
    };
    const origine = monde(gauche, bas);
    const ax = monde(gauche + w, bas).sub(origine);
    const ay = monde(gauche, bas - h).sub(origine);
    const pose = new THREE.Matrix4().makeBasis(ax, ay, ax.clone().cross(ay).normalize()).setPosition(origine);
    cote.matrix.copy(_versBoite.copy(b.matrixWorld).invert()).multiply(pose);
    cote.matrixWorldNeedsUpdate = true;
  }
}

/** ACAL2069 + obstacle 3D — appelée à chaque image : en vue Plan (pente < `PENTE_HAUTEURS_PLEINES_DEG`), les porteurs d'ombre
 *  invisibles des murs et des jupes ne projettent pas (sinon liseré sombre sous le bord haut de la dalle) ; la 3D inclinée garde
 *  l'ombre des murs. Une cote d'obstacle par vue (`cotesObstaclesSelonVue`). */
export function selonLaVue(racine: THREE.Object3D | null, boites: Iterable<THREE.Object3D>, penteDeg: number, carte?: CoteCarte): void {
  racine?.traverse((o) => { if (o.name === 'ombre-murs' || o.name === 'ombre-jupe') o.castShadow = penteDeg >= PENTE_HAUTEURS_PLEINES_DEG; });
  const liste = [...boites]; // parcourue deux fois (l'appelant passe un itérateur)
  cotesObstaclesSelonVue(liste, penteDeg);
  // W2 — le pointillé 3D suit la visibilité de la couche de la carte (étape, présentation au client).
  const dit = penteDeg > 0 && carte?.map.getLayoutProperty?.(COUCHE_DEGAGEMENT, 'visibility') !== 'none';
  for (const b of liste) for (const c of b.children) if (c.name === NOM_TRAIT) c.visible = dit;
  if (carte) coteCarteSelonVue(carte, penteDeg); // ACAL2143
  asseoirSurLesDalles(racine); // ACAL2143
}

/** ACAL2143 (2046) — deux étiquettes : en vue inclinée, la cote de la carte (rp9-obs-label, au sol) restait sous le sprite de la
 *  boîte. Lot 51 (2046, 2012) — la carte pose cette cote à l'altitude 0 : sous une boîte relevée sur le toit (mur 6 m), elle tombe
 *  à 88–96 px SOUS l'empreinte en vue rasante (zoom 20, 60–75°). Elle se tait donc pour CHAQUE obstacle qui a une boîte, sprite
 *  ou non (sans sprite : lecture seule, client — aucune cote voulue) ; sans boîte (hors du toit, posé au sol) elle reste.
 *  Filtre posé seulement quand il change. */
export interface CoteCarte {
  map: { getLayer?(id: string): unknown; setFilter?(id: string, f: unknown): unknown; getLayoutProperty?(id: string, nom: string): unknown };
  boites: ReadonlyMap<string | number, THREE.Object3D>;
}
const filtresPoses = new WeakMap<object, string>();
export function coteCarteSelonVue({ map, boites }: CoteCarte, penteDeg: number): void {
  if (!map.getLayer?.(CALQUE_COTE_OBSTACLE)) return;
  const ids = penteDeg > 0 ? [...boites.keys()] : [];
  // W2 — le pointillé posé au sol se tait de même là où la boîte porte le sien, à la hauteur du toit.
  const traits = ids.filter((id) => boites.get(id)!.children.some((c) => c.name === NOM_TRAIT));
  const couche = !!map.getLayer(COUCHE_DEGAGEMENT); // créée au premier dessin : le filtre la rattrape
  const cle = JSON.stringify([ids, traits, couche]);
  if (filtresPoses.get(map) === cle) return;
  filtresPoses.set(map, cle);
  const sauf = (liste: unknown[]) => (liste.length ? ['!', ['in', ['get', 'id'], ['literal', liste]]] : null);
  map.setFilter?.(CALQUE_COTE_OBSTACLE, sauf(ids));
  if (couche) map.setFilter?.(COUCHE_DEGAGEMENT, sauf(traits));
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
    poserPointille(dalles, b, a.h); // W2
  }
}

/** L94 (Q1) — un point SUR chaque dalle de la scène (le centre de son premier triangle) : là où la maison doit être peinte. */
export function pointsDuToit(racine: THREE.Object3D | null): [number, number, number][] {
  return (racine?.children ?? []).flatMap((o) => {
    const geo = o.name === NOM_DALLE ? (o as THREE.Mesh).geometry : null;
    const pos = geo?.attributes.position;
    if (!geo || !pos || pos.count < 3) return [];
    const i = [0, 1, 2].map((k) => (geo.index ? geo.index.getX(k) : k));
    const c = (lire: (n: number) => number) => (lire(i[0]) + lire(i[1]) + lire(i[2])) / 3;
    return [[c((n) => pos.getX(n)) + o.position.x, c((n) => pos.getY(n)) + o.position.y, c((n) => pos.getZ(n)) + o.position.z] as [number, number, number]];
  });
}
