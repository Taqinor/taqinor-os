/**
 * CALX109 / CALX110 — LE MODULE POSÉ SUR CHAQUE PAN.
 *
 * LE CONSTAT. L'atelier ne connaissait qu'UN module, écrit en dur avec ses cotes
 * (`../../lib/roofPro2.ts`) et propagé partout ; le kWc se calculait `nombre × PANEL2_WATT`,
 * donc deux modèles sur deux pans auraient rendu un kWc faux. Le catalogue de la société
 * existe pourtant côté serveur (`GET calepinages/<pk>/modules-disponibles/`, CALX109) et le
 * document sait déjà porter plusieurs modèles (`modules[]` + `zones[].geometry.moduleId`,
 * contrat CALX82).
 *
 * CE MODULE EST PUR. Aucune dépendance à Three, à MapLibre, au DOM ni au `ctx` : il ne
 * fait que trois choses, chacune testable seule —
 *   1. LIRE la réponse serveur et en tirer le catalogue sélectionnable (CALX109) ;
 *   2. RÉSOUDRE le module d'un pan (le sien, ou le module par défaut de l'atelier, NOMMÉ)
 *      et en tirer les cotes de pavage, ou un REFUS qui nomme le champ manquant ;
 *   3. ÉCRIRE dans le document le catalogue réellement utilisé, le `moduleId` de chaque pan,
 *      le kWc de chaque pan calculé depuis SON module, et le `panelWatt` racine (CALX110).
 *
 * ZÉRO CHIFFRE INVENTÉ (D-CALX 7). Une cote absente de la fiche n'est jamais remplacée par
 * une dimension standard ni par celle du module d'hier : le module est REFUSÉ en nommant le
 * champ, exactement comme la porte d'import refuse un `moduleId` absent du catalogue.
 *
 * CE QUI MANQUE ENCORE, ET QUI N'EST PAS ICI. Le sélecteur VISIBLE (le contrôle DOM que le
 * constructeur crée lui-même, patron `obstaclesUi.ts`) et le pavage 3D par module
 * (`optimizer.ts` / `estimatorBrainV2.ts`) appartiennent à d'autres fichiers — voir les
 * crochets nommés dans le rapport de la lane. Tout ce dont ils ont besoin est ici, pur.
 */
import {
  MODULE_ATELIER_PAR_DEFAUT,
  type Panel2Module,
} from '../../lib/roofPro2';

/** CALX82 — UNE entrée du catalogue `modules[]` du document v2, à l'identique. */
export interface ModuleDocument {
  /** Identifiant STABLE du modèle DANS le document (`produit-<pk>` côté catalogue). */
  id: string;
  /** Fiche `stock.Produit` d'origine, ou `null` pour un modèle saisi à la main. */
  produitId: number | null;
  /** Libellé FRANÇAIS affiché dans le sélecteur. */
  libelle: string;
  /** Cotes hors-tout (mm). `null` = la fiche ne la porte pas — jamais une valeur supposée. */
  longueurMm: number | null;
  largeurMm: number | null;
  epaisseurMm: number | null;
  poidsKg: number | null;
  /** Puissance crête unitaire (Wc). `null` = non renseignée. */
  pmaxWc: number | null;
  /** ACAL721/731 — sous-chaînes de cellules (fiche) ; absent = fiche sans le champ, jamais 1 par défaut. */
  sousChaines?: number;
  /** D'où viennent les valeurs ci-dessus, en clair (obligatoire au schéma). */
  source: string;
}

/** CALX109 — une entrée de la réponse serveur : le module + l'état de SA fiche. */
export interface ModuleDisponible {
  module: ModuleDocument;
  selectionnable: boolean;
  champs_manquants: string[];
  motif: string | null;
}

/** CALX109 — la réponse de `GET calepinages/<pk>/modules-disponibles/`. */
export interface ModulesDisponibles {
  calepinage: number | null;
  modules: ModuleDisponible[];
  champs_requis: string[];
  motif_liste_vide: string | null;
  /** D-ACAL-169 (rejeu 2) — LE module qu'un pan neuf pose d'office, décidé par le serveur (`origine` :
   * `conception`, `defaut` ou `catalogue`), et pourquoi ce n'est pas le panneau par défaut (`explication`). */
  module_de_depart?: { produitId: number | null; origine: string; explication: string | null } | null;
}

/** Le catalogue tel que l'atelier le tient une fois la réponse lue. */
export interface CatalogueModules {
  /** Les modèles que l'on peut réellement poser (fiche complète). */
  choisissables: ModuleDocument[];
  /** Les modèles LISTÉS mais grisés, avec le motif serveur — jamais cachés. */
  grises: ModuleDisponible[];
  /** Pourquoi la liste choisissable est vide, ou `null`. Texte du SERVEUR, jamais inventé. */
  motifListeVide: string | null;
  /** D-ACAL-169 (rejeu 2) — l'`id` du module de départ SERVI (`module_de_depart.produitId`), ou absent. */
  depart?: string | null;
}

/** Un refus NOMMÉ : le champ fautif et le message affiché sous ce champ. */
export interface RefusModule {
  champ: string;
  message: string;
}

/** L'affectation courante : le catalogue + le module choisi pour chaque pan. */
export interface AffectationModules {
  catalogue: readonly ModuleDocument[];
  /** id de pan -> `id` de module. Un pan absent pose le module par défaut de l'atelier. */
  parPan: Readonly<Record<string, string | undefined>>;
  /** ACAL30 — les `id` des modules repris EN LECTURE SEULE du document (`modules[]`) parce
   *  que le catalogue de la société ne les sert plus (produit archivé) : signalés
   *  « produit archivé », jamais proposés au choix. Absent = aucun. */
  archives?: readonly string[];
}

/** ACAL30 — libellé affiché d'un module repris du document hors catalogue. */
export const MENTION_PRODUIT_ARCHIVE = 'produit archivé';

/**
 * ACAL30 — le catalogue EFFECTIF : celui de la société, complété en LECTURE SEULE par les
 * entrées `modules[]` du document qu'il ne contient plus (produit archivé, catalogue
 * illisible). Sans elles, un pan qui désignait ce produit retombait en silence sur le
 * module par défaut 720 Wc (porte ATL-10 : moduleId null, panelWatt 720, kWc 2,16).
 * PURE ; l'ordre du catalogue de la société prime, les entrées reprises viennent après.
 */
export function catalogueAvecModulesDuDocument(
  catalogue: readonly ModuleDocument[],
  modulesDuDocument: readonly unknown[] | null | undefined,
): { catalogue: ModuleDocument[]; archives: string[] } {
  const out = [...catalogue];
  const archives: string[] = [];
  for (const brut of modulesDuDocument ?? []) {
    const module = lireModule(brut);
    if (!module || out.some((m) => m.id === module.id)) continue;
    out.push(module);
    archives.push(module.id);
  }
  return { catalogue: out, archives };
}

/** L'identifiant réservé au module par défaut de l'atelier — jamais celui d'une fiche. */
export const ID_MODULE_PAR_DEFAUT = 'atelier-defaut';

/**
 * CALX109 — LE MODULE PAR DÉFAUT DE L'ATELIER, sous la forme du document.
 *
 * C'est le repli EXPLICITE tant qu'aucun `moduleId` n'est choisi : ses cotes sont celles de
 * `roofPro2.ts` (converties une seule fois, ici, des mètres vers les millimètres du
 * document) et sa `source` le dit en toutes lettres. Aucune marque n'y figure : le libellé
 * décrit le module par ses cotes, qui sont ce qui change le calepinage.
 */
export const MODULE_PAR_DEFAUT_ATELIER: ModuleDocument = {
  id: ID_MODULE_PAR_DEFAUT,
  produitId: null,
  libelle: "Module par défaut de l'atelier (2,384 × 1,303 m, 720 Wc)",
  longueurMm: MODULE_ATELIER_PAR_DEFAUT.longM * 1000,
  largeurMm: MODULE_ATELIER_PAR_DEFAUT.courtM * 1000,
  epaisseurMm: (MODULE_ATELIER_PAR_DEFAUT.epaisM ?? 0) * 1000 || null,
  poidsKg: null,
  pmaxWc: MODULE_ATELIER_PAR_DEFAUT.watt,
  source: "module par défaut de l'atelier",
};

/** Les cotes SANS LESQUELLES on ne sait pas paver, et leur nom français. */
const CHAMPS_DE_PAVAGE: ReadonlyArray<[keyof ModuleDocument, string]> = [
  ['longueurMm', 'la longueur (mm)'],
  ['largeurMm', 'la largeur (mm)'],
  ['pmaxWc', 'la puissance crête (Wc)'],
];

/** `true` si la valeur est un nombre fini strictement positif — sinon NON RENSEIGNÉE. */
function positif(valeur: unknown): valeur is number {
  return typeof valeur === 'number' && Number.isFinite(valeur) && valeur > 0;
}

/** Distingue un refus d'un résultat, sans `instanceof` (tout est du JSON ici). */
export function estRefus(valeur: unknown): valeur is RefusModule {
  return !!valeur && typeof valeur === 'object'
    && typeof (valeur as RefusModule).champ === 'string'
    && typeof (valeur as RefusModule).message === 'string';
}

/** Normalise UNE entrée de catalogue venue du serveur. `null` si elle est inexploitable. */
function lireModule(brut: unknown): ModuleDocument | null {
  if (!brut || typeof brut !== 'object') return null;
  const o = brut as Record<string, unknown>;
  const id = typeof o.id === 'string' ? o.id.trim() : '';
  const libelle = typeof o.libelle === 'string' ? o.libelle.trim() : '';
  const source = typeof o.source === 'string' ? o.source.trim() : '';
  // Les trois champs OBLIGATOIRES du schéma (CALX82). Sans eux l'entrée n'est pas un
  // module du document : on la laisse tomber plutôt que de la compléter.
  if (!id || !libelle || !source) return null;
  const cote = (cle: string): number | null => (positif(o[cle]) ? (o[cle] as number) : null);
  return {
    id,
    produitId: typeof o.produitId === 'number' ? o.produitId : null,
    libelle,
    longueurMm: cote('longueurMm'),
    largeurMm: cote('largeurMm'),
    epaisseurMm: cote('epaisseurMm'),
    poidsKg: cote('poidsKg'),
    pmaxWc: cote('pmaxWc'),
    ...(Number.isInteger(o.sousChaines) && (o.sousChaines as number) >= 1 ? { sousChaines: o.sousChaines as number } : {}),
    source,
  };
}

/**
 * CALX109 — lit la réponse serveur et en tire le catalogue de l'atelier.
 *
 * DÉFENSIF PAR CONSTRUCTION : une réponse absente, tronquée ou mal formée ne jette jamais —
 * elle rend un catalogue vide, et le motif du serveur quand il y en a un. Une fiche grisée
 * reste LISTÉE avec son motif : le commercial doit voir qu'elle existe et pourquoi elle ne
 * se choisit pas.
 */
export function lireModulesDisponibles(reponse: unknown): CatalogueModules {
  const vide: CatalogueModules = { choisissables: [], grises: [], motifListeVide: null };
  if (!reponse || typeof reponse !== 'object') return vide;
  const o = reponse as Partial<ModulesDisponibles>;
  const lignes = Array.isArray(o.modules) ? o.modules : [];
  const choisissables: ModuleDocument[] = [];
  const grises: ModuleDisponible[] = [];
  for (const ligne of lignes) {
    if (!ligne || typeof ligne !== 'object') continue;
    const module = lireModule((ligne as ModuleDisponible).module);
    if (!module) continue;
    const manquants = CHAMPS_DE_PAVAGE.filter(([cle]) => !positif(module[cle])).map(([cle]) => cle);
    // Le serveur tranche ; on ne re-décide pas à sa place — mais une entrée dont une cote
    // de pavage manque n'est JAMAIS choisissable, même si le serveur le prétendait.
    const ok = (ligne as ModuleDisponible).selectionnable !== false && manquants.length === 0;
    if (ok) choisissables.push(module);
    else {
      grises.push({
        module,
        selectionnable: false,
        champs_manquants: Array.isArray((ligne as ModuleDisponible).champs_manquants)
          ? (ligne as ModuleDisponible).champs_manquants
          : (manquants as string[]),
        motif: typeof (ligne as ModuleDisponible).motif === 'string'
          ? (ligne as ModuleDisponible).motif
          : null,
      });
    }
  }
  const servi = o.module_de_depart && typeof o.module_de_depart === 'object' ? o.module_de_depart.produitId : null;
  const depart = choisissables.find((m) => servi != null && m.produitId === servi)?.id ?? null;
  return {
    choisissables,
    grises,
    depart,
    motifListeVide: choisissables.length
      ? null
      : (typeof o.motif_liste_vide === 'string' ? o.motif_liste_vide : null),
  };
}

/** ACAL913 — la mention d'un module posé d'office, jamais confirmé par l'utilisateur. */
export const MENTION_MODULE_DE_DEPART = 'module de départ, à confirmer';

/**
 * ACAL913 — le module de DÉPART d'un pan neuf, `null` sans catalogue (le 720 Wc de l'atelier reste
 * alors NOMMÉ, comme aujourd'hui). D-ACAL-169 (rejeu 2) — le module que le SERVEUR désigne
 * (`depart` : conception du lead, sinon panneau par défaut, sinon le premier) prime : chaque appelant
 * pose le même, qu'il passe une puissance ou non. Sans départ servi : celui du devis quand sa
 * puissance y figure, sinon le premier CHOISISSABLE.
 */
export function moduleDeDepart(catalogue: CatalogueModules, wattDuDevis?: number | null): ModuleDocument | null {
  const servi = catalogue.depart ? catalogue.choisissables.find((m) => m.id === catalogue.depart) : undefined;
  if (servi) return servi;
  const duDevis = wattDuDevis ? catalogue.choisissables.find((m) => m.pmaxWc === wattDuDevis) : undefined;
  return duDevis ?? catalogue.choisissables[0] ?? null;
}

/** L'écart (W) à partir duquel une pose enregistrée n'est pas celle d'une fiche. */
const ECART_WATT = 2.5;

/** LE panneau du dossier : son seul `modules[]`, quel que soit le `panelWatt` de la racine — `null` s'il en porte zéro ou
 *  plusieurs. C'est celui d'une pose NEUVE et du geste « Reposer avec le panneau du dossier ». */
export function moduleUnique(doc: { modules?: unknown } | null | undefined): ModuleDocument | null {
  const m = Array.isArray(doc?.modules) && doc.modules.length === 1 ? doc.modules[0] as Partial<ModuleDocument> : null;
  return m?.id ? m as ModuleDocument : null;
}

/** Le module que le DOCUMENT déclare pour ses pans sans module : son module unique, au watt de son `panelWatt` (lu en
 *  nombre, comme le serveur) — sinon aucun. */
export function moduleDeclare(doc: { modules?: unknown; panelWatt?: unknown } | null | undefined): ModuleDocument | null {
  const m = moduleUnique(doc);
  return m && doc?.panelWatt != null && doc.panelWatt !== '' && Number(m.pmaxWc) === Number(doc.panelWatt) ? m : null;
}

/**
 * La puissance ENREGISTRÉE d'un pan posé dont aucune fiche ne dit le panneau (`kwc / count`), quand ce n'est pas celle du
 * module de l'atelier : regarder ce pan, ou y ajouter un panneau, garde SA puissance. `null` dès que le pan a un module (le
 * sien ou celui que le dossier lui prête) ou que l'utilisateur a choisi le module par défaut (`moduleParDefaut`).
 */
export function wattEnregistreDuPan(
  pan: { moduleId?: string | null; existant?: boolean; geometrieEnregistree?: { moduleId?: unknown; count?: number; kwc?: number } | null } | null | undefined,
  modulesDuDocument: readonly unknown[] | null | undefined,
  panelWatt: unknown,
): number | null {
  const geo = pan?.geometrieEnregistree;
  if (!geo || geo.moduleId || (pan as { moduleParDefaut?: boolean }).moduleParDefaut || moduleIdDuPan(pan, modulesDuDocument, panelWatt)) return null;
  const watt = (Number(geo.kwc) * 1000) / Number(geo.count);
  return Number.isFinite(watt) && watt > 0 && Math.abs(watt - (MODULE_PAR_DEFAUT_ATELIER.pmaxWc as number)) >= ECART_WATT ? watt : null;
}

/** Le panneau d'un pan pour ses chiffres : `moduleEffectifDuPan`, à la puissance ENREGISTRÉE quand aucune fiche ne la dit. */
export function panneauDuPan(
  ctx: { opts?: { modulesDisponibles?: unknown } | null; modulesDuDocument?: readonly unknown[] | null; documentRelu?: { panelWatt?: unknown } | null },
  pan: Parameters<typeof wattEnregistreDuPan>[0],
): ModuleDocument | RefusModule {
  const watt = wattEnregistreDuPan(pan, ctx.modulesDuDocument, ctx.documentRelu?.panelWatt);
  if (watt !== null) return { ...MODULE_PAR_DEFAUT_ATELIER, libelle: `Panneau de ${Math.round(watt)} W`, pmaxWc: watt };
  return moduleEffectifDuPan(lireModulesDisponibles(ctx.opts?.modulesDisponibles).choisissables, ctx.modulesDuDocument,
    moduleIdDuPan(pan, ctx.modulesDuDocument, ctx.documentRelu?.panelWatt));
}

/**
 * Le module d'un pan pour sa PUISSANCE : le sien ; un pan sans `moduleId`, dans un document qui ne déclare qu'UN module,
 * prend celui-là s'il est à la puissance `panelWatt` du document (rien sans `panelWatt`) (la règle du lecteur serveur `core/calepinage/pans_poses.py`). Jamais pour une installation existante.
 * N'écrit rien sur le pan.
 */
export function moduleIdDuPan(
  pan: { moduleId?: string | null; existant?: boolean } | null | undefined,
  modulesDuDocument: readonly unknown[] | null | undefined,
  panelWatt: unknown,
): string | undefined {
  if (pan?.moduleId) return pan.moduleId;
  const seul = pan?.existant ? null : moduleDeclare({ modules: modulesDuDocument, panelWatt });
  return seul && positif(seul.pmaxWc) ? seul.id : undefined;
}

/** ACAL1273 — document relu SANS aucun module : le module de départ sur chaque pan (hors installation
 *  existante), donc écrit au premier enregistrement ; un document qui en désigne un reste tel quel.
 *  Quand le document porte UN module (`moduleUnique`), il vaut pour tout pan non choisi et PAS ENCORE posé. Un pan déjà
 *  posé ne change pas à l'ouverture (son chiffre est peut-être au devis) : un pan posé SANS module reste sans (rien n'est écrit dessus) ; un
 *  `moduleId` enregistré n'est ramené au module déclaré que si son kWc enregistré est déjà celui de ce module ; sinon l'écran le dit et propose de reposer (`avisModuleDesPans`).
 *  Sans module déclaré ni désigné, le module de départ ne va pas non plus à un pan posé à une autre puissance. */
export function poserModuleDeDepart(
  pans: { id: string; moduleId?: string; existant?: boolean; moduleChoisi?: boolean }[],
  zonesDuDocument: readonly { id?: unknown; geometry?: { moduleId?: unknown; count?: unknown } }[] | null | undefined,
  depart: ModuleDocument | null,
  documentRelu?: { modules?: unknown; panelWatt?: unknown } | null,
): void {
  const declare = moduleUnique(documentRelu);
  if (declare && positif(declare.pmaxWc)) {
    const enregistre = new Map((zonesDuDocument ?? []).map((z) => [z.id, z.geometry as { count?: unknown; kwc?: unknown } | undefined]));
    for (const p of pans) {
      const geo = enregistre.get(p.id);
      const n = Number(geo?.count);
      const autrePose = n > 0 && !(Math.abs((Number(geo?.kwc) * 1000) / n - declare.pmaxWc) < 2.5);
      // ACAL31 — un pan posé SANS module reste sans : `moduleIdDuPan` le lit à la fiche du dossier sans rien écrire.
      if (!p.existant && !p.moduleChoisi && !autrePose && !(n > 0 && !p.moduleId)) p.moduleId = declare.id;
    }
    return;
  }
  if ((zonesDuDocument ?? []).some((z) => z?.geometry?.moduleId)) {
    // Lot 73 (e) — un document à UN module : le pan VIDE qui n'en porte pas prend le sien, jamais le 720 W. Un pan déjà posé
    // garde ce qui est enregistré : son kWc (peut-être déjà au devis) ne change pas à l'ouverture.
    const ids = new Set(pans.filter((p) => !p.existant && p.moduleId).map((p) => p.moduleId));
    const dejaPose = new Set((zonesDuDocument ?? []).filter((z) => Number(z?.geometry?.count) > 0).map((z) => z.id));
    if (ids.size === 1) for (const p of pans) if (!p.existant && !p.moduleId && !p.geometrieEnregistree?.panels?.length && !dejaPose.has(p.id)) p.moduleId = [...ids][0];
    return;
  }
  if (!depart) return;
  const enregistre = new Map((zonesDuDocument ?? []).map((z) => [z.id, z.geometry as { count?: unknown; kwc?: unknown } | undefined]));
  for (const p of pans) {
    const geo = enregistre.get(p.id);
    const watt = (Number(geo?.kwc) * 1000) / Number(geo?.count);
    // Sans kWc ni compte enregistrés, rien ne contredit le module de départ.
    const autrePose = Number.isFinite(watt) && watt > 0 && Math.abs(watt - (depart.pmaxWc ?? 0)) >= 2.5;
    if (!p.existant && !autrePose) p.moduleId = depart.id;
  }
}

/**
 * Ce que l'écran doit DIRE des pans DÉJÀ posés, qu'on n'a pas touchés à l'ouverture : un panneau autre que celui que le
 * dossier déclare (`ids` = ceux qu'un geste peut reposer), ou un panneau supposé quand le dossier n'en déclare aucun.
 * La puissance « enregistrée » est celle de la pose (`kwc / count`) ; `panneauDe` rend le panneau à la fiche duquel
 * l'écran AFFICHE le pan, et quand les deux diffèrent l'avis dit les deux. PURE.
 */
export function avisModuleDesPans(
  pans: readonly { id: string; label?: string; moduleId?: string; moduleChoisi?: boolean; existant?: boolean;
    geometrieEnregistree?: { count?: number; kwc?: number } | null }[],
  doc: { modules?: unknown; panelWatt?: unknown; zones?: unknown } | null | undefined,
  panneauDe: (pan: { id: string }) => ModuleDocument,
): { texte: string; ids: string[] } {
  const declare = moduleUnique(doc);
  const lignes: string[] = [];
  const ids: string[] = [];
  const zones = (Array.isArray(doc?.zones) ? doc.zones : []) as { id?: unknown; geometry?: { moduleId?: unknown } }[];
  if (doc) pans.forEach((p, i) => {
    if (p.existant || p.moduleChoisi || !(Number(p.geometrieEnregistree?.count) > 0)) return;
    const kwc = Number(p.geometrieEnregistree?.kwc);
    const watt = kwc > 0 ? Math.round((kwc * 1000) / Number(p.geometrieEnregistree?.count)) : panneauDe(p).pmaxWc ?? 0;
    const nom = p.label || `Pan ${i + 1}`;
    const affiche = panneauDe(p);
    const autre = affiche.id !== ID_MODULE_PAR_DEFAUT && positif(affiche.pmaxWc) && !(Math.abs(watt - (affiche.pmaxWc as number)) < 2.5);
    const dit = `${nom} : enregistré à ${watt} W, affiché selon le panneau du dossier, ${affiche.pmaxWc} W.`;
    if (declare && !(Math.abs(watt - (declare.pmaxWc ?? 0)) < 2.5)) {
      ids.push(p.id);
      lignes.push(autre ? dit : `${nom} est posé en ${watt} W, le dossier déclare ${declare.pmaxWc} W.`);
    } else if (autre) {
      lignes.push(dit);
    } else if (!declare && !(zones.some((z) => z.id === p.id) ? zones.find((z) => z.id === p.id)?.geometry?.moduleId : p.moduleId)) {
      lignes.push(`${nom} : le dossier ne précise pas le panneau, ${watt} W supposé.`);
    }
  });
  if (ids.length) lignes.push('Pour effacer l’écart : « Reposer avec le panneau du dossier ».'); // le geste, nommé
  return { texte: lignes.join(' '), ids };
}

/**
 * CALX109 — les cotes de pavage d'un module, ou un REFUS qui nomme le champ.
 *
 * Le grand côté est la plus grande des deux dimensions : un pavage se raisonne en
 * « le long de la rangée » / « dans le sens de la pente », pas en longueur/largeur de fiche.
 * Une cote manquante ne retombe JAMAIS sur le module d'aujourd'hui.
 */
export function cotesDeModule(module: ModuleDocument): Panel2Module | RefusModule {
  const manquants = CHAMPS_DE_PAVAGE.filter(([cle]) => !positif(module[cle]));
  if (manquants.length) {
    return {
      champ: manquants[0][0] as string,
      message: `« ${module.libelle} » ne peut pas être calepiné : ${manquants
        .map(([, nom]) => nom)
        .join(', ')} ${manquants.length === 1 ? "n'est pas renseignée" : 'ne sont pas renseignées'}`
        + ' sur sa fiche produit. Complétez la fiche, puis rechargez le catalogue.',
    };
  }
  const a = module.longueurMm as number;
  const b = module.largeurMm as number;
  return {
    longM: Math.max(a, b) / 1000,
    courtM: Math.min(a, b) / 1000,
    epaisM: positif(module.epaisseurMm) ? (module.epaisseurMm as number) / 1000 : null,
    watt: module.pmaxWc as number,
  };
}

/**
 * CALX82/CALX109 — le module POSÉ sur un pan.
 *
 * Aucun `moduleId` ⇒ le module par défaut de l'atelier, NOMMÉ (jamais un repli muet).
 * Un `moduleId` ABSENT du catalogue ⇒ REFUS nommant `moduleId` : c'est exactement la règle
 * de la porte d'import (`services/io_layout.py`, CALX82) — un pan qui désigne un modèle
 * introuvable n'a ni cotes ni poids, donc aucune surface vérifiable ; mieux vaut un refus
 * lisible qu'un pan repavé en silence avec le module d'un autre.
 */
export function resoudreModuleDuPan(
  catalogue: readonly ModuleDocument[],
  moduleId: string | null | undefined,
): ModuleDocument | RefusModule {
  const id = typeof moduleId === 'string' ? moduleId.trim() : '';
  if (!id) return MODULE_PAR_DEFAUT_ATELIER;
  if (id === ID_MODULE_PAR_DEFAUT) return MODULE_PAR_DEFAUT_ATELIER;
  const trouve = catalogue.find((m) => m.id === id);
  if (trouve) return trouve;
  return {
    champ: 'moduleId',
    message: `Le module « ${id} » ne figure pas dans le catalogue de ce document :`
      + ' choisissez un module de la liste, ou rechargez le catalogue de la société.',
  };
}

/**
 * Lot 22 (reprise) — LE module d'un pan pour tous ses chiffres affichés : la carte (`optimizer.ts`), le panneau
 * « Disposition » (`layoutEditor.ts`), la ligne du pan, le total du site et le tableau par pan (`zones.ts`). Le
 * catalogue choisissable de la société, complété par les modules du document (ACAL30 : un produit archivé reste
 * résolu). Une résolution différente par endroit donnait deux kWc pour la même pose. Mêmes règles que
 * `resoudreModuleDuPan` (sans `moduleId` : le module par défaut ; introuvable : le refus nommé).
 */
export function moduleEffectifDuPan(
  choisissables: readonly ModuleDocument[],
  modulesDuDocument: readonly unknown[] | null | undefined,
  moduleId: string | null | undefined,
): ModuleDocument | RefusModule {
  return resoudreModuleDuPan(catalogueAvecModulesDuDocument(choisissables, modulesDuDocument).catalogue, moduleId);
}

/**
 * CALX109/CALX110 câblage — l'AFFECTATION courante, lue sur les pans eux-mêmes.
 *
 * Les trois consommateurs du choix de module (le sélecteur de `zones.ts`, le pavage de
 * `optimizer.ts`, l'écriture du document depuis `roof-tool-pro11.ts`) lisent tous la MÊME
 * chose : le catalogue choisissable + le `moduleId` que chaque pan porte. Cette fonction est
 * la seule à le construire, pour qu'aucun appelant n'en invente une variante. PURE : un pan
 * sans `moduleId` n'entre PAS dans `parPan` (il reste sur le module par défaut, nommé).
 */
export function affectationDesPans(
  catalogue: readonly ModuleDocument[],
  pans: readonly { id: string; moduleId?: string }[],
  modulesDuDocument?: readonly unknown[] | null,
): AffectationModules {
  const parPan: Record<string, string | undefined> = {};
  for (const pan of pans) {
    const id = typeof pan?.moduleId === 'string' ? pan.moduleId.trim() : '';
    if (id) parPan[pan.id] = id;
  }
  // ACAL30 — les modules du document absents du catalogue (archivés) restent résolubles.
  if (modulesDuDocument && modulesDuDocument.length) {
    const fusion = catalogueAvecModulesDuDocument(catalogue, modulesDuDocument);
    return { catalogue: fusion.catalogue, parPan, ...(fusion.archives.length ? { archives: fusion.archives } : {}) };
  }
  return { catalogue, parPan };
}

/** CALX109 — les cotes à paver pour un pan, ou le refus nommé qui l'en empêche. */
export function cotesPourPan(
  catalogue: readonly ModuleDocument[],
  moduleId: string | null | undefined,
): Panel2Module | RefusModule {
  const module = resoudreModuleDuPan(catalogue, moduleId);
  return estRefus(module) ? module : cotesDeModule(module);
}

/**
 * CALX109 — les cotes à paver pour CE pan, ou `undefined` (l'option reste alors ABSENTE du solve). Un pan posé sans fiche,
 * à une autre puissance que l'atelier : cotes de l'atelier, SA puissance enregistrée. ACAL30 — un module archivé (repris du
 * document) se pave avec SES cotes, jamais le défaut.
 */
export function cotesDuPan(
  pan: Parameters<typeof wattEnregistreDuPan>[0],
  catalogue: Parameters<typeof catalogueAvecModulesDuDocument>[0],
  modulesDuDocument: readonly unknown[] | null | undefined,
  panelWatt: unknown,
): Panel2Module | undefined {
  const watt = wattEnregistreDuPan(pan, modulesDuDocument, panelWatt);
  if (watt !== null) return { ...MODULE_ATELIER_PAR_DEFAUT, watt };
  if (!pan?.moduleId) return undefined;
  const cotes = cotesPourPan(catalogueAvecModulesDuDocument(catalogue, modulesDuDocument).catalogue, pan.moduleId);
  return estRefus(cotes) ? undefined : cotes;
}

/**
 * CALX110 — le kWc d'UN pan : son nombre de modules × la puissance de SON module.
 * `null` quand la puissance n'est pas renseignée — jamais 0, qui se lirait « rien posé ».
 */
export function kwcDuPan(nombreDeModules: number, module: ModuleDocument): number | null {
  if (!Number.isFinite(nombreDeModules) || nombreDeModules < 0) return null;
  if (!positif(module.pmaxWc)) return null;
  return (nombreDeModules * (module.pmaxWc as number)) / 1000;
}

/** Un pan, réduit à ce dont la synthèse a besoin. */
export interface PanPourSynthese {
  id: string;
  /** Nombre de modules POSÉS sur ce pan. */
  panels: number;
}

/** CALX110 — ce que l'écran affiche au-dessus des totaux. */
export interface SyntheseModules {
  /** Puissance unitaire du module MAJORITAIRE (Wc), ou `null` si rien n'est posé. */
  watt: number | null;
  /** `true` dès que deux pans posent deux modèles DIFFÉRENTS. */
  plusieursModeles: boolean;
  /** Les libellés des modèles posés, dans l'ordre du catalogue — jamais un identifiant. */
  libelles: string[];
  /** La mention FRANÇAISE affichée : « plusieurs modèles » et lesquels, ou le modèle unique. */
  mention: string;
}

/**
 * CALX110 — la synthèse des modèles posés sur le site.
 *
 * « Majoritaire » se compte en MODULES POSÉS, pas en pans : un pan de 4 modules ne pèse pas
 * autant qu'un pan de 60, et c'est la puissance unitaire la plus représentée que les
 * lecteurs historiques de `panelWatt` doivent lire. À égalité, l'ordre du catalogue tranche
 * — jamais l'ordre de parcours des pans, qui dépend de l'édition.
 */
export function syntheseModules(
  affectation: AffectationModules | null | undefined,
  pans: readonly PanPourSynthese[],
): SyntheseModules {
  const catalogue = affectation?.catalogue ?? [];
  const parPan = affectation?.parPan ?? {};
  const poses = new Map<string, { module: ModuleDocument; modules: number }>();
  for (const pan of pans) {
    const module = resoudreModuleDuPan(catalogue, parPan[pan.id]);
    if (estRefus(module)) continue; // un pan qui désigne l'introuvable ne pèse sur rien
    const compte = Number.isFinite(pan.panels) && pan.panels > 0 ? pan.panels : 0;
    const ligne = poses.get(module.id);
    if (ligne) ligne.modules += compte;
    else poses.set(module.id, { module, modules: compte });
  }
  // ACAL2032 — un pan où rien n'est posé (pan vide, resté au module par défaut) n'est pas un « modèle posé » : il ne
  // fait pas « Plusieurs modèles posés » à côté des 3 panneaux de 715 W du pan voisin. Site entièrement vide : inchangé.
  const toutes = [...poses.values()];
  const lignes = toutes.some((ligne) => ligne.modules > 0) ? toutes.filter((ligne) => ligne.modules > 0) : toutes;
  if (!lignes.length) {
    return { watt: null, plusieursModeles: false, libelles: [], mention: 'Aucun module posé.' };
  }
  const ordre = (id: string) => {
    const i = catalogue.findIndex((m) => m.id === id);
    return i < 0 ? catalogue.length : i;
  };
  const majoritaire = lignes.reduce((meilleur, ligne) => {
    if (ligne.modules > meilleur.modules) return ligne;
    if (ligne.modules === meilleur.modules
      && ordre(ligne.module.id) < ordre(meilleur.module.id)) return ligne;
    return meilleur;
  }, lignes[0]);
  const triees = [...lignes].sort((x, y) => ordre(x.module.id) - ordre(y.module.id));
  const libelles = triees.map((ligne) => ligne.module.libelle);
  const plusieursModeles = lignes.length > 1;
  return {
    watt: positif(majoritaire.module.pmaxWc) ? (majoritaire.module.pmaxWc as number) : null,
    plusieursModeles,
    libelles,
    mention: plusieursModeles
      ? `Plusieurs modèles posés : ${libelles.join(' ; ')}.`
      : `Module posé : ${libelles[0]}.`,
  };
}

// ───────────────────────── ÉCRITURE DANS LE DOCUMENT (CALX110) ─────────────────────────
// Forme STRUCTURELLE, volontairement minimale : ce module ne connaît pas `prefill.ts` (ce
// serait un cycle d'import), il ne décrit que les champs qu'il touche.

/** La géométrie d'un pan, vue d'ici : ce qu'on lit et ce qu'on écrit. */
export interface GeometriePanDocument {
  count: number;
  kwc: number;
  moduleId?: string;
}

/** Le document, vu d'ici. */
export interface DocumentAvecModules {
  zones: Array<{ id: string; existant?: boolean; geometry?: GeometriePanDocument }>;
  result?: { panels: number; kwc: number; annualKwh: number; savings: number | null };
  panelWatt?: number;
  modules?: ModuleDocument[];
}

/**
 * CALX110 — écrit le catalogue et les modules de pan DANS le document, puis le rend.
 *
 * RIEN N'EST ÉCRIT tant qu'aucun pan ne désigne un module exploitable : le document ressort
 * alors IDENTIQUE, octet pour octet (aucune clé `modules`, aucun `moduleId`, `panelWatt` et
 * `result.kwc` inchangés) — c'est le comportement d'aujourd'hui, et c'est la garantie que
 * cette fonction peut être appelée inconditionnellement depuis `serializeLayout`.
 *
 * Ce qui est écrit quand un pan a un module :
 *   • `modules[]` — SEULEMENT les modèles réellement posés, dans l'ordre du catalogue ;
 *   • `zones[].geometry.moduleId` — le modèle de CE pan ;
 *   • `zones[].geometry.kwc` — recalculé `count × pmaxWc / 1000` (CALX110 : deux modèles
 *     sur deux pans donnaient un kWc faux) ;
 *   • `result.kwc` — la SOMME des kWc de pan, donc cohérente avec ce que le document dit ;
 *   • `panelWatt` — la puissance du module MAJORITAIRE, laissée à la racine pour les
 *     lecteurs existants ; le document ne dit plus qu'elle vaut pour tous les pans, c'est
 *     `modules[]` + `moduleId` qui font foi. SAUF quand un pan posé reste sans `moduleId` : la
 *     racine est alors la seule à dire son panneau, et `garderPanneauDesPans` la rétablit.
 *
 * Un pan dont le module est introuvable au catalogue, ou dont la fiche n'a pas de cotes,
 * est LAISSÉ TEL QUEL (aucun `moduleId` écrit, aucun kWc retouché) : on n'inscrit jamais
 * dans le document un choix que le pavage ne pourrait pas honorer.
 */
export function ecrireModulesDansDocument<T extends DocumentAvecModules>(
  layout: T,
  affectation: AffectationModules | null | undefined,
): T {
  const catalogue = affectation?.catalogue ?? [];
  const parPan = affectation?.parPan ?? {};
  if (!layout || !Array.isArray(layout.zones) || !catalogue.length) return layout;

  const utilises = new Map<string, ModuleDocument>();
  // TOUS les pans porteurs de géométrie entrent dans la synthèse — y compris ceux restés
  // sur le module par défaut : « majoritaire » doit se lire sur le site entier, sinon un
  // seul pan équipé d'un modèle du catalogue imposerait son watt à tout le document.
  const pans: PanPourSynthese[] = [];
  for (const zone of layout.zones) {
    const geometry = zone?.geometry;
    if (!geometry) continue;
    pans.push({ id: zone.id, panels: geometry.count });
    const module = resoudreModuleDuPan(catalogue, parPan[zone.id]);
    if (estRefus(module) || module.id === ID_MODULE_PAR_DEFAUT) continue;
    if (estRefus(cotesDeModule(module))) continue;
    geometry.moduleId = module.id;
    const kwc = kwcDuPan(geometry.count, module);
    if (kwc !== null) geometry.kwc = kwc;
    utilises.set(module.id, module);
  }
  if (!utilises.size) return layout;

  layout.modules = catalogue
    .filter((module) => utilises.has(module.id))
    .map((module) => ({ ...module }));
  if (layout.result) {
    layout.result.kwc = layout.zones.reduce(
      (total, zone) => total + (zone?.geometry?.kwc ?? 0), 0);
  }
  const synthese = syntheseModules({ catalogue, parPan }, pans);
  if (synthese.watt !== null) layout.panelWatt = synthese.watt;
  return layout;
}

/**
 * Un enregistrement ne change JAMAIS le panneau d'un pan que l'utilisateur n'a pas changé. Un pan posé SANS `moduleId` n'a
 * que son kWc et le `panelWatt` de la racine pour dire son panneau : le lecteur (`moduleDeclare`, `pans_poses.py`) lui prête
 * le module unique du document dès que la racine est à sa puissance. Tant qu'il reste un tel pan, la racine relue est donc
 * gardée ; et si le document émis prêtait quand même une fiche que le document relu ne prêtait pas, la racine dit la
 * puissance de la pose. Sans pan de cette sorte, rien n'est touché.
 */
export function garderPanneauDesPans<T extends DocumentAvecModules>(
  layout: T,
  relu: { modules?: unknown; panelWatt?: unknown } | null | undefined,
): T {
  const sansModule = layout.zones.flatMap((z) => (!z.existant && z.geometry && z.geometry.count > 0 && !z.geometry.moduleId ? [z.geometry] : []));
  if (!relu || !sansModule.length) return layout;
  if (positif(relu.panelWatt)) layout.panelWatt = relu.panelWatt as number;
  const prete = moduleDeclare(layout);
  if (!prete || moduleDeclare(relu)?.id === prete.id) return layout;
  const autre = sansModule.map((g) => (g.kwc * 1000) / g.count).find((w) => w > 0 && Math.abs(w - Number(prete.pmaxWc)) >= ECART_WATT);
  if (autre !== undefined) layout.panelWatt = Math.round(autre * 100) / 100;
  return layout;
}
