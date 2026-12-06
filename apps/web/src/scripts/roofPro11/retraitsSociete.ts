/**
 * ACAL562 — pose d'office, à la fermeture d'un pan, le retrait SUPPLÉMENTAIRE de la table de la
 * société (`degagements.retraits_par_arete`, ACAL561) sur chaque arête typée qui n'en porte pas.
 *
 * Discipline (la même que `jeuReglages.appliquerJeuAuPan`) : posé UNE fois, la saisie prime. Une
 * arête au `retraitM` saisi (sans marque) reste intacte ; une arête posée par la société porte
 * `retraitOrigine: 'societe'`, ce qui permet de la remplacer quand son type change. Sans table :
 * aucun changement. Une arête de type `inconnue` ou absent de la table n'en reçoit aucun.
 * Aucune valeur par défaut : seule la table saisie fait foi.
 */
import { deduceEdgeTypes, type EdgeDeductionZone, type EdgeType, type SerializedEdge } from './edges';
import { type Ctx } from './context';
import { type AreaRecord } from './types';

export type TableRetraits = Partial<Record<EdgeType, number>>;

/** La table de la société lue dans la section `degagements` servie ; vide = aucun retrait posé. */
export function lireTableRetraits(degagements: unknown): TableRetraits {
  const liste = (degagements as { retraits_par_arete?: unknown } | null | undefined)?.retraits_par_arete;
  const table: TableRetraits = {};
  if (!Array.isArray(liste)) return table;
  for (const e of liste as Array<{ type?: unknown; retrait_m?: unknown }>) {
    if (typeof e?.type === 'string' && typeof e.retrait_m === 'number' && Number.isFinite(e.retrait_m) && e.retrait_m >= 0) {
      table[e.type as EdgeType] = e.retrait_m;
    }
  }
  return table;
}

/** L'arête `saisie` (ou rien) complétée du retrait de la société pour son type ; `edges`
 *  conserve ce qui existe, `inconnues` compte les arêtes dont le type n'a pas pu être déduit. */
export function poserRetraitsSociete(
  existantes: readonly SerializedEdge[] | undefined,
  deduites: readonly SerializedEdge[],
  table: TableRetraits,
): { edges: SerializedEdge[] | undefined; inconnues: number } {
  if (!Object.keys(table).length) return { edges: existantes ? [...existantes] : undefined, inconnues: 0 };
  const parIndex = new Map<number, SerializedEdge>();
  for (const e of existantes ?? []) parIndex.set(e.index, e);
  let inconnues = 0;
  for (const d of deduites) {
    const saisie = parIndex.get(d.index);
    const type = saisie?.manuel === true ? saisie.type : d.type;
    if (type === 'inconnue') {
      inconnues += 1;
      continue;
    }
    const aSaisi = saisie?.retraitM != null && saisie.retraitOrigine !== 'societe';
    const valeur = table[type];
    if (aSaisi || valeur === undefined) continue;
    parIndex.set(d.index, { ...(saisie ?? { index: d.index, type }), type, retraitM: valeur, retraitOrigine: 'societe' });
  }
  return { edges: [...parIndex.values()].sort((a, b) => a.index - b.index), inconnues };
}

/** À la fermeture du pan ACTIF : pose les retraits de la société sur ses arêtes. Renvoie la
 *  ligne d'état à dire (types inconnus) ou `null`. */
export function poserRetraitsSurPanActif(ctx: Ctx): string | null {
  const table = lireTableRetraits(ctx.opts?.reglagesAtelier?.degagements);
  const actif = ctx.activeArea();
  if (!actif || ctx.vertices.length < 3 || !Object.keys(table).length) return null;
  const moi = zone({ vertices: ctx.vertices, roofType: ctx.roofType, facingAzimuthDeg: ctx.facingAzimuthDeg, pitchDeg: ctx.pitchDeg });
  const autres = ctx.areas.filter((a) => a.id !== actif.id).map((a) => zone(a));
  return phraseInconnues(poserSurPan(actif, moi, autres, table));
}

/** ACAL1504 — une « Forme du toit » appliquée à un pan fermé (puce choisie avant « Créer le toit », ou clic après) le
 *  REMPLACE par des pans neufs (`formesToit.ts::decouperContour`) : sans cette pose, la table de la société posée à la
 *  fermeture partait avec le pan remplacé, et les pans découpés étaient pavés contre le contour. Chaque pan de la
 *  découpe (déjà dans `ctx.areas`) reçoit la table comme à une fermeture, ses arêtes déduites contre les autres pans. */
export function poserRetraitsSurPansDecoupes(ctx: Ctx, pans: readonly AreaRecord[]): string | null {
  const table = lireTableRetraits(ctx.opts?.reglagesAtelier?.degagements);
  if (!Object.keys(table).length) return null;
  let inconnues = 0;
  for (const pan of pans) {
    if ((pan.vertices?.length ?? 0) < 3) continue;
    const autres = ctx.areas.filter((a) => a.id !== pan.id).map((a) => zone(a));
    inconnues += poserSurPan(pan, zone(pan), autres, table);
  }
  return phraseInconnues(inconnues);
}

const zone = (a: { vertices: EdgeDeductionZone['vertices']; roofType: EdgeDeductionZone['roofType']; facingAzimuthDeg: number; pitchDeg?: number }): EdgeDeductionZone => ({
  vertices: a.vertices,
  roofType: a.roofType ?? 'flat',
  facingAzimuthDeg: a.facingAzimuthDeg ?? 180,
  ...(typeof a.pitchDeg === 'number' && Number.isFinite(a.pitchDeg) ? { pitchDeg: a.pitchDeg } : {}),
});

/** Pose la table sur `pan` (arêtes de `moi` déduites contre `autres`) ; rend le nombre d'arêtes de type inconnu. */
function poserSurPan(pan: AreaRecord, moi: EdgeDeductionZone, autres: EdgeDeductionZone[], table: TableRetraits): number {
  pan.fermeSousTable = true; // lot 21 (R1) — fermé sous table, même si aucune arête n'en reçoit
  const { edges, inconnues } = poserRetraitsSociete(pan.edges, deduceEdgeTypes(moi, autres), table);
  if (edges) pan.edges = edges;
  return inconnues;
}

const phraseInconnues = (inconnues: number): string | null => (inconnues
  ? `${inconnues} arête${inconnues > 1 ? 's' : ''} de type inconnu : aucun retrait de la société posé`
  : null);
