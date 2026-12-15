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
 * Aucun champ n'est borné ni arrondi (`type="text"`, `step="any"`) ; un champ vide, non
 * numérique ou ≤ 0 est refusé en nommant le champ, rien n'est créé. La géométrie des coins
 * est `snap.ts::pointDepuisCap` (aucun calcul de coordonnées neuf).
 */
import type { LngLat } from '../../lib/roof';
import { pointDepuisCap } from './snap';

export type VerdictCotes =
  | { ok: true; longueurM: number; largeurM: number; orientationDeg: number }
  | { ok: false; motif: string };

/** Lit les trois champs : refus nommé (jamais de borne ni d'arrondi). L'orientation vide vaut 0. */
export function lireCotes(longueur: string, largeur: string, orientation: string): VerdictCotes {
  const nombre = (brut: string): number => {
    const t = String(brut).trim().replace(',', '.');
    return t === '' ? NaN : Number(t);
  };
  const l = nombre(longueur);
  if (!Number.isFinite(l) || l <= 0) return { ok: false, motif: 'Longueur : saisissez un nombre de mètres supérieur à 0.' };
  const w = nombre(largeur);
  if (!Number.isFinite(w) || w <= 0) return { ok: false, motif: 'Largeur : saisissez un nombre de mètres supérieur à 0.' };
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

export interface ToitParCotesDeps {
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
}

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
  creerDepuisSaisie: (longueur: string, largeur: string, orientation: string) => boolean;
  toitEntier: () => CotesToitEntier | null;
  pourDocument: () => CotesCreees | null;
} {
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
  const creerDepuisSaisie = (longueur: string, largeur: string, orientation: string): boolean => {
    const refus = (motif: string): false => {
      deps.setStatus(motif);
      return false;
    };
    if (!deps.vide()) return refus('Créer le toit : effacez d’abord le tracé en cours.');
    const v = lireCotes(longueur, largeur, orientation);
    if (!v.ok) return refus(v.motif);
    const centre = deps.centre();
    if (!centre) return refus('Créer le toit : la carte n’a pas encore de centre.');
    // Un pan existe déjà (ajout d'un pan par cotes) : le rectangle créé n'est pas le toit, aucune cote n'en est dite.
    const seul = deps.empreinte?.() === '';
    deps.creer(rectangleDepuisCotes(centre, v.longueurM, v.largeurM, v.orientationDeg));
    cree = seul ? { longueur: String(longueur).trim(), largeur: String(largeur).trim(), empreinte: deps.empreinte?.() ?? '' } : null;
    deps.setStatus(`Toit créé : ${v.longueurM.toLocaleString('fr-FR')} × ${v.largeurM.toLocaleString('fr-FR')} m.`);
    return true;
  };
  const ancre = deps.ancre;
  if (!ancre || typeof document === 'undefined' || !ancre.parentElement) return { rafraichir: () => {}, creerDepuisSaisie, toitEntier, pourDocument };
  const rangee = document.createElement('form');
  rangee.id = 'rp9-toit-cotes';
  rangee.noValidate = true;
  rangee.className = 'mt-2 flex flex-wrap items-center gap-1';
  rangee.setAttribute('aria-label', 'Créer le toit par ses cotes');
  const champs = [
    ['Longueur (m)', 'longueur'],
    ['Largeur (m)', 'largeur'],
    ['Orientation (°)', 'orientation'],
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
  b.textContent = 'Créer le toit';
  b.className = 'rp9-btn';
  rangee.appendChild(b);
  rangee.addEventListener('submit', (e) => {
    e.preventDefault();
    creerDepuisSaisie(saisies.longueur.value, saisies.largeur.value, saisies.orientation.value);
  });
  (rangee as HTMLFormElement & { toitEntier?: () => CotesToitEntier | null }).toitEntier = toitEntier;
  ancre.insertAdjacentElement('afterend', rangee);
  return { rafraichir: () => (rangee.hidden = !deps.vide()), creerDepuisSaisie, toitEntier, pourDocument };
}
