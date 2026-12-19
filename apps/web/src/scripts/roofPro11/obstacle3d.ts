// ACAL1820 — la BOÎTE d'un obstacle de toiture (zone active et zones voisines : une définition). Volume semi-transparent
// à la vraie taille, arêtes visibles. Dans l'atelier ERP (`ombres`) : posée SUR la dalle (un pan en pente la relève ;
// elle était enfouie sous le plan incliné) et elle PORTE et REÇOIT les ombres du soleil affiché (LANGAGE.md § 4 :
// « sur la carte, chaque objet porte l'ombre du soleil affiché »). Site public : la boîte d'avant, inchangée.
import * as THREE from 'three';
import { OBSTACLE_BOX_H_M } from './constants';
import { PENTE_HAUTEURS_PLEINES_DEG } from './oeilCamera'; // ACAL2069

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
  mesh.position.set(p.x, p.y, assise + h / 2 + 0.05);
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
export function selonLaVue(racine: THREE.Object3D | null, boites: Iterable<THREE.Object3D>, penteDeg: number): void {
  racine?.traverse((o) => { if (o.name === 'ombre-murs' || o.name === 'ombre-jupe') o.castShadow = penteDeg >= PENTE_HAUTEURS_PLEINES_DEG; });
  cotesObstaclesSelonVue(boites, penteDeg);
}
