// R2-16/17 — textes de l'atelier ERP qui lisent le bloc `chiffrage` SERVI. Fonctions pures (aucun DOM, aucun calcul d'argent :
// on affiche ce que le serveur a servi, ou l'estimation prudente déjà calculée par l'appelant). Site public : jamais appelées.
import { fmt, fmtMad } from './dom';
import { annualSavingsMad, clipDcAcKwh, degradationFactor, effectiveDcAcRatio, ANNUAL_DEGRADATION, LIFETIME_YEARS } from '../../lib/estimatorBrainV2';
import { type CardData, type ChiffrageAtelier } from './types';
import { type Ctx } from './context';
import { memeTaille, phraseTailles, tailleDifferente } from './tailleConception'; // T4-X9 — LE prédicat de taille
import { estRefus, kwcDuPan, panneauDuPan, type ModuleDocument } from './moduleSelect'; // T4-X8-012 (une cible)

/** ACAL2022 — ce que l'atelier ERP dit à la place d'un chiffre qu'il ne calcule plus : la production et l'économie sont celles de
 *  la conception SERVIE ; pendant le dessin (kWc posé ≠ kWc servi) il ne montre que panneaux et kWc posés. */
export const AU_PROCHAIN_ENREGISTREMENT = 'production au prochain enregistrement';
export const ECONOMIE_AU_PROCHAIN_ENREGISTREMENT = 'économie au prochain enregistrement';
/** Lot 69 (ACAL853) — la production servie est le P50 de la simulation complète (`simulationFraiche.js::chiffrageAvecSimulation`,
 *  page hôte) : sa source, l'état de l'économie retirée avec elle, et ce que la case de l'économie dit alors. */
export const SOURCE_SIMULATION = 'simulation';
export const ETAT_DEVIS_A_METTRE_A_JOUR = 'devis_a_mettre_a_jour';
export const ECONOMIE_A_LA_MISE_A_JOUR_DU_DEVIS = 'économie : à la mise à jour du devis';
/** Vrai quand la production servie est le P50 du rapport (jamais celle de la conception). */
export const productionDeLaSimulation = (chiffrage: ChiffrageAtelier | null | undefined): boolean =>
  chiffrage?.production_annuelle_kwh?.source === SOURCE_SIMULATION;
/** La production servie avec le mot de sa source : « simulation » (le P50 du rapport) ou « estimation » (la conception). */
export const texteProductionServie = (kwh: number, chiffrage: ChiffrageAtelier | null | undefined): string =>
  `${fmt(Math.round(kwh))} kWh/an · ${productionDeLaSimulation(chiffrage) ? 'simulation' : 'estimation'}`;
/** M5 — la vraie raison d'une valeur absente. Au niveau de règles 14, enregistrer la pose ne change PAS la taille de la
 *  conception : si la taille servie diffère de celle posée, la valeur ne viendra jamais — on le dit avec les deux tailles.
 *  « au prochain enregistrement » ne reste que là où il est vrai (même taille mais bloc pas encore relu ; rien d'enregistré). */
export function raisonSansValeur(chiffrage: ChiffrageAtelier | null | undefined, kwc: number | null | undefined, grandeur: 'production' | 'économie'): string {
  // T4-X9-007 — tailles différentes : la case d'un chiffre clé dit « — » ; la phrase se lit UNE fois, en texte courant,
  // sous les cartes qu'elle explique (`phraseTaillesDuChiffrage`).
  if (tailleDifferente(serviNb(chiffrage?.kwc), kwc)) return '—';
  // P08-1 — la conception n'est pas calculée pour la pose affichée : ni son chiffre ni une promesse, le geste (simuler).
  const non = poseNonSimuleeDe(chiffrage);
  if (non) return grandeur === 'économie' ? non.phraseEconomie : non.phrase;
  // Lot 69 (ACAL853) — la production affichée est le P50 du rapport : l'économie servie (calculée sur la production de la
  // conception) est retirée par la page hôte ; celle du P50 vient avec la mise à jour du devis, jamais calculée ici.
  if (grandeur === 'économie' && chiffrage?.economie_annee1_mad?.etat === ETAT_DEVIS_A_METTRE_A_JOUR) return ECONOMIE_A_LA_MISE_A_JOUR_DU_DEVIS;
  // T4-X2-006 / T4-X9-013 — bloc « non servi » (calepinage sans lead, agricole) : aucune conception ne viendra à
  // l'enregistrement ; la case dit « — » (la production est celle de la simulation, relayée à part).
  if (chiffrage?.production_annuelle_kwh?.etat === 'non_servi') return '—';
  // Lot 56 (T2) — la conception est en ÉCHEC (`etat: 'indisponible'`, couple refusé, calcul impossible…) : enregistrer à
  // nouveau n'y changera rien ; la case dit la cause SERVIE (`omissions[].motif`, `chiffrage_conception.py`), jamais un code.
  const cle = grandeur === 'production' ? 'production_annuelle_kwh' : 'economie_annee1_mad';
  const motif = chiffrage?.[cle]?.etat === 'indisponible' ? chiffrage.omissions?.find((o) => o?.grandeur === cle)?.motif?.trim() : '';
  if (motif) return `${grandeur} non calculée : ${motif}`;
  return grandeur === 'production' ? AU_PROCHAIN_ENREGISTREMENT : ECONOMIE_AU_PROCHAIN_ENREGISTREMENT;
}

/** T4-X9-007 — la phrase des deux tailles, en texte courant (« Production et économie calculées pour la conception du
 *  lead : 4,40 kWc — votre pose en compte 5,68 kWc. »), ou `''` quand les tailles sont égales ou inconnues. */
export function phraseTaillesDuChiffrage(chiffrage: ChiffrageAtelier | null | undefined, kwc: number | null | undefined): string {
  if (estPompage(chiffrage)) return ''; // ACAL1268 — ni production ni économie dans l'atelier d'un lead de pompage
  const servi = serviNb(chiffrage?.kwc);
  return tailleDifferente(servi, kwc) ? phraseTailles('Production et économie', servi as number, kwc as number, true) : '';
}
/** ACAL1268 (D-ACAL-66 = outil_pose) — le bloc `chiffrage` passé à l'outil porte le marché du lead (`marche`, servi par le
 *  design-context) : un atelier de POMPAGE ne dit ni kWh de réseau ni économies — la pose (panneaux, kWc) reste. */
export const estPompage = (chiffrage: ChiffrageAtelier | null | undefined): boolean =>
  (chiffrage as { marche?: string } | null | undefined)?.marche === 'agricole';

/** ACAL2022 — le bloc servi n'a pas pu être relu (hors ligne) : les valeurs gardées sont celles du dernier calcul. */
const DERNIER_CALCUL = 'valeurs du dernier calcul';
export const VALEURS_HORS_LIGNE = `${DERNIER_CALCUL}, hors ligne`;
/** ACAL2029 (point 2) — réseau revenu, le bloc relu n'a pas encore la taille de la pose : les dernières valeurs restent, dites. */
export const VALEURS_RECALCUL_EN_COURS = `${DERNIER_CALCUL}, recalcul en cours`;
/** ACAL2029 (point 3) — réseau présent, la relecture du calcul a échoué (serveur muet) : « hors ligne » serait faux. */
export const VALEURS_RELECTURE_IMPOSSIBLE = `${DERNIER_CALCUL}, relecture impossible`;
/** HORSLIGNE — la relecture est partie et n'a pas répondu : les valeurs gardées ne se donnent pas encore pour à jour. */
export const VALEURS_RELECTURE_EN_COURS = `${DERNIER_CALCUL}, relecture en cours`;

/** Une grandeur SERVIE (`etat: 'servi'` + nombre), sinon `null`. */
export const serviNb = (g: { valeur: number | null; etat: string } | null | undefined): number | null =>
  g?.etat === 'servi' && typeof g.valeur === 'number' ? g.valeur : null;

/** ACAL2029 — hors ligne, les valeurs gardées sont celles du DERNIER calcul, lues à SA taille : après un changement de pose, le kWc
 *  posé n'est plus le sien et chaque case disait « — ». `VALEURS_HORS_LIGNE` dit à côté que ce ne sont pas celles de la pose. */
export const kwcAffiche = (chiffrage: ChiffrageAtelier | null | undefined, kwc: number | null | undefined, horsLigne: boolean | string): number | null | undefined =>
  (horsLigne ? serviNb(chiffrage?.kwc) ?? kwc : kwc);
/** ACAL2029 — un calcul a laissé une valeur (production ou économie servie) : hors ligne, on la garde ; sinon tiret et phrase d'avant. */
export const aDesValeurs = (chiffrage: ChiffrageAtelier | null | undefined): boolean =>
  serviNb(chiffrage?.production_annuelle_kwh) != null || serviNb(chiffrage?.economie_annee1_mad) != null;
/** ACAL2029 — le navigateur se dit coupé du réseau : un bloc passé alors par la page hôte ne peut pas être un recalcul. */
export const horsReseau = (): boolean => typeof navigator !== 'undefined' && navigator.onLine === false;
/** ACAL2029 — la phrase des valeurs GARDÉES (celles du dernier calcul `dernier`), ou `''` quand le bloc passé est pris tel quel.
 *  `gardees` : la phrase d'avant (les valeurs étaient déjà gardées) ; `kwcPose` : le kWc de la pose affichée. */
export function valeursGardees(chiffrage: ChiffrageAtelier | null, dernier: ChiffrageAtelier | null, gardees: string, kwcPose: number | null | undefined): string {
  if (!aDesValeurs(dernier)) return '';
  if (horsReseau()) return VALEURS_HORS_LIGNE;
  if (chiffrage === null) return VALEURS_RELECTURE_IMPOSSIBLE;
  if (!gardees || !tailleDifferente(serviNb(chiffrage?.kwc), kwcPose)) return '';
  // Lot 55 — « en cours » seulement si la page hôte relit vraiment ; reprises épuisées → dit honnêtement.
  return (chiffrage as { relecture?: string })?.relecture === 'en_cours' ? VALEURS_RECALCUL_EN_COURS : VALEURS_RELECTURE_IMPOSSIBLE;
}

/** La phrase « Pose très au-dessus de la consommation » : au-delà de DEUX fois la consommation, avec les deux nombres. */
export function phraseSurplus(annualKwh: number, consommationKwh: number | null | undefined): string {
  if (!((consommationKwh ?? 0) > 0) || !(annualKwh > 2 * (consommationKwh as number))) return '';
  return ` Pose très au-dessus de la consommation : ${fmt(Math.round(annualKwh))} kWh/an produits pour ${fmt(Math.round(consommationKwh as number))} kWh/an consommés.`;
}

/** ACAL1612 / ACAL1634 — la fiche du module servie ne porte pas sa dégradation : LA phrase de l'écran Résultats et du PDF
 *  (`frontend/…/LigneSurLaDuree.helpers.js::phraseSansDegradation`, `rapport/production.py::phrase_du_motif_duree`). Avec
 *  l'horizon SERVI (`duree.horizon_annees`, entier positif), « Production dans N ans » ; sans lui, « sur la durée » —
 *  jamais 25 ans supposés. */
export const SANS_DEGRADATION = 'Production sur la durée : la fiche du module ne porte pas sa dégradation.';
export function phraseSansDegradation(horizon: unknown): string {
  return Number.isInteger(horizon) && (horizon as number) > 0
    ? `Production dans ${horizon as number} ans : la fiche du module ne porte pas sa dégradation.`
    : SANS_DEGRADATION;
}

/** ACAL1612 — la ligne « Dans la durée » de l'atelier ERP, d'après ce que la simulation À JOUR a SERVI sur la durée
 *  (`chiffrage.simulation.duree`, relayé tel quel par la page hôte) : une projection servie est dite avec ses deux nombres
 *  (jamais un taux : l'atelier n'en connaît pas) ; sinon la raison servie — la fiche du module sans dégradation, ou « la simulation
 *  ne l'a pas projetée » pour un autre motif ; sans lecture de la simulation, l'atelier ne dit que ce qu'il sait. */
export function phraseDansLaDuree(chiffrage: ChiffrageAtelier | null | undefined): string {
  const duree = (chiffrage as { simulation?: { a_jour?: boolean; duree?: { projection?: Array<{ annee?: number; p50_kwh?: number }>; motif_omission?: string; horizon_annees?: number | null } | null } | null } | null | undefined)?.simulation;
  const d = duree?.a_jour === true ? duree.duree : null;
  if (!d) return DUREE_NON_LUE;
  const derniere = (d.projection ?? []).filter((l) => typeof l?.annee === 'number' && typeof l?.p50_kwh === 'number').slice(-1)[0];
  if (derniere && (d.projection?.length ?? 0) >= 2 && !d.motif_omission) {
    return `Dans la durée : Année ${derniere.annee} ~${fmt(Math.round(derniere.p50_kwh as number))} kWh/an (projection de la simulation, dégradation de la fiche du module).`;
  }
  return /fiche du module ne porte pas sa dégradation/i.test(d.motif_omission ?? '') ? phraseSansDegradation(d.horizon_annees) : DUREE_NON_PROJETEE;
}
export const DUREE_NON_LUE = 'Dans la durée : non estimée dans l’atelier.';
export const DUREE_NON_PROJETEE = 'Dans la durée : non estimée — la simulation ne l’a pas projetée.';

/** La bande « Année 1 → Année N ». `an25` nul = l'année N est dite sans montant (jamais un montant inventé). */
export function texteBande(p: { degPct: number; annualKwh: number; kwhFin: number; annees: number; factureInconnue: boolean; an1: number; an25: number | null }): string {
  const { factureInconnue: fi } = p;
  return (
    `Dans la durée (dégradation ~${p.degPct.toLocaleString('fr-FR')} %/an) : ` +
    `Année 1 ~${fmt(Math.round(p.annualKwh))} kWh/an${fi ? '' : ` (${fmtMad(p.an1)}/an)`} → ` +
    `Année ${p.annees} ~${fmt(Math.round(p.kwhFin))} kWh/an${fi ? '.' : p.an25 == null ? '.' : ` (${fmtMad(p.an25)}/an). Économies toujours plafonnées à votre facture.`}`
  );
}

/** T4-X8-012 (une cible) — LA cible de l'atelier ERP : celle que le serveur sert pour CE calepinage (`design-context` → `cible`,
 *  projetée par l'ERP en `hydrate.devis.cible` + `origineCible` + `libelleOrigineCible`), comptée dans le module POSÉ (la table
 *  servie `panneaux_selon_watt`, comme la carte « Couvrir la facture » ; repli : le compte de la conception si le module posé a sa
 *  puissance). `origine` = les MOTS de la carte « Cible — panneaux » (« Source de la cible » : Factures du lead, Devis lié…).
 *  `null` : aucune cible servie, ou aucun compte servi pour ce module, ou site public — les phrases gardent alors leur texte
 *  d'avant ; le nombre choisi s'appelle « Panneaux à poser » (D-ACAL-155), jamais « cible » quand une cible est servie. */
export interface CibleAtelier { panneaux: number; origine: string }
export function cibleDeLAtelier(ctx: { opts?: { chiffrage?: unknown; hydrate?: { devis?: object | null } | null } | null }, watt: number | null | undefined): CibleAtelier | null {
  if (ctx.opts?.chiffrage === undefined) return null;
  const p = ctx.opts?.hydrate?.devis as { origineCible?: unknown; libelleOrigineCible?: unknown; cible?: { panneaux?: unknown; panel_watt?: unknown } | null } | null | undefined;
  const origine = typeof p?.libelleOrigineCible === 'string' ? p.libelleOrigineCible.trim() : '';
  if (!origine || typeof p?.origineCible !== 'string') return null;
  const conception = Number(p.cible?.panneaux);
  const wattConception = Number(p.cible?.panel_watt);
  const memeModule = !(wattConception > 0) || !(Number(watt) > 0) || Math.abs(Number(watt) - wattConception) < 0.5;
  const panneaux = besoinDeLaFacture(ctx.opts, watt) ?? (conception > 0 && memeModule ? conception : null);
  return panneaux ? { panneaux, origine } : null;
}

/** La puissance (Wc) du module posé sur le pan actif — le même résolveur que la pastille du panneau de pose (`layoutEditor`) ;
 *  `null` quand le module désigné est refusé. Sert à compter LA cible dans ce module. */
export function wattDuPanActif(ctx: { opts?: { modulesDisponibles?: unknown } | null; modulesDuDocument?: Array<Record<string, unknown>>; documentRelu?: { panelWatt?: unknown } | null; activeArea?: () => Parameters<typeof panneauDuPan>[1] }): number | null {
  const m = panneauDuPan(ctx, ctx.activeArea?.());
  return estRefus(m) ? null : m.pmaxWc;
}

/** L'écart entre ce qui est posé et LA cible, avec les deux nombres déjà à l'écran (jamais un troisième). */
const ecartALaCible = (placed: number, cible: number): string =>
  placed === cible ? '' : ` · ${fmt(Math.abs(placed - cible))} de ${placed > cible ? 'plus' : 'moins'} que la cible`;

/** ACAL2164 — accord au singulier : « 1 panneau », « 4 panneaux ». */
export const motPanneaux = (n: number): string => (n === 1 ? 'panneau' : 'panneaux');
/** ACAL2164 — l'accord de « posé(s) » dans les notes de la pose. */
export const motPoses = (n: number): string => (n > 1 ? 'posés' : 'posé');

/** ACAL2164 — « 1 posé », « 4 posés » : accord au singulier à la source. */
const comptePoses = (n: number): string => `${fmt(n)} ${n === 1 ? 'posé' : 'posés'}`;

/** P102-07 — la cible est celle du DOSSIER : à plusieurs pans, c'est leur total qui lui fait face, et le nombre du pan ouvert est dit à côté. */
export const posesDuDossier = (surCePan: number, autres: number): string =>
  autres > 0 ? `${comptePoses(surCePan + autres)} en tout (${fmt(surCePan)} sur ce pan)` : comptePoses(surCePan);

/** « seuls N tiennent » dit un manque : faux quand ce que le toit tient atteint LA cible servie — la phrase dit alors seulement
 *  que le toit n'en tient pas davantage (le nombre à poser demandé en voulait plus). Sans cible servie : la phrase d'avant. */
export const phraseTiennent = (placed: number, cible: CibleAtelier | null): string =>
  cible && placed >= cible.panneaux ? 'le toit n’en tient pas davantage' : placed === 1 ? 'seul 1 tient' : `seuls ${fmt(placed)} tiennent`; // accord au singulier à la source

/** R2-13/22/23 — « N posés / M cible » (atelier ERP) et, pour un devis LIÉ au compte connu, « · K au devis ». Site public : « au devis ».
 *  T4-X8-012 (une cible) — avec une cible SERVIE (`cible`), M est LA cible suivie de sa source (mots de la carte) et de l'écart :
 *  « 16 posés / 7 cible (Factures du lead) · 9 de plus que la cible ». Sans cible servie : M = le nombre à poser, comme avant. */
export function texteSurDevis(placed: number, besoin: number, erp: boolean, devisLie: boolean, duDevis: number | null | undefined, qui = '', cible: CibleAtelier | null = null, saisi = false, autres = 0): string {
  if (!erp) return `${comptePoses(placed)} / ${fmt(besoin)} au devis`;
  // ACAL1665 — « le plus de panneaux » (le plafond 400) n'est pas une cible : dit en mots, jamais « / 400 cible ».
  // Besoin 2 (lot 69) — un nombre TAPÉ (ou réglé par + / −) qui n'est pas la cible servie : la note suit le champ et dit son origine, puis rappelle la cible.
  if (cible && saisi && besoin !== cible.panneaux && !estLePlus(besoin)) { const b = `${comptePoses(placed)} / ${fmt(besoin)} ${besoin === 1 ? 'saisi' : 'saisis'} à la main · cible ${fmt(cible.panneaux)} (${cible.origine})`; return devisLie && typeof duDevis === 'number' && duDevis > 0 ? `${b} · ${fmt(duDevis)} au devis${qui}` : b; }
  const base = cible ? `${posesDuDossier(placed, autres)} / ${fmt(cible.panneaux)} cible (${cible.origine})${ecartALaCible(placed + autres, cible.panneaux)}` : estLePlus(besoin) ? `${comptePoses(placed)} — le plus possible` : `${comptePoses(placed)} / ${fmt(besoin)} à poser`; // repli : le « Panneaux à poser » du pan, pas LA cible servie
  return devisLie && typeof duDevis === 'number' && duDevis > 0 ? `${base} · ${fmt(duDevis)} au devis${qui}` : base;
}

/** ACAL1951 — QUEL devis et QUELLE option : « DEV-202611-0022 (option avec batterie) », précédé d'une espace, lu du payload
 *  de boot (`referenceDevis` = devis lié, `optionCible` = `cible.option` servie). Rien d'inventé : chaque morceau manquant
 *  (cible estimée sans option, devis sans référence) est omis. */
export function quiDuDevis(opts: { hydrate?: { devis?: object | null } | null } | null | undefined): string {
  const p = opts?.hydrate?.devis as Record<string, unknown> | null | undefined;
  const reference = typeof p?.referenceDevis === 'string' ? p.referenceDevis.trim() : '';
  const option = p?.optionCible === 'avec' ? 'avec batterie' : p?.optionCible === 'sans' ? 'sans batterie' : '';
  return `${reference ? ` ${reference}` : ''}${option ? ` (option ${option})` : ''}`;
}

/** ACAL1951 — la suite « · 7 au devis DEV-… (option avec batterie) » d'une note de pose : seulement dans l'atelier ERP, pour un
 *  devis LIÉ et VENDU au compte positif (mêmes conditions que `texteSurDevis`) ; chaîne vide sinon. */
export function suiteAuDevis(ctx: { opts?: { chiffrage?: unknown; devisLie?: boolean; hydrate?: { devis?: object | null } | null }; cibleVendue?: boolean; panneauxDevis?: number | null }): string {
  const n = ctx.panneauxDevis;
  return ctx.opts?.chiffrage !== undefined && ctx.opts.devisLie && ctx.cibleVendue && typeof n === 'number' && n > 0 ? ` · ${fmt(n)} au devis${quiDuDevis(ctx.opts)}` : '';
}

/** R2-13 — le compte de panneaux du devis relu avec le contexte : un nombre strictement positif, sinon `null` (aucun compte). */
export const compteDevis = (v: unknown): number | null => (typeof v === 'number' && v > 0 ? v : null);

/** R2-16 — le texte de la bande « Année 1 → Année N » d'une carte. ERP : UNE économie (la servie, sinon l'estimation prudente) ;
 *  l'année N ne recopie jamais un montant calculé sur une autre base que le servi. Site public : fourchette d'avant. */
export function peindreBande(band: HTMLElement | null, d: CardData, cible: number, erp: boolean, chiffrage: ChiffrageAtelier | null | undefined, factureInconnue: boolean, kwc: number | null = d.kwc, part: number | null = null): void {
  if (band) band.textContent = texteBandeCarte(d, cible, erp, chiffrage, factureInconnue, kwc, part);
}

/** Lot 11 (production) — `part` : la part raccordée du pan (`chiffresVariante.ts::partRaccordeeDuPan`) ; la production servie
 *  (calculée au kWc de TOUS les posés) est ramenée aux raccordés, et l'économie servie (non proportionnelle) n'est plus dite. */
function texteBandeCarte(d: CardData, cible: number, erp: boolean, chiffrage: ChiffrageAtelier | null | undefined, factureInconnue: boolean, kwc: number | null, part: number | null = null): string {
  if (!(d.annualKwh > 0)) return '';
  if (erp && estPompage(chiffrage)) return ''; // ACAL1268 — la bande « Année 1 ~… kWh/an » n'a pas lieu d'être
  if (erp) {
    // ACAL2022 — l'ERP ne montre que le SERVI à kWc égal, jamais l'estimation du navigateur ; pendant le dessin : « au prochain enregistrement ».
    const servieProd = productionServie(chiffrage, kwc); // ACAL1418 — l'Année 1 lit la production de la carte
    // T4-X2-006 (rejeu R5B) — une simulation À JOUR existe : l'Année 1 la lit (même chiffre que le Total), au lieu de dire
    // « au prochain enregistrement » alors que la conception est enregistrée et simulée. Sinon la raison vraie.
    if (servieProd == null) {
      const p50 = p50ADate(chiffrage, kwc);
      if (p50 != null) return `Année 1 ~${fmt(Math.round(p50))} kWh/an (simulation). ${phraseDansLaDuree(chiffrage)}`;
      return `Année 1 : ${raisonSansValeur(chiffrage, kwc, 'production')}. ${DUREE_NON_LUE}`;
    }
    const partielle = part != null && part < 1; // lot 11 — des panneaux posés ne sont raccordés à aucune chaîne
    const servie = partielle ? null : serviNb(chiffrage?.economie_annee1_mad);
    // ACAL1612 — l'ERP n'invente aucun taux : la durée est celle que la simulation a servie, sinon il dit pourquoi il se tait.
    // Lot 69 (ACAL853) — production du rapport (P50) : « (simulation) », jamais l'économie d'une autre production à côté.
    const suite = productionDeLaSimulation(chiffrage) ? ' (simulation)' : factureInconnue || servie == null ? '' : ` (${fmtMad(servie)}/an)`;
    return `Année 1 ~${fmt(Math.round(servieProd * (part ?? 1)))} kWh/an${suite}. ${phraseDansLaDuree(chiffrage)}`;
  }
  const prod = d.annualKwh;
  const fac25 = degradationFactor(LIFETIME_YEARS);
  const sav25 = cible > 0 ? annualSavingsMad(prod * fac25, cible) : { low: d.savingsLow * fac25, high: d.savingsHigh * fac25 };
  return texteBande({
    degPct: Math.round(ANNUAL_DEGRADATION * 1000) / 10, annualKwh: prod, kwhFin: prod * fac25, annees: LIFETIME_YEARS, factureInconnue,
    an1: d.savingsHigh, an25: sav25.high,
  });
}

/** R2-17 — la production SERVIE (celle du PDF), seulement à kWc égal : sinon `null` (l'estimation du navigateur reste). */
export function productionServie(chiffrage: ChiffrageAtelier | null | undefined, kwc: number | null): number | null {
  const prod = serviNb(chiffrage?.production_annuelle_kwh);
  return prod != null && memeTaille(serviNb(chiffrage?.kwc), kwc) ? prod : null;
}

/** Le kWc qui porte la production d'un plan dessiné : `placed` modules à la puissance du module CHOISI du pan (celle du kWc
 *  affiché). Sans choix : celle du pavage. Une ligne du tableau est pavée à 720 W, quel que soit le module posé. */
export function kwcPose(grid: { count: number; kwc: number }, placed: number, module: ModuleDocument | null): number {
  return (module ? kwcDuPan(placed, module) : null) ?? (grid.count > 0 ? (grid.kwc * placed) / grid.count : 0);
}

/** L'hôte vient de pousser le chiffrage : l'instantané du pan actif (celui que le document écrit) prend les chiffres de la
 *  pose qu'il décrit DÉJÀ (même nombre, même kWc), sans attendre le geste suivant. Jamais de résultat créé. */
export function rafraichirResultatActif<R extends { panels: number; kwc: number }>(a: { result?: R | null } | undefined, vivant: () => R | null | undefined): void {
  const r = a?.result ? vivant() : null;
  if (a?.result && r && r.panels === a.result.panels && Math.abs(r.kwc - a.result.kwc) < 1e-6) a.result = r;
}

/** Une ligne de « Comparer les poses » annonce la production que sa pose recevra (carte, document) : le balayage la rend
 *  sans écrêtage d'onduleur ni ombrage. Couverture et économies suivent ; `derate` = `facteurDerateAnnuel`. */
export function chiffresDeLaLigne<R extends { family: Parameters<typeof effectiveDcAcRatio>[0]; annualKwh: number; pctOfTarget: number; savingsLow: number; savingsHigh: number }>(r: R, derate: number, target: number): R {
  const kwh = clipDcAcKwh(r.annualKwh, effectiveDcAcRatio(r.family)) * derate;
  const eco = annualSavingsMad(kwh, target);
  return { ...r, annualKwh: kwh, pctOfTarget: target > 0 ? (kwh / target) * 100 : 0, savingsLow: eco.low, savingsHigh: eco.high };
}

/** Une carte de variante (mêmes axes qu'une ligne, au nombre `count`) annonce la production de sa ligne corrigée de même. */
export function varianteAuChiffreDeLaPose<C extends { annualKwh: number; row: Parameters<typeof chiffresDeLaLigne>[0] }>(c: C, derate: number): C {
  const brut = c.row.annualKwh;
  return brut > 0 ? { ...c, annualKwh: (c.annualKwh * chiffresDeLaLigne(c.row, derate, 0).annualKwh) / brut } : c;
}

/** La ligne de « Comparer les poses » choisie (toujours identifiée par son `rowId`), sinon `null` : aucune ligne choisie. */
const ligneChoisie = (ctx: Pick<Ctx, 'configAffichee'>) => (ctx.configAffichee?.rowId != null ? ctx.configAffichee : null);

/** LA pose à l'écran d'un toit plat, quand une ligne de « Comparer les poses » est choisie : son plan et les chiffres peints
 *  sur sa carte (calculés pour elle). `null` sinon : le gagnant de l'optimiseur est la pose dessinée. Carte, Total, fenêtre de
 *  production et document la lisent TOUS ici, jamais le gagnant à côté d'un autre dessin. */
export function ligneALecran(ctx: Pick<Ctx, 'roofType' | 'configAffichee' | 'carteAffichee'>) {
  const l = ctx.roofType === 'pitched' ? null : ligneChoisie(ctx), c = ctx.carteAffichee;
  return l && c ? { family: l.family, tiltDeg: l.tiltDeg, azimuthDeg: l.azimuthDeg, placedCount: c.count, kwc: c.kwc, annualKwh: c.annualKwh, savingsLow: c.savingsLow, savingsHigh: c.savingsHigh } : null;
}

/** Le PLAN dessiné d'un toit plat (lisible avant que la carte soit repeinte) : la ligne choisie, sinon le gagnant. */
export function planALecran(ctx: Pick<Ctx, 'configAffichee' | 'liveResult'>): { family: string; tiltDeg: number; azimuthDeg: number } | null {
  const l = ligneChoisie(ctx), w = ctx.liveResult?.winner;
  if (l) return l;
  if (!w) return null;
  return { family: w.family, tiltDeg: w.tiltDeg, azimuthDeg: w.family === 'eastwest' ? w.azimuthDeg ?? 90 : w.orientation === 'aligned' ? w.azimuthDeg ?? 180 : 180 };
}

/** Lot 64 (ACAL547) — la pose à l'écran : famille, inclinaison, azimut (le nombre est déjà dans le kWc) ; deux poses qui ne
 *  diffèrent que par l'azimut ne partagent pas un chiffre. */
export const signatureDePose = (p: { family: string; tiltDeg: number; azimuthDeg: number } | null | undefined): string | null =>
  (p ? `${p.family}|${Math.round(p.tiltDeg)}|${Math.round(p.azimuthDeg)}` : null);

const POSE_NON_SIMULEE = 'pose_non_simulee';
/** P08-1 — le verdict posé sur le bloc jugé par `chiffrageDeLaPose` ; absent quand la production est celle de la pose. */
export const poseNonSimuleeDe = (chiffrage: unknown): PoseNonSimulee | undefined =>
  (chiffrage as { poseNonSimulee?: PoseNonSimulee } | null | undefined)?.poseNonSimulee;

/** P08-1 — un plan POSÉ à l'écran (azimut boussole, 180 = sud ; `estOuest` : famille Est-Ouest). */
export interface PlanDePose { azimutDeg: number; inclinaisonDeg: number; estOuest?: boolean }
/** P08-1 — le verdict de la fonction UNIQUE de l'ERP (`frontend/.../productionDeLaPose.js`), injectée par la page hôte : `null`
 *  quand la production servie est bien celle de la pose, sinon les phrases à dire à sa place. */
export interface PoseNonSimulee { pose: string; phrase: string; phraseEconomie: string }
export type JugeDeLaPose = (q: { chiffrage: ChiffrageAtelier; plans: PlanDePose[] }) => PoseNonSimulee | null;

/** P08-1 — les plans POSÉS du dossier, zone par zone : la zone active à l'écran, les autres telles qu'elles ont été gardées
 *  (document relu, sinon dernier rendu). Un pan existant (déjà construit) n'est pas la pose à estimer. */
export function plansPoses(ctx: Pick<Ctx, 'areas' | 'activeAreaId' | 'closed' | 'roofType' | 'pitchDeg' | 'facingAzimuthDeg' | 'liveResult' | 'configAffichee'>): PlanDePose[] {
  const plans: PlanDePose[] = [];
  const poser = (famille: string, inclinaisonDeg: number, azimutDeg: number) => {
    if (famille !== 'eastwest') plans.push({ azimutDeg, inclinaisonDeg });
    else for (const a of [90, 270]) plans.push({ azimutDeg: a, inclinaisonDeg, estOuest: true });
  };
  for (const a of ctx.areas) {
    if (a.id === ctx.activeAreaId) {
      if (!ctx.closed) continue;
      const p = planALecran(ctx);
      if (ctx.roofType === 'pitched') poser('south', ctx.pitchDeg, ctx.facingAzimuthDeg);
      else if (p && (ligneChoisie(ctx) || (ctx.liveResult?.winner.placedCount ?? 0) > 0)) {
        if (p.family !== 'eastwest') poser(p.family, p.tiltDeg, p.azimuthDeg);
        else for (const a of [p.azimuthDeg, (p.azimuthDeg + 180) % 360]) plans.push({ azimutDeg: a, inclinaisonDeg: p.tiltDeg, estOuest: true });
      }
      continue;
    }
    if (a.existant) continue;
    const g = a.geometrieEnregistree, r = a.renderPlan;
    if (g && g.count > 0) poser(g.family, g.tiltDeg, g.azimuthDeg);
    else if (r && r.count >= 1) poser(r.family, r.tiltDeg, r.flush ? a.facingAzimuthDeg : r.pack.azimuthDeg);
  }
  return plans;
}

/** Lot 64 (ACAL547) — le bloc servi est calculé pour UNE pose, celle qui était à l'écran quand il est arrivé (boot ou relecture
 *  après « Enregistrer ») ; il ne nomme ni son inclinaison ni son orientation, seulement son kWc. À kWc égal, une AUTRE pose
 *  (inclinaison ou orientation changée, une carte de variante cliquée) ne reprend jamais ses chiffres : le kWc reste, production,
 *  économie, parts et simulation sont retirées et chaque case dit « au prochain enregistrement ». Rien n'est recalculé ici.
 *  `e.pose` : la pose du bloc (`adopter` : un bloc relu vient d'arriver) ; hors ligne, les valeurs gardées restent (ACAL2029).
 *  P08-1 — adopter la pose ne suffit pas quand la production servie n'est pas calculée pour elle (`juger`) : enregistrer n'y
 *  changera rien, la case le dit au lieu de promettre « au prochain enregistrement ». */
export function chiffrageDeLaPose(e: { brut?: ChiffrageAtelier | null; pose?: string | null; horsLigne: string }, pose: string | null, adopter: boolean, juger?: (brut: ChiffrageAtelier) => PoseNonSimulee | null): ChiffrageAtelier | null | undefined {
  if (adopter || e.pose == null) e.pose = pose;
  if (!e.brut) return e.brut;
  const autre = pose != null && !e.horsLigne && pose !== e.pose;
  const non = juger?.(e.brut) ?? null;
  if (non) {
    const retire = { valeur: null, etat: POSE_NON_SIMULEE };
    return { ...e.brut, production_annuelle_kwh: retire, economie_annee1_mad: retire, couverture_pct: retire, autoconsommation_pct: retire,
      poseNonSimulee: non, ...(autre ? { simulation: null } : {}) } as ChiffrageAtelier;
  }
  if (!autre) return e.brut;
  const retire = { valeur: null, etat: 'autre_pose' };
  return { ...e.brut, production_annuelle_kwh: retire, economie_annee1_mad: retire, couverture_pct: retire, autoconsommation_pct: retire, simulation: null } as ChiffrageAtelier;
}

/** Lot 69 (reprise) — la pose pour laquelle le bloc a été CALCULÉ, quand la page hôte la dit (`poses_du_document`, les pans du
 *  document enregistré : `productionDeLaPose.js::chiffrageDuContexte`), et celle des MÊMES pans à l'écran. Un bloc qui la porte
 *  n'est jamais rattaché à la pose affichée à son arrivée. `null` (bloc sans elle, ou calculé pour son `plan_conception`, que
 *  `juger` lit) : la règle d'au-dessus. Est-Ouest : une tente à 90° est la même qu'à 270°. */
function posesDuBloc(ctx: Parameters<typeof plansPoses>[0], brut: ChiffrageAtelier | null | undefined): { bloc: string; ecran: string } | null {
  const b = brut as { plan_conception?: unknown; poses_du_document?: Array<{ id: string; family: string; tiltDeg: number; azimuthDeg: number }> } | null | undefined;
  if (!b?.poses_du_document || b.plan_conception) return null;
  const dire = (p: Parameters<typeof signatureDePose>[0]) => signatureDePose(p?.family === 'eastwest' ? { ...p, azimuthDeg: ((p.azimuthDeg % 180) + 180) % 180 } : p);
  const aLEcran = (d: NonNullable<typeof b.poses_du_document>[number]) => {
    const a = ctx.areas.find((z) => z.id === d.id), r = a?.renderPlan;
    if (!a) return null;
    if (a.id === ctx.activeAreaId) return ctx.closed ? planALecran(ctx) ?? d : d;
    return a.geometrieEnregistree ?? (r ? { family: r.family, tiltDeg: r.tiltDeg, azimuthDeg: r.flush ? a.facingAzimuthDeg : r.pack.azimuthDeg } : d);
  };
  return { bloc: b.poses_du_document.map(dire).join(), ecran: b.poses_du_document.map((d) => dire(aLEcran(d))).join() };
}

/** P08-1 — le bloc servi relu pour LA pose à l'écran (toutes les zones), jugée par la fonction de la page hôte ; le Total
 *  (zones.ts) le relit dans `ctx.opts`. `e` : l'état des économies que l'optimiseur tient pour ce `ctx`. */
export function rejugerChiffrage(ctx: Parameters<typeof plansPoses>[0] & Pick<Ctx, 'opts'>, e: Parameters<typeof chiffrageDeLaPose>[0] & { chiffrage?: ChiffrageAtelier | null }, adopter: boolean): void {
  const juger = ctx.opts?.jugerLaPose;
  const dit = ctx.roofType === 'pitched' ? null : posesDuBloc(ctx, e.brut);
  // Un bloc qui dit sa pose est comparé à l'écran, y compris gardé (hors ligne, relecture échouée) : jamais sous une autre pose.
  e.chiffrage = chiffrageDeLaPose(dit ? { brut: e.brut, pose: dit.bloc, horsLigne: '' } : e, ctx.roofType === 'pitched' ? null : dit?.ecran ?? signatureDePose(planALecran(ctx)), adopter && !dit, juger && ((c) => juger({ chiffrage: c, plans: plansPoses(ctx) })));
  if (ctx.opts) ctx.opts.chiffrage = e.chiffrage;
}

/** ACAL1418 — le Total « Production estimée » : la production SERVIE à kWc égal (comme la carte), sinon l'estimation du
 *  navigateur, DITE « estimation » dans l'ERP. Site public (`erp` faux) : le texte d'avant. */
export function texteTotalProduction(annualKwh: number, kwc: number | null, erp: boolean, chiffrage: ChiffrageAtelier | null | undefined, part: number | null = null): string {
  if (!erp) return annualKwh > 0 ? `${fmt(Math.round(annualKwh))} kWh/an` : '—';
  if (estPompage(chiffrage)) return '—'; // ACAL1268
  const brute = productionServie(chiffrage, kwc); // lot 11 — servie au kWc de TOUS les posés : ramenée à la part raccordée
  const servie = brute == null ? null : brute * (part ?? 1);
  // Lot 69 (ACAL853) — le mot de la source ; le P50 servi n'est jamais comparé à lui-même (« écart + 0 % »).
  if (servie != null) return `${texteProductionServie(servie, chiffrage)}${productionDeLaSimulation(chiffrage) ? '' : texteSimulation(servie, chiffrage, kwc)}`;
  return annualKwh > 0 ? productionSansServie(chiffrage, kwc) : '—';
}

/** Le Total « Production estimée » est en grande police : seul le chiffre (avec son unité « kWh/an ») y reste ; le reste de la
 *  phrase (« · simulation », « production au prochain enregistrement »…) passe en petit, dans le MÊME élément — le texte lu
 *  par les lecteurs d'écran est mot pour mot la phrase de `texteTotalProduction` (le tiret d'une phrase sans chiffre leur est
 *  caché). « — » seul reste tel quel. */
export function peindreTotalProduction(el: HTMLElement, texte: string): void {
  const m = /^(.*?kWh\/an)([\s\S]*)$/.exec(texte);
  // lot 64 (ACAL547) — une phrase sans chiffre : un tiret à la taille du chiffre, la phrase dessous. Rejeu b — le tiret est un
  // TEXTE du DOM : une classe utilitaire écrite ici (`before:content-[…]`) n'est pas générée par le build de l'ERP.
  const [gros, petit] = m ? [m[1], m[2]] : texte === '—' ? [texte, ''] : ['—', texte];
  el.textContent = '';
  const doc = el.ownerDocument;
  for (const [t, classe] of [[gros, ''], [petit, 'block text-xs font-normal leading-snug opacity-80']] as const) {
    if (!t) continue;
    const span = doc.createElement('span');
    span.textContent = t;
    if (classe) span.className = classe;
    if (t === '—' && petit) span.setAttribute('aria-hidden', 'true');
    el.appendChild(span);
  }
}

/** ACAL2022 (T4-X2-006) — LA phrase d'une production que la conception servie ne donne pas (à kWc égal) : la simulation À JOUR
 *  si elle existe (« 5 131 kWh/an · simulation », l'estimation de l'atelier n'est plus montrée à côté), sinon la raison vraie.
 *  Lue par le Total ET par la case « Production » de la recommandation : un seul chiffre par valeur. */
export function productionSansServie(chiffrage: ChiffrageAtelier | null | undefined, kwc: number | null): string {
  const p50 = p50ADate(chiffrage, kwc);
  return p50 != null ? `${fmt(Math.round(p50))} kWh/an · simulation` : raisonSansValeur(chiffrage, kwc, 'production');
}

/** Le P50 de la simulation À JOUR (`chiffrage.simulation`, fourni par la page hôte), sinon `null`. Lot 25 — le P50 est celui
 *  d'une pose d'une puissance : quand la simulation dit la sienne (`simulation.kwc`) ET que l'appelant dit celle qu'il affiche
 *  (`kwc`), les deux sont la même puissance (`memeTaille`), sinon `null` (jamais 17 971 kWh à côté de 19,17 kWc pour une pose
 *  de 11,36 kWc) : l'écran retombe sur ce qu'il dit quand la simulation n'est pas à jour. Une puissance inconnue d'un côté
 *  (page publique : aucune simulation) ne change rien. */
export function p50ADate(chiffrage: ChiffrageAtelier | null | undefined, kwc: number | null = null): number | null {
  const sim = (chiffrage as { simulation?: { p50_kwh?: number | null; a_jour?: boolean; kwc?: number | null } | null } | null | undefined)?.simulation;
  if (tailleDifferente(sim?.kwc, kwc)) return null;
  return sim?.a_jour === true && typeof sim.p50_kwh === 'number' && sim.p50_kwh > 0 ? sim.p50_kwh : null;
}

/** ACAL2034 — le taux d'ombres proches SERVI par la simulation À JOUR (`chiffrage.simulation.ombres_proches_pct`, relayé par la
 *  page hôte : le « Ombres proches : 4,7 % » de l'étape Résultats), seulement à côté de la pose simulée (`kwc` connu des DEUX
 *  côtés et égal : ce taux est celui de toute la pose) ; sinon `null` et l'atelier dit son estimation, comme telle. */
export function ombreServie(chiffrage: ChiffrageAtelier | null | undefined, kwc: number | null): number | null {
  const sim = (chiffrage as { simulation?: { a_jour?: boolean; kwc?: number | null; ombres_proches_pct?: unknown } | null } | null | undefined)?.simulation;
  const pct = sim?.ombres_proches_pct;
  return sim?.a_jour === true && typeof pct === 'number' && Number.isFinite(pct) && pct >= 0 && memeTaille(sim.kwc, kwc) ? pct : null;
}

/** Lot 69 (D-ACAL-310) — la part « De la consommation » (en %), dans L'ORDRE de la vue client
 *  (`vueClient.helpers.js::partDeLaConsommation`, appliqué par la page hôte) : d'abord la part SERVIE par la simulation à jour
 *  (`simulation.taux_couverture`, celle des Résultats), à côté de la pose simulée ; sinon la part de la conception
 *  (`couverture_pct`, à kWc égal) seulement si la règle l'a dite (`simulation.conception_dite` : même grandeur) ; sinon `null`
 *  (« — ») — `resultat/` sans réponse (aucune clé `simulation`), simulation périmée, devis avec batterie, autre pose. */
export function couvertureServie(chiffrage: ChiffrageAtelier | null | undefined, kwc: number | null): number | null {
  const sim = chiffrage?.simulation;
  const taux = sim?.taux_couverture;
  if (sim?.a_jour === true && typeof taux === 'number' && Number.isFinite(taux) && taux >= 0) return memeTaille(sim.kwc, kwc) ? taux * 100 : null;
  if (sim?.conception_dite !== true) return null;
  const pct = serviNb(chiffrage?.couverture_pct);
  return pct != null && memeTaille(serviNb(chiffrage?.kwc), kwc) ? pct : null;
}

/** Lot 69 (D-ACAL-310) — la consommation SERVIE par la simulation à jour (`simulation.consommation_kwh`, le dénominateur de sa
 *  part), à côté de la pose simulée seulement ; sinon `null` : aucune phrase de surplus sur une cible du navigateur. */
export function consommationServie(chiffrage: ChiffrageAtelier | null | undefined, kwc: number | null): number | null {
  const sim = chiffrage?.simulation;
  const c = sim?.consommation_kwh;
  return sim?.a_jour === true && typeof c === 'number' && Number.isFinite(c) && c > 0 && memeTaille(sim.kwc, kwc) ? c : null;
}

/** ACAL2022 / T4-X9-003 — l'économie SERVIE, seulement au kWc de la conception — la carte ET le Total (avant, sans `kwc`,
 *  le Total la montrait sans contrôle, à côté d'une pose d'une autre taille). */
export function economieServie(chiffrage: ChiffrageAtelier | null | undefined, kwc?: number | null): number | null {
  const eco = serviNb(chiffrage?.economie_annee1_mad);
  return eco != null && memeTaille(serviNb(chiffrage?.kwc), kwc) ? eco : null;
}

/** MAJEUR1 — la phrase « batterie non livrable : raison » de la conception servie, à SA taille seulement ; sinon ''. */
export function phraseBatterieNonLivrable(
  opts: { phraseNonLivrable?: (c: ChiffrageAtelier | null) => string | null } | null | undefined,
  chiffrage: ChiffrageAtelier | null | undefined, kwc: number | null | undefined,
): string {
  if (!chiffrage?.livrabilite || !memeTaille(serviNb(chiffrage.kwc), kwc)) return '';
  return opts?.phraseNonLivrable?.(chiffrage) ?? '';
}

/** ACAL2022 — le texte de l'économie de la carte et du Total : site public (`chiffrage` absent) ⇒ l'estimation du
 *  navigateur ; ERP ⇒ la servie (au kWc posé), sinon « au prochain enregistrement » — jamais l'estimation. */
export function texteEconomie(chiffrage: ChiffrageAtelier | null | undefined, kwc: number | null | undefined, estime: string): string {
  if (chiffrage === undefined) return estime;
  const servie = economieServie(chiffrage, kwc);
  return servie != null ? `${fmtMad(servie)}/an` : estime.startsWith('—') ? estime : raisonSansValeur(chiffrage, kwc, 'économie');
}

/** ACAL1612 — le P50 de la simulation À JOUR et l'écart « estimation de l'atelier / P50 » : (estimation − P50) / P50, calculé ICI
 *  seulement, depuis deux valeurs servies (la production de la conception `kwh` et le P50 de `chiffrage.simulation`). Aucun hôte ne
 *  sert un écart prêt : lire `simulation.ecart_pct` (retiré par erreur, ed2a06b99) laissait le texte sans écart. */
function texteSimulation(kwh: number, chiffrage: ChiffrageAtelier | null | undefined, kwc: number | null = null): string {
  const p50 = p50ADate(chiffrage, kwc);
  if (p50 == null || !(kwh > 0)) return '';
  const ecart = Math.round(((kwh - p50) / p50) * 100);
  const base = ` · simulation : ${fmt(Math.round(p50))} kWh/an`;
  // ACAL2150 — un écart arrondi à 0 % ne porte aucune mention (jamais « + 0 % » ni « − 0 % »).
  return ecart === 0 ? base : `${base} (écart ${ecart < 0 ? '−' : '+'} ${fmt(Math.abs(ecart))} %)`;
}

// ═══════════ T4-X8-012 — « LE PLUS DE PANNEAUX » N'EST PAS UN BESOIN DE FACTURE ═══════════
// « Le plus de panneaux » (atelier ERP) pose le PLAFOND du besoin (`optimizer.ts::clampNeeded`, 400) : « tout ce qui tient ».
// Enregistré dans le pan (`neededPanels`), il était relu comme le nombre de panneaux que la FACTURE demande (« PANNEAUX
// NÉCESSAIRES 400 », « 9 posés / 400 cible »). Le champ dit le besoin de la facture, la note dit le choix en mots.

/** Le plafond du besoin (`clampNeeded`) : un besoin qui l'atteint veut dire « le plus de panneaux », jamais « 400 nécessaires ». */
export const LE_PLUS_DE_PANNEAUX = 400;
export const estLePlus = (besoin: number | null | undefined): boolean => typeof besoin === 'number' && besoin >= LE_PLUS_DE_PANNEAUX;
/** L'atelier ERP (`opts.chiffrage` défini) dont le pan actif porte « le plus de panneaux » : aucune couverture ni « besoin (400) »
 *  ne se calcule contre ce plafond. Site public : jamais (texte d'avant). */
export const lePlusErp = (ctx: { opts?: { chiffrage?: unknown } | null; neededPanels: number }): boolean =>
  ctx.opts?.chiffrage !== undefined && estLePlus(ctx.neededPanels);

/** Le besoin de la FACTURE compté dans le module posé (`watt`) : le compte SERVI par `modules-disponibles/`
 *  (`panneaux_selon_watt`, LA règle du moteur `panneaux_pour_la_meme_puissance` — le même chiffre que la carte « Couvrir la
 *  facture »), porté par le payload de boot (`hydrate.devis.panneauxSelonWatt`). `null` quand il n'est pas servi. */
export function besoinDeLaFacture(opts: { hydrate?: { devis?: object | null } | null } | null | undefined, watt: number | null | undefined): number | null {
  const table = (opts?.hydrate?.devis as { panneauxSelonWatt?: Record<string, unknown> } | null | undefined)?.panneauxSelonWatt;
  const n = table && typeof watt === 'number' && watt > 0 ? table[String(watt)] : null;
  return typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : null;
}

/** Le champ « Panneaux à poser » (site public : « Panneaux nécessaires », inchangé) : en ERP sur « le plus de panneaux », le besoin de la facture (« — » s'il n'est pas
 *  servi) et `data-le-plus="1"` (lu par l'étape Panneaux du Guidé, qui garde « Le plus de panneaux » choisi) ; sinon le
 *  besoin tel quel. `data-besoin-facture` garde le chiffre affiché pour le re-poser à la sortie du champ. */
export function peindreChampBesoin(el: HTMLInputElement, besoin: number, erp: boolean, facture: number | null, ecrire: boolean): void {
  const lePlus = erp && estLePlus(besoin);
  el.dataset.lePlus = lePlus ? '1' : '';
  el.dataset.besoinFacture = lePlus && facture ? fmt(facture) : '';
  if (ecrire) el.value = lePlus ? (facture ? fmt(facture) : '—') : besoin > 0 ? fmt(besoin) : '—';
}

/** La note du nombre de panneaux sur « le plus de panneaux » : le choix dit en mots, puis le besoin de la facture s'il est servi.
 *  Lot 59 — `tient` = le compte de la carte « Le plus » (`data-tiennent`) : une pose dessinée plus petite (pose libre rouverte
 *  au plafond) n'est jamais dite « le plus possible » ; la note dit le nombre de la carte, puis la pose telle qu'elle est. */
export function noteLePlus(poses: number, facture: number | null, tient: number | null = null): string {
  const choix = tient != null && poses < tient ? `Le plus de panneaux possible : ${fmt(tient)} ; la pose dessinée : ${fmt(poses)} posés.` : `Vous avez choisi le plus de panneaux possible : ${fmt(poses)} posés.`;
  return `${choix}${facture ? ` Le besoin de la facture : ${fmt(facture)}.` : ''}`;
}

/** Lot 69 — le champ « Panneaux nécessaires » ne remplace jamais une saisie en silence : 0 (ou plus de 400) est dit en clair, sous le champ,
 *  avec ce qui est admis et ce qui reste retenu. `null` : la saisie est admise. `retenu` = le besoin gardé (0 : aucun). */
export function phraseBesoinRefuse(saisi: number, retenu: number): string | null {
  if (!Number.isFinite(saisi) || (saisi >= 1 && saisi <= 400)) return null;
  const reste = retenu > 0 ? `le besoin reste à ${retenu}` : 'aucun besoin n’est fixé pour l’instant'; // le BESOIN, jamais le nombre posé (le toit peut en tenir moins)
  return saisi < 1
    ? `Ce champ attend un nombre de panneaux entre 1 et 400 : « ${saisi} » n’est pas retenu, ${reste}.`
    : `Ce champ attend un nombre de panneaux entre 1 et 400 : « ${saisi} » dépasse le maximum, ${retenu > 0 ? `le besoin est ramené à ${retenu}` : reste}.`;
}
