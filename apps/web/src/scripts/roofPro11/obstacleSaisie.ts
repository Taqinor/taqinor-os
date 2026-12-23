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
): void {
  const brancher = (
    champ: HTMLInputElement | null, sujet: string, min: number, max: number, videPermis: boolean,
    actuelle: (o: Obstacle) => number | undefined, poser: (o: Obstacle, v: number | null) => Obstacle,
  ) => champ?.addEventListener('change', () => {
    const o = choisi();
    if (!o) return;
    const vide = !champ.value.trim();
    const refus = vide && videPermis ? null : refusDeCote(champ.value, sujet, min, max);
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
