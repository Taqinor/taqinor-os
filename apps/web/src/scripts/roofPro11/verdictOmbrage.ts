/**
 * ACAL715 — UNE phrase de verdict sous l'accès solaire d'un pan ; l'étiquette « faible / courante / importante » n'existe
 * que si la société a saisi ses DEUX bornes (ACAL716), jamais préremplies. Fonction pure.
 *
 * ACAL1407 (reprise) — UNE perte d'ombrage par pan à l'écran. Le verdict montrait `100 × (1 − accès solaire moyen)` (moyenne
 * simple des modules, part diffuse fixe de 25 %), la note de la liste `1 − shadeAnnualFactor` : 7,4 % d'un côté, « −10 % » de
 * l'autre sur le même pan. Le chiffre retenu est `shadeAnnualFactor` : c'est LUI qui dérate la production affichée en kWh
 * (`optimizer.ts::facteurDerateAnnuel`, `prodWindow.ts`), pondéré par l'énergie réellement produite heure par heure (profils
 * PVGIS) avec la part diffuse et réfléchie gardée selon la hauteur du soleil (ACAL381). Les deux affichages lisent
 * `textePerteOmbrage` : même arrondi, même signe, même libellé. L'accès solaire reste une grandeur distincte, nommée comme telle.
 */

type Reglage = { valeur?: unknown } | null | undefined;

const borne = (r: Reglage): number | null => (typeof r?.valeur === 'number' && Number.isFinite(r.valeur) ? r.valeur : null);

/** Sous ce facteur manquant (bruit de calcul flottant), aucune perte. */
const BRUIT = 1e-9;

/** La perte d'ombrage annuelle en % (non arrondie) d'un facteur annuel (0–1], 0 sans perte. */
export function pertePctOmbrage(facteurAnnuel: number): number {
  const f = Number.isFinite(facteurAnnuel) ? Math.max(0, Math.min(1, facteurAnnuel)) : 1;
  return 1 - f > BRUIT ? 100 * (1 - f) : 0;
}

/** Le % entier que l'écran montre (et publie) ; 0 = aucune perte OU moins de 0,5 % (dit « moins de 1 % »). */
export const pertePctOmbrageArrondie = (facteurAnnuel: number): number => Math.round(pertePctOmbrage(facteurAnnuel));

/** LE libellé de la perte d'ombrage d'un pan, partagé par le verdict et la note : `null` = aucune perte (seul cas où
 *  « aucune heure masquée » peut s'écrire). */
export function textePerteOmbrage(facteurAnnuel: number): string | null {
  const perte = pertePctOmbrage(facteurAnnuel);
  if (!(perte > 0)) return null;
  const pct = pertePctOmbrageArrondie(facteurAnnuel);
  return `perte : ${pct >= 1 ? pct : 'moins de 1'} % de la production annuelle`;
}

/** ACAL2034 — LE libellé du taux d'ombres proches SERVI par la simulation à jour, au dixième comme l'étape Résultats (« 4,7 % »). */
export const textePerteServie = (pct: number): string =>
  `perte : ${pct.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} % de la production annuelle`;

/** L'étiquette de la perte (en %) selon les bornes société, ou `null` : bornes absentes ou inversées. */
export function etiquetteOmbrage(pertePct: number, courant: number | null, importante: number | null): string | null {
  if (courant === null || importante === null || !(courant < importante)) return null;
  if (pertePct < courant) return 'faible';
  return pertePct <= importante ? 'courante' : 'importante';
}

/** Le verdict d'un pan : la perte annuelle de `facteurAnnuel` (`ctx.shadeAnnualFactor`), son étiquette société, et le
 *  nombre de modules sous le seuil de retrait (`lowCount` de l'accès solaire, `null` sans seuil). ACAL2034 — `servie` (taux
 *  d'ombres proches de la simulation à jour, `affichageErp.ts::ombreServie`) remplace l'estimation : un seul chiffre. */
export function phraseVerdictOmbrage(
  facteurAnnuel: number,
  lowCount: number | null | undefined,
  reglages: { simulation?: unknown } | null | undefined,
  servie: number | null = null,
  origine: 'dossier' | 'societe' = 'societe', // ACAL1296 (b) — la VRAIE source du seuil (`seuilEffectifAccesSolaire`)
): string {
  const sim = reglages?.simulation as Record<string, Reglage> | null | undefined;
  const texte = servie != null ? textePerteServie(servie) : textePerteOmbrage(facteurAnnuel);
  const pct = servie ?? pertePctOmbrageArrondie(facteurAnnuel);
  const etiquette = texte ? etiquetteOmbrage(pct, borne(sim?.ombrage_borne_courant_pct), borne(sim?.ombrage_borne_importante_pct)) : null;
  const n = lowCount;
  return `Ombrage du pan, ${texte ?? 'aucune perte sur la production annuelle'} (${servie != null ? 'simulation' : 'estimation de l’atelier'})`
    + (etiquette ? `, lecture « ${etiquette} »` : '')
    + (n == null ? '' : ` — ${n} module${n > 1 ? 's' : ''} sous le seuil ${origine === 'dossier' ? 'de ce dossier' : 'de votre société'}`)
    + '.';
}
