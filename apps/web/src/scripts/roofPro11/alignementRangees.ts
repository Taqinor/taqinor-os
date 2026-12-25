/**
 * ACAL584 — aligner les rangées d'un pan (gauche / centre / droite / justifié) par
 * POST-TRAITEMENT du pavage : `packConfig` n'est pas touché. Chaque rangée (ou tronçon de
 * rangée, quand un obstacle ou une allée la coupe) est translatée dans SON tronçon libre ;
 * chaque position est revalidée par les contraintes DURES de `freeLayout.ts` (contour,
 * panneau, obstacle). Une violation ⇒ la rangée reste en place et le motif la nomme.
 * Le compte ne change jamais. `alignerRangees(…, 'gauche')` ne bouge rien ; dans le sélecteur,
 * « Gauche » repose le pavage relevé avant l'alignement (D7, R68), en un geste annulable.
 */
import {
  FREE_EDGE_EPS_M,
  hardViolationsFor,
  panelOutsideOutline,
  panelCornersFor,
  panelCornersUV,
  toENU,
  toUV,
  type FreeGeom,
  type FreeViolation,
  type Vec2,
} from '../../lib/freeLayout';
import { distToSegment } from '../../lib/roof';
import { freeGeomFrom } from './freeMode'; import { obstaclesDuPan } from './obstacleHorsToit'; // D-ACAL-317
import { extremityTotalM, formatRetraitM, resolveSetbacks, retraitsSaisis, type PerimeterSetbacks } from '../../lib/roofPro2';
import { modeExpertActif } from './orientationOmbre';
import { rangeesDeModules } from './numerotation';
import { type Ctx } from './context';
import { avecAutresPans } from './poseCommune'; // P102-01

export type ModeAlignement = 'gauche' | 'centre' | 'droite' | 'justifie';
export const MODES_ALIGNEMENT: readonly { id: ModeAlignement; label: string }[] = [
  { id: 'gauche', label: 'Gauche (pavage d’origine)' },
  { id: 'centre', label: 'Centre' },
  { id: 'droite', label: 'Droite' },
  { id: 'justifie', label: 'Justifié (jeux égaux)' },
];

interface Pose {
  cx: number;
  cy: number;
  angleDeg?: number;
  /** Étiquette de la rangée dans le document (« A », « B »…), quand le pan est numéroté. */
  rangee?: string;
}
const MOTIF: Record<FreeViolation, string> = {
  outline: 'contour', overlap: 'autre panneau', obstacle: 'obstacle', pan: 'autre pan', setback: 'retrait', gap: 'écart',
};
const PAS_M = 0.05;

/** Nom court d'un mode pour une phrase (« Justifié », pas « Justifié (jeux égaux) » : pas de parenthèse dans la parenthèse). */
const nomCourt = (mode: ModeAlignement): string =>
  (MODES_ALIGNEMENT.find((m) => m.id === mode)?.label ?? mode).replace(/\s*\(.*\)\s*$/, '');
const mm = (m: number): string => `${(Math.round(m * 100) / 100).toFixed(2).replace('.', ',')} m`;

/** R93 — le retrait latéral QUE LE PAVAGE a réellement appliqué : « Pleine rive » le met à zéro, sinon c'est le retrait saisi.
 *  Le sélecteur retranchait le retrait saisi même marge retirée : les rangées plaquées à gauche ne pouvaient plus bouger. */
export const retraitAlignementM = (margin: 'keep' | 'remove', lateralM: number): number => (margin === 'remove' ? 0 : lateralM);

/** M3 — les retraits passés au PAVAGE : au bord il applique le plus grand de (latéral, acrotère). La grille doit partir
 *  de là, sinon sa première colonne, refusée par l'acrotère, laisse un pas entier vide à gauche. Les places permises ne
 *  changent pas ; les valeurs saisies (écran, document) non plus. */
export const retraitsDuPavage = (s: PerimeterSetbacks | undefined): PerimeterSetbacks | undefined =>
  s && { ...s, lateralM: Math.max(s.lateralM, s.parapetM) };

/** Lot 64 (ACAL547) — les champs de retrait disent la marge QUE LE PAVAGE applique : « Pleine rive » (`remove`) pave avec des
 *  retraits nuls (`setbacksForMargin`), les valeurs saisies attendent « Garder la marge » ; un retrait saisi écarte la pleine
 *  rive du balayage (ACAL1902) : la bascule est dite. Les champs ne sont jamais réécrits (la frappe reste celle de l'utilisateur). */
export function peindreMargeAppliquee(doc: Document, margin: 'keep' | 'remove', retraits: Partial<PerimeterSetbacks> | null | undefined): void {
  const wrap = doc.querySelector<HTMLElement>('.rp9-setbacks');
  if (!wrap) return;
  const retiree = margin === 'remove';
  wrap.dataset.margeRetiree = retiree ? 'oui' : 'non';
  // « Toit terrasse » (Guidé) — les reculs que le pavage applique, lisibles sans relire les champs de saisie.
  const applique = resolveSetbacks(retiree ? { lateralM: 0, extremityM: 0, parapetM: 0 } : retraits ?? undefined);
  wrap.dataset.reculLateralM = String(applique.lateralM);
  wrap.dataset.reculExtremiteM = String(applique.extremityM);
  wrap.dataset.reculAcrotereM = String(applique.parapetM);
  for (const champ of Array.from(wrap.querySelectorAll('input'))) champ.classList.toggle('opacity-60', retiree);
  let note = doc.getElementById('rp9-setback-marge');
  if (!note) {
    note = doc.createElement('p');
    note.id = 'rp9-setback-marge';
    note.className = 'rp9-note';
    wrap.prepend(note);
  }
  note.textContent = retiree
    ? 'Pleine rive : aucun retrait n’est appliqué, les panneaux vont jusqu’au bord. Les retraits ci-dessous s’appliquent avec « Garder la marge » ; en saisir un la choisit.'
    : retraitsSaisis(retraits) ? 'Retrait saisi : la marge est gardée, la pleine rive n’est plus essayée.' : '';
  note.hidden = !note.textContent;
  const dits = doc.getElementById('rp9-setback-note'); // N1 — « Retraits appliqués » ne se dit jamais en pleine rive
  if (dits) dits.hidden = retiree && !!dits.textContent?.startsWith('Retraits appliqués');
}

/** N2 — la phrase « Retraits appliqués… » dit la distance QUE LE PAVAGE applique : au bord, le plus grand du retrait et de
 *  l'acrotère (grille rentrée de l'un, chaque coin tenu à l'autre), jamais leur somme. */
export function phraseRetraits(s: PerimeterSetbacks): string {
  const m = formatRetraitM;
  const bord = (v: number) => `le plus grand des deux : ${m(Math.max(v, s.parapetM))} m au bord`;
  const bout = extremityTotalM(s);
  return (
    `Retraits appliqués : latéral ${m(s.lateralM)} m (latéral ou acrotère, ${bord(s.lateralM)}) · ` +
    `extrémité ${m(s.extremityM)} m · acrotère ${m(s.parapetM)} m · joint ${m(s.jointM)} m, extrémité et joint ensemble : ${m(bout)} m ` +
    `(ou acrotère, ${bord(bout)}).`
  );
}

/** N1 — un retrait SAISI (lisible, même égal au défaut) choisit « Garder la marge » ; `true` si la marge change, donc à repaver.
 *  La valeur seule ne le dit pas : 0,5 retapé vaut le défaut, et la pleine rive revenait toute seule. */
export function garderMargeSaisie(ctx: Pick<Ctx, 'roofType' | 'sel' | 'pinned' | 'pitchedLocks'>, champ: { value: string }): boolean {
  const note = document.getElementById('rp9-setback-note');
  if (note) note.hidden = false;
  const texte = champ.value.replace(/\s/g, '').replace(',', '.');
  if (!texte || !Number.isFinite(Number(texte))) return false;
  champ.value = champ.value.replace('.', ','); // N5 — un point validé se relit à la virgule, la frappe reste la sienne
  const change = (ctx.roofType === 'pitched' ? ctx.pitchedLocks.margin : ctx.sel.margin) !== 'keep';
  ctx.pinned.add('margin');
  ctx.sel = { ...ctx.sel, margin: 'keep' };
  ctx.pitchedLocks.margin = 'keep';
  return change;
}

/** M2 — à la réouverture, la note des retraits (vide au démarrage) redit les retraits SAISIS du document, comme à la saisie.
 *  Au défaut, rien : une pose sans retrait saisi n'en disait pas non plus. `peindreMargeAppliquee` la tait en pleine rive. */
export function redireRetraits(s: PerimeterSetbacks, toit: 'flat' | 'pitched'): void {
  const note = document.getElementById('rp9-setback-note');
  if (note && (retraitsSaisis(s) || s.jointM > 0)) note.textContent = motsDuToit(phraseRetraits(s), toit);
}

/** OBS-ACROTERE — un acrotère n'existe que sur un toit plat. En pente, le 3ᵉ retrait RESTE appliqué (tout le pourtour) : il
 *  est nommé « au pourtour », jamais masqué (un retrait invisible mais appliqué serait pire). */
export const motsDuToit = (texte: string, toit: 'flat' | 'pitched'): string =>
  toit === 'pitched'
    ? texte.replace('rive+acrotère', 'rive+pourtour').replace(/Retrait d’acrotère/g, 'Retrait au pourtour').replace(/acrotère/g, 'pourtour')
    : texte;

/** Les mots et le relevé d'acrotère selon le type du toit (plat / pente). */
export function montrerSelonToit(toit: 'flat' | 'pitched'): void {
  const libelle = document.getElementById('rp9-setback-parapet')?.closest('label')?.firstChild;
  if (libelle) libelle.textContent = `${motsDuToit('Retrait d’acrotère', toit)} (m) `;
  const note = document.getElementById('rp9-setback-note');
  if (note && toit === 'pitched') note.textContent = motsDuToit(note.textContent ?? '', toit);
  const releve = document.getElementById('rp11-bat-acrotere') as HTMLInputElement | null;
  const bloc = releve?.closest('label');
  if (!releve || !bloc) return;
  bloc.hidden = toit === 'pitched' && !releve.value.trim(); // une valeur relue reste visible, et expliquée
  let dit = bloc.querySelector<HTMLElement>('.rp11-bat-acrotere-pente');
  if (!dit && toit === 'pitched' && !bloc.hidden) {
    dit = document.createElement('span');
    dit.className = 'rp11-bat-acrotere-pente block text-lune-faint';
    dit.textContent = 'Un toit en pente n’a pas d’acrotère. Cette valeur vient du dossier, videz-la si elle est fausse.';
    bloc.appendChild(dit);
  }
  if (dit) dit.hidden = toit !== 'pitched';
}

/** R93 — les contraintes DURES, avec la tolérance « pile sur la rive » (1 mm, `FREE_EDGE_EPS_M`) que le pavage et la pose libre
 *  accordent déjà : une rangée plaquée au bord (pleine rive) a un coin EXACTEMENT sur l'arête, que `panelOutsideOutline` (strict)
 *  tranche au hasard de l'arrondi — d'où le faux « ne peut pas bouger — contour » sur une rangée qui ne dépasse pas. */
function violationsDures(
  g: FreeGeom, ringUV: readonly Vec2[], c: readonly Vec2[], autres: readonly (readonly Vec2[])[], extra: readonly (readonly Vec2[])[],
  tolerant: boolean | 'v',
): FreeViolation[] {
  const v = hardViolationsFor(g, ringUV, c, autres, extra);
  if (!tolerant || !v.includes('outline')) return v;
  const gx = c.reduce((a, p) => a + p[0], 0) / c.length;
  const gy = c.reduce((a, p) => a + p[1], 0) / c.length;
  // 'v' : la rangée qu'on DÉPLACE le long de u garde sa tolérance de 1 mm sur l'axe v seulement (arête haute/basse du pan,
  // qu'elle longe sans la quitter) ; en u, la course reste stricte : jamais un module au-delà du bout du tronçon.
  const serre = tolerant === 'v'
    ? c.map(([x, y]): Vec2 => [x, y + Math.sign(gy - y) * FREE_EDGE_EPS_M])
    : c.map(([x, y]): Vec2 => {
      const d = Math.hypot(x - gx, y - gy) || 1;
      return [x + ((gx - x) / d) * FREE_EDGE_EPS_M, y + ((gy - y) / d) * FREE_EDGE_EPS_M];
    });
  return panelOutsideOutline(serre, ringUV) ? v : v.filter((x) => x !== 'outline');
}

/** Rangées (v voisins à une demi-profondeur près), coupées en tronçons au premier vide d'un module. */
function troncons(g: FreeGeom, uv: readonly Vec2[]): { rangee: number; idx: number[] }[] {
  const ordre = uv.map((_, i) => i).sort((a, b) => uv[a][1] - uv[b][1] || uv[a][0] - uv[b][0]);
  const rangees: number[][] = [];
  for (const i of ordre) {
    const cur = rangees[rangees.length - 1];
    if (cur && uv[i][1] - uv[cur[0]][1] <= g.depthM / 2) cur.push(i);
    else rangees.push([i]);
  }
  const out: { rangee: number; idx: number[] }[] = [];
  rangees.forEach((r, k) => {
    const tri = [...r].sort((a, b) => uv[a][0] - uv[b][0]);
    let cur: number[] = [];
    for (const i of tri) {
      if (cur.length && uv[i][0] - uv[cur[cur.length - 1]][0] > 2 * g.widthM) {
        out.push({ rangee: k + 1, idx: cur });
        cur = [];
      }
      cur.push(i);
    }
    out.push({ rangee: k + 1, idx: cur });
  });
  return out;
}

/** Emprise (u, v) d'un polygone : [u min, u max, v min, v max]. */
export type Boite = [number, number, number, number];
function boiteDe(c: readonly Vec2[]): Boite {
  const b: Boite = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [u, v] of c) {
    if (u < b[0]) b[0] = u; if (u > b[1]) b[1] = u;
    if (v < b[2]) b[2] = v; if (v > b[3]) b[3] = v;
  }
  return b;
}
/** Deux emprises partagent une aire. Disjointes (ou jointives), leurs polygones ne peuvent pas se recouvrir. */
const seCroisent = (a: Boite, b: Boite): boolean =>
  a[0] < b[1] - 1e-9 && b[0] < a[1] - 1e-9 && a[2] < b[3] - 1e-9 && b[2] < a[3] - 1e-9;

/** Lot 69 — les modules rangés par case d'une grille : un candidat n'est comparé qu'à ceux dont l'emprise croise la sienne.
 *  Comparer une rangée à tous les modules de ses voisines gelait « Annuler » sur un grand toit rempli (rangées jointives). */
function indexModules(g: FreeGeom, panels: readonly Pose[]) {
  const pas = 2 * Math.max(g.widthM, g.depthM);
  const cases = new Map<string, number[]>();
  const coins: Vec2[][] = [];
  const boites: Boite[] = [];
  const surCases = (b: Boite, f: (cle: string) => void) => {
    for (let i = Math.floor(b[0] / pas); i <= Math.floor(b[1] / pas); i++)
      for (let j = Math.floor(b[2] / pas); j <= Math.floor(b[3] / pas); j++) f(`${i},${j}`);
  };
  const poser = (k: number, p: Pose) => {
    coins[k] = panelCornersFor(g, p);
    boites[k] = boiteDe(coins[k]);
    surCases(boites[k], (cle) => { const l = cases.get(cle); if (l) l.push(k); else cases.set(cle, [k]); });
  };
  panels.forEach((p, k) => poser(k, p));
  return {
    boites,
    deplacer(k: number, p: Pose) {
      surCases(boites[k], (cle) => { const l = cases.get(cle)!; l.splice(l.indexOf(k), 1); });
      poser(k, p);
    },
    /** Les modules hors de `sauf` dont l'emprise croise `b`. */
    voisins(b: Boite, sauf: ReadonlySet<number>): Vec2[][] {
      const vus = new Set<number>();
      const out: Vec2[][] = [];
      surCases(b, (cle) => {
        for (const k of cases.get(cle) ?? []) {
          if (sauf.has(k) || vus.has(k) || !seCroisent(boites[k], b)) continue;
          vus.add(k);
          out.push(coins[k]);
        }
      });
      return out;
    },
    /** Les emprises hors de `sauf` qui partagent la bande v [bas, haut]. */
    dansLaBande(bas: number, haut: number, sauf: ReadonlySet<number>): Boite[] {
      return boites.filter((b, k) => !sauf.has(k) && b[2] < haut - 1e-9 && b[3] > bas + 1e-9);
    },
  };
}

/** Lot 69 — jusqu'où un module glisse le long de u SANS qu'aucun contrôle puisse le refuser : rien devant son emprise, ni
 *  arête du contour, ni module, ni obstacle. En deçà, l'essai est inutile ; au-delà, les contraintes dures jugent comme avant. */
function courseSure(m: Boite, sens: 1 | -1, ringUV: readonly Vec2[], murs: readonly Boite[]): number {
  const [u0, u1, v0, v1] = m;
  let libre = Infinity;
  const devant = (a: number, b: number) => {
    if (sens > 0 ? b < u0 - 0.002 : a > u1 + 0.002) return; // derrière : il ne le touchera jamais
    const jeu = (sens > 0 ? a - u1 : u0 - b) - 0.005;
    if (jeu < libre) libre = jeu;
  };
  for (const b of murs) if (b[2] < v1 - 1e-9 && b[3] > v0 + 1e-9) devant(b[0], b[1]);
  // Une arête à moins de 1 mm de la rive haute ou basse est celle que la tolérance 'v' laisse longer.
  const bas = v0 + 0.9 * FREE_EDGE_EPS_M, haut = v1 - 0.9 * FREE_EDGE_EPS_M;
  for (let j = 0, k = ringUV.length - 1; j < ringUV.length; k = j++) {
    const [au, av] = ringUV[k], [bu, bv] = ringUV[j];
    if (Math.max(av, bv) < bas || Math.min(av, bv) > haut) continue;
    const uA = (v: number) => au + (bu - au) * Math.min(1, Math.max(0, (v - av) / (bv - av)));
    const x = av === bv ? au : uA(bas), y = av === bv ? bu : uA(haut);
    devant(Math.min(x, y), Math.max(x, y));
  }
  return libre;
}

/** Ce que l'alignement demande au reste du toit. Un tronçon (`sauf` = ses modules) ne glisse que le long de u. */
export interface Voisinage {
  /** Les modules hors de `sauf` qui peuvent recouvrir l'emprise `b`. */
  voisins(b: Boite, sauf: ReadonlySet<number>): Vec2[][];
  /** Parmi les places déjà retenues du tronçon, celles qui peuvent recouvrir `b`. */
  parmi(places: Vec2[][], b: Boite): Vec2[][];
  /** Par module du tronçon, la course qu'aucun contrôle ne peut refuser (0 : tout pas est essayé). */
  coursesSures(idx: readonly number[], sauf: ReadonlySet<number>, sens: 1 | -1): Map<number, number>;
  deplacer(k: number, p: Pose): void;
}
export type VoisinageDe = (g: FreeGeom, panels: readonly Pose[], ringUV: readonly Vec2[]) => Voisinage;

/** ACAL890 / lot 69 — un module n'est comparé qu'à ceux dont l'emprise croise la sienne (deux emprises disjointes sont
 *  séparées, test exact), et les pas libres sont sautés. Sans ce tri, 2 000 modules gelaient l'atelier (n² × pas). */
const voisinageIndexe: VoisinageDe = (g, panels, ringUV) => {
  const index = indexModules(g, panels);
  const obstaclesUV = g.obstacles.filter((o) => o.ring.length >= 3).map((o): Boite => {
    const b = boiteDe(o.ring.map(([x, y]) => toUV(g, x, y)));
    const m = o.clearanceM + 1e-6;
    return [b[0] - m, b[1] + m, b[2] - m, b[3] + m];
  });
  return {
    voisins: index.voisins,
    parmi: (places, b) => places.filter((o) => seCroisent(boiteDe(o), b)),
    coursesSures(idx, sauf, sens) {
      const emprises = idx.map((i) => index.boites[i]);
      const murs = [...index.dansLaBande(Math.min(...emprises.map((b) => b[2])), Math.max(...emprises.map((b) => b[3])), sauf), ...obstaclesUV];
      return new Map(idx.map((i) => [i, courseSure(index.boites[i], sens, ringUV, murs)]));
    },
    deplacer: index.deplacer,
  };
};

/** La géométrie du pan PLUS la distance minimale de chaque coin à toute rive (retrait d'acrotère / pourtour). */
export type GeomAlignement = FreeGeom & { riveM?: number };

/** `g` avec le retrait de pourtour QUE LE PAVAGE applique (« Pleine rive » : aucun). Le seul retrait latéral ne le
 *  remplace pas : une rive en biais, ou un acrotère réglé plus large que le latéral, mettait des modules dans la marge. */
export function avecRive(g: FreeGeom | null, ctx: { sel?: { margin?: 'keep' | 'remove' }; setbacks?: PerimeterSetbacks }): GeomAlignement | null {
  return g && { ...g, riveM: ctx.sel?.margin === 'keep' ? resolveSetbacks(ctx.setbacks).parapetM : 0 };
}

/** Distance du coin le plus proche d'une rive (m). */
const ecartRive = (coins: readonly Vec2[], ringUV: readonly Vec2[]): number =>
  Math.min(...coins.flatMap((p) => ringUV.map((a, i) => distToSegment(p, a, ringUV[(i + 1) % ringUV.length]))));

/** Aligne les rangées de `panels` ; rend les nouvelles poses (même ordre, même compte) et
 *  les rangées restées en place avec leur motif. `retraitM` = retrait latéral gardé aux deux bouts.
 *  `azimutDeg` (azimut du pan) : un module sans étiquette prend la lettre que la numérotation du document lui donne. */
export function alignerRangees<T extends Pose>(
  g: GeomAlignement,
  panels: readonly T[],
  mode: ModeAlignement,
  retraitM = 0,
  azimutDeg?: number,
  /** `true` : rendre la main dès qu'un module a bougé (5 mm) — pour qui demande seulement « ce mode les bouge-t-il ? ». */
  arretSiBouge = false,
  voisinageDe: VoisinageDe = voisinageIndexe,
): { panels: T[]; immobiles: { rangee: number; motif: string }[] } {
  const sortie = panels.map((p) => ({ ...p }));
  const immobiles: { rangee: number; motif: string }[] = [];
  if (mode === 'gauche' || !panels.length) return { panels: sortie, immobiles };
  const ringUV = g.ringENU.map(([x, y]) => toUV(g, x, y));
  const portee = Math.max(...ringUV.map(([u]) => u)) - Math.min(...ringUV.map(([u]) => u));
  const uv = panels.map((p) => toUV(g, p.cx, p.cy));
  const voisinage = voisinageDe(g, sortie, ringUV);
  // La lettre de rangée ÉCRITE au document (`rangeesDeModules`, celle de la numérotation), pour une pose sans étiquette.
  const lettres = new Map<T, string>();
  if (typeof azimutDeg === 'number') for (const r of rangeesDeModules(panels, azimutDeg)) for (const m of r.modules) lettres.set(m, r.nom);
  for (const { rangee, idx } of troncons(g, uv)) {
    const dans = new Set(idx);
    // Le document nomme les rangées par leur étiquette : la note fait de même, le numéro d'ordre seulement à défaut.
    const nom = idx.map((i) => panels[i].rangee || lettres.get(panels[i])).find((e): e is string => typeof e === 'string' && e !== '') ?? String(rangee);
    let sures: Record<1 | -1, Map<number, number>> | null = null; // calculées une fois la pose actuelle acceptée
    const coinsDe = (i: number, du: number) => panelCornersUV(g, uv[i][0] + du, uv[i][1], panels[i].angleDeg ?? 0);
    // Marge de pourtour exigée : le retrait réglé ; un module posé plus près (à la main) ne s'en rapproche pas davantage.
    const ecarts = new Map(g.riveM ? idx.map((i) => [i, ecartRive(coinsDe(i, 0), ringUV)]) : []);
    const exigee = (i: number) => Math.min((g.riveM ?? 0) - FREE_EDGE_EPS_M, ecarts.get(i) ?? 0) - 1e-6;
    const tropPres = (i: number, c: readonly Vec2[]) => exigee(i) > 0 && ecartRive(c, ringUV) < exigee(i);
    const pose = (du: number, sous: readonly number[] = idx): FreeViolation[] => {
      const sure = du ? sures?.[du > 0 ? 1 : -1] : undefined;
      for (const i of sous) {
        if (sure && Math.abs(du) < sure.get(i)!) continue;
        const c = panelCornersUV(g, uv[i][0] + du, uv[i][1], panels[i].angleDeg ?? 0);
        const autres = voisinage.voisins(boiteDe(c), dans);
        const v = violationsDures(g, ringUV, c, autres, [], du === 0 ? true : 'v'); // la pose ACTUELLE est tolérée à 1 mm ; un déplacement aussi, sur l'axe v seulement (arête haute/basse) — jamais hors du contour en u
        if (v.length) return v;
      }
      return [];
    };
    const refus = pose(0);
    if (refus.length) {
      immobiles.push({ rangee, motif: `rangée ${nom} : ne peut pas bouger — ${MOTIF[refus[0]]}` });
      continue;
    }
    sures = { [-1]: voisinage.coursesSures(idx, dans, -1), [1]: voisinage.coursesSures(idx, dans, 1) } as Record<1 | -1, Map<number, number>>;
    // Course maximale d'un bloc dans un sens : pas grossier jusqu'au premier refus, puis dichotomie.
    const course = (sens: 1 | -1, sous: readonly number[] = idx): number => {
      let ok = 0;
      const sure = Math.min(...sous.map((i) => sures![sens].get(i)!));
      while (ok + PAS_M <= portee && (ok + PAS_M < sure || !pose(sens * (ok + PAS_M), sous).length)) ok += PAS_M;
      let ko = ok + PAS_M;
      for (let k = 0; k < 10; k++) {
        const m = (ok + ko) / 2;
        if (pose(sens * m, sous).length) ko = m;
        else ok = m;
      }
      return ok;
    };
    // Course sans entrer dans la marge de pourtour (un module à plus de |du| de la marge n'est pas mesuré).
    const courseRive = (sens: 1 | -1, sous: readonly number[] = idx): number => {
      if (!ecarts.size) return Infinity;
      const tient = (du: number) => sous.every((i) => ecarts.get(i)! - du >= exigee(i) || !tropPres(i, coinsDe(i, sens * du)));
      let ok = 0;
      while (ok + PAS_M <= portee && tient(ok + PAS_M)) ok += PAS_M;
      let ko = ok + PAS_M;
      for (let k = 0; k < 10; k++) {
        const m = (ok + ko) / 2;
        if (tient(m)) ok = m;
        else ko = m;
      }
      return ok;
    };
    const gauche = Math.min(...idx.map((i) => uv[i][0])) - g.widthM / 2;
    const droite = Math.max(...idx.map((i) => uv[i][0])) + g.widthM / 2;
    const tri = [...idx].sort((a, b) => uv[a][0] - uv[b][0]);
    const coursePleine = { [-1]: course(-1), [1]: course(1) } as Record<1 | -1, number>;
    // Les deux bouts : le retrait latéral devant ce qui arrête la course, ET la marge de pourtour (le plus strict des deux).
    const boutG = (course: number, sous?: readonly number[]) => Math.max(gauche - course + retraitM, gauche - courseRive(-1, sous));
    const boutD = (course: number, sous?: readonly number[]) => Math.min(droite + course - retraitM, droite + courseRive(1, sous));
    const L = boutG(coursePleine[-1]);
    const R = boutD(coursePleine[1]);
    const n = idx.length;
    let cible: number[] | null = null; // centres u visés, dans l'ordre croissant de u
    // ACAL2072 — la place libre AU-DELÀ du module de bout, lui seul : quand le tronçon entier va moins loin, c'est un
    // obstacle (ou le contour) ENTRE ses modules qui le retient ; la cible d'alignement se lit sur cette place-là.
    const retenue = ([-1, 1] as const).map((sens) => {
      const libre = course(sens, [tri[sens > 0 ? tri.length - 1 : 0]]);
      return libre - coursePleine[sens] > 0.005 ? { sens, libre, v: pose(sens * (coursePleine[sens] + 0.001))[0] } : null;
    });
    // « Justifié » resserre les jeux ; « Centre » et « Droite » déplacent le bloc ENTIER, jeux compris.
    const besoin = mode === 'justifie' ? n * g.widthM : droite - gauche;
    if (R - L < besoin) {
      // Rangée qui remplit déjà tout le tronçon (à 5 mm près) : elle est alignée, rien à dire.
      if (besoin - (R - L) <= 0.005) continue;
      // Jamais muet : sans motif la note disait « déjà alignées » alors que rien ne pouvait bouger.
      immobiles.push({
        rangee,
        motif: `rangée ${nom} : ne peut pas bouger — ${n} module${n > 1 ? 's' : ''} (${mm(n * g.widthM > R - L ? n * g.widthM : besoin)}) ne tiennent pas dans la place libre de ${mm(Math.max(0, R - L))}, retrait latéral de ${mm(retraitM)} de chaque côté compris`,
      });
      continue;
    }
    const cibleEntre = (l: number, r: number): number[] | null => {
      if (mode === 'centre') return tri.map((i) => uv[i][0] + (l + (r - l - (droite - gauche)) / 2 - gauche));
      if (mode === 'droite') return tri.map((i) => uv[i][0] + (r - droite));
      if (n < 2) return null;
      const jeu = (r - l - n * g.widthM) / (n - 1);
      return tri.map((_, k) => l + g.widthM / 2 + k * (g.widthM + jeu));
    };
    cible = cibleEntre(L, R);
    if (!cible) {
      immobiles.push({ rangee, motif: `rangée ${nom} : un seul module, rien à justifier` });
      continue;
    }
    const poses = tri.map((i, k) => ({ i, u: cible![k] }));
    const ctrl: Vec2[][] = [];
    let motif: FreeViolation | null = null;
    for (const { i, u } of poses) {
      const c = panelCornersUV(g, u, uv[i][1], panels[i].angleDeg ?? 0);
      const boite = boiteDe(c);
      const v = violationsDures(g, ringUV, c, voisinage.voisins(boite, dans), voisinage.parmi(ctrl, boite), true);
      if (tropPres(i, c)) v.push('setback');
      if (v.length) {
        motif = v[0];
        break;
      }
      ctrl.push(c);
    }
    if (motif) {
      immobiles.push({ rangee, motif: `rangée ${nom} : ne peut pas bouger — ${MOTIF[motif]}` });
      continue;
    }
    // ACAL2072 — la cible atteignable n'est pas la cible d'alignement (à 5 mm près) : la rangée est retenue, et le dit,
    // même si elle a bougé de quelques millimètres ; sinon la note concluait « déjà alignées ».
    const [rg, rd] = retenue;
    const ideale = rg || rd ? cibleEntre(rg ? boutG(rg.libre, [tri[0]]) : L, rd ? boutD(rd.libre, [tri[tri.length - 1]]) : R) : null;
    if (ideale && ideale.some((u, k) => Math.abs(u - cible![k]) >= 0.005)) {
      const raisons = [...new Set((mode === 'droite' ? [rd] : retenue).filter((r) => !!r).map((r) => (r!.v ? MOTIF[r!.v] : 'contrainte de pose')))];
      immobiles.push({ rangee, motif: `rangée ${nom} : ne peut pas atteindre sa place — ${raisons.join(', ')} entre ses modules` });
    }
    for (const { i, u } of poses) {
      const [cx, cy] = toENU(g, u, uv[i][1]);
      sortie[i].cx = cx;
      sortie[i].cy = cy;
      voisinage.deplacer(i, sortie[i]);
    }
    if (arretSiBouge && idx.some((i) => Math.hypot(sortie[i].cx - panels[i].cx, sortie[i].cy - panels[i].cy) >= 0.005)) break;
  }
  return { panels: sortie, immobiles };
}

/** Mêmes modules aux mêmes places, à 5 mm près (en deçà, rien de visible n'a bougé). */
function memesPositions(a: readonly Pose[], b: readonly Pose[]): boolean {
  return a.length === b.length && a.every((p, i) => Math.hypot(p.cx - b[i].cx, p.cy - b[i].cy) < 0.005);
}

/** D7 (R68) — « Gauche (pavage d’origine) » repose le pavage d'avant l'alignement — seulement si la
 *  pose affichée en est encore un alignement : un module posé ou déplacé depuis n'est jamais écrasé. */
function retourOrigine<T extends Pose>(g: GeomAlignement, origine: readonly T[] | null, poses: readonly Pose[], retraitM: number): T[] | null {
  if (!origine || origine.length !== poses.length) return null;
  if (memesPositions(origine, poses)) return origine.map((p) => ({ ...p }));
  const encoreAligne = (['centre', 'droite', 'justifie'] as const)
    .some((m) => memesPositions(alignerRangees(g, origine, m, retraitM).panels, poses));
  return encoreAligne ? origine.map((p) => ({ ...p })) : null;
}
export const MOTIF_ORIGINE_PERDUE = 'Le pavage d’origine n’est plus repris : des modules ont été posés ou déplacés depuis l’alignement. Rien n’a bougé ; Ctrl+Z revient en arrière geste par geste.';
/** Reprise R68 — pan déjà aligné quand on l'a ouvert : son pavage d'avant l'alignement n'a jamais été vu ici. */
export const MOTIF_ORIGINE_INCONNUE = 'Le pavage d’origine de ce pan n’est pas connu : il était déjà aligné quand vous l’avez ouvert. Rien n’a bougé.';

/** ACAL1521 — l'événement que l'éditeur émet quand la pose affichée vient d'être restaurée ou rechargée. */
export const EVT_POSE_RELUE = 'rp9:pose-relue';

/** ACAL1521 — le mode d'alignement que les positions POSÉES disent : le premier mode qui ne les
 *  bouge plus ; aucun (ou tous : rangée pleine, indifférente) ⇒ « gauche », le pavage d'origine. */
export function modeAlignementDe(g: GeomAlignement, panels: readonly Pose[], retraitM = 0): ModeAlignement {
  // Lot 69 — Annuler / Rétablir relit la pose, il ne réaligne pas le toit : chaque mode s'arrête à la première rangée qu'il bougerait.
  const stable = (mode: ModeAlignement) => memesPositions(alignerRangees(g, panels, mode, retraitM, undefined, true).panels, panels);
  const fixes = (['centre', 'droite', 'justifie'] as const).filter(stable);
  return fixes.length === 0 || fixes.length === 3 ? 'gauche' : fixes[0];
}

type EditeurPose = { isFreeMode: () => boolean; freePanels: () => readonly { cx: number; cy: number; face?: 'E' | 'W' }[] };

/** Les modules RÉELLEMENT posés AVEC leur cellule de lattice (l'index que `scene3d` connaît) —
 *  la SEULE copie de cette règle (l'entrée `roof-tool-pro11.ts` l'appelle). */
export function pavageCellulesDe(ctx: Ctx, editeur: EditeurPose): { cellule: number; cx: number; cy: number; face?: 'E' | 'W' }[] {
  if (editeur.isFreeMode()) return editeur.freePanels().map((p, i) => ({ cellule: i, ...p }));
  const grid = ctx.layoutPlan?.grid;
  if (!grid) return [];
  const st = ctx.layoutState;
  if (st && st.cells.length === grid.panels.length && st.occupied.size) {
    return [...st.occupied]
      .filter((i) => i >= 0 && i < st.cells.length)
      .sort((a, b) => a - b)
      .map((i) => ({ cellule: i, cx: st.cells[i].cx, cy: st.cells[i].cy, face: st.cells[i].face }));
  }
  const n = Math.max(0, Math.min(grid.panels.length, Math.round(ctx.layoutOptimalCount)));
  return grid.panels.slice(0, n).map((p, i) => ({ cellule: i, cx: p.cx, cy: p.cy, face: p.face }));
}

/** Les modules RÉELLEMENT posés, dans le repère ENU du pavage courant (extrait de l'entrée). */
export function pavagePoseDe(ctx: Ctx, editeur: EditeurPose): { cx: number; cy: number; face?: 'E' | 'W' }[] {
  return pavageCellulesDe(ctx, editeur).map(({ cellule: _c, ...p }) => p);
}

export interface DepsAlignement {
  ctx: Ctx;
  /** Pose réelle du pan actif. */
  pose: () => { cx: number; cy: number; face?: 'E' | 'W' }[];
  /** Repose les positions (placement libre) ; false = refusé. */
  poser: (panels: readonly { cx: number; cy: number; face?: 'E' | 'W' }[]) => boolean;
  retraitM: () => number;
  /** Photo d'historique avant le geste (Ctrl+Z). */
  photo: () => void;
  /** Hôte : le sélecteur est ajouté après lui. */
  ancre: () => HTMLElement | null;
}

/** Lot 69 — pose par ailes : l'alignement ne connaît qu'UNE cote de module ; sur deux sens il ferait se chevaucher. */
export const MOTIF_DEUX_SENS = 'Ce pan mêle des modules portrait et paysage : l’alignement des rangées n’y est pas proposé. Rien n’a bougé.';
const deuxSens = (ctx: Ctx): boolean => new Set(ctx.layoutPlan?.grid.panels.map((p) => p.orient)).size > 1;

/** Monte le sélecteur « Alignement des rangées » (niveau expert) sous la priorité de pose. */
export function monterAlignementRangees(d: DepsAlignement): void {
  const ancre = d.ancre();
  if (!ancre || document.getElementById('rp9-alignement-rangees')) return;
  const wrap = document.createElement('div');
  wrap.id = 'rp9-alignement-rangees';
  wrap.className = 'rp9-priorite';
  wrap.hidden = !modeExpertActif();
  wrap.innerHTML = '<label for="rp9-alignement-select">Alignement des rangées</label>'
    + `<select id="rp9-alignement-select" class="rp9-input">${MODES_ALIGNEMENT.map((m) => `<option value="${m.id}">${m.label}</option>`).join('')}</select>`
    + '<p id="rp9-alignement-note" class="rp9-note" role="status"></p>';
  ancre.insertAdjacentElement('afterend', wrap);
  // Le mode Expert se change après le montage (corps de page ou adresse) : le sélecteur le suit.
  const suivreMode = () => { wrap.hidden = !modeExpertActif(); };
  if (typeof MutationObserver !== 'undefined') new MutationObserver(suivreMode).observe(document.body, { attributes: true, attributeFilter: ['data-mode-expert'] });
  window.addEventListener('popstate', suivreMode);
  const note = wrap.querySelector<HTMLElement>('#rp9-alignement-note')!;
  const select = wrap.querySelector('select')!;
  let enCours = false; // le geste du sélecteur lui-même : sa note et sa valeur font foi
  // D7 — par PAN (clé : identifiant du pan actif lu au moment du geste) : le mode affiché AVANT le
  // geste (la liste a déjà la nouvelle valeur dans `change`) et le pavage d'origine, relevé quand on
  // quitte « Gauche » : c'est lui que « Gauche » repose. Reprise R68 : ouvrir un autre pan n'émet
  // aucune relecture de pose ; une mémoire unique suivait donc l'utilisateur d'un pan à l'autre.
  const memoire = new Map<string, { courant: ModeAlignement; origine: { cx: number; cy: number; face?: 'E' | 'W' }[] | null }>();
  const panActif = (): string => String(d.ctx.activeAreaId ?? '');
  /** La mémoire du pan actif ; un pan pas encore vu prend le mode que ses positions posées disent. */
  const etatDuPan = () => {
    const cle = panActif();
    let etat = memoire.get(cle);
    if (!etat) {
      const g = avecRive(freeGeomFrom(d.ctx.layoutPlan, obstaclesDuPan(d.ctx)), d.ctx);
      const poses = d.pose();
      etat = { courant: g && poses.length ? modeAlignementDe(g, poses, d.retraitM()) : 'gauche', origine: null };
      memoire.set(cle, etat);
    }
    return etat;
  };
  let panAffiche = panActif(); // le pan dont la liste et la note parlent
  // La liste et la note redisent le pan ouvert avant tout choix (elles gardaient celui d'avant).
  const resynchroniser = () => {
    if (panActif() === panAffiche) return;
    panAffiche = panActif();
    select.value = etatDuPan().courant;
    note.textContent = '';
  };
  select.addEventListener('focus', resynchroniser);
  select.addEventListener('pointerdown', resynchroniser);
  // ACAL1521 — Ctrl+Z / Ctrl+Y / réouverture : la liste redit la pose RÉELLE, la note les modules affichés.
  document.addEventListener(EVT_POSE_RELUE, () => {
    if (enCours || !wrap.isConnected) return;
    const g = avecRive(freeGeomFrom(d.ctx.layoutPlan, obstaclesDuPan(d.ctx)), d.ctx);
    const poses = d.pose();
    if (!g || !poses.length) return;
    select.value = modeAlignementDe(g, poses, d.retraitM());
    // Le mode vient d'être lu : un pan pas encore vu le prend tel quel, sans le relire une seconde fois.
    const courant = select.value as ModeAlignement, etat = memoire.get(panActif());
    if (etat) etat.courant = courant;
    else memoire.set(panActif(), { courant, origine: null });
    panAffiche = panActif();
    note.textContent = `Pose relue — ${poses.length} modules affichés.`;
  });
  select.addEventListener('change', (e) => {
    const mode = (e.target as HTMLSelectElement).value as ModeAlignement;
    const etat = etatDuPan();
    panAffiche = panActif();
    const avant = etat.courant;
    etat.courant = mode;
    const g = avecRive(avecAutresPans(freeGeomFrom(d.ctx.layoutPlan, obstaclesDuPan(d.ctx)), d.ctx), d.ctx);
    const poses = d.pose();
    if (!g || !poses.length) {
      note.textContent = 'Aucun module posé : rien à aligner.';
      return;
    }
    if (deuxSens(d.ctx)) {
      note.textContent = MOTIF_DEUX_SENS;
      select.value = etat.courant = 'gauche';
      return;
    }
    if (mode !== 'gauche' && avant === 'gauche') etat.origine = poses.map((p) => ({ ...p }));
    const origine = etat.origine;
    const libelle = nomCourt(mode);
    let cible: { cx: number; cy: number; face?: 'E' | 'W' }[];
    let refus = '';
    if (mode === 'gauche') {
      const retour = retourOrigine(g, origine, poses, d.retraitM());
      if (!retour) {
        note.textContent = origine
          ? MOTIF_ORIGINE_PERDUE
          : avant === 'gauche' ? 'Gauche : c’est déjà le pavage d’origine — rien n’a bougé.' : MOTIF_ORIGINE_INCONNUE;
        return;
      }
      cible = retour;
    } else {
      const res = alignerRangees(g, poses, mode, d.retraitM(), d.ctx.layoutPlan?.pack.azimuthDeg);
      cible = res.panels;
      refus = [...new Set(res.immobiles.map((r) => r.motif))].join(' ; '); // une phrase par rangée, même à plusieurs tronçons
    }
    // D8 (R68 j7) — rien de visible ne bouge (pose déjà dans ce mode, à quelques micromètres près) :
    // aucune photo d'historique, sinon Ctrl+Z dirait « Action annulée » sans effet visible.
    if (memesPositions(cible, poses)) {
      note.textContent = mode === 'gauche'
        ? 'Gauche : c’est déjà le pavage d’origine — rien n’a bougé.'
        : refus
          // Des rangées n'ont PAS pu bouger : « déjà alignées » serait faux, la note dit ce qui les retient.
          ? `Rien n’a bougé (${libelle}) : ${refus}.`
          : `Rangées déjà alignées (${libelle}) : rien n’a bougé.`;
      return;
    }
    d.photo();
    const etaitLibre = !!d.ctx.freeMode;
    enCours = true;
    let ok: boolean;
    try { ok = d.poser(cible); } finally { enCours = false; }
    note.textContent = !ok
      ? 'Alignement refusé : rien n’a bougé.'
      : mode === 'gauche'
        ? `Pavage d’origine reposé — ${poses.length} modules, compte inchangé. Ctrl+Z restaure l’alignement précédent.`
        : `Rangées alignées (${libelle}) — ${poses.length} modules, compte inchangé.${refus ? ` ${refus}.` : ''} Ctrl+Z restaure.`;
    // D9 (R68) — `poser` passe par la relecture d'un dossier (« Placement libre du dossier rechargé —
    // N panneaux reposés à l'identique ») : la note de la disposition dit à la place le geste fait,
    // et le passage en placement libre quand la pose était en grille.
    const noteDispo = ok ? document.getElementById('rp9-layout-note') : null;
    if (noteDispo) noteDispo.textContent = `${note.textContent}${etaitLibre ? '' : ' La pose passe en placement libre.'}`;
  });
}
