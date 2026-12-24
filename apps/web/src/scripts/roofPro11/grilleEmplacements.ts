/**
 * Lot 69 — la grille des emplacements (un bouton par cellule) peinte EN PLACE : réécrire 2 000 boutons à chaque
 * geste (Annuler, Rétablir) gelait l'écran. La grille n'est reconstruite que si la liste des cellules change.
 */

export function peindreGrilleEmplacements(
  grille: HTMLElement,
  cells: readonly { index: number }[],
  occupied: ReadonlySet<number>,
  estSelectionnee: (index: number) => boolean,
  communes?: ReadonlySet<number> | null,
): void {
  let boutons = grille.querySelectorAll('.rp9-layout-cell');
  if (boutons.length !== cells.length || cells.some((c, k) => boutons[k].getAttribute('data-cell') !== String(c.index))) {
    grille.innerHTML = cells.map((c) => `<button type="button" class="rp9-layout-cell" data-cell="${c.index}"></button>`).join('');
    boutons = grille.querySelectorAll('.rp9-layout-cell');
  }
  cells.forEach((c, k) => {
    const occupe = occupied.has(c.index);
    const libelle = `${occupe ? 'Panneau' : communes?.has(c.index) ? 'Emplacement commun à un autre pan' : 'Emplacement libre'} ${c.index + 1}`;
    for (const [nom, valeur] of [['data-occupied', String(occupe)], ['aria-pressed', String(estSelectionnee(c.index))], ['aria-label', libelle]]) {
      if (boutons[k].getAttribute(nom) !== valeur) boutons[k].setAttribute(nom, valeur);
    }
  });
}
