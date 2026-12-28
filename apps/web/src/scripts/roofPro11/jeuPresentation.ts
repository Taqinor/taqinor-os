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
  mur: 0xfee9bf,
  pignon: 0xdab77f,
  tuile: 0xa46b53,
  tuileBas: 0x8c5a48,
  beton: 0xd9d5cc,
  cheminee: 0x9a7b66,
  chapeau: 0x6f5647,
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
export function teintesBatiment(jeu: JeuPanneau, enPente: boolean): { mur: number; pignon: number; dalle: number; dalleBas: number } | null {
  if (jeu !== 'presentation') return null;
  const t = TEINTES_PRESENTATION;
  return { mur: t.mur, pignon: t.pignon, dalle: enPente ? t.tuile : t.beton, dalleBas: enPente ? t.tuileBas : t.beton };
}

/** Les murs d'un client sont CLAIRS même à l'ombre du soleil affiché (maquette) : une lueur propre de leur teinte. Vide hors
 *  présentation (aucune teinte) : matériau de travail inchangé. */
export function eclatPresentation(teinte: number | undefined, intensite = 0.85): { emissive?: number; emissiveIntensity?: number } {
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
  voisins: readonly (readonly Pt[])[], teintes: { dalle: number; dalleBas: number } | null): THREE.Mesh | null {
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
  nuancer(mesh, degradeDuToit(ring, plan.azimutDeg, teintes));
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

/** L94 (Q2, L93G-27) — un arbre ou un immeuble voisin, volume de travail à demi transparent, flottait dans le ciel de la vue client de
 *  l'ERP : son pied est au sol, que le décor ne montre pas. Il n'y est plus dessiné (le décor a ses arbres), mais son ombre reste sur le
 *  toit. Atelier et lien de confiance (qui a un sol) : inchangés. */
export function voisinDansLeDecor(mesh: THREE.Mesh, opts: OptsPresentation, jeu: JeuPanneau): void {
  if (jupePorteOmbre(opts, jeu)) return;
  Object.assign(mesh.material as THREE.Material, { colorWrite: false, depthWrite: false });
  mesh.name = 'voisin-ombre-seule';
}

/** ACAL1837 — la crête du SOL du décor (`DecorClient.jsx::SolDecor`), en pixels depuis le bas du dessin de la scène : au-dessus, c'est le
 *  ciel, et l'ombre ne s'y peint pas. Le point le plus bas de la colline du fond est à 20/160 de son cadre. Sans décor : aucune borne. */
export function creteDuSolPx(toile: { bottom: number; height: number }, sol: { top: number; height: number } | null | undefined, hauteurPx: number): number {
  if (!sol || !(sol.height > 0) || !(toile.height > 0)) return SANS_CRETE_PX;
  return ((toile.bottom - (sol.top + sol.height * (20 / 160))) * hauteurPx) / toile.height;
}
const SANS_CRETE_PX = 1e6;

/** L94 (T2) — la crête RÉELLE de la colline du fond, d'un bord à l'autre de la scène (`CRETES` relevés, px depuis le bas du dessin). Une seule
 *  hauteur, la plus basse, effaçait l'ombre jusqu'à 77 px sous le pied du mur : la maison semblait flotter. Sans tracé lisible : `defaut`. */
export const CRETES = 17;
export function cretesDuSolPx(toile: { left: number; width: number; bottom: number; height: number }, crete: { x: number; y: number }[], hauteurPx: number, defaut: number): number[] {
  const dedans = [...crete].sort((a, b) => a.x - b.x);
  if (dedans.length < 2 || !(toile.width > 0) || !(toile.height > 0)) return Array.from({ length: CRETES }, () => defaut);
  return Array.from({ length: CRETES }, (_, i) => {
    const x = toile.left + (toile.width * i) / (CRETES - 1);
    const k = Math.min(dedans.length - 1, Math.max(1, dedans.findIndex((p) => p.x >= x) === -1 ? dedans.length - 1 : dedans.findIndex((p) => p.x >= x)));
    const [a, b] = [dedans[k - 1], dedans[k]];
    const t = b.x > a.x ? Math.min(1, Math.max(0, (x - a.x) / (b.x - a.x))) : 0;
    return ((toile.bottom - (a.y + (b.y - a.y) * t)) * hauteurPx) / toile.height;
  });
}
/** Les points d'écran de la crête dessinée (la partie du tracé d'avant sa première droite verticale), ou rien. */
function pointsDeLaCrete(doc: Document): { x: number; y: number }[] {
  const trace = [...doc.querySelectorAll<SVGPathElement>('.cal-client-decor-colline')].find((p) => p.getBoundingClientRect().width > 0);
  const m = trace?.getScreenCTM?.();
  if (!trace || !m || !trace.getPointAtLength) return [];
  const largeur = trace.getBBox().width;
  const pts: { x: number; y: number }[] = [];
  for (let d = 0; d <= trace.getTotalLength(); d += largeur / 60) {
    const p = trace.getPointAtLength(d);
    pts.push({ x: p.x * m.a + m.e, y: p.y * m.d + m.f });
    if (p.x >= largeur - 0.5) break;
  }
  return pts;
}

/** Enveloppe convexe (sens direct) d'un nuage de points. */
function enveloppe(points: readonly Pt[]): Pt[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const demi = (liste: readonly Pt[]) => liste.reduce<Pt[]>((h, q) => {
    while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (q[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (q[0] - h[h.length - 2][0]) <= 0) h.pop();
    return [...h, q];
  }, []);
  return [...demi(p).slice(0, -1), ...demi([...p].reverse()).slice(0, -1)];
}

/** Les contours qui se touchent (à `ecartM` près) font une seule maison : une seule ombre au sol. */
function maisons(rings: readonly (readonly Pt[])[], ecartM = 1): Pt[][] {
  const boites = rings.filter((r) => r.length >= 3).map((r) => ({ pts: [...r], b: ringsBBox([r as [number, number][]]) }));
  const groupes: typeof boites = [];
  for (const x of boites) {
    let g = x;
    for (let k = groupes.length - 1; k >= 0; k--) {
      const h = groupes[k];
      if (h.b.minX > g.b.maxX + ecartM || g.b.minX > h.b.maxX + ecartM || h.b.minY > g.b.maxY + ecartM || g.b.minY > h.b.maxY + ecartM) continue;
      const pts = [...h.pts, ...g.pts];
      g = { pts, b: ringsBBox([pts as [number, number][]]) };
      groupes.splice(k, 1);
    }
    groupes.push(g);
  }
  return groupes.map((g) => g.pts);
}

/** Portée (m) et fondu (m) de l'ombre au pied, en décor : elle s'étale devant la maison, du côté gauche vu de l'arrivée. */
const PORTEE_PIED_M = 3;
const FONDU_PIED_M = 1.6;

/** L92M, L94 (ACAL1838) — l'ombre au pied de la maison (maquette Presentation) : UNE tache douce posée sur l'herbe, à gauche et devant
 *  la maison vue de l'arrivée (`capDeg` : le cap de cette vue). Décor : jamais l'ombre du soleil (ni heure ni saison, aucun chiffre). */
export function ombreAuPied(jeu: JeuPanneau, rings: readonly (readonly Pt[])[], capDeg = 0): THREE.Mesh[] {
  if (jeu !== 'presentation') return [];
  const vers = (capDeg - 135) * DEG2RAD;
  const [dx, dy] = [Math.sin(vers) * PORTEE_PIED_M, Math.cos(vers) * PORTEE_PIED_M];
  return maisons(rings).map((pts) => {
    const coeur = contourDeborde(enveloppe(pts.flatMap(([x, y]): Pt[] => [[x, y], [x + dx, y + dy]])), () => -FONDU_PIED_M);
    // Bord arrondi : chaque sommet porte un éventail de normales ; quatre anneaux suivent la courbe du fondu (aucune arête visible).
    const bord = coeur.flatMap(([x, y], i) => {
      const [a, c] = [coeur[(i + coeur.length - 1) % coeur.length], coeur[(i + 1) % coeur.length]];
      const [t0, t1] = [Math.atan2(a[0] - x, y - a[1]), Math.atan2(x - c[0], c[1] - y)]; // normales sortantes des deux côtés
      const tour = ((t1 - t0) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
      return Array.from({ length: 9 }, (_, k): [number, number, number] => [x, y, t0 + (tour * k) / 8]);
    });
    const anneaux = [-1, -0.5, 0, 0.5, 1].map((u) => ({ d: (u + 1) * FONDU_PIED_M, a: 0.34 * (1 - (u + 1) ** 2 * (2 - u) / 4) }));
    const n = bord.length;
    const [cx, cy] = [0, 1].map((k) => coeur.reduce((t, p) => t + p[k], 0) / coeur.length);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([cx, cy, 0.02, ...anneaux.flatMap(({ d }) => bord.flatMap(([x, y, t]) => [x + Math.cos(t) * d, y + Math.sin(t) * d, 0.02]))], 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute([0.016, 0.03, 0.012, 0.34, ...anneaux.flatMap(({ a }) => bord.flatMap(() => [0.016, 0.03, 0.012, a]))], 4));
    geo.setIndex([...bord.flatMap((_, i) => [0, 1 + i, 1 + ((i + 1) % n)]), ...[0, 1, 2, 3].flatMap((r) => bord.flatMap((_, i) => {
      const [p, q] = [1 + r * n + i, 1 + r * n + ((i + 1) % n)];
      return [p, p + n, q, q, p + n, q + n];
    }))]);
    const crete = { value: Array.from({ length: CRETES }, () => SANS_CRETE_PX) };
    const largeur = { value: 1 };
    let mesuree = '';
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uCrete = crete;
      s.uniforms.uLargeur = largeur;
      s.fragmentShader = `uniform float uCrete[${CRETES}];\nuniform float uLargeur;\n${s.fragmentShader}`.replace('#include <dithering_fragment>', `#include <dithering_fragment>
float place = clamp(gl_FragCoord.x / uLargeur, 0.0, 0.9999) * ${(CRETES - 1).toFixed(1)};
int rang = int(place);
float cretier = uCrete[${CRETES - 1}];
for (int i = 0; i < ${CRETES - 1}; i++) if (i == rang) cretier = mix(uCrete[i], uCrete[i + 1], fract(place));
gl_FragColor.a *= 1.0 - smoothstep(cretier * 0.95, cretier, gl_FragCoord.y);`);
    };
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'ombre-au-pied';
    mesh.onBeforeRender = (rendu) => { // ACAL1837 — une ombre ne sort pas du sol : elle s'arrête à la crête dessinée derrière la maison
      const toile = rendu.domElement;
      const [cadre, sol] = [toile.getBoundingClientRect(), toile.ownerDocument.querySelector('.cal-client-decor-sol')?.getBoundingClientRect()];
      const cle = [cadre.left, cadre.width, cadre.bottom, cadre.height, toile.width, toile.height, sol?.top, sol?.height].join();
      if (cle === mesuree) return; // relevée une fois par taille d'écran
      mesuree = cle;
      largeur.value = toile.width;
      crete.value = cretesDuSolPx(cadre, sol ? pointsDeLaCrete(toile.ownerDocument) : [], toile.height, creteDuSolPx(cadre, sol, toile.height));
    };
    return mesh;
  });
}

/** ACAL1838 — nuance une surface montrée au client, sommet par sommet (dégradé du toit, pignon plus sombre que la façade) : la couleur ET
 *  la lueur propre du matériau suivent la nuance. */
export function nuancer(mesh: THREE.Mesh, nuance: (x: number, y: number, normale: Pt, hauteur: number) => THREE.Color): void {
  const geo = mesh.geometry;
  const [pos, nor] = [geo.attributes.position as THREE.BufferAttribute, geo.attributes.normal as THREE.BufferAttribute];
  const c = new Float32Array(pos.count * 3);
  geo.computeBoundingBox();
  const [bas, haut] = geo.type === 'ExtrudeGeometry' ? [geo.boundingBox!.min.z, geo.boundingBox!.max.z] : [0, 0]; // le mur seul ; le pignon au-dessus garde la teinte du haut
  for (let i = 0; i < pos.count; i++) nuance(pos.getX(i), pos.getY(i), [nor.getX(i), nor.getY(i)], haut > bas ? (pos.getZ(i) - bas) / (haut - bas) : 1).toArray(c, 3 * i);
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const mat = mesh.material as THREE.MeshStandardMaterial;
  mat.vertexColors = true;
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )\ntotalEmissiveRadiance *= vColor.rgb;\n#endif');
  };
}

const rapportTeintes = (teinte: number, base: number): THREE.Color => {
  const [t, b] = [new THREE.Color(teinte), new THREE.Color(base)];
  return new THREE.Color(t.r / b.r, t.g / b.g, t.b / b.b);
};

/** ACAL1838 — le dégradé du toit de la maquette : du clair (haut, à gauche vu d'en bas) au sombre (bas, à droite). */
export function degradeDuToit(ring: readonly Pt[], azimutDeg: number, teintes: { dalle: number; dalleBas: number }): (x: number, y: number) => THREE.Color {
  const az = azimutDeg * DEG2RAD;
  const axes: Pt[] = [[Math.sin(az), Math.cos(az)], [-Math.cos(az), Math.sin(az)]]; // vers l'aval, vers la droite
  const bornes = axes.map((a) => { const v = ring.map(([x, y]) => x * a[0] + y * a[1]); return [Math.min(...v), Math.max(...v)]; });
  const [haut, bas] = [new THREE.Color(1, 1, 1), rapportTeintes(teintes.dalleBas, teintes.dalle)];
  return (x, y) => haut.clone().lerp(bas, Math.min(1, Math.max(0, axes.reduce((t, a, k) => t + (x * a[0] + y * a[1] - bornes[k][0]) / ((bornes[k][1] - bornes[k][0]) || 1), 0) / 2)));
}

/** ACAL1838 — la nuance d'un mur : celle du pignon quand il longe la pente du toit, la façade sinon. L94 (T2) — les deux s'assombrissent vers
 *  le pied, dans le rapport de la maquette (façade rgb(234,225,207) en haut, rgb(224,213,190) en bas). */
export function nuanceDesMurs(azimutDeg: number, teintes: { mur: number; pignon: number }): (x: number, y: number, normale: Pt, hauteur?: number) => THREE.Color {
  const az = azimutDeg * DEG2RAD;
  const pied = rapportTeintes(0xe0d5be, 0xeae1cf);
  const [facade, pignon] = [new THREE.Color(1, 1, 1), rapportTeintes(teintes.pignon, teintes.mur)];
  return (_x, _y, n, h = 1) => (Math.abs(n[0] * Math.sin(az) + n[1] * Math.cos(az)) < Math.hypot(n[0], n[1]) * 0.7 ? pignon : facade).clone()
    .multiply(pied.clone().lerp(new THREE.Color(1, 1, 1), h));
}

/** ACAL1838 — les panneaux d'un pan en pente ne se montrent au client que du côté où ils se voient : par-dessous, seuls leur chant et leurs
 *  attaches dépassaient du faîtage, en petits traits noirs. `plan` : un point du toit et sa normale. */
export function marquerPoseEnPente(objets: readonly THREE.Object3D[], plan: { point: THREE.Vector3; azimutDeg: number; penteDeg: number }): void {
  const [az, p] = [plan.azimutDeg * DEG2RAD, plan.penteDeg * DEG2RAD];
  const normale = new THREE.Vector3(Math.sin(p) * Math.sin(az), Math.sin(p) * Math.cos(az), Math.cos(p));
  for (const o of objets) if ((o as THREE.InstancedMesh).isInstancedMesh && !o.userData.poseEnPente) o.userData.poseEnPente = { point: plan.point, normale };
}

/** L94 (T2) — vu presque par la tranche (moins de 5° au-dessus du pan), un panneau n'est qu'un filet et des tirets noirs au faîtage. */
const SINUS_RASANT = Math.sin(5 * DEG2RAD);
/** Avant chaque image : l'œil est-il au-dessus du pan (panneaux montrés) ou dessous (cachés) ? */
export function montrerPosesVues(scene: THREE.Object3D | null, oeil: THREE.Vector3): void {
  for (const o of scene?.children ?? []) {
    const pose = o.userData.poseEnPente as { point: THREE.Vector3; normale: THREE.Vector3 } | undefined;
    if (pose) o.visible = oeil.clone().sub(pose.point).normalize().dot(pose.normale) > SINUS_RASANT;
  }
}

/** ACAL1838 — le chapeau d'une cheminée (maquette) : une dalle débordante DANS la hauteur saisie, jamais au-dessus. */
export function chapeauCheminee(o: { type?: string; widthM: number; lengthM: number }, h: number): THREE.Mesh | null {
  if (o.type !== 'cheminee') return null;
  const ep = Math.min(0.12, h / 4);
  const m = new THREE.Mesh(new THREE.BoxGeometry(o.widthM + 0.24, o.lengthM + 0.24, ep), new THREE.MeshStandardMaterial({ color: TEINTES_PRESENTATION.chapeau, metalness: 0, roughness: 0.8, ...eclatPresentation(TEINTES_PRESENTATION.chapeau) }));
  m.position.z = h / 2 - ep / 2 + 0.005;
  m.name = 'chapeau-cheminee';
  m.castShadow = true;
  return m;
}

/** Les contours des AUTRES pans (sommets lng/lat) dans le repère de `ring` : celui qui contient son centre est le sien. */
export function autresPansENU(pans: readonly { vertices: readonly Pt[] }[], ring: readonly Pt[], origine: Pt, offX: number, offY: number): [number, number][][] {
  const cos = Math.cos(origine[1] * DEG2RAD);
  const [cx, cy] = [0, 1].map((k) => ring.reduce((t, p) => t + p[k], 0) / ring.length);
  return pans.map((a) => a.vertices.map(([lng, lat]): [number, number] => [(lng - origine[0]) * DEG2M * cos + offX, (lat - origine[1]) * DEG2M + offY]))
    .filter((r) => r.length >= 3 && !dansAnneau(r, cx, cy));
}

/** Les trois matériaux du décor des ouvertures (verre, porte, cadre) : couleurs de la maquette, telles quelles quel que soit le soleil
 *  (une vitre n'est pas un mur ; à l'ombre elle virait au gris). Matériaux PARTAGÉS : créés une fois par scène, jamais libérés avec
 *  une zone. Le verre est en dégradé : ses couleurs sont celles des sommets (`geometrieOuvertures`). */
export function materiauxOuvertures(): THREE.MeshBasicMaterial[] {
  const faire = (color: number, vertexColors = false) => new THREE.MeshBasicMaterial({
    color, vertexColors, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  return [faire(0xffffff, true), faire(0x8b5e45), faire(0xfbf8f2)];
}
/** Le dégradé du verre : clair en haut à gauche, plus soutenu en bas à droite (maquette). */
export const VERRE_DEGRADE = [0xb9dcee, 0x86b7d4] as const;
/** Les couleurs du verre, pour des rectangles de six sommets (bas gauche, bas droit, haut droit ; bas gauche, haut droit, haut gauche). */
export function couleursDuVerre(sommets: number): THREE.Float32BufferAttribute {
  const [clair, fonce] = VERRE_DEGRADE.map((c) => new THREE.Color(c));
  const milieu = clair.clone().lerp(fonce, 0.5);
  const coins = [milieu, fonce, milieu, milieu, milieu, clair];
  return new THREE.Float32BufferAttribute(Array.from({ length: sommets }, (_, i) => coins[i % 6].toArray()).flat(), 3);
}
