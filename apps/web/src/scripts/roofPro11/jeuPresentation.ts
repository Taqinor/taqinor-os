// ACAL1839 — le JEU DE MATÉRIAUX « présentation » de la scène 3D (« Montrer au client », maquettes TelephoneClient et
// Presentation, LANGAGE.md) : murs clairs, pignons sable, toit coloré selon son type servi (en pente : tuile ; plat :
// béton), cheminée brique, panneaux bleu nuit à cellules et cadre clairs (panelTexture.ts, jeu « presentation »).
// Teintes d'APPARENCE nommées, jamais une donnée ; l'atelier garde ses matériaux de travail (jeu « atelier »).
import * as THREE from 'three';
import { dansAnneau, type HauteurExtrusion } from './batiment';
import { DEG2M, DEG2RAD, FLOOR_HEIGHT_M } from './constants';
import { type JeuPanneau } from './panelTexture';
import { ELEVATION_AFFICHAGE_MIN_DEG, ringsBBox } from './threeShared';

export const TEINTES_PRESENTATION = {
  mur: 0xf4dfb8,
  pignon: 0xf4dfb8, // ACAL1314 — celui du mur : le pignon est une seule façade, sans couture au départ de la pente
  tuile: 0xb8714f,
  beton: 0xd9d5cc,
  cheminee: 0x9a7b66,
  cadre: 0xdfe5f3,
} as const;

type OptsPresentation = { productionAtelier?: unknown; presentationClient?: boolean } | null | undefined;

/** Lot 8 (D-ACAL-132) — la visionneuse des liens de CONFIANCE porte l'habit « Montrer au client » ; l'ERP
 *  (`productionAtelier`) ignore ce drapeau : il a son propre interrupteur (`enPresentation`). */
export function presentationClient(opts: OptsPresentation): boolean {
  return opts?.productionAtelier === undefined && opts?.presentationClient === true;
}

/** Les boîtes d'obstacle portent et reçoivent les ombres (assises sur la dalle) : l'atelier ERP, et le lien de confiance
 *  (lot 8 — sans quoi un panneau teinté « ombragé » n'a aucune cause visible). Lien standard : inchangé, sans ombre. */
export function ombresObstacles(opts: OptsPresentation): boolean {
  return opts?.productionAtelier !== undefined || presentationClient(opts);
}

/** Le jeu de matériaux de la scène : « presentation » dans l'ERP montré au client, ou sur un lien de confiance. */
export function jeuDeLaScene(opts: OptsPresentation, erpEnPresentation: boolean): JeuPanneau {
  return erpEnPresentation || presentationClient(opts) ? 'presentation' : 'atelier';
}

// ── Lot 8 (B2) — le SOL qui reçoit les ombres, sur le lien de confiance ──
// La carte satellite est dessinée par MapLibre, HORS de la scène Three : rien n'y recevait l'ombre du bâtiment ni
// des rangées. Un plan au sol en matériau d'OMBRE seule (transparent là où il n'y a pas d'ombre : l'imagerie n'est
// ni couverte ni teintée) la reçoit. Son étendue suit l'ombre la plus longue que la lecture montre : le soleil le
// plus bas affiché (`ELEVATION_AFFICHAGE_MIN_DEG`) sur la hauteur du bâtiment, châssis compris, plafonnée.

/** Hauteur ajoutée au mur pour le haut des châssis et des panneaux (m) — borne d'APPARENCE de l'étendue d'ombre. */
export const MARGE_POSE_M = 1.5;
/** Plafond de la longueur d'ombre au sol (m) : au-delà, une carte d'ombre de 2 048 px deviendrait trop grossière. */
export const PORTEE_OMBRE_SOL_MAX_M = 80;
/** Opacité de l'ombre portée au sol (apparence). */
export const OPACITE_OMBRE_SOL = 0.32;

/** Longueur de l'ombre la plus longue au sol (m) : (mur + pose) ÷ tan(soleil le plus bas affiché), plafonnée. */
export function porteeOmbreSolM(murM: number): number {
  return Math.min(PORTEE_OMBRE_SOL_MAX_M, (murM + MARGE_POSE_M) / Math.tan(ELEVATION_AFFICHAGE_MIN_DEG * DEG2RAD));
}

/** Centre et demi-côté du carré qui contient les pans et leur ombre la plus longue, dans toutes les directions. */
function etendueOmbre(rings: readonly (readonly [number, number])[][], murM: number) {
  const { minX, minY, maxX, maxY } = ringsBBox(rings as [number, number][][]);
  return { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, demi: Math.hypot(maxX - minX, maxY - minY) / 2 + porteeOmbreSolM(murM) };
}

/** Demi-côté du cadre d'ombre du soleil : celui de la scène, élargi au sol sur le lien de confiance (ERP : inchangé). */
export function cadreOmbreClient(opts: OptsPresentation, span: number, rings: readonly (readonly [number, number])[][], murM: number): number {
  return presentationClient(opts) && rings.length ? Math.max(span, etendueOmbre(rings, murM).demi) : span;
}

/** Le sol qui reçoit les ombres (lien de confiance seulement ; ERP et liens standard : aucun). */
export function solOmbreClient(opts: OptsPresentation, rings: readonly (readonly [number, number])[][], murM: number): THREE.Mesh[] {
  if (!presentationClient(opts) || !rings.length) return [];
  const { cx, cy, demi } = etendueOmbre(rings, murM);
  const sol = new THREE.Mesh(new THREE.PlaneGeometry(2 * demi, 2 * demi), new THREE.ShadowMaterial({ opacity: OPACITE_OMBRE_SOL, depthWrite: false }));
  sol.name = 'sol-ombre-client';
  sol.position.set(cx, cy, 0.02); // au sol (le bâtiment monte de z = 0), juste au-dessus pour éviter le scintillement
  sol.receiveShadow = true;
  sol.castShadow = false;
  return [sol];
}

/** Teintes du bâtiment d'un pan : `null` = les matériaux de travail (atelier), inchangés. */
export function teintesBatiment(jeu: JeuPanneau, enPente: boolean): { mur: number; pignon: number; dalle: number } | null {
  if (jeu !== 'presentation') return null;
  const t = TEINTES_PRESENTATION;
  return { mur: t.mur, pignon: t.pignon, dalle: enPente ? t.tuile : t.beton };
}

/** Les murs d'un client sont CLAIRS même à l'ombre du soleil affiché (maquette) : une lueur propre de leur teinte. Vide hors
 *  présentation (aucune teinte) : matériau de travail inchangé. */
export function eclatPresentation(teinte: number | undefined, intensite = 0.62): { emissive?: number; emissiveIntensity?: number } {
  return teinte == null ? {} : { emissive: teinte, emissiveIntensity: intensite };
}
/** ACAL1314 — le toit garde son modelé au soleil ; à l'ombre (l'autre versant) sa tuile reste une tuile, jamais du noir. */
export const ECLAT_TOIT = 0.3;

// ── ACAL1314 (maquettes TelephoneClient et Presentation) — LA SILHOUETTE de la maison montrée au client ──

/** Le mur que la vue client dessine. Une hauteur SAISIE est celle de la maison : gardée. Sans elle, la hauteur n'est de toute
 *  façon qu'une convention de dessin (deux étages) : le client voit un seul niveau, comme sur la maquette, et le toit domine.
 *  Un voisin dessiné (arbre, mur, immeuble) garde la convention de l'atelier : son ombre tombe là où elle a été calculée. */
export function hauteurMurClient(h: Pick<HauteurExtrusion, 'hauteurM' | 'origine'>, jeu: JeuPanneau, voisinage: boolean): number {
  return jeu === 'presentation' && h.origine === 'dessin' && !voisinage ? Math.min(h.hauteurM, FLOOR_HEIGHT_M) : h.hauteurM;
}

/** Débord et épaisseur de l'avant-toit (m) : décor, jamais une mesure (aucune surface ni aucun panneau n'en dépend). */
export const DEBORD_TOIT_M = 0.4;
const EPAISSEUR_DEBORD_M = 0.14;
const RETRAIT_FAITAGE_M = 0.06;
type Pt = readonly [number, number];

/** Le contour dont chaque arête est poussée vers l'extérieur de `debord(milieu, normale)` mètres (négatif : vers l'intérieur). */
export function contourDeborde(ring: readonly Pt[], debord: (milieu: Pt, normale: Pt) => number): [number, number][] {
  const n = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.length - 1 : ring.length;
  const pts = ring.slice(0, n);
  const aire = pts.reduce((t, [x, y], i) => t + x * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * y, 0);
  const aretes = pts.map((a, i) => {
    const b = pts[(i + 1) % n];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const t: Pt = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    const normale: Pt = aire >= 0 ? [t[1], -t[0]] : [-t[1], t[0]];
    const d = debord([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], normale);
    return { a: [a[0] + normale[0] * d, a[1] + normale[1] * d] as Pt, t, normale, d };
  });
  return pts.map((p, i) => {
    const [avant, apres] = [aretes[(i + n - 1) % n], aretes[i]];
    const det = avant.t[0] * apres.t[1] - avant.t[1] * apres.t[0];
    // Arêtes presque alignées : le coin glisse sur sa normale ; sinon l'intersection des deux droites débordées.
    if (Math.abs(det) < 0.2) return [p[0] + apres.normale[0] * apres.d, p[1] + apres.normale[1] * apres.d];
    const k = ((apres.a[0] - avant.a[0]) * apres.t[1] - (apres.a[1] - avant.a[1]) * apres.t[0]) / det;
    return [avant.a[0] + avant.t[0] * k, avant.a[1] + avant.t[1] * k];
  });
}

/** L'avant-toit d'un pan en pente montré au client : une dalle mince, dans le plan du pan, qui dépasse des murs à l'égout et aux
 *  rampants. En retrait au faîtage (son chant y dessinait un trait sombre), rien sur une arête partagée avec un autre pan (`voisins`). `null` hors présentation. */
export function avantToit(ring: readonly Pt[], plan: { azimutDeg: number; penteDeg: number; dessus: (x: number, y: number) => number },
  voisins: readonly (readonly Pt[])[], teintes: { dalle: number } | null): THREE.Mesh | null {
  if (!teintes || ring.length < 3) return null;
  const az = plan.azimutDeg * DEG2RAD;
  const amont: Pt = [-Math.sin(az), -Math.cos(az)];
  const bord = contourDeborde(ring, ([x, y], n) => (n[0] * amont[0] + n[1] * amont[1] >= 0.5 ? -RETRAIT_FAITAGE_M : voisins.some((r) => dansAnneau(r as [number, number][], x + n[0] * DEBORD_TOIT_M, y + n[1] * DEBORD_TOIT_M)) ? 0 : DEBORD_TOIT_M));
  const [x0, y0] = ring[0];
  const z0 = plan.dessus(x0, y0) - 0.005; // au ras de la dalle, au-dessus du haut des murs : aucun filet de mur ne perce au bord du toit
  const z = (x: number, y: number) => z0 + Math.tan(plan.penteDeg * DEG2RAD) * ((x - x0) * amont[0] + (y - y0) * amont[1]);
  const forme = new THREE.Shape(bord.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ExtrudeGeometry(forme, { depth: EPAISSEUR_DEBORD_M, bevelEnabled: false });
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) - EPAISSEUR_DEBORD_M + z(pos.getX(i), pos.getY(i)));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    color: teintes.dalle, roughness: 0.95, metalness: 0, ...eclatPresentation(teintes.dalle, ECLAT_TOIT), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -8 })); // devant le haut des murs, à 1,5 cm dessous ; ACAL1839 — facteur 0 : vu presque par la tranche, le pan ARRIÈRE était tiré à travers le faîtage (tirets sombres)
  mesh.name = 'avant-toit';
  mesh.receiveShadow = true;
  return mesh;
}

/** ACAL2042, ACAL2069 — de combien le volume qui porte l'ombre des murs s'arrête sous la dalle (m). ACAL1839 : au client l'avant-toit
 *  (14 cm, posé sur ce volume) reçoit l'ombre lui aussi ; à 10 cm, le volume perçait son épaisseur et dessinait des tirets sombres le
 *  long des rives, à l'aplomb des murs. */
export function retraitOmbreMurs(jeu: JeuPanneau): number {
  return jeu === 'presentation' ? 0.35 : 0.1;
}

/** ACAL1839 — le porteur d'ombre des PIGNONS (`ombre-jupe`), dans le plan du mur, ombrait le pignon éclairé lui-même (triangle et bande
 *  gris le matin). Dans la vue client de l'ERP aucun sol ne reçoit l'ombre : il n'y est pas posé. Atelier et lien de confiance : posé. */
export function jupePorteOmbre(opts: OptsPresentation, jeu: JeuPanneau): boolean {
  return jeu !== 'presentation' || presentationClient(opts);
}

/** ACAL1837 — la crête du SOL du décor (`DecorClient.jsx::SolDecor`), en pixels depuis le bas du dessin de la scène : au-dessus, c'est le
 *  ciel, et l'ombre ne s'y peint pas. Le point le plus bas de la colline du fond est à 20/160 de son cadre. Sans décor : aucune borne. */
export function creteDuSolPx(toile: { bottom: number; height: number }, sol: { top: number; height: number } | null | undefined, hauteurPx: number): number {
  if (!sol || !(sol.height > 0) || !(toile.height > 0)) return SANS_CRETE_PX;
  return ((toile.bottom - (sol.top + sol.height * (20 / 160))) * hauteurPx) / toile.height;
}
const SANS_CRETE_PX = 1e6;

/** L92M (ACAL1838) — l'ombre douce au pied des murs (maquette Presentation) : sans elle la maison flotte sur l'herbe. Décor de la
 *  vue client : une bande fondue de 1,8 m, jamais l'ombre du soleil (elle ne dit ni heure ni saison, aucun chiffre n'en dépend). */
export function ombreAuPied(jeu: JeuPanneau, rings: readonly (readonly Pt[])[]): THREE.Mesh[] {
  if (jeu !== 'presentation') return [];
  return rings.filter((r) => r.length >= 3).map((ring) => {
    const [pied, bord] = [contourDeborde(ring, () => 0), contourDeborde(ring, () => 1.8)];
    const [n, geo] = [pied.length, new THREE.BufferGeometry()];
    geo.setAttribute('position', new THREE.Float32BufferAttribute([...pied, ...bord].flatMap(([x, y]) => [x, y, 0.02]), 3));
    // Couleur + opacité par sommet : pleine au mur, nulle au bord ; le fondu est celui du triangle, sans texture.
    geo.setAttribute('color', new THREE.Float32BufferAttribute([...pied, ...bord].flatMap((_, i) => [0.012, 0.024, 0.008, i < n ? 0.42 : 0]), 4));
    geo.setIndex(pied.flatMap((_, i) => [i, (i + 1) % n, n + i, (i + 1) % n, n + ((i + 1) % n), n + i]));
    const crete = { value: SANS_CRETE_PX };
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uCrete = crete;
      s.fragmentShader = `uniform float uCrete;\n${s.fragmentShader}`.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a *= 1.0 - smoothstep(uCrete * 0.96, uCrete, gl_FragCoord.y);');
    };
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'ombre-au-pied';
    mesh.onBeforeRender = (rendu) => { // ACAL1837 — une ombre ne sort pas du sol : elle s'arrête à la crête dessinée derrière la maison
      const toile = rendu.domElement;
      crete.value = creteDuSolPx(toile.getBoundingClientRect(), toile.ownerDocument.querySelector('.cal-client-decor-sol')?.getBoundingClientRect(), toile.height);
    };
    return mesh;
  });
}

/** Les contours des AUTRES pans (sommets lng/lat) dans le repère de `ring` : celui qui contient son centre est le sien. */
export function autresPansENU(pans: readonly { vertices: readonly Pt[] }[], ring: readonly Pt[], origine: Pt, offX: number, offY: number): [number, number][][] {
  const cos = Math.cos(origine[1] * DEG2RAD);
  const [cx, cy] = [0, 1].map((k) => ring.reduce((t, p) => t + p[k], 0) / ring.length);
  return pans.map((a) => a.vertices.map(([lng, lat]): [number, number] => [(lng - origine[0]) * DEG2M * cos + offX, (lat - origine[1]) * DEG2M + offY]))
    .filter((r) => r.length >= 3 && !dansAnneau(r, cx, cy));
}

/** Les trois matériaux du décor des ouvertures (verre, porte, cadre) : couleurs de la maquette, lueur propre comme les murs
 *  (restent lisibles à l'ombre). Matériaux PARTAGÉS : créés une fois par scène, jamais libérés avec une zone. */
export function materiauxOuvertures(): THREE.MeshStandardMaterial[] {
  const faire = (color: number, roughness: number, metalness = 0) => new THREE.MeshStandardMaterial({
    color, roughness, metalness, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...eclatPresentation(color),
  });
  return [faire(0x9fc4e6, 0.25, 0.1), faire(0x8a5a3e, 0.7), faire(0xf8f3ea, 0.8)];
}
