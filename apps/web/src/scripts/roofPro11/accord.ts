/* Lot 90 (B9) — L'aide de pluriel UNIQUE du calepinage (outil de toit et écrans de l'ERP, qui la lisent par `@roofpro/accord`) :
   plus aucun « (s) » ni « 1 modules » écrit à l'écran. Règle du français : singulier en dessous de 2 (0, 1, 1,5). */

const auPluriel = (mot: string): string => {
  if (/[sxz]$/i.test(mot)) return mot;
  return /(eau|au|eu)$/i.test(mot) ? `${mot}x` : `${mot}s`;
};

/** Les mots accordés, SANS le nombre : `accord(3, 'panneau retiré')` → « panneaux retirés » ; `pluriel` pour une forme
    irrégulière ou un mot invariable au milieu : `accord(3, 'surface sans plan', 'surfaces sans plan')`. */
export const accord = (n: number, mots: string, pluriel?: string): string =>
  Math.abs(Number(n)) < 2 ? mots : (pluriel ?? mots.split(' ').map(auPluriel).join(' '));

/** Le nombre et ses mots accordés : « 1 module », « 24 modules sélectionnés ». Le nombre est écrit à la française. */
export const compte = (n: number, mots: string, pluriel?: string): string =>
  `${new Intl.NumberFormat('fr-FR').format(Number(n))} ${accord(n, mots, pluriel)}`;
