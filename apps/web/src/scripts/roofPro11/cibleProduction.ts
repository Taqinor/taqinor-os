// ACAL470 — objectif de production annuelle tapé (kWh/an) → nombre de panneaux.
// Fonction PURE : N = plus petit entier tel que N × kWh/panneau ≥ objectif, borné par
// `clamp` (clampNeeded) et par ce qui tient. AUCUNE marge de couverture (le +10 % de la
// facture ne vaut pas pour un objectif tapé).
import { type MatrixEvalV6, type MatrixV6Result } from '../../lib/estimatorBrainV6';
import { motPanneaux } from './affichageErp';
import { compte } from './accord';

export type SensPose = 'portrait' | 'landscape';

export interface ResultatCible {
  panneaux: number;
  /** vrai quand l'objectif dépasse le posable : `panneaux` = le maximum, `maxKwhAn` son énergie. */
  plafonne: boolean;
  maxKwhAn: number;
  /** ACAL1618 — le sens de pose du maximum (dit seulement quand l'objectif est plafonné). */
  sens?: SensPose;
  /** lot 17 (D-ACAL-86) — vrai quand le rendement n'est ni servi ni simulé : la phrase le dit. */
  estimation?: boolean;
}

export function panneauxPourCible(
  objectifKwhAn: number,
  kwhParPanneau: number,
  tiennent: number,
  clamp: (n: number) => number,
  sens?: SensPose,
): ResultatCible | null {
  if (!(objectifKwhAn > 0) || !(kwhParPanneau > 0)) return null;
  const max = Math.max(1, Math.min(Math.floor(tiennent) || 1, clamp(Number.MAX_SAFE_INTEGER)));
  const brut = Math.ceil(objectifKwhAn / kwhParPanneau - 1e-9);
  if (brut > max) return { panneaux: max, plafonne: true, maxKwhAn: Math.round(max * kwhParPanneau), ...(sens ? { sens } : {}) };
  return { panneaux: clamp(brut), plafonne: false, maxKwhAn: Math.round(brut * kwhParPanneau) };
}

/** ACAL1903 — le maximum du toit : son nombre, son sens (portrait / paysage ; absent en pose mixte) et, quand il vient du
 *  solveur, SA production annuelle (une autre pose que celle affichée : son rendement par panneau diffère). */
export interface MaxDuToit { n: number; sens?: SensPose; kwhAn?: number }

/** ACAL1903 — le gagnant du solveur vivant sans plafond de besoin = la pose que « + » atteint ; `kwhAn` = sa production.
 *  `pose` = ce que le clic pose (rejeu 23 : `poseSousSeuil` sur le re-pavage du gagnant, écarts réglés et seuil d'accès
 *  solaire compris) : il FAIT le nombre, la production suit (même rendement par panneau). Rien ne tient ⇒ `null`. */
export function maxDuSolveur<W extends { placedCount: number; layout: string }>(w: W | null | undefined, kwhAn: (w: W) => number, pose?: number): MaxDuToit | null {
  if (!w || !(w.placedCount > 0)) return null;
  const n = Math.max(0, pose ?? w.placedCount);
  if (!(n > 0)) return null;
  const sens = w.layout === 'portrait' || w.layout === 'landscape' ? w.layout : undefined;
  return { n, ...(sens ? { sens } : {}), kwhAn: (kwhAn(w) * n) / w.placedCount };
}

/** ACAL1618 — l'objectif tapé lu sur l'état de la carte : borné par le maximum du toit quand il est connu ; plafonné,
 *  la production dite est celle de CE maximum (ACAL1903), sinon le rendement de la carte affichée. */
export function cibleDepuisCarte(
  objectifKwhAn: number,
  e: { kwhParPanneau: number; tiennent: number; maxSens?: MaxDuToit | null; estimation?: boolean } | null,
  clamp: (n: number) => number,
): ResultatCible | null {
  if (!e) return null;
  const max = e.maxSens;
  const b = panneauxPourCible(objectifKwhAn, e.kwhParPanneau, max?.n ?? e.tiennent, clamp, max?.sens);
  const r = b && e.estimation ? { ...b, estimation: true } : b;
  return r?.plafonne && max?.kwhAn != null && r.panneaux === max.n ? { ...r, maxKwhAn: Math.round(max.kwhAn) } : r;
}

const SENS_FR: Record<SensPose, string> = { portrait: 'portrait', landscape: 'paysage' };

/** ACAL1618 — la phrase dit l'orientation : plafonnée, le sens du maximum ; sinon `sensPose`, le sens de la pose DESSINÉE
 *  pour ce nombre (lu après le rendu). Pose mixte ou sens inconnu : rien n'est dit. */
export function phraseCible(r: ResultatCible, sensPose?: string): string {
  const f = (n: number) => n.toLocaleString('fr-FR'), est = r.estimation ? ' (estimation)' : '';
  const nom = SENS_FR[(r.plafonne ? r.sens : sensPose) as SensPose], enSens = nom ? ` en ${nom}` : '';
  return r.plafonne
    ? `Le toit donne au plus ${f(r.maxKwhAn)} kWh/an avec ${f(r.panneaux)} ${motPanneaux(r.panneaux)}${enSens}${est}.`
    : `${f(r.panneaux)} ${motPanneaux(r.panneaux)}${enSens} ${r.panneaux === 1 ? 'donne' : 'donnent'} ${f(r.maxKwhAn)} kWh/an${est}.`;
}

/** ACAL547 — le plus petit nombre de panneaux d'une ligne du balayage qui atteint le besoin : ⌈besoin ÷ kWh par panneau⌉,
 *  borné par ce qui tient. La ligne est plafonnée au nombre POSÉ, pas son rendement par panneau. `null` : le toit plein n'y suffit pas. */
export function panneauxQuiCouvrent(r: MatrixEvalV6): number | null {
  if (!(r.placedCount > 0) || !(r.pctOfTarget > 0)) return null;
  const n = Math.max(1, Math.ceil((r.placedCount * 100) / r.pctOfTarget - 1e-9));
  return n <= Math.max(r.fitCount ?? 0, r.placedCount) ? n : null;
}
/** ACAL1505 — une cible SERVIE par l'ERP (son nombre de panneaux et sa source). */
export interface CibleServie { panneaux: number; origine: string }
/** ACAL1505 — LE critère « cette pose couvre », partagé par la carte « Couvre le besoin » et la note du maximum :
 *  avec une cible servie, la cible quand elle tient sur la ligne (ce qui tient ≥ la cible) ; sans elle, l'estimation
 *  du navigateur (`panneauxQuiCouvrent`). `null` : la ligne ne couvre pas. */
export function panneauxDeCouverture(r: MatrixEvalV6, cible?: CibleServie | null): number | null {
  if (!cible) return panneauxQuiCouvrent(r);
  return Math.max(r.fitCount ?? 0, r.placedCount) >= cible.panneaux ? cible.panneaux : null;
}
/** ACAL547 — la part du besoin au maximum du toit (tous les panneaux qui tiennent, même rendement par panneau). */
const pctAuMax = (r: MatrixEvalV6): number => (r.pctOfTarget * Math.max(r.fitCount ?? 0, r.placedCount)) / r.placedCount;

/** ACAL547 — aucune ligne du balayage n'atteint le besoin : le maximum MESURÉ, dit en toutes lettres.
 *  `servie` (ERP) : la couverture SERVIE de la pose tenue (`couvertureServie`, `null` sans elle) et ses panneaux —
 *  un seul chiffre par valeur : la part servie si cette pose est le maximum, sinon une phrase sans pourcentage.
 *  ACAL1505 — `cible` (cible servie) : même critère que la carte (`panneauxDeCouverture`) ; elle tient quelque part ⇒ aucune
 *  phrase ; elle ne tient nulle part ⇒ la phrase nomme la cible et le plus grand nombre qui tient, sans pourcentage estimé. */
export function phraseCouvertureMax(result: MatrixV6Result | null | undefined, pctTuile?: number,
  servie?: { pct: number | null; panneaux?: number | null }, cible?: CibleServie | null): string | null {
  // R2-16 — sans cible positive (facture inconnue) `pctOfTarget` vaut 0 : aucune phrase (« au plus 0 % » ne dit rien de vrai).
  const rows = (result?.maxInconnu ? [] : result?.rows ?? []).filter((r) => Number.isFinite(r.pctOfTarget) && r.pctOfTarget > 0 && r.placedCount > 0);
  // R3-04 — jamais « aucune pose ne couvre » à côté d'une tuile qui couvre (`pctTuile` ≥ 100) ; lot 17 — ni quand le toit PLEIN couvre.
  if (!rows.length || rows.some((r) => panneauxDeCouverture(r, cible) != null) || Math.max(pctTuile ?? 0, servie?.pct ?? 0) >= 100) return null;
  if (cible) {
    const f = (v: number) => v.toLocaleString('fr-FR'), tient = Math.max(...rows.map((r) => Math.max(r.fitCount ?? 0, r.placedCount)));
    return `Aucune pose ne tient la cible (${cible.origine}, ${f(cible.panneaux)} ${motPanneaux(cible.panneaux)}) : le toit en tient au plus ${f(tient)}.`;
  }
  const max = rows.reduce((a, r) => (pctAuMax(r) > pctAuMax(a) ? r : a)), n = Math.max(max.fitCount ?? 0, max.placedCount);
  if (!servie) return `Aucune pose ne couvre le besoin (estimation) : le toit donne au plus ${Math.round(pctAuMax(max))} % (${compte(n, 'panneau')}).`;
  return servie.pct != null && servie.panneaux === n
    ? `Aucune pose ne couvre le besoin : le toit donne au plus ${Math.round(servie.pct)} % (${n} ${motPanneaux(n)}).`
    : `Aucune pose ne couvre le besoin, même au maximum du toit (${n} ${motPanneaux(n)}).`;
}
