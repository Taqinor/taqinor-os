/**
 * P102-01 — deux pans (ou champs au sol) tracés au MÊME endroit : le dire dès le tracé, surligner les deux, et ne jamais
 * paver la partie commune (un panneau n'est posé qu'une fois à un endroit). Rien n'est refusé ni modifié : le tracé reste
 * corrigeable, un dossier rouvert garde la pose enregistrée.
 *
 * Jumeau serveur : `backend/django_core/core/calepinage/recouvrement.py` (même algorithme, mêmes seuils, mêmes cas de test).
 */
import type * as maplibregl from 'maplibre-gl';
import { isSimplePolygon, type LngLat } from '../../lib/roof';
import { areaLabel } from '../../lib/roofAreas';
import { DEG2M, DEG2RAD } from './constants';
import { $ } from './dom';

type Point = readonly [number, number];
type Anneau = Point[];

/** Un recouvrement n'est retenu qu'au-delà de 0,05 m² ET de 1 % du plus petit des deux : une arête ou un sommet partagé
 *  (faîtage, noue), à la précision d'un clic près, n'en est pas un. */
export const RECOUVREMENT_MIN_M2 = 0.05;
export const RECOUVREMENT_MIN_PART = 0.01;
/** Un éclat de découpe plus petit ne retire aucun panneau : il n'est pas rendu. */
const ECLAT_M2 = 1e-4;

const croix = (o: Point, a: Point, b: Point): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

function aireSignee(p: readonly Point[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i += 1) {
    const [q, r] = [p[i], p[(i + 1) % p.length]];
    s += q[0] * r[1] - r[0] * q[1];
  }
  return s / 2;
}

/** Contour simple (concave compris) → triangles directs (« oreilles »). Contour dégénéré : les triangles trouvés, sans boucler. */
function trianguler(contour: readonly Point[]): Anneau[] {
  const p = aireSignee(contour) < 0 ? [...contour].reverse() : [...contour];
  const triangles: Anneau[] = [];
  // Un sommet posé SUR la diagonale c → a (creux d'un toit en L) retient l'oreille comme un sommet dedans.
  const estOreille = (a: Point, b: Point, c: Point) => croix(a, b, c) > 1e-12
    && !p.some((q) => q !== a && q !== b && q !== c && croix(a, b, q) > 0 && croix(b, c, q) > 0 && croix(c, a, q) >= -1e-12);
  while (p.length > 3) {
    const n = p.length;
    let i = p.findIndex((b, k) => Math.abs(croix(p[(k + n - 1) % n], b, p[(k + 1) % n])) <= 1e-12); // sommet aligné : retiré, sans triangle
    if (i < 0) {
      i = p.findIndex((b, k) => estOreille(p[(k + n - 1) % n], b, p[(k + 1) % n]));
      if (i < 0) return triangles;
      triangles.push([p[(i + n - 1) % n], p[i], p[(i + 1) % n]]);
    }
    p.splice(i, 1);
  }
  if (p.length === 3 && aireSignee(p) > 1e-12) triangles.push(p);
  return triangles;
}

/** Le triangle `sujet` coupé par le triangle `coupe` (tous deux directs) : un convexe, ou rien. */
function couper(sujet: Anneau, coupe: Anneau): Anneau {
  let sortie = sujet;
  for (let i = 0; i < coupe.length && sortie.length; i += 1) {
    const [a, b] = [coupe[i], coupe[(i + 1) % coupe.length]];
    const entree = sortie;
    sortie = [];
    entree.forEach((q, k) => {
      const r = entree[(k + 1) % entree.length];
      const [dq, dr] = [croix(a, b, q), croix(a, b, r)];
      if (dq >= 0) sortie.push(q);
      if ((dq > 0 && dr < 0) || (dq < 0 && dr > 0)) sortie.push([q[0] + ((r[0] - q[0]) * dq) / (dq - dr), q[1] + ((r[1] - q[1]) * dq) / (dq - dr)]);
    });
  }
  return sortie;
}

export interface PartieCommune {
  aireM2: number;
  /** La partie commune en morceaux convexes disjoints. */
  morceaux: LngLat[][];
}

/** L'intersection de deux contours `[lng, lat]` ; `null` sous le seuil (contours disjoints, ou qui se touchent seulement). PUR. */
export function partieCommune(a: readonly LngLat[], b: readonly LngLat[]): PartieCommune | null {
  if (a.length < 3 || b.length < 3) return null;
  const [lng0, lat0] = a[0];
  const cosLat = Math.max(1e-6, Math.cos(lat0 * DEG2RAD));
  const enMetres = (c: readonly LngLat[]): Anneau => c.map(([lng, lat]) => [(lng - lng0) * DEG2M * cosLat, (lat - lat0) * DEG2M]);
  const [pa, pb] = [enMetres(a), enMetres(b)];
  const bornes = (p: Anneau, k: 0 | 1) => [Math.min(...p.map((q) => q[k])), Math.max(...p.map((q) => q[k]))];
  for (const k of [0, 1] as const) {
    const [[aMin, aMax], [bMin, bMax]] = [bornes(pa, k), bornes(pb, k)];
    if (!(aMin < bMax && bMin < aMax)) return null;
  }
  const morceaux: Anneau[] = [];
  let aireM2 = 0;
  for (const ta of trianguler(pa)) {
    for (const tb of trianguler(pb)) {
      const m = couper(ta, tb);
      const aire = m.length >= 3 ? aireSignee(m) : 0;
      if (aire <= ECLAT_M2) continue;
      aireM2 += aire;
      morceaux.push(m);
    }
  }
  const plusPetit = Math.min(Math.abs(aireSignee(pa)), Math.abs(aireSignee(pb)));
  if (aireM2 <= RECOUVREMENT_MIN_M2 || aireM2 <= RECOUVREMENT_MIN_PART * plusPetit) return null;
  return { aireM2, morceaux: morceaux.map((m) => m.map(([x, y]) => [lng0 + x / (DEG2M * cosLat), lat0 + y / DEG2M] as LngLat)) };
}

interface Trace { id: string; nom: string; sol: boolean; actif: boolean; vertices: LngLat[] }
interface Atelier {
  areas?: readonly { id: string; vertices?: LngLat[] | null }[] | null;
  activeAreaId?: string | null;
  vertices?: readonly LngLat[] | null;
  surfacesPose?: readonly { kind: string; id: string; label?: string; vertices?: LngLat[] }[] | null;
}
export interface Superposition extends PartieCommune { a: Trace; b: Trace }

/** Ce qui porte des panneaux au même niveau : les pans (l'actif au contour VIVANT, même pas encore fermé) et les champs au
 *  sol. Une façade est verticale et une ombrière peut couvrir ce qui est dessous : ni l'une ni l'autre n'est comparée. */
function traces(ctx: Atelier): Trace[] {
  const vivant = [...(ctx.vertices ?? [])];
  const pans = [...(ctx.areas ?? [])];
  if (!pans.some((p) => p.id === ctx.activeAreaId)) pans.push({ id: ctx.activeAreaId ?? 'actif', vertices: vivant });
  return [
    ...pans.map((p, i) => {
      const actif = p.id === (ctx.activeAreaId ?? 'actif');
      return { id: p.id, nom: `le pan « ${areaLabel(i)} »`, sol: false, actif, vertices: actif ? vivant : (p.vertices ?? []) };
    }),
    ...(ctx.surfacesPose ?? []).filter((s) => s.kind === 'sol')
      .map((s) => ({ id: s.id, nom: `le champ au sol « ${s.label || s.id} »`, sol: true, actif: false, vertices: s.vertices ?? [] })),
  ].filter((t) => t.vertices.length >= 3 && isSimplePolygon(t.vertices));
}

const dernieres = new WeakMap<object, { cle: string; paires: Superposition[] }>();
/** Toutes les paires qui se recouvrent ; dans une paire du pan actif, il est toujours `a`. Relue par chaque pavage, chaque liste
 *  et chaque redessin : la recherche n'est refaite que si un contour, un nom ou le pan ouvert a changé (un sommet se déplace
 *  SUR PLACE : la clé porte les coordonnées, jamais la référence). */
export function superpositions(ctx: Atelier): Superposition[] {
  const cle = JSON.stringify([ctx.activeAreaId, ctx.vertices, ctx.areas?.map((p) => [p.id, p.id === ctx.activeAreaId ? null : p.vertices]),
    ctx.surfacesPose?.filter((s) => s.kind === 'sol').map((s) => [s.id, s.label, s.vertices])]);
  const deja = dernieres.get(ctx);
  if (deja?.cle === cle) return deja.paires;
  const t = traces(ctx);
  const paires = t.flatMap((x, i) => t.slice(i + 1).flatMap((y) => {
    const commune = partieCommune(x.vertices, y.vertices);
    return commune ? [{ ...commune, ...(y.actif ? { a: y, b: x } : { a: x, b: y }) }] : [];
  }));
  dernieres.set(ctx, { cle, paires });
  return paires;
}

/** La phrase dite pour une paire. */
export function phraseSuperposition(s: Superposition): string {
  const m2 = s.aireM2.toLocaleString('fr-FR', { maximumFractionDigits: s.aireM2 < 1 ? 2 : 1 });
  const sujet = s.a.actif ? 'Ce pan' : s.a.nom.replace(/^l/, 'L');
  const regle = s.a.sol || s.b.sol ? 'un même endroit ne peut porter qu’un pan ou un champ' : 'un même endroit du toit ne peut porter qu’un pan';
  return `${sujet} recouvre ${s.b.nom} sur ${m2} m² : ${regle}. Corrigez le contour de l’un des deux.`;
}

const rejeux = new WeakMap<object, number>();
/** Rejoue une pose déjà enregistrée ou tenue (`actif`) : le pavage qui la reçoit garde la partie commune, sinon ouvrir un
 *  dossier existant lui retirerait des panneaux sans geste. */
export function sansInterdire<T>(ctx: object, actif: boolean, f: () => T): T {
  if (!actif) return f();
  rejeux.set(ctx, (rejeux.get(ctx) ?? 0) + 1);
  try { return f(); } finally { rejeux.set(ctx, (rejeux.get(ctx) ?? 1) - 1); }
}

/** Lot 69 — un rejeu garde EN CE MOMENT la partie commune du pan actif : ce qui est posé dépasse ce qu'un clic poserait. */
export const communeGardee = (ctx: Atelier): boolean => !!rejeux.get(ctx) && superpositions(ctx).some((s) => s.a.actif);
/** Lot 69 — calcule une ANNONCE pendant un rejeu : le clic, lui, laisse la partie commune vide (54 annoncés, 42 posés). */
export function horsRejeu<T>(ctx: object, f: () => T): T {
  const n = rejeux.get(ctx);
  if (!n) return f();
  rejeux.set(ctx, 0);
  try { return f(); } finally { rejeux.set(ctx, n); }
}

/** Les anneaux interdits au pavage du pan actif : ceux reçus, puis ce qu'il partage avec un autre pan. */
export function avecPartiesCommunes(ctx: Atelier, anneaux: LngLat[][]): LngLat[][] {
  return rejeux.get(ctx) ? anneaux : [...anneaux, ...superpositions(ctx).filter((s) => s.a.actif).flatMap((s) => s.morceaux)];
}

/** Les parties communes de tout le site, en zones interdites pour le moteur de calcul. */
export function zonesCommunes(ctx: Atelier): { id: string; nature: 'INTERDITE'; vertices: LngLat[]; setbackM: number }[] {
  return superpositions(ctx).flatMap((s, i) => s.morceaux.map((vertices, k) => ({ id: `superposition-${i + 1}-${k + 1}`, nature: 'INTERDITE' as const, vertices, setbackM: 0 })));
}

/** La phrase dite quand la partie commune est laissée vide. */
export const phrasePartieVide = (noms: readonly string[]): string => `La partie commune avec ${[...new Set(noms)].join(' et ')} reste vide : un même endroit ne porte qu’un panneau.`;

/** Ce qu'un champ au sol partage avec les pans et les autres champs, et la phrase qui le dit. */
export interface PartageDuChamp { phrase: string; morceauxM: Point[][] }

/** Le moteur remplit un champ au sol sans connaître le reste du site : ce qu'un pan ou un autre champ occupe déjà lui est
 *  donné, en mètres dans le repère de `contourM` (est/nord, centré sur la moyenne des sommets). `null` sans partie commune. */
export function partageDuChamp(ctx: Atelier, champ: { id: string; vertices?: readonly LngLat[] | null } | null | undefined): PartageDuChamp | null {
  const sommets = champ?.vertices ?? [];
  const paires = superpositions(ctx).filter((s) => [s.a, s.b].some((t) => t.sol && t.id === champ?.id));
  if (!paires.length || !sommets.length) return null;
  const [lng0, lat0] = [0, 1].map((k) => sommets.reduce((s, v) => s + v[k], 0) / sommets.length);
  const cosLat = Math.cos(lat0 * DEG2RAD);
  return {
    phrase: phrasePartieVide(paires.map((s) => (s.a.sol && s.a.id === champ?.id ? s.b.nom : s.a.nom))),
    morceauxM: paires.flatMap((s) => s.morceaux).map((m) => m.map(([lng, lat]) => [(lng - lng0) * DEG2M * cosLat, (lat - lat0) * DEG2M] as Point)),
  };
}

const cartes = new WeakMap<object, maplibregl.Map>();
const SOURCE = 'rp9-superposition';

function surligner(map: maplibregl.Map | undefined, pans: Trace[]): void {
  if (!map || typeof map.getSource !== 'function' || typeof map.addSource !== 'function') return;
  const data = { type: 'FeatureCollection', features: pans.map((p) => ({ type: 'Feature', properties: { id: p.id }, geometry: { type: 'Polygon', coordinates: [[...p.vertices, p.vertices[0]]] } })) };
  try {
    const source = map.getSource(SOURCE) as maplibregl.GeoJSONSource | undefined;
    if (source) return void source.setData(data as never);
    if (!pans.length) return;
    map.addSource(SOURCE, { type: 'geojson', data } as never);
    map.addLayer({ id: `${SOURCE}-fond`, type: 'fill', source: SOURCE, paint: { 'fill-color': '#dc2626', 'fill-opacity': 0.18 } } as never);
    map.addLayer({ id: `${SOURCE}-ligne`, type: 'line', source: SOURCE, paint: { 'line-color': '#dc2626', 'line-width': 4 } } as never);
  } catch { /* style pas prêt : le prochain redessin retrouvera la carte */ }
}

/** Dit et surligne les pans superposés, ou retire l'avis quand il n'y en a plus. Appelé à chaque redessin du tracé (`map`
 *  fournie) et de la liste des pans. L'avis vit à côté de la barre d'état, que chaque recalcul réécrit. */
export function signalerSuperpositions(ctx: Atelier, map?: maplibregl.Map): void {
  if (map) cartes.set(ctx, map);
  const paires = superpositions(ctx);
  surligner(cartes.get(ctx), [...new Set(paires.flatMap((s) => [s.a, s.b]))]);
  if (typeof document === 'undefined') return;
  const statut = $('rp9-status');
  let avis = $('rp9-superposition');
  if (!paires.length) return void avis?.remove();
  if (!avis) {
    if (!statut?.parentElement) return;
    avis = document.createElement('p');
    avis.id = 'rp9-superposition';
    avis.className = 'mt-1 whitespace-pre-line text-sm font-medium text-red-600';
    avis.setAttribute('role', 'alert');
    statut.parentElement.insertBefore(avis, statut.nextSibling);
  }
  const texte = paires.map(phraseSuperposition).join('\n');
  if (avis.textContent !== texte) avis.textContent = texte;
}
