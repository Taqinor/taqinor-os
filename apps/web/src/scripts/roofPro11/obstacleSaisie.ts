// OBS-VAL — la SAISIE des cotes d'un obstacle. Une cote hors bornes était remplacée sans un mot par
// `resizedObstacle`/`withHeight` (500 m → 30, 0 → 0,5, hauteur négative → effacée). Ici elle est
// REFUSÉE : la valeur précédente reste, et la phrase est écrite sous le champ fautif. Les bornes sont
// celles que le code appliquait déjà (`lib/obstacles.ts`), aucune n'est inventée.
import {
  OBSTACLE_MAX_DIM_M,
  OBSTACLE_MAX_HEIGHT_M,
  OBSTACLE_MIN_DIM_M,
  OBSTACLE_MIN_HEIGHT_M,
  resizedObstacle,
  withHeight,
  type Obstacle,
} from '../../lib/obstacles';
import { pointInPolygon, type LngLat } from '../../lib/roof';
import { DEG2M, DEG2RAD } from './constants';
import { pansDuToit } from './obstacleHorsToit';

/** Lecture d'un nombre tapé, virgule ou point. */
export const lireSaisie = (s: string): number => parseFloat((s || '').replace(/\s/g, '').replace(',', '.'));

const nombre = (v: number): string => v.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

/** `null` si la valeur tient dans les bornes, sinon la phrase du refus. `sujet` : « La hauteur ». */
export function refusDeCote(saisie: string, sujet: string, min: number, max: number): string | null {
  const v = lireSaisie(saisie);
  if (Number.isFinite(v) && v >= min && v <= max) return null;
  const brut = saisie.trim();
  const tete = !brut ? 'Champ vide' : `« ${brut} » est refusé`;
  return `${tete}. ${sujet} doit être entre ${nombre(min)} m et ${nombre(max)} m.`;
}

/** Le disque est rangé dans une boîte de côté 2 × rayon : ses bornes sont la moitié de celles de la boîte. */
export const refusDeRayon = (saisie: string): string | null =>
  Number.isFinite(lireSaisie(saisie))
    ? refusDeCote(saisie, 'Le rayon', OBSTACLE_MIN_DIM_M / 2, OBSTACLE_MAX_DIM_M / 2)
    : null; // vide ou illisible : le refus existant du disque (« saisissez son rayon ») le dit déjà

type Toit = Parameters<typeof pansDuToit>[0];

/** OBS-GRAND — le pan qui contient le centre de l'obstacle et ses étendues nord-sud / est-ouest (m). */
function panSous(o: Obstacle, toit: Toit): { sommets: LngLat[]; nsM: number; eoM: number } | null {
  const sommets = pansDuToit(toit).map((p) => p.vertices ?? []).find(
    (v) => v.length >= 3 && pointInPolygon([o.centerLng, o.centerLat], v as [number, number][]));
  if (!sommets) return null;
  const etendue = (i: 0 | 1) => Math.max(...sommets.map((p) => p[i])) - Math.min(...sommets.map((p) => p[i]));
  return { sommets, nsM: etendue(1) * DEG2M, eoM: etendue(0) * DEG2M * Math.cos(o.centerLat * DEG2RAD) };
}

/** OBS-GRAND — refus d'une cote tapée qui fait dépasser le pan sur ses DEUX dimensions (une réduction reste permise). */
export function refusPlusGrand(avant: Obstacle, apres: Obstacle, toit: Toit): string | null {
  const pan = panSous(apres, toit);
  const grandit = apres.lengthM > avant.lengthM || apres.widthM > avant.widthM;
  if (!pan || !grandit || apres.lengthM <= pan.nsM || apres.widthM <= pan.eoM) return null;
  return `Refusé. L’obstacle serait plus grand que le pan sur ses deux côtés (environ ${nombre(pan.nsM)} m du nord au sud, ${nombre(pan.eoM)} m d’est en ouest).`;
}

/** Ce qui est à dire de l'obstacle choisi (dessiné, tracé ou posé par gabarit compris). */
export function avisObstacle(o: Obstacle, toit: Toit): string[] {
  const pan = panSous(o, toit);
  if (!pan) return [];
  const demiNs = o.lengthM / 2 / DEG2M;
  const demiEo = o.widthM / 2 / (DEG2M * Math.cos(o.centerLat * DEG2RAD));
  const couvre = pan.sommets.every(([lng, lat]) => Math.abs(lng - o.centerLng) <= demiEo && Math.abs(lat - o.centerLat) <= demiNs);
  if (couvre) return ['Cet obstacle couvre tout le pan. Aucun panneau n’y tiendra.'];
  if (o.lengthM > pan.nsM || o.widthM > pan.eoM) return ['Cet obstacle est plus grand que le pan. Vérifiez ses cotes.'];
  return [];
}

/** Les phrases d'information de l'obstacle choisi, au bas de son panneau d'édition. */
export function peindreAvis(hote: HTMLElement | null, o: Obstacle | null, toit: Toit): void {
  if (!hote) return;
  const phrases = o ? avisObstacle(o, toit) : [];
  let el = hote.querySelector<HTMLElement>('#rp9-obs-avis');
  if (!el) {
    if (!phrases.length) return;
    el = hote.ownerDocument.createElement('p');
    el.id = 'rp9-obs-avis';
    el.className = 'text-xs text-alert-300';
    el.setAttribute('role', 'status');
    hote.appendChild(el);
  }
  el.textContent = phrases.join(' ');
  el.hidden = !phrases.length;
}

/** La phrase SOUS le champ (dans son libellé, ou juste après un libellé en ligne). `null` l'efface. */
export function direSousChamp(champ: HTMLInputElement, message: string | null, obstacleId = ''): void {
  const id = `${champ.id}-refus`;
  let el = champ.ownerDocument.getElementById(id);
  if (!message) {
    el?.remove();
    champ.removeAttribute('aria-invalid');
    champ.removeAttribute('aria-describedby');
    return;
  }
  if (!el) {
    el = champ.ownerDocument.createElement('span');
    el.id = id;
    el.className = 'block basis-full text-xs text-alert-300';
    el.setAttribute('role', 'alert');
    const libelle = champ.closest('label');
    if (!libelle) champ.after(el);
    else if (libelle.classList.contains('inline-flex')) libelle.after(el);
    else libelle.appendChild(el);
  }
  el.textContent = message;
  el.dataset.obstacle = obstacleId;
  champ.setAttribute('aria-invalid', 'true');
  champ.setAttribute('aria-describedby', id);
}

interface Champs {
  longueur: HTMLInputElement | null;
  largeur: HTMLInputElement | null;
  hauteur: HTMLInputElement | null;
}

/** Un autre obstacle est choisi : les phrases écrites pour le précédent s'en vont. */
export function purgerRefus(obstacleId: string | null, ...champs: (HTMLInputElement | null)[]): void {
  for (const champ of champs) {
    if (!champ) continue;
    const el = champ.ownerDocument.getElementById(`${champ.id}-refus`);
    if (el && el.dataset.obstacle !== (obstacleId ?? '')) direSousChamp(champ, null);
  }
}

/** Longueur, largeur, hauteur de l'obstacle choisi : appliquées à la validation, ou refusées sous leur champ. */
export function brancherCotes(
  champs: Champs,
  choisi: () => Obstacle | null,
  appliquer: (transforme: (o: Obstacle) => Obstacle) => void,
  texte: (metres: number) => string,
  toit: Toit = {},
): void {
  const brancher = (
    champ: HTMLInputElement | null, sujet: string, min: number, max: number, videPermis: boolean,
    actuelle: (o: Obstacle) => number | undefined, poser: (o: Obstacle, v: number | null) => Obstacle,
  ) => champ?.addEventListener('change', () => {
    const o = choisi();
    if (!o) return;
    const vide = !champ.value.trim();
    let refus = vide && videPermis ? null : refusDeCote(champ.value, sujet, min, max);
    if (!refus && !videPermis) refus = refusPlusGrand(o, poser(o, lireSaisie(champ.value)), toit);
    direSousChamp(champ, refus && `${refus} La valeur précédente est gardée.`, o.id);
    if (refus) {
      const v = actuelle(o);
      champ.value = v == null ? '' : texte(v);
      return;
    }
    const v = vide ? null : lireSaisie(champ.value);
    appliquer((courant) => poser(courant, v));
  });
  brancher(champs.longueur, 'La longueur', OBSTACLE_MIN_DIM_M, OBSTACLE_MAX_DIM_M, false,
    (o) => o.lengthM, (o, v) => resizedObstacle(o, v as number, o.widthM));
  brancher(champs.largeur, 'La largeur', OBSTACLE_MIN_DIM_M, OBSTACLE_MAX_DIM_M, false,
    (o) => o.widthM, (o, v) => resizedObstacle(o, o.lengthM, v as number));
  // CAL66 — hauteur vide = obstacle sans ombre, saisie légitime.
  brancher(champs.hauteur, 'La hauteur', OBSTACLE_MIN_HEIGHT_M, OBSTACLE_MAX_HEIGHT_M, true,
    (o) => o.heightM, (o, v) => withHeight(o, v));
}
