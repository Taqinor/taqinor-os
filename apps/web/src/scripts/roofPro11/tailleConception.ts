/**
 * T4-X9 (classe « un chiffre de la conception à côté d'une pose d'une autre taille ») — LE prédicat et LA phrase.
 *
 * La conception du lead est calculée par le moteur unique pour SA taille (`chiffrage.kwc`) ; au niveau de règles du jour
 * elle ignore les panneaux posés. Ses chiffres (production, économie, part de la consommation) ne se lisent donc qu'à côté
 * d'une pose de la MÊME taille. Ce module est le SEUL endroit qui compare les deux tailles : l'atelier (`affichageErp.ts`,
 * `optimizer.ts`, `zones.ts`) et les écrans de l'ERP (`@roofpro/tailleConception` : étape Résultats, vue client, bande de
 * l'étape Panneaux) l'appellent, aucun n'a sa copie de la comparaison.
 *
 * Aucun calcul : on choisit seulement quel chiffre servi se montre, ou aucun.
 */
import { fmtKwc } from './dom';

/** Écart d'ÉGALITÉ de deux puissances (kWc) : l'arrondi d'affichage à deux décimales, pas un seuil métier. Un demi-centième
 *  PILE (27,885 posés, 27,89 servis) est encore un arrondi (L94, V6). */
const ECART_KWC = 0.005 + 1e-6;

const nombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Les deux tailles sont connues et égales (au centième de kWc) : un chiffre de la conception se lit à côté de la pose. */
export function memeTaille(kwcConception: unknown, kwcPose: unknown): boolean {
  return nombre(kwcConception) && nombre(kwcPose) && Math.abs(kwcConception - kwcPose) < ECART_KWC;
}

/** Les deux tailles sont connues et DIFFÉRENTES : la phrase remplace les chiffres de la conception. */
export function tailleDifferente(kwcConception: unknown, kwcPose: unknown): boolean {
  return nombre(kwcConception) && nombre(kwcPose) && !memeTaille(kwcConception, kwcPose);
}

/** « 4,40 kWc » : une puissance, deux décimales, virgule française (le formateur unique de l'atelier). */
export const texteKwc = (kwc: number): string => `${fmtKwc(kwc)} kWc`;

/** T4-X9-007 — pose (ou retire) la phrase en TEXTE COURANT, une fois, juste après `apres` (le bloc des cartes qu'elle
 *  explique) : un `<p id>` créé à la demande, taille normale ; texte vide ⇒ le paragraphe est retiré. */
export function peindrePhraseTailles(apres: Element | null | undefined, id: string, texte: string): void {
  if (typeof document === 'undefined') return;
  let el = document.getElementById(id);
  if (!texte) return void el?.remove();
  if (!apres) return;
  if (!el) {
    el = document.createElement('p');
    el.id = id;
    el.className = 'mt-3 text-sm text-foreground';
    el.setAttribute('data-phrase-tailles', '');
  }
  if (el.previousElementSibling !== apres) apres.insertAdjacentElement('afterend', el);
  el.textContent = texte;
}

/** T4-X5-005 — la suite « couverture » de la phrase de la carte Recommandation. Site public : « ≈ N % de la facture »
 *  (son estimation, celle que la carte montre). ERP : AUCUN pourcentage — la part production ÷ consommation ne se lit que
 *  dans sa case (`couverture_pct` servie avec la production qu'elle divise, « — » quand cette production n'est pas
 *  montrée) ; avant, la phrase portait un rapport tiré d'une estimation montrée nulle part. Facture inconnue : dit. */
export function suiteCouverture(target: number, cov: number, erp: boolean): string {
  if (!(target > 0)) return '. Facture inconnue — saisissez-la pour voir la couverture';
  return erp ? '' : ` ≈ ${cov} % de la facture`;
}

/** La phrase, en texte courant : « <grandeur> calculée(s) pour la conception du lead : 4,40 kWc — votre pose en compte
 *  5,68 kWc. » La grandeur est nommée par l'appelant (« Production », « Production et économie »…). */
export function phraseTailles(grandeur: string, kwcConception: number, kwcPose: number, pluriel = false): string {
  return `${grandeur} ${pluriel ? 'calculées' : 'calculée'} pour la conception du lead : ${texteKwc(kwcConception)} — `
    + `votre pose en compte ${texteKwc(kwcPose)}.`;
}

/** Une surface de pose (champ au sol, ombrière, façade) lue pour son compte : modules rendus par le moteur, module posé. */
type SurfaceComptee = { engine?: { modules?: unknown } | null; moduleWc?: unknown };
const modulesDe = (s: SurfaceComptee): number => {
  const n = s?.engine?.modules;
  return nombre(n) && n > 0 ? n : 0;
};

/** R26-5 — la puissance du SITE, celle qui se compare à la conception du lead (TOTAL contre TOTAL) : les pans posés plus
 *  chaque surface de pose (modules × Wc du module). `null` dès qu'une part est inconnue : aucune phrase plutôt qu'un faux écart. */
export function kwcDuSite(kwcPans: number | null | undefined, surfaces: readonly SurfaceComptee[] | null | undefined): number | null {
  if (!nombre(kwcPans)) return null;
  let total = kwcPans;
  for (const s of surfaces ?? []) {
    const n = modulesDe(s);
    if (n === 0) continue;
    if (!nombre(s.moduleWc) || !(s.moduleWc > 0)) return null;
    total += (n * s.moduleWc) / 1000;
  }
  return total;
}

/** R26-5 — la carte d'UN pan ne se compare à la conception que si ce pan EST le site (un seul pan, aucune surface posée) :
 *  sinon elle opposait un pan au site entier, un faux écart. */
export const cePanEstLeSite = (nPans: number, surfaces: readonly SurfaceComptee[] | null | undefined): boolean =>
  nPans <= 1 && !(surfaces ?? []).some((s) => modulesDe(s) > 0);
