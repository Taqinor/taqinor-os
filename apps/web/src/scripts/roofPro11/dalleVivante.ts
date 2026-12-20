// Dalle vivante — au glissé d'un coin du contour (étape Toit, `obstaclesUi.ts::doVertexMove`), la ligne or et les pastilles
// suivent le doigt (`redrawTrace`) ; la DALLE grise du pan actif et le volume du bâtiment, eux, ne sont bâtis que par
// `scene3d.ts::buildZoneMeshes`, au rendu complet qui suit le re-pavage du relâché (`endVertexMove` → `recalc`). Ici, à chaque
// pas du glissé, on remplace SEULEMENT leurs géométries par celles du nouveau contour : aucun pavage, aucun calcul, aucun
// matériau touché. Le pan garde le plan (pente, relevé) et le calage de la photo de l'ancienne dalle : ce sont des fonctions
// affines de (x, y), relues sur elle. La JUPE d'un pan en pente et les porteurs d'ombre invisibles (`ombre-jupe`, `ombre-murs`)
// suivent aussi (lot 65 : sinon le mur de l'ancien coin restait debout). Le relâché reconstruit tout (lucarnes, poignées 3D).
import * as THREE from 'three';
import { geometrieJupe } from './jupePignon';
import { DEG2M, DEG2RAD } from './constants';
import type { LngLat } from '../../lib/roof';
import type { Ctx } from './context';

/** Contour lng/lat → anneau ENU (m) autour de l'origine de la scène (projection de `buildBareZoneRing`). */
export function anneauEnu(sommets: readonly LngLat[], origine: LngLat): [number, number][] {
  const cosLat = Math.cos(origine[1] * DEG2RAD);
  return sommets.map(([lng, lat]) => [(lng - origine[0]) * DEG2M * cosLat, (lat - origine[1]) * DEG2M]);
}

/** `valeur ≈ a·x + b·y + c`, relue sur trois sommets non alignés de `pos` ; constante si la géométrie est dégénérée. */
function affine(pos: THREE.BufferAttribute, valeur: (i: number) => number): (x: number, y: number) => number {
  const n = pos.count;
  if (!n) return () => 0;
  let j = 0;
  let k = 0;
  let dMax = 0;
  for (let i = 1; i < n; i++) {
    const d = Math.hypot(pos.getX(i) - pos.getX(0), pos.getY(i) - pos.getY(0));
    if (d > dMax) { dMax = d; j = i; }
  }
  let aire = 0;
  const [x0, y0, x1, y1] = [pos.getX(0), pos.getY(0), pos.getX(j), pos.getY(j)];
  for (let i = 1; i < n; i++) {
    const a = Math.abs((x1 - x0) * (pos.getY(i) - y0) - (y1 - y0) * (pos.getX(i) - x0));
    if (a > aire) { aire = a; k = i; }
  }
  const v0 = valeur(0);
  if (!(aire > 1e-9)) return () => v0;
  const [x2, y2] = [pos.getX(k), pos.getY(k)];
  const det = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
  const [dv1, dv2] = [valeur(j) - v0, valeur(k) - v0];
  const a = (dv1 * (y2 - y0) - dv2 * (y1 - y0)) / det;
  const b = ((x1 - x0) * dv2 - (x2 - x0) * dv1) / det;
  return (x, y) => v0 + a * (x - x0) + b * (y - y0);
}

/** La dalle (et le bâtiment) du pan ACTIF retenus au dernier rendu complet ; `ctx.dalleSuitContour` les repose. */
export function creerDalleVivante(ctx: Ctx, map: { triggerRepaint?: () => void }) {
  let dalle: THREE.Mesh | null = null;
  let batiment: THREE.Mesh | null = null;
  let jupe: THREE.Mesh | null = null;
  let aretes: THREE.Line[] = []; // lot 66 — un segment par côté du contour (scene3d.ts, CALX94), dans l'ordre des sommets
  /** Remplace la géométrie de `m` (libère l'ancienne). */
  const poser = (m: THREE.Mesh, geo: THREE.BufferGeometry) => { const vieille = m.geometry; m.geometry = geo; vieille.dispose(); };
  const porteur = (m: THREE.Mesh | null, nom: string) => m?.children.find((c) => c.name === nom) as THREE.Mesh | undefined;
  /** Repose les géométries sur `sommets` ; false si rien n'est monté (aucun rendu, contour < 3 sommets). */
  function suivre(sommets: readonly LngLat[], origine: LngLat): boolean {
    if (!dalle?.parent || sommets.length < 3) return false;
    const anneau = anneauEnu(sommets, origine);
    const forme = new THREE.Shape();
    anneau.forEach(([x, y], i) => (i === 0 ? forme.moveTo(x, y) : forme.lineTo(x, y)));
    forme.closePath();
    const ancienne = dalle.geometry;
    const pos0 = ancienne.attributes.position as THREE.BufferAttribute;
    const uv0 = ancienne.attributes.uv as THREE.BufferAttribute | undefined;
    const plan = affine(pos0, (i) => pos0.getZ(i));
    // Lot 67 — le plan relu garde sa pente, mais son point le plus bas reste à l'égout (haut des murs), comme au rendu complet :
    // un coin tiré sous l'égout ne fait plus passer la dalle sous les murs (seul l'ancien rectangle restait visible).
    let [bas0, bas1] = [Infinity, Infinity];
    for (let i = 0; i < pos0.count; i++) bas0 = Math.min(bas0, pos0.getZ(i));
    for (const [x, y] of anneau) bas1 = Math.min(bas1, plan(x, y));
    const z = (x: number, y: number) => plan(x, y) + bas0 - bas1;
    const u = uv0 ? affine(pos0, (i) => uv0.getX(i)) : null;
    const v = uv0 ? affine(pos0, (i) => uv0.getY(i)) : null;
    const geo = new THREE.ShapeGeometry(forme);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const [x, y] = [pos.getX(i), pos.getY(i)];
      pos.setZ(i, z(x, y));
      if (u && v) uv.setXY(i, u(x, y), v(x, y));
    }
    geo.computeVertexNormals();
    dalle.geometry = geo;
    ancienne.dispose();
    const extru = batiment?.parent ? (batiment.geometry as THREE.ExtrudeGeometry) : null;
    const profondeur = extru?.parameters?.options?.depth;
    if (batiment && typeof profondeur === 'number') {
      batiment.geometry = new THREE.ExtrudeGeometry(forme, { depth: profondeur, bevelEnabled: false });
      extru!.dispose();
    }
    // Porteur d'ombre des murs (scene3d.ts::poserOmbreDesMurs) : même anneau, même profondeur retirée.
    const murs = porteur(batiment, 'ombre-murs');
    const pMurs = (murs?.geometry as THREE.ExtrudeGeometry | undefined)?.parameters?.options?.depth;
    if (murs && typeof pMurs === 'number') poser(murs, new THREE.ExtrudeGeometry(forme, { depth: pMurs, bevelEnabled: false }));
    // Jupe (scene3d.ts::buildZoneMeshes, pan en pente) : du haut du mur au dessous de la dalle, sur le plan relu ci-dessus.
    if (jupe?.parent) {
      const dalleZ = dalle.position.z;
      const jupeZ = jupe.position.z;
      const hauteur = (x: number, y: number) => dalleZ + z(x, y) - jupeZ;
      const ombre = porteur(jupe, 'ombre-jupe');
      poser(jupe, geometrieJupe(anneau, hauteur));
      if (ombre) { // scene3d.ts::poserOmbreDeLaJupe — la même jupe descendue du retrait, relu sur l'ancienne (son pied est à -retrait)
        const po = ombre.geometry.attributes.position as THREE.BufferAttribute;
        let retrait = 0;
        for (let i = 0; i < po.count; i++) retrait = Math.max(retrait, -po.getZ(i));
        poser(ombre, geometrieJupe(anneau, (x, y) => (hauteur(x, y) > retrait ? hauteur(x, y) : 0)).translate(0, 0, -retrait));
      }
    }
    // Arêtes colorées (lot 66) : chaque segment garde sa hauteur au-dessus de la dalle, relue sur l'ancien plan ; un sommet
    // ajouté ou retiré change leur nombre : elles se cachent jusqu'au relâché, qui les rebâtit.
    const dz = (l: THREE.Line) => { const q = l.geometry.attributes.position as THREE.BufferAttribute; return q.getZ(0) - (dalle!.position.z + plan(q.getX(0), q.getY(0))); };
    aretes.forEach((l, i) => {
      if (aretes.length !== anneau.length) { l.visible = false; return; }
      const [[ax, ay], [bx, by]] = [anneau[i], anneau[(i + 1) % anneau.length]];
      const h = dalle!.position.z + dz(l);
      poser(l as unknown as THREE.Mesh, new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([ax, ay, h + z(ax, ay), bx, by, h + z(bx, by)]), 3)));
    });
    return true;
  }
  ctx.dalleSuitContour = () => {
    if (suivre(ctx.vertices, ctx.sceneOrigin)) map.triggerRepaint?.();
  };
  return {
    /** Appelé par `buildZoneMeshes` pour le pan actif, à chaque rendu complet. */
    retenir(d: THREE.Mesh, b: THREE.Mesh) { dalle = d; batiment = b; jupe = null; aretes = []; },
    /** Lot 66 — appelé par `buildZoneMeshes` pour chaque arête colorée du pan actif, dans l'ordre des côtés. */
    retenirArete(l: THREE.Line) { aretes.push(l); },
    /** Appelé par `buildZoneMeshes` après `retenir`, pour la jupe du pan actif en pente. */
    retenirJupe(j: THREE.Mesh) { jupe = j; },
    suivre,
  };
}
