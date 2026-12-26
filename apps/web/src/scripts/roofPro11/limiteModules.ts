/**
 * ACAL891 — la LIMITE de « Remplir automatiquement » et le refus nommé au-delà.
 *
 * C'est le plafond DUR de la maison (2 000 panneaux, décision du 23/10). La limite du PRODUIT n'est plus lue dans
 * `frontend/e2e/calepinage-perf.limite.json` : ce fichier est le seuil du garde de performance, qui ne trace que 500
 * modules sur le runner de CI ; 500 n'était pas la fin de la fluidité. Mesures qui couvrent 2 000 (sans carte
 * graphique) : atelier, banc du 20/12, pire glissé 400 ms sous le seuil de 500 ms (`mesures_locales_sans_gpu`) ;
 * moteur seul (page publique), 23/12, 2 158 modules : remplissage 137 ms, glissé 152 ms. Relever ce nombre
 * demande une nouvelle mesure ET une décision.
 */
import { motPanneaux } from './affichageErp';
export const PLAFOND_MODULES = 2000;

/** La limite de modules du remplissage automatique (`null` = aucune, pour `refusLimiteModules`). */
export function limiteModules(): number | null {
  return PLAFOND_MODULES;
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
