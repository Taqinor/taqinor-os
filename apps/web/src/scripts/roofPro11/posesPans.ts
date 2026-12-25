// Lot 69 — la pose rendue de CHAQUE pan (actif et voisins), lue par la teinte et les étiquettes de chaîne. Sorti de
// `scene3d.ts` (fichier-mur) : la scène garde ses maillages, ce module dit quel module appartient à quelle chaîne.
import * as THREE from 'three';
import type { CouleurDe } from './canalTeinte';
import type { ChaineAPoser } from './electrique3d';
import { identifiantsModulesParCellule } from './libellesAffectation';
import type { AffectationColoring } from './scene3d';

type Centres = readonly { cx: number; cy: number }[];

/** La pose d'un pan : son maillage, la cellule de chaque instance et (pan NON actif) le centre de chaque module. */
export interface PosePan { mesh: THREE.InstancedMesh | null; cellules: readonly number[]; modules?: Centres }

/** ACAL1944 — les chaînes SERVIES à étiqueter, tous pans confondus : une chaîne à cheval sur deux pans n'a qu'une pilule. */
export function chainesDesPans(col: AffectationColoring, poses: Iterable<readonly [string, PosePan]>): ChaineAPoser[] {
  const parChaine = new Map<string, ChaineAPoser & { points: [number, number, number][] }>();
  const m = new THREE.Matrix4();
  const v = new THREE.Vector3();
  for (const [pan, { mesh, cellules, modules }] of poses) {
    if (!mesh) continue;
    const ids = identifiantsModulesParCellule(cellules, pan, modules);
    cellules.forEach((cellule, i) => {
      const id = ids[cellule];
      const libelle = id ? col.labelByModule.get(id) : null;
      const couleur = id ? col.colorByModule.get(id) : null;
      if (!libelle || !couleur) return;
      const nom = libelle.charAt(0).toUpperCase() + libelle.slice(1);
      mesh.getMatrixAt(i, m);
      v.setFromMatrixPosition(m);
      if (!parChaine.has(nom)) parChaine.set(nom, { libelle: nom, couleur, points: [] });
      parChaine.get(nom)!.points.push([v.x, v.y, v.z]);
    });
  }
  return [...parChaine.values()];
}

/** La teinte du pan actif, complétée de celle de chaque pan voisin (`pan(id)`), chacun par SES modules ; éteinte, `null`. */
export function teinteDesPans(
  actif: CouleurDe,
  voisins: ReadonlyMap<string, PosePan>,
  teinteDuPan: (cellules: readonly number[], pan: string, modules?: Centres) => CouleurDe,
): CouleurDe {
  if (!actif) return null;
  return Object.assign(actif, {
    pan: (id: string): CouleurDe => {
      const pose = voisins.get(id);
      return pose ? teinteDuPan(pose.cellules, id, pose.modules) : null;
    },
  });
}
