// @vitest-environment jsdom
// ACAL983 (garde K-DEFAUT-CHOIX) — côté estimateur, les lignes `porte: "estimateur"` de la liste COMMITTÉE
// `backend/django_core/apps/calepinage/tests/fixtures/defauts_annonces.json` (affirmée aussi par le backend,
// test_acal_generer_devis_portes.py) : une valeur que personne n'a saisie ne fixe jamais seule la recommandation.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { solveLive } from '../src/lib/estimatorBrainV7';
import { EW_TILTS } from '../src/lib/estimatorBrainV6';
import { type LngLat } from '../src/lib/roof';
import { createRoofTypeSelect } from '../src/lib/roofTypeSelect';
import { fakeMaps, loadTool, setupDom, squareCorners, txt } from './estimatorRuntimePro11.harnais';

const ICI = dirname(fileURLToPath(import.meta.url));
const LISTE = JSON.parse(readFileSync(
  join(ICI, '../../../backend/django_core/apps/calepinage/tests/fixtures/defauts_annonces.json'), 'utf8'));
const LIGNES = LISTE.defauts.filter((d: { porte: string }) => d.porte === 'estimateur');

// Toit plat ≈ 163 m² à Marrakech (même cas que estimatorBrainV7.test.ts, ACAL928 : T1-F1-023).
const LAT = 31.63;
const COTE = 12.8;
const dLat = COTE / 111320;
const dLng = COTE / (111320 * Math.cos((LAT * Math.PI) / 180));
const TOIT: LngLat[] = [[-8 - dLng / 2, LAT - dLat / 2], [-8 + dLng / 2, LAT - dLat / 2],
  [-8 + dLng / 2, LAT + dLat / 2], [-8 - dLng / 2, LAT + dLat / 2]];
const FACTURE = 1500;

const REJOUEURS: Record<string, () => void> = {
  inclinaison_est_ouest: () => {
    const permises = EW_TILTS as readonly number[];
    const libre = solveLive(TOIT, LAT, FACTURE, [], {});
    for (const c of [libre.winner, libre.globalWinner, libre.recommended]) {
      if (c.orientation === 'eastwest') expect(permises, `inclinaison est-ouest ${c.tiltDeg}° non saisie`).toContain(c.tiltDeg);
    }
    const tenu = solveLive(TOIT, LAT, FACTURE, [], { orientation: 'eastwest' }).winner;
    expect(permises, `inclinaison est-ouest ${tenu.tiltDeg}° non saisie`).toContain(tenu.tiltDeg);
  },
};

describe('ACAL983 — défauts non saisis : l’estimateur ne les applique jamais seuls', () => {
  it('chaque ligne « estimateur » de la liste committée a son rejeu', () => {
    expect(LIGNES.length).toBeGreaterThan(0);
    expect(LIGNES.map((d: { cle: string }) => d.cle).sort()).toEqual(Object.keys(REJOUEURS).sort());
  });

  for (const ligne of LIGNES as { cle: string; valeur_origine: string }[]) {
    it(`${ligne.cle} : « ${ligne.valeur_origine} » n’est pas recommandée sans saisie`, () => {
      REJOUEURS[ligne.cle]?.();
    });
  }
});

// ACAL851 — la CARTE (rp9-reco-*) d'un module sans puissance dit « N panneaux » et un kWc « — » : jamais « × 720 W »
// supposé, jamais le kWc du solveur. Même harnais que estimatorRuntimePro10Pro11.test.ts.
describe('ACAL851 — carte : module sans puissance (pmaxWc null)', () => {
  const sansPuissance = {
    id: 'sans-pmax', produitId: 11, libelle: 'Panneau sans puissance', longueurMm: 2384, largeurMm: 1303,
    epaisseurMm: 35, poidsKg: 34, pmaxWc: null, source: 'fiche produit du stock',
  };
  const catalogue = {
    calepinage: 1, champs_requis: ['longueur_mm', 'largeur_mm', 'pmax_wc'], motif_liste_vide: null,
    modules: [{ module: sansPuissance, selectionnable: true, champs_manquants: [], motif: null }],
  };
  beforeEach(() => {
    fakeMaps.length = 0;
    setupDom();
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network'))));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  // Le catalogue de la société écarte un module sans puissance (il n'est pas choisissable) : il arrive donc par le
  // document rouvert (`modules[]`, ACAL30), pan déjà posé avec lui.
  it('module du document sans puissance ⇒ « N panneaux » et kWc « — »', async () => {
    const doc = {
      version: 2, pin: { lat: 33.59, lng: -7.62 }, outline: [], billKwh: 1500, activeAreaId: 'z1',
      modules: [sansPuissance],
      zones: [{
        id: 'z1', label: 'Toit', vertices: squareCorners(16), obstacles: [], roofType: 'flat', pitchDeg: 22,
        facingAzimuthDeg: 180, facingManual: false, neededPanels: 8, neededAuto: false,
        geometry: { moduleId: 'sans-pmax' },
      }],
    };
    const init = await loadTool();
    init({ maptilerKey: 'test', reducedMotion: true, roofType: createRoofTypeSelect(document),
      hydrate: { devis: { id: 9, geometrie: { roof_layout: doc as never }, cibleVendue: false } } } as Parameters<typeof init>[0]);
    fakeMaps[0].fire('load', {});
    expect(txt('rp9-reco-panels')).toMatch(/^\d[\d\s\u00a0\u202f]* panneaux$/);
    expect(txt('rp9-reco-kwc')).toBe('—');
  });
});

// Lot 66 (H813-1) — un document qui porte déjà une pose (ici le modèle semé « Exemple — champ au sol » : une surface de
// pose de 24 modules, aucun pan) ne reçoit jamais de pose automatique depuis le tracé client à l'ouverture ; un document
// vraiment vide la reçoit toujours. Outil monté, boot de l'atelier ERP (payload `contexteCalepinageVersPayload`).
describe('Lot 66 — pas de pose automatique sur un document déjà posé', () => {
  const CHAMP = JSON.parse(readFileSync(
    join(ICI, '../../../backend/django_core/apps/calepinage/exemples/champ_sol_sud.json'), 'utf8'));
  beforeEach(() => {
    fakeMaps.length = 0;
    setupDom();
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network'))));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });
  const ouvrir = async (doc: Record<string, unknown>, contour: unknown) => {
    let api: { serializeLayout: () => { zones: { vertices: unknown[] }[]; poseSurfaces?: unknown } } | null = null;
    const init = await loadTool();
    init({ maptilerKey: 'test', reducedMotion: true, roofType: createRoofTypeSelect(document), onApiReady: (a: never) => { api = a; },
      hydrate: { devis: { id: null, geometrie: { roof_layout: doc as never, roof_point: doc.pin ?? null, roof_outline: contour },
        cible: { panneaux: null, panel_watt: null, scenario: null }, cibleVendue: false } } } as Parameters<typeof init>[0]);
    fakeMaps[0].fire('load', {});
    return api!.serializeLayout();
  };
  const pansTraces = (s: { zones: { vertices: unknown[] }[] }) => s.zones.filter((z) => (z.vertices?.length ?? 0) >= 3).length;

  it('surface de pose seule + tracé client : aucun pan ajouté, sérialisation identique à celle du document sans tracé', async () => {
    const avecTrace = await ouvrir(CHAMP, CHAMP.outline);
    expect(pansTraces(avecTrace)).toBe(0);
    expect(avecTrace.poseSurfaces).toEqual(CHAMP.poseSurfaces);
    vi.resetModules(); fakeMaps.length = 0; setupDom();
    expect(avecTrace).toEqual(await ouvrir(CHAMP, null));
  });

  it('document vraiment vide + tracé client : la pose automatique reste', async () => {
    const { poseSurfaces: _sans, ...vide } = CHAMP;
    expect(pansTraces(await ouvrir(vide, CHAMP.outline))).toBe(1);
  });
});

// Libellé de la face — à la rouverture, la lecture et le curseur suivent la face restaurée (azimut tel que le serveur le range).
describe('libellé de la face — document rouvert', () => {
  beforeEach(() => {
    fakeMaps.length = 0;
    setupDom();
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network'))));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('un pan ouest rangé à 270,0000238° affiche « Ouest · 270° », jamais l’ancienne lecture', async () => {
    const doc = {
      version: 2, pin: { lat: 33.59, lng: -7.62 }, outline: [], billKwh: null, activeAreaId: 'z1',
      zones: [{ id: 'z1', label: 'Toit', vertices: squareCorners(16), obstacles: [], roofType: 'pitched', pitchDeg: 30,
        facingAzimuthDeg: 270.0000238, facingManual: true, neededPanels: 12, neededAuto: false }],
    };
    const init = await loadTool();
    init({ maptilerKey: 'test', reducedMotion: true, roofType: createRoofTypeSelect(document),
      hydrate: { devis: { id: 9, geometrie: { roof_layout: doc as never }, cibleVendue: false } } } as Parameters<typeof init>[0]);
    fakeMaps[0].fire('load', {});
    expect(txt('rp9-facing-value')).toBe('Ouest · 270°');
    expect(Number((document.getElementById('rp9-facing-range') as HTMLInputElement).value)).toBeCloseTo(270, 3);
  });
});
