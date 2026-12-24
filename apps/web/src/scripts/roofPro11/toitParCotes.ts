/**
 * ACAL422 — CRÉER LE CONTOUR DU TOIT EN SAISISSANT LONGUEUR × LARGEUR.
 *
 * `zones.ts::redimensionnerPanActif` (CALX97) repose un pan rectangulaire DÉJÀ tracé aux cotes
 * saisies, mais rien ne CRÉAIT un contour depuis des cotes : sans clic sur la carte il n'y a
 * pas de pan. L'imagerie satellite étant inégale, tracer au doigt sur une image floue est le
 * point faible : ce module pose un rectangle aux cotes saisies, centré sur le centre de la
 * carte, côté long vers l'est-ouest tourné de l'orientation saisie, puis le contour est
 * fermé par le chemin habituel (`close`).
 *
 * Aucun champ n'est arrondi (`type="text"`, `step="any"`) ; un champ vide, non numérique, ≤ 0
 * ou de plus de `COTE_TOIT_MAX_M` est refusé en nommant le champ, rien n'est créé. La géométrie des coins
 * est `snap.ts::pointDepuisCap` (aucun calcul de coordonnées neuf).
 */
import type { LngLat } from '../../lib/roof';
import { COTE_TOIT_MAX_M, pointDepuisCap, refusCoteTropLongue } from './snap';
import { ZOOM_TOIT_VISIBLE } from './provenanceEpingle';

export type VerdictCotes =
  | { ok: true; longueurM: number; largeurM: number; orientationDeg: number }
  | { ok: false; motif: string };

/** Lit les trois champs : refus nommé (jamais d'arrondi). L'orientation vide vaut 0. */
export function lireCotes(longueur: string, largeur: string, orientation: string): VerdictCotes {
  const nombre = (brut: string): number => {
    const t = String(brut).trim().replace(',', '.');
    return t === '' ? NaN : Number(t);
  };
  const l = nombre(longueur);
  if (!Number.isFinite(l) || l <= 0) return { ok: false, motif: 'Longueur : saisissez un nombre de mètres supérieur à 0.' };
  const w = nombre(largeur);
  if (!Number.isFinite(w) || w <= 0) return { ok: false, motif: 'Largeur : saisissez un nombre de mètres supérieur à 0.' };
  if (l > COTE_TOIT_MAX_M) return { ok: false, motif: refusCoteTropLongue('Longueur') };
  if (w > COTE_TOIT_MAX_M) return { ok: false, motif: refusCoteTropLongue('Largeur') };
  const o = String(orientation).trim() === '' ? 0 : nombre(orientation);
  if (!Number.isFinite(o)) return { ok: false, motif: 'Orientation : saisissez un angle en degrés (nombre).' };
  return { ok: true, longueurM: l, largeurM: w, orientationDeg: o };
}

/**
 * Les 4 sommets d'un rectangle `longueurM` × `largeurM` centré sur `centre`. Orientation 0 :
 * le côté long (1ᵉʳ côté) va vers l'est ; l'orientation saisie le tourne dans le sens horaire.
 */
export function rectangleDepuisCotes(centre: LngLat, longueurM: number, largeurM: number, orientationDeg: number): LngLat[] {
  const cap = 90 + orientationDeg;
  const ouest = pointDepuisCap(centre, cap + 180, longueurM / 2);
  const est = pointDepuisCap(centre, cap, longueurM / 2);
  return [
    pointDepuisCap(ouest, cap - 90, largeurM / 2),
    pointDepuisCap(est, cap - 90, largeurM / 2),
    pointDepuisCap(est, cap + 90, largeurM / 2),
    pointDepuisCap(ouest, cap + 90, largeurM / 2),
  ];
}

/** E110-1 — les formes dont le contour n'est pas un rectangle : deux cotes de plus, SAISIES (jamais supposées). */
export type FormeAiles = 'l_gable' | 't_gable';
export const CHAMPS_AILES: Readonly<Record<FormeAiles, readonly [string, string]>> = {
  l_gable: ['Décroché longueur', 'Décroché largeur'],
  t_gable: ['Pied largeur', 'Pied profondeur'],
};
export const estFormeAiles = (f: unknown): f is FormeAiles => f === 'l_gable' || f === 't_gable';

export type VerdictAiles = { ok: true; aM: number; bM: number } | { ok: false; motif: string };

/** E110-1 — les deux cotes d'un L (le décroché retiré au coin nord-est) ou d'un T (le pied centré au sud) : chacune
 *  strictement entre 0 et la cote du toit qu'elle entame, refus nommant le champ. */
export function lireAiles(forme: FormeAiles, a: string, b: string, longueurM: number, largeurM: number): VerdictAiles {
  const lus: number[] = [];
  const bornes = [['longueur', longueurM], ['largeur', largeurM]] as const;
  for (const [i, brut] of [a, b].entries()) {
    const t = String(brut).trim().replace(',', '.');
    const n = t === '' ? NaN : Number(t);
    const [nom, max] = bornes[i];
    if (!(n > 0 && n < max)) {
      return { ok: false, motif: `${CHAMPS_AILES[forme][i]} : saisissez un nombre de mètres supérieur à 0 et plus petit que la ${nom} du toit.` };
    }
    lus.push(n);
  }
  return { ok: true, aM: lus[0], bM: lus[1] };
}

/** E110-1 — le contour en L ou en T aux cotes saisies, même repère que `rectangleDepuisCotes` (longueur vers l'est à
 *  l'orientation 0, largeur nord-sud, sens horaire depuis le coin nord-ouest). */
export function anneauEnForme(
  forme: FormeAiles, centre: LngLat, longueurM: number, largeurM: number, aM: number, bM: number, orientationDeg: number,
): LngLat[] {
  const cap = 90 + orientationDeg;
  // `pointDepuisCap` ne recule pas : un décalage négatif se prend au cap opposé.
  const avancer = (o: LngLat, vers: number, m: number): LngLat => pointDepuisCap(o, m < 0 ? vers + 180 : vers, Math.abs(m));
  const point = ([u, v]: readonly [number, number]): LngLat => avancer(avancer(centre, cap, u), cap - 90, v);
  const x = longueurM / 2;
  const y = largeurM / 2;
  const s = aM / 2;
  const coins: [number, number][] = forme === 'l_gable'
    ? [[-x, y], [x - aM, y], [x - aM, y - bM], [x, y - bM], [x, -y], [-x, -y]]
    : [[-x, y], [x, y], [x, -y + bM], [s, -y + bM], [s, -y], [-s, -y], [-s, -y + bM], [-x, -y + bM]];
  return coins.map(point);
}

export interface ToitParCotesDeps {
  /** E110-1 — la forme choisie et pas encore appliquée (`formesToit.formeEnAttente`) : « En L » / « En T » créent ce contour. */
  forme?: () => string | null;
  /** Le bouton « + Ajouter une zone » : les champs se posent juste après. */
  ancre: HTMLElement | null;
  /** Centre de la carte (lng, lat), null si la carte n'en a pas. */
  centre: () => LngLat | null;
  /** Aucun tracé en cours ni contour fermé sur le pan actif. */
  vide: () => boolean;
  /** Pose les sommets et ferme le contour par le chemin du double-clic (`close`). */
  creer: (anneau: LngLat[]) => void;
  setStatus: (msg: string) => void;
  /** Empreinte du dessin tel qu'il est maintenant : l'enveloppe de tous les pans fermés (`''` sans pan). Optionnelle :
   *  sans elle, aucune cote du toit n'est jamais affirmée (`toitEntier` rend `null`). */
  empreinte?: () => string;
  /** ACAL1706 — la clé `cotesToit` du document RELU (`{ longueur, largeur, empreinte }`) : les cotes saisies à la création,
   *  relues telles quelles tant que le dessin rouvert a la même empreinte. Optionnelle : sans elle, rien n'est relu. */
  relues?: () => unknown;
  /** P93-01 — l'hydratation du dossier ouvert (`opts.hydrate`) ; absente (site public) : aucune attente. */
  hydratation?: HydratationDuSite | null;
  /** Zoom de la carte : sans GPS au dossier, un toit créé sans être VU le dit et demande à être placé. */
  zoom?: () => number;
}

type Repere = { roof_point?: unknown } | null | undefined;
export interface HydratationDuSite {
  devis?: { geometrie?: Repere } | null;
  lead?: Repere;
}

const ATTENTE_SITE = 'La position du site se charge encore : créez le toit dès que la carte l’a rejointe.';
const SITE_A_PLACER = 'Ce dossier n’a pas de position GPS : placez le toit sur la carte (cherchez l’adresse ou zoomez sur le bâtiment).';

/** ACAL1706 — la clé du document qui porte les cotes du toit entier saisies à « Créer le toit » (avec l'empreinte du dessin créé). */
export const CLE_COTES_TOIT = 'cotesToit';

type CotesCreees = CotesToitEntier & { empreinte: string };

/** ACAL1706 — le document enregistré, avec les cotes du toit entier quand elles valent encore pour le dessin ; sinon tel quel. */
export function avecCotesToit<T extends object>(doc: T, cotes: CotesCreees | null): T {
  return cotes ? { ...doc, [CLE_COTES_TOIT]: cotes } : doc;
}

/** ACAL1706 — les cotes relues d'un document : trois textes, sinon rien (jamais complétées ni recalculées). */
function lireCotesRelues(v: unknown): CotesCreees | null {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
  return o && typeof o.longueur === 'string' && typeof o.largeur === 'string' && typeof o.empreinte === 'string' && o.empreinte !== ''
    ? { longueur: o.longueur, largeur: o.largeur, empreinte: o.empreinte } : null;
}

/** Les cotes du toit ENTIER : celles saisies à « Créer le toit », tant que les pans dessinés sont ceux qu'il a créés. */
export interface CotesToitEntier {
  longueur: string;
  largeur: string;
}

/** Monte les 3 champs et « Créer le toit » ; `rafraichir` les montre tant qu'aucun contour n'existe. `toitEntier` (aussi posé
 *  sur le formulaire `#rp9-toit-cotes`, lu par l'étape guidée) : les cotes du toit tant que l'empreinte du dessin est celle de
 *  la création ; `null` dès qu'un pan est ajouté, recoté ou effacé (les champs saisis, eux, ne sont jamais vidés). */
export function monterToitParCotes(deps: ToitParCotesDeps): {
  rafraichir: () => void;
  creerDepuisSaisie: (longueur: string, largeur: string, orientation: string, aile1?: string, aile2?: string) => boolean;
  toitEntier: () => CotesToitEntier | null;
  pourDocument: () => CotesCreees | null;
  /** P93-01 — l'hydratation est finie : la carte est sur le site du dossier (ou le dossier n'en a pas). */
  siteCharge: () => void;
} {
  // P93-01 — avant la fin du chargement, le centre de la carte est le centre PAR DÉFAUT : rien ne s'y crée.
  const dossier = deps.hydratation;
  let enAttente = !!dossier;
  const sansPosition = () => !!dossier && !(dossier.devis?.geometrie?.roof_point ?? dossier.lead?.roof_point) && deps.empreinte?.() === '';
  // ACAL1706 — `undefined` : rien créé dans la séance, les cotes du document relu valent ; une création les remplace.
  let cree: CotesCreees | null | undefined;
  const pourDocument = (): CotesCreees | null => {
    const c = cree === undefined ? lireCotesRelues(deps.relues?.()) : cree;
    return c && deps.empreinte?.() === c.empreinte ? { ...c } : null;
  };
  const toitEntier = (): CotesToitEntier | null => {
    const c = pourDocument();
    return c ? { longueur: c.longueur, largeur: c.largeur } : null;
  };
  const creerDepuisSaisie = (longueur: string, largeur: string, orientation: string, aile1 = '', aile2 = ''): boolean => {
    const refus = (motif: string): false => {
      deps.setStatus(motif);
      return false;
    };
    if (enAttente) return refus(ATTENTE_SITE);
    if (!deps.vide()) return refus('Créer le toit : effacez d’abord le tracé en cours.');
    const v = lireCotes(longueur, largeur, orientation);
    if (!v.ok) return refus(v.motif);
    const centre = deps.centre();
    if (!centre) return refus('Créer le toit : la carte n’a pas encore de centre.');
    const forme = deps.forme?.();
    let anneau: LngLat[];
    if (estFormeAiles(forme)) {
      const a = lireAiles(forme, aile1, aile2, v.longueurM, v.largeurM);
      if (!a.ok) return refus(a.motif);
      anneau = anneauEnForme(forme, centre, v.longueurM, v.largeurM, a.aM, a.bM, v.orientationDeg);
    } else anneau = rectangleDepuisCotes(centre, v.longueurM, v.largeurM, v.orientationDeg);
    // Un pan existe déjà (ajout d'un pan par cotes) : le rectangle créé n'est pas le toit, aucune cote n'en est dite.
    const seul = deps.empreinte?.() === '';
    const aPlacer = sansPosition() && (deps.zoom?.() ?? NaN) < ZOOM_TOIT_VISIBLE;
    deps.creer(anneau);
    cree = seul ? { longueur: String(longueur).trim(), largeur: String(largeur).trim(), empreinte: deps.empreinte?.() ?? '' } : null;
    deps.setStatus(`Toit créé : ${v.longueurM.toLocaleString('fr-FR')} × ${v.largeurM.toLocaleString('fr-FR')} m.${aPlacer ? ` ${SITE_A_PLACER}` : ''}`);
    return true;
  };
  let montrerAttente = (): void => {};
  const siteCharge = (): void => {
    enAttente = false;
    montrerAttente();
    if (sansPosition()) deps.setStatus(SITE_A_PLACER);
  };
  const ancre = deps.ancre;
  if (!ancre || typeof document === 'undefined' || !ancre.parentElement) return { rafraichir: () => {}, creerDepuisSaisie, toitEntier, pourDocument, siteCharge };
  const rangee = document.createElement('form');
  rangee.id = 'rp9-toit-cotes';
  rangee.noValidate = true;
  rangee.className = 'mt-2 flex flex-wrap items-center gap-1';
  rangee.setAttribute('aria-label', 'Créer le toit par ses cotes');
  const champs = [
    ['Longueur (m)', 'longueur'],
    ['Largeur (m)', 'largeur'],
    ['Orientation (°)', 'orientation'],
    ['', 'aile1'], // E110-1 — montrés et nommés selon la forme choisie
    ['', 'aile2'],
  ] as const;
  const saisies: Record<string, HTMLInputElement> = {};
  for (const [etiquette, nom] of champs) {
    const i = document.createElement('input');
    i.type = 'text';
    i.inputMode = 'decimal';
    i.setAttribute('step', 'any');
    i.name = nom;
    i.placeholder = etiquette;
    i.setAttribute('aria-label', etiquette);
    i.className = 'rp9-input w-28';
    saisies[nom] = i;
    rangee.appendChild(i);
  }
  const b = document.createElement('button');
  b.type = 'submit';
  b.className = 'rp9-btn';
  montrerAttente = () => {
    b.disabled = enAttente;
    b.textContent = enAttente ? 'Position du site en cours…' : 'Créer le toit';
  };
  montrerAttente();
  rangee.appendChild(b);
  rangee.addEventListener('submit', (e) => {
    e.preventDefault();
    creerDepuisSaisie(saisies.longueur.value, saisies.largeur.value, saisies.orientation.value, saisies.aile1.value, saisies.aile2.value);
  });
  const montrerAiles = (forme: string | null | undefined): void => {
    [saisies.aile1, saisies.aile2].forEach((i, rang) => {
      const nom = estFormeAiles(forme) ? `${CHAMPS_AILES[forme][rang]} (m)` : '';
      i.hidden = !nom;
      i.placeholder = nom;
      i.setAttribute('aria-label', nom);
      i.title = forme === 'l_gable' ? 'Le décroché est au coin nord-est à l’orientation 0 : tournez avec l’orientation.'
        : forme === 't_gable' ? 'Le pied du T est centré au sud à l’orientation 0 : tournez avec l’orientation.' : '';
    });
  };
  montrerAiles(null); // au montage `deps.forme` ne se lit pas encore : la rangée de formes n'est pas montée
  (rangee as HTMLFormElement & { toitEntier?: () => CotesToitEntier | null }).toitEntier = toitEntier;
  ancre.insertAdjacentElement('afterend', rangee);
  return { rafraichir: () => { montrerAiles(deps.forme?.()); rangee.hidden = !deps.vide(); }, creerDepuisSaisie, toitEntier, pourDocument, siteCharge };
}
