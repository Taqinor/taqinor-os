// @vitest-environment jsdom
/* ============================================================================
   ACAL31 — ALLER-RETOUR OCTET-IDENTIQUE DE L'ATELIER (C-ACAL-045, LIVEX-06).
   ----------------------------------------------------------------------------
   L'`exemple` COMPLET du contrat `roof_layout_v2.schema.json` (toutes les clés racine,
   lu dans le dépôt — jamais une copie dans apps/web) est semé, hydraté par la SEULE
   fonction d'application (`appliquerHydratationAuCtx`), puis sérialisé par le sérialiseur
   câblé du wrapper, SANS AUCUN GESTE : le document produit doit être deep-equal à
   l'exemple. Critère A : aucune liste de champs « volatils » tolérés.

   Le même scénario est rejoué au boot RÉEL de l'atelier (devis ET lead) dans
   tests/estimatorRuntimePro10Pro11.test.ts (« runtime ACAL31 »).
   ========================================================================== */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hydrateFromDevis } from './prefill';
import { registreAtelier, reinitialiserNumerotation } from './numerotation';
import { identifiantsModulesParCellule } from './libellesAffectation'; // R3 (visuel lot 7)
import { motifPenteNord, noterMotifPanVide } from './motifPanVide'; // ACAL1970
import { enregistrerAtelier, exempleRoofLayoutV2, ouvrirAtelier } from './harnaisDocument';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import { racineDepot } from './harnaisAtelier';
import { completerVerrousPoseLibre, freeGeomFrom, poseLibreEnregistree } from './freeMode';
import { hardViolationsFor, panelCornersFor, toUV } from '../../lib/freeLayout'; // ACAL2032
import type { Obstacle } from '../../lib/obstacles';
import type { LayoutPlan } from './types';
import { createRoofTypeSelect } from '../../lib/roofTypeSelect';
import { FakeMap, fakeMaps, loadTool, setBill, setupDom } from '../../../tests/estimatorRuntimePro11.harnais';


const EXEMPLE = exempleRoofLayoutV2();
// ACAL2167 (D-ACAL-318) — l'exemple porte encore un nombre (`neededPanels`) sur un pan automatique, comme tout document
// ancien : lu sans effet, il est réécrit TEL QUEL tant que le pan n'est pas édité (même document ⇒ même empreinte serveur).

/** Les CHEMINS qui diffèrent : la garde rougit en NOMMANT la clé. */
function differences(attendu: unknown, obtenu: unknown, chemin = ''): string[] {
  if (JSON.stringify(attendu) === JSON.stringify(obtenu)) return [];
  if (attendu && obtenu && typeof attendu === 'object' && typeof obtenu === 'object'
    && Array.isArray(attendu) === Array.isArray(obtenu)) {
    const a = attendu as Record<string, unknown>;
    const b = obtenu as Record<string, unknown>;
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((k) => differences(a[k], b[k], `${chemin}.${k}`));
  }
  return [`${chemin} : attendu ${JSON.stringify(attendu)} — obtenu ${JSON.stringify(obtenu)}`];
}

/** Boot (le payload de la page) → hydratation → « Enregistrer » sans geste (harnais ACAL345). */
function ouvrirPuisEnregistrer(payload: Parameters<typeof hydrateFromDevis>[0]) {
  const { c, h } = ouvrirAtelier(payload);
  return enregistrerAtelier(
    c, h.devisId != null ? { devisId: h.devisId, panelWatt: h.panelWatt, scenario: h.scenario } : null,
  );
}

beforeEach(() => reinitialiserNumerotation());

describe('ACAL31 — aller-retour octet-identique de l’exemple complet', () => {
  it("l'`exemple` de roof_layout_v2.schema.json : boot devis et boot lead → serializeLayout deep-equal", () => {
    // Boot devis d'un calepinage sans devis (cibleVendue false) — c'est aussi le chemin du
    // boot lead quand le lead porte un document (`applyHydration` y délègue).
    const devis = ouvrirPuisEnregistrer({ id: null, geometrie: { roof_layout: JSON.parse(JSON.stringify(EXEMPLE)) }, cibleVendue: false });
    expect(differences(EXEMPLE, devis)).toEqual([]);
    const lead = ouvrirPuisEnregistrer({ geometrie: { roof_layout: JSON.parse(JSON.stringify(EXEMPLE)) }, cibleVendue: false });
    expect(differences(EXEMPLE, lead)).toEqual([]);
  });

  it('aucune valeur inventée : ni source « devis », ni billKwh 0, ni saisi_le réhorodaté', () => {
    const sortie = ouvrirPuisEnregistrer({ id: null, geometrie: { roof_layout: JSON.parse(JSON.stringify(EXEMPLE)) }, cibleVendue: false });
    expect(sortie.source).toBe(EXEMPLE.source);
    expect(sortie.billKwh).toBe(EXEMPLE.billKwh);
    expect(sortie.consumption?.source).toEqual((EXEMPLE.consumption as { source: unknown }).source);
    // Les clés que l'atelier ne possède pas sont transmises telles quelles.
    expect((sortie.zones[0] as unknown as Record<string, unknown>).pitchSuggestion)
      .toEqual(((EXEMPLE.zones as Array<Record<string, unknown>>)[0]).pitchSuggestion);
    expect((sortie as unknown as Record<string, unknown>).parcelle).toEqual(EXEMPLE.parcelle);
  });

  it('test-du-test : un document dont la source est réécrite en « devis » rougit en nommant la clé', () => {
    const sortie = ouvrirPuisEnregistrer({ id: null, geometrie: { roof_layout: JSON.parse(JSON.stringify(EXEMPLE)) }, cibleVendue: false });
    expect(differences(EXEMPLE, { ...sortie, source: 'devis' })).toEqual(['.source : attendu "lead" — obtenu "devis"']);
  });

  // ACAL365 (C-ACAL-VER-014) — PV13 : « si le JSON dit 20 panneaux, le résultat dit 20 ».
  it('l’exemple respecte PV13 : result = somme des zones', () => {
    type Zone = { geometry: { count: number; kwc: number }; result?: { annualKwh?: number } };
    const zones = EXEMPLE.zones as Zone[];
    const result = EXEMPLE.result as { panels: number; kwc: number; annualKwh: number };
    expect(result.panels).toBe(zones.reduce((s, z) => s + z.geometry.count, 0));
    expect(result.kwc).toBeCloseTo(zones.reduce((s, z) => s + z.geometry.kwc, 0), 9);
    // Chaque pan porte SA production (ACAL355) ; le total en est la somme, jamais un prorata.
    for (const z of zones) expect(typeof z.result?.annualKwh).toBe('number');
    expect(result.annualKwh).toBe(zones.reduce((s, z) => s + (z.result?.annualKwh ?? 0), 0));
  });
});

// R3 (visuel lot 7) — deux documents ouverts l'un après l'autre (même module, mêmes ids de pan) : le
// second ne garde rien des numéros du premier ; il est enregistré sans geste octet-identique.
describe('R3 — un document ouvert après un autre repart d’une mémoire de numéros vide', () => {
  const avecNumeros = (numeros: (number | null)[]) => {
    const doc = JSON.parse(JSON.stringify(EXEMPLE)) as { zones: Array<{ id: string; geometry: { panels: Array<Record<string, unknown>> } }> };
    const z1 = doc.zones.find((z) => z.id === 'z1')!;
    z1.geometry.panels.forEach((p, i) => { // en place : l'ordre des clés du contrat est gardé
      if (numeros[i] == null) delete p.n;
      else p.n = numeros[i];
    });
    return doc;
  };

  it('A (z1 : n = 3, 4) puis B (z1 sans n) : B est nommé par SES clés (le rang), pas par celles de A', () => {
    ouvrirAtelier({ id: null, geometrie: { roof_layout: avecNumeros([3, 4]) }, cibleVendue: false });
    expect(registreAtelier.historique('z1').plafond).toBe(4);
    const b = avecNumeros([null, null]);
    const { c } = ouvrirAtelier({ id: null, geometrie: { roof_layout: JSON.parse(JSON.stringify(b)) }, cibleVendue: false });
    expect(registreAtelier.modules('z1')).toEqual([]);
    expect(registreAtelier.historique('z1').plafond).toBe(0);
    expect(identifiantsModulesParCellule([0, 1], 'z1')).toEqual(['z1#1', 'z1#2']);
    expect(differences(b, enregistrerAtelier(c, null))).toEqual([]);
  });

  it('A puis B numéroté (z1 : n = 7, 9) : chaque n stocké de B relu et réécrit tel quel', () => {
    ouvrirAtelier({ id: null, geometrie: { roof_layout: avecNumeros([3, 4]) }, cibleVendue: false });
    const b = avecNumeros([7, 9]);
    const { c } = ouvrirAtelier({ id: null, geometrie: { roof_layout: JSON.parse(JSON.stringify(b)) }, cibleVendue: false });
    expect(identifiantsModulesParCellule([0, 1], 'z1')).toEqual(['z1#7', 'z1#9']);
    const sortie = enregistrerAtelier(c, null);
    expect(differences(b, sortie)).toEqual([]); // même critère que l'aller-retour ACAL31 ci-dessus
    expect((sortie.zones[0] as { geometry: { panels: Array<{ n?: number }> } }).geometry.panels.map((p) => p.n)).toEqual([7, 9]);
  });
});

// ACAL1601 — la place des factures mensuelles saisies au contrat, validée par un VRAI validateur
// JSON Schema sur le schéma lu dans le dépôt (jamais une copie).
describe('ACAL1601 — consumption.factures_mois au contrat roof_layout_v2', () => {
  const schema = JSON.parse(readFileSync(join(
    racineDepot(), 'backend', 'django_core', 'apps', 'calepinage', 'contract_samples', 'roof_layout_v2.schema.json',
  ), 'utf8')) as Record<string, unknown>;
  const valider = new Ajv2020({ strict: false, allErrors: true }).compile(schema);
  const avec = (factures: unknown) => {
    const doc = JSON.parse(JSON.stringify(EXEMPLE)) as Record<string, Record<string, unknown>>;
    doc.consumption = { ...doc.consumption, factures_mois: factures };
    return doc;
  };
  const trois = [{ mois: 1, valeur: 520, unite: 'kwh' }, { mois: 2, valeur: 480, unite: 'kwh' }, { mois: 3, valeur: 450, unite: 'kwh' }];

  it('trois factures mensuelles conformes, mois 13 refusé', () => {
    expect(valider(avec(trois))).toBe(true);
    expect(valider(avec([{ mois: 13, valeur: 520, unite: 'kwh' }]))).toBe(false);
    expect(valider(avec([{ mois: 1, valeur: 520, unite: 'w' }]))).toBe(false);
    expect(valider(avec([{ mois: 1, valeur: -1, unite: 'kwh' }]))).toBe(false);
    expect(valider(avec([{ mois: 1, valeur: 300, unite: 'mad' }]))).toBe(true);
  });

  it('un document sans la clé reste conforme', () => {
    expect((EXEMPLE.consumption as Record<string, unknown>).factures_mois).toBeUndefined();
    expect(valider(JSON.parse(JSON.stringify(EXEMPLE)))).toBe(true);
  });
});
// ACAL1970 (revue) — un pan EN PENTE tourné au nord, sans module, avec un besoin : la résolution de fond de la
// réouverture (`close()` → `recalc()` → chemin pente) peut noter (ou retirer) son motif à l'écran, mais « Enregistrer »
// SANS GESTE réécrit le document tel qu'il a été LU : ni motif gagné, ni motif perdu. Un geste sur ce pan l'écrit.
describe('ACAL1970 — motif d’un pan en pente nord vide : aller-retour octet-identique', () => {
  /** L'exemple, avec un pan NON actif passé en pente nord vide à besoin 6 ; enregistré une fois (le document « tel que stocké »). */
  function stocke(motif: boolean) {
    const doc = JSON.parse(JSON.stringify(EXEMPLE)) as { activeAreaId: string; zones: Array<Record<string, unknown>> } & Record<string, unknown>;
    const z = doc.zones.find((p) => p.id !== doc.activeAreaId)!;
    Object.assign(z, { roofType: 'pitched', pitchDeg: 22, facingAzimuthDeg: 0, neededPanels: 6, neededAuto: false });
    delete z.pitchSource;
    z.geometry = { ...(z.geometry as Record<string, unknown>), count: 0, kwc: 0, panels: [] };
    if (motif) doc.motifsPansVides = { [z.id as string]: motifPenteNord(true, 0, 6, 0, 22) };
    reinitialiserNumerotation();
    const premier = ouvrirPuisEnregistrer({ id: null, geometrie: { roof_layout: doc }, cibleVendue: false });
    return { premier, panId: z.id as string };
  }
  const rouvrir = (document: unknown, apres: (c: ReturnType<typeof ouvrirAtelier>['c']) => void) => {
    reinitialiserNumerotation();
    const { c } = ouvrirAtelier({ id: null, geometrie: { roof_layout: JSON.parse(JSON.stringify(document)) }, cibleVendue: false });
    apres(c);
    return enregistrerAtelier(c, null);
  };

  it('sans motif stocké : la résolution de l’ouverture note le motif, le document enregistré sans geste est identique', () => {
    const { premier, panId } = stocke(false);
    expect('motifsPansVides' in premier).toBe(false);
    const sortie = rouvrir(premier, () => noterMotifPanVide(panId, motifPenteNord(true, 0, 6, 0, 22)));
    expect(differences(premier, sortie)).toEqual([]);
  });

  it('motif stocké : la résolution de l’ouverture le retire de la mémoire, il reste au document, identique', () => {
    const { premier, panId } = stocke(true);
    expect((premier as Record<string, unknown>).motifsPansVides).toEqual({ [panId]: motifPenteNord(true, 0, 6, 0, 22) });
    const sortie = rouvrir(premier, () => noterMotifPanVide(panId, null));
    expect(differences(premier, sortie)).toEqual([]);
  });

  it('un GESTE sur ce pan (besoin changé) : le motif de la session est écrit', () => {
    const { premier, panId } = stocke(false);
    const sortie = rouvrir(premier, (c) => {
      const pan = c.areas.find((a) => a.id === panId)!;
      pan.neededPanels = 7;
      noterMotifPanVide(panId, motifPenteNord(true, 0, 7, 0, 22));
    }) as unknown as Record<string, unknown>;
    expect(sortie.motifsPansVides).toEqual({ [panId]: motifPenteNord(true, 0, 7, 0, 22) });
  });
});

/* O106-6 — l'atelier RÉEL (`initRoofToolPro8`) : enregistrer, fermer, rouvrir sans un geste. La facture affichée à la
   réouverture n'est pas celle de l'enregistrement (cas de terrain : 12 panneaux enregistrés, 8 affichés). */
describe('O106-6 — une pose enregistrée se rouvre telle quelle, avec ses marges', () => {
  type Zone = Record<string, unknown> & { id: string };
  type Geo = { panels: { cx: number; cy: number }[]; count: number; kwc: number; poseManuelle: boolean; mode?: string; panelOrientation?: string };
  type Doc = Record<string, unknown> & { zones: (Zone & { geometry: Geo; margeChoisie?: string })[] };
  type Api = { serializeLayout: () => Doc; appliquerSection: (cle: string, valeur: unknown) => void };

  /** Un pan rectangulaire de l × p mètres, tourné de `rot` rad, décalé de `est` mètres. */
  const rectangle = (l: number, p: number, rot = 0, est = 0) => [[-l / 2, -p / 2], [l / 2, -p / 2], [l / 2, p / 2], [-l / 2, p / 2]].map(([x, y]) => [
    -7.62 + (est + x * Math.cos(rot) - y * Math.sin(rot)) / (111320 * Math.cos((33.59 * Math.PI) / 180)),
    33.59 + (x * Math.sin(rot) + y * Math.cos(rot)) / 111320,
  ]);
  const pan = (id: string, roofType: string, vertices: number[][]): Zone => ({
    id, label: id, vertices, obstacles: [], roofType, pitchDeg: 22, facingAzimuthDeg: 180, facingManual: true, neededAuto: true,
  });
  const documentDe = (zones: Zone[], suite: Record<string, unknown> = {}) => ({
    version: 2, pin: { lat: 33.59, lng: -7.62 }, outline: [], billKwh: null, activeAreaId: zones[0].id, zones, ...suite,
  });
  const copie = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

  async function ouvrir(doc: unknown, facture: string, libre = false): Promise<Api> {
    vi.resetModules();
    fakeMaps.length = 0;
    setupDom();
    // Les boutons du placement libre, que la page porte et que le DOM du harnais n'a pas.
    for (const id of libre ? ['rp9-layout-toggle', 'rp9-layout-mode-free', 'rp9-layout-mode-lattice'] : []) {
      document.body.appendChild(Object.assign(document.createElement('button'), { id }));
    }
    (document.getElementById('rp9-bill') as HTMLInputElement).value = facture;
    const init = await loadTool();
    let api: Api | null = null;
    init({
      maptilerKey: 't', reducedMotion: true, roofType: createRoofTypeSelect(document), chiffrage: null, rendementPvgis: null,
      hydrate: { devis: { id: null, geometrie: { roof_layout: copie(doc) }, cibleVendue: false } },
      onApiReady: (a: Api) => { api = a; },
    } as never);
    fakeMaps[0].fire('load', {});
    await new Promise((r) => setTimeout(r, 30));
    return api!;
  }
  const enregistrer = (api: Api) => copie(api.serializeLayout());
  const centres = (doc: Doc, i = 0) => (doc.zones[i].geometry?.panels ?? []).map((p) => `${Math.round(p.cx * 1000)}:${Math.round(p.cy * 1000)}`).sort();
  const marge = () => [...document.querySelectorAll('[data-margin][aria-pressed="true"]')].map((b) => b.getAttribute('data-margin')).join('/');
  const choisir = (m: string) => (document.querySelector(`[data-margin="${m}"]`) as HTMLElement).click();
  const epinglerGarder = (doc: Doc, toit: string) => {
    if (toit === 'flat') doc.choixConception = { sel: { family: 'south', tilt: 'reco', orient: 'auto', azimuth: 'south', margin: 'keep' }, epingles: ['margin'] };
    else doc.zones[0].margeChoisie = 'keep';
  };
  const voir = (id: string) => (document.querySelector(`[data-area-select="${id}"]`) as HTMLElement).click();

  const proto = FakeMap.prototype as unknown as Record<string, unknown>;
  const avant = { addLayer: proto.addLayer, parent: Object.getPrototypeOf(FakeMap.prototype) as object };
  beforeEach(() => {
    // La couche 3D est montée (sans WebGL) : c'est elle qui porte le plan de pose.
    proto.addLayer = function addLayer(this: unknown, l: { onAdd?: (m: unknown, gl: unknown) => void }) {
      try { l.onAdd?.(this, {}); } catch { /* pas de WebGL sous jsdom */ }
      return this;
    };
    proto.getPitch = () => 45;
    proto.getZoom = () => 19;
    Object.setPrototypeOf(FakeMap.prototype, new Proxy({}, { get: (_t, k) => (typeof k === 'string' ? () => undefined : undefined) }));
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('hors ligne'))));
  });
  afterEach(() => {
    proto.addLayer = avant.addLayer;
    delete proto.getPitch;
    delete proto.getZoom;
    Object.setPrototypeOf(FakeMap.prototype, avant.parent);
    vi.unstubAllGlobals();
  });

  const RETRAITS = { setbacksM: { lateralM: 0.4, extremityM: 0.6, parapetM: 0.7, jointM: 0.2 }, freeMargins: { setbackM: 0.15, gapM: 0.03 } };
  for (const toit of ['pitched', 'flat']) {
    for (const choix of ['', 'remove', 'keep']) {
      for (const retraits of [false, true]) {
        it(`${toit === 'flat' ? 'toit plat' : 'toit en pente'}, marge ${choix || 'non épinglée'}, retraits ${retraits ? 'saisis' : 'par défaut'}`, async () => {
          let api = await ouvrir(documentDe([pan('z1', toit, rectangle(10, 7, 0.3))], retraits ? RETRAITS : {}), '2500');
          if (choix) choisir(choix);
          const enregistre = enregistrer(api), puce = marge();
          expect(centres(enregistre).length).toBeGreaterThan(7);
          api = await ouvrir(enregistre, '900');
          const relu = enregistrer(api);
          expect(centres(relu)).toEqual(centres(enregistre));
          expect(relu.zones[0].geometry).toEqual(enregistre.zones[0].geometry);
          expect(marge()).toBe(puce);
          if (choix) expect(puce).toBe(choix);
          for (const cle of ['setbacksM', 'freeMargins', 'choixConception']) expect(relu[cle]).toEqual(enregistre[cle]);
          if (retraits) expect(relu).toMatchObject(RETRAITS);
        });
      }
    }

    it(`${toit === 'flat' ? 'toit plat' : 'toit en pente'}, deux pans : chacun garde sa pose et sa marge, actif ou non`, async () => {
      let api = await ouvrir(documentDe([pan('z1', toit, rectangle(10, 7)), pan('z2', toit, rectangle(8, 6, 0, 40))]), '2500');
      choisir('remove');
      voir('z2');
      choisir('keep');
      const enregistre = enregistrer(api);
      expect(enregistre.zones.map((z) => z.geometry.panels.length).every((n) => n > 3)).toBe(true);
      api = await ouvrir(enregistre, '900');
      expect(marge()).toBe('keep');
      voir('z1');
      expect(marge()).toBe('remove');
      voir('z2');
      expect(marge()).toBe('keep');
      const relu = enregistrer(api);
      for (const i of [0, 1]) expect(centres(relu, i)).toEqual(centres(enregistre, i));
    });

    it(`${toit === 'flat' ? 'toit plat' : 'toit en pente'} : ni un ombrage relu ni une facture tapée ne re-pavent la pose rouverte (retouchée à la main)`, async () => {
      const enregistre = enregistrer(await ouvrir(documentDe([pan('z1', toit, rectangle(8, 6))]), '2500'));
      const g = enregistre.zones[0].geometry;
      g.panels.splice(2, 2);
      g.count = g.panels.length;
      g.poseManuelle = true;
      const api = await ouvrir(enregistre, '900');
      expect(centres(enregistrer(api))).toEqual(centres(enregistre));
      api.appliquerSection('horizonProfile', { points: [{ azimuthDeg: 90, elevationDeg: 5 }, { azimuthDeg: 270, elevationDeg: 8 }] });
      expect(centres(enregistrer(api))).toEqual(centres(enregistre));
      setBill('700');
      await new Promise((r) => setTimeout(r, 450));
      expect(centres(enregistrer(api))).toEqual(centres(enregistre));
      expect(enregistrer(api).zones[0].geometry.poseManuelle).toBe(true);
    });

    it(`${toit === 'flat' ? 'toit plat' : 'toit en pente'} : une pose libre revient entière, avec ses marges libres`, async () => {
      const enregistre = enregistrer(await ouvrir(documentDe([pan('z1', toit, rectangle(8, 6))], RETRAITS), '2500'));
      const g = enregistre.zones[0].geometry;
      Object.assign(g, { mode: 'free', poseManuelle: true });
      const parPanneau = g.kwc / g.panels.length;
      g.panels.splice(1, 1);
      g.count = g.panels.length;
      g.kwc = parPanneau * g.count;
      const relu = enregistrer(await ouvrir(enregistre, '900'));
      expect(centres(relu)).toEqual(centres(enregistre));
      // Toute la géométrie, pas les seuls centres : azimut, famille, sens et inclinaison font les coins des modules.
      const { kwc, ...geo } = relu.zones[0].geometry;
      const { kwc: kwcAvant, ...geoAvant } = g;
      expect(geo).toEqual(geoAvant);
      expect(kwc).toBeCloseTo(kwcAvant, 9);
      expect(relu.zones[0].geometry.mode).toBe('free');
      expect(relu).toMatchObject(RETRAITS);
    });

    it(`${toit === 'flat' ? 'toit plat' : 'toit en pente'} : des retraits qui ne laissent plus aucune place ne vident pas la pose enregistrée`, async () => {
      const enregistre = enregistrer(await ouvrir(documentDe([pan('z1', toit, rectangle(8, 6))]), '2500'));
      enregistre.setbacksM = { lateralM: 3.9, extremityM: 2.9, parapetM: 2.9 };
      for (const epinglee of [false, true]) {
        if (epinglee) epinglerGarder(enregistre, toit);
        const relu = enregistrer(await ouvrir(enregistre, '900'));
        expect(centres(relu)).toEqual(centres(enregistre));
        expect(relu.zones[0].geometry.kwc).toBeCloseTo(enregistre.zones[0].geometry.kwc, 6);
      }
    });

    it(`${toit === 'flat' ? 'toit plat' : 'toit en pente'} : une pose que plus aucun pavage n'offre revient entière`, async () => {
      const enregistre = enregistrer(await ouvrir(documentDe([pan('z1', toit, rectangle(10, 7))]), '2500'));
      // Pose « Pleine rive » décalée de 7 cm, sous une marge épinglée « Garder » : aucune grille ne la porte.
      for (const p of enregistre.zones[0].geometry.panels) p.cx += 0.07;
      epinglerGarder(enregistre, toit);
      const relu = enregistrer(await ouvrir(enregistre, '900'));
      expect(centres(relu)).toEqual(centres(enregistre));
      expect(relu.zones[0].geometry.kwc).toBeCloseTo(enregistre.zones[0].geometry.kwc, 6);
      expect(relu.zones[0].geometry.poseManuelle).toBe(false);
    });
  }

  // Délai PROPRE aux cas lents (les autres gardent 30 s) : plusieurs ouvertures de l'atelier réel et des gestes, chacun
  // re-balayant le toit plat. Aussi longs sur `main` (jusqu'à 90 s sur un poste chargé) ; réduire le toit ne gagne rien.
  const DELAI_REBALAYAGES = 120_000;

  // Toit plat 9 × 7 m, 20 modules demandés : le plein sud en loge 12, l'est-ouest 20. La pose libre plein sud se
  // rouvrait, sans un geste, en est-ouest : chaque module tournait d'un quart sur son centre.
  const poserEnLibre = async () => {
    const api = await ouvrir(documentDe([{ ...pan('z1', 'flat', rectangle(9, 7)), neededAuto: false, neededPanels: 20 }]), '2500', true);
    for (const s of ['[data-orient="portrait"]', '#rp9-layout-toggle', '#rp9-layout-mode-free']) cliquer(s);
    return enregistrer(api);
  };

  /** Les fautes DURES de la pose enregistrée d'un pan (module par défaut 2,384 × 1,303 m, en portrait). */
  const fautes = (zone: Record<string, unknown>) => {
    const geo = zone.geometry as { azimuthDeg: number; tiltDeg: number; origin: [number, number]; panels: { cx: number; cy: number }[] };
    const [oLng, oLat] = geo.origin, k = 111320, kx = k * Math.cos((oLat * Math.PI) / 180);
    const ringENU = (zone.vertices as [number, number][]).map(([lng, lat]) => [(lng - oLng) * kx, (lat - oLat) * k]);
    const profondeur = 2.384 * Math.cos((geo.tiltDeg * Math.PI) / 180);
    const plan = { grid: { rowWidthM: 1.303, footprintPerPanelM2: 1.303 * profondeur }, tiltDeg: geo.tiltDeg, pack: { azimuthDeg: geo.azimuthDeg, origin: geo.origin, ringENU } };
    const g = freeGeomFrom(plan as unknown as LayoutPlan, zone.obstacles as Obstacle[])!;
    const ringUV = g.ringENU.map(([x, y]) => toUV(g, x, y));
    const coins = geo.panels.map((p) => panelCornersFor(g, p));
    return coins.flatMap((c, i) => hardViolationsFor(g, ringUV, c, coins.filter((_, j) => j !== i), []));
  };

  it('toit plat 9 × 7 m, besoin 20, placement libre : rouvert puis relu sous un horizon, le document reste le même', async () => {
    const enregistre = await poserEnLibre();
    const g = enregistre.zones[0].geometry;
    expect(g).toMatchObject({ mode: 'free', family: 'south', azimuthDeg: 180, count: 12 });
    const api = await ouvrir(enregistre, '2500', true);
    await new Promise((r) => setTimeout(r, 1200)); // le redessin d'ombrage de l'ouverture, différé
    expect(enregistrer(api).zones[0].geometry).toEqual(g);
    api.appliquerSection('horizonProfile', { points: [{ azimuthDeg: 90, elevationDeg: 5 }, { azimuthDeg: 270, elevationDeg: 8 }] });
    const apres = enregistrer(api).zones[0].geometry;
    expect(apres).toMatchObject({ family: 'south', azimuthDeg: 180, tiltDeg: (g as unknown as { tiltDeg: number }).tiltDeg });
    expect(apres.panels).toEqual(g.panels);
  }, DELAI_REBALAYAGES);

  it('toit plat 9 × 7 m en placement libre : un obstacle posé ne change ni la famille ni l’azimut', async () => {
    const enregistre = await poserEnLibre();
    const g = enregistre.zones[0].geometry as unknown as { family: string; azimuthDeg: number; origin: number[]; panels: { cx: number; cy: number }[] };
    const api = await ouvrir(enregistre, '2500', true);
    await new Promise((r) => setTimeout(r, 1200));
    const [oLng, oLat] = g.origin, { cx, cy } = g.panels[0], k = 111320;
    const coin = (dx: number, dy: number) => [oLng + (cx + dx) / (k * Math.cos((oLat * Math.PI) / 180)), oLat + (cy + dy) / k] as [number, number];
    api.ajouterObstacleDepuisContour([coin(-0.2, -0.2), coin(0.2, -0.2), coin(0.2, 0.2), coin(-0.2, 0.2)], 'chimney');
    expect(enregistrer(api).zones[0].geometry).toMatchObject({ family: 'south', azimuthDeg: 180, mode: 'free' });
    expect(fautes(enregistrer(api).zones[0]).filter((v) => v !== 'outline')).toEqual([]);
    // Un document d'avant sans famille ni azimut : relus de ses panneaux, jamais d'un défaut.
    expect(poseLibreEnregistree({ ...g, mode: 'free', family: undefined, azimuthDeg: undefined }, 'z1')).toMatchObject({ family: 'south', azimuthDeg: 180 });
  }, DELAI_REBALAYAGES);

  it('pose libre est-ouest figée : l’azimut de la pose complète les verrous, sauf si l’utilisateur tient le plein sud', () => {
    // Un toit tourné laisse deux azimuts à l'est-ouest : seul celui de la pose redonne les mêmes modules.
    const ctx = { activeAreaId: 'z1', poseLibreFigee: { areaId: 'z1', family: 'eastwest' as const, azimuthDeg: 112 } };
    const verrous = {};
    completerVerrousPoseLibre(verrous, ctx);
    expect(verrous).toEqual({ orientation: 'eastwest', azimuthDeg: 112 });
    const epingle = { orientation: 'south' as const };
    completerVerrousPoseLibre(epingle, ctx);
    expect(epingle).toEqual({ orientation: 'south' });
  });

  it('clic sur la puce Est-Ouest en placement libre : la famille change bien', async () => {
    const api = await ouvrir(await poserEnLibre(), '2500', true);
    await new Promise((r) => setTimeout(r, 1200));
    vi.stubGlobal('confirm', () => true); // le changement d'axe prévient quand la pose a été retouchée : « oui »
    cliquer('[data-family="eastwest"]');
    expect(enregistrer(api).zones[0].geometry).toMatchObject({ family: 'eastwest', azimuthDeg: 90, mode: 'free' });
    cliquer('[data-azimuth="south"]');
    expect(enregistrer(api).zones[0].geometry).toMatchObject({ family: 'south', azimuthDeg: 180 });
  }, DELAI_REBALAYAGES);

  it('pose libre : une puce qui change l’azimut refait la pose au lieu de faire tourner les modules sur place', async () => {
    vi.stubGlobal('confirm', () => true);
    const api = await ouvrir(documentDe([{ ...pan('z1', 'flat', rectangle(9, 7)), neededAuto: false, neededPanels: 20 }]), '2500', true);
    for (const s of ['[data-orient="portrait"]', '[data-family="eastwest"]', '#rp9-layout-toggle', '#rp9-layout-mode-free']) cliquer(s);
    const depart = enregistrer(api).zones[0].geometry as unknown as { count: number };
    const pose = async (puce: string) => {
      cliquer(puce);
      await Promise.resolve(); // la pose est refaite à la fin du geste
      const zone = enregistrer(api).zones[0];
      const geo = zone.geometry as unknown as { azimuthDeg: number; count: number; kwc: number; panels: unknown[] };
      expect(fautes(zone)).toEqual([]);
      expect(geo.count).toBe(geo.panels.length);
      expect(geo.kwc).toBeCloseTo(geo.count * 0.72, 6);
      return geo;
    };
    const sud = await pose('[data-azimuth="south"]');
    expect(sud.azimuthDeg).toBe(180);
    expect(sud.count).toBeLessThan(depart.count);
    expect(document.body.textContent).toContain(`${depart.count - sud.count} retiré`);
    expect((await pose('[data-family="eastwest"]')).azimuthDeg).toBe(90);
  }, DELAI_REBALAYAGES);

  /* Reprise — un geste qui re-pave après la réouverture vaut le même geste sur un dossier jamais enregistré : le compte de
     la pose rouverte n'est ni un besoin, ni un plafond. */
  const cliquer = (sel: string) => (document.querySelector(sel) as HTMLElement).click();
  const saisir = (id: string, v: string) => {
    const el = document.getElementById(id) as HTMLInputElement;
    el.value = v;
    for (const e of ['input', 'change']) el.dispatchEvent(new Event(e, { bubbles: true }));
  };
  const besoin = () => (document.getElementById('rp9-need-input') as HTMLInputElement).value;
  const lesGestes: Record<string, () => void> = {
    'Pleine rive': () => choisir('remove'),
    'Garder la marge': () => choisir('keep'),
    'Paysage': () => cliquer('[data-orient="landscape"]'),
    'Portrait': () => cliquer('[data-orient="portrait"]'),
    'retrait latéral saisi': () => saisir('rp9-setback-lateral', '0.1'),
    'Réinitialiser': () => cliquer('#rp9-optimum'),
    'besoin tapé': () => saisir('rp9-need-input', '15'),
  };
  const resultat = (api: Api) => {
    const doc = enregistrer(api), z = doc.zones[0];
    return { pose: centres(doc), besoin: besoin(), neededAuto: z.neededAuto, neededPanels: z.neededPanels, marge: marge(), kwc: z.geometry.kwc };
  };
  const gestesDuToit: Record<string, Record<string, () => void>> = {
    pitched: { 'pente': () => cliquer('[data-pitch="30"]') },
    flat: { 'inclinaison': () => saisir('rp9-tilt-range', '20') },
  };
  for (const toit of ['pitched', 'flat']) {
    for (const [nom, geste] of Object.entries({ ...lesGestes, ...gestesDuToit[toit] })) {
      // Avec une facture, le besoin vient d'elle : deux gestes suffisent à le vérifier.
      it.each(nom === 'Pleine rive' || nom === 'Réinitialiser' ? ['', '900'] : [''])(`${toit === 'flat' ? 'toit plat' : 'toit en pente'}, « ${nom} » après réouverture = « ${nom} » sur le dossier jamais enregistré (facture « %s »)`, async (facture) => {
        const neuf = await ouvrir(documentDe([pan('z1', toit, rectangle(10, 8))]), facture);
        choisir('keep');
        const enregistre = enregistrer(neuf), affiche = resultat(neuf);
        geste();
        const attendu = resultat(neuf);
        const api = await ouvrir(enregistre, facture);
        expect(resultat(api)).toEqual(affiche);
        if (!facture) expect(besoin()).toBe('—');
        geste();
        expect(resultat(api)).toEqual(attendu);
        // Un second aller-retour ne ramène pas l'ancien compte.
        const encore = await ouvrir(enregistrer(api), facture);
        expect(resultat(encore)).toEqual(attendu);
      }, toit === 'flat' ? DELAI_REBALAYAGES : undefined);
    }
  }

  it.each(['pitched', 'flat'])('%s, deux pans : revoir un pan ou redessiner l’ombrage ne lui rend pas son compte pour besoin', async (toit) => {
    const neuf = await ouvrir(documentDe([pan('z1', toit, rectangle(10, 8)), pan('z2', toit, rectangle(8, 6, 0, 40))]), '');
    choisir('keep');
    const enregistre = enregistrer(neuf);
    choisir('remove');
    const attendu = resultat(neuf);
    const api = await ouvrir(enregistre, '');
    api.appliquerSection('horizonProfile', { points: [{ azimuthDeg: 90, elevationDeg: 0 }, { azimuthDeg: 270, elevationDeg: 0 }] });
    expect(besoin()).toBe('—');
    voir('z2');
    expect(besoin()).toBe('—');
    voir('z1');
    expect(besoin()).toBe('—');
    expect(centres(enregistrer(api))).toEqual(centres(enregistre));
    choisir('remove');
    expect(resultat(api)).toEqual(attendu);
  }, DELAI_REBALAYAGES);

  // ACAL2167 — sans facture, « Voir » un autre pan puis revenir ne laisse pas sur la note le nombre de la pose rejouée.
  it.each(['pitched', 'flat'])('%s : « Voir » un autre pan puis revenir laisse la note du pan inchangée', async (toit) => {
    const doc = documentDe([pan('z1', toit, rectangle(10, 8)), pan('z2', toit, rectangle(8, 6, 0, 40))]);
    const enregistre = enregistrer(await ouvrir(doc, ''));
    const api = await ouvrir(enregistre, '');
    // La relecture du chiffrage (simulation automatique, « Enregistrer ») repeint la note avec le besoin rendu au pan.
    (api as unknown as { majChiffrage: (c: null) => void }).majChiffrage(null);
    const note = () => document.getElementById('rp9-need-note')!.textContent;
    const avant = note();
    expect(avant).toContain('Aucune cible de puissance');
    voir('z2');
    voir('z1');
    expect(note()).toBe(avant);
  });

  /* R1 — le toit à deux pans (12 × 9 m, pan sud posé, pan nord vide par nature), sans facture : avant comme après
     réouverture, mêmes cotes et mêmes comptes, la cause du pan vide dite, et les panneaux du pan sud toujours dessinés
     quand on regarde le pan nord, même après être passé par l'étape Toit (pose masquée). */
  it('R3 — toit en pente sans facture : « % du besoin » vaut « — », aucun « 0 % » inventé', async () => {
    await ouvrir(documentDe([pan('z1', 'pitched', rectangle(10, 8))]), '');
    const parts = () => [...document.querySelectorAll('#rp9-compare tr')].map((tr) => tr.querySelectorAll('td')[4].textContent);
    expect(parts().length).toBeGreaterThan(0);
    expect(parts().filter((c) => c !== '—')).toEqual([]);
    await ouvrir(documentDe([pan('z1', 'pitched', rectangle(10, 8))]), '2500'); // besoin connu : un pourcentage
    expect(parts().filter((c) => !/^\d+ %$/.test(c ?? ''))).toEqual([]);
  });

  it('R1 — deux pans rouverts : cotes, comptes, cause du pan vide et panneaux dessinés tiennent', async () => {
    let dessinees = 0;
    vi.doMock('./poseMasquee', async (orig) => {
      const m = await orig<typeof import('./poseMasquee')>();
      return { ...m, celluleDessinee: (...a: Parameters<typeof m.celluleDessinee>) => {
        const k = m.celluleDessinee(...a); if (k) dessinees++; return k;
      } };
    });
    const { decouperContour } = await import('./formesToit');
    const decoupe = decouperContour(rectangle(12, 9) as never, 'gable', 22, []);
    if (!decoupe.ok) throw new Error(decoupe.motif);
    const zones = decoupe.pans.map((a) => ({ ...copie(a), neededAuto: true })) as unknown as Zone[];
    const champ = (id: string) => (document.getElementById(id) as HTMLInputElement).value;
    const pause = () => new Promise((r) => setTimeout(r, 450));
    const [sud, nord] = [...zones].sort((a, b) => Math.abs(Number(a.facingAzimuthDeg) - 180) - Math.abs(Number(b.facingAzimuthDeg) - 180)).map((z) => z.id);
    const releve = async (api: Api) => {
      const vu: Record<string, unknown> = {};
      for (const id of [sud, nord]) {
        document.querySelector<HTMLElement>(`[data-area-select="${id}"]`)?.click();
        await pause();
        vu[id] = { longueur: champ('rp9-pan-longueur'), largeur: champ('rp9-pan-largeur'), note: document.getElementById('rp9-need-note')!.textContent };
      }
      // L'étape Toit du Guidé masque la pose pendant qu'on est sur le pan sud, puis on touche le pan nord.
      voir(sud); await pause();
      const coque = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'cal-coque' }));
      coque.setAttribute('data-pose-masquee', '1');
      dessinees = 0;
      document.dispatchEvent(new CustomEvent('cal:pose-etape'));
      expect(dessinees).toBe(0); // masquée : aucun panneau sur la carte
      coque.remove();
      dessinees = 0;
      voir(nord); await pause();
      expect(dessinees).toBe(15); // les panneaux du pan sud, vus depuis le pan nord
      const doc = enregistrer(api);
      return { vu, poses: [sud, nord].map((id) => doc.zones.find((z) => z.id === id)!.geometry?.panels?.length ?? 0), doc };
    };
    const neuf = await releve(await ouvrir(documentDe(zones), ''));
    const relu = await releve(await ouvrir(neuf.doc, ''));
    vi.doUnmock('./poseMasquee');
    expect(neuf.poses).toEqual([15, 0]);
    expect(relu.poses).toEqual(neuf.poses);
    for (const { vu } of [neuf, relu]) {
      expect((vu[nord] as { note: string }).note).toBe('Aucun module : pan en pente (22°) orienté au nord (azimut 0°).');
    }
    for (const id of [sud, nord]) {
      const cotes = (v: unknown) => { const { longueur, largeur } = v as Record<string, string>; return [longueur, largeur]; };
      expect(cotes(relu.vu[id])).toEqual(cotes(neuf.vu[id]));
    }
  });

  it('un geste de marge après réouverture re-pave toujours', async () => {
    const enregistre = enregistrer(await ouvrir(documentDe([pan('z1', 'pitched', rectangle(10, 7))]), '2500'));
    const api = await ouvrir(enregistre, '2500');
    choisir('keep');
    expect(marge()).toBe('keep');
    expect(centres(enregistrer(api)).length).toBeLessThan(centres(enregistre).length);
  });
});
