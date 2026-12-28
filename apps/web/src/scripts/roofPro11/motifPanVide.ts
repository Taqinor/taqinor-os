// ACAL549 — LA CAUSE MESURÉE D'UN PAN OÙ AUCUN MODULE NE TIENT (contrat ACAL555 `motifsPansVides`).
// `causeDuPanVide` est PURE : elle reçoit des mesures prises dans la MÊME passe de pavage et rend la
// PREMIÈRE cause vraie, testée dans cet ordre (cette tâche en est la seule propriétaire) :
// retrait de rive → obstacles → seuil d'accès solaire → module trop grand → inconnue. Aucun défaut :
// une mesure absente (`null`) rend sa cause intestable, jamais vraie.
import { resolveSetbacks, type Panel2Module, type PerimeterSetbacks } from '../../lib/roofPro2';
import { type PackResult, type PanelGrid } from '../../lib/estimatorBrainV2';
import { projectRingENU } from '../../lib/roofGrid'; import { SURFACE_TOIT_MAX_M2, surfaceToitRefusee, type LngLat } from '../../lib/roof'; // ACAL1966, ACAL2167 — le contour du pan en mètres
import { compte } from './accord';
import { nomDeFace } from './hypotheses'; // ACAL1970 — le nom de la face, vocabulaire partagé

export type CodeMotifPanVide = 'retrait_rive' | 'obstacles' | 'seuil_acces_solaire' | 'module_trop_grand' | 'orientation_nord' | 'inconnue';
export interface MotifPanVide { code: CodeMotifPanVide; message: string; mesures: Record<string, number> }
export interface MesuresPanVide {
  largeurPanM: number; retraitM: number | null; coteCourtM: number; coteLongM: number;
  aireM2: number; surfacePosableM2: number; candidats: number; seuil: number | null; ecartes: number;
  anneauVide?: boolean; // ACAL1966 — l'anneau posable est vide (la largeur citée est alors celle du pan)
  vuDuCiel?: boolean; // L92M (M6) — pan en pente : cotes du contour et du module mesurées vues du ciel
  retraitsAretesM?: number[]; // ACAL1966 — retraits d'arête appliqués (m, par rang), lus seulement si l'anneau est vide
}

export const CLE_MOTIFS_PANS_VIDES = 'motifsPansVides';
const r2 = (v: number): number => Math.round(v * 100) / 100;
const fr = (v: number, d = 2): string => v.toFixed(d).replace('.', ',');

/** ACAL2167 — un tracé de plus de 10 hectares est REFUSÉ : jamais une surface posable chiffrée, jamais rangé au document. */
export const MESSAGE_TRACE_TROP_GRAND = `Tracé trop grand : plus de ${SURFACE_TOIT_MAX_M2 / 10_000} hectares — zoomez sur le toit et retracez-le`;
export const estTraceTropGrand = (m: MotifPanVide | null | undefined): boolean => m?.message === MESSAGE_TRACE_TROP_GRAND;

/** Plus petite largeur (m) d'un contour en mètres : étendue minimale perpendiculaire à ses arêtes. */
export function largeurMinimaleM(ringENU: readonly [number, number][]): number {
  let min = Infinity;
  for (let i = 0; i < ringENU.length; i++) {
    const [ax, ay] = ringENU[i];
    const [bx, by] = ringENU[(i + 1) % ringENU.length];
    const l = Math.hypot(bx - ax, by - ay);
    if (l < 1e-9) continue;
    const [nx, ny] = [-(by - ay) / l, (bx - ax) / l];
    const proj = ringENU.map(([x, y]) => x * nx + y * ny);
    min = Math.min(min, Math.max(...proj) - Math.min(...proj));
  }
  return Number.isFinite(min) ? min : 0;
}

/** Le plus petit des retraits de rive RÉELLEMENT passés au pavage (latéral / extrémité / acrotère). */
export function retraitApplique(setbacks: Partial<PerimeterSetbacks> | undefined, setbackM: number): number {
  const s = resolveSetbacks(setbacks, setbackM);
  return Math.min(s.lateralM, s.extremityM, s.parapetM);
}

/** ACAL1966 — le contour tracé du pan (lng/lat) en mètres, pour `mesurerPanVide`. */
export const contourPanENU = (sommets: readonly LngLat[]): [number, number][] => projectRingENU([...sommets]).ringENU;

/** Mesures d'un pavage vide, toutes lues sur le pack rendu (aucune valeur par défaut). ACAL1966 — l'anneau
 *  posable (`pack.ringENU`, déjà rogné des retraits d'arête) reste LA mesure ; le contour du pan (`ringPanENU`)
 *  et les retraits d'arête appliqués (`retraitsParAreteM`, rang → m) ne servent que si cet anneau est vide. */
export function mesurerPanVide(pack: PackResult, grid: PanelGrid, retraitM: number | null, module: Panel2Module,
  filtrage: { ecartes: number[]; seuilApplique: number | null } | null, ringPanENU?: readonly [number, number][],
  retraitsParAreteM?: Readonly<Record<number, number>>): MesuresPanVide {
  const anneauVide = pack.ringENU.length < 3;
  const contour = anneauVide && ringPanENU && ringPanENU.length >= 3 ? ringPanENU : pack.ringENU;
  const aretes = Object.entries(retraitsParAreteM ?? {}).filter(([, v]) => Number.isFinite(v) && v > 0)
    .sort(([a], [b]) => Number(a) - Number(b)).map(([, v]) => v);
  return {
    largeurPanM: largeurMinimaleM(contour), retraitM, coteCourtM: module.courtM, coteLongM: module.longM,
    aireM2: pack.areaM2, surfacePosableM2: pack.usableAreaM2, candidats: grid.panels.length,
    seuil: filtrage?.seuilApplique ?? null, ecartes: filtrage?.ecartes.length ?? 0, anneauVide,
    ...(anneauVide && aretes.length > 0 ? { retraitsAretesM: aretes } : {}),
  };
}

/** ACAL1966 — les retraits d'arête appliqués, tels que saisis (« 1,60 m et 1,60 m »). */
const listeRetraits = (v: number[]): string => v.length === 1 ? `${fr(v[0])} m`
  : v.length <= 4 ? `${v.slice(0, -1).map((x) => `${fr(x)} m`).join(', ')} et ${fr(v[v.length - 1])} m`
    : `de ${fr(Math.min(...v))} à ${fr(Math.max(...v))} m`;

/** Lot 13 (seuil) — l'AUTRE sens de pose (portrait ↔ paysage) du pack et ce qu'il pose sous le même seuil (`poseDe`,
 *  la pose effective `poseSousSeuil` de l'optimiseur) ; `undefined` pour une pose mixte (aucun « autre » sens). */
export interface AutreSens { sens: 'portrait' | 'landscape'; n: number }
export function autreSensDe(pack: { portrait: PanelGrid; landscape: PanelGrid }, grid: PanelGrid, poseDe: (g: PanelGrid) => number): AutreSens | undefined {
  const sens = grid === pack.portrait ? 'landscape' : grid === pack.landscape ? 'portrait' : null;
  return sens ? { sens, n: poseDe(pack[sens]) } : undefined;
}

/** Besoin 3 (lot 69) — pourquoi la largeur utile ne suffit pas : ce que le module demande (son petit côté, le moins qu'il lui faille
 *  dans n'importe quel sens de pose, lu de sa fiche) et ce qu'il y a à faire, seulement quand c'est vrai : réduire le retrait si la
 *  largeur du pan, sans retrait, suffit au petit côté ; sinon aucun retrait n'y changera rien. Sans point (la note en ajoute un). */
/** « 1,30 sur 1,30 » ne dirait rien : trois décimales quand les deux cotes se confondent à deux. */
const decimales = (a: number, b: number): number => (fr(a) === fr(b) ? 3 : 2);
function demandeDuModule(m: MesuresPanVide, utile: number): string {
  const d = decimales(utile, m.coteCourtM);
  const demande = `, et le panneau en demande au moins ${fr(m.coteCourtM, d)} m (son petit côté${m.vuDuCiel ? ', vu du ciel' : ''})`;
  if (m.largeurPanM < m.coteCourtM) return `${demande} ; même sans retrait ce pan est trop étroit : il faudrait un panneau plus étroit`;
  const max = Math.floor(((m.largeurPanM - m.coteCourtM) / 2) * 100) / 100;
  return `${demande} ; sur cette largeur le retrait ne doit pas dépasser ${fr(max)} m, ou il faut un panneau plus étroit`;
}

/** `autreSens` (lot 13) — lu seulement quand le seuil vide le pan : le sens est choisi AVANT le seuil, la cause dit
 *  donc ce que l'autre sens poserait sous ce même seuil (le choix automatique du sens, lui, ne change pas). */
export function causeDuPanVide(m: MesuresPanVide, autreSens?: () => AutreSens | undefined): MotifPanVide {
  if (surfaceToitRefusee(m.aireM2)) return { code: 'inconnue', message: MESSAGE_TRACE_TROP_GRAND, mesures: {} }; // ACAL2167 : aucun chiffre absurde
  const utile = Math.max(0, m.largeurPanM - 2 * (m.retraitM ?? 0));
  const aretes = m.anneauVide ? m.retraitsAretesM ?? [] : [];
  if (aretes.length > 0) {
    // ACAL1966 — l'anneau est vidé par les retraits SAISIS PAR ARÊTE (anneauPosableParArete rend []) : ce sont
    // eux que la phrase nomme, avec la largeur réelle du pan.
    const qui = aretes.length === 1 ? `le retrait saisi sur une arête (${listeRetraits(aretes)}) ne laisse`
      : `les retraits saisis sur ${aretes.length} arêtes (${listeRetraits(aretes)}) ne laissent`;
    return { code: 'retrait_rive',
      message: `Aucun module : ${qui} aucune surface posable sur ce pan${m.largeurPanM > 0 ? ` de ${fr(m.largeurPanM)} m de large` : ''}`,
      mesures: { ...(m.retraitM != null ? { retraitM: r2(m.retraitM) } : {}), largeurPanM: r2(m.largeurPanM), largeurUtileM: 0, coteModuleM: r2(m.coteCourtM) } };
  }
  if (m.retraitM != null && m.retraitM > 0 && (m.anneauVide || utile < m.coteCourtM)) {
    // ACAL1966 — anneau posable VIDE : la largeur du pan n'est citée que si le retrait de rive suffit à le vider.
    const largeurCitee = m.largeurPanM > 0 && utile < m.coteCourtM;
    const message = m.largeurPanM > 0 && !m.anneauVide
      ? `Aucun module : le retrait de rive (${fr(m.retraitM)} m de chaque côté) ne laisse que ${fr(utile, decimales(utile, m.coteCourtM))} m sur ${fr(m.largeurPanM)} m de large${demandeDuModule(m, utile)}`
      : `Aucun module : le retrait de rive (${fr(m.retraitM)} m de chaque côté) ne laisse aucune surface posable sur ce pan${largeurCitee ? ` de ${fr(m.largeurPanM)} m de large` : ''}`;
    return { code: 'retrait_rive',
      message,
      mesures: { retraitM: r2(m.retraitM), largeurPanM: r2(m.largeurPanM), largeurUtileM: r2(m.anneauVide ? 0 : utile), coteModuleM: r2(m.coteCourtM) } };
  }
  if (m.aireM2 > 0 && m.surfacePosableM2 <= 1e-6) {
    return { code: 'obstacles', message: `Aucun module : les obstacles et zones couvrent les ${fr(m.aireM2, 1)} m² du pan`,
      mesures: { surfacePosableM2: 0 } };
  }
  if (m.seuil != null && m.candidats > 0 && m.ecartes >= m.candidats) {
    const a = autreSens?.();
    const ailleurs = a && a.n > 0
      ? ` — en ${a.sens === 'portrait' ? 'portrait' : 'paysage'}, ${a.n} ${a.n > 1 ? 'panneaux tiennent' : 'panneau tient'} sous ce seuil` : '';
    return { code: 'seuil_acces_solaire',
      message: `Aucun module : le seuil d'accès solaire de ${Math.round(m.seuil * 100)} % a écarté les ${m.ecartes} emplacements${ailleurs}`,
      mesures: { seuil: m.seuil, ecartes: m.ecartes } };
  }
  if (m.candidats === 0) {
    return { code: 'module_trop_grand',
      message: `Aucun module : le module (${fr(m.coteLongM)} × ${fr(m.coteCourtM)} m) ne tient pas dans la surface posable (${fr(m.surfacePosableM2, 1)} m²)`,
      mesures: { coteModuleM: r2(m.coteCourtM), surfacePosableM2: r2(m.surfacePosableM2) } };
  }
  return { code: 'inconnue', message: "Aucun module posé — la cause n'a pas pu être déterminée", mesures: {} };
}

/** ACAL1970 — chemin « toit en pente » : pan tourné au nord (le solveur le dit, `northFacing`), aucun module posé
 *  alors qu'un besoin existe ⇒ la cause `orientation_nord` (contrat ACAL1969 : mesures `azimutDeg`, `penteDeg`) ;
 *  sinon `null` (le motif noté du pan est alors retiré, comme sur le chemin plat). */
/** Pan ouest — la pose TENUE du pan actif (disposition personnalisée, pose relue), branchée par l'outil : un pan qui porte une
 *  pose n'affiche jamais « 0 » ni « trop au nord », le nombre affiché est celui de la pose. */
let poseDuPanActif: () => number | undefined = () => undefined;
export const brancherPoseDuPanActif = (f: () => number | undefined): void => { poseDuPanActif = f; };
const posesTenues = (): number => { const n = poseDuPanActif(); return typeof n === 'number' && n > 0 ? n : 0; };

export function motifPenteNord(nordique: boolean, poses: number, besoin: number, azimutDeg: number, penteDeg: number): MotifPanVide | null {
  if (!nordique || poses > 0 || posesTenues() > 0 || !(besoin > 0) || !Number.isFinite(azimutDeg) || !Number.isFinite(penteDeg)) return null;
  // Schéma : `azimutDeg` dans [0, 360[ (359,996 arrondi donnerait 360, refusé), `penteDeg` dans [0, 90].
  const azimut = ((r2(azimutDeg) % 360) + 360) % 360;
  const pente = Math.min(90, Math.max(0, r2(penteDeg)));
  const nom = nomDeFace(azimut);
  // « au nord » seulement pour un pan vraiment nord ; les autres faces de la moitié nord disent la leur (même
  // vocabulaire que `hypotheses.ts`, et « trop au nord » comme la phrase du pan du toit en pente).
  const face = nom === 'Nord' ? 'orienté au nord' : `orienté ${nom.toLowerCase()}`;
  return { code: 'orientation_nord',
    message: `Aucun module : pan en pente (${Math.round(pente)}°) ${face} (azimut ${Math.round(azimut) % 360}°)${nom === 'Nord' ? '' : ', trop au nord'}`, // sans point final, comme les autres causes (la note en ajoute un)
    mesures: { azimutDeg: azimut, penteDeg: pente } };
}

/** L92M (M6) — les mesures d'un pan EN PENTE vide : le contour, la largeur utile et le module sont vus du ciel (le petit côté
 *  s'y raccourcit avec la pente : le moins qu'il lui faille, dans le meilleur des sens) — un retrait n'est jamais accusé à tort. */
export function mesurerPenteVide(pack: PackResult, retraitM: number, module: Panel2Module, contour: readonly LngLat[],
  retraitsParAreteM?: Readonly<Record<number, number>>): MesuresPanVide {
  const vu = { ...module, courtM: module.courtM * Math.cos((pack.tiltDeg * Math.PI) / 180) };
  return { ...mesurerPanVide(pack, pack.best, retraitM, vu, null, contourPanENU(contour), retraitsParAreteM), coteLongM: module.longM, vuDuCiel: true };
}

/** L92M (M6) — la cause d'un pan en pente vide : tourné au nord (ACAL1970), sinon MESURÉE comme en toit plat dès que rien n'y tient
 *  (le retrait et ses mètres, les obstacles, le module). `range` part au document (besoin fixé seulement, ACAL549) ; `montre` est dite. */
export function motifsEnPente(panId: string | null | undefined, o: { nordique: boolean; poses: number; tient: number; besoin: number;
  azimutDeg: number; penteDeg: number; mesures: () => MesuresPanVide }): { range: MotifPanVide | null; montre: MotifPanVide | null } {
  const nord = (besoin: number) => motifPenteNord(o.nordique, o.poses, besoin, o.azimutDeg, o.penteDeg);
  const mesure = !o.nordique && o.poses === 0 && o.tient === 0 && posesTenues() === 0 ? causeDuPanVide(o.mesures()) : null;
  const vide = mesure && (mesure.code !== 'inconnue' || estTraceTropGrand(mesure)) ? mesure : null;
  const range = noterMotifPanVide(panId, nord(o.besoin) ?? (o.besoin > 0 && !estTraceTropGrand(vide) ? vide : null), vide);
  return { range, montre: range ?? vide ?? nord(1) }; // R1 — la cause dite même sans besoin
}

/** ACAL1504 — la note du besoin SANS besoin fixé (« Indiquez votre facture… », devis sans cible) : dès que 0 module
 *  tient, la cause MESURÉE du pan passe avant la consigne — dimensionner un besoin ne posera rien sur ce pan. */
export function noteSansBesoin(consigne: string, tiennent: number, motif: MotifPanVide | null | undefined): string {
  return tiennent > 0 || !motif ? consigne : `${motif.message}.`;
}

/** Le compte « tiennent » d'un pan en pente, calculé UNE fois : un pan tourné au nord ne reçoit aucune pose (le solveur n'en
 *  propose pas), donc ce qui tient POUR L'UTILISATEUR y est 0 — jamais le compte géométrique du pavage. Lu par la note du besoin
 *  (`syncNeedControl`) comme par la note du pan : les deux écrivent la même valeur. */
export const tiennentSurPan = (fitCount: number, nordique: boolean): number => (nordique ? posesTenues() : fitCount); // pan ouest : la pose tenue, jamais 0 sous une pose

/** La phrase « Panneaux qui tiennent : N. » de la note du pan en pente ; à 0, elle dit la raison en clair (le message du motif du
 *  pan, le même que la note du besoin) ; sur un pan nord sans motif, la raison générale. */
export function phrasePanneauxTiennent(tiennent: number, nordique: boolean, motif: MotifPanVide | null, lieu = ''): string {
  if (tiennent > 0 || (!nordique && !motif)) return `Panneaux qui tiennent${lieu} : ${tiennent}.`;
  return `Panneaux qui tiennent${lieu} : 0 — ${motif?.message ?? 'pan orienté au nord : aucune pose proposée'}.`;
}

// — Mémoire d'atelier : un motif par pan, semée depuis le document, écrite à la sérialisation. —
const memoire = new Map<string, MotifPanVide>();
/** Lot 64 — la cause que la note du besoin MONTRE pour un pan (`optimizer.ts::motifPanActif`), notée ou non au document. */
const montres = new Map<string, MotifPanVide>();

/** Note (ou retire, `null`) le motif d'un pan ; rend le motif noté. Lot 64 — `montre` (donné par la note du besoin) :
 *  la cause qu'elle affiche, relue par `motifMontre` (la pastille), pour que rien ne la recalcule ailleurs. */
export function noterMotifPanVide(panId: string | null | undefined, motif: MotifPanVide | null, montre?: MotifPanVide | null): MotifPanVide | null {
  if (panId) { if (motif) memoire.set(panId, motif); else memoire.delete(panId); }
  if (panId && montre !== undefined) { if (montre) montres.set(panId, montre); else montres.delete(panId); }
  return motif;
}

/** Lot 64 — la cause que la note du besoin montre pour ce pan (`null` : elle n'en montre aucune). */
export const motifMontre = (panId: string | null | undefined): MotifPanVide | null => (panId ? montres.get(panId) ?? null : null);

/** À L'OUVERTURE — la mémoire repart de ce que le document porte (rien ⇒ mémoire vide). */
export function semerMotifsDepuisDocument(json: unknown): void {
  memoire.clear(); montres.clear();
  const brut = (json as Record<string, unknown> | null | undefined)?.[CLE_MOTIFS_PANS_VIDES];
  if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return;
  for (const [id, m] of Object.entries(brut as Record<string, MotifPanVide>)) {
    if (m && typeof m.code === 'string' && typeof m.message === 'string') memoire.set(id, JSON.parse(JSON.stringify(m)));
  }
}

/** ACAL1970 — la pose d'un pan (positions et faces, sans numéros) : la même empreinte que
 *  `prefill.ts::pansPavesDansLaSession` (ACAL307) pour dire « pavé dans la session ». */
const empreintePose = (panels: unknown): string => JSON.stringify((Array.isArray(panels) ? panels : [])
  .map((p: { cx?: number; cy?: number; face?: string }) => [p?.cx, p?.cy, p?.face ?? null]));

/** ACAL1970 — un pan que la session n'a ni retouché ni re-résolu par un geste : même forme, même besoin et même
 *  pose que dans le document relu (ACAL31). Son motif repart TEL QU'IL A ÉTÉ LU (présent ou absent) : la
 *  résolution de fond de l'ouverture peut le montrer à l'écran, jamais l'écrire ni l'effacer. */
function panInchange(z: Record<string, unknown>, rz: Record<string, unknown> | undefined): boolean {
  if (!rz) return false;
  const meme = (k: string) => JSON.stringify(z[k] ?? null) === JSON.stringify(rz[k] ?? null);
  const besoin = (z.neededAuto === true && rz.neededAuto === true) || meme('neededPanels');
  return ['vertices', 'roofType', 'pitchDeg', 'facingAzimuthDeg', 'neededAuto'].every(meme) && besoin
    && empreintePose((z.geometry as { panels?: unknown } | undefined)?.panels) === empreintePose((rz.geometry as { panels?: unknown } | undefined)?.panels);
}

/** ACAL549 (lot 17) — les entrées RACINE qui entrent dans le motif (retrait de rive, zones d'exclusion, seuil d'accès
 *  solaire) sont-elles celles du document relu ? Sinon aucun pan n'est « inchangé » : son motif lu serait périmé. */
function racinesInchangees(cible: Record<string, unknown>, relu: Record<string, unknown>): boolean {
  const seuil = (d: Record<string, unknown>) => (d.optimisation as { seuilAccesSolaire?: unknown } | undefined)?.seuilAccesSolaire ?? null;
  return JSON.stringify(cible.setbacksM ?? null) === JSON.stringify(relu.setbacksM ?? null)
    && JSON.stringify(cible.exclusionZones ?? null) === JSON.stringify(relu.exclusionZones ?? null) && seuil(cible) === seuil(relu);
}

/** À LA SÉRIALISATION — un motif par pan VIDE du dessin ; aucun ⇒ la clé est retirée. ACAL1970 — `relu` (le
 *  document rouvert) : un pan inchangé garde le motif LU ; seul un pan touché dans la session écrit le sien. */
export function ecrireMotifsDansDocument(layout: unknown, relu?: Record<string, unknown> | null): boolean {
  const cible = layout as Record<string, unknown> | null | undefined;
  if (!cible || typeof cible !== 'object') return false;
  const sortie: Record<string, MotifPanVide> = {};
  const racines = relu != null && racinesInchangees(cible, relu);
  const lus = (relu?.[CLE_MOTIFS_PANS_VIDES] ?? {}) as Record<string, MotifPanVide>;
  const zonesRelues = new Map((Array.isArray(relu?.zones) ? (relu!.zones as Array<Record<string, unknown>>) : [])
    .map((z) => [z?.id, z]));
  for (const z of Array.isArray(cible.zones) ? (cible.zones as Array<Record<string, unknown>>) : []) {
    const g = (z?.geometry ?? {}) as { count?: number; panels?: unknown[] };
    const garni = Number(g.count) > 0 || (Array.isArray(g.panels) && g.panels.length > 0);
    const inchange = racines && relu != null && typeof z?.id === 'string' && panInchange(z, zonesRelues.get(z.id));
    const m = typeof z?.id === 'string' ? (inchange ? lus[z.id] : memoire.get(z.id)) : undefined;
    if (m && (inchange || !garni)) sortie[z.id as string] = JSON.parse(JSON.stringify(m));
  }
  if (Object.keys(sortie).length === 0) { delete cible[CLE_MOTIFS_PANS_VIDES]; return false; }
  cible[CLE_MOTIFS_PANS_VIDES] = sortie;
  return true;
}

const nombre = (n: number): string => new Intl.NumberFormat('fr-FR').format(n);
/** Lot 90 (ACAL1347) — sans cible, ce qui est VRAIMENT posé : une pose dessinée rouverte à l'identique (500 panneaux) n'est pas
 *  « on pose ce qui tient (400) », le compte de la grille automatique. */
export const ceQuiEstPose = (tient: number, dessines?: number): string => (dessines == null || dessines === tient
  ? `on pose ce qui tient (${nombre(tient)})`
  : `la pose dessinée garde ${compte(dessines, 'panneau')} (la grille automatique : ${nombre(tient)})`);
