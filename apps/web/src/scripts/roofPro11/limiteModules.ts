/**
 * ACAL891 — la LIMITE de « Remplir automatiquement » et le refus nommé au-delà.
 *
 * Lot 90 (D-ACAL-379) — la limite se LIT, elle ne se tape plus ici : `limite_modules` de
 * `frontend/e2e/calepinage-perf.limite.json`, le fichier daté que la spec de performance écrit après mesure
 * (`CAL_PERF_ECRIRE=1`, workflow manuel `calepinage-perf-limite.yml`) ; `limite_source` dit d'où vient la valeur du jour.
 */
import mesure from '../../../../../frontend/e2e/calepinage-perf.limite.json';
import { motPanneaux } from './affichageErp';

/** La limite de modules du remplissage automatique (`null` = aucune, pour `refusLimiteModules`). */
export function limiteModules(): number | null {
  return Number.isFinite(mesure.limite_modules) ? mesure.limite_modules : null;
}

/** Le refus à afficher si `total` modules dépasseraient `limite` ; `null` = rien à refuser. */
export function refusLimiteModules(total: number, limite: number | null): string | null {
  if (limite === null || !(total > limite)) return null;
  const n = (v: number) => v.toLocaleString('fr-FR');
  return `« Remplir automatiquement » est limité à ${n(limite)} panneaux par zone et ce toit en recevrait ${n(total)} : réduisez le contour, ou tracez le toit en plusieurs zones.`;
}

/** La note « Toit rempli automatiquement » : surplus dit quand le remplissage dépasse le besoin. */
export function noteToitRempli(count: number, besoin: number, fmt: (n: number) => string): string {
  return besoin > 0 && count > besoin
    ? `Toit rempli automatiquement — ${fmt(count)} ${motPanneaux(count)} (le maximum qui tient). C’est plus que votre besoin (${fmt(besoin)}) : le surplus produit n’est pas rémunéré. Retirez-en avec « − » pour coller au besoin.`
    : `Toit rempli automatiquement — ${fmt(count)} ${motPanneaux(count)} (le maximum qui tient sur ce toit).`;
}

/** Le refus s'affiche près du bouton « Remplir » (visible volet replié), porteur créé à la demande ;
 *  `null` efface le message précédent sans rien créer. */
export function afficherRefusRemplir(bouton: HTMLElement | null, refus: string | null): void {
  let p = document.getElementById('rp9-layout-fill-refus');
  if (!p && refus) {
    p = document.createElement('p');
    p.id = 'rp9-layout-fill-refus';
    p.setAttribute('role', 'status');
    p.className = 'w-full text-xs leading-relaxed text-foreground';
    (bouton?.parentElement ?? document.body).insertAdjacentElement('afterend', p);
  }
  if (p) p.textContent = refus ?? '';
}
