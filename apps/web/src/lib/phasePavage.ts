/**
 * O106-3 — LE BALAYAGE PARTAGÉ des poses uniformes (toit plat : `packCells`, toit en pente :
 * `packFlushCells`), qui recopiaient la même double boucle rangées × colonnes.
 *
 * Marge latérale : un panneau ne dépasse la marge demandée ni à gauche ni à droite. Le départ du
 * balayage ne bornait que la gauche ; à droite seule la distance à la rive était respectée.
 */
import { makeCellTests, latticeDims } from './estimatorBrainGeom';
import { ringUVBounds, uvToENU } from './roofGrid';
import { extremityTotalM, type PerimeterSetbacks } from './roofPro2';

type Pt = [number, number];
const DEG2RAD = Math.PI / 180;

export interface CelluleDePavage {
  /** Empreinte au sol d'UN panneau dans le sens d'empilement (m). */
  panelDepthM: number;
  /** Profondeur de la cellule posée (m). */
  cellDepthM: number;
  /** Pas cellule à cellule dans le sens d'empilement (m). */
  pitchM: number;
  /** Largeur le long de la rangée (m). */
  rowWidthM: number;
  /** Panneaux par cellule : 1, ou 2 pour le chevron est-ouest. */
  panelsPerCell: number;
  /** Écart latéral entre deux panneaux d'une rangée (m). */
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
  return {
    colPitch,
    cols: dims.cols,
    rows: dims.rows,
    vStart: b.vMin + extremite - dims.ohRows * d.cell.pitchM,
    uStart: b.uMin + d.setbacks.lateralM - dims.ohCols * colPitch,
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
  for (let i = 0; i < r.rows; i++) {
    const v0 = r.vStart + i * d.cell.pitchM;
    const v1 = v0 + cellDepthM;
    if (v1 > r.vFin) break;
    for (let c = 0; c < cols; c++) {
      const u0 = uStart + c * r.colPitch;
      const u1 = u0 + rowWidthM;
      if (u0 < r.gauche || u1 > r.droite) continue;
      if (!r.cellInside([toENU(u0, v0), toENU(u1, v0), toENU(u1, v1), toENU(u0, v1)])) continue;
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

/** Pave de vrais rectangles de panneaux dans le tracé (retraits, débord et obstacles respectés). */
export function paverUniforme(d: DemandeDePavage): PanneauPave[] {
  if (d.ringENU.length < 3) return [];
  const r = preparer(d);
  return r ? balayer(d, r, r.uStart, r.cols) : [];
}
