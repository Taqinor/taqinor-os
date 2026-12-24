// ACAL576 — reflet du sélecteur « Priorité de pose » (CAL83), sorti à l'identique de
// `roof-tool-pro11.ts::syncPrioriteRemplissage` (un fichier de 2 000 lignes ou plus ne grossit pas).
import { type Ctx } from './context';

/** Reflète l'état du sélecteur : choix courant, et « ensoleillement » grisé + motivé. */
export function refleterPrioriteRemplissage(select: HTMLSelectElement | null, valeur: string, motif: string | null): void {
  if (!select) return;
  select.value = valeur;
  for (const option of Array.from(select.options)) {
    if (option.value !== 'ensoleillement') continue;
    option.disabled = Boolean(motif);
    option.title = motif ?? '';
  }
}

/** Translate le pavage lattice ENTIER (cellules + pavage du plan) : le contour ne bouge pas, donc le mou repris est bien celui
 *  du tracé, et les index d'occupation tiennent. Le plan est REMPLACÉ, jamais décalé en place : les photos d'Annuler le gardent
 *  par référence (R105-12). */
export function translaterPavage(ctx: Ctx, dx: number, dy: number): void {
  const plan = ctx.layoutPlan;
  if (!plan?.grid || (!dx && !dy)) return;
  const panels = plan.grid.panels.map((p) => ({ ...p, cx: p.cx + dx, cy: p.cy + dy }));
  ctx.layoutPlan = { ...plan, grid: { ...plan.grid, panels } };
  for (const c of ctx.layoutState?.cells ?? []) { c.cx += dx; c.cy += dy; }
}
