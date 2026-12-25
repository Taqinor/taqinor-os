// Tests ciblés de prefill.ts — la sérialisation CAL102 (mesures) + CAL57/CAL59 (arêtes
// typées, bâtiment). D'autres extensions v2 (CAL66/CAL67/CAL72…) ajouteront leurs propres
// describe() ici au lieu d'un fichier par tâche (même contrat v2, même fichier source).
import { describe, expect, it } from 'vitest';
import {
  serializeMeasurements,
  deserializeMeasurements,
  serializeEnvironment,
  deserializeEnvironment,
  serializeLayout,
  deserializeLayout,
  serializeSolarAccess,
  deserializeSolarAccess,
  deserializeSetbacksFromLayout,
  deserializeHorizonProfileFromLayout,
  deserializeSceneFromLayout,
  hydrateFromDevis,
  lireCouchesDocument,
  geometrieZoneActive,
  memeJson,
} from './prefill';
import { appliquerHydratationAuCtx, hydratationDeSection } from './hydratation';
import { uniformSetbacks, type PerimeterSetbacks } from '../../lib/roofPro2';
import { type HorizonProfile } from '../../lib/horizonEngine';
import { type Measurement } from './mesureUi';
import { type EnvironmentObject } from './environment';
import { type Ctx } from './context';
import { panDeTest, ctxMinimal } from './harnaisAtelier';
import { type AreaRecord } from './types';
import { creerCoucheElectrique } from './electrique3d';
import { grilleSansEcartes } from './grilleRetenue'; // R74-D2
import { type PanelGrid } from '../../lib/estimatorBrainV2'; // R74-D2
import { basculerSensDePose, changerSensSiPermis, memoriserSensDuPan, repartirSansSensChoisi, reposerSensDuPan, sensEpingle, SENS_NON_CHANGE } from './orientationDocument'; // lot 21

const zone = panDeTest;

const makeCtx = ctxMinimal;

describe('CAL102 — serializeMeasurements', () => {
  it('conserve les mesures géométriquement valides, intactes', () => {
    const list: Measurement[] = [
      { id: 'm1', kind: 'distance', points: [[0, 0], [0, 1]], label: 'côté sud' },
      { id: 'm2', kind: 'area', points: [[0, 0], [1, 0], [1, 1]] },
    ];
    expect(serializeMeasurements(list)).toEqual(list);
  });

  it('écarte une mesure géométriquement invalide pour son genre, sans toucher aux autres', () => {
    const list: Measurement[] = [
      { id: 'm1', kind: 'distance', points: [[0, 0]] }, // < 2 points : invalide
      { id: 'm2', kind: 'distance', points: [[0, 0], [0, 1]] }, // valide
    ];
    const out = serializeMeasurements(list);
    expect(out).toHaveLength(1);
    expect(out[0].id).toBe('m2');
  });

  it('écarte une mesure sans id ou d’un genre inconnu', () => {
    const list = [
      { id: '', kind: 'distance', points: [[0, 0], [0, 1]] },
      { id: 'm2', kind: 'diagonale', points: [[0, 0], [0, 1]] },
    ] as unknown as Measurement[];
    expect(serializeMeasurements(list)).toEqual([]);
  });

  it('null/undefined/non-tableau → tableau vide (jamais une exception)', () => {
    expect(serializeMeasurements(null)).toEqual([]);
    expect(serializeMeasurements(undefined)).toEqual([]);
    expect(serializeMeasurements([] as Measurement[])).toEqual([]);
  });

  it('omet `label` quand absent (jamais `label: undefined` dans le JSON)', () => {
    const out = serializeMeasurements([{ id: 'm1', kind: 'distance', points: [[0, 0], [0, 1]] }]);
    expect('label' in out[0]).toBe(false);
  });
});

describe('CAL102 — deserializeMeasurements', () => {
  it('relit measurements depuis un layout complet', () => {
    const layout = { measurements: [{ id: 'm1', kind: 'distance', points: [[0, 0], [0, 1]] }] };
    expect(deserializeMeasurements(layout)).toEqual(layout.measurements);
  });

  it('accepte aussi un tableau brut directement', () => {
    const raw = [{ id: 'm1', kind: 'angle', points: [[0, 0], [1, 1], [1, 0]] }];
    expect(deserializeMeasurements(raw)).toEqual(raw);
  });

  it('round-trip : serializeMeasurements → deserializeMeasurements = identité (mesures valides)', () => {
    const list: Measurement[] = [{ id: 'm1', kind: 'distance', points: [[-7.6, 33.5], [-7.601, 33.5]], label: 'test' }];
    const written = { measurements: serializeMeasurements(list) };
    expect(deserializeMeasurements(written)).toEqual(list);
  });

  it('un JSON douteux (measurements absent/mal formé) → tableau vide, jamais une exception', () => {
    expect(deserializeMeasurements(null)).toEqual([]);
    expect(deserializeMeasurements({})).toEqual([]);
    expect(deserializeMeasurements({ measurements: 'nope' })).toEqual([]);
  });
});

describe('CAL67 — serializeEnvironment / deserializeEnvironment', () => {
  it('conserve un objet valide, intact', () => {
    const list: EnvironmentObject[] = [
      { id: 'e1', kind: 'arbre', centerLng: -7.6, centerLat: 33.5, heightM: 6, crownDiameterM: 4, evergreen: true },
    ];
    expect(serializeEnvironment(list)).toEqual(list);
  });

  it('écarte un objet sans id, de genre inconnu, ou aux coordonnées non finies', () => {
    const list = [
      { id: '', kind: 'arbre', centerLng: -7.6, centerLat: 33.5 },
      { id: 'e2', kind: 'ovni', centerLng: -7.6, centerLat: 33.5 },
      { id: 'e3', kind: 'arbre', centerLng: NaN, centerLat: 33.5 },
      { id: 'e4', kind: 'batiment', centerLng: -7.6, centerLat: 33.5 },
    ] as unknown as EnvironmentObject[];
    const out = serializeEnvironment(list);
    expect(out).toHaveLength(1);
    expect(out[0].id).toBe('e4');
  });

  it('n’écrit heightM/crownDiameterM que s’ils sont finis et positifs (jamais 0 ou négatif)', () => {
    const out = serializeEnvironment([
      { id: 'e1', kind: 'arbre', centerLng: -7.6, centerLat: 33.5, heightM: 0, crownDiameterM: -2 } as EnvironmentObject,
    ]);
    expect('heightM' in out[0]).toBe(false);
    expect('crownDiameterM' in out[0]).toBe(false);
  });

  it('round-trip : serialize → deserialize = identité pour un objet valide', () => {
    const list: EnvironmentObject[] = [{ id: 'e1', kind: 'batiment', centerLng: -7.6, centerLat: 33.5, heightM: 5, lengthM: 8, widthM: 6 }];
    const written = { environment: serializeEnvironment(list) };
    expect(deserializeEnvironment(written)).toEqual(list);
  });

  it('null/undefined/mal formé → tableau vide, jamais une exception', () => {
    expect(deserializeEnvironment(null)).toEqual([]);
    expect(deserializeEnvironment({})).toEqual([]);
    expect(deserializeEnvironment({ environment: 'nope' })).toEqual([]);
  });
});

describe('CAL67 — serializeLayout porte l’environnement (additif)', () => {
  it('absent du layout quand ctx.environment est vide/undefined', () => {
    const areas = [zone('z1')];
    const layout = serializeLayout(makeCtx(areas));
    expect('environment' in layout).toBe(false);
  });

  it('présent et round-trippable quand renseigné', () => {
    const areas = [zone('z1')];
    const ctx = makeCtx(areas);
    (ctx as unknown as { environment: EnvironmentObject[] }).environment = [
      { id: 'e1', kind: 'arbre', centerLng: -7.6002, centerLat: 33.4998, heightM: 6, crownDiameterM: 4 },
    ];
    const layout = serializeLayout(ctx);
    expect(layout.environment).toHaveLength(1);
    expect(deserializeEnvironment(layout)).toEqual(ctx.environment);
  });
});

describe('CAL57 — arêtes typées, sérialisées', () => {
  it('une zone seule (pas d’adjacence) porte un égout + des arêtes inconnues, jamais de faîtière', () => {
    const areas = [zone('z1')];
    const layout = serializeLayout(makeCtx(areas));
    const z = layout.zones[0];
    expect(z.edges).toBeTruthy();
    expect(z.edges!.length).toBe(4);
    expect(z.edges!.some((e) => e.type === 'egout')).toBe(true);
    expect(z.edges!.some((e) => e.type === 'faitage')).toBe(false);
  });

  it('un document ancien SANS edges se relit sans en gagner (round-trip verbatim, pas de déduction à la lecture)', () => {
    const areas = [zone('z1')];
    const layout = serializeLayout(makeCtx(areas));
    delete (layout.zones[0] as { edges?: unknown }).edges;
    const back = deserializeLayout(layout);
    expect(back[0].edges).toBeUndefined();
  });

  it('les arêtes survivent à un aller-retour de sérialisation (round-trip)', () => {
    const areas = [zone('z1')];
    const layout = serializeLayout(makeCtx(areas));
    const back = deserializeLayout(layout);
    expect(back[0].edges).toEqual(layout.zones[0].edges);
  });
});

describe('CAL66/CAL72 — hauteur d’obstacle + provenance, sérialisées', () => {
  it('heightM et provenance survivent au round-trip quand renseignés', () => {
    const areas = [
      zone('z1', {
        obstacles: [{ id: 'o1', centerLng: -7.5995, centerLat: 33.5905, lengthM: 1, widthM: 1, heightM: 1.2, provenance: 'MESURE' }],
      }),
    ];
    const layout = serializeLayout(makeCtx(areas));
    expect(layout.zones[0].obstacles[0].heightM).toBe(1.2);
    expect(layout.zones[0].obstacles[0].provenance).toBe('MESURE');
    const back = deserializeLayout(layout);
    expect(back[0].obstacles[0].heightM).toBe(1.2);
    expect(back[0].obstacles[0].provenance).toBe('MESURE');
  });

  it('absents par défaut (comportement historique)', () => {
    const areas = [zone('z1', { obstacles: [{ id: 'o1', centerLng: -7.5995, centerLat: 33.5905, lengthM: 1, widthM: 1 }] })];
    const layout = serializeLayout(makeCtx(areas));
    expect('heightM' in layout.zones[0].obstacles[0]).toBe(false);
    expect('provenance' in layout.zones[0].obstacles[0]).toBe(false);
  });
});

describe('CAL59 — buildingId (multi-bâtiments)', () => {
  it('absent par défaut (bâtiment unique, comportement historique)', () => {
    const areas = [zone('z1')];
    const layout = serializeLayout(makeCtx(areas));
    expect('buildingId' in layout.zones[0]).toBe(false);
  });

  it('porté par zone quand renseigné, et survit au round-trip', () => {
    const areas = [zone('z1', { buildingId: 'bat-1' }), zone('z2', { buildingId: 'bat-2' })];
    const layout = serializeLayout(makeCtx(areas, 'z2'));
    expect(layout.zones.find((z) => z.id === 'z1')!.buildingId).toBe('bat-1');
    expect(layout.zones.find((z) => z.id === 'z2')!.buildingId).toBe('bat-2');
    const back = deserializeLayout(layout);
    expect(back.find((a) => a.id === 'z1')!.buildingId).toBe('bat-1');
    expect(back.find((a) => a.id === 'z2')!.buildingId).toBe('bat-2');
  });
});

// CAL248 — l'accès solaire par module vivait côté client et ne sortait jamais de l'écran.
// Il voyage désormais DANS le document, dans la forme figée par le contrat v2
// (`$defs/solarAccess` de roof_layout_v2.schema.json).
describe('CAL248 — accès solaire par module persisté dans le document', () => {
  /** Plan de rendu minimal : seuls les champs lus par `serializeLayout` sont fournis. */
  function planWith(panelCount: number) {
    const panels = Array.from({ length: panelCount }, (_, i) => ({ cx: i * 1.2, cy: 0 }));
    return {
      pack: { origin: [-7.6, 33.59] as [number, number], azimuthDeg: 180 },
      grid: { panels, kwc: panelCount * 0.72 },
      tiltDeg: 15,
      family: 'south',
      flush: false,
      count: panelCount,
    } as unknown as AreaRecord['renderPlan'];
  }
  const access = (values: Array<number | null>) => ({
    values,
    // ACAL138 — méthode OBJET (contrat ACAL2) et période annuelle.
    method: { horizon: false, rangees: false, resolution: 'annuelle', description: 'Astronomie + lancer de rayon sur les obstructions renseignées, pondéré par le profil horaire du lieu.' },
    assumptions: { periode: 'annee' },
    computedAt: '2026-09-20T10:00:00.000Z',
  });

  it('solarAccess : une valeur par module posé, méthode objet, deux sérialisations identiques (ACAL138)', () => {
    const areas = [zone('z1', { renderPlan: planWith(3) })];
    const meta = { solarAccessByZone: { z1: access([0.98, 0.6, 0.42]) } };
    const premier = serializeLayout(makeCtx(areas), null, meta);
    const second = serializeLayout(makeCtx(areas), null, meta);
    expect(JSON.stringify(second)).toBe(JSON.stringify(premier));
    expect(premier.zones[0].geometry!.solarAccess!.values).toHaveLength(premier.zones[0].geometry!.count);
    // Une PHRASE n'est plus écrite ; sans date de calcul, rien n'est écrit (jamais une date refaite).
    expect(serializeSolarAccess({ ...access([0.9, 0.8, 0.7]), method: 'phrase' as never }, 3)).toBeNull();
    expect(serializeSolarAccess({ ...access([0.9, 0.8, 0.7]), computedAt: '' }, 3)).toBeNull();
    // Un document ANCIEN (phrase) se relit, normalisé en objet sans rien inventer.
    const ancien = deserializeSolarAccess({ solarAccess: { ...access([0.9, 0.8, 0.7]), method: 'phrase libre' } }, 3);
    expect(ancien?.method).toEqual({ description: 'phrase libre' });
  });

  it('geometrieZoneActive(ctx, meta) porte solarAccess.values ; sans meta, aucun solarAccess (ACAL728)', () => {
    const ctx = makeCtx([zone('z1', { renderPlan: planWith(3) })]);
    ctx.activeAreaId = 'z1';
    const avec = geometrieZoneActive(ctx, { solarAccessByZone: { z1: access([0.98, 0.6, 0.42]) } });
    expect(avec?.solarAccess?.values).toEqual([0.98, 0.6, 0.42]);
    expect(geometrieZoneActive(ctx)?.solarAccess).toBeUndefined();
  });

  it('absent par défaut : un document SANS accès solaire reste identique à aujourd’hui', () => {
    const areas = [zone('z1', { renderPlan: planWith(3) })];
    const layout = serializeLayout(makeCtx(areas));
    expect(layout.zones[0].geometry).toBeTruthy();
    expect('solarAccess' in (layout.zones[0].geometry as object)).toBe(false);
  });

  it('écrit par zone, avec valeurs / méthode / hypothèses / date de calcul', () => {
    const areas = [zone('z1', { renderPlan: planWith(3) })];
    const layout = serializeLayout(makeCtx(areas), null, {
      solarAccessByZone: { z1: access([0.98, 0.6, 0.42]) },
    });
    const sa = layout.zones[0].geometry!.solarAccess!;
    expect(sa.values).toEqual([0.98, 0.6, 0.42]);
    expect(sa.method).toMatchObject({ resolution: 'annuelle' });
    expect(sa.assumptions).toEqual({ periode: 'annee' });
    expect(sa.computedAt).toBe('2026-09-20T10:00:00.000Z');
  });

  it('bandes (ACAL721) : écrites alignées sur values, relues à l’identique ; absentes sans bandes', () => {
    const areas = [zone('z1', { renderPlan: planWith(3) })];
    const bandes = [[0.5, 0.8, 0.9], [0.9, 0.95, 1], null];
    const avec = serializeLayout(makeCtx(areas), null, {
      solarAccessByZone: { z1: { ...access([0.7, 0.9, 1]), bandes } },
    });
    expect(avec.zones[0].geometry!.solarAccess!.bandes).toEqual(bandes);
    const round = JSON.parse(JSON.stringify(avec));
    expect(deserializeSolarAccess(round.zones[0].geometry, 3)?.bandes).toEqual(bandes);
    // Longueur décalée : la liste est omise, jamais tronquée ni complétée par `values`.
    expect(serializeSolarAccess({ ...access([0.7, 0.9, 1]), bandes: [[0.5, 0.8]] }, 3)).not.toHaveProperty('bandes');
    // Sans bandes : le document sort comme avant.
    const sans = serializeLayout(makeCtx(areas), null, { solarAccessByZone: { z1: access([0.7, 0.9, 1]) } });
    expect(sans.zones[0].geometry!.solarAccess).not.toHaveProperty('bandes');
  });

  it('aller-retour JSON : les valeurs sont conservées à l’identique', () => {
    const areas = [zone('z1', { renderPlan: planWith(3) })];
    const layout = serializeLayout(makeCtx(areas), null, {
      solarAccessByZone: { z1: access([0.98, 0.6, 0.42]) },
    });
    const round = JSON.parse(JSON.stringify(layout));
    expect(deserializeSolarAccess(round.zones[0].geometry, 3)).toEqual(layout.zones[0].geometry!.solarAccess);
  });

  it('un document SANS accès solaire se relit sans erreur (jamais une valeur reconstituée)', () => {
    expect(deserializeSolarAccess(undefined, 3)).toBeNull();
    expect(deserializeSolarAccess({}, 3)).toBeNull();
    expect(deserializeSolarAccess({ solarAccess: { values: [] } }, 3)).toBeNull();
  });

  it('valeurs DÉCALÉES (longueur ≠ nombre de modules) : rien n’est écrit, jamais complété', () => {
    const areas = [zone('z1', { renderPlan: planWith(3) })];
    const layout = serializeLayout(makeCtx(areas), null, {
      solarAccessByZone: { z1: access([0.9, 0.8]) },
    });
    expect('solarAccess' in (layout.zones[0].geometry as object)).toBe(false);
  });

  it('une valeur aberrante devient null (non calculé), jamais corrigée en silence', () => {
    const sa = serializeSolarAccess(access([1.4, -0.2, 0.5]), 3);
    expect(sa!.values).toEqual([null, null, 0.5]);
  });

  it('rien de calculé du tout → rien d’écrit (aucun module à 100 % par défaut)', () => {
    expect(serializeSolarAccess(access([null, null, null]), 3)).toBeNull();
  });

  it('NON-RÉGRESSION : les autres chiffres du document ne bougent pas', () => {
    const areas = [zone('z1', { renderPlan: planWith(3) })];
    const sans = serializeLayout(makeCtx(areas));
    const avec = serializeLayout(makeCtx(areas), null, { solarAccessByZone: { z1: access([1, 0.5, 0.5]) } });
    expect(avec.result).toEqual(sans.result);
    expect(avec.zones[0].geometry!.count).toBe(sans.zones[0].geometry!.count);
    expect(avec.zones[0].geometry!.kwc).toBe(sans.zones[0].geometry!.kwc);
    expect(avec.zones[0].geometry!.panels).toEqual(sans.zones[0].geometry!.panels);
  });

  // Lot 69 (ombrage-perime) — deux pans, A actif : la table d'accès de B ne peut sortir que d'une longueur égale à SA pose.
  const geoDe = (n: number, valeurs?: Array<number | null>) => ({
    azimuthDeg: 180, tiltDeg: 15, family: 'south', flush: false, kwc: n * 0.5, count: n, origin: [-7.6, 33.59],
    panels: Array.from({ length: n }, (_, i) => ({ cx: i * 1.2, cy: 0 })),
    ...(valeurs ? { solarAccess: access(valeurs) } : {}),
  }) as unknown as NonNullable<AreaRecord['geometrieEnregistree']>;
  const alignes = (doc: ReturnType<typeof serializeLayout>) =>
    doc.zones.every((z) => !z.geometry?.solarAccess || z.geometry.solarAccess.values.length === z.geometry.panels.length);

  it('lot 69 — pose de B changée pendant que A est actif : B ne sort jamais avec une table d’une autre longueur', () => {
    // B quitté avec 3 panneaux et sa table de 3 ; puis re-pavé à 5 (retrait, module) sans être rouvert : il repart VERBATIM.
    const b = zone('b', { geometrieEnregistree: geoDe(3, [0.9, 0.8, 0.7]), renderPlan: planWith(5) });
    const doc = serializeLayout(makeCtx([zone('a', { renderPlan: planWith(4) }), b], 'a'), null, {
      solarAccessByZone: { a: access([1, 1, 0.9, 0.8]) },
    });
    expect(doc.zones[1].geometry!.panels).toHaveLength(3);
    expect(doc.zones[1].geometry!.solarAccess!.values).toEqual([0.9, 0.8, 0.7]);
    // B sans pose enregistrée, re-pavé à 5 : aucune table (seul le pan actif en reçoit une), jamais celle de A.
    const neuf = serializeLayout(makeCtx([zone('a', { renderPlan: planWith(4) }), zone('b', { renderPlan: planWith(5) })], 'a'), null, {
      solarAccessByZone: { a: access([1, 1, 0.9, 0.8]) },
    });
    expect(neuf.zones[1].geometry!.solarAccess).toBeUndefined();
    expect(alignes(doc) && alignes(neuf)).toBe(true);
  });

  it('lot 69 — une table relue d’une autre pose (12 panneaux, 2 valeurs) n’est pas réécrite : le pan part sans table', () => {
    // Pan non actif réémis verbatim (ACAL28) : sa pose reste, la table décalée tombe (le serveur dira « ombrage à calculer »).
    const doc = serializeLayout(makeCtx([zone('a', { renderPlan: planWith(4) }), zone('b', { geometrieEnregistree: geoDe(12, [0.9, 0.8]) })], 'a'));
    expect(doc.zones[1].geometry!.panels).toHaveLength(12);
    expect(doc.zones[1].geometry!.count).toBe(12);
    expect(doc.zones[1].geometry!.solarAccess).toBeUndefined();
    // Pan ACTIF pas encore re-pavé (aucun plan) : même règle sur sa géométrie enregistrée.
    const actif = serializeLayout(makeCtx([zone('b', { geometrieEnregistree: geoDe(12, [0.9, 0.8]) })]));
    expect(actif.zones[0].geometry!.panels).toHaveLength(12);
    expect(actif.zones[0].geometry!.solarAccess).toBeUndefined();
    // Une table alignée relue repart telle quelle (rien ne change pour un document sain).
    const sain = serializeLayout(makeCtx([zone('a', { renderPlan: planWith(4) }), zone('b', { geometrieEnregistree: geoDe(2, [0.9, 0.8]) })], 'a'));
    expect(sain.zones[1].geometry!.solarAccess!.values).toEqual([0.9, 0.8]);
    expect(alignes(doc) && alignes(actif) && alignes(sain)).toBe(true);
  });
});

describe('CAL76 — les quatre retraits de rive (setbacksM) persistés dans le document', () => {
  it('absent par défaut : un document sans setbacksM ne porte pas la clé', () => {
    const areas = [zone('z1')];
    const layout = serializeLayout(makeCtx(areas));
    expect('setbacksM' in layout).toBe(false);
  });

  it('écrit à la racine quand fourni par l’appelant (meta.setbacksM)', () => {
    const areas = [zone('z1')];
    const setbacks: PerimeterSetbacks = { lateralM: 0.6, extremityM: 0.7, parapetM: 0.4, jointM: 0.3 };
    const layout = serializeLayout(makeCtx(areas), null, { setbacksM: setbacks });
    expect(layout.setbacksM).toEqual(setbacks);
  });

  it('aller-retour JSON : les quatre valeurs sont conservées à l’identique', () => {
    const areas = [zone('z1')];
    const setbacks: PerimeterSetbacks = { lateralM: 0.6, extremityM: 0.7, parapetM: 0.4, jointM: 0.3 };
    const layout = serializeLayout(makeCtx(areas), null, { setbacksM: setbacks });
    const round = JSON.parse(JSON.stringify(layout));
    expect(deserializeSetbacksFromLayout(round)).toEqual(setbacks);
  });

  it('un document SANS setbacksM (antérieur à CAL76) se relit sans erreur : null, jamais une valeur inventée', () => {
    expect(deserializeSetbacksFromLayout(undefined)).toBeNull();
    expect(deserializeSetbacksFromLayout({})).toBeNull();
  });

  it('valeur douteuse dans le JSON (négative, non finie) : assainie, jamais une exception', () => {
    const cleaned = deserializeSetbacksFromLayout({
      setbacksM: { lateralM: -1, extremityM: Number.NaN, parapetM: 0.4, jointM: -0.5 },
    });
    expect(cleaned).toEqual({ lateralM: 0, extremityM: expect.any(Number), parapetM: 0.4, jointM: 0 });
  });

  it('NON-RÉGRESSION : écrire setbacksM ne change aucun autre chiffre du document', () => {
    const areas = [zone('z1')];
    const sans = serializeLayout(makeCtx(areas));
    const avec = serializeLayout(makeCtx(areas), null, { setbacksM: uniformSetbacks(0.5) });
    expect(avec.result).toEqual(sans.result);
    expect(avec.zones).toEqual(sans.zones);
  });
});

describe('CAL93 — le profil d’horizon lointain (horizonProfile) persisté dans le document', () => {
  const profil: HorizonProfile = {
    source: 'saisie',
    points: [{ azimuthDeg: 90, heightDeg: 8 }, { azimuthDeg: 270, heightDeg: 12 }],
    hauteurMaxDeg: 12,
  };

  it('absent par défaut : un document sans horizonProfile ne porte pas la clé', () => {
    const areas = [zone('z1')];
    const layout = serializeLayout(makeCtx(areas));
    expect('horizonProfile' in layout).toBe(false);
  });

  it('moins de deux points exploitables : rien n’est écrit', () => {
    const areas = [zone('z1')];
    const layout = serializeLayout(makeCtx(areas), null, {
      horizonProfile: { source: 'saisie', points: [{ azimuthDeg: 90, heightDeg: 8 }], hauteurMaxDeg: 8 },
    });
    expect('horizonProfile' in layout).toBe(false);
  });

  it('écrit à la racine, points triés et hauteurMaxDeg RECALCULÉE (jamais recopiée)', () => {
    const areas = [zone('z1')];
    const layout = serializeLayout(makeCtx(areas), null, {
      horizonProfile: { ...profil, hauteurMaxDeg: 999 }, // valeur fausse fournie, doit être ignorée
    });
    expect(layout.horizonProfile!.hauteurMaxDeg).toBe(12);
    expect(layout.horizonProfile!.points.map((p) => p.azimuthDeg)).toEqual([90, 270]);
  });

  it('aller-retour JSON : le profil est conservé à l’identique', () => {
    const areas = [zone('z1')];
    const layout = serializeLayout(makeCtx(areas), null, { horizonProfile: profil });
    const round = JSON.parse(JSON.stringify(layout));
    expect(deserializeHorizonProfileFromLayout(round)).toEqual(profil);
  });

  it('un document SANS horizonProfile (antérieur à CAL93) se relit sans erreur : null', () => {
    expect(deserializeHorizonProfileFromLayout(undefined)).toBeNull();
    expect(deserializeHorizonProfileFromLayout({})).toBeNull();
    expect(deserializeHorizonProfileFromLayout({ horizonProfile: { source: 'saisie', points: [{ azimuthDeg: 1, heightDeg: 2 }] } })).toBeNull();
  });

  it('NON-RÉGRESSION : écrire horizonProfile ne change aucun autre chiffre du document', () => {
    const areas = [zone('z1')];
    const sans = serializeLayout(makeCtx(areas));
    const avec = serializeLayout(makeCtx(areas), null, { horizonProfile: profil });
    // D-ACAL-VER2-1 (ACAL367) : avec un horizon, la production porte sa
    // `signatureOmbrage` (empreinte des entrées d'ombrage, pas un chiffre).
    const { signatureOmbrage, ...chiffres } = avec.result;
    expect(typeof signatureOmbrage).toBe('string');
    expect(chiffres).toEqual(sans.result);
    const sansSignature = (z) => {
      if (!z.result) return z;
      const { signatureOmbrage: _s, ...r } = z.result;
      return { ...z, result: r };
    };
    expect(avec.zones.map(sansSignature)).toEqual(sans.zones);
  });
});

describe('CALX119 — l’instant du soleil de scène (scene.sunDay/sunHour) persisté', () => {
  it('ctx sans sunDay/sunHour finis (contexte de test minimal) : la clé `scene` n’est pas écrite', () => {
    const areas = [zone('z1')];
    const layout = serializeLayout(makeCtx(areas));
    expect('scene' in layout).toBe(false);
  });

  it('écrit `scene` avec l’instant COURANT de `ctx.sunDay`/`ctx.sunHour`, verbatim', () => {
    const areas = [zone('z1')];
    const ctx = { ...makeCtx(areas), sunDay: 172, sunHour: 14.5 };
    const layout = serializeLayout(ctx);
    expect(layout.scene).toEqual({ sunDay: 172, sunHour: 14.5 });
  });

  it('aller-retour JSON : une date choisie survit à serializeLayout puis réhydratation', () => {
    const areas = [zone('z1')];
    const ctx = { ...makeCtx(areas), sunDay: 45, sunHour: 9 };
    const layout = serializeLayout(ctx);
    const round = JSON.parse(JSON.stringify(layout));
    expect(deserializeSceneFromLayout(round)).toEqual({ sunDay: 45, sunHour: 9 });
  });

  it('un document SANS scene (antérieur à CALX88/CALX119) se relit sans erreur : null, jamais un jour deviné', () => {
    expect(deserializeSceneFromLayout(undefined)).toBeNull();
    expect(deserializeSceneFromLayout({})).toBeNull();
    expect(deserializeSceneFromLayout({ scene: { sunDay: 'douze' } })).toBeNull();
    expect(deserializeSceneFromLayout({ scene: { sunDay: 172, sunHour: Number.NaN } })).toBeNull();
  });

  it('NON-RÉGRESSION : écrire scene ne change aucun autre chiffre du document', () => {
    const areas = [zone('z1')];
    const sans = serializeLayout(makeCtx(areas));
    const avec = serializeLayout({ ...makeCtx(areas), sunDay: 172, sunHour: 14.5 });
    expect(avec.result).toEqual(sans.result);
    expect(avec.zones).toEqual(sans.zones);
  });
});

/* ────────────────────────────────────────────────────────────────────────────
   CAL37 — `cibleVendue` : la différence entre « rien de vendu » et « zéro vendu ».
   Un DEVIS sans ligne panneau est une cible vendue de ZÉRO (incident
   DEV-202608-0016) : l'optimiseur ne doit RIEN poser. Un CALEPINAGE sans devis
   lié (contrat `calepinage_design_context.json` : `cible: null`) n'a aucune
   vente derrière lui : l'optimiseur doit poser ce qui tient, comme pour un lead
   sans facture. Le drapeau est ce qui distingue les deux — absent, le
   comportement devis/AO est strictement celui d'avant.
   ──────────────────────────────────────────────────────────────────────────── */
describe('hydrateFromDevis — cible vendue vs cible absente (CAL37)', () => {
  const geometrie = {
    roof_layout: null,
    roof_point: { lat: 33.5731, lng: -7.5898 },
    roof_outline: [
      [33.5731, -7.5898],
      [33.5732, -7.5898],
      [33.5732, -7.5897],
    ] as Array<[number, number]>,
  };

  it('drapeau ABSENT (devis, AO) : cible vendue — comportement inchangé', () => {
    const h = hydrateFromDevis({ id: 412, geometrie, cible: { panneaux: null } });
    expect(h.cibleVendue).toBe(true);
    expect(h.neededPanels).toBeNull();
  });

  it('cibleVendue: false (calepinage sans devis) : aucune cible vendue', () => {
    const h = hydrateFromDevis({ id: null, geometrie, cible: { panneaux: null }, cibleVendue: false });
    expect(h.cibleVendue).toBe(false);
    // Le pan vient quand même du tracé client, et la carte a son centre.
    expect(h.vertices.length).toBe(3);
    expect(h.center).toEqual([-7.5898, 33.5731]);
  });

  it('un calepinage avec devis lié garde la cible VENDUE et son imposition', () => {
    const h = hydrateFromDevis({ id: null, geometrie, cible: { panneaux: 12 }, cibleVendue: true });
    expect(h.cibleVendue).toBe(true);
    expect(h.neededPanels).toBe(12);
    expect(h.neededAuto).toBe(false);
  });
});

/* ────────────────────────────────────────────────────────────────────────────
   CALX22x câblage — `serializeLayout` porte la couche électrique (crochet 1/4).
   La logique d'écriture n'est JAMAIS recopiée ici : elle reste entièrement
   déléguée à `couche.ecrireDansDocument` (electrique3d.ts, CALX219-221/223).
   Un document sans organe ni cheminement ne porte pas la clé `electrical`.
   ──────────────────────────────────────────────────────────────────────────── */
describe('CALX22x câblage — serializeLayout porte `electrical` via couche.ecrireDansDocument', () => {
  it('absente du layout quand aucune `meta.coucheElectrique` n’est fournie (comportement historique)', () => {
    const areas = [zone('z1')];
    const layout = serializeLayout(makeCtx(areas));
    expect('electrical' in layout).toBe(false);
  });

  it('absente quand la couche fournie ne porte encore aucun organe ni cheminement', () => {
    const areas = [zone('z1')];
    const couche = creerCoucheElectrique({});
    const layout = serializeLayout(makeCtx(areas), null, { coucheElectrique: couche });
    expect('electrical' in layout).toBe(false);
  });

  it('présente, avec la forme EXACTE écrite par la couche, dès qu’un organe est posé', () => {
    const areas = [zone('z1')];
    const couche = creerCoucheElectrique({});
    couche.armerPose('onduleur');
    couche.poser([-7.6002, 33.5001], { label: 'Onduleur toiture' });
    const layout = serializeLayout(makeCtx(areas), null, { coucheElectrique: couche });
    expect(layout.electrical).toEqual(couche.documentElectrique());
    // Le crochet d'export ne partage AUCUNE référence avec l'état vivant de la couche.
    expect(layout.electrical).not.toBe(couche.documentElectrique());
  });

  it('un cheminement seul (sans équipement) suffit aussi à porter la clé', () => {
    const areas = [zone('z1')];
    const couche = creerCoucheElectrique({ areas: [{ id: 'z1' }] });
    const fait = couche.saisirCheminement({ cote: 'dc', de: 'z1', vers: 'z1', longueurM: 5 });
    expect(fait.ok).toBe(true);
    const layout = serializeLayout(makeCtx(areas), null, { coucheElectrique: couche });
    expect(layout.electrical?.cheminements).toHaveLength(1);
  });

  it('NON-RÉGRESSION : porter `electrical` ne change aucun autre chiffre du document', () => {
    const areas = [zone('z1')];
    const sans = serializeLayout(makeCtx(areas));
    const couche = creerCoucheElectrique({});
    couche.armerPose('tgbt');
    couche.poser([-7.6, 33.5]);
    const avec = serializeLayout(makeCtx(areas), null, { coucheElectrique: couche });
    expect(avec.result).toEqual(sans.result);
    expect(avec.zones).toEqual(sans.zones);
  });
});

describe('ACAL233 — la parcelle tracée voyage par la clé racine `parcelle`', () => {
  const ANNEAU = [[-7.6, 33.59], [-7.598, 33.59], [-7.598, 33.592], [-7.6, 33.592]];

  it('serializeLayout émet parcelle et deserializeLayout la relit à l’identique (aller-retour, sans parcelle → clé absente)', () => {
    const ctx = makeCtx([zone('z1')]);
    expect('parcelle' in serializeLayout(ctx)).toBe(false);
    ctx.parcelle = { vertices: ANNEAU.map((p) => [p[0], p[1]] as [number, number]) };
    const doc = serializeLayout(ctx) as unknown as Record<string, unknown>;
    expect(doc.parcelle).toEqual({ vertices: ANNEAU });

    // Rouvrir : le document relu repose la parcelle dans le ctx, qui la réémet à l’octet près.
    const neuf = makeCtx([zone('z1')]);
    appliquerHydratationAuCtx(neuf, lireCouchesDocument(doc));
    expect(neuf.parcelle).toEqual({ vertices: ANNEAU });
    expect(JSON.stringify((serializeLayout(neuf) as unknown as Record<string, unknown>).parcelle))
      .toBe(JSON.stringify(doc.parcelle));
  });

  it('effacer la parcelle retire la clé, même si le document relu la portait', () => {
    const ctx = makeCtx([zone('z1')]);
    appliquerHydratationAuCtx(ctx, lireCouchesDocument({ parcelle: { vertices: ANNEAU } }));
    expect(ctx.parcelle).not.toBeNull();
    ctx.parcelle = null;
    expect('parcelle' in serializeLayout(ctx)).toBe(false);
  });
});

describe('ACAL258 — l’allée technique de CE calepinage voyage par la clé racine `alleeTechnique`', () => {
  const ALLEE = { largeurM: 1.4, source: 'suggestion_moteur' };

  it('appliquerSection(alleeTechnique) pose l’allée dans le ctx et serializeLayout la ressort', () => {
    const ctx = makeCtx([zone('z1')]);
    expect('alleeTechnique' in serializeLayout(ctx)).toBe(false);
    appliquerHydratationAuCtx(ctx, hydratationDeSection('alleeTechnique', ALLEE));
    expect(ctx.alleeTechnique).toEqual(ALLEE);
    expect((serializeLayout(ctx) as unknown as Record<string, unknown>).alleeTechnique).toEqual(ALLEE);
  });

  it('un document rouvert puis enregistré sans geste garde l’allée (octet-identique)', () => {
    const doc = { alleeTechnique: { ...ALLEE, note: 'clé inconnue conservée' } };
    const ctx = makeCtx([zone('z1')]);
    appliquerHydratationAuCtx(ctx, lireCouchesDocument(doc));
    expect(JSON.stringify((serializeLayout(ctx) as unknown as Record<string, unknown>).alleeTechnique))
      .toBe(JSON.stringify(doc.alleeTechnique));
  });

  it('une allée illisible (largeur nulle, source absente) n’est jamais inventée ni réémise', () => {
    for (const mauvaise of [{ largeurM: 0, source: 'saisie' }, { largeurM: 1.2 }, 'x', null]) {
      const ctx = makeCtx([zone('z1')]);
      appliquerHydratationAuCtx(ctx, hydratationDeSection('alleeTechnique', mauvaise));
      expect('alleeTechnique' in (serializeLayout(ctx) as unknown as Record<string, unknown>)).toBe(false);
    }
  });
});

describe('ACAL608 — la pose du pan (`panelOrientation`, `orient`) écrite à l’enregistrement', () => {
  type P = { cx: number; cy: number; orient?: string; angleDeg?: number };
  function plan(panelOrientation: string | undefined, panels: P[]) {
    return {
      pack: { origin: [-7.6, 33.59] as [number, number], azimuthDeg: 180 },
      grid: { panels, kwc: panels.length * 0.72, ...(panelOrientation ? { panelOrientation } : {}) },
      tiltDeg: 15, family: 'south', flush: false, count: panels.length,
    } as unknown as AreaRecord['renderPlan'];
  }
  const sortie = (pl: AreaRecord['renderPlan'], libre?: P[]) => {
    const ctx = makeCtx([zone('z1', { renderPlan: pl })]);
    if (libre) {
      ctx.activeAreaId = 'z1';
      ctx.freeMode = true;
      ctx.freeState = { panels: libre } as unknown as Ctx['freeState'];
    }
    return serializeLayout(ctx).zones[0].geometry as unknown as Record<string, unknown> & { panels: P[] };
  };
  const trois: P[] = [{ cx: 0, cy: 0 }, { cx: 1, cy: 0 }, { cx: 2, cy: 0 }];

  it('portrait ⇒ `panelOrientation: portrait`, aucun `orient` par module', () => {
    const g = sortie(plan('portrait', trois));
    expect(g.panelOrientation).toBe('portrait');
    expect(g.panels.every((p) => !('orient' in p))).toBe(true);
  });

  it('mixed ⇒ `orient` sur CHAQUE module', () => {
    const g = sortie(plan('mixed', [{ cx: 0, cy: 0, orient: 'portrait' }, { cx: 1, cy: 0, orient: 'landscape' }]));
    expect(g.panelOrientation).toBe('mixed');
    expect(g.panels.map((p) => p.orient)).toEqual(['portrait', 'landscape']);
  });

  it('mixed incomplet (un module sans `orient`) ⇒ clé omise, jamais inventée', () => {
    const g = sortie(plan('mixed', [{ cx: 0, cy: 0, orient: 'portrait' }, { cx: 1, cy: 0 }]));
    expect('panelOrientation' in g).toBe(false);
  });

  it('sans pose connue ⇒ aucune clé', () => {
    const g = sortie(plan(undefined, trois));
    expect('panelOrientation' in g).toBe(false);
    expect(g.panels.every((p) => !('orient' in p))).toBe(true);
  });

  it('placement libre : un module tourné (`angleDeg`) n’efface pas le sens du pan', () => {
    const pl = plan('portrait', trois), g = sortie(pl, [{ cx: 0, cy: 0, angleDeg: 90 }, { cx: 2, cy: 0 }]);
    expect([g.panelOrientation, g.panels[0].angleDeg, 'angleDeg' in g.panels[1]]).toEqual(['portrait', 90, false]);
    expect(sortie(plan('landscape', trois), [{ cx: 0, cy: 0 }, { cx: 1, cy: 0, angleDeg: 0 }]).panelOrientation).toBe('landscape');
  });
});

describe('Relecture E6 M2 — `geometry.poseManuelle` écrite à l’export (lue par pose_pour_moteur.pose_servie)', () => {
  const planDe = (nb: number) => ({
    pack: { origin: [-7.6, 33.59] as [number, number], azimuthDeg: 180 },
    grid: { panels: Array.from({ length: nb }, (_, i) => ({ cx: i, cy: 0 })), kwc: nb * 0.5 },
    tiltDeg: 13, family: 'south', flush: false, count: nb,
  }) as unknown as AreaRecord['renderPlan'];
  // Lot 15 — l'occupation vivante est née de `createLayoutState(cellules, layoutOptimalCount)` : l'optimum voyage avec elle.
  const occupation = (nb: number, occupes: number[], optimum = nb) => ({
    layoutState: { cells: Array.from({ length: nb }, (_, i) => ({ cx: i, cy: 0 })), occupied: new Set(occupes) },
    layoutOptimalCount: optimum,
  });
  const marque = (ctx: Ctx) => serializeLayout(ctx).zones[0].geometry?.poseManuelle;

  it('remplissage automatique (même un toit trop petit pour la cible) : false', () => {
    const ctx = makeCtx([zone('z1', { renderPlan: planDe(6), neededPanels: 20 })]);
    expect(marque(ctx)).toBe(false);
    Object.assign(ctx, occupation(6, [0, 1, 2, 3, 4, 5]));
    expect(marque(ctx)).toBe(false);
  });

  it('ACAL1916 — un pan jamais pavé (aucun panneau posé, aucune édition) n’émet AUCUNE géométrie vide', () => {
    const ctx = makeCtx([zone('z1', { renderPlan: { ...(planDe(6) as object), count: 0 } as unknown as AreaRecord['renderPlan'] })]);
    expect(serializeLayout(ctx).zones[0].geometry).toBeUndefined();
    Object.assign(ctx, occupation(6, [])); // retiré à la main : une édition, la géométrie vide est alors voulue
    expect(serializeLayout(ctx).zones[0].geometry?.count).toBe(0);
  });

  it('un panneau retiré ou déplacé à la main, ou un placement libre : true', () => {
    const ctx = makeCtx([zone('z1', { renderPlan: planDe(6) })]);
    Object.assign(ctx, occupation(6, [0, 1, 2, 3, 5]));
    expect(marque(ctx)).toBe(true); // mutant « jamais écrite » : undefined
    Object.assign(ctx, { layoutState: null, freeMode: true, freeState: { panels: [{ cx: 0.4, cy: 0 }] } });
    expect(marque(ctx)).toBe(true);
  });

  it('Lot 15 — étape Toit (pose masquée, plan dessiné à 0 panneau) sans aucun geste : false ; un panneau ajouté au-delà de l’optimum : true', () => {
    const masque = { ...(planDe(6) as object), count: 0 } as unknown as AreaRecord['renderPlan'];
    const ctx = makeCtx([zone('z1', { renderPlan: masque })]);
    Object.assign(ctx, occupation(6, [0, 1, 2, 3, 4, 5]));
    expect(marque(ctx)).toBe(false);
    const ajoute = makeCtx([zone('z1', { renderPlan: { ...(planDe(8) as object), count: 7 } as unknown as AreaRecord['renderPlan'] })]);
    Object.assign(ajoute, occupation(8, [0, 1, 2, 3, 4, 5, 6], 6));
    expect(marque(ajoute)).toBe(true);
  });
});

// R74-D2 — une grille RE-PAVÉE vide (le seuil d'accès solaire écarte tous les emplacements) est une pose de 0 panneau :
// le document enregistré la dit telle que l'écran la montre, jamais l'ancienne pose relue. Seul un pan PAS ENCORE pavé
// (aucun plan calculé) ou dont l'étape Toit masque la pose réémet sa géométrie enregistrée (ACAL28, ACAL1945).
describe('R74-D2 — grille calculée et vide ≠ grille pas encore calculée', () => {
  const six = Array.from({ length: 6 }, (_, i) => ({ cx: i * 1.2, cy: 0 }));
  const grille6 = { panels: six, kwc: 6 * 0.715, count: 6 } as unknown as PanelGrid;
  const enregistree = {
    azimuthDeg: 180, tiltDeg: 10, family: 'south', flush: false, kwc: 4.29, count: 6,
    origin: [-7.6, 33.59], panels: six.map((p) => ({ ...p })),
  } as unknown as NonNullable<AreaRecord['geometrieEnregistree']>;
  /** Le pan rouvert (pose de 6 enregistrée), puis re-pavé par l'optimiseur sur `grille` : `renderScene` mémorise
   *  le plan (`renderPlan`, `layoutPlan`) avec le compte DESSINÉ — comme `scene3d.ts` le fait. */
  const rePave = (grille: PanelGrid | null, dessines = grille?.panels.length ?? 0, avecEnregistree = true) => {
    const plan = grille ? { pack: { origin: [-7.6, 33.59], azimuthDeg: 180 }, grid: grille, tiltDeg: 10, family: 'south', flush: false } : null;
    const ctx = makeCtx([zone('z1', {
      roofType: 'flat',
      ...(avecEnregistree ? { geometrieEnregistree: JSON.parse(JSON.stringify(enregistree)) } : {}),
      renderPlan: plan ? ({ ...plan, count: dessines, obstacles: [] } as unknown as AreaRecord['renderPlan']) : null,
    })]);
    Object.assign(ctx, { layoutPlan: plan, layoutOptimalCount: plan ? dessines : 0, layoutState: null });
    return serializeLayout(ctx);
  };

  it('pose de 6 → seuil 98 % écarte les 6 → 0 à l’écran → document à 0 module (zone et résultat)', () => {
    const vide = grilleSansEcartes(grille6, new Set([0, 1, 2, 3, 4, 5])); // le chemin de `optimizer.ts::poseSousSeuil`
    expect(vide.panels).toHaveLength(0);
    const doc = rePave(vide);
    expect(doc.zones[0].geometry?.count).toBe(0);
    expect(doc.zones[0].geometry?.panels).toEqual([]);
    expect(doc.zones[0].geometry?.kwc).toBe(0);
    expect(doc.result?.panels).toBe(0);
    expect(doc.result?.kwc).toBe(0);
  });

  it('seuil qui en écarte 1 : 5 au document, comme à l’écran', () => {
    const doc = rePave(grilleSansEcartes(grille6, new Set([2])));
    expect(doc.zones[0].geometry?.count).toBe(5);
    expect(doc.result?.panels).toBe(5);
  });

  it('géométrie enregistrée, grille pas encore pavée : la pose enregistrée repart telle quelle (ACAL28, inchangé)', () => {
    const doc = rePave(null);
    expect(doc.zones[0].geometry).toMatchObject(enregistree); // + la numérotation que la sérialisation ajoute
    expect(doc.result?.panels).toBe(6);
  });

  it('étape Toit (pose masquée : grille de 6, 0 dessiné) : la pose enregistrée repart telle quelle (ACAL1945, inchangé)', () => {
    const doc = rePave(grille6, 0);
    expect(doc.zones[0].geometry).toMatchObject(enregistree); // + la numérotation que la sérialisation ajoute
    expect(doc.result?.panels).toBe(6);
  });

  it('pan sans pose enregistrée re-pavé vide : aucune géométrie ajoutée (ACAL1916, inchangé)', () => {
    const doc = rePave(grilleSansEcartes(grille6, new Set([0, 1, 2, 3, 4, 5])), 0, false);
    expect(doc.zones[0].geometry).toBeUndefined();
    expect(doc.result?.panels).toBe(0);
  });

  // Reprise lot 22 — placement LIBRE sur une grille vide : les N panneaux posés à la main sont la pose ; leur puissance
  // est celle de N modules (le watt que le document déclare à la racine), jamais 0 parce que la grille n'a aucune cellule.
  const libreSurGrilleVide = (avecEnregistree: boolean, meta?: { panelWatt: number }) => {
    const vide = grilleSansEcartes(grille6, new Set([0, 1, 2, 3, 4, 5]));
    const plan = { pack: { origin: [-7.6, 33.59], azimuthDeg: 180 }, grid: vide, tiltDeg: 10, family: 'south', flush: false };
    const ctx = makeCtx([zone('z1', {
      roofType: 'flat',
      ...(avecEnregistree ? { geometrieEnregistree: JSON.parse(JSON.stringify(enregistree)) } : {}),
      renderPlan: { ...plan, count: 0, obstacles: [] } as unknown as AreaRecord['renderPlan'],
    })]);
    const libres = [{ cx: 0, cy: 0 }, { cx: 1.2, cy: 0 }, { cx: 2.4, cy: 0 }];
    Object.assign(ctx, {
      layoutPlan: plan, layoutOptimalCount: 0, layoutState: null,
      freeMode: true, freeState: { panels: libres } as unknown as Ctx['freeState'],
    });
    return serializeLayout(ctx, null, meta);
  };

  it('reprise lot 22 — placement libre de 3 panneaux sur une grille vide (pan déjà enregistré) : la puissance de 3 modules DU PAN', () => {
    // Critique A-3 — un `panelWatt` de devis (500 W) qui n'est pas le module du pan (module par défaut, 720 W) ne
    // fait pas le kWc : la grille pleine l'aurait compté à 720 W (`roofPro2.ts`, `panels × moduleP.watt`).
    const doc = libreSurGrilleVide(true, { panelWatt: 500 });
    expect(doc.zones[0].geometry?.count).toBe(3);
    expect(doc.zones[0].geometry?.mode).toBe('free');
    // Le pan est enregistré à 4,29 kWc pour 6 panneaux : ses panneaux font 715 W, et il les garde.
    expect(doc.zones[0].geometry?.kwc).toBeCloseTo(2.145, 9);
    expect(doc.result?.kwc).toBeCloseTo(2.145, 9);
    // Sans pose enregistrée : le module par défaut (720 W), toujours pas les 500 W du devis.
    expect(libreSurGrilleVide(false, { panelWatt: 500 }).zones[0].geometry?.kwc).toBeCloseTo(2.16, 9);
  });

  // Critique A-3 (lot 22) — deux modules sur le site : le watt MAJORITAIRE (ou celui du devis) n'est pas celui du pan.
  const module = (id: string, pmaxWc: number) => ({ id, produitId: null, libelle: `Module ${pmaxWc} Wc`, longueurMm: 1900, largeurMm: 1100, pmaxWc, source: 'catalogue' });
  const deuxModules = (moduleIdB: string | undefined, modulesDuDocument: unknown[] = []) => {
    const vide = grilleSansEcartes(grille6, new Set([0, 1, 2, 3, 4, 5]));
    const plan = { pack: { origin: [-7.6, 33.59], azimuthDeg: 180 }, grid: vide, tiltDeg: 10, family: 'south', flush: false };
    const vingt = { ...enregistree, kwc: 9, count: 20, panels: Array.from({ length: 20 }, (_, i) => ({ cx: i * 1.2, cy: 5 })) };
    const ctx = makeCtx([
      zone('a', { roofType: 'flat', moduleId: 'produit-450', geometrieEnregistree: JSON.parse(JSON.stringify(vingt)) }),
      zone('b', { roofType: 'flat', ...(moduleIdB ? { moduleId: moduleIdB } : {}), renderPlan: { ...plan, count: 0, obstacles: [] } as unknown as AreaRecord['renderPlan'] }),
    ], 'b');
    Object.assign(ctx, {
      opts: { ...(ctx.opts ?? {}), modulesDisponibles: { modules: [{ module: module('produit-450', 450), selectionnable: true }] } },
      modulesDuDocument,
      layoutPlan: plan, layoutOptimalCount: 0, layoutState: null,
      freeMode: true, freeState: { panels: [{ cx: 0, cy: 0 }, { cx: 1.2, cy: 0 }, { cx: 2.4, cy: 0 }] } as unknown as Ctx['freeState'],
    });
    return serializeLayout(ctx, null, { panelWatt: 450 } as never);
  };

  it('critique A-3 — pan A 450 W majoritaire, pan B au module par défaut (720 W), 3 posés librement sur B : 2,16 kWc, pas 1,35', () => {
    const doc = deuxModules(undefined);
    const b = doc.zones.find((z) => z.id === 'b');
    expect(b?.geometry?.count).toBe(3);
    expect(b?.geometry?.kwc).toBeCloseTo(2.16, 9);
    expect(doc.result?.kwc).toBeCloseTo(9 + 2.16, 9);
  });

  it('critique A-3 — pan B sur un module archivé (lu dans les modules du document, 580 W) : la même résolution que l’écran', () => {
    const doc = deuxModules('produit-580', [module('produit-580', 580)]);
    expect(doc.zones.find((z) => z.id === 'b')?.geometry?.kwc).toBeCloseTo(1.74, 9);
  });

  it('reprise lot 22 — placement libre sur une grille vide, pan jamais enregistré : la pose est écrite, au watt déclaré', () => {
    const doc = libreSurGrilleVide(false);
    expect(doc.zones[0].geometry?.count).toBe(3);
    expect(doc.zones[0].geometry?.kwc).toBeCloseTo((3 * (doc.panelWatt as number)) / 1000, 9);
    expect(doc.zones[0].geometry?.kwc).toBeGreaterThan(0);
    expect(doc.result?.panels).toBe(3);
  });
});

// ACAL1552 — la pose relue de PostgreSQL (jsonb) a les mêmes clés dans un autre ordre : c'est la même pose.
describe('ACAL1552 — memeJson compare le contenu, pas l’ordre des clés', () => {
  it('deux ordres de clés du même contenu sont égaux, à tous les niveaux', () => {
    const emise = { azimuthDeg: 180, tiltDeg: 10, family: 'south', kwc: 1.44, count: 2, origin: [-7.6, 33.5], panels: [{ cx: 0, cy: 0 }, { cx: 1.2, cy: 0 }], solarAccess: { values: [1, 0.9], computedAt: 't' } };
    const relue = { kwc: 1.44, count: 2, family: 'south', origin: [-7.6, 33.5], tiltDeg: 10, panels: [{ cy: 0, cx: 0 }, { cy: 0, cx: 1.2 }], azimuthDeg: 180, solarAccess: { computedAt: 't', values: [1, 0.9] } };
    expect(memeJson(emise, relue)).toBe(true);
  });
  it('une valeur ou un ordre de tableau différent reste différent', () => {
    expect(memeJson({ a: 1, b: 2 }, { b: 2, a: 3 })).toBe(false);
    expect(memeJson({ p: [{ x: 1 }, { x: 2 }] }, { p: [{ x: 2 }, { x: 1 }] })).toBe(false);
    expect(memeJson(null, undefined)).toBe(false);
  });
});

// Lot 21 — le sens Portrait/Paysage CHOISI est un état du PAN : rouvrir le pan le repose, l'enregistrement le garde.
describe('Lot 21 — le sens de pose choisi suit son pan', () => {
  const sens = (areas: AreaRecord[], actif = areas[0].id) => {
    const ctx = Object.assign(makeCtx(areas, actif), {
      sel: { family: 'south', tilt: 'reco', orient: 'auto', azimuth: 'south', margin: 'keep' },
      pinned: new Set(),
      pitchedLocks: {},
    }) as unknown as Ctx;
    ctx.activeArea = () => ctx.areas.find((a) => a.id === ctx.activeAreaId) ?? null;
    return ctx;
  };
  const ouvrir = (ctx: Ctx, id: string) => {
    const pan = ctx.areas.find((a) => a.id === id)!;
    ctx.activeAreaId = id;
    ctx.roofType = pan.roofType;
    reposerSensDuPan(ctx, pan);
  };

  it('toit plat : Portrait épinglé sur A, rien sur B ; rouvrir A repose Portrait, B reste en automatique', () => {
    const ctx = sens([zone('A', { roofType: 'flat' }), zone('B', { roofType: 'flat' })]);
    basculerSensDePose(ctx, 'portrait');
    expect(ctx.areas[0].orientationChoisie).toBe('portrait');
    ouvrir(ctx, 'B');
    expect(ctx.pinned.has('orient')).toBe(false);
    expect('orientationChoisie' in ctx.areas[1]).toBe(false);
    ouvrir(ctx, 'A');
    expect(ctx.pinned.has('orient')).toBe(true);
    expect(ctx.sel.orient).toBe('portrait');
    basculerSensDePose(ctx, 'auto');
    expect('orientationChoisie' in ctx.areas[0]).toBe(false);
  });

  it('refus de la confirmation : sens inchangé et message dit sur la ligne d’état ; accord : sens changé, rien dit', () => {
    const ctx = sens([zone('A', { roofType: 'flat' })]);
    const dit: string[] = [];
    expect(changerSensSiPermis(ctx, 'portrait', () => false, (m) => dit.push(m))).toBe(false);
    expect(dit).toEqual([SENS_NON_CHANGE]);
    expect(SENS_NON_CHANGE).toBe('Orientation non changée : vous avez gardé votre placement manuel.');
    expect(ctx.pinned.has('orient')).toBe(false);
    expect(changerSensSiPermis(ctx, 'portrait', () => true, (m) => dit.push(m))).toBe(true);
    expect(dit).toHaveLength(1);
    expect(ctx.sel.orient).toBe('portrait');
  });

  it('toit en pente : le verrou de pose du pan revient avec lui, jamais celui du pan précédent', () => {
    const ctx = sens([zone('A'), zone('B')]);
    basculerSensDePose(ctx, 'landscape');
    ouvrir(ctx, 'B');
    expect(ctx.pitchedLocks.layout).toBeUndefined();
    ouvrir(ctx, 'A');
    expect(ctx.pitchedLocks.layout).toBe('landscape');
  });

  it('P102-02 — toit en pente : la marge choisie suit son pan, jamais celle du pan précédent', () => {
    const ctx = sens([zone('A'), zone('B')]);
    ctx.roofType = 'pitched';
    ctx.pitchedLocks.margin = 'keep';
    memoriserSensDuPan(ctx.activeArea(), ctx); // `zones.ts::snapshotActiveAreaGeometry`
    ouvrir(ctx, 'B');
    expect(ctx.pitchedLocks.margin).toBeUndefined();
    ouvrir(ctx, 'A');
    expect(ctx.pitchedLocks.margin).toBe('keep');
  });

  it('O3 — un pan NEUF (« + Ajouter une zone ») n’hérite pas du sens du pan précédent : rien n’est enregistré tant qu’on n’a pas cliqué', () => {
    for (const [roofType, choisi] of [['pitched', 'landscape'], ['flat', 'portrait']] as const) {
      const ctx = sens([zone('A', { roofType }), zone('B', { roofType })]);
      ctx.roofType = roofType;
      basculerSensDePose(ctx, choisi);
      ctx.pitchedLocks.margin = 'remove'; // (c) marge verrouillée sur le pan précédent
      ctx.activeAreaId = 'B'; // `addArea` : le pan neuf devient actif…
      repartirSansSensChoisi(ctx); // … puis `clearEditorState` vide l'éditeur
      expect(sensEpingle(ctx)).toBeUndefined();
      expect(ctx.pitchedLocks.margin).toBeUndefined(); // (c) le pan neuf pave à l'optimum, sans marge héritée
      memoriserSensDuPan(ctx.activeArea(), ctx); // `zones.ts::snapshotActiveAreaGeometry`
      expect('orientationChoisie' in ctx.areas[1]).toBe(false);
      expect(serializeLayout(ctx).zones.map((z) => (z as { orientationChoisie?: string }).orientationChoisie)).toEqual([choisi, undefined]);
    }
  });

  it('pan plat neuf : AUCUNE épingle de l’ancien pan (famille, inclinaison, azimut, marge, sens) ne pilote plus le pavage', () => {
    const ctx = sens([zone('A', { roofType: 'flat' }), zone('B', { roofType: 'flat' })]);
    for (const axe of ['family', 'tilt', 'azimuth', 'margin', 'orient'] as const) ctx.pinned.add(axe);
    ctx.sel = { family: 'eastwest', tilt: 10, orient: 'portrait', azimuth: 'aligned', margin: 'remove' } as typeof ctx.sel;
    repartirSansSensChoisi(ctx);
    expect([...ctx.pinned]).toEqual([]);
    expect(ctx.sel).toEqual({ family: 'south', tilt: 'reco', orient: 'auto', azimuth: 'south', margin: 'keep' });
  });

  it('enregistrer puis relire garde le sens de chaque pan ; un pan jamais choisi n’en reçoit aucun', () => {
    const ctx = sens([zone('A', { roofType: 'flat' }), zone('B', { orientationChoisie: 'landscape' }), zone('C')]);
    expect((serializeLayout(ctx).zones[1] as { orientationChoisie?: string }).orientationChoisie).toBe('landscape');
    basculerSensDePose(ctx, 'portrait');
    const doc = serializeLayout(ctx);
    expect(doc.zones.map((z) => (z as { orientationChoisie?: string }).orientationChoisie)).toEqual(['portrait', 'landscape', undefined]);
    const relus = deserializeLayout(JSON.parse(JSON.stringify(doc)));
    expect(relus.map((a) => a.orientationChoisie)).toEqual(['portrait', 'landscape', undefined]);
    expect('orientationChoisie' in relus[2]).toBe(false);
    (doc.zones[2] as { orientationChoisie?: string }).orientationChoisie = 'diagonale';
    expect('orientationChoisie' in deserializeLayout(doc)[2]).toBe(false);
  });

  it('relâcher l’épingle retire la clé du document relu (jamais réinjectée telle quelle)', () => {
    const ctx = sens([zone('A', { roofType: 'flat' })]);
    basculerSensDePose(ctx, 'portrait');
    ctx.documentRelu = JSON.parse(JSON.stringify(serializeLayout(ctx)));
    basculerSensDePose(ctx, 'portrait');
    expect('orientationChoisie' in serializeLayout(ctx).zones[0]).toBe(false);
  });
});

// Lot 52 (b4) — à 390, un tracé NON refermé puis enregistré cochait l'étape Toit : ses ≥ 3 points partaient en
// `outline` et en sommets de pan, que le serveur lit comme un toit tracé. Le pan reste repris (sommets gardés), marqué.
describe('lot 52 — un contour non refermé ne s’enregistre jamais comme un toit tracé', () => {
  const ouvert = (relu = false) => {
    const ctx = { ...makeCtx([zone('z1')]), closed: false } as Ctx;
    if (relu) ctx.documentRelu = JSON.parse(JSON.stringify(serializeLayout({ ...ctx, closed: true } as Ctx)));
    return serializeLayout(ctx);
  };
  it.each([[false], [true]])('pan actif ouvert (document relu fermé : %s) : aucun contour, pan marqué, points gardés', (relu) => {
    const doc = ouvert(relu);
    expect(doc.outline).toEqual([]);
    expect(doc.zones[0].contourOuvert).toBe(true);
    expect(doc.zones[0].vertices).toHaveLength(4);
  });
  it('refermé ensuite : la marque relue disparaît et le contour repart', () => {
    const ctx = { ...makeCtx([zone('z1')]), closed: true } as Ctx;
    ctx.documentRelu = JSON.parse(JSON.stringify(ouvert()));
    const doc = serializeLayout(ctx);
    expect('contourOuvert' in doc.zones[0]).toBe(false);
    expect(doc.outline).toHaveLength(4);
  });
});

// Lot 67 (e1-F1) — copie propre de « Exemple — champ au sol » (rejeu e1b2, corps POSTé /layout/ réduit à l'essentiel) :
// « Générer le devis » écrivait la « Zone 1 » par défaut de l'outil (aucun sommet, aucun module) au-dessus du champ posé.
describe('lot 67 — un document qui porte une pose n’écrit jamais la zone vide par défaut', () => {
  const CHAMP = { kind: 'sol', id: 'champ-1', label: 'CHAMP-SOL', vertices: [[0, 0], [40, 0], [40, 25], [0, 25]], rowAzimuthDeg: 180, tiltDeg: 20, moduleWc: 710, engine: { modules: 24 } };
  const zoneUne = (vertices: Array<[number, number]>) => panDeTest('area-1', { label: 'Zone 1', vertices, roofType: 'flat', neededPanels: 6, neededAuto: false });
  it.each([
    ['champ posé, Zone 1 sans sommet ni module', [CHAMP], [], 0],
    ['témoin : calepinage neuf sans pose, Zone 1 vide', [], [], 1],
    ['témoin : champ posé, Zone 1 en cours de tracé (1 sommet)', [CHAMP], [[-7.5898, 33.5731]], 1],
  ] as Array<[string, unknown[], Array<[number, number]>, number]>)('%s', (_cas, surfaces, sommets, attendu) => {
    const ctx = { ...makeCtx([zoneUne(sommets)]), closed: sommets.length === 0, surfacesPose: surfaces } as unknown as Ctx;
    ctx.documentRelu = { version: 2, pin: { lat: 33.5731, lng: -7.5898 }, zones: [], poseSurfaces: surfaces, modePoseDeclare: 'sol' };
    const doc = serializeLayout(ctx);
    expect(doc.zones).toHaveLength(attendu);
    expect(Object(doc).poseSurfaces ?? []).toHaveLength(surfaces.length);
  });
});

describe('ACAL2167 (b) — un tracé refusé (plus de 10 hectares) n’entre pas dans le document enregistré', () => {
  // Des MÈTRES lus comme des degrés : environ 12 000 km de côté, bien au-delà de 10 hectares.
  const grand: [number, number][] = [[-7, 33], [-6.998, 33], [-6.998, 33.002], [-7, 33.002]];
  const enorme: [number, number][] = [[0, 0], [1000, 0], [1000, 1000], [0, 1000]];

  it('le pan démesuré est écarté, le pan de taille de toit reste', () => {
    const doc = serializeLayout(makeCtx([panDeTest('ok'), panDeTest('fou', { vertices: enorme })]));
    expect(doc.zones.map((z) => z.id)).toEqual(['ok']);
  });

  it('un pan démesuré DÉJÀ rangé tel quel dans le document ouvert reste écrit ; un tracé neuf ou modifié est refusé', () => {
    const ctx = makeCtx([panDeTest('ok'), panDeTest('ancien', { vertices: enorme })]);
    ctx.documentRelu = { zones: [{ id: 'ancien', vertices: JSON.parse(JSON.stringify(enorme)) }] };
    expect(serializeLayout(ctx).zones.map((z) => z.id)).toEqual(['ok', 'ancien']);
    const modifie = makeCtx([panDeTest('ok'), panDeTest('ancien', { vertices: [[0, 0], [2000, 0], [2000, 1000], [0, 1000]] })]);
    modifie.documentRelu = { zones: [{ id: 'ancien', vertices: enorme }] };
    expect(serializeLayout(modifie).zones.map((z) => z.id)).toEqual(['ok']);
  });

  it('un pan de taille de toit n’est jamais écarté', () => {
    const doc = serializeLayout(makeCtx([panDeTest('a', { vertices: grand }), panDeTest('b')]));
    expect(doc.zones.map((z) => z.id)).toEqual(['a', 'b']);
  });

  it('le pan refusé ne compte ni dans les panneaux ni dans la production du document', () => {
    const seul = serializeLayout(makeCtx([panDeTest('ok', { annualKwhEnregistre: 1000 })]));
    const avec = serializeLayout(makeCtx([panDeTest('ok', { annualKwhEnregistre: 1000 }), panDeTest('fou', { vertices: enorme, annualKwhEnregistre: 99999 })]));
    expect(avec.result.annualKwh).toBe(seul.result.annualKwh);
    expect(avec.result.panels).toBe(seul.result.panels);
  });
});

describe('M2 — l’atelier n’écrit un scénario que s’il a été choisi', () => {
  it('pose neuve : la clé est absente, jamais « reseau »', () => {
    expect('scenario' in serializeLayout(makeCtx([panDeTest('a')]))).toBe(false);
  });

  it('un scénario fourni est écrit tel quel', () => {
    expect(serializeLayout(makeCtx([panDeTest('a')]), null, { scenario: 'reseau' }).scenario).toBe('reseau');
    expect(serializeLayout(makeCtx([panDeTest('a')]), null, { scenario: 'avec_batterie' }).scenario).toBe('avec_batterie');
  });
});
