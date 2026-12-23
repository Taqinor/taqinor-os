/**
 * O106-3 — l'atelier ERP POSE CE QU'IL ANNONCE. La carte « Le plus » annonce la pose du gagnant au besoin plafond,
 * et « Couvrir la facture » le plus petit de ce nombre et de la cible. Or le clic posait le gagnant résolu POUR la
 * cible : le solveur l'avait compté sans l'écart réglé entre modules, ou l'avait préféré pour son rendement avec un
 * panneau de moins. Le toit portait alors moins de panneaux que la carte n'en promettait.
 *
 * Ici un seul calcul fait foi, le pavage réel : quand le gagnant de la cible ne pose pas l'annonce, c'est LE gagnant
 * de la carte « Le plus », réduit à la cible, qui est posé. Il en loge assez, par définition de l'annonce.
 */
import { annualSavingsMad } from '../../lib/estimatorBrainV2';
import { productionFields } from '../../lib/estimatorBrainCommun';
import type { AxisLocks, LiveConfigEval, LiveSolveResult } from '../../lib/estimatorBrainV7';

/** Le même gagnant avec `n` panneaux : puissance, production et économie de ces `n` panneaux. */
function reduit(w: LiveConfigEval, n: number, cible: number): LiveConfigEval {
  const part = n / w.placedCount;
  const kwh = w.annualKwh * part;
  return { ...w, placedCount: n, kwc: w.kwc * part, ...productionFields({ kwh, perPanelYield: w.perPanelYield, source: w.source }, cible, annualSavingsMad(kwh, cible)) };
}

/**
 * `besoin` : le nombre voulu (> 0). `maximum` : la résolution au besoin plafond sous les mêmes verrous. `pose` : ce
 * qu'un gagnant pose VRAIMENT pour un besoin (re-pavé, seuil d'accès solaire compris), le calcul même du clic.
 */
export function tenirLAnnonce(
  res: LiveSolveResult, verrous: AxisLocks, besoin: number,
  maximum: () => LiveConfigEval, pose: (w: LiveConfigEval, besoin: number) => number,
): { res: LiveSolveResult; plus: LiveConfigEval } {
  const plus = maximum();
  const annonce = pose(plus, besoin);
  if (!(annonce > 0) || pose(res.winner, besoin) === annonce) return { res, plus };
  const winner = reduit(plus, Math.min(besoin, plus.placedCount), res.target);
  // Un axe laissé libre a pour valeur conseillée celle du gagnant : elle suit la pose.
  const recommended = {
    ...res.recommended,
    ...(verrous.orientation ? {} : { orientation: winner.orientation }),
    ...(verrous.tiltDeg != null ? {} : { tiltDeg: winner.tiltDeg }),
    ...(verrous.layout ? {} : { layout: winner.layout }),
    ...(verrous.margin ? {} : { margin: winner.margin }),
  };
  return { res: { ...res, winner, recommended, noViableConfig: false, roofLimited: winner.placedCount < besoin }, plus };
}
