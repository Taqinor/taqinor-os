/**
 * ACAL729 — les clés et libellés d'affectation (chaîne / MPPT) d'un module, sortis de `scene3d.ts`
 * (fichier-mur : il ne grossit pas) pour que l'atelier les lise sans importer la scène. `scene3d.ts`
 * les ré-exporte sous leurs noms d'origine.
 */
import type { AffectationMode, AffectationRow } from './scene3d';
import { cleEmplacement, modulesRendus, registreAtelier } from './numerotation'; // R3 (visuel lot 7) — les `n` du document, lus

/** Clé de groupe d'une ligne, selon le mode. `null` = module NON affecté.
 *  En mode MPPT la clé porte l'onduleur : deux onduleurs ont chacun leur entrée 1. */
export function affectationGroupKey(row: AffectationRow, mode: AffectationMode): string | null {
  if (mode === 'chaine') {
    return row.chaine == null ? null : `c${row.chaine}`;
  }
  if (row.mppt == null) return null;
  return `o${row.onduleur ?? 1}m${row.mppt}`;
}

/** Libellé lisible d'un groupe, pour la légende. */
export function affectationGroupLabel(row: AffectationRow, mode: AffectationMode): string {
  if (mode === 'chaine') return row.chaine == null ? 'Non affecté' : `Chaîne ${row.chaine}`;
  if (row.mppt == null) return 'Non affecté';
  return row.onduleur == null ? `MPPT ${row.mppt}` : `Onduleur ${row.onduleur} — MPPT ${row.mppt}`;
}

/** Libellé d'un module AFFECTÉ pour une phrase (« chaîne 2 »), `null` s'il ne l'est pas (rien d'inventé). */
export function libelleModuleAffecte(row: AffectationRow, mode: AffectationMode): string | null {
  if (affectationGroupKey(row, mode) == null) return null;
  const l = affectationGroupLabel(row, mode);
  return l.charAt(0).toLowerCase() + l.slice(1);
}

/**
 * R3 (visuel lot 7) — les numéros STABLES (`panels[].n`) d'un pan, dans l'ordre du document : MÊME
 * règle que le serveur (`production.py::numeros_des_modules`). `[]` dès qu'un panneau n'en porte pas
 * un entier > 0 ou que deux portent le même : le rang reprend alors la main, des deux côtés.
 */
export function numerosStablesDuPan(panels: readonly unknown[] | null | undefined): number[] {
  if (!Array.isArray(panels) || !panels.length) return [];
  const numeros: number[] = [];
  for (const panneau of panels) {
    const n = (panneau as { n?: unknown } | null)?.n;
    if (typeof n !== 'number' || !Number.isInteger(n) || n <= 0) return [];
    numeros.push(n);
  }
  return new Set(numeros).size === numeros.length ? numeros : [];
}

/**
 * ACAL286 — identifiant de module `<pan>#<n>` de CHAQUE cellule de lattice posée, indexé
 * PAR CELLULE (la forme que `affectationColorFn` attend). Les cellules occupées du pan, triées,
 * suivent l'ordre de `geometry.panels` que `serializeLayout` écrit ; le serveur nomme le module de
 * rang r par le `n` du r-ième panneau (`production.py::cle_de_module`).
 * R3 (visuel lot 7) — `n` vient du document absorbé par l'atelier (`registreAtelier.modules`, LECTURE
 * seule) : nommer par le rang ne retrouvait plus aucune ligne servie dès que le compteur avait grandi
 * (`area-2#2236…` servis, `area-2#1…` cherchés : aucun module teinté). `rendus` = les modules rendus du
 * pan (`numerotation.ts::modulesRendus`, ordre des instances = ordre de `cellules`). Repli sur le rang,
 * inchangé : aucun document absorbé pour ce pan (estimateur public).
 */
export function identifiantsModulesParCellule(
  cellules: readonly number[],
  libelle: string,
  rendus: readonly { cx: number; cy: number }[] | null = modulesRendus(libelle),
): (string | undefined)[] {
  const ids: (string | undefined)[] = [];
  const stockes = registreAtelier.modules(libelle);
  // R3 point 2 — appariement par EMPLACEMENT (`cleEmplacement`, la règle de `reecrireNumerosAbsorbes`) : la
  // cellule k est le module rendu k ; elle prend la clé SERVEUR du panneau stocké au même endroit (son `n`,
  // sinon son rang au document — `production.py::cle_de_module`). Aucun panneau stocké à cet endroit ⇒ aucune
  // clé (gris), jamais un rang qui pourrait être le numéro d'un autre module. L'ordre stocké ne compte plus.
  if (stockes.length && rendus && rendus.length === cellules.length) {
    const numeros = numerosStablesDuPan(stockes);
    const parPlace = new Map<string, string>();
    stockes.forEach((p, i) => {
      const place = cleEmplacement(p.cx, p.cy);
      if (!parPlace.has(place)) parPlace.set(place, `${libelle}#${numeros.length ? numeros[i] : i + 1}`);
    });
    cellules.forEach((cellule, k) => { ids[cellule] = parPlace.get(cleEmplacement(rendus[k].cx, rendus[k].cy)); });
    // ACAL1299 — au rechargement le dossier est reposé sur la lattice fraîchement pavée (re-snap au plus proche) : un
    // module rendu peut n'être qu'À QUELQUES CENTIMÈTRES de son centre stocké. Les modules restés sans clé sont alors
    // appariés, un pour un, au panneau stocké non apparié le plus proche, sous un demi-pas de pose.
    apparierAuPlusProche(stockes, rendus, cellules, ids, libelle, numeros);
    return ids;
  }
  // Sans rendu connu de ce pan : le rang trié porte le `n` du même rang (commit 4e058d760) ; sans document
  // (estimateur public), le rang — comportement d'avant, inchangé.
  const numeros = numerosStablesDuPan(stockes);
  const triees = [...cellules].sort((a, b) => a - b);
  const stables = numeros.length === triees.length ? numeros : null;
  triees.forEach((cellule, i) => {
    ids[cellule] = `${libelle}#${stables ? stables[i] : i + 1}`;
  });
  return ids;
}

/** Plus petite distance entre deux centres du pan (m), `null` s'il n'y en a pas deux : sert de pas de pose. */
function plusPetitPas(centres: readonly { cx: number; cy: number }[]): number | null {
  const tries = [...centres].sort((a, b) => a.cx - b.cx);
  let mini = Infinity;
  for (let i = 0; i < tries.length; i++) {
    for (let j = i + 1; j < tries.length && tries[j].cx - tries[i].cx < mini; j++) {
      mini = Math.min(mini, Math.hypot(tries[j].cx - tries[i].cx, tries[j].cy - tries[i].cy));
    }
  }
  return Number.isFinite(mini) && mini > 0 ? mini : null;
}

/**
 * ACAL1299 — second temps de l'appariement : chaque module rendu SANS clé prend celle du panneau stocké encore libre
 * le plus proche, à moins d'un DEMI-PAS de pose (la moitié du plus petit écart entre deux panneaux stockés : au-delà, ce
 * serait peut-être un autre module). Un pour un : un panneau stocké ne nomme jamais deux modules. Rien d'apparié ⇒ rien
 * de dit (gris), jamais un rang d'un autre module. Index par cases de la taille du demi-pas : coût proportionnel au voisinage.
 */
function apparierAuPlusProche(
  stockes: readonly { cx: number; cy: number }[],
  rendus: readonly { cx: number; cy: number }[],
  cellules: readonly number[],
  ids: (string | undefined)[],
  libelle: string,
  numeros: readonly number[],
): void {
  const pas = plusPetitPas(stockes);
  const portee = pas == null ? null : pas / 2;
  const prises = new Set<string>();
  const sansCle: number[] = [];
  cellules.forEach((cellule, k) => { const deja = ids[cellule]; if (deja) prises.add(deja); else sansCle.push(k); });
  const cle = (i: number) => `${libelle}#${numeros.length ? numeros[i] : i + 1}`;
  const libres: number[] = [];
  stockes.forEach((_, i) => { if (!prises.has(cle(i))) libres.push(i); });
  if (!libres.length || !sansCle.length) return;
  if (portee == null) {
    // Un seul panneau stocké : pas de pas de pose ; un module rendu, un panneau stocké ⇒ le même.
    if (stockes.length === 1 && rendus.length === 1) ids[cellules[sansCle[0]]] = cle(libres[0]);
    return;
  }
  const case_ = (v: number) => Math.floor(v / portee);
  const index = new Map<string, number[]>();
  for (const i of libres) {
    const c = `${case_(stockes[i].cx)}:${case_(stockes[i].cy)}`;
    (index.get(c) ?? index.set(c, []).get(c)!).push(i);
  }
  const paires: { d: number; k: number; i: number }[] = [];
  for (const k of sansCle) {
    const cx = case_(rendus[k].cx);
    const cy = case_(rendus[k].cy);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const i of index.get(`${cx + dx}:${cy + dy}`) ?? []) {
          const d = Math.hypot(stockes[i].cx - rendus[k].cx, stockes[i].cy - rendus[k].cy);
          if (d < portee) paires.push({ d, k, i });
        }
      }
    }
  }
  paires.sort((a, b) => a.d - b.d || a.k - b.k || a.i - b.i);
  const kPris = new Set<number>();
  const iPris = new Set<number>();
  for (const { k, i } of paires) {
    if (kPris.has(k) || iPris.has(i)) continue;
    kPris.add(k);
    iPris.add(i);
    ids[cellules[k]] = cle(i);
  }
}
