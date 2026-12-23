/*
 * Atelier en LECTURE SEULE (devis figé, compte sans droit). L'hôte React pose `data-lecture-seule` sur `.cal-coque` ;
 * l'outil le LIT au moment du geste (même patron que `data-pose-masquee`). Sans coque (site public) : jamais en lecture seule.
 */
export function atelierEnLectureSeule(doc: Document | undefined = typeof document === 'undefined' ? undefined : document): boolean {
  return Boolean(doc?.querySelector?.('.cal-coque[data-lecture-seule]'));
}

/** Les SEULS raccourcis qui ne changent pas le dessin. Toute action absente d'ici est une écriture : une commande
    neuve est donc fermée en lecture seule tant qu'on ne l'a pas inscrite. */
export const RACCOURCIS_DE_LECTURE: readonly string[] = ['outilMesure', 'copier', 'pleinEcran'];

export function gardeRaccourcis<T extends object>(actions: T, enLecture: () => boolean = atelierEnLectureSeule): T {
  return Object.fromEntries(
    Object.entries(actions).map(([nom, action]) => [
      nom,
      typeof action !== 'function' || RACCOURCIS_DE_LECTURE.includes(nom)
        ? action
        : (...args: unknown[]) => (enLecture() ? undefined : (action as (...a: unknown[]) => unknown)(...args)),
    ]),
  ) as T;
}
