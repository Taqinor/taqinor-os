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

/** Les ÉCRITURES de l'API que l'outil donne à l'écran hôte (« Recommencer depuis le tracé client », un pan ou un
 *  obstacle né d'un contour, un plan, une section du document), et ce que chacune rend quand elle est refusée. */
const REFUS_CONTOUR = { ok: false, motif: 'Calepinage en lecture seule : le dessin ne se modifie pas.' } as const;
const REFUS_DE_L_API: Readonly<Record<string, unknown>> = {
  ajouterPanDepuisContour: REFUS_CONTOUR,
  ajouterObstacleDepuisContour: REFUS_CONTOUR,
  appliquerPlan: false,
  recommencerDepuisTraceClient: false,
  appliquerSection: undefined,
};

/** Même garde que les commandes de l'outil, pour les gestes portés par l'écran hôte. */
export function gardeApi<T extends object>(api: T, enLecture: () => boolean = atelierEnLectureSeule): T {
  const gardee = { ...api } as Record<string, unknown>;
  for (const [nom, refus] of Object.entries(REFUS_DE_L_API)) {
    const ecrire = gardee[nom];
    if (typeof ecrire !== 'function') continue;
    gardee[nom] = (...args: unknown[]) => (enLecture() ? refus : (ecrire as (...a: unknown[]) => unknown)(...args));
  }
  return gardee as T;
}

/** Les options de l'écran hôte, dont l'API livrée (`onApiReady`) est gardée. Sans `onApiReady` : les mêmes, telles quelles. */
export function avecApiGardee<T extends object>(options: T): T {
  const livrer = (options as { onApiReady?: (api: object) => void }).onApiReady;
  return livrer ? { ...options, onApiReady: (api: object) => livrer(gardeApi(api)) } : options;
}

/** Les blocs de l'outil qui ÉCRIVENT (pans, panneaux, réglages, consommation). Un bloc neuf
 *  qui écrit s'ajoute ici ; à l'intérieur, tout est fermé sauf `GESTES_DE_LECTURE`. */
export const ZONES_D_ECRITURE: readonly string[] = [
  '#rp9-results', '#rp9-areas-window', '#rp9-cons-window', '[data-cons-charges]', '#rp9-config',
  '#rp9-layout-window', '#rp9-compare', '#rp9-cible', '#rp9-variants', '#rp9-optimum', '#rp9-optimum-apply',
  '.rp9-priorite', '#rp9-alignement-rangees', '#rp9-clear', '#rp9-add-area', '#rp9-parcelle',
  '#rp9-parcelle-clear', '#rp9-formes-toit', '#rp9-toit-cotes', '#rp9-finish', '#rp9-undo-point',
  '#rp9-trace-chips', '#rp9-barre-selection', '#rp9-bandeau-annuler', '#rp9-question-effacer',
  '[data-geste-atelier]', '#rp9-image-date', '#rp9-image-date-source', '#rp11-numerotation',
];

/** Ce qui ne fait que LIRE à l'intérieur d'une zone : voir un pan, « Pourquoi », mesurer, le soleil, ouvrir. */
export const GESTES_DE_LECTURE: readonly string[] = [
  '[data-area-select]', '[data-grandeur]', '[data-mesure-kind]', '#rp9-mesure-list', '#rp9-sun-controls',
  '#rp9-areas-tri', '#rp9-cons-toggle', '#rp9-matrix-filter', '[data-rp9-sort]', 'summary',
];

const GESTES = ['pointerdown', 'mousedown', 'click', 'dblclick', 'keydown', 'beforeinput', 'input', 'change', 'submit'];
const TOUCHES_DE_PARCOURS = ['Tab', 'Escape'];

/** La garde UNIQUE des commandes de l'outil : en capture sur le document, donc avant tout
 *  gestionnaire (les siens comme ceux de React), y compris ceux des blocs créés plus tard. */
function fermerLeGeste(e: Event): void {
  const cible = e.target as Element | null;
  if (!cible?.closest || !atelierEnLectureSeule()) return;
  if (e.type === 'keydown' && TOUCHES_DE_PARCOURS.includes((e as KeyboardEvent).key)) return;
  if (!cible.closest(ZONES_D_ECRITURE.join(',')) || cible.closest(GESTES_DE_LECTURE.join(','))) return;
  e.stopImmediatePropagation();
  e.preventDefault();
}

if (typeof document !== 'undefined') for (const g of GESTES) document.addEventListener?.(g, fermerLeGeste, true);
