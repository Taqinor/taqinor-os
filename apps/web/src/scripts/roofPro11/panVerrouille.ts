// ACAL520 — cadenas d'un pan. PUR : un pan verrouillé refuse de bouger ses sommets, d'être
// supprimé, coté ou pivoté, en se NOMMANT. Rien à voir avec le verrou de VERSION du serveur.
import { areaLabel } from '../../lib/roofAreas';
import type { AreaRecord } from './types';
import { motifPanExistant } from './panExistant'; // ACAL574 — un pan existant refuse aussi pente et azimut, même phrase

/** Le motif de refus d'un pan verrouillé, ou `null` s'il est modifiable. ACAL1430 — le pan est nommé par son RANG
 *  (`areaLabel(index)`, le nom de la liste), jamais par un `label` stocké qui peut dater d'une découpe. */
export function motifPanVerrouille(pan: Pick<AreaRecord, 'verrouille' | 'label'> | null | undefined, index = 0): string | null {
  if (!pan?.verrouille) return null;
  const nom = index >= 0 ? areaLabel(index) : pan.label || areaLabel(0);
  return /^zone/i.test(nom) ? `${nom} verrouillée — déverrouillez-la d’abord.` : `${nom} verrouillé — déverrouillez-le d’abord.`; // accord : « Zone 1 » est féminin
}

/** ACAL574 — garde des curseurs d'inclinaison et d'azimut : sur un pan verrouillé ou EXISTANT (déjà posé), le refus est dit,
 *  la valeur du curseur remise (`remettre`) et le geste s'arrête (`true`) AVANT toute écriture — le recalcul n'écrase donc pas
 *  le message. Le verrou parle d'abord ; un pan existant dit la phrase de `motifPanExistant`. */
export type PanGestePente = Pick<AreaRecord, 'verrouille' | 'label'> & Partial<Pick<AreaRecord, 'existant'>>;
export function refuserGestePente(pan: PanGestePente | null | undefined, index: number, dire: (m: string) => void, remettre: () => void): boolean {
  const motif = motifPanVerrouille(pan, index) ?? motifPanExistant(pan, index);
  if (!motif) return false;
  dire(motif); remettre();
  return true;
}

/** D1 (ACAL574) — le choix « Toit plat / Toit en pente » est un geste de plus sur le pan actif : sur un pan verrouillé ou EXISTANT il
 *  est refusé par la MÊME garde (`refuserGestePente`, même phrase), les puces sont remises (`remettre`) et rien n'est écrit ;
 *  sinon `appliquer(t)`. Rend `true` si le type a été appliqué. */
export function gesteTypeDeToit<T>(t: T, panActif: () => { pan: PanGestePente | null | undefined; index: number }, dire: (m: string) => void, remettre: () => void, appliquer: (t: T) => void): boolean {
  const { pan, index } = panActif();
  if (refuserGestePente(pan, index, dire, remettre)) return false;
  appliquer(t);
  return true;
}

/** D-ACAL-196 — mémoire d'un curseur numérique : `lire()` rend la valeur finie et la retient comme « dernière valeur
 *  acceptée » (ou `null` si elle n'est pas finie) ; `remettre()` rétablit, quand le geste est refusé (pan verrouillé), la valeur
 *  que le moteur a affichée en dernier (`poserValeurCurseur`), à défaut la dernière acceptée : une seule source, le libellé. */
export function memoireCurseur(el: HTMLInputElement): { lire: () => number | null; remettre: () => void } {
  let derniere = el.value;
  return {
    lire: () => { const v = Number(el.value); if (!Number.isFinite(v)) return null; derniere = el.value; delete el.dataset.valeurAffichee; return v; },
    remettre: () => { el.value = el.dataset.valeurAffichee ?? derniere; },
  };
}

/** D-ACAL-196 — le gestionnaire du curseur « Inclinaison fine » (`onTilt`, roof-tool-pro11.ts) : sur le pan actif verrouillé,
 *  le refus est dit et le curseur remis AVANT toute écriture ; sinon la valeur finie est appliquée (`appliquer`). */
export function gesteCurseurPente(el: HTMLInputElement, panActif: () => { pan: PanGestePente | null | undefined; index: number }, dire: (m: string) => void, appliquer: (v: number) => void): () => void {
  const memo = memoireCurseur(el);
  return () => {
    const { pan, index } = panActif();
    if (refuserGestePente(pan, index, dire, memo.remettre)) return;
    const v = memo.lire();
    if (v !== null) appliquer(v);
  };
}

/** Le moteur affiche `valeur` : retenue pour `remettre`, et écrite dans le curseur sauf s'il est tenu par l'utilisateur. */
export function poserValeurCurseur(el: HTMLInputElement, valeur: number): void {
  el.dataset.valeurAffichee = String(valeur);
  if (el.ownerDocument.activeElement !== el) el.value = String(valeur);
}
