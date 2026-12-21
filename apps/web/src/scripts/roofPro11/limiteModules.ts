/**
 * ACAL891 — la LIMITE de modules au-delà de laquelle l'atelier n'est plus fluide, et le refus
 * nommé d'un remplissage qui la dépasserait.
 *
 * La limite est une MESURE (ACAL890 : `frontend/e2e/calepinage-perf.limite.json`, écrit par
 * `CAL_PERF_ECRIRE=1`, jamais tapé à la main), lue ICI à la construction. Fichier absent ou
 * `limite_modules` nul ⇒ AUCUNE limite, donc aucun refus : on n'invente pas de plafond.
 */
const MESURE = import.meta.glob('/e2e/calepinage-perf.limite.json', {
  eager: true, import: 'default',
}) as Record<string, { limite_modules?: number | null }>;

/** La limite mesurée de modules, ou `null` quand elle n'a pas été relevée. */
export function limiteModules(): number | null {
  const limite = Object.values(MESURE)[0]?.limite_modules;
  return typeof limite === 'number' && Number.isFinite(limite) && limite > 0 ? limite : null;
}

/** Le conseil commun, dit à l'identique par tous les gestes qui posent des modules. */
function conseilFluidite(limite: number): string {
  return `Au-delà de ${limite.toLocaleString('fr-FR')} modules, l’atelier n’est plus fluide : réduisez le toit ou posez par parties.`;
}

/** Le refus à afficher si `total` modules dépasseraient `limite` ; `null` = rien à refuser. */
export function refusLimiteModules(total: number, limite: number | null): string | null {
  if (limite === null || !(total > limite)) return null;
  return conseilFluidite(limite);
}

/** Lot 69 — LE plafond de la pose : jamais plus de `limite` modules posés d'un geste ; sans limite mesurée, rien ne change. */
export function plafonnerPose(total: number, limite: number | null): number {
  return limite === null ? total : Math.min(total, limite);
}

/** Lot 69 — LE message de la pose (automatique, « Réinitialiser », cartes de variantes) quand `tiennent` dépasse `limite` ;
 *  `gardee` = un calepinage enregistré au-dessus du plafond, gardé tel quel. `null` = rien à dire. */
export function messagePlafondPose(tiennent: number, limite: number | null, gardee = false): string | null {
  if (limite === null || !(tiennent > limite)) return null;
  const n = tiennent.toLocaleString('fr-FR');
  const l = limite.toLocaleString('fr-FR');
  return gardee
    ? `Ce calepinage compte ${n} panneaux, au-delà de ${l} : il est gardé tel quel, rien n’est retiré. ${conseilFluidite(limite)}`
    : `${n} panneaux tiennent, seuls ${l} sont posés : ${conseilFluidite(limite)}`;
}

/** La note « Toit rempli automatiquement » : surplus dit quand le remplissage dépasse le besoin. */
export function noteToitRempli(count: number, besoin: number, fmt: (n: number) => string): string {
  return besoin > 0 && count > besoin
    ? `Toit rempli automatiquement — ${fmt(count)} panneaux (le maximum qui tient). C’est plus que votre besoin (${fmt(besoin)}) : le surplus produit n’est pas rémunéré. Retirez-en avec « − » pour coller au besoin.`
    : `Toit rempli automatiquement — ${fmt(count)} panneaux (le maximum qui tient sur ce toit).`;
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
