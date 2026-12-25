// ACAL528 — rectangles de modules en lng/lat depuis le SEUL document enregistré. Aucun import de
// `three` ni de `maplibre-gl` : la page « Photos du site » (ERP, alias `@roofpro/modulesGeo`) n'a que
// le document. `panelQuadsLngLat` est la formule UNIQUE (CAL104), déplacée telle quelle de
// `scene3d.ts` (qui la ré-exporte) : aucun calcul de quadrilatère neuf.
import { WGS84_RADIUS } from '../../lib/geo';
import { MODULE_ATELIER_PAR_DEFAUT } from '../../lib/roofPro2';
import type { LngLat } from '../../lib/roof';

/** Un module posé, en lng/lat : les quatre coins tels que la 3D les a placés. */
export type PlanQuad = LngLat[];

export const PLAN_DEG2RAD = Math.PI / 180;
export const PLAN_DEG2M = PLAN_DEG2RAD * WGS84_RADIUS;

/**
 * CAL104 — quads lng/lat des modules POSÉS, reconstruits depuis la géométrie que la 3D a
 * déjà placée : centres ENU (`cx`, `cy`, repère `origin`), empreinte au sol du module
 * (`slopeLenM × cos β` dans le sens de la pente, `rowWidthM` le long de la rangée) et
 * azimut du pavage. Pose MIXTE : un centre qui porte un `orient` opposé à la pose de la grille
 * échange les deux cotes (même règle que `scene3d`). AUCUN pavage n'est refait : on habille des centres existants, donc le
 * COMPTE est exactement celui de la 3D.
 */
export function panelQuadsLngLat(
  origin: LngLat,
  centers: readonly { cx: number; cy: number; orient?: 'portrait' | 'landscape' }[],
  slopeLenM: number,
  rowWidthM: number,
  tiltDeg: number,
  azimuthDeg: number,
): PlanQuad[] {
  const cosLat = Math.max(1e-6, Math.cos(origin[1] * PLAN_DEG2RAD));
  const cosTilt = Math.cos((tiltDeg || 0) * PLAN_DEG2RAD);
  // L'azimut oriente les rangées : on tourne le rectangle du même angle.
  const a = (azimuthDeg || 0) * PLAN_DEG2RAD;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  // Empreinte AU SOL dans le sens de la pente : la longueur du module vue de dessus.
  const coins = (pente: number, rangee: number): [number, number][] => {
    const depth = Math.max(1e-6, pente * cosTilt);
    const width = Math.max(1e-6, rangee);
    return [[-width / 2, -depth / 2], [width / 2, -depth / 2], [width / 2, depth / 2], [-width / 2, depth / 2]];
  };
  const droit = coins(slopeLenM, rowWidthM);
  const echange = coins(rowWidthM, slopeLenM);
  const dominantPortrait = slopeLenM >= rowWidthM;
  return centers.map((c) =>
    (c.orient && (c.orient === 'portrait') !== dominantPortrait ? echange : droit).map(([dx, dy]) => {
      const e = c.cx + dx * ca + dy * sa;
      const n = c.cy - dx * sa + dy * ca;
      return [origin[0] + e / (PLAN_DEG2M * cosLat), origin[1] + n / PLAN_DEG2M] as LngLat;
    }),
  );
}

/** Un pan du document, vu par la page de photo : ses modules en lng/lat, ou le MOTIF de leur absence. */
export interface ModulesDuPan {
  panId: string;
  quads: PlanQuad[];
  /** Le modèle posé, nommé. Le module par défaut de l'atelier est dit tel quel, jamais en silence. */
  moduleNomme?: string;
  motif?: string;
}

export const MODULE_PAR_DEFAUT_NOMME = "module par défaut de l'atelier";
type Obj = Record<string, unknown>;
const estObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const positif = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

/** Document ancien SANS sens écrit : `true` seulement si les positions PROUVENT le portrait, c.-à-d. que les
 *  modules non tournés (`angleDeg` absent ou nul) se chevauchent couchés en paysage et pas en portrait.
 *  Non décidable (rien ne chevauche, ou les deux sens chevauchent) ⇒ `false` : le repli paysage reste. */
function positionsProuventPortrait(panels: readonly Obj[], long: number, court: number, tiltDeg: number, azimuthDeg: number): boolean {
  const a = azimuthDeg * PLAN_DEG2RAD;
  const cosTilt = Math.cos(tiltDeg * PLAN_DEG2RAD);
  const droits = panels
    .filter((p) => !p.angleDeg)
    .map((p) => ({ u: Number(p.cx) * Math.cos(a) - Number(p.cy) * Math.sin(a), v: Number(p.cx) * Math.sin(a) + Number(p.cy) * Math.cos(a), orient: p.orient }));
  const chevauchent = (defaut: 'portrait' | 'landscape'): boolean => {
    const poses = droits.map((p) => ((p.orient ?? defaut) === 'portrait' ? { ...p, w: court, d: long * cosTilt } : { ...p, w: long, d: court * cosTilt }));
    // 1 cm de tolérance : deux modules jointifs ne se chevauchent pas.
    return poses.some((p, i) => poses.slice(i + 1).some((q) => Math.abs(p.u - q.u) < (p.w + q.w) / 2 - 0.01 && Math.abs(p.v - q.v) < (p.d + q.d) / 2 - 0.01));
  };
  return chevauchent('landscape') && !chevauchent('portrait');
}

/** Les rectangles de modules de CHAQUE pan posé du document enregistré. Grand côté du module le long
 *  de la rangée, petit côté dans la pente (comme `roofPro2.cotesDePavage`). Dimensions `null` ou module
 *  introuvable au catalogue ⇒ ce pan est rendu SANS quadrilatère, avec son motif — jamais une
 *  dimension supposée. L'angle par module n'existe pas dans `panelQuadsLngLat` : non repris. */
export function modulesDuDocument(document: unknown): ModulesDuPan[] {
  const doc = estObj(document) ? document : {};
  const catalogue = (Array.isArray(doc.modules) ? doc.modules : []).filter(estObj);
  const resultat: ModulesDuPan[] = [];
  for (const z of Array.isArray(doc.zones) ? doc.zones : []) {
    const g = estObj(z) && estObj(z.geometry) ? z.geometry : null;
    if (!g || !Array.isArray(g.panels) || !Array.isArray(g.origin)) continue;
    const panId = String((z as Obj).id ?? '');
    const moduleId = typeof g.moduleId === 'string' && g.moduleId ? g.moduleId : null;
    let rowWidthM: number;
    let slopeLenM: number;
    let moduleNomme: string;
    if (moduleId === null) {
      rowWidthM = MODULE_ATELIER_PAR_DEFAUT.longM;
      slopeLenM = MODULE_ATELIER_PAR_DEFAUT.courtM;
      moduleNomme = MODULE_PAR_DEFAUT_NOMME;
    } else {
      const m = catalogue.find((c) => c.id === moduleId);
      if (!m) {
        resultat.push({ panId, quads: [], motif: "le panneau posé n'est plus au catalogue : choisissez-le de nouveau à l'étape Panneaux" });
        continue;
      }
      if (!positif(m.longueurMm) || !positif(m.largeurMm)) {
        resultat.push({ panId, quads: [], moduleNomme: String(m.libelle ?? moduleId), motif: 'dimensions du module non saisies' });
        continue;
      }
      rowWidthM = Math.max(m.longueurMm, m.largeurMm) / 1000;
      slopeLenM = Math.min(m.longueurMm, m.largeurMm) / 1000;
      moduleNomme = String(m.libelle ?? moduleId);
    }
    const poses = (g.panels as unknown[]).filter(estObj).filter((p) => Number.isFinite(p.cx) && Number.isFinite(p.cy));
    const tilt = Number(g.tiltDeg) || 0;
    const azimut = Number(g.azimuthDeg) || 0;
    // Portrait écrit au pan = grand côté DANS LA PENTE, comme la 3D (`poseEcrite`) ; `orient` par panneau prime ensuite.
    const portrait = g.panelOrientation === 'portrait' || (g.panelOrientation === undefined && positionsProuventPortrait(poses, rowWidthM, slopeLenM, tilt, azimut));
    if (portrait) [rowWidthM, slopeLenM] = [slopeLenM, rowWidthM];
    const quads = panelQuadsLngLat(g.origin as unknown as LngLat, poses as unknown as { cx: number; cy: number }[], slopeLenM, rowWidthM, tilt, azimut);
    resultat.push({ panId, quads, moduleNomme });
  }
  return resultat;
}
