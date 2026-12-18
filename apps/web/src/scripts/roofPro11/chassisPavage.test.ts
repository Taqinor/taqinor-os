// ACAL585 — pavage en châssis N × M de l'atelier. Fichier neuf : module neuf.
import { describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom'; // ACAL1523
import { packConfig } from '../../lib/estimatorBrainV2';
import { solveLive } from '../../lib/estimatorBrainV7';
import type { LngLat } from '../../lib/roof';
import { emettreChassis, lireChassis, noteChassis, optionChassis, validerChassis } from './chassisPavage';
import { createOptimizer } from './optimizer'; // ACAL1523
import { rectRing } from './harnaisAtelier'; // ACAL1523
import type { Ctx } from './context'; // ACAL1523

const DEG2RAD = Math.PI / 180;
const DEG2M = DEG2RAD * 6378137;
const LNG0 = -7.62;
const LAT0 = 33.59;
const MODULE = { longM: 2.278, courtM: 1.134, epaisM: null, watt: 600 };
const PAN = { rangs: 2, modulesParRang: 10, jeuEntreRangsM: 0.03, source: 'notice du châssis' };

function rect(wEW: number, hNS: number): LngLat[] {
  const dLng = wEW / 2 / (DEG2M * Math.cos(LAT0 * DEG2RAD));
  const dLat = hNS / 2 / DEG2M;
  return [
    [LNG0 - dLng, LAT0 - dLat],
    [LNG0 + dLng, LAT0 - dLat],
    [LNG0 + dLng, LAT0 + dLat],
    [LNG0 - dLng, LAT0 + dLat],
  ];
}

const solve = (chassis: ReturnType<typeof optionChassis>) =>
  solveLive(rect(30, 12), LAT0, 4000, [], { orientation: 'south', tiltDeg: 15, layout: 'portrait', margin: 'keep' }, { module: MODULE, chassis });

describe('ACAL585 — châssis N × M', () => {
  it('2 × 10 sur un pan sud ⇒ compte multiple de 20 et note « n châssis de 2 × 10 posés »', () => {
    const avec = solve(optionChassis(PAN));
    expect(avec.winner.fitCount).toBeGreaterThan(0);
    expect(avec.winner.fitCount % 20).toBe(0);
    const pack = packConfig(rect(30, 12), LAT0, { family: 'south', tiltDeg: 15, module: MODULE, chassis: optionChassis(PAN) });
    expect(noteChassis(pack, pack.portrait, pack.portrait.count)).toBe(`${pack.portrait.count / 20} châssis de 2 × 10 posés`); // ACAL1523 — le compte POSÉ
  });

  it('Est-Ouest ⇒ motif « poses au sud seulement », pavage inchangé', () => {
    const base = { family: 'eastwest' as const, tiltDeg: 10, module: MODULE };
    const sans = packConfig(rect(30, 12), LAT0, base);
    const avec = packConfig(rect(30, 12), LAT0, { ...base, chassis: optionChassis(PAN) });
    expect(noteChassis(avec, avec.best)).toBe('châssis 2 × 10 : poses au sud seulement');
    expect(avec.best.count).toBe(sans.best.count);
  });

  it('1 × 1 ou rien saisi ⇒ aucune option, pavage identique à celui d’aujourd’hui', () => {
    expect(optionChassis(undefined)).toBeUndefined();
    expect(optionChassis({ rangs: 1, modulesParRang: 1, source: 'x' })).toBeUndefined();
    expect(JSON.stringify(solve(optionChassis({ rangs: 1, modulesParRang: 1, source: 'x' })).winner)).toBe(JSON.stringify(solve(undefined).winner));
  });

  it('aller-retour du document : la clé revient telle quelle, aucune clé sans saisie', () => {
    expect(emettreChassis(PAN)).toEqual({ chassis: PAN });
    expect(lireChassis(JSON.parse(JSON.stringify(PAN)))).toEqual(PAN);
    expect(emettreChassis(undefined)).toEqual({});
    expect(emettreChassis({ rangs: 2, modulesParRang: 10, source: 'x' })).toEqual({}); // jeu manquant dès 2 rangs
  });

  it('saisie : champs vides ⇒ aucun châssis ; valeur ≤ 0 ou source vide refusées en nommant le champ', () => {
    expect(validerChassis('', '', '', '')).toEqual({ ok: true, chassis: null });
    expect(validerChassis('0', '10', '0,03', 's')).toMatchObject({ ok: false, champ: 'rangs' });
    expect(validerChassis('2', '-1', '0,03', 's')).toMatchObject({ ok: false, champ: 'modules' });
    expect(validerChassis('2', '10', '', 's')).toMatchObject({ ok: false, champ: 'jeu' });
    expect(validerChassis('2', '10', '0,03', ' ')).toMatchObject({ ok: false, champ: 'source' });
    expect(validerChassis('2', '10', '0,03', 'notice')).toEqual({ ok: true, chassis: { rangs: 2, modulesParRang: 10, jeuEntreRangsM: 0.03, source: 'notice' } });
  });
});

describe('ACAL1523 — la note châssis ne dit que ce qui est POSÉ, jamais la capacité du pan', () => {
  const pack = packConfig(rect(30, 12), LAT0, { family: 'south', tiltDeg: 15, module: MODULE, chassis: optionChassis(PAN) });
  const capacite = pack.portrait.count / 20;

  it('8 modules posés sur un pan qui tient plusieurs châssis : aucun châssis complet, et la note le dit', () => {
    expect(capacite).toBeGreaterThanOrEqual(2); // la grille tient au moins 2 châssis : l'ancienne note disait « 2+ châssis posés »
    expect(noteChassis(pack, pack.portrait, 8)).toBe('1 châssis de 2 × 10, 8 places prises sur 20');
    expect(noteChassis(pack, pack.portrait, 28)).toBe('1 châssis de 2 × 10 posé et un châssis entamé (8 modules sur 20)');
    expect(noteChassis(pack, pack.portrait, 40)).toBe('2 châssis de 2 × 10 posés');
    expect(noteChassis(pack, pack.portrait, 0)).toBe('Aucun module posé');
  });
  // Lot 22 (reprise restes) — l'accord au singulier : « 1 modules posés » et « 1 modules sur 20 » étaient servis.
  it('un seul module : « 1 place prise » et « 1 module sur 20 », jamais « 1 modules »', () => {
    expect(noteChassis(pack, pack.portrait, 1)).toBe('1 châssis de 2 × 10, 1 place prise sur 20');
    expect(noteChassis(pack, pack.portrait, 21)).toBe('1 châssis de 2 × 10 posé et un châssis entamé (1 module sur 20)');
    expect(noteChassis(pack, pack.portrait, 41)).toBe('2 châssis de 2 × 10 posés et un châssis entamé (1 module sur 20)');
    expect(noteChassis(pack, pack.portrait, 2)).toBe('1 châssis de 2 × 10, 2 places prises sur 20');
    expect(noteChassis(pack, pack.portrait, 22)).toBe('1 châssis de 2 × 10 posé et un châssis entamé (2 modules sur 20)');
  });
});

// ACAL1523 — le jeu de 0,03 m entre les deux rangs d'un châssis se mesure sur la grille que `renderLiveWinner` DESSINE
// (pas seulement sur `packConfig`) : mutant « châssis retiré du re-pavage du gagnant » ⇒ l'écart redevient l'entraxe.
describe('ACAL1523 — jeu du châssis sur la pose dessinée du gagnant', () => {
  it('pan 28 × 12 m, châssis 2 × 10 à 0,03 m, module 1,70 × 1,00 m : deux rangs d’un châssis écartés de profondeur + 0,03 m', () => {
    const fiche = { id: 'm-1523', produitId: 1523, libelle: 'Module 1523', longueurMm: 1700, largeurMm: 1000, epaisseurMm: 33, poidsKg: 20, pmaxWc: 400, source: 'fiche' };
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body><p id="rp9-chassis-note"></p><p id="rp9-need-note"></p></body>').window.document;
    try {
      const vertices = rectRing(28, 12);
      const centre: [number, number] = [(vertices[0][0] + vertices[2][0]) / 2, (vertices[0][1] + vertices[2][1]) / 2];
      const pan = { id: 'p1', label: 'Pan', vertices, obstacles: [], roofType: 'flat', moduleId: 'm-1523', chassis: PAN };
      const ctx = { closed: true, vertices, roofType: 'flat', areas: [pan], activeAreaId: 'p1', activeArea: () => pan, dom: {},
        opts: { chiffrage: null, modulesDisponibles: { calepinage: 1, champs_requis: [], motif_liste_vide: null,
          modules: [{ module: fiche, selectionnable: true, champs_manquants: [], motif: null }] } },
        centroid: centre, centroidLat: centre[1], pinned: new Set<string>(['family']),
        sel: { family: 'south', tilt: 'reco', orient: 'auto', azimuth: 'south', margin: 'keep' }, v4YieldCache: new Map(), overhangM: 0,
        documentRelu: null, batiments: [], environment: [], shadeObstructions: [], obstacles: [], neededAuto: false, neededPanels: 0,
        layoutPlan: null, useRecommended: true } as unknown as Ctx;
      let dessin: { panels: { cy: number }[]; tilt: number; portrait: boolean } | null = null;
      const pose = vi.fn((pack: { portrait: unknown }, grid: { panels: { cy: number }[] }, tilt: number) => {
        dessin = { panels: grid.panels, tilt, portrait: grid === pack.portrait };
      });
      const deps = { renderScene: pose, paintComparison: vi.fn(), highlightRow: vi.fn(), syncProductionWindow: vi.fn(), prefillLead: vi.fn(),
        syncChips: vi.fn(), renderMatrixOptimumCard: vi.fn(), monthlyBill: () => 0, obstructionRings: () => [], setStatus: vi.fn() };
      createOptimizer(ctx, deps as unknown as Parameters<typeof createOptimizer>[1]).liveResolveFlat();
      const vu = dessin as unknown as { panels: { cy: number }[]; tilt: number; portrait: boolean };
      expect(vu.panels.length).toBeGreaterThan(0);
      const profondeur = (vu.portrait ? 1.7 : 1.0) * Math.cos(vu.tilt * DEG2RAD);
      const cys = [...new Set(vu.panels.map((p) => Math.round(p.cy * 1e6) / 1e6))].sort((a, b) => a - b);
      const ecarts = cys.slice(1).map((v, i) => v - cys[i]);
      expect(Math.min(...ecarts) - profondeur).toBeCloseTo(0.03, 4);
    } finally { g.document = avant; }
  });
});
