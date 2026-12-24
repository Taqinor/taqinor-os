/* ============================================================================
   ACAL26 — ALLER-RETOUR DU DOCUMENT DE L'ATELIER (C-ACAL-045, live ATL-01/04/05/06).
   ----------------------------------------------------------------------------
   Un document rouvert portait cinq couches que l'atelier savait LIRE mais qu'aucun
   boot ne posait dans le ctx : surfaces de pose, environnement, matrice d'ombrage
   enregistrée, consommation affinée, couche électrique. « Enregistrer » sans geste
   les effaçait toutes.

   Ce fichier rejoue le VRAI chemin : `hydrateFromDevis` / `hydrateFromLead` (lecture)
   → `appliquerHydratationAuCtx` (la seule fonction d'application, appelée par les
   deux boots) → `serialiserDocumentAtelier` (le sérialiseur câblé du wrapper
   `onApiReady.serializeLayout`). Les couches viennent de l'`exemple` du contrat
   committé `roof_layout_v2.schema.json` (jamais une copie à la main).
   ========================================================================== */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hydrateFromDevis, hydrateFromLead, type SerializedLayout } from './prefill';
import {
  appliquerHydratationAuCtx,
  hydratationDeSection,
  serialiserDocumentAtelier,
  type EtatSerialisationAtelier,
} from './hydratation';
import { creerCoucheElectrique, type DocumentElectrique } from './electrique3d';
import { uniformSetbacks } from '../../lib/roofPro2';
import { emptyCurve } from '../../lib/applianceConsumption';
import { type Ctx } from './context';
import { ctxDeBase, racineDepot } from './harnaisAtelier';
import { enregistrerAtelier, ouvrirAtelier } from './harnaisDocument';
import { type AreaRecord } from './types';
import { lireImageCapture } from './imageCapture'; // ACAL509
import { sensEpingle } from './orientationDocument'; // lot 21 (C1)


function contrat(nom: string): Record<string, unknown> {
  const chemin = join(racineDepot(), 'backend', 'django_core', 'apps', 'calepinage', 'contract_samples', nom);
  return JSON.parse(readFileSync(chemin, 'utf8'));
}

const EXEMPLE = contrat('roof_layout_v2.schema.json').exemple as Record<string, unknown>;
const EQUIPEMENTS = (contrat('electrique_equipements.json').exemple as { electrical: DocumentElectrique })
  .electrical;

/** Une matrice 12×24 : 0,6 de 8 h à 10 h (le scénario de la tâche), 1 ailleurs. */
function matriceOmbrage(): number[][] {
  return Array.from({ length: 12 }, () =>
    Array.from({ length: 24 }, (_, h) => (h >= 8 && h < 10 ? 0.6 : 1)),
  );
}

/** Le document « riche » semé : les zones/surfaces/environnement/consommation de
 *  l'exemple du contrat, une matrice enregistrée et UN onduleur de l'échantillon
 *  électrique. */
function documentRiche(): SerializedLayout {
  const onduleur = (EQUIPEMENTS.equipements ?? []).find((e) => e.type === 'onduleur');
  if (!onduleur) throw new Error('aucun onduleur dans electrique_equipements.json');
  return JSON.parse(
    JSON.stringify({
      version: 2,
      pin: EXEMPLE.pin,
      outline: EXEMPLE.outline,
      billKwh: null,
      activeAreaId: 'z1',
      zones: [
        {
          id: 'z1',
          label: 'Pan Sud',
          vertices: [
            [-7.6, 33.5],
            [-7.5999, 33.5],
            [-7.5999, 33.5001],
            [-7.6, 33.5001],
          ],
          obstacles: [],
          roofType: 'flat',
          pitchDeg: 10,
          facingAzimuthDeg: 180,
          facingManual: false,
          neededPanels: 12,
          neededAuto: true,
        },
      ],
      poseSurfaces: EXEMPLE.poseSurfaces,
      environment: EXEMPLE.environment,
      shading12x24: matriceOmbrage(),
      // La consommation de l'exemple, avec UN appareil saisi (courbe24, appareils et
      // source.saisi_le : les trois que la tâche nomme).
      consumption: {
        ...(EXEMPLE.consumption as Record<string, unknown>),
        appareils: [{ kind: 'clim', label: 'Climatiseur salon', dailyKwh: 6, startHour: 13, endHour: 18, billing: 'onTop' }],
        methode: 'appareils',
      },
      electrical: { equipements: [onduleur], cheminements: [] },
    }),
  ) as SerializedLayout;
}

/** Un ctx d'atelier minimal, construit comme l'état vivant après le boot : zones du
 *  document, zone active posée, réglages de consommation PAR DÉFAUT de l'atelier. */
function ctxApresBoot(zones: AreaRecord[], activeId: string): Ctx {
  const active = zones.find((z) => z.id === activeId) ?? zones[0];
  return {
    ...ctxDeBase(zones, active.id),
    shadeObstructions: [],
    environment: [],
    shadeFactors: null,
    shadeAnnualFactor: 1,
    prodPerKwc: null,
    sunDay: Number.NaN,
    sunHour: Number.NaN,
    consCurve: emptyCurve(),
    consHandEdited: false,
    consAppliances: [],
    consDailyTarget: 0,
    consSeasonal: false,
    consSummerFactor: 1.3,
    consWinterFactor: 0.9,
  } as unknown as Ctx;
}

function etatWrapper(ctx: Ctx, devisOrigin: EtatSerialisationAtelier['devisOrigin']): EtatSerialisationAtelier {
  return {
    devisOrigin,
    solarAccess: null,
    setbacks: uniformSetbacks(),
    horizonProfile: null,
    modules: null,
    coucheElectrique: creerCoucheElectrique(ctx),
  };
}

const CLES = ['poseSurfaces', 'environment', 'shading12x24', 'consumption', 'electrical'] as const;

describe('ACAL26 — les deux boots relisent les cinq couches et « Enregistrer » sans geste les réémet', () => {
  it('hydrateFromDevis → appliquerHydratationAuCtx → serializeLayout conserve poseSurfaces, environment, shading12x24, consumption, electrical', () => {
    const doc = documentRiche();
    const h = hydrateFromDevis({ id: 7, geometrie: { roof_layout: doc }, cible: { panneaux: null }, cibleVendue: false });
    const ctx = ctxApresBoot(h.zones!, h.activeAreaId!);
    appliquerHydratationAuCtx(ctx, h);
    const sortie = serialiserDocumentAtelier(ctx, null, etatWrapper(ctx, { devisId: 7, panelWatt: null, scenario: null }));
    for (const cle of CLES) {
      expect((sortie as unknown as Record<string, unknown>)[cle], cle).toStrictEqual(
        (doc as unknown as Record<string, unknown>)[cle],
      );
    }
    // Le champ au sol reste là avec ses modules rendus par le moteur.
    expect(sortie.poseSurfaces?.[0]?.engine?.modules).toBe(96);
    expect(sortie.electrical?.equipements).toHaveLength(1);
  });

  it('le boot LEAD (calepinage sans devis) applique la MÊME fonction : mêmes cinq couches', () => {
    const doc = documentRiche();
    const h = hydrateFromLead({ roof_point: { lat: 33.5, lng: -7.6 }, roof_layout: doc });
    expect(h.surfacesPose).toHaveLength(2);
    expect(h.environment).toHaveLength(1);
    expect(h.shading12x24?.[0][8]).toBe(0.6);
    expect(h.consSource?.saisi_le).toBe('2026-09-18T10:00:00Z');
    expect(h.electrical?.equipements).toHaveLength(1);
    // Le boot lead n'a pas de zones relues : l'atelier part de sa zone vierge.
    const zoneVierge: AreaRecord = {
      id: 'area-1', label: 'Zone 1', vertices: [], obstacles: [], roofType: 'flat', pitchDeg: 22,
      facingAzimuthDeg: 180, facingManual: false, neededPanels: 0, neededAuto: true, result: null, renderPlan: null,
    };
    const ctx = ctxApresBoot([zoneVierge], 'area-1');
    appliquerHydratationAuCtx(ctx, h);
    const sortie = serialiserDocumentAtelier(ctx, null, etatWrapper(ctx, null));
    for (const cle of CLES) {
      expect((sortie as unknown as Record<string, unknown>)[cle], cle).toStrictEqual(
        (doc as unknown as Record<string, unknown>)[cle],
      );
    }
  });

  it('sans appliquerHydratationAuCtx (le défaut d’avant), les cinq couches disparaissent', () => {
    const doc = documentRiche();
    const h = hydrateFromDevis({ id: 7, geometrie: { roof_layout: doc } });
    const ctx = ctxApresBoot(h.zones!, h.activeAreaId!);
    const sortie = serialiserDocumentAtelier(ctx, null, etatWrapper(ctx, { devisId: 7, panelWatt: null, scenario: null }));
    expect(sortie.poseSurfaces).toBeUndefined();
    expect(sortie.environment).toBeUndefined();
    expect(sortie.shading12x24).toBeNull();
    expect(sortie.consumption).toBeUndefined();
    expect(sortie.electrical).toBeUndefined();
  });

  it('appliquerSection applique UNE clé par la même fonction, sans toucher aux autres', () => {
    const doc = documentRiche();
    const h = hydrateFromDevis({ id: 7, geometrie: { roof_layout: doc } });
    const ctx = ctxApresBoot(h.zones!, h.activeAreaId!);
    appliquerHydratationAuCtx(ctx, h);
    const environnementAvant = ctx.environment;
    appliquerHydratationAuCtx(ctx, hydratationDeSection('poseSurfaces', []));
    expect(ctx.surfacesPose).toEqual([]);
    // L'environnement est le MÊME tableau (référence partagée) et n'a pas bougé.
    expect(ctx.environment).toBe(environnementAvant);
    expect(ctx.environment).toHaveLength(1);
    expect(ctx.electrical?.equipements).toHaveLength(1);
  });
});

/* ============================================================================
   ACAL28 — un calepinage MULTI-PANS rouvert puis enregistré sans geste garde la
   géométrie enregistrée de CHAQUE pan (live ATL-03 : zB perdue, result.panels 30).
   ========================================================================== */
describe('ACAL28 — chaque pan garde sa géométrie enregistrée', () => {
  function geometrie(n: number, face?: 'E' | 'W') {
    return {
      azimuthDeg: 180,
      tiltDeg: 10,
      family: face ? ('eastwest' as const) : ('south' as const),
      flush: false,
      kwc: (n * 720) / 1000,
      count: n,
      origin: [-7.6, 33.5] as [number, number],
      panels: Array.from({ length: n }, (_, i) => ({
        cx: i * 1.2,
        cy: 0,
        ...(face ? { face: i % 2 ? ('W' as const) : ('E' as const) } : {}),
      })),
    };
  }
  function documentDeuxPans(): SerializedLayout {
    const pan = (id: string, n: number, face?: 'E' | 'W') => ({
      id,
      label: id,
      vertices: [[-7.6, 33.5], [-7.5998, 33.5], [-7.5998, 33.5002], [-7.6, 33.5002]],
      obstacles: [],
      roofType: 'flat',
      pitchDeg: 10,
      facingAzimuthDeg: 180,
      facingManual: false,
      neededPanels: n,
      neededAuto: false,
      geometry: geometrie(n, face),
    });
    return JSON.parse(JSON.stringify({
      version: 2, pin: null, outline: [], billKwh: null, activeAreaId: 'zA',
      zones: [pan('zA', 12), pan('zB', 6, 'E')],
      result: { panels: 18, kwc: 12.96, annualKwh: 21000, savings: null },
    })) as SerializedLayout;
  }

  it('deux zones avec geometry : serializeLayout réémet zB.geometry et result.panels 18', () => {
    const doc = documentDeuxPans();
    const h = hydrateFromDevis({ id: 4, geometrie: { roof_layout: doc }, cibleVendue: false });
    const ctx = ctxApresBoot(h.zones!, h.activeAreaId!);
    appliquerHydratationAuCtx(ctx, h);
    const sortie = serialiserDocumentAtelier(ctx, null, etatWrapper(ctx, { devisId: 4, panelWatt: null, scenario: null }));
    expect(sortie.zones[1].geometry).toStrictEqual(doc.zones[1].geometry);
    expect(sortie.zones[0].geometry).toStrictEqual(doc.zones[0].geometry);
    expect(sortie.result?.panels).toBe(18);
    // Les faces E/O des chevrons dos à dos de zB sont réémises telles quelles.
    expect(sortie.zones[1].geometry?.panels.map((p) => p.face)).toEqual(['E', 'W', 'E', 'W', 'E', 'W']);
    // Aucun pan n'est recalculé ici : la production enregistrée est conservée, jamais 0.
    expect(sortie.result?.annualKwh).toBeCloseTo(21000, 6);
  });

  it('sans géométrie enregistrée sur l’AreaRecord (le défaut d’avant), zB disparaît du document', () => {
    const doc = documentDeuxPans();
    const h = hydrateFromDevis({ id: 4, geometrie: { roof_layout: doc }, cibleVendue: false });
    for (const z of h.zones!) delete z.geometrieEnregistree;
    const ctx = ctxApresBoot(h.zones!, h.activeAreaId!);
    const sortie = serialiserDocumentAtelier(ctx, null, etatWrapper(ctx, null));
    expect(sortie.zones[1].geometry).toBeUndefined();
    expect(sortie.result?.panels).toBe(0);
  });

  // ACAL355 (C-ACAL-VER-007, rejeu B1) — A sud 6,6 kWc 11 220 kWh + B est 3,3 kWc 4 620 kWh.
  it('un pan non revisité garde SA production enregistrée', () => {
    const pan = (id: string, n: number, kwh: number) => ({
      id, label: id, vertices: [[-7.6, 33.5], [-7.5998, 33.5], [-7.5998, 33.5002], [-7.6, 33.5002]],
      obstacles: [], roofType: 'flat', pitchDeg: 10, facingAzimuthDeg: 180, facingManual: false,
      neededPanels: n, neededAuto: false, geometry: { ...geometrie(n), kwc: (n * 550) / 1000 }, result: { annualKwh: kwh },
    });
    const doc = JSON.parse(JSON.stringify({
      version: 2, pin: null, outline: [], billKwh: null, activeAreaId: 'zA',
      zones: [pan('zA', 12, 11220), pan('zB', 6, 4620)],
      result: { panels: 18, kwc: 9.9, annualKwh: 15840, savings: null },
    })) as SerializedLayout;
    // Enregistrer sans geste ⇒ chaque `zones[i].result` repart octet-identique.
    const intact = enregistrerAtelier(ouvrirAtelier({ id: 4, geometrie: { roof_layout: doc }, cibleVendue: false }).c);
    expect(intact.zones.map((z) => z.result)).toStrictEqual([{ annualKwh: 11220 }, { annualKwh: 4620 }]);
    // Retouche de A (pose déplacée, production recalculée à 11 220), B jamais visité.
    const { c } = ouvrirAtelier({ id: 4, geometrie: { roof_layout: doc }, cibleVendue: false });
    c.areas[0].geometrieEnregistree!.panels[0].cy = 0.5;
    c.areas[0].result = { panels: 12, kwc: 6.6, annualKwh: 11220, savingsLow: 0, savingsHigh: 0 };
    const sortie = enregistrerAtelier(c);
    expect(sortie.zones[1].result).toStrictEqual({ annualKwh: 4620 });
    expect(sortie.result?.annualKwh).toBe(15840);
  });
});

/* ============================================================================
   ACAL29 — choix de conception épinglés : enregistrés, relus, réappliqués.
   ========================================================================== */
describe('ACAL29 — choixConception voyage avec le document', () => {
  function ctxAvecChoix(zones: AreaRecord[]): Ctx {
    const ctx = ctxApresBoot(zones, zones[0].id) as unknown as Record<string, unknown>;
    ctx.sel = { family: 'south', tilt: 'reco', orient: 'auto', azimuth: 'south', margin: 'keep' };
    ctx.pinned = new Set();
    ctx.useRecommended = true;
    ctx.rec = null;
    return ctx as unknown as Ctx;
  }

  it("choixConception {tilt:10 épinglé, family:'south'} → hydraté → serializeLayout rend tiltDeg 10 et le même choixConception", () => {
    const doc = documentRiche();
    (doc.zones[0] as unknown as Record<string, unknown>).geometry = {
      azimuthDeg: 180, tiltDeg: 10, family: 'south', flush: false, kwc: 1.44, count: 2,
      origin: [-7.6, 33.5], panels: [{ cx: 0, cy: 0 }, { cx: 1.2, cy: 0 }],
    };
    const choix = { family: 'south', tilt: 10, orient: 'auto', azimuth: 'reco', margin: 'reco', epingles: ['family', 'tilt'] };
    (doc as unknown as Record<string, unknown>).choixConception = choix;
    const h = hydrateFromDevis({ id: 5, geometrie: { roof_layout: doc }, cibleVendue: false });
    const ctx = ctxAvecChoix(h.zones!);
    appliquerHydratationAuCtx(ctx, h);
    expect(ctx.sel.tilt).toBe(10);
    expect([...ctx.pinned]).toEqual(['family', 'tilt']);
    expect(ctx.useRecommended).toBe(false);
    const sortie = serialiserDocumentAtelier(ctx, null, etatWrapper(ctx, { devisId: 5, panelWatt: null, scenario: null }));
    expect(sortie.zones[0].geometry?.tiltDeg).toBe(10);
    expect(sortie.choixConception).toEqual(choix);
  });

  it("ACAL469 — hydratationDeSection('choixConception') épingle inclinaison ET azimut, serializeLayout les relit (mutant : azimut non épinglé ⇒ échec)", () => {
    const doc = documentRiche();
    const h = hydrateFromDevis({ id: 5, geometrie: { roof_layout: doc }, cibleVendue: false });
    const ctx = ctxAvecChoix(h.zones!);
    appliquerHydratationAuCtx(ctx, hydratationDeSection('choixConception', { tilt: 25, azimuth: 180, epingles: ['tilt', 'azimuth'] }));
    expect(ctx.sel.tilt).toBe(25);
    expect(ctx.sel.azimuth).toBe('south');
    expect([...ctx.pinned]).toEqual(['tilt', 'azimuth']);
    expect(ctx.useRecommended).toBe(false);
    const sortie = serialiserDocumentAtelier(ctx, null, etatWrapper(ctx, { devisId: 5, panelWatt: null, scenario: null }));
    expect(sortie.choixConception).toMatchObject({ tilt: 25, azimuth: 180, epingles: ['tilt', 'azimuth'] });
  });

  it('sans choix épinglé, aucune clé choixConception (document identique)', () => {
    const doc = documentRiche();
    const h = hydrateFromDevis({ id: 5, geometrie: { roof_layout: doc }, cibleVendue: false });
    const ctx = ctxAvecChoix(h.zones!);
    appliquerHydratationAuCtx(ctx, h);
    const sortie = serialiserDocumentAtelier(ctx, null, etatWrapper(ctx, null));
    expect('choixConception' in sortie).toBe(false);
  });
});

describe('Lot 21 (C1) — le sens choisi du pan ACTIF survit au rechargement du dossier puis à « Enregistrer »', () => {
  function ctxRecharge(zones: AreaRecord[], actif: string): Ctx {
    const ctx = ctxApresBoot(zones, actif) as unknown as Record<string, unknown>;
    ctx.sel = { family: 'south', tilt: 'reco', orient: 'auto', azimuth: 'south', margin: 'keep' };
    ctx.pinned = new Set();
    ctx.pitchedLocks = {};
    ctx.useRecommended = true;
    ctx.rec = null;
    ctx.activeArea = () => zones.find((z) => z.id === actif);
    return ctx as unknown as Ctx;
  }
  const sensDu = (doc: SerializedLayout) => doc.zones.map((z) => (z as { orientationChoisie?: string }).orientationChoisie);

  for (const [roofType, sens] of [['flat', 'portrait'], ['pitched', 'landscape']] as const) {
    it(`document à UN pan (${roofType}, « ${sens} » choisi) → rechargé → enregistré sans geste : le champ est toujours là`, () => {
      const doc = documentRiche();
      doc.zones = [{ ...doc.zones[0], roofType, orientationChoisie: sens } as never];
      const h = hydrateFromDevis({ id: 5, geometrie: { roof_layout: JSON.parse(JSON.stringify(doc)) }, cibleVendue: false });
      const ctx = ctxRecharge(h.zones!, h.activeAreaId!);
      appliquerHydratationAuCtx(ctx, h);
      expect(sensEpingle(ctx)).toBe(sens); // reposé AVANT le premier pavage (puce enfoncée)
      const etat = etatWrapper(ctx, { devisId: 5, panelWatt: null, scenario: null });
      expect(sensDu(serialiserDocumentAtelier(ctx, null, etat))).toEqual([sens]);
      expect(sensDu(serialiserDocumentAtelier(ctx, null, etat))).toEqual([sens]); // deux enregistrements de suite
    });
  }

  it('P102-02 — toit en pente, marge « Garder » : rechargée avant le premier pavage, enregistrée sans geste, elle est toujours là', () => {
    const doc = documentRiche();
    doc.zones = [{ ...doc.zones[0], roofType: 'pitched', margeChoisie: 'keep' } as never];
    const h = hydrateFromDevis({ id: 5, geometrie: { roof_layout: JSON.parse(JSON.stringify(doc)) }, cibleVendue: false });
    const ctx = ctxRecharge(h.zones!, h.activeAreaId!);
    appliquerHydratationAuCtx(ctx, h);
    expect(ctx.pitchedLocks.margin).toBe('keep'); // le verrou que lit `buildPitchedLocks` : la puce dit « Garder »
    const etat = etatWrapper(ctx, { devisId: 5, panelWatt: null, scenario: null });
    const margeDe = () => (serialiserDocumentAtelier(ctx, null, etat).zones[0] as { margeChoisie?: string }).margeChoisie;
    expect(margeDe()).toBe('keep');
    delete ctx.pitchedLocks.margin; // choix relâché : la clé ne revient pas du document relu
    expect(margeDe()).toBeUndefined();
  });

  it('document d’avant le lot 21 (pan sans sens choisi) : le démarrage garde l’épingle relue de choixConception (ACAL29)', () => {
    const doc = documentRiche();
    doc.zones = [doc.zones[0]];
    (doc as unknown as Record<string, unknown>).choixConception = { family: 'south', tilt: 'reco', orient: 'landscape', azimuth: 'reco', margin: 'reco', epingles: ['orient'] };
    const h = hydrateFromDevis({ id: 5, geometrie: { roof_layout: doc }, cibleVendue: false });
    const ctx = ctxRecharge(h.zones!, h.activeAreaId!);
    appliquerHydratationAuCtx(ctx, h);
    expect([...ctx.pinned]).toEqual(['orient']);
    expect(ctx.sel.orient).toBe('landscape');
  });
});

describe('ACAL251 — hydrateFromLead ne sème pas un contour inutilisable', () => {
  const contour: Array<[number, number]> = [[33.5, -7.6], [33.5, -7.599], [33.501, -7.599], [33.501, -7.6]];

  it('contour_utilisable === false : aucun sommet éditable, centré sur le repère servi', () => {
    const h = hydrateFromLead({ roof_point: { lat: 33.6, lng: -7.7 }, roof_outline: contour, contour_utilisable: false });
    expect(h.vertices).toEqual([]);
    expect(h.center).toEqual([-7.7, 33.6]);
  });

  it('contour utilisable (ou drapeau absent, tunnel public) : le pan est semé comme avant', () => {
    expect(hydrateFromLead({ roof_outline: contour, contour_utilisable: true }).vertices).toHaveLength(4);
    expect(hydrateFromLead({ roof_outline: contour }).vertices).toHaveLength(4);
  });
});

/* ============================================================================
   ACAL459 — la table d'ombrage par direction survit à une réédition : enregistrer, rouvrir,
   enregistrer ⇒ octet-identique tant que les sources n'ont pas bougé ; sinon la clé est retirée.
   Les noms viennent de l'`exemple` du contrat `calepinage_table_ombrage.json` (ACAL389).
   ========================================================================== */
describe('ACAL459 — shadeTable survivante à une réédition', () => {
  const table = JSON.parse(JSON.stringify(
    ((contrat('calepinage_table_ombrage.json').exemple as { zones: Array<{ geometry: { shadeTable: unknown } }> }).zones[0].geometry.shadeTable),
  )) as { signature: string };
  // ACAL460 — la vue du ciel, aux noms de l'`exemple` du MÊME contrat (écrite par `vueCiel.ts`).
  const ciel = JSON.parse(JSON.stringify(
    ((contrat('calepinage_table_ombrage.json').exemple as { zones: Array<{ geometry: { skyViewFactor: unknown } }> }).zones[0].geometry.skyViewFactor),
  ));
  function docAvecTable(): SerializedLayout {
    const pan = (id: string) => ({
      id, label: id, vertices: [[-7.6, 33.5], [-7.5998, 33.5], [-7.5998, 33.5002], [-7.6, 33.5002]],
      obstacles: [], roofType: 'flat', pitchDeg: 10, facingAzimuthDeg: 180, facingManual: false,
      neededPanels: 2, neededAuto: false,
      geometry: {
        azimuthDeg: 180, tiltDeg: 10, family: 'south', flush: false, kwc: 1.44, count: 2, origin: [-7.6, 33.5],
        panels: [{ cx: 0, cy: 0 }, { cx: 1.2, cy: 0 }], shadeTable: table, skyViewFactor: ciel,
      },
    });
    return JSON.parse(JSON.stringify({
      version: 2, pin: null, outline: [], billKwh: null, activeAreaId: 'zA', zones: [pan('zA'), pan('zB')],
      result: { panels: 4, kwc: 2.88, annualKwh: 4000, savings: null },
    })) as SerializedLayout;
  }
  const rouvrir = (doc: SerializedLayout, signature: string | undefined) => {
    const h = hydrateFromDevis({ id: 5, geometrie: { roof_layout: doc }, cibleVendue: false });
    const ctx = ctxApresBoot(h.zones!, h.activeAreaId!);
    appliquerHydratationAuCtx(ctx, h);
    const etat = etatWrapper(ctx, { devisId: 5, panelWatt: null, scenario: null });
    return serialiserDocumentAtelier(ctx, null, { ...etat, solarAccess: signature ? { signatureOmbrage: signature } : null });
  };

  it('sources inchangées (même signature) : enregistrer, rouvrir, enregistrer rend la même table', () => {
    const doc = docAvecTable();
    const un = rouvrir(doc, table.signature);
    expect(un.zones.map((z) => z.geometry?.shadeTable)).toStrictEqual([table, table]);
    const deux = rouvrir(JSON.parse(JSON.stringify(un)) as SerializedLayout, table.signature);
    expect(JSON.stringify(deux.zones)).toBe(JSON.stringify(un.zones));
  });

  it('une obstruction déplacée (autre signature) : la table relue est retirée, jamais gardée périmée', () => {
    const sortie = rouvrir(docAvecTable(), 'fnv1a-autre');
    expect(sortie.zones.map((z) => [Boolean(z.geometry), z.geometry && 'shadeTable' in z.geometry])).toEqual([[true, false], [true, false]]);
  });

  it('ACAL460 — skyViewFactor : même signature ⇒ identique après enregistrer, rouvrir, enregistrer ; autre signature ⇒ retiré', () => {
    const cle = (z: { geometry?: object }) => (z.geometry as { skyViewFactor?: unknown } | undefined)?.skyViewFactor;
    const un = rouvrir(docAvecTable(), table.signature);
    expect(un.zones.map(cle)).toStrictEqual([ciel, ciel]);
    expect(rouvrir(JSON.parse(JSON.stringify(un)) as SerializedLayout, table.signature).zones.map(cle)).toStrictEqual([ciel, ciel]);
    expect(rouvrir(docAvecTable(), 'fnv1a-autre').zones.map(cle)).toEqual([undefined, undefined]);
  });
});

describe('ACAL520 — le cadenas d’un pan survit à l’aller-retour', () => {
  const aller = (verrouille: boolean) => {
    const doc = documentRiche();
    if (verrouille) (doc.zones[0] as { verrouille?: boolean }).verrouille = true;
    const h = hydrateFromDevis({ id: 5, geometrie: { roof_layout: doc }, cibleVendue: false });
    const ctx = ctxApresBoot(h.zones!, h.activeAreaId!);
    appliquerHydratationAuCtx(ctx, h);
    return { h, sortie: serialiserDocumentAtelier(ctx, null, etatWrapper(ctx, { devisId: 5, panelWatt: null, scenario: null })) };
  };
  it('`verrouille` revient tel quel', () => {
    const { h, sortie } = aller(true);
    expect(h.zones![0].verrouille).toBe(true);
    expect(sortie.zones[0].verrouille).toBe(true);
  });
  it('un pan sans drapeau n’en gagne aucun (octet pour octet)', () => {
    const { h, sortie } = aller(false);
    expect(h.zones![0].verrouille).toBeUndefined();
    expect('verrouille' in sortie.zones[0]).toBe(false);
  });
});

describe('ACAL510 — `existant` et `anneeMiseEnService` survivent à l’aller-retour', () => {
  const aller = (zone: Record<string, unknown>) => {
    const doc = documentRiche();
    Object.assign(doc.zones[0], zone);
    const h = hydrateFromDevis({ id: 5, geometrie: { roof_layout: doc }, cibleVendue: false });
    const ctx = ctxApresBoot(h.zones!, h.activeAreaId!);
    appliquerHydratationAuCtx(ctx, h);
    return { h, sortie: serialiserDocumentAtelier(ctx, null, etatWrapper(ctx, { devisId: 5, panelWatt: null, scenario: null })) };
  };
  it('case et année reviennent', () => {
    const { h, sortie } = aller({ existant: true, anneeMiseEnService: 2019 });
    expect(h.zones![0]).toMatchObject({ existant: true, anneeMiseEnService: 2019 });
    expect(sortie.zones[0]).toMatchObject({ existant: true, anneeMiseEnService: 2019 });
  });
  it('année non saisie : null relu, aucune année émise ; pan sans drapeau : aucune clé', () => {
    const { h, sortie } = aller({ existant: true });
    expect(h.zones![0].anneeMiseEnService).toBeNull();
    expect('anneeMiseEnService' in sortie.zones[0]).toBe(false);
    const neuf = aller({}).sortie.zones[0];
    expect('existant' in neuf || 'anneeMiseEnService' in neuf).toBe(false);
  });
});

describe('ACAL579 — la portée entre pieds fait l’aller-retour', () => {
  const aller = (zone: Record<string, unknown>, vider = false) => {
    const doc = documentRiche();
    Object.assign(doc.zones[0], zone);
    const h = hydrateFromDevis({ id: 5, geometrie: { roof_layout: doc }, cibleVendue: false });
    const ctx = ctxApresBoot(h.zones!, h.activeAreaId!);
    appliquerHydratationAuCtx(ctx, h);
    if (vider) for (const a of ctx.areas) delete a.porteeEntrePieds; // le champ vidé à l'écran
    return serialiserDocumentAtelier(ctx, null, etatWrapper(ctx, { devisId: 5, panelWatt: null, scenario: null }));
  };
  it('saisir, enregistrer, rouvrir ⇒ valeur relue ; vider le champ ⇒ plus aucune clé', () => {
    const p = { valeurM: 2.4, source: 'notice du système, p. 4' };
    expect(aller({ porteeEntrePieds: p }).zones[0]).toMatchObject({ porteeEntrePieds: p });
    expect('porteeEntrePieds' in aller({ porteeEntrePieds: p }, true).zones[0]).toBe(false);
  });
});

describe('ACAL509 — imageCapture fait l’aller-retour', () => {
  const aller = (capture?: unknown) => {
    const doc = documentRiche() as unknown as Record<string, unknown>;
    if (capture) doc.imageCapture = capture;
    const h = hydrateFromDevis({ id: 5, geometrie: { roof_layout: doc as unknown as SerializedLayout }, cibleVendue: false });
    const ctx = ctxApresBoot(h.zones!, h.activeAreaId!);
    appliquerHydratationAuCtx(ctx, h);
    return serialiserDocumentAtelier(ctx, null, etatWrapper(ctx, { devisId: 5, panelWatt: null, scenario: null })) as unknown as Record<string, unknown>;
  };
  it('l’échantillon du contrat revient avec la même date et la même source', () => {
    const exemple = contrat('roof_layout_v2.schema.json').exemple_image_capture;
    expect(aller(exemple).imageCapture).toEqual(exemple);
  });
  it('une date future est refusée, une source vide aussi ; un document sans clé n’émet rien', () => {
    expect(lireImageCapture('2999-01-01', 'x')).toMatchObject({ ok: false, champ: 'date' });
    expect(lireImageCapture('2025-02-30', 'x')).toMatchObject({ ok: false, champ: 'date' });
    expect(lireImageCapture('2025-03-21', ' ')).toMatchObject({ ok: false, champ: 'source' });
    expect(lireImageCapture('2025-03-21', 'x').ok).toBe(true);
    expect('imageCapture' in aller()).toBe(false);
  });
});

describe('ACAL585 — le châssis N × M d’un pan fait l’aller-retour', () => {
  const PAN = { rangs: 2, modulesParRang: 10, jeuEntreRangsM: 0.03, source: 'notice du châssis' };
  const aller = (chassis?: unknown) => {
    const doc = documentRiche() as unknown as { zones: Array<Record<string, unknown>> };
    if (chassis) doc.zones[0].chassis = chassis;
    const h = hydrateFromDevis({ id: 5, geometrie: { roof_layout: doc as unknown as SerializedLayout }, cibleVendue: false });
    const ctx = ctxApresBoot(h.zones!, h.activeAreaId!);
    appliquerHydratationAuCtx(ctx, h);
    return { ctx, doc: serialiserDocumentAtelier(ctx, null, etatWrapper(ctx, { devisId: 5, panelWatt: null, scenario: null })) as unknown as { zones: Array<Record<string, unknown>> } };
  };
  it('saisi ⇒ relu sur le pan puis réémis ; vidé ⇒ plus aucune clé `chassis`', () => {
    const { ctx, doc } = aller(PAN);
    expect(ctx.areas[0].chassis).toEqual(PAN);
    expect(doc.zones[0].chassis).toEqual(PAN);
    delete ctx.areas[0].chassis;
    const vide = serialiserDocumentAtelier(ctx, null, etatWrapper(ctx, { devisId: 5, panelWatt: null, scenario: null })) as unknown as { zones: Array<Record<string, unknown>> };
    expect('chassis' in vide.zones[0]).toBe(false);
  });
  it('rien saisi ⇒ aucune clé', () => {
    expect('chassis' in aller().doc.zones[0]).toBe(false);
  });
});

describe('ACAL593 — les repères de chantier font l’aller-retour', () => {
  const aller = (reperes?: unknown[]) => {
    const doc = documentRiche() as unknown as Record<string, unknown>;
    if (reperes) doc.reperesChantier = reperes;
    const h = hydrateFromDevis({ id: 5, geometrie: { roof_layout: doc as unknown as SerializedLayout }, cibleVendue: false });
    const ctx = ctxApresBoot(h.zones!, h.activeAreaId!);
    appliquerHydratationAuCtx(ctx, h);
    return serialiserDocumentAtelier(ctx, null, etatWrapper(ctx, { devisId: 5, panelWatt: null, scenario: null })) as unknown as Record<string, unknown>;
  };
  it('une ancre de 2 m revient avec son rayon et son texte', () => {
    const r = { id: 'r1', type: 'ancre_antichute', texte: 'côté rue', rayonM: 2, point: [-7.62, 33.58] };
    expect(aller([r]).reperesChantier).toEqual([r]);
  });
  it('aucun repère ⇒ aucune clé', () => {
    expect('reperesChantier' in aller()).toBe(false);
  });
});

describe('ACAL780 — les charges à venir (consumption.charges) font l’aller-retour', () => {
  const VOITURE = { type: 'vehicule', km_par_jour: 30, kwh_par_100km: 16, fenetre_recharge: [22, 23] };
  const ouvrirAvec = (charges?: unknown[]) => {
    const doc = documentRiche() as unknown as { consumption: Record<string, unknown> };
    if (charges) doc.consumption.charges = charges;
    return ouvrirAtelier({ id: 9, geometrie: { roof_layout: doc as unknown as SerializedLayout }, cibleVendue: false }).c;
  };
  const charges = (c: Ctx) => (enregistrerAtelier(c).consumption as { charges?: unknown[] }).charges;

  it('charges relues puis ré-enregistrées à l’identique ; aucune clé sans charge', () => {
    expect(charges(ouvrirAvec([VOITURE]))).toEqual([VOITURE]);
    expect(charges(ouvrirAvec())).toBeUndefined();
  });

  it('une charge saisie sort dans consumption.charges ; la liste vidée sort vide', () => {
    const c = ouvrirAvec([VOITURE]);
    (c as unknown as { consCharges: unknown[] }).consCharges = [{ ...VOITURE, deja_dans_les_factures: true }];
    expect(charges(c)).toEqual([{ ...VOITURE, deja_dans_les_factures: true }]);
    (c as unknown as { consCharges: unknown[] }).consCharges = [];
    expect(charges(c)).toEqual([]);
  });

  it('chargeDepuisSaisie : 30 km, 16 kWh/100 km, 22-24 h ; un champ vide est refusé sans défaut', async () => {
    const { chargeDepuisSaisie, estRefusCharge, fenetreDepuisTexte } = await import('./chargesAvenir');
    expect(chargeDepuisSaisie('vehicule', { km_par_jour: '30', kwh_par_100km: '16', fenetre_recharge: '22-24' })).toEqual(VOITURE);
    const refus = chargeDepuisSaisie('vehicule', { km_par_jour: '30', kwh_par_100km: '', fenetre_recharge: '22-24' });
    expect(estRefusCharge(refus) && refus.champ).toBe('kwh_par_100km');
    expect(chargeDepuisSaisie('pac', { puissance_kw: '6', cop: '3,2', heures_fonctionnement: '6-8' }))
      .toEqual({ type: 'pac', puissance_kw: 6, cop: 3.2, heures_fonctionnement: [6, 7] });
    // la borne de fin est EXCLUE : « 22-24 » = 2 h, « 6-7 » = 1 h, « 22-2 » (minuit) = 4 h, « 7 » = 1 h
    expect(fenetreDepuisTexte('22-24')).toEqual([22, 23]);
    expect(fenetreDepuisTexte('6-7')).toEqual([6]);
    expect(fenetreDepuisTexte('22-2')).toEqual([22, 23, 0, 1]);
    expect(fenetreDepuisTexte('7')).toEqual([7]);
  });
});

// ACAL1609 — une charge à venir SEULE ne fait plus disparaître la maison : la base écrite
// n'est jamais une courbe nulle quand une facture est connue (socle de la session, sinon la
// facture du lead servie à l'atelier, convertie comme la carte « Recommandation »).
describe('ACAL1609 — charge seule ⇒ pas de base nulle', () => {
  const VOITURE = { type: 'vehicule', km_par_jour: 30, kwh_par_100km: 16, fenetre_recharge: [22, 23] };
  const ctxChargeSeule = (extra: Record<string, unknown>) => ({
    consCurve: emptyCurve(), consHandEdited: false, consAppliances: [], consDailyTarget: 0,
    consSeasonal: false, consSource: null, consCharges: [VOITURE], ...extra,
  }) as unknown as Ctx;
  const somme = (c: number[]) => c.reduce((a, b) => a + b, 0);

  it('lead à 900 MAD/mois, voiture seule : la base est la courbe de la facture, jamais 24 zéros', async () => {
    const { serializeConsumption } = await import('./prefill');
    const { billToAnnualKwh } = await import('../../lib/estimatorBrainV2');
    const { baselineCurve } = await import('../../lib/applianceConsumption');
    const conso = serializeConsumption(ctxChargeSeule({ opts: { factureMensuelleMad: 900 } })).consumption!;
    expect(conso.charges).toEqual([VOITURE]);
    expect(somme(conso.courbe24 ?? [])).toBeGreaterThan(0);
    expect(conso.courbe24).toEqual(baselineCurve(billToAnnualKwh(900) / 365));
    expect(conso.methode).toBe('facture');
  });

  it('un socle de session (12 kWh/j) prime ; une courbe éditée à la main reste telle quelle', async () => {
    const { serializeConsumption } = await import('./prefill');
    const conso = serializeConsumption(ctxChargeSeule({ consDailyTarget: 12, opts: { factureMensuelleMad: 900 } })).consumption!;
    expect(somme(conso.courbe24 ?? [])).toBeCloseTo(12, 9);
    const main = serializeConsumption(ctxChargeSeule({ consHandEdited: true })).consumption!;
    expect(main.courbe24).toEqual(emptyCurve());
  });

  // ACAL1962 — ni facture ni socle : aucune courbe de base (clé omise), la charge seule est écrite.
  it('sans facture ni socle : pas de courbe24 (jamais 24 zéros), la charge est écrite ; un document relu qui portait ses zéros les garde', async () => {
    const { serializeConsumption } = await import('./prefill');
    const conso = serializeConsumption(ctxChargeSeule({})).consumption!;
    expect('courbe24' in conso).toBe(false);
    expect(conso.charges).toEqual([VOITURE]);
    const relu = serializeConsumption(
      ctxChargeSeule({ documentRelu: { consumption: { courbe24: emptyCurve(), methode: 'facture' } } }),
    ).consumption!;
    expect(relu.courbe24).toEqual(emptyCurve());
    // Une courbe RÉELLE relue, retombée à zéro par un geste, sans facture ni socle : pas de zéros fantômes.
    const tombee = serializeConsumption(
      ctxChargeSeule({ documentRelu: { consumption: { courbe24: Array(24).fill(0.3), methode: 'courbe' } } }),
    ).consumption!;
    expect('courbe24' in tombee).toBe(false);
  });
});
