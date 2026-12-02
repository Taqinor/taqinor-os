/**
 * Le schéma électrique EN BLOCS du calepinage — la SOURCE UNIQUE de sa géométrie.
 *
 * Le site possède le code, l'ERP le consomme : `frontend/src/features/calepinage/SchemaUnifilairePanel.helpers.js`
 * importe d'ici (alias `@rooflib/schemaEnBlocs`) la table des organes (`DC_ORGANES`, `AC_ORGANES`,
 * `LIBELLES`), les coupes (`couperTexte`, `designationAffichee`), la géométrie (`planEnBlocs`) et ce que
 * le document `schema_electrique` y ajoute (`completerPlan` : batterie, groupes d'onduleurs, champ sans
 * découpage, étage moyenne tension, tuiles bornées). Chaque surface ne garde que la LECTURE de ses données
 * (l'atelier : réponses `schema-unifilaire/` + `resultat/` ; la fiche devis : document brut ; la page
 * client : document validé par `parseSchemaElectrique`) et ses libellés : l'ERP est en français et garde
 * « décision société » comme rôle d'`organe_dc` ; la page client est trilingue et n'a aucun rôle interne.
 *
 * Ce que seule la page client fait (ici, sous `planDepuisDocument`) :
 *  - un organe dont la `clef` n'est pas connue est DESSINÉ avec son titre servi (pictogramme du
 *    sectionneur), rangé après les organes connus de son coffret (l'atelier ne range que les familles
 *    connues : ses blocs ne portent pas de côté) ;
 *  - l'habillage : titres dans la langue, nom d'organe trop long sur deux lignes (le calibre garde une ligne) ;
 *  - `docPourClient` : rien d'incertain (côté réseau non calculé, étage moyenne tension « à confirmer »).
 *
 * Module PUR : aucun DOM, aucun montant.
 */
import {
  AR_ENTREE,
  AR_PANNEAU,
  AR_UNITE,
  nombreAr,
  titreBlocTri,
  titreOrganeTri,
  type SchemaDoc,
  type Tri,
} from './schemaElectrique';

export type Langue = keyof Tri;
export type Point = [number, number];

/** `N` : `string` dans le plan commun (celui de l'ERP), `string[]` dans le plan habillé de la page
    client (un titre servi trop long passe sur deux lignes). */
export interface PlanOrgane<N = string[]> {
  clef: string;
  nom: N;
  detail: string;
  picto: Picto;
}
export type Picto = 'fusible' | 'parafoudre' | 'sectionneur' | 'disjoncteur';

export interface PlanChaine {
  chaine: number;
  nombre: number;
  couleur: string | null;
  mppt: number | null;
  x: number;
  y: number;
  h: number;
  ligne: number;
  hGlyphe: number;
  yDetail: number;
  libelle: string;
  legende: string;
  detail: string | null;
  glyphes: { n: number; l: number; gap: number };
}
export interface PlanCoffret<N = string[]> {
  cle?: string;
  /** Page client seulement (habillage). */
  titre?: string;
  x: number;
  y: number;
  l: number;
  h: number;
  organes: PlanOrgane<N>[];
  detail: string[] | null;
}
export interface PlanOnduleur {
  x: number;
  y: number;
  l: number;
  h: number;
  /** Page client seulement (habillage). */
  titre?: string;
  pilule?: string;
  puissance: string | null;
  designation: string[];
  entrees: string | null;
}
export interface PlanBlocAc<N = string[]> {
  cle: string;
  x: number;
  y: number;
  l: number;
  h: number;
  ecart: number;
  dy?: number;
  aCalculer?: boolean;
  aConfirmer?: boolean;
  titre?: string[];
  detail?: string[];
  organes?: PlanOrgane<N>[];
  /** Page client seulement (habillage) — le libellé de la pastille (« à confirmer ») ou de la boîte en creux (« à calculer »). */
  mention?: string;
  /** Titre de la boîte coffret côté réseau. */
  titreCoffret?: string;
}
export interface PlanLiaison {
  cle: string;
  couleur: string | null;
  aCalculer?: boolean;
  points: Point[];
  etiquette: { x: number; y: number; lignes: string[] } | null;
}
export interface PlanTerre {
  y: number;
  x1: number;
  descentes: Point[];
  libelle: string;
}
export interface PlanLegende {
  cle: string;
  trait: 'chaine' | 'plein' | 'pointille' | 'mm2' | 'batterie';
  couleur?: string | null;
  libelle: string;
}
export interface PlanBatterie {
  x: number;
  y: number;
  l: number;
  h: number;
  /** Page client seulement (habillage). */
  titre?: string;
  lignes: string[];
  lien: Point[];
}
export interface PlanEnBlocs<N = string[]> {
  /** Page client seulement (habillage). */
  lg?: Langue;
  largeur: number;
  hauteur: number;
  bandes: Array<{ cle: 'dc' | 'ac'; y: number; h: number; libelle: string }>;
  chaines: PlanChaine[];
  coffretDc: PlanCoffret<N> | null;
  onduleur: PlanOnduleur;
  blocsAc: PlanBlocAc<N>[];
  liaisons: PlanLiaison[];
  terre: PlanTerre | null;
  legende: PlanLegende[];
  coteReseauACalculer: boolean;
  batterie?: PlanBatterie;
  etageMt?: boolean;
}

// ── Libellés (le français est celui de l'ERP, mot pour mot) ──────────────────────────────────────

export interface Libelles {
  bandeDc: string;
  bandeAc: string;
  coffretDc: string;
  coffretAc: string;
  onduleur: string;
  pilule: string;
  batterie: string;
  reseau: string[];
  compteurCreux: string;
  aCalculer: string;
  aConfirmer: string;
  organes: Record<string, { nom: string | null; role: string; picto: Picto }>;
  panneaux: (n: number) => string;
  chaine: (c: number, n: number) => string;
  champ: (n: number) => string;
  legendeChaine: (c: number, mppt: number | null) => string;
  legendeChamp: string;
  entree: (m: number) => string;
  entrees: (n: number) => string;
  unites: (n: number) => string;
  capacite: (kwh: string) => string;
  terre: (parties: { coffrets: number }) => string;
  legendeAc: string;
  legendeTerre: string;
  legendeSection: string;
  legendeBatterie: string;
}

export const LIBELLES: Record<Langue, Libelles> = {
  fr: {
    bandeDc: 'Côté panneaux · courant continu',
    bandeAc: 'Côté réseau · courant alternatif',
    coffretDc: 'Coffret côté panneaux',
    coffretAc: 'Coffret côté réseau',
    onduleur: 'Onduleur',
    pilule: 'continu → alternatif',
    batterie: 'Batterie',
    reseau: ['Réseau du', 'distributeur'],
    compteurCreux: 'Compteur',
    aCalculer: 'à calculer',
    aConfirmer: 'à confirmer',
    organes: {
      fusibles: { nom: 'Fusibles', role: 'protègent chaque chaîne', picto: 'fusible' },
      parafoudre_dc: { nom: 'Parafoudre', role: 'protège de la foudre', picto: 'parafoudre' },
      sectionneur_dc: { nom: 'Sectionneur', role: 'coupe les panneaux', picto: 'sectionneur' },
      organe_dc: { nom: null, role: '', picto: 'sectionneur' },
      disjoncteur_ac: { nom: 'Disjoncteur', role: 'calibre : note de calcul', picto: 'disjoncteur' },
      parafoudre_ac: { nom: 'Parafoudre', role: 'protège de la foudre', picto: 'parafoudre' },
      ddr: { nom: 'Différentiel', role: 'protège les personnes', picto: 'disjoncteur' },
      ats: { nom: 'Inverseur ATS', role: 'bascule automatique réseau / secours', picto: 'sectionneur' },
    },
    panneaux: (n) => `${n} panneau${n > 1 ? 'x' : ''}`,
    chaine: (c, n) => `Chaîne ${c} · ${n} panneau${n > 1 ? 'x' : ''}`,
    champ: (n) => `Champ · ${n} panneau${n > 1 ? 'x' : ''}`,
    legendeChaine: (c, m) => (m == null ? `Chaîne ${c}` : `Chaîne ${c} · entrée ${m}`),
    legendeChamp: 'Champ de panneaux',
    entree: (m) => `entrée ${m}`,
    entrees: (n) => `${n} entrée${n > 1 ? 's' : ''} : ${n === 1 ? '1' : n === 2 ? '1 et 2' : `1 à ${n}`}`,
    unites: (n) => `${n} unité${n > 1 ? 's' : ''}`,
    capacite: (k) => `${k} kWh au total`,
    terre: ({ coffrets }) =>
      `Terre : ${[coffrets ? (coffrets > 1 ? 'coffrets' : 'coffret') : null, 'onduleur'].filter(Boolean).join(', ')} et structure`,
    legendeAc: 'Côté réseau (courant alternatif)',
    legendeTerre: 'Liaison à la terre',
    legendeSection: 'Section du câble, puis sa longueur',
    legendeBatterie: 'Liaison batterie',
  },
  en: {
    bandeDc: 'Panel side · direct current',
    bandeAc: 'Grid side · alternating current',
    coffretDc: 'Panel-side box',
    coffretAc: 'Grid-side box',
    onduleur: 'Inverter',
    pilule: 'DC → AC',
    batterie: 'Battery',
    reseau: ['Utility', 'grid'],
    compteurCreux: 'Meter',
    aCalculer: 'to be sized',
    aConfirmer: 'to be confirmed',
    organes: {
      fusibles: { nom: 'Fuses', role: 'protect each string', picto: 'fusible' },
      parafoudre_dc: { nom: 'Surge arrester', role: 'lightning protection', picto: 'parafoudre' },
      sectionneur_dc: { nom: 'Isolator', role: 'cuts off the panels', picto: 'sectionneur' },
      organe_dc: { nom: null, role: '', picto: 'sectionneur' },
      disjoncteur_ac: { nom: 'Breaker', role: 'rating: design note', picto: 'disjoncteur' },
      parafoudre_ac: { nom: 'Surge arrester', role: 'lightning protection', picto: 'parafoudre' },
      ddr: { nom: 'RCD', role: 'protects people', picto: 'disjoncteur' },
      ats: { nom: 'ATS transfer switch', role: 'automatic grid / backup switchover', picto: 'sectionneur' },
    },
    panneaux: (n) => `${n} panel${n > 1 ? 's' : ''}`,
    chaine: (c, n) => `String ${c} · ${n} panel${n > 1 ? 's' : ''}`,
    champ: (n) => `Array · ${n} panel${n > 1 ? 's' : ''}`,
    legendeChaine: (c, m) => (m == null ? `String ${c}` : `String ${c} · input ${m}`),
    legendeChamp: 'Panel array',
    entree: (m) => `input ${m}`,
    entrees: (n) => `${n} input${n > 1 ? 's' : ''}: ${n === 1 ? '1' : n === 2 ? '1 and 2' : `1 to ${n}`}`,
    unites: (n) => `${n} unit${n > 1 ? 's' : ''}`,
    capacite: (k) => `${k} kWh in total`,
    terre: ({ coffrets }) =>
      `Earth: ${[coffrets ? (coffrets > 1 ? 'boxes' : 'box') : null, 'inverter'].filter(Boolean).join(', ')} and structure`,
    legendeAc: 'Grid side (alternating current)',
    legendeTerre: 'Earth link',
    legendeSection: 'Cable cross-section, then its length',
    legendeBatterie: 'Battery link',
  },
  ar: {
    bandeDc: 'جهة الألواح · تيار مستمر',
    bandeAc: 'جهة الشبكة · تيار متناوب',
    coffretDc: 'علبة جهة الألواح',
    coffretAc: 'علبة جهة الشبكة',
    onduleur: 'العاكس',
    pilule: 'مستمر ← متناوب',
    batterie: 'البطارية',
    reseau: ['شبكة', 'الموزّع'],
    compteurCreux: 'العداد',
    aCalculer: 'قيد الحساب',
    aConfirmer: 'قيد التأكيد',
    organes: {
      fusibles: { nom: 'المنصهرات', role: 'تحمي كل سلسلة', picto: 'fusible' },
      parafoudre_dc: { nom: 'مانع الصواعق', role: 'يحمي من الصواعق', picto: 'parafoudre' },
      sectionneur_dc: { nom: 'الفاصل', role: 'يفصل الألواح', picto: 'sectionneur' },
      organe_dc: { nom: null, role: '', picto: 'sectionneur' },
      disjoncteur_ac: { nom: 'القاطع', role: 'العيار: مذكرة الحساب', picto: 'disjoncteur' },
      parafoudre_ac: { nom: 'مانع الصواعق', role: 'يحمي من الصواعق', picto: 'parafoudre' },
      ddr: { nom: 'القاطع التفاضلي', role: 'يحمي الأشخاص', picto: 'disjoncteur' },
      ats: { nom: 'مفتاح التحويل ATS', role: 'تحويل تلقائي بين الشبكة والاحتياط', picto: 'sectionneur' },
    },
    panneaux: (n) => nombreAr(n, AR_PANNEAU),
    chaine: (c, n) => `السلسلة ${c} · ${nombreAr(n, AR_PANNEAU)}`,
    champ: (n) => `الحقل · ${nombreAr(n, AR_PANNEAU)}`,
    legendeChaine: (c, m) => (m == null ? `السلسلة ${c}` : `السلسلة ${c} · المدخل ${m}`),
    legendeChamp: 'حقل الألواح',
    entree: (m) => `المدخل ${m}`,
    entrees: (n) => `${nombreAr(n, AR_ENTREE)}: ${n === 1 ? '1' : n === 2 ? '1 و 2' : `1 إلى ${n}`}`,
    unites: (n) => nombreAr(n, AR_UNITE),
    capacite: (k) => `${k} kWh في المجموع`,
    terre: ({ coffrets }) => (coffrets ? 'التأريض: العلب والعاكس والهيكل' : 'التأريض: العاكس والهيكل'),
    legendeAc: 'جهة الشبكة (تيار متناوب)',
    legendeTerre: 'وصلة التأريض',
    legendeSection: 'مقطع الكابل، ثم طوله',
    legendeBatterie: 'وصلة البطارية',
  },
};


// ── Aides (règles uniques, importées par l'ERP) ─────────────────────────────────────────────────

const fini = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** `formatNumber(v, {decimals: d, locale: 'fr'})` de l'ERP ; EN et AR : séparateurs anglais
    (chiffres occidentaux, convention de `schemaElectrique.ts`). */
function chiffre(v: number, d: number, lg: Langue): string {
  return new Intl.NumberFormat(lg === 'fr' ? 'fr-FR' : 'en-US', {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  }).format(v);
}
/** 2 décimales au plus, sans zéro ; virgule en français seulement. */
function nombreCourt(v: number, lg: Langue): string {
  const s = String(Math.round(v * 100) / 100);
  return lg === 'fr' ? s.replace('.', ',') : s;
}
const section = (s: number, lg: Langue): string => `${chiffre(s, Number.isInteger(s) ? 0 : 1, lg)} mm²`;

const NOMBRE_UNITE = /(\d(?:[\d.,]*\d)?)[ \t]+(kWh|kWc|kW|kVA|kV|kA|Wc|Wh|Ah|mA|mm²|mm2|m²|Hz|°C|V|A|W|m|%)(?![\w²])/g;
const INSECABLE = ' ';

/** Marque répétée d'une désignation « Marque Nom » dont le nom la porte déjà : « Deye Onduleur hybride Deye 20kW »
    s'écrit « Onduleur hybride Deye 20kW ». Affichage seul — la désignation servie ne change pas. */
export function designationAffichee(designation: string | null | undefined): string {
  const mots = String(designation ?? '').trim().split(/\s+/).filter(Boolean);
  const premier = mots[0]?.toLowerCase() ?? '';
  return mots.length > 2 && premier.length >= 3 && mots.slice(1).some((m) => m.toLowerCase() === premier)
    ? mots.slice(1).join(' ')
    : mots.join(' ');
}

/** Coupe un texte en lignes d'au plus `max` caractères (mots entiers ; une valeur ne quitte jamais son unité),
    `n` lignes au plus — le « … » final se pose à une frontière de mot, jamais au milieu d'un mot. */
export function couperTexte(texte: string | null | undefined, max: number, n = 2): string[] {
  const mots = String(texte ?? '')
    .trim()
    .replace(NOMBRE_UNITE, `$1${INSECABLE}$2`)
    .split(/[ \t\r\n]+/)
    .filter(Boolean)
    // Un mot seul plus long que la ligne (code de modèle) est coupé à la largeur de la ligne : il ne déborde pas.
    .flatMap((m) => (max > 0 && m.length > max ? (m.match(new RegExp(`.{1,${max}}`, 'g')) ?? [m]) : [m]));
  const lignes: string[] = [];
  for (const mot of mots) {
    const derniere = lignes[lignes.length - 1];
    if (derniere !== undefined && `${derniere} ${mot}`.length <= max) lignes[lignes.length - 1] = `${derniere} ${mot}`;
    else lignes.push(mot);
  }
  if (lignes.length > n) {
    const gardees = lignes.slice(0, n);
    const derniers = gardees[n - 1].split(' ');
    while (derniers.length > 1 && `${derniers.join(' ')}…`.length > max) derniers.pop();
    gardees[n - 1] = `${derniers.join(' ')}…`;
    return gardees.map((l) => l.replaceAll(INSECABLE, ' '));
  }
  return lignes.map((l) => l.replaceAll(INSECABLE, ' '));
}

// ── La géométrie COMMUNE (`planEnBlocs`) : l'écran Schéma du calepinage, la fiche devis de l'ERP et la
//    page client la lisent toutes ; chaque surface ne garde que la lecture de SES données. ──────────────

/** ACAL1551 — `organe_dc` (`organe_dc#2`…) : organe côté continu retenu hors chaîne canonique (la coupure
    d'urgence DC exigée par le dossier) ; son nom est le titre SERVI. `ats` (fondateur 02/12/2026) :
    l'inverseur de source automatique qu'un DEVIS ouvert sert au bout du coffret côté réseau. */
export const DC_ORGANES = ['fusibles', 'parafoudre_dc', 'sectionneur_dc', 'organe_dc'];
export const AC_ORGANES = ['disjoncteur_ac', 'parafoudre_ac', 'ddr', 'ats'];

/** Un bloc servi : un organe (`cote` posé par la page client ; sans `cote`, seule une famille connue
    est rangée, comme dans l'atelier), l'onduleur, le compteur, le TGBT ou le réseau. */
export interface BlocServi {
  clef: string;
  titre: string;
  sous_titre?: string | null;
  cote?: 'dc' | 'ac';
}
export interface ChaineServie {
  chaine: number;
  nombre: number;
  couleur: string | null;
  mppt: number | null;
}
/** Tout ce que lit la géométrie, déjà tiré des données de la surface. */
export interface EntreesGeometrie {
  blocs: BlocServi[];
  /** Libellés édités dans l'atelier (`edition.libelles`) : un organe renommé garde son titre. */
  libelles?: Record<string, string>;
  terre: boolean;
  chaines: ChaineServie[];
  wc: number | null | undefined;
  onduleur: { taille_kw?: number | null; nombre?: number | null; n_mppt?: number | null } | null;
  secDc: number | null;
  secAc: number | null;
  longueurAc: number | null;
  horsReseau: boolean;
}

const familleDe = (clef: string): string => String(clef ?? '').split('#')[0];

function organesDe(e: EntreesGeometrie, cote: 'dc' | 'ac', T: Libelles, lg: Langue): PlanOrgane<string>[] {
  const connus = cote === 'dc' ? DC_ORGANES : AC_ORGANES;
  const libelles = e.libelles ?? {};
  const duCote = e.blocs.filter((b) => (b.cote ? b.cote === cote : connus.includes(familleDe(b.clef))));
  const rangees = [
    ...connus.flatMap((clef) => duCote.filter((b) => familleDe(b.clef) === clef)),
    ...duCote.filter((b) => !connus.includes(familleDe(b.clef))),
  ];
  return rangees.map((b) => {
    const organe = T.organes[familleDe(b.clef)];
    const servi = lg === 'fr' ? b.titre : titreOrganeTri(b.clef, b.titre)[lg];
    return {
      clef: b.clef,
      nom: libelles[b.clef] || !organe?.nom ? servi : organe.nom,
      detail: String(b.sous_titre ?? '').trim() || (organe?.role ?? ''),
      picto: organe?.picto ?? 'sectionneur',
    };
  });
}

function texteOnduleur(o: EntreesGeometrie['onduleur'], lg: Langue): string | null {
  if (!o || !fini(o.taille_kw)) return null;
  const kw = `${chiffre(o.taille_kw, Number.isInteger(o.taille_kw) ? 0 : 1, lg)} kW`;
  return fini(o.nombre) && o.nombre > 1 ? `${o.nombre} × ${kw}` : kw;
}

/**
 * Le modèle du schéma en blocs (pixels CSS, échelle 1), ou `null` sans onduleur ni chaîne servis.
 * `T` : les libellés de la surface (`LIBELLES[lg]`, ou ceux de l'ERP qui gardent ses mots internes).
 */
export function planEnBlocs(e: EntreesGeometrie, T: Libelles, lg: Langue = 'fr'): PlanEnBlocs<string> | null {
  const titreBloc = (t: string): string => (lg === 'fr' ? t : titreBlocTri(t)[lg]);
  const blocs = e.blocs;
  const blocOnduleur = blocs.find((b) => b.clef === 'onduleur') ?? null;
  const chaines = e.chaines;
  if (!blocOnduleur || !chaines.length) return null;
  const { secDc, secAc, longueurAc, wc } = e;
  const ond = e.onduleur;

  // ── Côté courant alternatif, de l'onduleur vers le réseau (de droite à gauche).
  const organesAc = organesDe(e, 'ac', T, lg);
  const trouve = (clef: string): BlocServi | null => blocs.find((b) => b.clef === clef) ?? null;
  const chaineAc: Array<Omit<PlanBlocAc<string>, 'x' | 'y'>> = [];
  if (organesAc.length) chaineAc.push({ cle: 'coffret_ac', l: 196, h: Math.max(212, 42 + organesAc.length * 66), dy: 32, ecart: 72 });
  const compteur = trouve('compteur_production');
  if (compteur) chaineAc.push({ cle: 'compteur', l: 104, h: 98, ecart: 40, titre: couperTexte(titreBloc(compteur.titre), 12) });
  const tgbt = trouve('tgbt');
  // Le sigle « TGBT » reste le titre servi dans les trois langues (boîte de 64 px).
  if (tgbt) chaineAc.push({ cle: 'tgbt', l: 64, h: 64, ecart: 32, titre: couperTexte(tgbt.titre, 8) });
  const reseau = trouve('reseau');
  if (reseau) chaineAc.push({ cle: 'reseau', l: 140, h: 130, ecart: 32, titre: [...T.reseau], detail: couperTexte(titreBloc(reseau.titre), 18, 1) });
  /* Côté réseau PAS ENCORE SERVI (pas de simulation, pas de norme choisie) : dessiné EN CREUX (`aCalculer`) — ni
     calibre ni section ni appareil inventés. Un site déclaré hors réseau n'en a pas : rien n'est dessiné. */
  const aCalculer = chaineAc.length === 0 && !e.horsReseau;
  if (aCalculer) {
    chaineAc.push({ cle: 'coffret_ac', aCalculer: true, l: 196, h: 212, dy: 32, ecart: 72, titre: [T.coffretAc] });
    chaineAc.push({ cle: 'compteur', aCalculer: true, l: 104, h: 98, ecart: 40, titre: [T.compteurCreux] });
    chaineAc.push({ cle: 'reseau', aCalculer: true, l: 140, h: 130, ecart: 32, titre: [...T.reseau] });
  }
  const largeurAc = 16 + chaineAc.reduce((s, b) => s + b.l + b.ecart, 0);
  const ox = Math.max(696, largeurAc);
  const largeur = ox + 160 + 16;

  // ── Côté courant continu : chaînes, coffret, entrées de l'onduleur.
  const organesDc = organesDe(e, 'dc', T, lg);
  const avecCoffretDc = organesDc.length > 0 || Boolean(trouve('coffret_dc'));
  // Au-delà de deux chaînes, rangées compactes (maquette : 2 chaînes) pour tenir dans la planche.
  const compact = chaines.length > 2;
  const RANG = compact ? 76 : 126;
  const rangees: PlanChaine[] = chaines.map((c, i) => {
    const y = 36 + i * RANG;
    const gap = c.nombre > 8 ? 3 : 6;
    const lgTuile = Math.min(28, (198 - gap * (c.nombre - 1)) / c.nombre);
    return {
      ...c,
      x: 16,
      y,
      h: compact ? 72 : 112,
      ligne: y + (compact ? 42 : 55),
      hGlyphe: compact ? 24 : 40,
      yDetail: compact ? 68 : 96,
      libelle: T.chaine(c.chaine, c.nombre),
      legende: T.legendeChaine(c.chaine, c.mppt),
      detail: fini(wc) ? `${c.nombre} × ${chiffre(wc, 0, lg)} Wc` : null,
      glyphes: { n: c.nombre, l: lgTuile, gap },
    };
  });
  const entrees = rangees.map((_, k) => 179 + k * (compact ? 36 : 50));
  const basRangees = rangees[rangees.length - 1].ligne;
  const coffretDc: PlanCoffret<string> | null = avecCoffretDc
    ? {
        x: 302,
        y: 44,
        l: 196,
        h: Math.max(212, 42 + organesDc.length * 66, basRangees + 16 - 44, entrees[entrees.length - 1] + 16 - 44),
        organes: organesDc,
        // Sans organe de protection servi, la boîte dit ce que le serveur en publie (« 2 chaîne(s) raccordée(s) »).
        detail: organesDc.length ? null : couperTexte(trouve('coffret_dc')?.sous_titre, 22, 2),
      }
    : null;
  const hDc = Math.max(300, 36 + rangees.length * RANG, coffretDc ? coffretDc.y + coffretDc.h + 28 : 0);
  const yAc = hDc + (compact ? 24 : 40);
  const lienAc = yAc + 123;
  const onduleur: PlanOnduleur = {
    x: ox,
    y: 148,
    l: 160,
    h: yAc + 152 - 148,
    puissance: texteOnduleur(ond, lg),
    // Sans désignation servie, le serveur titre le bloc « Onduleur » : pas deux fois le même mot.
    designation: /^onduleur$/i.test(String(blocOnduleur.titre ?? '').trim())
      ? []
      : couperTexte(designationAffichee(blocOnduleur.titre), 22, 3),
    entrees: ond && fini(ond.n_mppt) && ond.n_mppt > 0 ? T.entrees(ond.n_mppt) : null,
  };

  // Liaisons : une par chaîne (sa couleur servie), puis le côté alternatif (trait plein).
  const liaisons: PlanLiaison[] = [];
  rangees.forEach((r, k) => {
    const entree = entrees[k];
    const etiquetteEntree = [r.mppt == null ? null : T.entree(r.mppt), secDc == null ? null : section(secDc, lg)]
      .filter(Boolean)
      .join(' · ');
    if (coffretDc) {
      liaisons.push({
        cle: `c${r.chaine}-a`,
        couleur: r.couleur,
        points: [[230, r.ligne], [coffretDc.x, r.ligne]],
        etiquette: secDc == null ? null : { x: 236, y: r.ligne - 10, lignes: [section(secDc, lg)] },
      });
      liaisons.push({
        cle: `c${r.chaine}-b`,
        couleur: r.couleur,
        points: [[coffretDc.x + coffretDc.l, entree], [ox, entree]],
        etiquette: etiquetteEntree ? { x: coffretDc.x + coffretDc.l + 24, y: entree - 10, lignes: [etiquetteEntree] } : null,
      });
    } else {
      const xm = 260 + k * 12;
      liaisons.push({
        cle: `c${r.chaine}`,
        couleur: r.couleur,
        points: [[230, r.ligne], [xm, r.ligne], [xm, entree], [ox, entree]],
        etiquette: etiquetteEntree ? { x: xm + 24, y: entree - 10, lignes: [etiquetteEntree] } : null,
      });
    }
  });
  let curseur = ox;
  const blocsAc: PlanBlocAc<string>[] = chaineAc.map((b, i) => {
    const x = curseur - b.ecart - b.l;
    const bloc: PlanBlocAc<string> = { ...b, x, y: b.dy != null ? yAc + b.dy : lienAc - b.h / 2 };
    const ac1 = i === 0 && !b.aCalculer;
    const lignes = ac1
      ? [secAc == null ? null : section(secAc, lg), longueurAc == null ? null : `${chiffre(longueurAc, 0, lg)} m`].filter(
          (t): t is string => Boolean(t),
        )
      : [];
    liaisons.push({
      cle: `ac${i}`,
      couleur: null,
      aCalculer: Boolean(b.aCalculer),
      points: [[x + b.l, lienAc], [curseur, lienAc]],
      etiquette: lignes.length ? { x: x + b.l + 6, y: lienAc - 10 - (lignes.length - 1) * 16, lignes } : null,
    });
    curseur = x;
    return bloc;
  });
  if (organesAc.length) blocsAc[0].organes = organesAc;

  // Un coffret côté réseau de QUATRE organes ou plus (l'inverseur ATS d'une option avec batterie) dépasserait la
  // bande de 300 px : la bande, la ligne de terre et le dessin s'allongent d'autant (02/12/2026). Jusqu'à trois
  // organes, rien ne bouge.
  const coffretAc = blocsAc.find((b) => b.cle === 'coffret_ac' && !b.aCalculer);
  const basCoffretAc = coffretAc ? coffretAc.y + coffretAc.h - yAc : 0;
  const allonge = basCoffretAc > 300 - 28;
  const yTerre = allonge ? basCoffretAc + 23 : 267;
  const hAc = allonge ? yTerre + 33 : 300;

  // Terre : seulement quand le schéma servi en trace une.
  const coffrets = [coffretDc, coffretAc].filter((c): c is PlanCoffret<string> | PlanBlocAc<string> => Boolean(c));
  const terre: PlanTerre | null = e.terre
    ? {
        y: yAc + yTerre,
        x1: 82,
        descentes: [...coffrets.map((c): Point => [c.x + c.l / 2, c.y + c.h]), [ox + 80, onduleur.y + onduleur.h]],
        libelle: T.terre({ coffrets: coffrets.length }),
      }
    : null;

  const etiquettes = liaisons.some((l) => l.etiquette?.lignes.some((t) => t.includes('mm²')));
  const legende: PlanLegende[] = [
    ...rangees.map((r): PlanLegende => ({ cle: `chaine-${r.chaine}`, trait: 'chaine', couleur: r.couleur, libelle: r.legende })),
    ...(blocsAc.some((b) => !b.aCalculer) ? [{ cle: 'ac', trait: 'plein' as const, libelle: T.legendeAc }] : []),
    ...(terre ? [{ cle: 'terre', trait: 'pointille' as const, libelle: T.legendeTerre }] : []),
    ...(etiquettes ? [{ cle: 'section', trait: 'mm2' as const, libelle: T.legendeSection }] : []),
  ];
  return {
    largeur,
    hauteur: yAc + hAc,
    bandes: [
      { cle: 'dc', y: 0, h: hDc, libelle: T.bandeDc },
      { cle: 'ac', y: yAc, h: hAc, libelle: T.bandeAc },
    ],
    chaines: rangees,
    coffretDc,
    onduleur,
    blocsAc,
    liaisons,
    terre,
    legende,
    coteReseauACalculer: aCalculer,
  };
}

// ── Ce que le DOCUMENT `schema_electrique` ajoute : batterie, groupes d'onduleurs, champ, étage MT ──

/** Ce que `completerPlan` lit du document (noms neutres : chaque surface traduit le sien). */
export interface ComplementsDocument {
  onduleurs: Array<{ designation: string | null; puissanceKw: number | null; nombre: number | null }>;
  avecChaines: boolean;
  batterie: { designation: string | null; unites: number | null; capaciteKwh: number | null; tensionV: number | null } | null;
  etageMt: Array<{ clef: string; titre: string; detail: string | null }>;
}

/** La carte batterie (bande courant continu, à gauche de l'onduleur) et sa liaison neutre à double flèche. */
function carteBatterie(b: NonNullable<ComplementsDocument['batterie']>, onduleur: PlanOnduleur, T: Libelles, lg: Langue): PlanBatterie {
  const lignes = [
    ...couperTexte(designationAffichee(b.designation), 20, 2),
    ...(fini(b.unites) ? [T.unites(b.unites)] : []),
    ...(fini(b.capaciteKwh) ? [T.capacite(nombreCourt(b.capaciteKwh, lg))] : []),
    ...(fini(b.tensionV) ? [`${nombreCourt(b.tensionV, lg)} V`] : []),
  ];
  const l = 150;
  const x = onduleur.x - 24 - l;
  const y = 34;
  const cx = onduleur.x + onduleur.l / 2;
  return { x, y, l, h: 44 + lignes.length * 16, lignes, lien: [[x + l, y + 40], [cx, y + 40], [cx, onduleur.y]] };
}

/** L'étage moyenne tension, inséré dans la chaîne alternative : onduleur → coffret → [blocs MT] → compteur →
    TGBT → réseau. Le côté onduleur glisse vers la droite de la largeur ajoutée ; les liaisons alternatives
    sont retracées. Chaque bloc est « à confirmer ». */
function insererEtageMt(plan: PlanEnBlocs<string>, etage: ComplementsDocument['etageMt']): void {
  if (!etage.length) return;
  const { onduleur, blocsAc } = plan;
  const k = blocsAc[0]?.cle === 'coffret_ac' ? 1 : 0;
  const lienY = plan.bandes[1].y + 123;
  const neufs = etage.map(
    (b) =>
      ({
        cle: `mt-${b.clef}`,
        aConfirmer: true,
        l: 128,
        h: 128,
        ecart: 32,
        y: lienY - 64,
        titre: couperTexte(b.titre, 14, 2),
        detail: couperTexte(b.detail, 16, 2),
      }) as PlanBlocAc<string>,
  );
  const w = neufs.reduce((s, b) => s + b.l + b.ecart, 0);
  const ancienOx = onduleur.x;
  const centreCoffret = k ? blocsAc[0].x + blocsAc[0].l / 2 : null;
  const etiquette = plan.liaisons.find((l) => l.cle === 'ac0')?.etiquette ?? null;
  onduleur.x += w;
  if (plan.batterie) {
    plan.batterie.x += w;
    plan.batterie.lien.forEach((p) => {
      p[0] += w;
    });
  }
  plan.liaisons.forEach((l) => {
    if (l.couleur)
      l.points.forEach((p) => {
        if (p[0] === ancienOx) p[0] += w;
      });
  });
  blocsAc.slice(0, k).forEach((b) => {
    b.x += w;
  });
  let curseur = k ? blocsAc[0].x : onduleur.x;
  neufs.forEach((b) => {
    b.x = curseur - b.ecart - b.l;
    curseur = b.x;
  });
  blocsAc.splice(k, 0, ...neufs);
  plan.liaisons = plan.liaisons.filter((l) => !/^ac\d+$/.test(l.cle));
  let depart = onduleur.x;
  blocsAc.forEach((b, i) => {
    plan.liaisons.push({
      cle: `ac${i}`,
      couleur: null,
      aCalculer: Boolean(b.aCalculer),
      points: [[b.x + b.l, lienY], [depart, lienY]],
      etiquette: i === 0 && etiquette && !b.aCalculer ? { ...etiquette, x: b.x + b.l + 6 } : null,
    });
    depart = b.x;
  });
  if (plan.terre) {
    plan.terre.descentes = plan.terre.descentes.map(([x, y]): Point => (x >= ancienOx || x === centreCoffret ? [x + w, y] : [x, y]));
  }
  plan.largeur += w;
  plan.etageMt = true;
}

/** Plusieurs groupes d'onduleurs : la carte les liste TOUS (« N × désignation · X kW »), sans total inventé. */
function listerOnduleurs(plan: PlanEnBlocs<string>, groupes: ComplementsDocument['onduleurs'], lg: Langue): void {
  if (groupes.length < 2) return;
  const ligne = (g: ComplementsDocument['onduleurs'][number]): string =>
    [
      [fini(g.nombre) ? `${g.nombre} ×` : null, designationAffichee(g.designation)].filter(Boolean).join(' '),
      fini(g.puissanceKw) ? `${nombreCourt(g.puissanceKw, lg)} kW` : null,
    ]
      .filter(Boolean)
      .join(' · ');
  plan.onduleur.puissance = null;
  plan.onduleur.entrees = null;
  plan.onduleur.designation = groupes.map(ligne).filter(Boolean).flatMap((t) => couperTexte(t, 22, 3));
}

const TUILES_MAX = 24;
/** Au-delà de ~50 panneaux dans une rangée, la largeur d'une tuile deviendrait nulle : au plus `TUILES_MAX`
    tuiles ; le NOMBRE écrit reste le nombre réel. */
function tuilesBornees(g: PlanChaine['glyphes']): PlanChaine['glyphes'] {
  if (g.l >= 4) return g;
  const n = Math.min(g.n, TUILES_MAX);
  return { n, gap: 3, l: Math.min(28, (198 - 3 * (n - 1)) / n) };
}

/** Le plan commun complété par ce que porte le document `schema_electrique` (même ordre que l'atelier). */
export function completerPlan(plan: PlanEnBlocs<string>, c: ComplementsDocument, T: Libelles, lg: Langue = 'fr'): PlanEnBlocs<string> {
  plan.chaines.forEach((ch) => {
    ch.glyphes = tuilesBornees(ch.glyphes);
  });
  listerOnduleurs(plan, c.onduleurs, lg);
  if (!c.avecChaines) {
    const n = plan.chaines[0].nombre;
    plan.chaines[0].libelle = T.champ(n);
    plan.chaines[0].legende = T.legendeChamp;
    plan.legende[0].libelle = T.legendeChamp;
  }
  if (c.batterie) {
    plan.batterie = carteBatterie(c.batterie, plan.onduleur, T, lg);
    const i = plan.legende.findIndex((l) => l.cle === 'ac');
    plan.legende.splice(i < 0 ? plan.chaines.length : i, 0, { cle: 'batterie', trait: 'batterie', libelle: T.legendeBatterie });
  }
  insererEtageMt(plan, c.etageMt);
  return plan;
}

// ── La page client : lecture du document validé, habillage trilingue, rien d'incertain ───────────────

const blocServi = (clef: string, titre: string, sousTitre: string | null, cote?: 'dc' | 'ac'): BlocServi => ({
  clef,
  titre,
  sous_titre: sousTitre ?? '',
  ...(cote ? { cote } : {}),
});

function blocsDuDocument(doc: SchemaDoc): BlocServi[] {
  const simple = (clef: string, b: { titre: string; detail: string | null } | null): BlocServi[] =>
    b ? [blocServi(clef, b.titre, b.detail)] : [];
  return [
    ...(doc.onduleurs.length ? [blocServi('onduleur', doc.onduleurs[0].designation ?? 'Onduleur', null)] : []),
    ...(doc.coffretDc ?? []).map((o) => blocServi(o.clef, o.titre, o.calibre, 'dc')),
    ...(doc.coffretAc ?? []).map((o) => blocServi(o.clef, o.titre, o.calibre, 'ac')),
    ...simple('compteur_production', doc.compteurProduction),
    ...simple('tgbt', doc.tgbt),
    ...simple('reseau', doc.reseau),
  ];
}

const avecChaines = (doc: SchemaDoc): boolean => doc.chainesReparties && doc.chaines.length > 0;

/** Une entrée par chaîne ayant au moins un panneau, rangée par numéro ; SANS découpage servi, UN champ. */
function chainesDuDocument(doc: SchemaDoc): ChaineServie[] {
  if (avecChaines(doc)) {
    return doc.chaines
      .filter((c) => c.nbPanneaux > 0)
      .map((c) => ({ chaine: c.numero, nombre: c.nbPanneaux, couleur: c.couleur, mppt: c.entree ?? null }))
      .sort((a, b) => a.chaine - b.chaine);
  }
  const n = doc.panneaux.nombre ?? 0;
  return n > 0 ? [{ chaine: 1, nombre: n, couleur: null, mppt: null }] : [];
}

/** Nom d'organe dessiné : une ligne ; un titre servi trop long pour la boîte passe sur deux (le calibre garde
    alors une ligne) — page client et annexe PDF. */
const NOM_MAX = 17;
const nomEnLignes = (nom: string): string[] => (nom.length > NOM_MAX ? couperTexte(nom, NOM_MAX, 2) : [nom]);
const habillerOrganes = (organes: PlanOrgane<string>[]): PlanOrgane[] => organes.map((o) => ({ ...o, nom: nomEnLignes(o.nom) }));

/** Le plan commun habillé pour la page client : titres dans la langue, noms sur deux lignes au besoin. */
function habiller(p: PlanEnBlocs<string>, T: Libelles, lg: Langue): PlanEnBlocs {
  return {
    lg,
    ...p,
    coffretDc: p.coffretDc ? { titre: T.coffretDc, ...p.coffretDc, organes: habillerOrganes(p.coffretDc.organes) } : null,
    onduleur: { ...p.onduleur, titre: T.onduleur, pilule: T.pilule },
    blocsAc: p.blocsAc.map(({ organes, ...b }) => ({
      ...b,
      ...(organes ? { organes: habillerOrganes(organes), titreCoffret: T.coffretAc } : {}),
      ...(b.aCalculer ? { mention: T.aCalculer } : b.aConfirmer ? { mention: T.aConfirmer } : {}),
    })),
    ...(p.batterie ? { batterie: { ...p.batterie, titre: T.batterie } } : {}),
  };
}

/**
 * Le modèle du schéma en blocs lu sur le document `schema_electrique` (déjà validé), dans la langue
 * `lg`, ou `null` quand il n'y a ni panneau ni onduleur à dessiner.
 */
export function planDepuisDocument(doc: SchemaDoc | null | undefined, lg: Langue = 'fr'): PlanEnBlocs | null {
  if (!doc || typeof doc !== 'object' || !Array.isArray(doc.chaines)) return null;
  const T = LIBELLES[lg];
  const o = doc.onduleurs[0] ?? null;
  const dc = doc.liaisons.dc;
  const ac = doc.liaisons.ac;
  const plan = planEnBlocs(
    {
      blocs: blocsDuDocument(doc),
      terre: doc.terre,
      chaines: chainesDuDocument(doc),
      wc: doc.panneaux.puissanceWc,
      onduleur: o ? { taille_kw: o.puissanceKw, nombre: o.nombre, n_mppt: o.nbEntrees } : null,
      secDc: dc && fini(dc.sectionMm2) ? dc.sectionMm2 : null,
      secAc: ac && fini(ac.sectionMm2) ? ac.sectionMm2 : null,
      longueurAc: ac && fini(ac.longueurM) ? ac.longueurM : null,
      horsReseau: doc.coteReseau.etat === 'hors_reseau',
    },
    T,
    lg,
  );
  if (!plan) return null;
  completerPlan(plan, { onduleurs: doc.onduleurs, avecChaines: avecChaines(doc), batterie: doc.batterie, etageMt: doc.etageMt }, T, lg);
  return habiller(plan, T, lg);
}

/**
 * Le document tel que la page CLIENT le dessine : rien d'incertain (règle du lot 6, tenue par
 * `planSchema`). Côté réseau non calculé → aucun bloc côté réseau, ni en creux ni « à calculer »
 * (dessiné comme un site sans réseau : la bande reste, vide) ; étage moyenne tension « à
 * confirmer » → jamais dessiné. Un document calculé passe INCHANGÉ (même dessin que l'atelier).
 */
export function docPourClient(doc: SchemaDoc): SchemaDoc {
  const calcule = doc.coteReseau.etat === 'calcule';
  if (calcule && doc.etageMt.length === 0) return doc;
  return {
    ...doc,
    etageMt: [],
    ...(calcule
      ? {}
      : {
          coffretAc: null,
          compteurProduction: null,
          tgbt: null,
          reseau: null,
          coteReseau: { etat: 'hors_reseau' as const, motif: null },
        }),
  };
}
