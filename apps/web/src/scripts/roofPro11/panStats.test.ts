// CAL84 — statistiques par pan, totalisées par bâtiment puis par site. Toutes les
// colonnes sont calculées ; ce test prouve que la somme des lignes == le total.
import { describe, expect, it, vi } from 'vitest';
import { celluleSurfaceDuPan, computePanStats, computeSiteStats, hasMultipleBuildings, htmlTableSite, PANEL_FOOTPRINT_M2 } from './panStats';
import { ctxDeBase, panDeTest, ptM, rectRing } from './harnaisAtelier'; // ACAL1420
import { JSDOM } from 'jsdom'; // ACAL1420
import { createZones } from './zones'; // ACAL1420
import { type Ctx } from './context'; // ACAL1420
import { modeDuBesoinApresChargement } from './besoinDuPanVu'; // lot 69 — « Voir » un pan
import { avecPartiesCommunes, partieCommune, phraseSuperposition, sansInterdire, signalerSuperpositions, superpositions, zonesCommunes } from './recouvrementPans'; // P102-01
import { montagePlat } from './montageOptimiseur.testutil'; // P102-01
import { createOptimizer } from './optimizer'; // P102-01
import { texteSurDevis } from './affichageErp'; // P102-07
import { panneauxDesAutresPans, poserPlansEnregistres } from './poseEnregistree'; // P102-07
import { direEcartALaPose } from './panExistant'; // P102-07
import { type AreaRecord } from './types';
import { type AreaResult } from '../../lib/roofAreas';
import { type LngLat } from '../../lib/roof'; // P102-01

const zone = panDeTest;

const RESULT_OK: AreaResult = { panels: 10, kwc: 7.2, annualKwh: 12000, savingsLow: 1000, savingsHigh: 1500 };

describe('CAL84 — computePanStats', () => {
  it('la somme des lignes égale exactement le total du site', () => {
    const areas = [zone('a'), zone('b')];
    const stats = computePanStats(areas, () => RESULT_OK);
    const sumPanels = stats.pans.reduce((s, p) => s + p.panels, 0);
    const sumKwc = stats.pans.reduce((s, p) => s + p.kwc, 0);
    expect(sumPanels).toBe(stats.site.panels);
    expect(sumKwc).toBeCloseTo(stats.site.kwc, 9);
  });

  it('un pan sans panneau apparaît avec zéro panneau et une raison non vide', () => {
    const areas = [zone('a', { vertices: [] })];
    const stats = computePanStats(areas, () => null);
    expect(stats.pans[0].panels).toBe(0);
    expect(stats.pans[0].zeroReason.length).toBeGreaterThan(0);
    expect(stats.pans[0].zeroReason).toBe('toit non tracé');
  });

  it('un pan avec contour mais sans résultat calculé porte un motif différent', () => {
    const areas = [zone('a')];
    const stats = computePanStats(areas, () => null);
    expect(stats.pans[0].zeroReason).toBe('à calculer');
  });

  it('E110-7 — un pan en pente tourné au nord sans résultat dit sa cause, pas « à calculer » ; est et ouest restent à calculer', () => {
    const pan = (id: string, facingAzimuthDeg: number) => zone(id, { roofType: 'pitched', facingAzimuthDeg });
    const stats = computePanStats([pan('n', 0), pan('e', 90), pan('o', 270)], () => null);
    expect(stats.pans.map((p) => p.zeroReason)).toEqual(['aucune pose : pan tourné vers le nord', 'à calculer', 'à calculer']);
  });

  it('totalise par bâtiment quand buildingId est renseigné', () => {
    const areas = [zone('a', { buildingId: 'bat-1' }), zone('b', { buildingId: 'bat-1' }), zone('c', { buildingId: 'bat-2' })];
    const stats = computePanStats(areas, () => RESULT_OK);
    expect(hasMultipleBuildings(stats)).toBe(true);
    expect(stats.byBuilding).toHaveLength(2);
    const bat1 = stats.byBuilding.find((b) => b.buildingId === 'bat-1')!;
    expect(bat1.panels).toBe(20); // 2 pans × 10
    const bat2 = stats.byBuilding.find((b) => b.buildingId === 'bat-2')!;
    expect(bat2.panels).toBe(10);
    expect(bat1.panels + bat2.panels).toBe(stats.site.panels);
  });

  it('sans buildingId sur aucun pan, pas de sous-totaux redondants (un seul groupe)', () => {
    const areas = [zone('a'), zone('b')];
    const stats = computePanStats(areas, () => RESULT_OK);
    expect(hasMultipleBuildings(stats)).toBe(false);
  });

  it('taux d’occupation = surface panneaux posés / surface utile, calculé (jamais saisi)', () => {
    const areas = [zone('a')];
    const stats = computePanStats(areas, () => RESULT_OK);
    const p = stats.pans[0];
    expect(p.areaM2).toBeGreaterThan(0);
    expect(p.occupancyRate).toBeCloseTo((RESULT_OK.panels * PANEL_FOOTPRINT_M2) / p.areaM2, 9);
  });

  it('azimut/pente sont null pour un toit PLAT (n’a pas de sens)', () => {
    const areas = [zone('a', { roofType: 'flat' })];
    const stats = computePanStats(areas, () => RESULT_OK);
    expect(stats.pans[0].azimuthDeg).toBeNull();
    expect(stats.pans[0].pitchDeg).toBeNull();
  });
});

describe('ACAL981 — libellé du bâtiment et motif du contour', () => {
  it('un pan fermé d’aire positive ne porte pas « contour du pan non tracé » ; un contour ouvert le porte', () => {
    const ferme = computeSiteStats(computePanStats([zone('a')], () => null), []);
    expect(ferme.lignes[0].motif).not.toContain('non tracé');
    const ouvert = computeSiteStats(computePanStats([zone('a', { vertices: [] })], () => null), []);
    expect(ouvert.lignes[0].motif).toBe('contour du pan non tracé');
  });

  it('un contour de 3 sommets confondus (aire nulle) dit « aire nulle : vérifiez le contour »', () => {
    const p: [number, number] = [-7.6, 33.5];
    const stats = computeSiteStats(computePanStats([zone('a', { vertices: [p, p, p] })], () => null), []);
    expect(stats.lignes[0].motif).toBe('aire nulle : vérifiez le contour');
  });

  // ACAL1420 — le pan ACTIF se mesure sur ses sommets VIVANTS (`ctx.vertices`) : son enregistrement n'est synchronisé
  // qu'au changement de pan, et un toit tout juste fermé disait « contour du pan non tracé » à côté de ses 63 m².
  it('pan actif aux sommets vivants : aire > 0 dans le tableau Site, aucun « non tracé »', () => {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body><div id="rp9-areas"></div></body>').window.document;
    try {
      const pan = zone('area-1', { vertices: [], roofType: 'flat' }); // enregistrement périmé : le tracé vit sur ctx
      const vivants = rectRing(9, 7);
      const ctx = { ...ctxDeBase([pan]), vertices: vivants, activeArea: () => pan, closed: true, roofType: 'flat',
        liveResult: { winner: { placedCount: 10, kwc: 7.2, annualKwh: 12000, savingsLow: 1, savingsHigh: 2 }, target: 12000 },
        shadeAnnualFactor: 1, horizonAnnualFactor: 1, dom: { areasWindowEl: document.getElementById('rp9-areas') } } as unknown as Ctx;
      createZones(ctx, { setStatus: () => undefined }).renderAreasPanel();
      const ligne = document.querySelector('[data-site-ligne="area-1"]')?.textContent ?? '';
      expect(ligne).not.toContain('non tracé');
      expect(ligne).toContain('63');
      expect(document.querySelector('[data-site-total=""]')?.textContent).not.toContain('sans contour mesuré');
    } finally { g.document = avant; }
  });

  it('htmlTableSite d’un groupe sans identifiant écrit « Bâtiment 1 », jamais « Bâtiment sans id »', () => {
    const html = htmlTableSite(computeSiteStats(computePanStats([zone('a')], () => RESULT_OK), []));
    expect(html).toContain('Bâtiment 1');
    expect(html).not.toContain('sans id');
    expect(html).toContain('Total Bâtiment 1');
  });

  it('tableau Site : un pan démesuré déjà rangé (gardé) dit qu’il est conservé, jamais « redessinez » ; sa surface reste hors du total', () => {
    const pans = computePanStats([zone('fou', { vertices: [[0, 0], [10, 0], [10, 6], [0, 6]] })], () => RESULT_OK);
    const neuf = computeSiteStats(pans, []);
    expect(neuf.lignes[0].motif).toContain('redessinez');
    const garde = computeSiteStats(pans, [], undefined, new Set(['fou']));
    expect(garde.lignes[0].areaM2).toBeNull();
    expect(garde.lignes[0].motif).toContain('hectares déjà enregistré : conservé tel quel');
    expect(garde.lignes[0].motif).toContain('toute modification sera refusée');
    expect(garde.lignes[0].motif).not.toContain('redessinez');
  });

  // Un pan CONSERVÉ n'est pas un pan REFUSÉ : ni le total du site ni la cellule m² ne disent « refusée » pour lui.
  it('pan gardé : le total dit « conservée », jamais « refusée » ; la cellule m² dit « conservée, non comptée »', () => {
    const fou = [[0, 0], [10, 0], [10, 6], [0, 6]] as [number, number][];
    const pans = computePanStats([zone('fou', { vertices: fou })], () => RESULT_OK);
    const gardeSeul = computeSiteStats(pans, [], undefined, new Set(['fou'])).site;
    expect(gardeSeul.motif).toContain('1 surface conservée (tracé de plus de 10 hectares déjà enregistré, non comptée)');
    expect(gardeSeul.motif).not.toContain('refusée');
    expect(gardeSeul.motif).not.toContain('sans contour mesuré');
    expect(computeSiteStats(pans, []).site.motif).toContain('1 surface refusée (tracé de plus de 10 hectares)');
    expect(celluleSurfaceDuPan(7.4e11, true)).toContain('conservée, non comptée');
    expect(celluleSurfaceDuPan(7.4e11, true)).not.toContain('refusée (> 10 ha)');
    expect(celluleSurfaceDuPan(7.4e11)).toContain('refusée (> 10 ha)');
  });

  it('un site à la fois avec un pan gardé et un pan neuf refusé : le total compte les deux séparément', () => {
    const fou = [[0, 0], [10, 0], [10, 6], [0, 6]] as [number, number][];
    const pans = computePanStats([zone('vieux', { vertices: fou }), zone('neuf', { vertices: fou })], () => RESULT_OK);
    const motif = computeSiteStats(pans, [], undefined, new Set(['vieux'])).site.motif;
    expect(motif).toContain('1 surface refusée (tracé de plus de 10 hectares)');
    expect(motif).toContain('1 surface conservée (tracé de plus de 10 hectares déjà enregistré, non comptée)');
  });

  // Reprise R68 (4ea55a5bd, D-ACAL-232) — un pan dont les sommets sont des mètres lus comme des degrés
  // (≈ 7,4 × 10¹¹ m²) : le tableau Site refuse sa surface en clair, son occupation n'est pas calculée,
  // et le total n'additionne pas l'aire absurde ; un vrai grand toit (≈ 4 800 m²) s'affiche comme avant.
  it('tableau Site : surface absurde refusée en clair, total sans elle ; un grand toit réel garde ses m²', () => {
    const absurde = zone('fou', { vertices: [[0, 0], [10, 0], [10, 6], [0, 6]] });
    const grand = zone('grand', { vertices: rectRing(80, 60) });
    const pans = computePanStats([absurde, grand], () => RESULT_OK);
    expect(pans.pans[0].occupancyRate).toBeNull();
    const site = computeSiteStats(pans, []);
    expect(site.lignes[0].areaM2).toBeNull();
    expect(site.lignes[0].motif).toContain('surface refusée');
    expect(site.site.areaM2).toBeCloseTo(pans.pans[1].areaM2, 6);
    expect(site.site.motif).toContain('1 surface refusée');
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body></body>').window.document;
    try {
      document.body.innerHTML = htmlTableSite(site);
      const ligneFou = document.querySelector('[data-site-ligne="fou"]')?.textContent ?? '';
      expect(ligneFou).toContain('surface refusée : le tracé dépasse 10 hectares');
      expect(ligneFou).not.toMatch(/\d\s\d{3}\s\d{3}/);
      expect(document.querySelector('[data-site-ligne="grand"]')?.textContent).toMatch(/4\s800 m²/);
    } finally { g.document = avant; }
  });

  it('deux groupes dont un sans identifiant : rang par ordre, l’identifiant saisi reste tel quel', () => {
    const html = htmlTableSite(computeSiteStats(computePanStats([zone('a', { buildingId: 'bat-A' }), zone('b')], () => RESULT_OK), []));
    expect(html).toContain('bat-A');
    expect(html).toContain('Bâtiment 2');
  });
});

// ACAL1513 (K-COLONNE-ETROITE) — le tableau Site vit dans la colonne de droite (≈ 270 px) : aucune largeur minimale,
// une fiche empilée par ligne (deux cellules), et le total du SITE (modules, kWc) en tête, visible sans défiler.
describe('ACAL1513 — le tableau Site ne force aucune largeur minimale', () => {
  it('toit plat + champ au sol : aucun min-w, fiches à deux cellules, « 124,96 kWc » et « 139,36 kWc » lisibles', () => {
    const pans = computePanStats([zone('a', { buildingId: 'bat-A' })], () => ({ ...RESULT_OK, panels: 20, kwc: 14.4 }));
    const sol = { kind: 'sol', id: 'sol-1', label: 'Champ au sol', buildingId: 'bat-B', areaM2: 660, engine: { modules: 176 }, moduleWc: 710 };
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body></body>').window.document;
    try {
      document.body.innerHTML = htmlTableSite(computeSiteStats(pans, [sol]));
      const table = document.querySelector('table[data-site-stats]')!;
      expect(table.className).not.toMatch(/min-w-/);
      for (const tr of document.querySelectorAll('tbody tr')) expect(tr.children.length).toBeLessThanOrEqual(2);
      expect(document.querySelector('[data-site-ligne="sol-1"]')?.textContent).toContain('124,96 kWc');
      expect(document.querySelector('[data-site-resume]')?.textContent).toBe('Total du site : 196 modules · 139,36 kWc');
    } finally { g.document = avant; }
  });
});

// ACAL1404 — la réouverture d'un pan « existant » : la case reste cochée ET décochable, l'année et les cotes
// sont relues du pan, la liste des pans montre sa ligne (étiquette « Existant <année> »).
describe('ACAL1404 — pan existant rouvert : case, année, cotes, liste', () => {
  it('case cochée et décochable, année et cotes relues, ligne du pan dans la liste', () => {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body><div id="rp9-areas"><ul id="rp9-areas-list"></ul></div></body>').window.document;
    try {
      const pan = zone('area-1', { vertices: rectRing(9, 7), roofType: 'flat', existant: true, anneeMiseEnService: 2019 });
      const ctx = { ...ctxDeBase([pan]), closed: true, activeArea: () => pan,
        liveResult: { winner: { placedCount: 10, kwc: 7.2, annualKwh: 12000, savingsLow: 1, savingsHigh: 2 }, target: 12000 },
        shadeAnnualFactor: 1, horizonAnnualFactor: 1,
        dom: { areasWindowEl: document.getElementById('rp9-areas'), areasListEl: document.getElementById('rp9-areas-list') } } as unknown as Ctx;
      createZones(ctx, { setStatus: () => undefined }).renderAreasPanel();
      const caseEl = document.getElementById('rp9-pan-existant') as HTMLInputElement;
      expect(caseEl.checked).toBe(true);
      expect(caseEl.disabled).toBe(false);
      expect((document.getElementById('rp9-pan-annee') as HTMLInputElement).value).toBe('2019');
      expect((document.getElementById('rp9-pan-largeur') as HTMLInputElement).value).not.toBe('');
      expect((document.getElementById('rp9-pan-longueur') as HTMLInputElement).value).not.toBe('');
      expect(document.querySelectorAll('[data-area-row]')).toHaveLength(1);
      expect(document.querySelector('[data-area-row="area-1"]')?.textContent).toContain('2019');
      // décochable : le pan redevient neuf, octet pour octet
      caseEl.checked = false;
      caseEl.dispatchEvent(new document.defaultView!.Event('change', { bubbles: true }));
      expect('existant' in pan).toBe(false);
      expect('anneeMiseEnService' in pan).toBe(false);
      expect((document.getElementById('rp9-pan-existant') as HTMLInputElement).checked).toBe(false);
    } finally { g.document = avant; }
  });
});

// ACAL1404 clause 5 — dimensions relues, liste des pans visible, case décochable, sur un pan rouvert « existant ».
describe('ACAL1404 c5 : réouverture d’un pan existant — dimensions, liste, case', () => {
  it('ACAL1404 c5 : dimensions du toit relues (9 × 7 m), ligne de la liste « Existant 2019 », case décochable', () => {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body><div id="rp9-areas"><ul id="rp9-areas-list"></ul></div></body>').window.document;
    try {
      const pan = zone('area-1', { vertices: rectRing(9, 7), roofType: 'flat', existant: true, anneeMiseEnService: 2019 });
      const ctx = { ...ctxDeBase([pan]), closed: true, activeArea: () => pan,
        liveResult: { winner: { placedCount: 5, kwc: 3.6, annualKwh: 6000, savingsLow: 1, savingsHigh: 2 }, target: 6000 },
        shadeAnnualFactor: 1, horizonAnnualFactor: 1,
        dom: { areasWindowEl: document.getElementById('rp9-areas'), areasListEl: document.getElementById('rp9-areas-list') } } as unknown as Ctx;
      createZones(ctx, { setStatus: () => undefined }).renderAreasPanel();
      const dims = ['rp9-pan-largeur', 'rp9-pan-longueur'].map((id) => Number((document.getElementById(id) as HTMLInputElement).value.replace(',', '.')));
      expect(dims.slice().sort((a, b) => a - b)).toEqual([7, 9]);
      const lignes = document.querySelectorAll('[data-area-row]');
      expect(lignes).toHaveLength(1);
      expect(lignes[0].textContent).toContain('Existant 2019');
      const caseEl = document.getElementById('rp9-pan-existant') as HTMLInputElement;
      expect(caseEl.checked).toBe(true);
      expect(caseEl.disabled).toBe(false);
      caseEl.checked = false;
      caseEl.dispatchEvent(new document.defaultView!.Event('change', { bubbles: true }));
      expect('existant' in pan).toBe(false);
    } finally { g.document = avant; }
  });
});

// ACAL851 — la puissance affichée est celle du module RÉELLEMENT posé : jamais une puissance supposée.
describe('ACAL851 — deux puissances ⇒ « 14 panneaux » ; module sans puissance ⇒ « — »', () => {
  const m710 = { id: 'produit-7', produitId: 7, libelle: 'Module 710 W', longueurMm: 2384, largeurMm: 1303, epaisseurMm: 33, poidsKg: 38, pmaxWc: 710, source: 'fiche' };
  const m500 = { ...m710, id: 'produit-8', produitId: 8, libelle: 'Module 500 W', pmaxWc: 500 };
  const catalogue = { calepinage: 1, modules: [m710, m500].map((module) => ({ module, selectionnable: true, champs_manquants: [], motif: null })), champs_requis: [], motif_liste_vide: null };

  function totalDe(moduleIds: [string, string], pose?: AreaRecord['geometrieEnregistree']) {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body><div id="rp9-areas"><ul id="liste"></ul><dd id="panneaux-total"></dd><dd id="kwc-total"></dd></div></body>').window.document;
    try {
      const res = (panels: number) => ({ panels, kwc: panels * 0.72, annualKwh: 0, savingsLow: 0, savingsHigh: 0 }) as unknown as AreaRecord['result'];
      // area-1 est le pan actif, sans pose : les deux autres se lisent sur leur pose enregistrée.
      const areas = [panDeTest('area-1'), panDeTest('area-2', { moduleId: moduleIds[0], result: res(8) }), panDeTest('area-3', { moduleId: moduleIds[1], result: res(6) })];
      if (pose) { areas[0].vertices = []; areas.forEach((a) => { a.geometrieEnregistree = pose; }); poserPlansEnregistres(areas, 'area-1'); }
      const ctx = { ...ctxDeBase(areas, 'area-1'), opts: { modulesDisponibles: catalogue }, activeArea: () => areas[0], closed: true,
        dom: { areasWindowEl: document.getElementById('rp9-areas'), areasListEl: document.getElementById('liste'),
          areasTotalPanelsEl: document.getElementById('panneaux-total'), areasTotalKwcEl: document.getElementById('kwc-total') } } as unknown as Ctx;
      createZones(ctx, { recalc: vi.fn(), setStatus: vi.fn() }).renderAreasPanel();
      return document.getElementById('panneaux-total')?.textContent;
    } finally { g.document = avant; }
  }

  it('ACAL851 — deux pans de puissances différentes (710 W et 500 W) : « 14 panneaux », sans puissance unitaire', () => {
    expect(totalDe(['produit-7', 'produit-8'])).toBe('14 panneaux');
  });

  it('ACAL851 — deux pans à la même puissance : « 14 × 710 W » (la puissance unique reste dite)', () => {
    expect(totalDe(['produit-7', 'produit-7'])).toBe('14 × 710 W');
  });

  it('P102-01 — deux pans rouverts superposés : le total dit combien de panneaux sont en double', () => {
    const pose = { azimuthDeg: 0, tiltDeg: 0, family: 'south', flush: false, kwc: 1, count: 2, origin: panDeTest('x').vertices[0], panels: [{ cx: 4, cy: 4 }, { cx: 7, cy: 4 }] } as unknown as AreaRecord['geometrieEnregistree'];
    expect(totalDe(['produit-7', 'produit-7'], pose)).toBe('4 × 710 W (dont 2 en double)');
  });

  it('ACAL851 — module sans puissance : ni 720 W supposé, kWc « — »', async () => {
    const { chiffresDeLaPose, texteChiffresVariante } = await import('./chiffresVariante');
    const sansPuissance = { ...m710, pmaxWc: null };
    const pose = chiffresDeLaPose({ count: 8, kwc: 5.76, annualKwh: 1 }, sansPuissance, () => null);
    expect(pose.watt).toBeNull();
    expect(pose.kwc).toBeNull();
    const texte = texteChiffresVariante({ count: 8, kwc: 5.76, annualKwh: 1 }, pose, sansPuissance, (n) => String(n), (n) => String(n), true);
    expect(texte).toContain('8 panneaux · — ');
    expect(texte).not.toContain('5.76');
  });
});

// ACAL853 (cas « deux pans ») — le Total « Zones » = somme des pans : la zone ACTIVE avec le kWh PEINT sur sa carte
// (kWh par panneau × posés), les autres sur leur pose enregistrée. Le solveur dit 9 000 pour le pan actif, la carte 700/panneau.
describe('ACAL853 — deux pans : le Total reprend le kWh de la carte du pan actif', () => {
  function totalProduction(carte: { kwhParPanneau: number } | null) {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body><div id="rp9-areas"><ul id="liste"></ul><dd id="prod-total"></dd></div></body>').window.document;
    try {
      const autre = { panels: 5, kwc: 2.7, annualKwh: 4000, savingsLow: 0, savingsHigh: 0 } as unknown as AreaRecord['result'];
      const areas = [panDeTest('area-1', { vertices: [ptM(-5, -5), ptM(5, -5), ptM(5, 5), ptM(-5, 5)], roofType: 'flat' }), panDeTest('area-2', { result: autre })];
      const ctx = { ...ctxDeBase(areas, 'area-1'), activeArea: () => areas[0], closed: true,
        liveResult: { winner: { placedCount: 10, kwc: 5.4, annualKwh: 9000, savingsLow: 1, savingsHigh: 2 }, target: 8000 },
        shadeAnnualFactor: 1, horizonAnnualFactor: 1,
        dom: { areasWindowEl: document.getElementById('rp9-areas'), areasListEl: document.getElementById('liste'), areasTotalProdEl: document.getElementById('prod-total') } } as unknown as Ctx;
      createZones(ctx, { recalc: vi.fn(), setStatus: vi.fn(), ...(carte ? { etatCarte: () => carte } : {}) } as unknown as Parameters<typeof createZones>[1]).renderAreasPanel();
      return (document.getElementById('prod-total')?.textContent ?? '').replace(/[\s  ]/g, '');
    } finally { g.document = avant; }
  }

  it('ACAL853 — carte à 700 kWh/panneau : Total = 10 × 700 + 4 000 = 11 000 kWh/an (et non 9 000 + 4 000)', () => {
    expect(totalProduction({ kwhParPanneau: 700 })).toContain('11000kWh/an');
  });

  it('ACAL853 — carte pas encore peinte : le calcul d’avant (9 000 + 4 000 = 13 000 kWh/an)', () => {
    expect(totalProduction(null)).toContain('13000kWh/an');
  });
});

// Lot 65 — une cote, un arrondi : le champ « du pan » écrit la cote telle que la carte la dessine (une décimale),
// et « Appliquer » sans retouche ne déplace pas le pan de l'écart d'arrondi (4,07 m reste 4,07 m).
describe('Lot 65 : cotes du pan au panneau = cotes de la carte', () => {
  it('12,4 × 4,07 m : champs « 12,4 » / « 4,1 » comme les cotes ; Appliquer sans retouche garde le pan intact', async () => {
    const { cotesDesAretes } = await import('./cotesAretes');
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body><div id="rp9-areas"><ul id="rp9-areas-list"></ul></div></body>').window.document;
    try {
      const pan = zone('area-1', { vertices: rectRing(12.4, 4.07), roofType: 'flat' });
      const ctx = { ...ctxDeBase([pan]), closed: true, activeArea: () => pan, vertices: pan.vertices,
        liveResult: { winner: { placedCount: 5, kwc: 3.6, annualKwh: 6000, savingsLow: 1, savingsHigh: 2 }, target: 6000 },
        shadeAnnualFactor: 1, horizonAnnualFactor: 1,
        dom: { areasWindowEl: document.getElementById('rp9-areas'), areasListEl: document.getElementById('rp9-areas-list') } } as unknown as Ctx;
      const zones = createZones(ctx, { setStatus: () => undefined });
      zones.renderAreasPanel();
      const champs = ['rp9-pan-longueur', 'rp9-pan-largeur'].map((id) => (document.getElementById(id) as HTMLInputElement).value);
      const cotes = cotesDesAretes(pan.vertices, true).map((c) => c.texte.replace(/\s*m$/, ''));
      expect(champs).toEqual(['12,4', '4,1']);
      for (const v of champs) expect(cotes).toContain(v);
      const sommets = JSON.stringify(ctx.vertices);
      (document.getElementById('rp9-pan-coter') as HTMLButtonElement).click();
      expect(JSON.stringify(ctx.vertices)).toBe(sommets);
    } finally { g.document = avant; }
  });
});

describe('« Voir » un pan — le mode du besoin ne bascule jamais en silence', () => {
  it('un besoin automatique gelé par le calcul de chargement redevient automatique', () => {
    expect(modeDuBesoinApresChargement(true, false)).toBe(true);
  });
  it('un besoin automatique intact reste automatique', () => {
    expect(modeDuBesoinApresChargement(true, true)).toBe(true);
  });
  it('un besoin fixé à la main reste à la main : regarder le pan ne le rend pas automatique', () => {
    expect(modeDuBesoinApresChargement(false, false)).toBe(false);
  });
});

// P102-01 — deux pans tracés au même endroit étaient acceptés sans un mot, et leurs panneaux comptés deux fois.
// Les contours et les aires attendues sont ceux du jumeau serveur (`test_calx85_obstacle_formes.py`).
describe('P102-01 — pans superposés', () => {
  const contour = (...p: [number, number][]) => p.map(([x, y]) => ptM(x, y));
  const rect = (x: number, y: number, l: number, h: number) => contour([x, y], [x + l, y], [x + l, y + h], [x, y + h]);
  const enL = contour([0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]);
  const aire = (a: LngLat[], b: LngLat[]) => partieCommune(a, b)?.aireM2 ?? 0;

  it('mesure la partie commune, dans les deux sens de tracé et sur un contour en L', () => {
    expect(aire(rect(0, 0, 10, 10), rect(6, 5, 10, 10))).toBeCloseTo(20, 2);
    expect(aire([...rect(0, 0, 10, 10)].reverse(), rect(6, 5, 10, 10))).toBeCloseTo(20, 2);
    expect(aire(rect(0, 0, 10, 10), rect(2, 2, 3, 3))).toBeCloseTo(9, 2);
    expect(aire(enL, rect(3, 3, 7, 7))).toBeCloseTo(13, 2);
    expect(aire(enL, enL)).toBeCloseTo(64, 1);
  });
  it('une arête, un sommet ou un creux partagé ne recouvre pas ; un éclat sous 1 % non plus', () => {
    expect(partieCommune(rect(0, 0, 10, 10), rect(10, 0, 10, 10))).toBeNull();
    expect(partieCommune(rect(0, 0, 10, 10), rect(10, 10, 5, 5))).toBeNull();
    expect(partieCommune(enL, rect(4, 4, 6, 6))).toBeNull();
    expect(partieCommune(rect(0, 0, 10, 10), rect(9.95, 0, 10, 10))).toBeNull(); // 0,5 m² sur 100
    expect(aire(rect(0, 0, 10, 10), rect(9.8, 0, 10, 10))).toBeCloseTo(2, 2);
  });

  it('un toit en L dont le creux tombe sur une diagonale ne recouvre pas le pan logé dans son creux', () => {
    // Jumeau serveur : `test_un_creux_pose_sur_une_diagonale_ne_fausse_pas_la_decoupe` (14,82 m² de trop avant).
    const l: [number, number][] = [[0, 8], [-8, 8], [-8, 0], [-8, -8], [0, -8], [0, 0], [8, 0], [8, 8]];
    const voisin = contour([0.1, -8], [8, -8], [8, -0.1], [0.1, -0.1]);
    for (let depart = 0; depart < l.length; depart += 1) {
      const tourne = [...l.slice(depart), ...l.slice(0, depart)];
      expect(partieCommune(contour(...tourne), voisin)).toBeNull();
      expect(partieCommune(contour(...[...tourne].reverse()), voisin)).toBeNull();
    }
  });

  it('le creux sur la diagonale tient aussi une fois le toit tourné (sommet à peine négatif après projection)', () => {
    // Jumeau serveur : `test_le_creux_sur_la_diagonale_tient_aussi_en_coordonnees_gps_et_tourne`.
    const l: [number, number][] = [[0, 8], [-8, 8], [-8, -8], [0, -8], [0, 0], [8, 0], [8, 8]];
    const v: [number, number][] = [[1, -7], [7, -7], [7, -1], [1, -1]];
    const faux: string[] = [];
    for (let degres = 0; degres < 360; degres += 3) {
      const a = (degres * Math.PI) / 180;
      const tourne = (p: [number, number][]) => contour(...p.map(([x, y]): [number, number] => (
        [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)])));
      for (let depart = 0; depart < l.length; depart += 1) {
        if (partieCommune(tourne([...l.slice(depart), ...l.slice(0, depart)]), tourne(v))) faux.push(`${depart}/${degres}`);
      }
    }
    expect(faux).toEqual([]);
  });

  const atelier = (vertices: LngLat[], ferme: boolean, surfacesPose: unknown[] = []) => ({
    ...ctxDeBase([panDeTest('a', { vertices: rect(0, 0, 10, 10) }), panDeTest('b', { vertices: [] })], 'b'),
    vertices, closed: ferme, surfacesPose,
  }) as unknown as Ctx;

  it('le dit dès le tracé, avant la fermeture, surligne les deux pans, et se tait une fois corrigé', () => {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body><div><p id="rp9-status"></p></div></body>').window.document;
    try {
      const poses: Record<string, { features: unknown[] }> = {};
      const carte = { getSource: (id: string) => (poses[id] ? { setData: (d: { features: unknown[] }) => { poses[id] = d; } } : undefined),
        addSource: (id: string, s: { data: { features: unknown[] } }) => { poses[id] = s.data; }, addLayer: vi.fn() };
      const ctx = atelier(rect(6, 5, 10, 10).slice(0, 3), false) as unknown as { vertices: LngLat[] };
      signalerSuperpositions(ctx, carte as never);
      const avis = document.getElementById('rp9-superposition');
      expect(avis?.getAttribute('role')).toBe('alert');
      expect(avis?.textContent).toMatch(/^Ce pan recouvre le pan « Zone 1 » sur 8 m² : un même endroit du toit ne peut porter qu’un pan/);
      expect(poses['rp9-superposition'].features).toHaveLength(2);
      ctx.vertices = rect(10, 0, 10, 10);
      signalerSuperpositions(ctx);
      expect(document.getElementById('rp9-superposition')).toBeNull();
      expect(poses['rp9-superposition'].features).toHaveLength(0);
    } finally { g.document = avant; }
  });
  // Jumeaux serveur : `test_six_geometries_…`, `test_un_trait_epais_…` et `test_un_etage_…` (mêmes contours, mêmes réponses).
  const deuxPans = (a: LngLat[], b: LngLat[], batiments?: unknown, [batA, batB]: (string | undefined)[] = [], actif = 'b') => ({
    ...ctxDeBase([panDeTest('a', { vertices: a, buildingId: batA }), panDeTest('b', { vertices: b, buildingId: batB })], actif), batiments, surfacesPose: [],
  }) as unknown as Ctx;
  it.each<[string, number[], number]>([
    ['moitié du pan', [5, 0, 10, 4], 1],
    ['petit pan posé dedans', [2, 1, 1, 1], 1],
    ['arête commune à 5 cm près', [0, 3.95, 10, 4], 0],
    ['arête commune à 9 cm près', [0, 3.91, 10, 4], 0],
    ['au-delà de la tolérance', [0, 3.8, 10, 4], 1],
    ['pans disjoints', [0, 9, 10, 4], 0],
  ])('six géométries, seules les vraies superpositions sont dites : %s', (_nom, [x, y, l, h], n) => {
    expect(superpositions(deuxPans(rect(0, 0, 10, 4), rect(x, y, l, h)))).toHaveLength(n);
  });
  it('vingt mètres d’arête commune à 5 cm près ne cachent pas un décroché de 1 m² qui mord vraiment', () => {
    const bas = rect(0, 0, 20, 4);
    expect(superpositions(deuxPans(bas, rect(0, 3.95, 20, 4.05)))).toHaveLength(0);
    expect(superpositions(deuxPans(bas, contour([0, 3.95], [9, 3.95], [9, 3], [10, 3], [10, 3.95], [20, 3.95], [20, 8], [0, 8])))).toHaveLength(1);
  });
  it('un étage au-dessus d’un toit bas n’est pas une superposition ; le toit bas reste vide sous lui, l’étage se pave', () => {
    const [toit, etage] = [rect(0, 0, 10, 10), rect(3, 3, 4, 4)];
    const [bas, haut] = [{ id: 'bas', hauteurM: 3.1, source: 'plan' }, { id: 'haut', hauteurM: 6.2, source: 'mesurée' }];
    const cas = (batiments: unknown, actif = 'b') => deuxPans(toit, etage, batiments, ['bas', 'haut'], actif);
    expect(superpositions(cas([bas, haut]))).toHaveLength(0);
    expect(superpositions(cas([bas, { ...haut, hauteurM: 3.1 }]))).toHaveLength(1);
    expect(superpositions(cas([bas, { ...haut, hauteurM: 3.6 }]))).toHaveLength(1);
    expect(superpositions(cas([bas, { ...haut, source: '' }]))).toHaveLength(1);
    expect(superpositions(cas([bas, { id: 'haut' }]))).toHaveLength(1);
    expect(superpositions(cas(undefined))).toHaveLength(1);
    expect(superpositions(deuxPans(toit, etage, [{ ...bas, id: 'bat-sans-id' }, haut], [undefined, 'haut']))).toHaveLength(0);
    expect(avecPartiesCommunes(cas([bas, haut], 'a'), []).length).toBeGreaterThan(0);
    expect(avecPartiesCommunes(cas([bas, haut], 'b'), [])).toHaveLength(0);
    // le moteur de calcul ne connaît pas les niveaux : il ne pose rien là où l'étage couvre le toit bas
    expect(zonesCommunes(cas([bas, haut], 'a')).length).toBeGreaterThan(0);
    // la hauteur saisie après coup fait taire l'avis : la recherche est refaite
    const ctx = cas([bas]) as unknown as { batiments: unknown };
    expect(superpositions(ctx as never)).toHaveLength(1);
    ctx.batiments = [bas, haut];
    expect(superpositions(ctx as never)).toHaveLength(0);
  });
  it('même règle pour un champ au sol sur un pan et pour deux champs ; une ombrière n’est pas comparée', () => {
    const sol = (id: string, vertices: LngLat[], kind = 'sol') => ({ kind, id, label: id, vertices });
    expect(superpositions(atelier([], false, [sol('Nord', rect(5, 0, 10, 10))])).map(phraseSuperposition)[0]).toMatch(/^Le pan « Zone 1 » recouvre le champ au sol « Nord » sur 50 m²/);
    expect(superpositions(atelier([], false, [sol('Nord', rect(50, 0, 10, 10)), sol('Sud', rect(55, 0, 10, 10))]))).toHaveLength(1);
    expect(superpositions(atelier([], false, [sol('Abri', rect(0, 0, 10, 10), 'ombriere')]))).toHaveLength(0);
  });
  it('le pavage du pan actif ne pose aucun panneau dans la partie commune ; une pose enregistrée est rejouée telle quelle', () => {
    const neuf = rect(4, 0, 16, 10);
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body></body>').window.document;
    try {
      const { ctx, deps } = montagePlat(neuf, {}, 200);
      ctx.areas = [{ ...ctx.areas[0], id: 'a', vertices: rect(0, 0, 10, 10) }, ...ctx.areas];
      deps.obstructionRings = () => avecPartiesCommunes(ctx, []);
      deps.obstructionClearances = () => avecPartiesCommunes(ctx, []).map(() => 0);
      const { liveResolveFlat } = createOptimizer(ctx, deps);
      const dansLeCommun = () => {
        const { pack, grid } = ctx.layoutPlan!;
        const limite = ptM(10, 0)[0];
        const parDegre = 111319.49 * Math.cos((pack.origin[1] * Math.PI) / 180);
        return grid.panels.filter((p) => pack.origin[0] + p.cx / parDegre < limite).length;
      };
      liveResolveFlat();
      expect(ctx.layoutPlan!.grid.panels.length).toBeGreaterThan(0);
      expect(dansLeCommun()).toBe(0);
      sansInterdire(ctx, true, () => liveResolveFlat());
      expect(dansLeCommun()).toBeGreaterThan(0);
      liveResolveFlat();
      expect(dansLeCommun()).toBe(0);
    } finally { g.document = avant; }
  });
  // Lot 69 — dossier rouvert (pose rejouée, partie commune gardée) : la carte « Le plus de panneaux » annonçait 54 et son clic en
  // posait 42, le clic laissant la partie commune vide. `data-tiennent` = ce que le clic posera.
  for (const pente of [false, true]) {
    it(`« Le plus de panneaux » sur un pan ${pente ? 'en pente' : 'plat'} rejoué annonce ce que son clic posera hors de la partie commune`, () => {
      const g = globalThis as unknown as { document?: Document };
      const avant = g.document;
      g.document = new JSDOM('<!doctype html><body><input id="rp9-need-input"><p id="rp9-need-note"></p></body>').window.document;
      try {
        const { ctx, deps } = montagePlat(rect(4, 0, 16, 10), {}, 10);
        ctx.areas = [{ ...ctx.areas[0], id: 'a', vertices: rect(0, 0, 10, 10) }, ...ctx.areas];
        deps.obstructionRings = () => avecPartiesCommunes(ctx, []);
        deps.obstructionClearances = () => avecPartiesCommunes(ctx, []).map(() => 0);
        if (pente) Object.assign(ctx, { roofType: 'pitched', pitchDeg: 20, facingAzimuthDeg: 180, pitchedLocks: {}, pitchedYieldCache: new Map() });
        const opt = createOptimizer(ctx, deps);
        const resoudre = () => (pente ? opt.liveResolvePitched() : opt.liveResolveFlat());
        const annonce = () => Number(document.getElementById('rp9-need-note')!.dataset.tiennent);
        sansInterdire(ctx, true, resoudre);
        const alOuverture = annonce();
        expect(alOuverture).toBeGreaterThan(0);
        ctx.neededPanels = 400;
        resoudre();
        expect(ctx.layoutOptimalCount).toBe(alOuverture);
        expect(annonce()).toBe(alOuverture);
      } finally { g.document = avant; }
    });
  }
});

// P102-07 — trois pans : le total du dossier fait face à la cible, le nombre du pan ouvert est dit à côté.
describe('P102-07 — la cible du dossier se compare au total des pans', () => {
  const cible = { panneaux: 21, origine: 'Factures du lead' };
  it('compte les panneaux des autres pans, puis dit le total et le pan ouvert', () => {
    const pose = (id: string, count: number) => ({ id, geometrieEnregistree: { panels: [], count, kwc: 0 }, result: null });
    const areas = [pose('a', 6), pose('b', 21), pose('c', 29)];
    const autres = panneauxDesAutresPans({ activeAreaId: 'c', areas } as unknown as Ctx);
    expect(autres).toBe(27);
    expect(texteSurDevis(29, 29, true, false, null, '', cible, false, autres))
      .toBe('56 posés en tout (29 sur ce pan) / 21 cible (Factures du lead) · 35 de plus que la cible');
    // la note de la pose tenue, telle qu'elle s'écrit à la réouverture
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body><p id="rp9-need-note"></p></body>').window.document;
    try {
      const hydrate = { devis: { origineCible: 'factures', libelleOrigineCible: 'Factures du lead', cible: { panneaux: 21, panel_watt: 710 } } };
      direEcartALaPose(29, { neededPanels: 29, opts: { chiffrage: null, hydrate }, activeAreaId: 'c', areas } as never, 710, String, false, '');
      expect(document.getElementById('rp9-need-note')!.textContent)
        .toBe('56 posés en tout (29 sur ce pan) / 21 cible (Factures du lead) — pose tenue telle quelle (35 de plus que la cible, rien n’est retiré ni ajouté).');
    } finally { g.document = avant; }
  });
});

describe('UN-CHIFFRE-CONSTRUCTEUR — le kWc du tableau Site à deux décimales, comme la carte', () => {
  it('« 14,20 kWc » sur la ligne, le total du bâtiment et le total du site, jamais « 14,2 »', () => {
    const stats = computeSiteStats(computePanStats([zone('a')], () => ({ panels: 20, kwc: 14.2 })), []);
    const html = htmlTableSite(stats);
    expect(html.match(/14,20 kWc/g)).toHaveLength(3);
    expect(html).not.toMatch(/14,2 kWc/);
  });
});

describe('UN-CHIFFRE-CONSTRUCTEUR — une pose non enregistrée se dit sous Puissance, Total, Total du site et le bâtiment', () => {
  const peindre = (opts: object) => {
    const pans = [zone('a', { vertices: rectRing(9, 7), roofType: 'flat', buildingId: 'BAT-1' }), zone('b', { vertices: rectRing(9, 7), roofType: 'flat', buildingId: 'BAT-2' })];
    const ctx = { ...ctxDeBase(pans), vertices: pans[0].vertices, closed: true, activeArea: () => pans[0], opts,
      liveResult: { winner: { placedCount: 10, kwc: 7.2, annualKwh: 12000, savingsLow: 1, savingsHigh: 2 }, target: 12000 },
      shadeAnnualFactor: 1, horizonAnnualFactor: 1,
      dom: { areasWindowEl: document.getElementById('rp9-areas'), areasListEl: document.getElementById('rp9-areas-list'), areasTotalKwcEl: document.getElementById('rp9-areas-total-kwc') } } as unknown as Ctx;
    createZones(ctx, { setStatus: () => undefined }).renderAreasPanel();
  };
  const dit = (sel: string) => (document.querySelector(sel)?.textContent ?? '').includes('non enregistré');
  const lieux = ['[data-site-resume]', '[data-site-total="BAT-1"]', '[data-building-header="BAT-1"]'];
  const monter = () => {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body><div id="rp9-areas"><div><dd id="rp9-areas-total-kwc"></dd></div><ul id="rp9-areas-list"></ul></div><div id="carte"><dd id="rp9-reco-kwc">7,2 kWc</dd></div></body>').window.document;
    return () => { g.document = avant; };
  };

  it('ERP non enregistré : la mention partout ; enregistré : retirée', () => {
    const rendre = monter();
    try {
      peindre({ chiffrage: {}, poseNonEnregistree: true });
      for (const sel of [...lieux, '#carte', 'div:has(> #rp9-areas-total-kwc)', '[data-area-row="a"]']) expect(dit(sel), sel).toBe(true);
      expect(document.getElementById('rp9-reco-kwc')?.textContent).toBe('7,2 kWc'); // lu tel quel par le mode Guidé
      peindre({ chiffrage: {}, poseNonEnregistree: false });
      expect(document.body.textContent).not.toContain('non enregistré');
    } finally { rendre(); }
  });

  it('page publique : jamais de mention', () => {
    const rendre = monter();
    try {
      peindre({ poseNonEnregistree: true });
      expect(document.body.textContent).not.toContain('non enregistré');
    } finally { rendre(); }
  });
});
