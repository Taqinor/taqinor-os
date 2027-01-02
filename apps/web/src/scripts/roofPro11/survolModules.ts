// ACAL1641 — le survol d'un module et l'affectation servie, sortis de `roof-tool-pro11.ts` SANS changer leur comportement :
// la fermeture `map.on('mousemove', …)` et la méthode `setAffectationChaines` de l'objet rendu par `initRoofToolPro8`
// n'avaient aucun point d'accroche pour un test (maplibre, three, WebGL). Ici, deux fonctions pures de branchement :
// rien n'est calculé, l'info-bulle reçoit le texte de `shadingUi.moduleShadeTooltip` (chaîne servie comprise).
import { buildAffectationColoring, type AffectationMode, type AffectationRow } from './scene3d';
import { type Ctx } from './context';
import { type InfoBulleOmbrage } from './infoBulleOmbrage';
import { pansCablesDesModules } from './numerotation';
import { causeGlisseAffichee } from './silhouetteGlisse'; // E110-13

/** ACAL286 — la table d'affectation SERVIE teinte les modules (et nomme leur chaîne au survol) ; vide ou non servie ⇒ rien. */
export function poserAffectationChaines(ctx: Pick<Ctx, 'affectationColoration' | 'affectationServie' | 'pansCablesMain'>, rows: readonly AffectationRow[] | null | undefined, mode: AffectationMode = 'chaine', obsoletes?: readonly { module: string }[]): void {
  const coloring = buildAffectationColoring(rows, mode);
  // ACAL1641 (rejeu 8) — une table SERVIE vide (`electrique.affectation: []`) dit qu'aucun module n'est raccordé ; `null`
  // (résultat absent ou illisible) ne dit rien. La teinte, elle, reste éteinte dans les deux cas.
  ctx.affectationServie = Array.isArray(rows);
  ctx.affectationColoration = coloring.colorByModule.size > 0 ? coloring : null;
  // D-ACAL-426 — câblé = à la main : les lignes `affectation manuelle` servies, plus celles devenues périmées
  // (`affectation_obsolete`, toujours manuelles) — une pose refaite peut les avoir toutes orphelinées.
  const aLaMain = (rows ?? []).filter((r) => r.source === 'affectation manuelle');
  ctx.pansCablesMain = pansCablesDesModules([...aLaMain, ...(obsoletes ?? [])].map((r) => r.module));
}

interface CarteSurvol {
  on(type: 'mousemove', f: (e: { point: unknown; originalEvent?: unknown }) => void): unknown;
  on(type: 'mouseout', f: () => void): unknown;
}

/** CALX122 câblage — en « Déplacer les panneaux » (hors mode obstacle), la bulle dit le texte du module sous le curseur
 *  (`cellule` = le hit-test du surlignage W88) ; ailleurs, ou hors module, elle se cache. ACAL1641 — l'étape Électrique n'est
 *  pas ce mode : dès qu'une affectation est SERVIE (`affectationServie`), le survol y dit aussi la chaîne du module.
 *  E110-13 — pendant un glissé (bouton tenu) ou tant que la cause d'un refus est affichée, aucune bulle de survol. */
export function brancherSurvolModules(
  map: CarteSurvol,
  ctx: Pick<Ctx, 'layoutMode' | 'obstacleMode' | 'layoutState' | 'affectationServie'>,
  cellule: (point: unknown) => number | null,
  texte: (cellule: number) => string | null,
  bulle: Pick<InfoBulleOmbrage, 'montrer' | 'cacher'>,
): void {
  map.on('mousemove', (e) => {
    const point = (e.originalEvent ?? null) as MouseEvent | null;
    const geste = !!point?.buttons || causeGlisseAffichee(map);
    if (geste || !(ctx.layoutMode || ctx.affectationServie) || ctx.obstacleMode || !ctx.layoutState) {
      bulle.cacher();
      return;
    }
    const c = cellule(e.point);
    if (c == null) {
      bulle.cacher();
      return;
    }
    bulle.montrer(texte(c), point?.clientX ?? 0, point?.clientY ?? 0);
  });
  map.on('mouseout', () => bulle.cacher());
}
