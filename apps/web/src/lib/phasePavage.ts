/**
 * O106-3 — LE BALAYAGE PARTAGÉ des poses uniformes (toit plat : `packCells`, toit en pente :
 * `packFlushCells`), qui recopiaient la même double boucle rangées × colonnes.
 *
 * Marge latérale : un panneau ne dépasse la marge demandée ni à gauche ni à droite. Le départ du
 * balayage ne bornait que la gauche ; à droite seule la distance à la rive était respectée.
 *
 * Colonnes : la grille partait TOUJOURS de la marge latérale. Changer la marge décalait donc toutes
 * les colonnes, qui retombaient plus mal sur la rive d'en face, un bord biais ou un obstacle, et une
 * marge plus petite pouvait loger MOINS de panneaux. Le départ historique reste la règle ; il ne cède
 * qu'à un départ qui loge STRICTEMENT plus. Le meilleur départ se cherche parmi les débuts de bandes
 * libres : glisser la grille vers la gauche jusqu'à buter ne fait perdre aucun panneau.
 *
 * Rangées : même règle pour la première rangée, qui partait toujours du retrait d'extrémité (voir
 * `departRangees.ts`). L'entraxe des rangées, donc l'ombre portée, ne change jamais.
 */
import { makeCellTests, makeClearanceAt, latticeDims } from './estimatorBrainGeom';
import { bandesDansLeToit, auPlus, compterDans, compteurDe, horsObstacles, obstacleEnBandes, type Bande, type ToitEnBandes } from './bandesLibres';
import { departsDeRangee, plafondDeRangee } from './departRangees';
import { ringUVBounds, uvToENU } from './roofGrid';
import { extremityTotalM, type PerimeterSetbacks } from './roofPro2';

type Pt = [number, number];
const DEG2RAD = Math.PI / 180;
/** Près d'un bout de bande, l'arrondi pourrait contredire le test exact : lui seul décide. */
const FLOU_M = 1e-6;
const somme = (xs: number[]): number => xs.reduce((s, x) => s + x, 0);

export interface CelluleDePavage {
  /** Empreinte au sol d'UN panneau dans le sens d'empilement (m) = L·cos β. */
  panelDepthM: number;
  /** Profondeur de la cellule posée (m) : Sud = panelDepth ; est-ouest = 2 · panelDepth. */
  cellDepthM: number;
  /** Pas cellule à cellule dans le sens d'empilement (m). */
  pitchM: number;
  /** Largeur le long de la rangée (m). */
  rowWidthM: number;
  /** Panneaux par cellule : 1, ou 2 pour le chevron est-ouest. */
  panelsPerCell: number;
  /** CAL75 — écart latéral entre deux panneaux d'une rangée (m), 2 cm sauf réglage. */
  colGapM: number;
}

export interface DemandeDePavage {
  ringENU: Pt[];
  obstructionsENU: Pt[][];
  azimuthDeg: number;
  setbacks: PerimeterSetbacks;
  cell: CelluleDePavage;
  clearanceM: number;
  clearancesM?: number[];
  overhangM: number;
  /** Règle d'obstacle : empreinte entière, ou centre seul (mesure de l'ancienne règle). */
  centreSeul: boolean;
  epsM: number;
  maxCells: number;
}

export interface PanneauPave {
  cx: number;
  cy: number;
  /** Rang du panneau dans sa cellule (0, ou 1 pour la seconde moitié d'un chevron). */
  k: number;
}

/** Le repère du pavage, ses bornes et ses deux tests exacts (tient dans le toit, touche un obstacle). */
function preparer(d: DemandeDePavage) {
  const az = d.azimuthDeg * DEG2RAD;
  const s: Pt = [Math.sin(az), Math.cos(az)]; // empilement des rangées vers la visée
  const u: Pt = [-s[1], s[0]]; // axe long des rangées
  const b = ringUVBounds(d.ringENU, u, s);
  const colPitch = d.cell.rowWidthM + d.cell.colGapM;
  // W108 — débord : la fenêtre s'étend d'un nombre ENTIER de pas de chaque côté (phase inchangée).
  const dims = latticeDims(b, d.cell.pitchM, colPitch, d.overhangM, d.maxCells);
  if (!dims) return null;
  // CAL76 — c'est le TOTAL extrémité + joint qui borne l'empilement.
  const extremite = extremityTotalM(d.setbacks);
  const jeu = d.overhangM + d.epsM;
  const enUV = ([x, y]: Pt): Pt => [x * u[0] + y * u[1], x * s[0] + y * s[1]];
  return {
    enUV,
    colPitch,
    cols: dims.cols,
    rows: dims.rows,
    vStart: b.vMin + extremite - dims.ohRows * d.cell.pitchM,
    uStart: b.uMin + d.setbacks.lateralM - dims.ohCols * colPitch,
    vMin: b.vMin,
    vDebut: b.vMin + extremite - jeu,
    vFin: b.vMax - extremite + jeu,
    gauche: b.uMin + d.setbacks.lateralM - jeu,
    droite: b.uMax - d.setbacks.lateralM + jeu,
    toENU: uvToENU(u, s),
    ...makeCellTests(d.ringENU, d.obstructionsENU, d.clearancesM, d.clearanceM, d.setbacks.parapetM, d.overhangM, d.epsM),
  };
}
type Repere = NonNullable<ReturnType<typeof preparer>>;

/** Pose la grille dont la première colonne démarre en `uStart` ; chaque panneau est validé au rectangle exact. */
function balayer(d: DemandeDePavage, r: Repere, uStart: number, cols: number): PanneauPave[] {
  const { toENU } = r;
  const { cellDepthM, panelDepthM, rowWidthM } = d.cell;
  const panels: PanneauPave[] = [];
  const toit = enBandes(d, r);
  for (let i = 0; i < r.rows; i++) {
    const v0 = r.vStart + i * d.cell.pitchM;
    const v1 = v0 + cellDepthM;
    if (v1 > r.vFin) break;
    const libres = bandesDansLeToit(toit, v0, v1, rowWidthM);
    for (let c = 0; c < cols; c++) {
      const u0 = uStart + c * r.colPitch;
      const u1 = u0 + rowWidthM;
      if (u0 < r.gauche || u1 > r.droite) continue;
      // L94 (Q6) — les bandes libres disent déjà si l'empreinte tient ; au micron du bord seulement, le rectangle exact tranche.
      if (!libres.some(([a, b]) => u0 >= a - FLOU_M && u0 <= b + FLOU_M)) continue;
      if (!libres.some(([a, b]) => u0 >= a + FLOU_M && u0 <= b - FLOU_M)
        && !r.cellInside([toENU(u0, v0), toENU(u1, v0), toENU(u1, v1), toENU(u0, v1)])) continue;
      for (let k = 0; k < d.cell.panelsPerCell; k++) {
        const va = v0 + panelDepthM * k;
        const vb = va + panelDepthM;
        const centre = toENU(u0 + rowWidthM / 2, va + panelDepthM / 2);
        // PV60 — l'empreinte RÉELLE du panneau k : ses 4 coins puis son centre.
        const sonde = d.centreSeul ? [centre] : [toENU(u0, va), toENU(u1, va), toENU(u1, vb), toENU(u0, vb), centre];
        if (!r.hitsObstruction(sonde)) panels.push({ cx: centre[0], cy: centre[1], k });
      }
    }
  }
  return panels;
}

/** Le toit et ses obstacles dans le repère des rangées, prêts pour le calcul des bandes libres. */
function enBandes(d: DemandeDePavage, r: Repere): ToitEnBandes {
  return {
    ring: d.ringENU.map(r.enUV),
    obstacles: d.obstructionsENU.map((o) => obstacleEnBandes(o.map(r.enUV))),
    degagementDe: makeClearanceAt(d.clearancesM, d.clearanceM),
    margeM: d.setbacks.parapetM - d.overhangM - d.epsM,
    gauche: r.gauche,
    droite: r.droite,
  };
}

/** Bandes libres d'une rangée, une liste par panneau de la cellule (les deux moitiés d'un chevron se comptent à part). */
function bandesDeLaRangee(d: DemandeDePavage, toit: ToitEnBandes, v0: number): Bande[] {
  const { panelDepthM, rowWidthM, cellDepthM, panelsPerCell } = d.cell;
  const dansLeToit = bandesDansLeToit(toit, v0, v0 + cellDepthM, rowWidthM);
  if (!dansLeToit.length) return [];
  return Array.from({ length: panelsPerCell }, (_, k) => horsObstacles(toit, dansLeToit, v0 + panelDepthM * k, v0 + panelDepthM * (k + 1), rowWidthM)).flat();
}

/** Première colonne de la grille qui loge le plus de panneaux, `null` si aucune ne fait mieux que `aBattre`.
 *  À compte égal, le départ le plus proche de l'historique : la pose bouge le moins possible. */
function meilleurDepart(bandes: Bande[], r: Repere, aBattre: number): { uStart: number; n: number } | null {
  const ecart = (phase: number) => {
    const e = (((phase - r.uStart) % r.colPitch) + r.colPitch) % r.colPitch;
    return Math.min(e, r.colPitch - e);
  };
  let choix: number | null = null;
  let n = aBattre;
  const compter = compteurDe(bandes, r.colPitch); // L94 (Q6)
  for (const phase of new Set(bandes.map((b) => b[0]))) {
    const m = compter(phase, n);
    if (m > n || (choix !== null && m === n && ecart(phase) < ecart(choix) - 1e-9)) {
      n = m;
      choix = phase;
    }
  }
  return choix === null ? null : { uStart: choix - Math.ceil((choix - r.gauche) / r.colPitch) * r.colPitch, n };
}

/** La grille (première rangée et première colonne) qui loge STRICTEMENT plus que l'historique, sinon `null`. */
function meilleureGrille(d: DemandeDePavage, r: Repere): { r: Repere; uStart: number; n: number } | null {
  const toit = enBandes(d, r);
  const { pitchM, cellDepthM, rowWidthM } = d.cell;
  const rangees = (vStart: number) => {
    const out: number[] = [];
    for (let v0 = vStart; v0 + cellDepthM <= r.vFin; v0 += pitchM) out.push(v0);
    return out;
  };
  const enPlace = rangees(r.vStart).flatMap((v0) => bandesDeLaRangee(d, toit, v0));
  let n = compterDans(enPlace, r.uStart, r.colPitch, Infinity, 0);
  let choix: { r: Repere; uStart: number; n: number } | null = null;
  const essayer = (vStart: number, plafonds: number[]) => {
    let plafond = somme(plafonds);
    const bandes: Bande[] = [];
    for (const [i, v0] of rangees(vStart).entries()) {
      if (plafond <= n) return; // plus aucune colonne ne peut faire mieux
      const b = bandesDeLaRangee(d, toit, v0);
      plafond += somme(auPlus(b, r.colPitch)) - (plafonds[i] ?? 0);
      bandes.push(...b);
    }
    if (plafond <= n) return;
    const mieux = meilleurDepart(bandes, r, n);
    if (!mieux) return;
    n = mieux.n;
    choix = { r: { ...r, vStart, rows: rangees(vStart).length }, uStart: mieux.uStart, n };
  };
  const plafondsDe = (vStart: number) => rangees(vStart).map((v0) => d.cell.panelsPerCell * plafondDeRangee(toit, v0, v0 + cellDepthM, rowWidthM, r.colPitch));
  essayer(r.vStart, plafondsDe(r.vStart));
  const departs = departsDeRangee(r.vMin, r.vDebut, pitchM).map((v) => ({ v, plafonds: plafondsDe(v) }));
  for (const x of departs.sort((p, q) => somme(q.plafonds) - somme(p.plafonds) || p.v - q.v)) essayer(x.v, x.plafonds);
  return choix;
}

/** Pave de vrais rectangles de panneaux dans le tracé (retraits, débord et obstacles respectés). */
export function paverUniforme(d: DemandeDePavage): PanneauPave[] {
  if (d.ringENU.length < 3) return [];
  const r = preparer(d);
  if (!r) return [];
  const grille = d.centreSeul ? null : meilleureGrille(d, r); // centre seul : ancienne règle, gardée pour la seule mesure
  const mieux = grille ? balayer(d, grille.r, grille.uStart, Math.ceil((r.droite - grille.uStart) / r.colPitch) + 1) : [];
  if (grille && mieux.length >= grille.n) return mieux;
  const historique = balayer(d, r, r.uStart, r.cols); // le rectangle exact a le dernier mot
  return mieux.length > historique.length ? mieux : historique;
}
