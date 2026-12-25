/**
 * ACAL420 — L'ATELIER VIERGE DIT LE PROCHAIN GESTE SUR LA CARTE ELLE-MÊME.
 *
 * Avant tout tracé, l'atelier ne parlait que par la ligne de statut placée SOUS la carte. Une carte
 * d'aide flottante (même patron que `#rp9-marquee`) dit « 1 · Localisez le toit… » puis « 2 · Un
 * clic par coin… » et disparaît contour fermé (le statut prend le relais). Elle ne bloque aucun
 * clic (`pointer-events: none`) et reste `aria-hidden` : le statut `aria-live` est le canal des
 * lecteurs d'écran.
 */
import { optionsGestesCarte } from './gestesCarte';

export const ETAPE_LOCALISER = '1 · Localisez le toit : tapez l’adresse, puis cliquez le premier coin';
export const ETAPE_COINS = '2 · Un clic par coin, double-clic pour fermer le contour';
/** ACAL1808 — mêmes étapes au doigt : aucun mot de souris sur un écran tactile. */
export const ETAPE_LOCALISER_TACTILE = '1 · Localisez le toit : tapez l’adresse, puis touchez le premier coin';
export const ETAPE_COINS_TACTILE = '2 · Touchez la carte pour poser chaque coin, puis touchez le premier coin pour fermer';

/** Le pointeur est un doigt : la détection est celle des gestes de la carte (1 définition). */
export function pointeurTactile(fenetre: { matchMedia?: (requete: string) => { matches: boolean } } | undefined): boolean {
  return Boolean(fenetre && optionsGestesCarte(fenetre).cooperativeGestures);
}

/** ACAL1808 (revue) — les consignes de la pilule d'état, lues par pointeur (1 définition avec la carte d'aide). */
export function consigneTrace(
  cas: 'adresse' | 'efface' | 'nouvelle-zone',
  tactile: boolean,
  libelle = '',
): string {
  if (cas === 'adresse') {
    return tactile
      ? 'Cherchez votre adresse, puis touchez les coins de votre toit.'
      : 'Cherchez votre adresse, puis cliquez les coins de votre toit.';
  }
  if (cas === 'efface') {
    return tactile
      ? 'Touchez les coins de votre toit, puis touchez le premier coin pour fermer.'
      : 'Cliquez les coins de votre toit. Double-cliquez pour fermer.';
  }
  return tactile
    ? `${libelle} — tracez le contour de cette nouvelle zone (touchez les coins, puis touchez le premier coin pour fermer).`
    : `${libelle} — tracez le contour de cette nouvelle zone (double-cliquez pour fermer).`;
}

/** Lot 22 (R41-1) — la phrase « calcul prêt » dit à qui elle parle : l'atelier ERP s'adresse à l'installateur ou au
 *  commercial (comparer, pivoter la 3D), jamais au client ; l'invitation « recevez l'étude » reste celle de la page
 *  publique. `atelierErp` = `opts.chiffrage !== undefined` (la définition de l'atelier ERP dans ce fichier-ci). */
export function statutCalculPret(atelierErp: boolean): string {
  return atelierErp
    ? 'Calcul prêt. Comparez les configurations et faites pivoter la 3D.'
    : 'Calcul prêt. Comparez les configurations, faites pivoter la 3D, puis recevez l’étude.';
}

/** ACAL1808 — après 3 coins, la consigne de fermeture : au doigt, le geste qui ferme (pas de double-clic). Toucher le 1er
 *  coin ferme (`mapDraw.ts::addVertex` → `clicSurLePremierCoin` → « Terminer le tracé »), le bouton aussi : les deux sont dits. */
export function consigneFermeture(texteSouris: string): string {
  return pointeurTactile(typeof window === 'undefined' ? undefined : window)
    ? 'Touchez le premier coin (ou « Terminer le tracé ») pour fermer le toit et lancer le calcul.'
    : texteSouris;
}

/** ACAL1808 (reprise B2) — la consigne d'OUVERTURE (aucun coin posé : adresse choisie, retour à 0 coin). Au doigt, le geste
 *  réel : un toucher pose un coin, toucher le premier coin ferme (dès 3 coins, `clicSurLePremierCoin`), « Terminer le tracé »
 *  reste le secours. À la souris, le texte reçu, tel quel. */
export function consigneOuverture(texteSouris: string): string {
  return pointeurTactile(typeof window === 'undefined' ? undefined : window)
    ? 'Touchez les coins de votre toit, puis touchez le premier coin (ou « Terminer le tracé ») pour fermer et lancer le calcul.'
    : texteSouris;
}

/** Le texte de la carte pour l'état du tracé, ou null quand elle doit disparaître. */
export function texteEtatVide(sommets: number, ferme: boolean, tactile = false): string | null {
  if (ferme) return null;
  if (tactile) return sommets === 0 ? ETAPE_LOCALISER_TACTILE : ETAPE_COINS_TACTILE;
  return sommets === 0 ? ETAPE_LOCALISER : ETAPE_COINS;
}

/** `auSol` : le projet porte déjà une surface de pose (champ au sol, ombrière, façade) : sans pan de toit, la consigne « Localisez le toit »
 *  n'a plus lieu d'être et la carte d'aide disparaît comme sur un contour fermé ; dès qu'un pan se trace (sommets posés), l'aide « un clic par coin » revient. */
export function creerEtatVide(
  conteneur: HTMLElement | null,
  auSol?: () => boolean,
): { maj: (sommets: number, ferme: boolean) => void } {
  let el: HTMLElement | null = null;
  const maj = (sommets: number, ferme: boolean) => {
    const t = texteEtatVide(sommets, ferme || (sommets === 0 && auSol?.() === true), pointeurTactile(typeof window === 'undefined' ? undefined : window));
    if (!el && (t === null || !conteneur || typeof document === 'undefined')) return;
    if (!el) {
      el = document.createElement('div');
      el.id = 'rp9-etat-vide';
      el.setAttribute('aria-hidden', 'true');
      el.style.cssText = 'position:absolute;left:50%;top:12px;transform:translateX(-50%);z-index:6;pointer-events:none;'
        + 'padding:8px 14px;border-radius:8px;background:rgba(7,11,29,0.82);color:#f4efe3;font-size:14px;text-align:center;max-width:90%';
      conteneur!.appendChild(el);
    }
    el.hidden = t === null;
    el.textContent = t ?? '';
  };
  return { maj };
}

/** W3c — les textes de la recommandation appartiennent au toit : retenus vierges au démarrage, rendus tels quels à l'effacement. */
export function memoriserCarteVierge(): () => void {
  const vierges = ['rp9-reco-title', 'rp9-need-note', 'rp9-reco-kwc', 'rp9-reco-panels', 'rp9-reco-prod', 'rp9-reco-cover', 'rp9-reco-savings', 'rp9-reco-why']
    .flatMap((id) => { const el = document.getElementById(id); return el ? [{ el, texte: el.textContent }] : []; });
  return () => { for (const { el, texte } of vierges) el.textContent = texte; };
}
