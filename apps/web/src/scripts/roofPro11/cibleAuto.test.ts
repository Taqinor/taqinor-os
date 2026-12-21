// Tests sortis de optimizer.test.ts (fichier gelé, C20) : cible posée d'elle-même (ACAL1331) et carte de densité (ACAL1919).
import { describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { type Ctx } from './context';
import { clampNeeded, createOptimizer } from './optimizer';
import { cibleDepuisCarte, phraseCible } from './cibleProduction';
import { hydrateFromDevis, serializeLayout, type DevisPayload } from './prefill';
import { rectRing } from './harnaisAtelier';
import { createLayoutState } from '../../lib/layoutVariability';
import { heriterDuPanDecoupe } from './tailleAuto';
import { decouperContour } from './formesToit';
import { depsQuiNotent } from './montageOptimiseur.testutil';

// ACAL1331 + ACAL1448 (D-ACAL-76 « dimensionner », 23/11/2026) — un calepinage VIERGE de l'atelier ERP se pose, dès que son
// toit est fermé, à la taille de la cible servie (celle du devis lié, sinon celle tirée de la facture du lead), et l'écran
// le DIT ; le commercial ajuste ; une pose tenue n'est jamais re-posée (ACAL1900) ; le site public ne change pas.
describe('ACAL1331 — la taille de la cible posée d’elle-même sur un calepinage vierge, et dite', () => {
  // les mots que l'ERP pose dans le payload (contexteAtelier.js : LIBELLES_SOURCE_CIBLE et sa forme « d'après »)
  const motsDeLaCarte: Record<string, { libelleOrigineCible: string; libelleApresOrigineCible: string }> = {
    factures: { libelleOrigineCible: 'Factures du lead', libelleApresOrigineCible: 'les factures du lead' },
    devis: { libelleOrigineCible: 'Devis lié', libelleApresOrigineCible: 'le devis lié' },
    lead: { libelleOrigineCible: 'Taille souhaitée sur la fiche du lead', libelleApresOrigineCible: 'la taille souhaitée sur la fiche du lead' },
  };
  const payload = (origineCible: string | null, roofLayout: unknown = null) => ({
    id: null, geometrie: { roof_layout: roofLayout, roof_point: null, roof_outline: null },
    cible: { panneaux: 8, panel_watt: 710, scenario: null }, cibleVendue: origineCible === 'devis', origineCible,
    ...(motsDeLaCarte[origineCible ?? ''] ?? {}),
  });
  /** Boot d'un plat `l × p` m depuis le payload de l'atelier (`hydrateFromDevis`, cible imposée au pan unique comme
   *  `imposeTarget`), puis `close()` : le premier rendu de l'optimiseur. */
  const fermer = (l: number, p: number, opts: Record<string, unknown>) => {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body><p id="rp9-need-note"></p><dd id="rp9-reco-kwc"></dd><tbody id="rp9-compare"></tbody></body>').window.document;
    const h = hydrateFromDevis((opts.hydrate as { devis?: DevisPayload } | undefined)?.devis ?? null);
    const vertices = rectRing(l, p);
    const [cLng, cLat] = [(vertices[0][0] + vertices[2][0]) / 2, (vertices[0][1] + vertices[2][1]) / 2];
    const pan = { id: 'z1', label: 'Zone 1', vertices, obstacles: [], roofType: 'flat' };
    const ctx = {
      closed: true, vertices, roofType: 'flat', areas: [pan], activeAreaId: 'z1', activeArea: () => pan, opts, dom: {},
      centroid: [cLng, cLat], centroidLat: cLat, pinned: new Set<string>(), sel: { family: 'south', tilt: 'reco', orient: 'auto', azimuth: 'south', margin: 'keep' },
      v4YieldCache: new Map(), overhangM: 0, documentRelu: h.documentRelu, batiments: [], environment: [], shadeObstructions: [], obstacles: [],
      neededAuto: h.neededAuto, neededPanels: h.neededPanels ?? 0, devisMode: true, cibleVendue: h.cibleVendue, panneauxDevis: h.neededPanels,
      layoutPlan: null, layoutState: null, layoutOptimalCount: 0, useRecommended: true, freeMode: false, freeState: null,
    } as unknown as Ctx;
    let dessinee = -1;
    const renderScene = vi.fn((pack: unknown, grid: { panels: unknown[] }, tiltDeg: number, family: string, maxCount: number, flush: boolean, occ?: Set<number>) => {
      dessinee = maxCount;
      if (!occ) Object.assign(ctx, { layoutPlan: { pack, grid, tiltDeg, family, flush }, layoutOptimalCount: Math.min(grid.panels.length, Math.round(maxCount)), layoutState: null });
    });
    const deps = { renderScene, paintComparison: vi.fn(), highlightRow: vi.fn(), syncProductionWindow: vi.fn(), prefillLead: vi.fn(),
      syncChips: vi.fn(), renderMatrixOptimumCard: vi.fn(), monthlyBill: () => 0, obstructionRings: () => [], obstructionClearances: () => [], setStatus: vi.fn() };
    const opt = createOptimizer(ctx, deps as unknown as Parameters<typeof createOptimizer>[1]);
    opt.liveResolveFlat(); // close() : le toit vient d'être fermé
    const note = () => document.getElementById('rp9-need-note')!.textContent ?? '';
    const kwc = () => (document.getElementById('rp9-reco-kwc')!.textContent ?? '').replace(/\s*kWc$/, '');
    return { ctx, opt, dessinee: () => dessinee, note, kwc, fin: () => { g.document = avant; } };
  };
  const ERP = (origine: string | null, roofLayout: unknown = null) => ({ chiffrage: null, rendementPvgis: null, hydrate: { devis: payload(origine, roofLayout) } });

  it('cible 8 tirée de la facture, toit qui en tient plus : 8 posés et DITS ; « + » ⇒ 9 et la phrase ne prétend plus la facture', () => {
    const a = fermer(12, 8, ERP('factures'));
    try {
      expect(a.dessinee()).toBe(8);
      expect(a.note()).toBe(`Posé d’après les factures du lead : 8 panneaux · ${a.kwc()} kWc — ajustez si besoin.`);
      a.ctx.neededPanels = 9; // « + »
      a.opt.liveResolveFlat();
      expect(a.dessinee()).toBe(9);
      expect(a.note()).not.toContain('d’après');
      expect(serializeLayout(a.ctx, null).zones[0].geometry!.count).toBe(9);
    } finally { a.fin(); }
  });

  it('pose tenue (le commercial a déplacé ou enregistré) : le recalcul de fond ne re-pose rien', async () => {
    const a = fermer(12, 8, ERP('factures'));
    try {
      const cellules = a.ctx.layoutPlan!.grid.panels;
      a.ctx.layoutState = createLayoutState(cellules, 7); // un panneau retiré à la main : 7
      await a.opt.computeMatrixPvgis();
      a.opt.liveResolveFlat(false);
      expect(serializeLayout(a.ctx, null).zones[0].geometry!.count).toBe(7);
    } finally { a.fin(); }
  });

  it('toit trop petit pour la cible : ce qui tient est posé, et l’écart est dit', () => {
    const a = fermer(5, 4, ERP('factures'));
    try {
      const n = a.dessinee();
      expect(n).toBeGreaterThan(0);
      expect(n).toBeLessThan(8);
      expect(a.note()).toMatch(new RegExp(`^Posé d’après les factures du lead : ${n} panneaux · ${a.kwc()} kWc sur 8 — seuls ${n} tiennent .+ ; ajustez si besoin\\.$`));
    } finally { a.fin(); }
  });

  it('devis lié : « Posé d’après le devis lié » ; taille souhaitée du lead : dite telle', () => {
    for (const [origine, mot] of [['devis', 'le devis lié'], ['lead', 'la taille souhaitée sur la fiche du lead']]) {
      const a = fermer(12, 8, ERP(origine));
      try {
        expect(a.dessinee()).toBe(8);
        expect(a.note().startsWith(`Posé d’après ${mot} : 8 panneaux`)).toBe(true);
      } finally { a.fin(); }
    }
  });

  it('T4-X8-012 (une cible) — la note nomme la MÊME source que la carte (même table) ; un payload sans ces mots garde le repli d’avant ; site public octet pour octet', () => {
    // la tête de la note dit la source de la carte « Cible — panneaux » (« Factures du lead ») après « d’après » : « les factures du lead »
    const a = fermer(5, 4, ERP('factures'));
    try { expect(a.note().startsWith('Posé d’après les factures du lead : ')).toBe(true); } finally { a.fin(); }
    // payload sans les mots de la table (jamais produit par l'ERP d'aujourd'hui) : le repli, texte d'avant
    const sansMots = fermer(12, 8, { chiffrage: null, rendementPvgis: null, hydrate: { devis: { ...payload('factures'), libelleOrigineCible: undefined, libelleApresOrigineCible: undefined } } });
    try { expect(sansMots.note()).toBe(`Posé d’après la facture : 8 panneaux · ${sansMots.kwc()} kWc — ajustez si besoin.`); } finally { sansMots.fin(); }
    // site public : le texte est le même avec ou sans les mots de l'ERP dans le payload (aucune note « d'après », aucun « cible »)
    const sans = fermer(12, 8, { rendementPvgis: null, hydrate: { devis: { ...payload('factures'), libelleOrigineCible: undefined, libelleApresOrigineCible: undefined } } });
    const avec = fermer(12, 8, { rendementPvgis: null, hydrate: { devis: payload('factures') } });
    try {
      expect(avec.note()).toBe(sans.note());
      expect(avec.note()).not.toMatch(/d’après|cible/);
    } finally { sans.fin(); avec.fin(); }
  });

  it('jumeaux inchangés : pose déjà enregistrée, aucune origine servie, site public', () => {
    const posee = { schema_version: 2, zones: [{ id: 'z1', vertices: rectRing(12, 8), geometry: { count: 8, panels: [{ cx: 0, cy: 0 }] } }] };
    for (const opts of [ERP('factures', posee), ERP(null), { rendementPvgis: null, hydrate: { devis: payload('factures') } }]) {
      const a = fermer(12, 8, opts);
      try { expect(a.note()).not.toContain('d’après'); } finally { a.fin(); }
    }
  });

  it('ACAL1448 — « 2 pans » sur un toit posé : le premier pan (le mieux exposé) garde la taille, tous gardent le module', () => {
    const pans = [{ id: 'area-2', neededPanels: 0, neededAuto: true }, { id: 'area-3', neededPanels: 0, neededAuto: true, existant: false }];
    heriterDuPanDecoupe({ moduleId: 'produit-710' }, { neededPanels: 5, neededAuto: false }, pans as never, true);
    expect(pans).toEqual([
      { id: 'area-2', neededPanels: 5, neededAuto: false, moduleId: 'produit-710' },
      { id: 'area-3', neededPanels: 0, neededAuto: true, existant: false, moduleId: 'produit-710' },
    ]);
    const publics = [{ id: 'area-2', neededPanels: 0, neededAuto: true }];
    heriterDuPanDecoupe({ moduleId: 'produit-710' }, { neededPanels: 5, neededAuto: false }, publics as never, false); // site public : rien
    expect(publics).toEqual([{ id: 'area-2', neededPanels: 0, neededAuto: true }]);
  });

  // ACAL1707 — l'optimiseur VIVANT : après « 2 pans » le pan chargé garde le nombre posé (4), pas le maximum du toit.
  it('ACAL1707 — « 2 pans » sur un toit à 4 panneaux : l’optimiseur repose 4 panneaux sur le pan chargé, pas le maximum', () => {
    const a = fermer(12, 8, ERP('factures'));
    try {
      a.ctx.neededPanels = 4; // la pose tenue à 4 (cible de la facture)
      a.ctx.neededAuto = false;
      a.opt.liveResolveFlat();
      expect(a.dessinee()).toBe(4);
      const vuAvant = a.opt.etatCarte();
      const v = decouperContour(a.ctx.vertices, 'gable', 22, []);
      if (!v.ok) throw new Error(v.motif);
      const pans = v.pans;
      heriterDuPanDecoupe({ moduleId: undefined }, { neededPanels: a.ctx.neededPanels, neededAuto: a.ctx.neededAuto }, pans, true);
      const p0 = pans[0];
      // ce que `loadArea(pans[0])` pose sur le contexte avant le re-calcul de l'écran
      Object.assign(a.ctx, {
        areas: pans, activeAreaId: p0.id, activeArea: () => p0, vertices: [...p0.vertices], roofType: p0.roofType, pitchDeg: p0.pitchDeg,
        facingAzimuthDeg: p0.facingAzimuthDeg, neededPanels: p0.neededPanels, neededAuto: p0.neededAuto, pitchedYieldCache: new Map(), pitchedLocks: {},
        layoutPlan: null, layoutState: null, layoutOptimalCount: 0,
      });
      a.opt.liveResolvePitched();
      expect(a.dessinee()).toBe(4);
      expect(serializeLayout(a.ctx, null).zones[0].geometry!.count).toBe(4);
      expect(vuAvant).not.toBeNull();
    } finally { a.fin(); }
  });

  // Lot 11 (rejeu R1a) — lead SANS position (pin null, contour vide, aucune pose) : le boot `applyDevisHydration` sortait
  // par `return false` sans `imposeTarget()`, `neededAuto` restait vrai et le premier toit dessiné ENSUITE se remplissait
  // au maximum (15 posés pour une cible de 6) ; « 2 pans » recopiait alors 0 / « remplir » au premier pan.
  it('lead sans position ni contour : la cible est imposée au boot, puis tenue par le toit dessiné ensuite et par « 2 pans »', () => {
    const src = readFileSync(fileURLToPath(new URL('../roof-tool-pro11.ts', import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
    const debut = src.indexOf('function applyDevisHydration(');
    const corps = src.slice(debut, src.indexOf('\n  }\n', debut));
    // la sortie « ni pose, ni contour, ni épingle » (dernier `return` du corps) impose la cible servie avant de rendre faux,
    // que ce soit en deux instructions ou en expression virgule (forme libre : seul l’ordre imposition puis faux compte)
    const finale = corps.lastIndexOf('return ');
    expect(finale).toBeGreaterThan(0);
    const avant = corps.slice(0, finale);
    const sortie = corps.slice(finale).split(';')[0];
    const impose = /imposeTarget\(\)\s*,\s*false/.test(sortie) || (/^return\s+false/.test(sortie) && /imposeTarget\(\);\s*$/.test(avant));
    expect(impose).toBe(true);
    // le toit dessiné ensuite part de l'état imposé (`hydrateFromDevis` de la cible servie, comme `imposeTarget`)
    const a = fermer(12, 8, ERP('factures'));
    try {
      expect(a.ctx.neededAuto).toBe(false);
      expect(a.dessinee()).toBe(8);
      const pans = [{ id: 'area-2', neededPanels: 0, neededAuto: true }, { id: 'area-3', neededPanels: 0, neededAuto: true }];
      heriterDuPanDecoupe(null, { neededPanels: a.ctx.neededPanels, neededAuto: a.ctx.neededAuto }, pans as never, true);
      expect(pans[0]).toEqual({ id: 'area-2', neededPanels: 8, neededAuto: false });
    } finally { a.fin(); }
  });
});

// ACAL1919 — la carte « Densité maximale (plein sud) » ne cite pas un second nombre sans le nommer.
describe('ACAL1919 — un seul nombre de panneaux par carte de recommandation', () => {
  const grandToit = rectRing(10, 7);
  it('cible posée à 5, ligne plafonnée à 5 : lot 66 — l’en-tête dit ce qui TIENT (ce que la carte pose), la raison ce seul nombre', async () => {
    const { fineGridMatrixV6 } = await import('../../lib/estimatorBrainV6');
    const { pickVariantCards } = await import('./optimizer');
    const res = fineGridMatrixV6(grandToit, 33.59, 5000, [], { neededPanelsPose: 5 });
    const carte = pickVariantCards(res).find((c) => c.id === 'south-max');
    expect(carte).toBeDefined();
    expect([carte!.row.placedCount, carte!.row.fitCount > 5]).toEqual([5, true]);
    expect(carte!.count).toBe(carte!.row.fitCount); // jamais les 5 de la ligne plafonnée au besoin
    const nombres = carte!.reason.match(/\d+(?=\s+(panneaux|tiennent|posés))/g) ?? [];
    expect(carte!.reason).toContain(`${carte!.row.fitCount} panneaux tiennent`);
    // R74-O4 — « cible » désigne la cible servie (les factures du lead, la note sous le champ) : jamais pour un autre nombre.
    expect(carte!.reason).not.toMatch(/cible|posés/i);
    expect(nombres).toEqual([String(carte!.row.fitCount)]);
  });
  it('lot 69 (ACAL547) — « Est-Ouest dos à dos » : le nombre de la carte et celui de sa raison sont ce qui TIENT, jamais la ligne plafonnée au besoin', async () => {
    const { fineGridMatrixV6 } = await import('../../lib/estimatorBrainV6');
    const { pickVariantCards } = await import('./optimizer');
    const res = fineGridMatrixV6(grandToit, 33.59, 5000, [], { neededPanelsPose: 5 });
    const carte = pickVariantCards(res).find((c) => c.id === 'eastwest');
    expect(carte).toBeDefined();
    expect(carte!.count).toBe(carte!.row.fitCount);
    expect(carte!.reason).toContain(`${carte!.row.fitCount} panneaux`);
  });

  it('quand tout ce qui tient est posé, la phrase ne dit qu’un nombre', async () => {
    const { phraseDensiteMax } = await import('./phrasesRecommandation');
    const p = phraseDensiteMax({ fitCount: 8, placedCount: 8, tiltDeg: 15, layoutLabel: 'paysage' });
    expect(p).toBe('La plus dense en plein sud : 8 panneaux tiennent à 15°, paysage.');
  });
});

// Lot 64 (point 3) — un pan où AUCUN module ne tient, sur AUCUNE ligne du balayage (2 × 1 m, même pleine rive) : la carte « Densité maximale (plein sud) » disait
// « 0 panneaux · NaN kWc · NaN kWh/an » (0 ÷ 0 dans `pickVariantCards`). Jamais « NaN » à l'écran.
describe('lot 64 — pan vide : aucune carte de variante ne dit « NaN »', () => {
  it('pan plat 2 × 1 m, module 710 Wc : chiffres finis, et le texte de la carte sans « NaN »', async () => {
    const { fineGridMatrixV6 } = await import('../../lib/estimatorBrainV6');
    const { pickVariantCards } = await import('./optimizer');
    const { texteChiffresVariante } = await import('./chiffresVariante');
    const { fmt, fmtKwc } = await import('./dom');
    const res = fineGridMatrixV6(rectRing(2, 1), 33.59, 5000, [], { moduleWatt: 710 });
    const cartes = pickVariantCards(res);
    expect(cartes.find((c) => c.id === 'south-max')?.row.placedCount).toBe(0);
    for (const c of cartes) {
      expect([c.count, c.kwc, c.annualKwh].every(Number.isFinite)).toBe(true);
      expect(`${texteChiffresVariante(c, null, null, fmt, fmtKwc)} ${c.reason}`).not.toContain('NaN');
    }
  });
});

// ACAL1903 (C3 + C4) — le sens de la pose une fois « + » au bout est celui que la phrase « au plus N » annonce ; cas du module 710 W.
describe('ACAL1903 — sens de la pose après « + » = sens annoncé', () => {
  it.each([[undefined], [710]])('ACAL1903 — plat 12 × 8 m, cible 5, module %s W : après « + », sens et compte posés = ceux annoncés', (wc) => {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body><dd id="rp9-reco-prod"></dd><p id="rp9-need-note"></p></body>').window.document;
    try {
      const vertices = rectRing(12, 8);
      const [cLng, cLat] = [(vertices[0][0] + vertices[2][0]) / 2, (vertices[0][1] + vertices[2][1]) / 2];
      const m = wc ? { id: 'produit-7', produitId: 7, libelle: `Module ${wc} W`, longueurMm: 2384, largeurMm: 1303, epaisseurMm: 33, poidsKg: 38, pmaxWc: wc, source: 'fiche' } : null;
      const catalogue = m ? { calepinage: 1, modules: [{ module: m, selectionnable: true, champs_manquants: [], motif: null }], champs_requis: [], motif_liste_vide: null } : undefined;
      const pan = { id: 'area-1', vertices, obstacles: [], roofType: 'flat', ...(m ? { moduleId: 'produit-7' } : {}) };
      const ctx = { opts: { chiffrage: null, ...(catalogue ? { modulesDisponibles: catalogue } : {}) }, centroidLat: cLat, centroid: [cLng, cLat], neededPanels: 5, neededAuto: false, batiments: [], environment: [],
        shadeObstructions: [], obstacles: [], areas: [pan], activeAreaId: 'area-1', activeArea: () => pan, vertices, roofType: 'flat', closed: true,
        pinned: new Set(), sel: { family: 'south', tilt: 'reco', orient: 'auto', azimuth: 'south', margin: 'keep' },
        v4YieldCache: new Map(), overhangM: 0, documentRelu: null, shadeAnnualFactor: 1, horizonAnnualFactor: 1, dom: {}, useRecommended: true } as unknown as Ctx;
      let dessinee = -1;
      const opt = createOptimizer(ctx, depsQuiNotent((n) => { dessinee = n; }));
      opt.liveResolveFlat();
      const max = opt.etatCarte()!.maxSens!;
      expect(max?.sens).toBeTruthy();
      const r = cibleDepuisCarte(1e6, opt.etatCarte(), clampNeeded)!;
      ctx.neededPanels = clampNeeded(Number.MAX_SAFE_INTEGER); // « + » jusqu'au bout
      opt.liveResolveFlat();
      expect(dessinee).toBe(max.n);
      expect(r.panneaux).toBe(dessinee);
      expect((ctx.liveResult as unknown as { winner: { layout: string } }).winner.layout).toBe(max.sens);
      expect(phraseCible(r)).toContain(max.sens === 'portrait' ? 'en portrait' : 'en paysage');
    } finally { g.document = avant; }
  });
});
