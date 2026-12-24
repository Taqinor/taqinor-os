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

/** Aligne les rangées de `panels` ; rend les nouvelles poses (même ordre, même compte) et
 *  les rangées restées en place avec leur motif. `retraitM` = retrait latéral gardé aux deux bouts.
 *  `azimutDeg` (azimut du pan) : un module sans étiquette prend la lettre que la numérotation du document lui donne. */
export function alignerRangees<T extends Pose>(
  g: FreeGeom,
  panels: readonly T[],
  mode: ModeAlignement,
  retraitM = 0,
  azimutDeg?: number,
): { panels: T[]; immobiles: { rangee: number; motif: string }[] } {
  const sortie = panels.map((p) => ({ ...p }));
  const immobiles: { rangee: number; motif: string }[] = [];
  if (mode === 'gauche' || !panels.length) return { panels: sortie, immobiles };
  const ringUV = g.ringENU.map(([x, y]) => toUV(g, x, y));
  const portee = Math.max(...ringUV.map(([u]) => u)) - Math.min(...ringUV.map(([u]) => u));
  const uv = panels.map((p) => toUV(g, p.cx, p.cy));
  // ACAL890 — un tronçon ne glisse qu'en u : seuls les modules dont la bande v croise la sienne peuvent le gêner (deux
  // emprises disjointes en v sont séparées par l'axe v, test exact). Sans ce tri, 2 000 modules gelaient l'atelier (n² × pas).
  const bandeV = (c: readonly Vec2[]) => [Math.min(...c.map((q) => q[1])), Math.max(...c.map((q) => q[1]))];
  const bandes = panels.map((p) => bandeV(panelCornersFor(g, p)));
  // La lettre de rangée ÉCRITE au document (`rangeesDeModules`, celle de la numérotation), pour une pose sans étiquette.
  const lettres = new Map<T, string>();
  if (typeof azimutDeg === 'number') for (const r of rangeesDeModules(panels, azimutDeg)) for (const m of r.modules) lettres.set(m, r.nom);
  for (const { rangee, idx } of troncons(g, uv)) {
    const dans = new Set(idx);
    // Le document nomme les rangées par leur étiquette : la note fait de même, le numéro d'ordre seulement à défaut.
    const nom = idx.map((i) => panels[i].rangee || lettres.get(panels[i])).find((e): e is string => typeof e === 'string' && e !== '') ?? String(rangee);
    const bas = Math.min(...idx.map((i) => bandes[i][0])) - 1e-3, haut = Math.max(...idx.map((i) => bandes[i][1])) + 1e-3;
    const autres = sortie.map((p, i) => (dans.has(i) || bandes[i][1] < bas || bandes[i][0] > haut ? null : panelCornersFor(g, p))).filter((c): c is Vec2[] => !!c);
    const pose = (du: number, sous: readonly number[] = idx): FreeViolation[] => {
      for (const i of sous) {
        const c = panelCornersUV(g, uv[i][0] + du, uv[i][1], panels[i].angleDeg ?? 0);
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
    // Course maximale d'un bloc dans un sens : pas grossier jusqu'au premier refus, puis dichotomie.
    const course = (sens: 1 | -1, sous: readonly number[] = idx): number => {
      let ok = 0;
      while (ok + PAS_M <= portee && !pose(sens * (ok + PAS_M), sous).length) ok += PAS_M;
      let ko = ok + PAS_M;
      for (let k = 0; k < 10; k++) {
        const m = (ok + ko) / 2;
        if (pose(sens * m, sous).length) ko = m;
        else ok = m;
      }
      return ok;
    };
    const gauche = Math.min(...idx.map((i) => uv[i][0])) - g.widthM / 2;
    const droite = Math.max(...idx.map((i) => uv[i][0])) + g.widthM / 2;
    const tri = [...idx].sort((a, b) => uv[a][0] - uv[b][0]);
    const coursePleine = { [-1]: course(-1), [1]: course(1) } as Record<1 | -1, number>;
    const L = gauche - coursePleine[-1] + retraitM;
    const R = droite + coursePleine[1] - retraitM;
    const n = idx.length;
    let cible: number[] | null = null; // centres u visés, dans l'ordre croissant de u
    // ACAL2072 — la place libre AU-DELÀ du module de bout, lui seul : quand le tronçon entier va moins loin, c'est un
    // obstacle (ou le contour) ENTRE ses modules qui le retient ; la cible d'alignement se lit sur cette place-là.
    const retenue = ([-1, 1] as const).map((sens) => {
      const libre = course(sens, [tri[sens > 0 ? tri.length - 1 : 0]]);
      return libre - coursePleine[sens] > 0.005 ? { sens, libre, v: pose(sens * (coursePleine[sens] + 0.001))[0] } : null;
    });
    if (R - L < n * g.widthM) {
      // Rangée qui remplit déjà tout le tronçon (à 5 mm près) : elle est alignée, rien à dire.
      if (n * g.widthM - (R - L) <= 0.005) continue;
      // Jamais muet : sans motif la note disait « déjà alignées » alors que rien ne pouvait bouger.
      immobiles.push({
        rangee,
        motif: `rangée ${nom} : ne peut pas bouger — ${n} module${n > 1 ? 's' : ''} (${mm(n * g.widthM)}) ne tiennent pas dans la place libre de ${mm(Math.max(0, R - L))}, retrait latéral de ${mm(retraitM)} de chaque côté compris`,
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
      const v = violationsDures(g, ringUV, c, autres, ctrl, true);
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
    const ideale = rg || rd ? cibleEntre(rg ? gauche - rg.libre + retraitM : L, rd ? droite + rd.libre - retraitM : R) : null;
    if (ideale && ideale.some((u, k) => Math.abs(u - cible![k]) >= 0.005)) {
      const raisons = [...new Set((mode === 'droite' ? [rd] : retenue).filter((r) => !!r).map((r) => (r!.v ? MOTIF[r!.v] : 'contrainte de pose')))];
      immobiles.push({ rangee, motif: `rangée ${nom} : ne peut pas atteindre sa place — ${raisons.join(', ')} entre ses modules` });
    }
    for (const { i, u } of poses) {
      const [cx, cy] = toENU(g, u, uv[i][1]);
      sortie[i].cx = cx;
      sortie[i].cy = cy;
    }
  }
  return { panels: sortie, immobiles };
}

/** Mêmes modules aux mêmes places, à 5 mm près (en deçà, rien de visible n'a bougé). */
function memesPositions(a: readonly Pose[], b: readonly Pose[]): boolean {
  return a.length === b.length && a.every((p, i) => Math.hypot(p.cx - b[i].cx, p.cy - b[i].cy) < 0.005);
}

/** D7 (R68) — « Gauche (pavage d’origine) » repose le pavage d'avant l'alignement — seulement si la
 *  pose affichée en est encore un alignement : un module posé ou déplacé depuis n'est jamais écrasé. */
function retourOrigine<T extends Pose>(g: FreeGeom, origine: readonly T[] | null, poses: readonly Pose[], retraitM: number): T[] | null {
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
export function modeAlignementDe(g: FreeGeom, panels: readonly Pose[], retraitM = 0): ModeAlignement {
  const stable = (mode: ModeAlignement) => memesPositions(alignerRangees(g, panels, mode, retraitM).panels, panels);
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
      const g = freeGeomFrom(d.ctx.layoutPlan, obstaclesDuPan(d.ctx));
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
    const g = freeGeomFrom(d.ctx.layoutPlan, obstaclesDuPan(d.ctx));
    const poses = d.pose();
    if (!g || !poses.length) return;
    select.value = modeAlignementDe(g, poses, d.retraitM());
    etatDuPan().courant = select.value as ModeAlignement;
    panAffiche = panActif();
    note.textContent = `Pose relue — ${poses.length} modules affichés.`;
  });
  select.addEventListener('change', (e) => {
    const mode = (e.target as HTMLSelectElement).value as ModeAlignement;
    const etat = etatDuPan();
    panAffiche = panActif();
    const avant = etat.courant;
    etat.courant = mode;
    const g = avecAutresPans(freeGeomFrom(d.ctx.layoutPlan, obstaclesDuPan(d.ctx)), d.ctx);
    const poses = d.pose();
    if (!g || !poses.length) {
      note.textContent = 'Aucun module posé : rien à aligner.';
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
