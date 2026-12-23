/**
 * ACAL952 — gestes de la carte de l'atelier au toucher.
 *
 * Au toucher, un doigt fait défiler la page et deux doigts déplacent la carte
 * (`cooperativeGestures`), avec le message de MapLibre en français. Pendant un
 * tracé ou un glissé de sommet / d'obstacle, le doigt appartient au geste :
 * l'événement DOM est annulé pour que la page ne défile pas.
 */

/** Libellés MapLibre du mode coopératif : clés relues dans maplibre-gl 6.12.0
 *  (`CooperativeGesturesHandler.*HelpText`). */
const LIBELLES_COOPERATIFS = {
  'CooperativeGesturesHandler.WindowsHelpText': 'Ctrl + molette pour zoomer la carte',
  'CooperativeGesturesHandler.MacHelpText': '⌘ + molette pour zoomer la carte',
  'CooperativeGesturesHandler.MobileHelpText': 'Utilisez deux doigts pour déplacer la carte',
};

/** T4-X2-011 — les noms des boutons de la carte (`default_locale.ts` de maplibre-gl 6.12.0), en français : la boussole
 *  et « ma position » se lisaient en anglais (lecteur d'écran, infobulle) à côté de « Zoomer » / « Plein écran ». */
const LIBELLES_BOUTONS = {
  'NavigationControl.ResetBearing': 'Faire pivoter la carte (glisser) ; cliquer pour revenir au nord',
  'NavigationControl.ZoomIn': 'Zoomer',
  'NavigationControl.ZoomOut': 'Dézoomer',
  'GeolocateControl.FindMyLocation': 'Me localiser',
  'GeolocateControl.LocationNotAvailable': 'Position non disponible',
  'FullscreenControl.Enter': 'Plein écran',
  'FullscreenControl.Exit': 'Quitter le plein écran',
  'AttributionControl.ToggleAttribution': 'Afficher les sources de la carte',
  'Popup.Close': 'Fermer',
};

/** Options de carte : gestes coopératifs sur pointeur tactile seulement ; noms français des boutons partout. */
export function optionsGestesCarte(fenetre: {
  matchMedia?: (requete: string) => { matches: boolean };
}): { cooperativeGestures: boolean; locale: Record<string, string> } {
  const tactile = Boolean(fenetre.matchMedia?.('(pointer: coarse)').matches);
  return tactile
    ? { cooperativeGestures: true, locale: { ...LIBELLES_BOUTONS, ...LIBELLES_COOPERATIFS } }
    : { cooperativeGestures: false, locale: { ...LIBELLES_BOUTONS } };
}

/**
 * Annule le défilement de la page (événement DOM) quand un geste est actif ; garde
 * aussi l'annulation côté carte (le doigt ne déplace pas la carte pendant le geste).
 */
export function geleDefilementPendantGeste(
  e: { preventDefault?: () => void; originalEvent?: { preventDefault?: () => void } | null },
  actif: boolean,
): void {
  if (!actif) return;
  e.preventDefault?.();
  e.originalEvent?.preventDefault?.();
}

/** P101-00 — l'état d'un glissé tactile que le second doigt peut reprendre. */
export interface GlisseTactile {
  drawing: boolean;
  drawStart: unknown;
  moveVertex: { startLng: number; startLat: number; moved: boolean } | null;
  moveObs: { startLng: number; startLat: number; moved: boolean } | null;
  suppressClick: boolean;
  jeterPhotoAtelier?: () => void;
}

/** Les gestes de l'atelier que la reprise rejoue (vers le point de départ) ou efface. */
export interface ReprisesGlisse {
  sommet: (lngLat: [number, number]) => void;
  obstacle: (lngLat: [number, number]) => void;
  apercu: () => void;
}

/**
 * P101-00 — deux doigts = zoom seulement. Dès qu'un second doigt se pose, le glissé
 * commencé par le premier est annulé : le sommet (ou l'obstacle) retourne à sa place
 * de départ, la photo d'« Annuler » prise pour ce glissé est jetée, rien n'est recalculé.
 */
export function annulerGlisseEnCours(
  carte: { dragPan: { enable: () => void } },
  etat: GlisseTactile,
  reprises: ReprisesGlisse,
): boolean {
  const glisse = etat.moveVertex ?? etat.moveObs;
  if (!glisse && !etat.drawing) return false;
  if (glisse?.moved) {
    (etat.moveVertex ? reprises.sommet : reprises.obstacle)([glisse.startLng, glisse.startLat]);
    etat.jeterPhotoAtelier?.();
  }
  if (etat.drawing) {
    etat.drawing = false;
    etat.drawStart = null;
    reprises.apercu();
  }
  etat.moveVertex = null;
  etat.moveObs = null;
  etat.suppressClick = true;
  carte.dragPan.enable();
  return true;
}

/** P101-00 — à poser AVANT les écouteurs tactiles de l'entrée. Un geste interrompu par
 *  le système (`touchcancel`) est rendu de la même façon. */
export function poserGardeDeuxDoigts(
  carte: {
    dragPan: { enable: () => void };
    on: (type: 'touchstart' | 'touchmove' | 'touchcancel', f: (e: { points?: unknown[] }) => void) => unknown;
  },
  etat: GlisseTactile,
  reprises: ReprisesGlisse,
): void {
  const siDeuxDoigts = (e: { points?: unknown[] }) => {
    if ((e.points?.length ?? 1) > 1) annulerGlisseEnCours(carte, etat, reprises);
  };
  carte.on('touchstart', siDeuxDoigts);
  carte.on('touchmove', siDeuxDoigts);
  carte.on('touchcancel', () => annulerGlisseEnCours(carte, etat, reprises));
}

/** P101-00 — glissé de PANNEAUX coupé : positions libres rendues au départ, photo du geste
 *  jetée, rendu réel repeint (l'aperçu ne doit rien laisser à l'écran). */
export function rendreGlissePanneaux(
  glisse: { freeOrigin?: { index: number; cx: number; cy: number }[]; freePreviewed?: boolean; latticePreviewed?: boolean } | null,
  atelier: { libres: { cx: number; cy: number }[] | undefined; jeterPhoto: () => void; repeindre: () => void },
): void {
  if (!glisse) return;
  if (glisse.freePreviewed) for (const o of glisse.freeOrigin ?? []) Object.assign(atelier.libres?.[o.index] ?? {}, { cx: o.cx, cy: o.cy });
  if (glisse.freeOrigin) atelier.jeterPhoto();
  if (glisse.freePreviewed || glisse.latticePreviewed) atelier.repeindre();
}
