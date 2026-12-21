// ACAL441 — légende graphique de la carte d'accès solaire : trois repères (0, 0,5, 1) dont les
// couleurs sont LUES de `solarAccessColorRGB` (jamais recopiées). Les extrémités 0 % / 100 % sont
// les bornes du domaine de la fonction, pas des mesures.
import { couleurAccesActive, solarAccessColorRGB } from '../../lib/shadingEngine';
import { esc } from './dom';

/** ACAL1821 — la palette ACTIVE est-elle celle du site (rouge → vert, `solarAccessColorRGB`) ? Lu des couleurs. */
function paletteDuSite(): boolean {
  return [0, 0.5, 1].every((a) => JSON.stringify(couleurAccesActive(a)) === JSON.stringify(solarAccessColorRGB(a)));
}

/** ACAL1821 — ce que la note dit des couleurs : sur la palette du site, ses deux couleurs (texte inchangé) ; sur une
 *  autre palette (atelier : bleu nuit → or), aucun nom de couleur — la légende ci-dessous les montre. */
export function phraseCouleursAcces(periode: string): string {
  return paletteDuSite()
    ? `vert = plein soleil ${periode}, rouge = souvent à l’ombre`
    : `teinte de chaque panneau selon la légende ci-dessous, de l’ombre (0 %) au plein soleil (100 %) ${periode}`;
}

function css(a: number): string {
  const c = couleurAccesActive(a); // palette active (site : solarAccessColorRGB, inchangée)
  return `rgb(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)})`;
}

/** Libellés des deux bornes : UNE source, lue par la légende de l'écran et par le bandeau de l'image (ACAL1621). */
const LIBELLE_OMBRE = 'à l’ombre (0 %)';
const LIBELLE_SOLEIL = 'plein soleil (100 %)';

/** ACAL1984 — teinte NEUTRE (sRGB 0–1) d'un module dont l'accès solaire est inconnu (hors de la table calculée) : ni une
 *  valeur d'accès inventée, ni le verre nu (sombre) au milieu de modules teintés. Gris ardoise, hors des deux palettes
 *  (bleu nuit → or, rouge → vert) ; la légende le nomme dès qu'un module la porte. */
export const TEINTE_OMBRAGE_NON_CALCULE = Object.freeze({ r: 0.62, g: 0.64, b: 0.68 });
export const LIBELLE_OMBRAGE_NON_CALCULE = 'ombrage non calculé';

/** HTML de la barre de légende ; `periode` = libellé de la période évaluée ; `nonCalcule` : un module posé porte la teinte
 *  « ombrage non calculé » (ACAL1984), nommée sous la barre. */
export function htmlLegendeAcces(periode: string, nonCalcule = false): string {
  const [c0, c1, c2] = [css(0), css(0.5), css(1)];
  const n = TEINTE_OMBRAGE_NON_CALCULE;
  const neutre = `rgb(${Math.round(n.r * 255)},${Math.round(n.g * 255)},${Math.round(n.b * 255)})`;
  return (
    `<div style="height:8px;border-radius:4px;background:linear-gradient(to right,${c0},${c1},${c2})"></div>` +
    '<div style="display:flex;justify-content:space-between">' +
    `<span>${LIBELLE_OMBRE}</span><span>${LIBELLE_SOLEIL}</span></div>` +
    `<div>Période évaluée : ${esc(periode)}</div>` +
    (nonCalcule
      ? `<div data-legende="ombrage-non-calcule"><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${neutre}"></span> ${LIBELLE_OMBRAGE_NON_CALCULE}</div>`
      : '')
  );
}

/** Pose (ou retire, `periode` null) la légende juste sous la note ; sans note, rien n'est créé. */
export function poserLegendeAcces(noteEl: HTMLElement | null, periode: string | null, nonCalcule = false): void {
  const parent = noteEl?.parentElement;
  if (!noteEl || !parent) return;
  let el = parent.querySelector('#rp9-heatmap-legend');
  if (periode == null) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement('div');
    el.id = 'rp9-heatmap-legend';
    el.className = 'text-xs text-lune-faint';
    // ACAL1821 — dans une rangée flex (atelier ERP), la légende prenait la largeur de son texte : les deux bornes se
    // collaient (« à l'ombre (0 %)plein soleil (100 %) »). Pleine largeur : elles sont aux deux bouts de la barre.
    (el as HTMLElement).style.width = '100%';
    (el as HTMLElement).style.flexBasis = '100%';
    noteEl.after(el);
  }
  el.innerHTML = htmlLegendeAcces(periode, nonCalcule);
}

/** ACAL1621 — la part du 2D dont la composition de l'image a besoin (un vrai `CanvasRenderingContext2D` y répond). */
export interface Toile2d {
  fillStyle: unknown; font: string; textAlign: string; textBaseline: string;
  fillRect: (x: number, y: number, w: number, h: number) => void;
  fillText: (t: string, x: number, y: number) => void;
  drawImage: (img: never, x: number, y: number) => void;
  createLinearGradient: (x0: number, y0: number, x1: number, y1: number) => { addColorStop: (o: number, c: string) => void };
}

/** Hauteur du bandeau de légende sous une image de `largeur` px (proportionnelle : lisible en HD comme en 1×). */
export const hauteurBandeauLegende = (largeur: number): number => Math.max(3, Math.round(largeur / 60)) * 5;

/** Dessine l'image rendue puis, en dessous, le bandeau : barre dégradée (couleurs de la palette ACTIVE, comme à l'écran),
 *  les deux bornes et la période. Renvoie la hauteur totale à donner à la toile. */
export function composerAvecLegende(toile: Toile2d, image: unknown, largeur: number, hauteur: number, periode: string): number {
  const u = Math.max(3, Math.round(largeur / 60));
  const total = hauteur + u * 5;
  toile.fillStyle = '#ffffff';
  toile.fillRect(0, 0, largeur, total);
  toile.drawImage(image as never, 0, 0);
  const g = toile.createLinearGradient(u, hauteur + u, largeur - u, hauteur + u);
  [0, 0.5, 1].forEach((a) => g.addColorStop(a, css(a)));
  toile.fillStyle = g;
  toile.fillRect(u, hauteur + u * 0.5, largeur - 2 * u, u * 0.8);
  toile.fillStyle = '#111111';
  toile.font = `${u * 1.2}px sans-serif`;
  toile.textBaseline = 'top';
  toile.textAlign = 'left';
  toile.fillText(LIBELLE_OMBRE, u, hauteur + u * 1.6);
  toile.textAlign = 'right';
  toile.fillText(LIBELLE_SOLEIL, largeur - u, hauteur + u * 1.6);
  toile.textAlign = 'left';
  toile.fillText(`Période évaluée : ${periode}`, u, hauteur + u * 3.3);
  return total;
}

/** ACAL1621 — l'image rendue (PNG) reçoit son bandeau de légende ; `null` si le navigateur ne sait pas la recomposer
 *  (jamais l'image nue présentée comme carte de chaleur). */
export async function ajouterLegendeAuPng(
  rendu: { blob: Blob; width: number; height: number; scale: number } | null,
  periode: string,
): Promise<{ blob: Blob; width: number; height: number; scale: number } | null> {
  if (!rendu) return null;
  try {
    const bitmap = await createImageBitmap(rendu.blob);
    const canvas = document.createElement('canvas');
    canvas.width = rendu.width;
    canvas.height = rendu.height + hauteurBandeauLegende(rendu.width);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const total = composerAvecLegende(ctx as unknown as Toile2d, bitmap, rendu.width, rendu.height, periode);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob((b) => ok(b), 'image/png'));
    return blob ? { ...rendu, blob, height: total } : null;
  } catch {
    return null;
  }
}
