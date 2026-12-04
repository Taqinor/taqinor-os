/* Paliers de capacité batterie de la page client (`paliers_batterie`) et libellés de capacité batterie
   montrés au client — sortis de `proposition.ts` (fichier-mur, garde C20) et réexportés par lui. */
import type { BatteryCoverageInfo, ProposalResponse } from './proposition';

function finiteOrNull(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

// ── P2-C (ordre fondateur 25/08/2026, soir) — SÉLECTEUR DE PALIERS BATTERIE ──
// « add more than just 2 batteries in the web page battery option ; extra
// batteries might add extra panels with extra cost, that is still fine ».
// CONTRAT PROPRE `paliers_batterie` (racine du payload), servi par une lane
// backend parallèle — distinct de `balayage_stockage` ci-dessus qui alimente
// le simulateur à curseur ailleurs sur la page.

/**
 * Un palier de capacité batterie du sélecteur public, sanitisé champ par
 * champ : toute valeur non numérique finie devient `null` — jamais un défaut
 * fabriqué. `capaciteKwh` est le seul champ requis (c'est ce qui nomme la
 * pilule) ; un palier sans capacité lisible est ignoré par `paliersBatterie`.
 */
export interface PalierBatterie {
  capaciteKwh: number;
  nbBatteries5: number | null;
  nbBatteries10: number | null;
  /** Nombre de batteries du palier, tout calibre (`nb_modules` servi) — `null` s'il n'est pas servi. */
  nbModules: number | null;
  nbPanneaux: number | null;
  puissanceKwc: number | null;
  prixTtc: number | null;
  economiesAnnuelles: number | null;
  paybackAnnees: number | null;
  /** `false` UNIQUEMENT quand le moteur l'affirme explicitement — absent/`true` ⇒ palier servable. */
  remplissageOk: boolean;
  /** `true` UNIQUEMENT quand le moteur l'affirme explicitement — c'est le palier du devis réel. */
  retenu: boolean;
  /** Fondateur 04/12/2026 — panneaux ajoutés au champ vendu pour que cette banque se remplisse (0 = aucun). */
  panneauxAjoutes: number | null;
  /** Le toit mesuré du calepinage accueille-t-il ce champ ? `null` = toit non mesuré (rien n'est affirmé). */
  toitAccueille: boolean | null;
  /** L'onduleur vendu convient-il encore ? `null` = non lisible. */
  onduleurConserve: boolean | null;
  /** L'onduleur proposé quand le vendu ne convient plus. */
  onduleurPropose: string | null;
}

/**
 * Les paliers de capacité batterie du sélecteur public (carte « Avec
 * batterie », section #options). Liste VIDE quand la clé `paliers_batterie`
 * est absente, n'est pas un tableau, ou qu'aucune entrée n'a de
 * `capacite_kwh` lisible — le sélecteur ne rend alors RIEN, la carte reste
 * strictement celle d'aujourd'hui.
 */
export function paliersBatterie(
  p: Pick<ProposalResponse, 'paliers_batterie'>,
): PalierBatterie[] {
  const raw = p?.paliers_batterie;
  if (!Array.isArray(raw)) return [];
  const out: PalierBatterie[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const capaciteKwh = finiteOrNull(entry.capacite_kwh);
    if (capaciteKwh === null) continue;
    out.push({
      capaciteKwh,
      nbBatteries5: finiteOrNull(entry.nb_batteries_5),
      nbBatteries10: finiteOrNull(entry.nb_batteries_10),
      nbModules: finiteOrNull(entry.nb_modules),
      nbPanneaux: finiteOrNull(entry.nb_panneaux),
      puissanceKwc: finiteOrNull(entry.puissance_kwc),
      prixTtc: finiteOrNull(entry.prix_ttc),
      economiesAnnuelles: finiteOrNull(entry.economies_annuelles),
      paybackAnnees: finiteOrNull(entry.payback_annees),
      remplissageOk: entry.remplissage_ok !== false,
      retenu: entry.retenu === true,
      panneauxAjoutes: finiteOrNull(entry.panneaux_ajoutes),
      toitAccueille: typeof entry.toit_accueille === 'boolean' ? entry.toit_accueille : null,
      onduleurConserve: typeof entry.onduleur_conserve === 'boolean' ? entry.onduleur_conserve : null,
      onduleurPropose: typeof entry.onduleur_propose === 'string' && entry.onduleur_propose.trim()
        ? entry.onduleur_propose.trim() : null,
    });
  }
  return out;
}

/** Le palier RETENU pour ce devis — ses chiffres restent ceux du document
 *  officiel, jamais recalculés. `null` quand aucun palier n'est marqué `retenu`
 *  (repli honnête : le sélecteur n'affiche alors aucune pré-sélection « retenue »). */
export function palierBatterieRetenu(paliers: PalierBatterie[]): PalierBatterie | null {
  return paliers.find((palier) => palier.retenu) ?? null;
}

/**
 * Libellé CLIENT de la capacité d'une batterie (décision fondateur 04/12/2026 :
 * le client paie 5,12 kWh, la page n'écrit plus « 4,6 kWh utiles »). Le NOMINAL
 * de la fiche quand il est servi — `isUsable: false`, donc aucun mot « utiles » ;
 * sinon `usableKwh` (repli d'avant), `isUsable` seulement quand ce chiffre EST
 * l'utile servi (règle CAPUTIL). AFFICHAGE SEUL : l'énergie reste calculée avec
 * `usableKwh`, jamais avec ce que cette fonction rend.
 */
export function batteryDisplayCapacity(
  info: Pick<BatteryCoverageInfo, 'capaciteUtilePackKwh' | 'capaciteNominalePackKwh'> | null,
  usableKwh: number,
): { kwh: number; digits: number; isUsable: boolean } {
  const nominal = info?.capaciteNominalePackKwh ?? null;
  if (nominal !== null && nominal > 0) {
    return { kwh: nominal, digits: Number.isInteger(nominal) ? 0 : 2, isUsable: false };
  }
  return {
    kwh: usableKwh,
    digits: Number.isInteger(usableKwh) ? 0 : 1,
    isUsable: info?.capaciteUtilePackKwh != null,
  };
}

/**
 * Libellé CLIENT de la capacité d'un PALIER de batterie (pilule « Choisir la taille
 * de batterie ») — décision fondateur 04/12/2026 : le nominal que le client paie
 * (3 × 5,12 = 15,36 kWh), plus l'utile (13,8 kWh). Le nominal n'est écrit que si
 * le palier est fait du MÊME pack que le devis : son utile servi vaut alors
 * exactement `nbModules × capaciteUtilePackKwh` (aucun calibre deviné) ; sinon
 * l'utile servi, tel quel. AFFICHAGE SEUL.
 */
/**
 * Fondateur 04/12/2026 — quand une plus grande batterie demande des panneaux en plus (pour qu'elle se remplisse
 * chaque jour), le client lit POURQUOI, si son toit les accueille (seulement quand le toit du calepinage est mesuré)
 * et ce qu'il advient de l'onduleur. `null` quand aucun panneau n'est ajouté : rien à expliquer.
 */
export function explicationPanneauxAjoutes(
  palier: Pick<PalierBatterie, 'panneauxAjoutes' | 'toitAccueille' | 'onduleurConserve' | 'onduleurPropose'>,
): { fr: string; en: string; ar: string } | null {
  const n = palier.panneauxAjoutes;
  if (n === null || n <= 0) return null;
  const pl = n > 1;
  const fr = [`${n} panneau${pl ? 'x' : ''} en plus pour que cette batterie se remplisse chaque jour.`];
  const en = [`${n} more panel${pl ? 's' : ''} so this battery fills up every day.`];
  const ar = [`${n} ${pl ? 'ألواح إضافية' : 'لوح إضافي'} حتى تمتلئ هذه البطارية كل يوم.`];
  if (palier.toitAccueille === true) {
    fr.push('Votre toit les accueille (calepinage).');
    en.push('Your roof has room for them (roof layout).');
    ar.push('سطحكم يتسع لها (حسب التصميم).');
  } else if (palier.toitAccueille === false) {
    fr.push("Votre toit n'a pas la place pour remplir cette batterie chaque jour.");
    en.push('Your roof does not have room to fill this battery every day.');
    ar.push('لا يتسع سطحكم لملء هذه البطارية كل يوم.');
  }
  if (palier.onduleurConserve === true) {
    fr.push('Votre onduleur reste le même.');
    en.push('Your inverter stays the same.');
    ar.push('يبقى العاكس نفسه.');
  } else if (palier.onduleurConserve === false) {
    const o = palier.onduleurPropose;
    fr.push(o ? `Un onduleur plus puissant est nécessaire : ${o} (inclus dans le prix).` : 'Un onduleur plus puissant est nécessaire (inclus dans le prix).');
    en.push(o ? `A more powerful inverter is needed: ${o} (included in the price).` : 'A more powerful inverter is needed (included in the price).');
    ar.push(o ? `يلزم عاكس أقوى: ${o} (مشمول في السعر).` : 'يلزم عاكس أقوى (مشمول في السعر).');
  }
  return { fr: fr.join(' '), en: en.join(' '), ar: ar.join(' ') };
}

export function palierCapaciteAffichee(
  palier: Pick<PalierBatterie, 'capaciteKwh' | 'nbModules'>,
  info: Pick<BatteryCoverageInfo, 'capaciteUtilePackKwh' | 'capaciteNominalePackKwh'> | null,
): { kwh: number; digits: number } {
  const nominal = info?.capaciteNominalePackKwh ?? null;
  const utile = info?.capaciteUtilePackKwh ?? null;
  const n = palier.nbModules;
  if (nominal !== null && nominal > 0 && utile !== null && utile > 0 && n !== null && n > 0
    && Math.abs(n * utile - palier.capaciteKwh) < 0.06) {
    const total = Math.round(n * nominal * 100) / 100;
    return { kwh: total, digits: Number.isInteger(total) ? 0 : 2 };
  }
  return { kwh: palier.capaciteKwh, digits: 1 };
}
