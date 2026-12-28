// ACAL1966 — la cause d'un pan vide quand l'anneau posable est vide, mesurée par la VRAIE chaîne
// `anneauPosableParArete` → `packConfig` → `mesurerPanVide` → `causeDuPanVide` (celle de
// `optimizer.ts::paveDuGagnant`). La phrase part telle quelle sur la planche PDF : la cause doit être VRAIE.
import { describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { createOptimizer } from './optimizer';
import { montagePlat } from './montageOptimiseur.testutil';
import { rectRing } from './harnaisAtelier';
import { packConfig } from '../../lib/estimatorBrainV2';
import { anneauPosableParArete } from '../../lib/estimatorBrainV7';
import { cotesDePavage } from '../../lib/roofPro2';
import type { LngLat } from '../../lib/roof';
import { phraseBesoinRefuse, texteSurDevis } from './affichageErp';
import { STATUT_PAN_TROP_PETIT, statutSurfaceTropPetite } from './statutPanVide';
import { autreSensDe, brancherPoseDuPanActif, causeDuPanVide, ceQuiEstPose, estTraceTropGrand, motifPenteNord, noteSansBesoin, phrasePanneauxTiennent, tiennentSurPan, contourPanENU, ecrireMotifsDansDocument, mesurerPanVide, noterMotifPanVide, retraitApplique, semerMotifsDepuisDocument } from './motifPanVide';

const MODULE = cotesDePavage(undefined);
const LAT = 33.57;
const C = Math.cos((LAT * Math.PI) / 180);
const pt = (dx: number, dy: number): LngLat => [-7.6 + dx / (111320 * C), LAT + dy / 111320];
const rect = (l: number, h: number): LngLat[] => [pt(0, 0), pt(l, 0), pt(l, h), pt(0, h)];

/** Le pan, ses retraits d'arête (rang → m) et le retrait de rive R, par la chaîne de `paveDuGagnant`. */
function motif(pan: LngLat[], retraitsParArete: Record<number, number>, R: number) {
  const anneau = anneauPosableParArete([...pan], retraitsParArete);
  const pack = packConfig(anneau, LAT, { family: 'south', tiltDeg: 13, setbackM: R });
  expect(pack.best.count).toBe(0);
  return causeDuPanVide(mesurerPanVide(pack, pack.best, retraitApplique(undefined, R), MODULE, null,
    contourPanENU(pan), retraitsParArete));
}

describe('ACAL1966 — pan vide, anneau posable et retraits d\'arête', () => {
  it('A — pan 6 × 3 m, retraits d\'arête 1,60 m sur les deux longs côtés : anneau vide, la cause nomme ces retraits', () => {
    const m = motif(rect(6, 3), { 0: 1.6, 2: 1.6 }, 0.5);
    expect(m.code).toBe('retrait_rive');
    expect(m.message).toBe('Aucun module : les retraits saisis sur 2 arêtes (1,60 m et 1,60 m) ne laissent aucune surface posable sur ce pan de 3,00 m de large');
    expect(m.message).not.toContain('ne tient pas');
    expect(m.mesures).toMatchObject({ retraitM: 0.5, largeurPanM: 3, largeurUtileM: 0 });
  });

  it('B — anneau rogné à 1,60 m par les retraits d\'arête : la phrase d\'avant, mesurée sur l\'anneau', () => {
    const m = motif(rect(6, 3), { 0: 0.7, 2: 0.7 }, 0.5);
    expect(m.code).toBe('retrait_rive');
    expect(m.message).toBe('Aucun module : le retrait de rive (0,50 m de chaque côté) ne laisse que 0,60 m sur 1,60 m de large, et le panneau en demande au moins 1,30 m (son petit côté) ; sur cette largeur le retrait ne doit pas dépasser 0,14 m, ou il faut un panneau plus étroit');
  });

  it('C — aucun retrait d\'arête : phrase inchangée', () => {
    const m = motif(rect(6, 1.8), {}, 0.5);
    expect(m.message).toBe('Aucun module : le retrait de rive (0,50 m de chaque côté) ne laisse que 0,80 m sur 1,80 m de large, et le panneau en demande au moins 1,30 m (son petit côté) ; sur cette largeur le retrait ne doit pas dépasser 0,24 m, ou il faut un panneau plus étroit');
  });

  // Besoin 3 (lot 69) — la phrase dit POURQUOI : ce qui reste contre ce que le panneau demande, valeurs de la fiche du module.
  it('retrait 0,10 m sur 1,50 m : « 1,300 m » contre « 1,303 m » (jamais « 1,30 » contre « 1,30 »), et le retrait à ne pas dépasser', () => {
    const m = causeDuPanVide({ largeurPanM: 1.5, retraitM: 0.1, coteCourtM: 1.303, coteLongM: 2.384, aireM2: 4.5, surfacePosableM2: 3, candidats: 0, seuil: null, ecartes: 0 });
    expect(m.code).toBe('retrait_rive');
    expect(m.message).toBe('Aucun module : le retrait de rive (0,10 m de chaque côté) ne laisse que 1,300 m sur 1,50 m de large, et le panneau en demande au moins 1,303 m (son petit côté) ; sur cette largeur le retrait ne doit pas dépasser 0,09 m, ou il faut un panneau plus étroit');
  });
  it('pan plus étroit que le panneau : aucun conseil de retrait (même sans retrait rien ne tient), seulement un panneau plus étroit', () => {
    const m = causeDuPanVide({ largeurPanM: 1.2, retraitM: 0.1, coteCourtM: 1.303, coteLongM: 2.384, aireM2: 3.6, surfacePosableM2: 2, candidats: 0, seuil: null, ecartes: 0 });
    expect(m.message).toBe('Aucun module : le retrait de rive (0,10 m de chaque côté) ne laisse que 1,00 m sur 1,20 m de large, et le panneau en demande au moins 1,30 m (son petit côté) ; même sans retrait ce pan est trop étroit : il faudrait un panneau plus étroit');
    expect(m.message).not.toContain('ne doit pas dépasser');
  });

  it('anneau posable vide sans contour ⇒ « aucune surface posable », jamais « ne laisse que 0,00 m sur 0,00 m »', () => {
    const pack = { ringENU: [], areaM2: 0, usableAreaM2: 0 } as unknown as Parameters<typeof mesurerPanVide>[0];
    const grille = { panels: [] } as unknown as Parameters<typeof mesurerPanVide>[1];
    const m = causeDuPanVide(mesurerPanVide(pack, grille, retraitApplique(undefined, 0.8), MODULE, null));
    expect(m.code).toBe('retrait_rive');
    expect(m.message).toBe('Aucun module : le retrait de rive (0,80 m de chaque côté) ne laisse aucune surface posable sur ce pan');
    expect(m.message).not.toContain('anneau'); // ACAL1504 — jamais un mot interne à l'écran
    expect(m.message).not.toContain('0,00 m sur 0,00 m');
    expect(m.mesures).toMatchObject({ retraitM: 0.8, largeurPanM: 0, largeurUtileM: 0 });
  });

  it('anneau vide + contour du pan, sans retrait d\'arête ⇒ le message cite la largeur du pan (R suffit à le vider)', () => {
    const pack = { ringENU: [], areaM2: 0, usableAreaM2: 0 } as unknown as Parameters<typeof mesurerPanVide>[0];
    const grille = { panels: [] } as unknown as Parameters<typeof mesurerPanVide>[1];
    const m = causeDuPanVide(mesurerPanVide(pack, grille, retraitApplique(undefined, 0.8), MODULE, null, [[0, 0], [3, 0], [3, 1.5], [0, 1.5]]));
    expect(m.message).toBe('Aucun module : le retrait de rive (0,80 m de chaque côté) ne laisse aucune surface posable sur ce pan de 1,50 m de large');
    expect(m.mesures).toMatchObject({ retraitM: 0.8, largeurPanM: 1.5, largeurUtileM: 0 });
  });
});

// ACAL1504 — sans besoin fixé (lead sans facture), la note ne disait que « Indiquez votre facture… » alors que 0 module
// tient : la cause mesurée passe avant la consigne dès que rien ne tient ; sinon la consigne reste.
describe('ACAL1504 — note sans besoin : la cause mesurée dès que 0 module tient', () => {
  const consigne = 'Indiquez votre facture pour dimensionner le nombre de panneaux.';
  it('0 module tient (pan 6 × 1,8 m, retrait 0,50 m) → la note dit le retrait de rive', () => {
    const m = motif(rect(6, 1.8), {}, 0.5);
    expect(noteSansBesoin(consigne, 0, m)).toBe('Aucun module : le retrait de rive (0,50 m de chaque côté) ne laisse que 0,80 m sur 1,80 m de large, et le panneau en demande au moins 1,30 m (son petit côté) ; sur cette largeur le retrait ne doit pas dépasser 0,24 m, ou il faut un panneau plus étroit.');
  });
  it('des modules tiennent, ou aucune cause mesurée → la consigne reste', () => {
    expect(noteSansBesoin(consigne, 12, motif(rect(6, 1.8), {}, 0.5))).toBe(consigne);
    expect(noteSansBesoin(consigne, 0, null)).toBe(consigne);
  });

  it('Lot 90 — une pose dessinée rouverte à l’identique (500) n’est pas « on pose ce qui tient (400) »', () => {
    expect(ceQuiEstPose(400, 500)).toBe('la pose dessinée garde 500 panneaux (la grille automatique : 400)');
    expect(ceQuiEstPose(400)).toBe('on pose ce qui tient (400)');
    expect(ceQuiEstPose(400, 400)).toBe('on pose ce qui tient (400)');
  });
});

// Lot 13 (seuil) — le sens de pose est choisi AVANT le seuil : quand le seuil vide le sens retenu alors que l'AUTRE
// sens pose encore des panneaux sous ce même seuil, la cause le dit (le choix automatique du sens ne change pas).
describe('Lot 13 — pan vidé par le seuil : la cause dit ce que l’autre sens poserait', () => {
  const pack = packConfig(rect(10, 7), LAT, { family: 'south', tiltDeg: 13 });
  const sousSeuil = (grille: typeof pack.portrait, autre: ReturnType<typeof autreSensDe>) => causeDuPanVide(
    mesurerPanVide(pack, grille, null, MODULE, { ecartes: grille.panels.map((_, i) => i), seuilApplique: 0.98 }), () => autre);

  it('portrait vidé, paysage en pose 5 sous ce seuil ⇒ « en paysage, 5 panneaux tiennent sous ce seuil »', () => {
    const autre = autreSensDe(pack, pack.portrait, (g) => (g === pack.landscape ? 5 : 0));
    expect(autre).toEqual({ sens: 'landscape', n: 5 });
    const m = sousSeuil(pack.portrait, autre);
    expect(m.code).toBe('seuil_acces_solaire');
    expect(m.message).toBe(`Aucun module : le seuil d'accès solaire de 98 % a écarté les ${pack.portrait.panels.length} emplacements — en paysage, 5 panneaux tiennent sous ce seuil`);
  });

  it('paysage vidé, portrait en pose 1 ⇒ singulier ; l’autre sens vidé aussi ⇒ phrase d’avant', () => {
    expect(sousSeuil(pack.landscape, autreSensDe(pack, pack.landscape, () => 1)).message).toMatch(/— en portrait, 1 panneau tient sous ce seuil$/);
    expect(sousSeuil(pack.portrait, autreSensDe(pack, pack.portrait, () => 0)).message)
      .toBe(`Aucun module : le seuil d'accès solaire de 98 % a écarté les ${pack.portrait.panels.length} emplacements`);
  });

  it('pose mixte (ni portrait ni paysage) : aucun autre sens annoncé', () => {
    expect(autreSensDe(pack, { ...pack.portrait }, () => 9)).toBeUndefined();
  });
});

describe('ACAL1966 — statutSurfaceTropPetite', () => {
  it('pan 3 × 1,5 m, retrait 0,8 m : la pastille cite la cause mesurée et la largeur', () => {
    const s = statutSurfaceTropPetite('p1', [pt(0, 0), pt(3, 0), pt(3, 1.5), pt(0, 1.5)], LAT, 0.8);
    expect(s).toContain('Aucun module : le retrait de rive');
    expect(s).toContain('1,50 m de large');
    expect(s).not.toBe(STATUT_PAN_TROP_PETIT);
  });
  it('retraits d\'arête qui vident l\'anneau : la pastille nomme ces retraits et la largeur réelle du pan', () => {
    const s = statutSurfaceTropPetite('p1', rect(6, 3), LAT, 0.5, [{ index: 0, retraitM: 1.6 }, { index: 2, retraitM: 1.6 }]);
    expect(s).toBe('Aucun module : les retraits saisis sur 2 arêtes (1,60 m et 1,60 m) ne laissent aucune surface posable sur ce pan de 3,00 m de large. Élargissez le tracé.');
  });
  it('ACAL1966 — statutSurfaceTropPetite : anneau vidé par les retraits d\'arête ⇒ la pastille nomme ces retraits et la largeur réelle du pan', () => {
    const aretes = [{ index: 0, retraitM: 1.6 }, { index: 2, retraitM: 1.6 }];
    const s = statutSurfaceTropPetite('p2', rect(6, 3), LAT, 0.5, aretes);
    expect(s).toBe('Aucun module : les retraits saisis sur 2 arêtes (1,60 m et 1,60 m) ne laissent aucune surface posable sur ce pan de 3,00 m de large. Élargissez le tracé.');
  });
  it('contour dégénéré : la phrase générique, aucune cause inventée', () => {
    expect(statutSurfaceTropPetite('p1', [pt(0, 0), pt(1, 0)], LAT, 0.8)).toBe(STATUT_PAN_TROP_PETIT);
  });
});

// ACAL549 (lot 17) — un changement d'une entrée RACINE qui entre dans le motif (retrait de rive, zones d'exclusion, seuil
// d'accès solaire) invalide le « pan inchangé » : le motif est réécrit avec la valeur courante, jamais le motif relu.
describe('ACAL549 — entrées racine du motif', () => {
  const vide = { largeurPanM: 1.5, retraitM: 0.5, coteCourtM: 1.1, coteLongM: 1.7, aireM2: 4.5, surfacePosableM2: 1, candidats: 0, seuil: null, ecartes: 0 };
  it('retrait de rive changé seul : le pan inchangé réécrit le motif courant (0,80), le relu (0,50) ne revient pas', () => {
    const ancien = causeDuPanVide(vide);
    const courant = causeDuPanVide({ ...vide, retraitM: 0.8 });
    const pan = { id: 'z1', vertices: [[0, 0]], roofType: 'flat', neededAuto: true, geometry: { count: 0 } };
    const relu = { zones: [pan], setbacksM: { lateralM: 0.5 }, motifsPansVides: { z1: ancien } };
    semerMotifsDepuisDocument(relu);
    noterMotifPanVide('z1', courant);
    const memeRacine: Record<string, unknown> = { zones: [pan], setbacksM: { lateralM: 0.5 } };
    ecrireMotifsDansDocument(memeRacine, relu);
    expect(memeRacine.motifsPansVides).toEqual({ z1: ancien }); // rien n'a changé : le motif lu est gardé
    for (const racine of [{ setbacksM: { lateralM: 0.8 } }, { setbacksM: { lateralM: 0.5 }, exclusionZones: [{ id: 'x' }] },
      { setbacksM: { lateralM: 0.5 }, optimisation: { seuilAccesSolaire: 0.9 } }]) {
      const doc: Record<string, unknown> = { zones: [pan], ...racine };
      ecrireMotifsDansDocument(doc, relu);
      expect(doc.motifsPansVides).toEqual({ z1: courant });
    }
    semerMotifsDepuisDocument({});
  });
});

describe('ACAL1966 — appelant optimizer.ts::motifPanActif : largeur réelle du pan quand l\'anneau est vide', () => {
  it('ACAL1966 — la note du pan actif dit les retraits d\'arête saisis et la largeur réelle (3,00 m), jamais « 0,00 m sur 0,00 m »', () => {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body><p id="rp9-need-note"></p><tbody id="rp9-compare"></tbody></body>').window.document;
    try {
      const { ctx, pan, deps } = montagePlat(rectRing(6, 3), { chiffrage: null, rendementPvgis: null }, 6);
      (pan as unknown as { edges: unknown[] }).edges = [{ index: 0, retraitM: 1.6 }, { index: 2, retraitM: 1.6 }];
      const retraits = { lateralM: 0.5, extremityM: 0.5, parapetM: 0.5, jointM: 0 };
      createOptimizer(ctx, { ...deps, setbacksOf: () => retraits } as unknown as Parameters<typeof createOptimizer>[1]).liveResolveFlat();
      const note = g.document!.getElementById('rp9-need-note')!.textContent ?? '';
      expect(note).toContain('Aucun module : les retraits saisis sur 2 arêtes (1,60 m et 1,60 m) ne laissent aucune surface posable sur ce pan de 3,00 m de large.');
      expect(note).not.toContain('0,00 m sur 0,00 m');
    } finally { g.document = avant; }
  });
});

// ACAL549 — le toit PLAT : la note de « Panneaux nécessaires » dit la phrase exacte ET le motif part au document.
describe('ACAL549 — pan plat 3 × 1,5 m, retraits 0,80 m, besoin 6 : phrase d’écran et motifsPansVides', () => {
  it('ACAL549 — la note affiche la cause en toutes lettres ; l’écriture du document porte retrait_rive avec ses mesures', () => {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body><p id="rp9-need-note"></p><tbody id="rp9-compare"></tbody></body>').window.document;
    try {
      const { ctx, deps } = montagePlat(rectRing(3, 1.5), { chiffrage: null, rendementPvgis: null }, 6);
      const retraits = { lateralM: 0.8, extremityM: 0.8, parapetM: 0.8, jointM: 0 };
      createOptimizer(ctx, { ...deps, setbacksOf: () => retraits } as unknown as Parameters<typeof createOptimizer>[1]).liveResolveFlat();
      const note = g.document!.getElementById('rp9-need-note')!.textContent ?? '';
      expect(note).toContain('Aucun module : le retrait de rive (0,80 m de chaque côté) ne laisse que 0,00 m sur 1,50 m de large, et le panneau en demande au moins 1,30 m (son petit côté) ; sur cette largeur le retrait ne doit pas dépasser 0,09 m, ou il faut un panneau plus étroit.');
      const doc: Record<string, unknown> = { zones: [{ id: 'z1', geometry: { count: 0 } }] };
      expect(ecrireMotifsDansDocument(doc)).toBe(true);
      const m = (doc.motifsPansVides as Record<string, { code: string; mesures: Record<string, number> }>).z1;
      expect(m.code).toBe('retrait_rive');
      expect(m.mesures).toMatchObject({ retraitM: 0.8, largeurPanM: 1.5, largeurUtileM: 0 });
    } finally { g.document = avant; }
  });
});

// ACAL1966 (clause manquante) — l'appelant de production `optimizer.ts::motifPanActif` passe le CONTOUR du pan et les
// retraits d'arête : sans eux la note redirait « aucune surface posable » sans la largeur réelle du pan, ni les retraits.
describe('ACAL1966 — la note de l\'optimiseur d\'un pan dont les retraits d\'arête vident l\'anneau', () => {
  it('pan 6 × 3 m, retraits d\'arête 1,60 m sur les deux longs côtés : la note nomme les retraits et la largeur réelle du pan', () => {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body><p id="rp9-need-note"></p><tbody id="rp9-compare"></tbody></body>').window.document;
    try {
      const { ctx, pan, deps } = montagePlat(rectRing(6, 3), { chiffrage: null, rendementPvgis: null }, 6);
      (pan as unknown as { edges: unknown }).edges = [{ index: 0, retraitM: 1.6 }, { index: 2, retraitM: 1.6 }];
      const retraits = { lateralM: 0.5, extremityM: 0.5, parapetM: 0.5, jointM: 0 };
      createOptimizer(ctx, { ...deps, setbacksOf: () => retraits } as unknown as Parameters<typeof createOptimizer>[1]).liveResolveFlat();
      const note = g.document!.getElementById('rp9-need-note')!.textContent ?? '';
      expect(note).toContain('les retraits saisis sur 2 arêtes (1,60 m et 1,60 m) ne laissent aucune surface posable sur ce pan de 3,00 m de large');
      expect(note).not.toContain('0,00 m sur 0,00 m');
    } finally { g.document = avant; }
  });
});

// ACAL549 (besoin à 0) — sans besoin fixé, la cause est MESURÉE pour la note (ACAL1504) mais n'est PAS notée au
// document : `optimizer.ts::motifPanActif` ne note le motif que si `ctx.neededPanels > 0`.
describe('ACAL549 — pan plat 3 × 1,5 m, retraits 0,80 m, besoin 0 : la note nomme le retrait, aucun motif au document', () => {
  it('ACAL549 — besoin 0 : la note dit le retrait de rive ; motifsPansVides n’est pas écrit', () => {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body><p id="rp9-need-note"></p><tbody id="rp9-compare"></tbody></body>').window.document;
    semerMotifsDepuisDocument({});
    try {
      const { ctx, deps } = montagePlat(rectRing(3, 1.5), { chiffrage: null, rendementPvgis: null }, 0);
      const retraits = { lateralM: 0.8, extremityM: 0.8, parapetM: 0.8, jointM: 0 };
      createOptimizer(ctx, { ...deps, setbacksOf: () => retraits } as unknown as Parameters<typeof createOptimizer>[1]).liveResolveFlat();
      const note = g.document!.getElementById('rp9-need-note')!.textContent ?? '';
      expect(note).toContain('Aucun module : le retrait de rive (0,80 m de chaque côté)');
      expect(note).toContain('1,50 m de large');
      const doc: Record<string, unknown> = { zones: [{ id: 'z1', geometry: { count: 0 } }] };
      ecrireMotifsDansDocument(doc);
      expect(doc.motifsPansVides).toBeUndefined();
    } finally { g.document = avant; semerMotifsDepuisDocument({}); }
  });
});

// Lot 64 — geste rejoué : pan plat 3 × 1,5 m, retraits latéral / extrémité / acrotère à 0,80 m, besoin 4. La note du besoin
// (`motifPanActif`) dit 0,80 ; puis `roof-tool-pro11.ts::recompute` appelle `statutSurfaceTropPetite` avec `setbackOf()` = 0,50
// (le retrait unique). La pastille et la clé rangée doivent reprendre la cause MONTRÉE, jamais un second calcul à 0,50.
describe('lot 64 — la cause rangée et la barre d’état sont celles de la note du besoin', () => {
  const geste = () => {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body><p id="rp9-need-note"></p><tbody id="rp9-compare"></tbody></body>').window.document;
    semerMotifsDepuisDocument({});
    try {
      const ring = rectRing(3, 1.5);
      const { ctx, deps } = montagePlat(ring, { chiffrage: null, rendementPvgis: null }, 4);
      const retraits = { lateralM: 0.8, extremityM: 0.8, parapetM: 0.8, jointM: 0 };
      createOptimizer(ctx, { ...deps, setbacksOf: () => retraits } as unknown as Parameters<typeof createOptimizer>[1]).liveResolveFlat();
      const note = g.document!.getElementById('rp9-need-note')!.textContent ?? '';
      const statut = statutSurfaceTropPetite('z1', ring, ctx.centroidLat, 0.5);
      const doc: Record<string, unknown> = { zones: [{ id: 'z1', geometry: { count: 0 } }] };
      ecrireMotifsDansDocument(doc);
      return { note, statut, motif: (doc.motifsPansVides as Record<string, { message: string; mesures: Record<string, number> }>).z1 };
    } finally { g.document = avant; semerMotifsDepuisDocument({}); }
  };
  it('point 1 — la clé `motifsPansVides` rangée est la cause que la note montre (0,80 m), pas 0,50', () => {
    const { note, motif } = geste();
    expect(note).toContain('Aucun module : le retrait de rive (0,80 m de chaque côté) ne laisse que 0,00 m sur 1,50 m de large, et le panneau en demande au moins 1,30 m (son petit côté) ; sur cette largeur le retrait ne doit pas dépasser 0,09 m, ou il faut un panneau plus étroit');
    expect(note).toContain(motif.message);
    expect(motif.mesures).toMatchObject({ retraitM: 0.8, largeurUtileM: 0 });
  });
  it('point 2 — la barre d’état (et le toast de la carte) dit la même cause que la note, avec 0,80 m', () => {
    const { note, statut, motif } = geste();
    expect(statut).toBe(`${motif.message}. Élargissez le tracé.`);
    expect(note).toContain(statut.replace(' Élargissez le tracé.', ''));
    expect(statut).not.toContain('0,50 m');
  });
});

// Lot 64 point 5 — le chemin d'ENREGISTREMENT : `prefill.ts::serializeLayout` → `ecrireOptimisationDansDocument` →
// `ecrireMotifsDansDocument`. Pan plat 3 × 1,5 m, retraits 0,80 m : avec un besoin, la clé part au document ; sans besoin
// (ni facture ni cible), la note montre la cause mais la clé n'est PAS écrite (ACAL549) — d'où un POST sans `motifsPansVides`.
describe('lot 64 point 5 — serializeLayout porte motifsPansVides seulement si un besoin est fixé', () => {
  it.each([[4, true], [0, false]])('besoin %i : motifsPansVides écrit = %s', async (besoin, ecrit) => {
    const { serializeLayout } = await import('./prefill');
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body><p id="rp9-need-note"></p><tbody id="rp9-compare"></tbody></body>').window.document;
    semerMotifsDepuisDocument({});
    try {
      const { ctx, deps } = montagePlat(rectRing(3, 1.5), { chiffrage: null, rendementPvgis: null }, besoin);
      const retraits = { lateralM: 0.8, extremityM: 0.8, parapetM: 0.8, jointM: 0 };
      createOptimizer(ctx, { ...deps, setbacksOf: () => retraits } as unknown as Parameters<typeof createOptimizer>[1]).liveResolveFlat();
      expect(g.document!.getElementById('rp9-need-note')!.textContent).toContain('le retrait de rive (0,80 m de chaque côté)');
      const doc = serializeLayout(ctx as never, 0) as Record<string, unknown>;
      const motifs = doc.motifsPansVides as Record<string, { mesures: Record<string, number> }> | undefined;
      if (ecrit) expect(motifs?.[ctx.activeAreaId as string]?.mesures).toMatchObject({ retraitM: 0.8, largeurUtileM: 0 });
      else expect(motifs).toBeUndefined();
    } finally { g.document = avant; semerMotifsDepuisDocument({}); }
  });
});

describe('ACAL2167 — un tracé de plus de 10 hectares est refusé, jamais chiffré ni rangé', () => {
  const mesures = { largeurPanM: 4, retraitM: 0.5, coteCourtM: 1.1, coteLongM: 1.7, aireM2: 210_216_724_233.4,
    surfacePosableM2: 210_216_724_233.4, candidats: 0, seuil: null, ecartes: 0 };

  it('la phrase dit « tracé trop grand » et le geste, sans aucun chiffre de surface', () => {
    const m = causeDuPanVide(mesures);
    expect(m.message).toBe('Tracé trop grand : plus de 10 hectares — zoomez sur le toit et retracez-le');
    expect(m.message).not.toContain('surface posable');
    expect(m.message).not.toMatch(/\d{4}/);
    expect(estTraceTropGrand(m)).toBe(true);
  });

  it('un pan de taille de toit garde sa cause chiffrée', () => {
    const m = causeDuPanVide({ ...mesures, aireM2: 6, surfacePosableM2: 4 });
    expect(estTraceTropGrand(m)).toBe(false);
    expect(m.message).toContain('surface posable (4,0 m²)');
  });
});

// Besoin 1 et 2 (lot 69) — le champ « Panneaux nécessaires » : 0 dit en clair, la note qui suit le nombre saisi.
describe('lot 69 — champ du besoin', () => {
  it('phraseBesoinRefuse : 0 et 501 sont dits avec ce qui est admis et ce qui reste ; une saisie admise ne dit rien', () => {
    expect(phraseBesoinRefuse(0, 8)).toBe('Ce champ attend un nombre de panneaux entre 1 et 400 : « 0 » n’est pas retenu, le besoin reste à 8.');
    expect(phraseBesoinRefuse(0, 1)).toBe('Ce champ attend un nombre de panneaux entre 1 et 400 : « 0 » n’est pas retenu, le besoin reste à 1.');
    expect(phraseBesoinRefuse(0, 0)).toBe('Ce champ attend un nombre de panneaux entre 1 et 400 : « 0 » n’est pas retenu, aucun besoin n’est fixé pour l’instant.');
    expect(phraseBesoinRefuse(501, 400)).toBe('Ce champ attend un nombre de panneaux entre 1 et 400 : « 501 » dépasse le maximum, le besoin est ramené à 400.');
    for (const ok of [1, 4, 400]) expect(phraseBesoinRefuse(ok, 8)).toBeNull();
    expect(phraseBesoinRefuse(Number.NaN, 8)).toBeNull(); // champ vidé en cours de frappe : rien à refuser
  });
  it('un nombre saisi à la main (4) ≠ cible servie (8) : « 4 saisis à la main » puis la cible ; égal à la cible ou sans geste : la phrase d’avant', () => {
    const cible = { panneaux: 8, origine: 'Factures du lead' };
    expect(texteSurDevis(4, 4, true, false, null, '', cible, true)).toBe('4 posés / 4 saisis à la main · cible 8 (Factures du lead)');
    expect(texteSurDevis(4, 4, true, false, null, '', cible)).toBe('4 posés / 8 cible (Factures du lead) · 4 de moins que la cible');
    expect(texteSurDevis(8, 8, true, false, null, '', cible, true)).toBe('8 posés / 8 cible (Factures du lead)');
    expect(texteSurDevis(4, 4, true, true, 14, ' X', cible, true)).toBe('4 posés / 4 saisis à la main · cible 8 (Factures du lead) · 14 au devis X');
  });
});

describe('Pan ouest — un pan qui porte une pose ne dit jamais « 0 » ni « trop au nord »', () => {
  it('7 modules posés sur le pan : pas de motif, le compte affiché est la pose', () => {
    brancherPoseDuPanActif(() => 7);
    try {
      expect(motifPenteNord(true, 0, 7, 271.5, 30)).toBeNull();
      expect(tiennentSurPan(0, true)).toBe(7);
      expect(phrasePanneauxTiennent(tiennentSurPan(0, true), true, null)).toBe('Panneaux qui tiennent : 7.');
    } finally { brancherPoseDuPanActif(() => undefined); }
    // Sans pose sur le pan, un pan vraiment au nord garde sa cause et son 0.
    expect(motifPenteNord(true, 0, 7, 0, 30)?.code).toBe('orientation_nord');
    expect(tiennentSurPan(12, true)).toBe(0);
  });
});

// ACAL2164 — accords au singulier de la note « N posés / M » : un seul panneau posé se dit au singulier.
describe('ACAL2164 — un panneau posé se dit « 1 posé », jamais « 1 posés »', () => {
  const cible = { panneaux: 8, origine: 'Factures du lead' };
  it('toutes les formes de la note', () => {
    expect(texteSurDevis(1, 8, true, false, null)).toBe('1 posé / 8 à poser');
    expect(texteSurDevis(1, 8, false, false, null)).toBe('1 posé / 8 au devis');
    expect(texteSurDevis(1, 8, true, false, null, '', cible)).toBe('1 posé / 8 cible (Factures du lead) · 7 de moins que la cible');
    expect(texteSurDevis(1, 1, true, false, null, '', cible, true)).toBe('1 posé / 1 saisi à la main · cible 8 (Factures du lead)');
    expect(texteSurDevis(1, 400, true, false, null)).toBe('1 posé — le plus possible');
    expect(texteSurDevis(4, 8, true, false, null)).toBe('4 posés / 8 à poser');
  });
});

// ACAL2164 — accords au singulier : la note du besoin et la raison de la carte, à UN seul panneau posé.
describe('ACAL2164 — « 1 panneau », jamais « 1 panneaux »', () => {
  const ids = ['rp9-need-note', 'rp9-pitched-note', 'rp9-reco-why', 'rp9-reco-panels', 'rp9-reco-title'];
  const textes = (roofType: 'flat' | 'pitched', verrou: boolean) => {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM(`<!doctype html><body>${ids.map((id) => `<p id="${id}"></p>`).join('')}</body>`).window.document;
    try {
      const { ctx, deps } = montagePlat(rectRing(10, 8), {}, 1);
      Object.assign(ctx, { devisMode: false, roofType, pitchDeg: 22, facingAzimuthDeg: 180, pitchedYieldCache: new Map(), pitchedLocks: {},
        ...(roofType === 'pitched' ? { areas: [], activeArea: () => null } : {}) });
      if (verrou) ctx.pinned.add('orient');
      const opt = createOptimizer(ctx, { ...deps, factureCarte: () => 0 } as unknown as Parameters<typeof createOptimizer>[1]);
      if (roofType === 'flat') opt.liveResolveFlat(); else opt.liveResolvePitched();
      return ids.map((id) => g.document!.getElementById(id)!.textContent ?? '').join(' | ');
    } finally { g.document = avant; }
  };
  it.each([['flat', false], ['flat', true], ['pitched', false], ['pitched', true]] as const)('toit %s, choix tenu : %s', (toit, verrou) => {
    const lu = textes(toit, verrou);
    expect(lu).toContain('1 panneau');
    expect(lu).not.toMatch(/\b1 (panneaux|couvrent|posés)\b/);
  });
});

// ACAL2164 — le comparatif des variantes et les notes de la pose : mêmes accords à UN panneau.
describe('ACAL2164 — la carte de variante et les notes de pose à un seul panneau', () => {
  it('la ligne de chiffres dit « 1 panneau », estimée ou posée, et « 2 panneaux »', async () => {
    const { texteChiffresVariante } = await import('./chiffresVariante');
    const { motPanneaux, motPoses } = await import('./affichageErp');
    const fmt = (n: number) => String(n);
    const un = { count: 1, kwc: 0.7, annualKwh: 1200 };
    const posee = { count: 1, kwc: 0.7, annualKwh: 1200, estimee: false };
    for (const erp of [false, true, 'pompage'] as const) {
      for (const p of [null, posee, { ...posee, estimee: true }]) {
        const lu = texteChiffresVariante(un, p as never, null, fmt, fmt, erp);
        expect(lu).toContain('1 panneau ·');
        expect(lu).not.toContain('1 panneaux');
      }
    }
    expect(texteChiffresVariante({ ...un, count: 2 }, null, null, fmt, fmt)).toContain('2 panneaux ·');
    expect([motPanneaux(1), motPanneaux(2), motPoses(1), motPoses(0), motPoses(2)]).toEqual(['panneau', 'panneaux', 'posé', 'posé', 'posés']);
  });
});

// L92M (M6) — le même pan 3 × 1,5 m en TOIT EN PENTE : l'écran disait « seuls 0 tiennent en pente (toit ou obstacles) » sans nommer
// le retrait. Même phrase que le toit plat, avec les mètres vus du ciel ; un pan qui porte des panneaux n'a aucun motif.
describe('L92M (M6) — toit en pente sans panneau : la note nomme le retrait en cause', () => {
  const resoudre = (l: number, p: number, retrait: number, besoin = 6) => {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body><p id="rp9-need-note"></p><p id="rp9-pitched-note"></p><p id="rp9-reco-why"></p></body>').window.document;
    semerMotifsDepuisDocument({});
    try {
      const { ctx, deps } = montagePlat(rectRing(l, p), { chiffrage: null, rendementPvgis: null }, besoin);
      Object.assign(ctx, { roofType: 'pitched', pitchDeg: 20, facingAzimuthDeg: 180, pitchedYieldCache: new Map(), pitchedLocks: { margin: 'keep' } });
      const retraits = { lateralM: retrait, extremityM: retrait, parapetM: retrait, jointM: 0 };
      createOptimizer(ctx, { ...deps, setbacksOf: () => retraits } as unknown as Parameters<typeof createOptimizer>[1]).liveResolvePitched();
      const doc: Record<string, unknown> = { zones: [{ id: 'z1', geometry: { count: 0 } }] };
      ecrireMotifsDansDocument(doc);
      const lire = (id: string) => g.document!.getElementById(id)!.textContent ?? '';
      return { note: lire('rp9-need-note'), notePan: lire('rp9-pitched-note'), carte: lire('rp9-reco-why'), motif: (doc.motifsPansVides as Record<string, { code: string }> | undefined)?.z1 };
    } finally { g.document = avant; semerMotifsDepuisDocument({}); }
  };
  const PHRASE = /Aucun module : le retrait de rive \(0,80 m de chaque côté\) ne laisse que 0,00 m sur 1,50 m de large, et le panneau en demande au moins 1,22 m \(son petit côté, vu du ciel\)/;
  it('retrait 0,80 m : les deux notes disent la même cause, notée au document quand un besoin est fixé', () => {
    const avec = resoudre(3, 1.5, 0.8);
    expect(avec.note).toMatch(PHRASE);
    expect(avec.notePan).toMatch(PHRASE);
    expect(avec.motif?.code).toBe('retrait_rive');
    const sans = resoudre(3, 1.5, 0.8, 0);
    expect(sans.note).toMatch(PHRASE);
    expect(sans.motif).toBeUndefined();
  });
  it('un pan 10 × 8 m porte des panneaux : aucune cause dite ni notée', () => {
    const plein = resoudre(10, 8, 0.8);
    expect(plein.note + plein.notePan).not.toContain('Aucun module');
    expect(plein.motif).toBeUndefined();
    // M5 — sans PVGIS, la carte nomme la table de secours, jamais « table committée » (mot de développeur).
    expect(plein.carte).toContain('(production estimée · table de secours — PVGIS indisponible)');
  });
});
