// @vitest-environment jsdom
// CALX109/CALX110 CÂBLAGE — LE CHOIX DE MODULE ATTEINT ENFIN L'ATELIER, LE DOCUMENT ET LE PAVAGE.
//
// LE CONSTAT (lane HOOKS2). `moduleSelect.ts` savait tout faire — lire le catalogue de la
// société, résoudre le module d'un pan, calculer son kWc, écrire le tout dans le document —
// et RIEN ne l'appelait : `computePanStats` n'était invoqué qu'avec deux arguments,
// `SerializeMeta.modules` n'était jamais fourni, aucun sélecteur DOM n'existait et aucun
// moteur n'acceptait les cotes d'un module. Ce fichier ne prouve que ces lignes-là.
//
// LA GARANTIE QUI REVIENT PARTOUT : tant que personne n'a choisi, RIEN ne bouge — le
// document repart octet pour octet identique, et le module par défaut de l'atelier est NOMMÉ.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createZones, panVierge, poserModuleDeDepart } from './zones';
import { serializeLayout, deserializeLayout, hydrateFromDevis } from './prefill';
import {
  MODULE_PAR_DEFAUT_ATELIER,
  affectationDesPans,
  lireModulesDisponibles,
  moduleDeDepart,
  moduleDeclare,
  moduleEffectifDuPan,
  type ModulesDisponibles,
} from './moduleSelect';
import { type Ctx } from './context';
import { panDeTest, ctxDeBase, rectRing } from './harnaisAtelier';
import { type AreaRecord } from './types';
import { MODULE_ATELIER_PAR_DEFAUT, cotesDePavage, type Panel2Module } from '../../lib/roofPro2';
import { packConfig } from '../../lib/estimatorBrainV2';
import { solveLive } from '../../lib/estimatorBrainV7';
import { solveLivePitched } from '../../lib/estimatorBrainV8';

/** Un module de catalogue COMPLET (toutes les cotes de pavage renseignées). */
function moduleComplet(id: string, longueurMm: number, largeurMm: number, pmaxWc: number) {
  return {
    id,
    produitId: 7,
    libelle: `Module ${id} (${longueurMm} × ${largeurMm} mm)`,
    longueurMm,
    largeurMm,
    epaisseurMm: 35,
    poidsKg: 28,
    pmaxWc,
    source: 'fiche produit du stock',
  };
}

/** La réponse du serveur, telle que `GET calepinages/<pk>/modules-disponibles/` la sert. */
function reponseCatalogue(): ModulesDisponibles {
  return {
    calepinage: 12,
    modules: [
      { module: moduleComplet('produit-1', 2000, 1000, 500), selectionnable: true, champs_manquants: [], motif: null },
      { module: moduleComplet('produit-2', 2384, 1303, 720), selectionnable: true, champs_manquants: [], motif: null },
      {
        module: { ...moduleComplet('produit-3', 2100, 1050, 600), longueurMm: null, pmaxWc: null },
        selectionnable: false,
        champs_manquants: ['longueur_mm', 'pmax_wc'],
        motif: 'fiche produit incomplète : longueur et puissance crête manquantes',
      },
    ],
    champs_requis: ['longueur_mm', 'largeur_mm', 'pmax_wc'],
    motif_liste_vide: null,
  };
}

function zone(id: string, opts: Partial<AreaRecord> = {}): AreaRecord {
  return panDeTest(id, { roofType: 'flat', ...opts });
}

/** Un plan de rendu MINIMAL : ce qu'il faut pour que `serializeLayout` émette `geometry`. */
function planDeRendu(nb: number, kwc: number) {
  return {
    pack: { origin: [-7.6, 33.59] as [number, number], azimuthDeg: 180 },
    grid: {
      panels: Array.from({ length: nb }, (_, i) => ({ cx: i, cy: 0 })),
      kwc,
    },
    tiltDeg: 13,
    family: 'south',
    flush: false,
    count: nb,
  } as unknown as AreaRecord['renderPlan'];
}

function makeCtx(areas: AreaRecord[], modulesDisponibles?: unknown, activeId = areas[0].id): Ctx {
  return {
    ...ctxDeBase(areas, activeId),
    opts: { modulesDisponibles },
    activeArea: () => areas.find((a) => a.id === activeId),
    closed: true,
    dom: {},
  } as unknown as Ctx;
}

/** Le panneau « Zones » de l'hôte : le sélecteur se greffe dedans, comme les autres. */
function monterPanneauZones(): HTMLElement {
  document.body.innerHTML = '<div id="rp9-areas"></div>';
  return document.getElementById('rp9-areas')!;
}

function ctxAvecDom(areas: AreaRecord[], modulesDisponibles?: unknown): Ctx {
  const ctx = makeCtx(areas, modulesDisponibles);
  (ctx as unknown as { dom: Record<string, unknown> }).dom = {
    areasWindowEl: monterPanneauZones(),
    areasListEl: null,
    addAreaBtn: null,
    areasTotalPanelsEl: null,
    areasTotalKwcEl: null,
    areasTotalProdEl: null,
    areasTotalSavingsEl: null,
  };
  return ctx;
}

afterEach(() => {
  document.body.innerHTML = '';
  vi.clearAllMocks();
});

/** Le SOURCE de l'entrée du constructeur — la ligne d'appel câblée ici y vit (page à effets
 *  de bord, non importable en test). Aucune assertion ne porte sur plusieurs lignes à la fois
 *  (CRLF local). */
const SOURCE_ENTREE = readFileSync(
  resolve(process.cwd(), 'src/scripts/roof-tool-pro11.ts'),
  'utf8',
);
const SOURCE_ZONES = readFileSync(
  resolve(process.cwd(), 'src/scripts/roofPro11/zones.ts'),
  'utf8',
);

describe('CALX110 câblage — `SerializeMeta.modules` est enfin fourni par l’entrée', () => {
  it('aucun module choisi ⇒ le document est IDENTIQUE, octet pour octet', () => {
    const areas = [zone('area-1', { renderPlan: planDeRendu(10, 7.2) })];
    const ctx = makeCtx(areas, reponseCatalogue());
    const catalogue = [moduleComplet('produit-1', 2000, 1000, 500)];

    const sans = JSON.stringify(serializeLayout(ctx, 12000));
    const avec = JSON.stringify(
      serializeLayout(ctx, 12000, { modules: affectationDesPans(catalogue, ctx.areas) }),
    );

    expect(avec).toBe(sans);
    expect(JSON.parse(avec).modules).toBeUndefined();
    expect(JSON.parse(avec).zones[0].geometry.moduleId).toBeUndefined();
  });

  it('un pan qui a choisi ⇒ `modules[]`, `geometry.moduleId`, kWc et `panelWatt` suivent SON module', () => {
    const areas = [zone('area-1', { renderPlan: planDeRendu(10, 7.2), moduleId: 'produit-1' })];
    const ctx = makeCtx(areas, reponseCatalogue());
    const catalogue = [moduleComplet('produit-1', 2000, 1000, 500)];

    const doc = serializeLayout(ctx, 12000, { modules: affectationDesPans(catalogue, ctx.areas) });

    expect(doc.modules?.map((m) => m.id)).toEqual(['produit-1']);
    expect(doc.zones[0].geometry?.moduleId).toBe('produit-1');
    // 10 modules × 500 Wc = 5 kWc — jamais les 7,2 kWc du module par défaut.
    expect(doc.zones[0].geometry?.kwc).toBeCloseTo(5, 6);
    expect(doc.result?.kwc).toBeCloseTo(5, 6);
    expect(doc.panelWatt).toBe(500);
  });

  it('ACAL913 — sans choix, le document porte `geometry.moduleId` et `modules[]` du module de départ SERVI', () => {
    // D-ACAL-169 : le départ servi (`module_de_depart.produitId`) l'emporte sur « le premier
    // choisissable » : ici le départ est le SECOND module, d'un autre produit.
    const base = reponseCatalogue();
    const reponse = {
      ...base,
      modules: [
        base.modules[0],
        { ...base.modules[1], module: { ...base.modules[1].module, produitId: 8 } },
        base.modules[2],
      ],
      module_de_depart: { produitId: 8 },
    };
    const catalogue = lireModulesDisponibles(reponse);
    const depart = moduleDeDepart(catalogue);
    expect(depart?.id).toBe('produit-2');

    // Un pan NEUF, exactement comme le fabrique l'entrée (`panVierge(…, moduleDeDepart(…))`).
    const pan = { ...panVierge([], [], depart), renderPlan: planDeRendu(10, 6) };
    expect((pan as { moduleChoisi?: boolean }).moduleChoisi).toBeUndefined();
    const ctx = makeCtx([pan], reponse);

    const doc = serializeLayout(ctx, 12000, {
      modules: affectationDesPans(catalogue.choisissables, ctx.areas),
    });

    expect(doc.zones[0].geometry?.moduleId).toBe('produit-2');
    expect(doc.modules?.map((m) => m.id)).toEqual(['produit-2']);
    expect(doc.modules?.[0].pmaxWc).toBe(720);
    // 10 modules × 720 Wc : le kWc suit le module de départ, pas les 6 kWc du plan de rendu.
    expect(doc.zones[0].geometry?.kwc).toBeCloseTo(7.2, 6);
    expect(doc.panelWatt).toBe(720);
  });

  it('deux pans, deux modèles ⇒ le kWc total est la SOMME des deux, pas un forfait', () => {
    const areas = [
      zone('area-1', { renderPlan: planDeRendu(10, 7.2), moduleId: 'produit-1' }),
      zone('area-2', { renderPlan: planDeRendu(4, 2.88), moduleId: 'produit-2' }),
    ];
    const ctx = makeCtx(areas, reponseCatalogue());
    const catalogue = [
      moduleComplet('produit-1', 2000, 1000, 500),
      moduleComplet('produit-2', 2384, 1303, 720),
    ];

    const doc = serializeLayout(ctx, 12000, { modules: affectationDesPans(catalogue, ctx.areas) });

    expect(doc.modules?.map((m) => m.id)).toEqual(['produit-1', 'produit-2']);
    expect(doc.result?.kwc).toBeCloseTo(10 * 0.5 + 4 * 0.72, 6);
    // Majoritaire EN MODULES POSÉS (10 contre 4) : c'est son watt qui reste à la racine.
    expect(doc.panelWatt).toBe(500);
  });

  it('un `moduleId` que le catalogue ne porte pas n’écrit RIEN sur ce pan', () => {
    const areas = [zone('area-1', { renderPlan: planDeRendu(10, 7.2), moduleId: 'produit-inconnu' })];
    const ctx = makeCtx(areas, reponseCatalogue());
    const catalogue = [moduleComplet('produit-1', 2000, 1000, 500)];

    const doc = serializeLayout(ctx, 12000, { modules: affectationDesPans(catalogue, ctx.areas) });

    expect(doc.modules).toBeUndefined();
    expect(doc.zones[0].geometry?.moduleId).toBeUndefined();
    expect(doc.zones[0].geometry?.kwc).toBeCloseTo(7.2, 6);
  });

  it('l’entrée du constructeur passe bien l’affectation à `serializeLayout`', () => {
    // ACAL30 — les modules du document (archivés) sont fusionnés en lecture seule.
    expect(SOURCE_ENTREE).toContain('modules: affectationDesPans(catalogueModulesAtelier, ctx.areas, ctx.modulesDuDocument),');
    expect(SOURCE_ENTREE).toContain('lireModulesDisponibles(opts.modulesDisponibles).choisissables');
  });
});

describe('CALX110 câblage — le choix RESSÈME au rechargement', () => {
  it('`deserializeLayout` rend au pan le `moduleId` que le document porte', () => {
    const areas = [zone('area-1', { renderPlan: planDeRendu(10, 7.2), moduleId: 'produit-1' })];
    const ctx = makeCtx(areas, reponseCatalogue());
    const catalogue = [moduleComplet('produit-1', 2000, 1000, 500)];
    const doc = serializeLayout(ctx, 12000, { modules: affectationDesPans(catalogue, ctx.areas) });

    const relus = deserializeLayout(doc);

    expect(relus[0].moduleId).toBe('produit-1');
  });

  it('un document sans module ne fabrique AUCUN `moduleId` à la lecture', () => {
    const areas = [zone('area-1', { renderPlan: planDeRendu(10, 7.2) })];
    const doc = serializeLayout(makeCtx(areas), 12000);

    const relus = deserializeLayout(doc);

    expect(relus[0].moduleId).toBeUndefined();
    expect('moduleId' in relus[0]).toBe(false);
  });
});

describe('CALX109 câblage — le sélecteur de module du pan, créé par le constructeur', () => {
  it('liste le module par défaut NOMMÉ, les choisissables, et GRISE les fiches incomplètes', () => {
    const ctx = ctxAvecDom([zone('area-1')], reponseCatalogue());
    createZones(ctx);

    const select = document.getElementById('rp9-pan-module-select') as HTMLSelectElement;
    expect(select).not.toBeNull();
    const options = [...select.options];
    expect(options[0].value).toBe('');
    expect(options[0].textContent).toBe(MODULE_PAR_DEFAUT_ATELIER.libelle);
    expect(options.map((o) => o.value)).toEqual(['', 'produit-1', 'produit-2', 'produit-3']);
    const grise = options.find((o) => o.value === 'produit-3')!;
    expect(grise.disabled).toBe(true);
    expect(grise.textContent).toContain('fiche produit incomplète');
  });

  it('choisir un module l’écrit sur le pan ACTIF et RE-PAVE (le motif du repavage est dit)', () => {
    const areas = [zone('area-1')];
    const ctx = ctxAvecDom(areas, reponseCatalogue());
    const recalc = vi.fn();
    const setStatus = vi.fn();
    const zones = createZones(ctx, { recalc, setStatus });

    expect(zones.choisirModuleDuPanActif('produit-1')).toBe(true);

    expect(areas[0].moduleId).toBe('produit-1');
    expect(recalc).toHaveBeenCalledTimes(1);
    expect(setStatus).toHaveBeenCalledWith(expect.stringContaining('produit-1'));
    expect(document.getElementById('rp9-pan-module-erreur')!.hidden).toBe(true);
  });

  it('un modèle GRISÉ est refusé en NOMMANT son motif, et rien n’est écrit ni repavé', () => {
    const areas = [zone('area-1')];
    const ctx = ctxAvecDom(areas, reponseCatalogue());
    const recalc = vi.fn();
    const setStatus = vi.fn();
    const zones = createZones(ctx, { recalc, setStatus });

    expect(zones.choisirModuleDuPanActif('produit-3')).toBe(false);

    expect(areas[0].moduleId).toBeUndefined();
    expect(recalc).not.toHaveBeenCalled();
    const erreur = document.getElementById('rp9-pan-module-erreur')!;
    expect(erreur.hidden).toBe(false);
    expect(erreur.textContent).toContain('fiche produit incomplète');
    expect(setStatus).toHaveBeenCalledWith(expect.stringContaining('fiche produit incomplète'));
  });

  it('un modèle INCONNU du catalogue est refusé en nommant `moduleId`', () => {
    const areas = [zone('area-1')];
    const ctx = ctxAvecDom(areas, reponseCatalogue());
    const setStatus = vi.fn();
    const zones = createZones(ctx, { setStatus });

    expect(zones.choisirModuleDuPanActif('produit-jamais-vu')).toBe(false);

    expect(areas[0].moduleId).toBeUndefined();
    expect(document.getElementById('rp9-pan-module-erreur')!.textContent)
      .toContain('ne figure pas dans le catalogue');
  });

  it('revenir au choix vide repose le module par défaut, NOMMÉ', () => {
    const areas = [zone('area-1', { moduleId: 'produit-1' })];
    const ctx = ctxAvecDom(areas, reponseCatalogue());
    const setStatus = vi.fn();
    const zones = createZones(ctx, { setStatus });

    expect(zones.choisirModuleDuPanActif('')).toBe(true);

    expect(areas[0].moduleId).toBeUndefined();
    expect(setStatus).toHaveBeenCalledWith(expect.stringContaining(MODULE_PAR_DEFAUT_ATELIER.libelle));
  });

  it('AUCUN catalogue (droits, réseau, société sans fiche) ⇒ le défaut est NOMMÉ, jamais muet', () => {
    const ctx = ctxAvecDom([zone('area-1')], null);
    createZones(ctx);

    const select = document.getElementById('rp9-pan-module-select') as HTMLSelectElement;
    expect([...select.options].map((o) => o.value)).toEqual(['']);
    expect(document.getElementById('rp9-pan-module-mention')!.textContent)
      .toContain(MODULE_PAR_DEFAUT_ATELIER.libelle);
  });

  it('le catalogue VIDE affiche le motif du SERVEUR, jamais un motif inventé', () => {
    const ctx = ctxAvecDom([zone('area-1')], {
      calepinage: 12,
      modules: [],
      champs_requis: [],
      motif_liste_vide: 'aucune fiche « module » dans le stock de la société',
    });
    createZones(ctx);

    expect(document.getElementById('rp9-pan-module-mention')!.textContent)
      .toContain('aucune fiche « module » dans le stock de la société');
  });

  it('`zones.ts` passe bien le 3ᵉ argument `moduleFor` à `computePanStats`', () => {
    expect(SOURCE_ZONES).toContain('poseDuPan(a), moduleDuPan);'); // T4-X2-010 ; lot 73 (f)
  });
});

// ═══════════ CALX109 câblage — LES VRAIES COTES ENTRENT DANS LE PAVAGE ═══════════
// Jusqu'ici `Panel2Module` n'était consommé que par `roofPro2.layoutProRows2`, qui n'a AUCUN
// appelant de production : choisir un module ne changeait donc RIEN au nombre de modules
// posés. Les deux moteurs vivants (V7 toit plat, V8 toit en pente) acceptent maintenant
// l'option — et la garantie tenue est la même partout : option absente ⇒ octet pour octet.

/** Un carré de `cote` mètres autour de (LNG0, LAT0) — assez grand pour loger des rangées. */
const LAT0 = 33.59;
const LNG0 = -7.6;
const DEG2M = 111320;
function carreM(cote: number): [number, number][] {
  const d = cote / 2;
  const cosLat = Math.cos((LAT0 * Math.PI) / 180);
  const dLng = d / (DEG2M * cosLat);
  const dLat = d / DEG2M;
  return [
    [LNG0 - dLng, LAT0 - dLat],
    [LNG0 + dLng, LAT0 - dLat],
    [LNG0 + dLng, LAT0 + dLat],
    [LNG0 - dLng, LAT0 + dLat],
  ];
}

/** Un module NETTEMENT plus grand que celui de l'atelier : 3,00 × 2,00 m, 1 000 Wc. */
const GROS_MODULE: Panel2Module = { longM: 3, courtM: 2, epaisM: 0.04, watt: 1000 };

describe('CALX109 câblage — `cotesDePavage` : le défaut est un repli, jamais une invention', () => {
  it('option absente ⇒ EXACTEMENT le module par défaut de l’atelier', () => {
    expect(cotesDePavage()).toEqual(MODULE_ATELIER_PAR_DEFAUT);
    expect(cotesDePavage(null)).toEqual(MODULE_ATELIER_PAR_DEFAUT);
  });

  it('une cote non exploitable fait retomber sur le défaut — jamais une dimension supposée', () => {
    expect(cotesDePavage({ longM: 0, courtM: 1, epaisM: null, watt: 500 })).toEqual(MODULE_ATELIER_PAR_DEFAUT);
    expect(cotesDePavage({ longM: 2, courtM: 1, epaisM: null, watt: Number.NaN })).toEqual(MODULE_ATELIER_PAR_DEFAUT);
  });

  it('le GRAND côté est toujours `longM`, quel que soit l’ordre de la fiche produit', () => {
    expect(cotesDePavage({ longM: 1, courtM: 3, epaisM: null, watt: 400 }))
      .toEqual({ longM: 3, courtM: 1, epaisM: null, watt: 400 });
  });
});

describe('CALX109 câblage — toit PLAT (`solveLive` → `packConfig`)', () => {
  const RING = carreM(30);

  it('option absente ⇒ résultat IDENTIQUE, octet pour octet', () => {
    const sans = solveLive(RING, LAT0, 3000, [], {});
    const defaut = solveLive(RING, LAT0, 3000, [], {}, { module: MODULE_ATELIER_PAR_DEFAUT });

    expect(JSON.stringify(defaut)).toBe(JSON.stringify(sans));
  });

  it('un module plus GRAND pose moins de modules, et le kWc vient de SA puissance', () => {
    const sans = solveLive(RING, LAT0, 3000, [], {});
    const gros = solveLive(RING, LAT0, 3000, [], {}, { module: GROS_MODULE });

    expect(gros.winner.fitCount).toBeLessThan(sans.winner.fitCount);
    // 1 000 Wc par module : le kWc est exactement le nombre posé ÷ 1.
    expect(gros.winner.kwc).toBeCloseTo(gros.winner.placedCount * 1, 6);
    expect(gros.winner.kwc).not.toBeCloseTo(gros.winner.placedCount * 0.72, 6);
  });

  it('`packConfig` lui-même : sans option, pavage identique octet pour octet', () => {
    const sans = packConfig(RING, LAT0, { family: 'south', tiltDeg: 13 });
    const defaut = packConfig(RING, LAT0, { family: 'south', tiltDeg: 13, module: MODULE_ATELIER_PAR_DEFAUT });

    expect(JSON.stringify(defaut)).toBe(JSON.stringify(sans));
    expect(packConfig(RING, LAT0, { family: 'south', tiltDeg: 13, module: GROS_MODULE }).best.count)
      .toBeLessThan(sans.best.count);
  });
});

describe('CALX109 câblage — toit EN PENTE (`solveLivePitched` → `packFlushPlane`)', () => {
  const RING = carreM(30);

  it('option absente ⇒ résultat IDENTIQUE, octet pour octet', () => {
    const sans = solveLivePitched(RING, LAT0, 3000, 22, 180, [], {});
    const defaut = solveLivePitched(RING, LAT0, 3000, 22, 180, [], {}, { module: MODULE_ATELIER_PAR_DEFAUT });

    expect(JSON.stringify(defaut)).toBe(JSON.stringify(sans));
  });

  it('un module plus GRAND pose moins de modules, et le kWc vient de SA puissance', () => {
    const sans = solveLivePitched(RING, LAT0, 3000, 22, 180, [], {});
    const gros = solveLivePitched(RING, LAT0, 3000, 22, 180, [], {}, { module: GROS_MODULE });

    expect(gros.winner.fitCount).toBeLessThan(sans.winner.fitCount);
    expect(gros.winner.kwc).toBeCloseTo(gros.winner.placedCount * 1, 6);
  });
});

describe('CALX109 câblage — l’optimiseur passe les cotes du pan ACTIF', () => {
  it('`optimizer.ts` transmet `module` aux deux solveurs vivants', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/scripts/roofPro11/optimizer.ts'), 'utf8');
    expect(source).toContain('const cotesDuModuleDuPanActif = (): Panel2Module | undefined => {');
    // Deux lignes d'appel : `solveLive` (plat) et `solveLivePitched` (pente).
    expect(source.split('module: cotesDuModuleDuPanActif(), // CALX109').length - 1).toBe(2); // ACAL1523 : le rendu du gagnant porte un 3e appel (// ACAL1523), hors solveurs
  });
});

// ACAL1732 — le panneau choisi vaut pour TOUT le toit (hors pan existant), et la phrase est celle de la commerciale.
describe('ACAL1732 — un choix de panneau s’écrit sur tous les pans', () => {
  it('deux pans : le panneau choisi est écrit sur les deux, re-pavés, et relu au document', () => {
    const areas = [
      zone('area-1', { renderPlan: planDeRendu(10, 7.2) }),
      zone('area-2', { renderPlan: planDeRendu(4, 2.88) }),
      zone('area-3', { renderPlan: planDeRendu(2, 1.44), moduleId: 'produit-2', existant: true } as Partial<AreaRecord>),
    ];
    const ctx = ctxAvecDom(areas, reponseCatalogue());
    const selectArea = vi.fn();
    const setStatus = vi.fn();
    const zones = createZones(ctx, { recalc: vi.fn(), setStatus, selectArea });

    expect(zones.choisirModuleDuPanActif('produit-1')).toBe(true);

    expect(areas.map((a) => a.moduleId)).toEqual(['produit-1', 'produit-1', 'produit-2']); // le pan existant ne bouge pas
    expect(selectArea.mock.calls.map((c) => c[0])).toEqual(['area-2', 'area-1']); // l'autre pan re-pavé, retour au pan actif
    const phrase = String(setStatus.mock.calls.at(-1)?.[0]);
    expect(phrase).toContain('les panneaux sont reposés à la taille du nouveau modèle');
    expect(phrase).not.toMatch(/zone|repav|cotes/i);
    const catalogue = lireModulesDisponibles(reponseCatalogue()).choisissables;
    const doc = serializeLayout(ctx, 12000, { modules: affectationDesPans(catalogue, ctx.areas) });
    expect(doc.zones.map((z) => z.geometry?.moduleId)).toEqual(['produit-1', 'produit-1', 'produit-2']);
    expect(deserializeLayout(doc).map((p) => p.moduleId)).toEqual(['produit-1', 'produit-1', 'produit-2']);

    expect(zones.choisirModuleDuPanActif('')).toBe(true); // le module par défaut, lui aussi, vaut pour tout le toit
    expect(areas.map((a) => a.moduleId)).toEqual([undefined, undefined, 'produit-2']);
  });

  // ACAL1732 (mention) — un pan posé et un pan vide : après le choix, la mention nomme UN modèle, jamais « Plusieurs ».
  it('pan posé + pan vide : la mention dit « Module posé : » du seul modèle choisi', () => {
    const areas = [
      zone('area-1', { renderPlan: planDeRendu(10, 7.2) }),
      zone('area-2', { renderPlan: planDeRendu(0, 0) }),
    ];
    const ctx = ctxAvecDom(areas, reponseCatalogue());
    const zones = createZones(ctx, { recalc: vi.fn(), setStatus: vi.fn(), selectArea: vi.fn() });

    expect(zones.choisirModuleDuPanActif('produit-2')).toBe(true);

    const mention = document.getElementById('rp9-pan-module-mention')?.textContent ?? '';
    expect(mention).toBe('Module posé : Module produit-2 (2384 × 1303 mm).');
    expect(mention).not.toContain('Plusieurs');
  });

  // Lot 73 (e) — document relu dont le pan 1 désigne le module et le pan 2 (vide) aucun : le pan 2 se pavait au 720 W par
  // défaut. Il prend le module du document, même sans catalogue ; deux modules désignés : rien n'est choisi à la place.
  it('Lot 73 (e) — un document à un seul module : le second pan sans module prend le sien, jamais le 720 W', () => {
    const zoneDoc = (id: string, moduleId?: string) => ({ id, label: id, vertices: rectRing(6, 5), obstacles: [], roofType: 'flat', pitchDeg: 0,
      facingAzimuthDeg: 180, facingManual: false, neededPanels: 0, neededAuto: true, ...(moduleId ? { geometry: { moduleId, count: 0, panels: [] } } : {}) });
    const relire = (zones: ReturnType<typeof zoneDoc>[]) => {
      const pans = hydrateFromDevis({ id: null, geometrie: { roof_layout: { version: 2, zones } } as never, cibleVendue: false }).zones as AreaRecord[];
      poserModuleDeDepart(pans, zones, null);
      return pans.map((p) => p.moduleId);
    };
    expect(relire([zoneDoc('z1', 'produit-1'), zoneDoc('z2')])).toEqual(['produit-1', 'produit-1']);
    expect(relire([zoneDoc('z1', 'produit-1'), zoneDoc('z2', 'produit-2'), zoneDoc('z3')])).toEqual(['produit-1', 'produit-2', undefined]);
  });

  // Lot 73 (e, suite) — un pan DÉJÀ posé garde son module enregistré : 12 panneaux de 720 W (module par défaut, jamais écrit
  // au document) restent 8,64 kWc à l'ouverture, à côté d'un pan au 715 W ; le pan vide du même document prend, lui, le 715 W.
  it('Lot 73 (e) — un pan posé au 720 W dans un document à module unique 715 W : il reste au 720 W, seul le pan vide hérite', () => {
    const pose = (n: number, kwc: number, moduleId?: string) => ({ ...(moduleId ? { moduleId } : {}), count: n, kwc,
      panels: Array.from({ length: n }, (_, k) => ({ cx: k, cy: 0 })) });
    const zoneDoc = (id: string, geometry?: ReturnType<typeof pose>) => ({ id, label: id, vertices: rectRing(12, 8), obstacles: [], roofType: 'flat',
      pitchDeg: 0, facingAzimuthDeg: 180, facingManual: false, neededPanels: 0, neededAuto: true, ...(geometry ? { geometry } : {}) });
    const zones = [zoneDoc('z1', pose(4, 2.86, 'produit-715')), zoneDoc('z2', pose(12, 8.64)), zoneDoc('z3')];
    const pans = hydrateFromDevis({ id: null, geometrie: { roof_layout: { version: 2, zones } } as never, cibleVendue: false }).zones as AreaRecord[];
    poserModuleDeDepart(pans, zones, null);
    expect(pans.map((p) => p.moduleId)).toEqual(['produit-715', undefined, 'produit-715']);
    // Le module que tous les chiffres de ce pan lisent : le 720 W par défaut, donc 12 panneaux = 8,64 kWc, comme enregistré.
    const effectif = moduleEffectifDuPan([{ id: 'produit-715', pmaxWc: 715 } as never], null, pans[1].moduleId);
    expect(effectif).toEqual(MODULE_PAR_DEFAUT_ATELIER);
    expect((12 * MODULE_PAR_DEFAUT_ATELIER.pmaxWc!) / 1000).toBeCloseTo(8.64, 6);
  });

  it('ouverture : le pan posé au 720 W reste, l’écran le dit, et le GESTE le repose avec le panneau du dossier', () => {
    const areas = [
      panDeTest('z1', { moduleId: 'produit-1', geometrieEnregistree: { count: 4, panels: [] } as never }),
      panDeTest('z2', { geometrieEnregistree: { count: 12, panels: [] } as never }),
    ];
    const ctx = ctxAvecDom(areas, reponseCatalogue());
    const declare = reponseCatalogue().modules[0].module;
    ctx.documentRelu = { modules: [declare], panelWatt: declare.pmaxWc } as never;
    createZones(ctx, { recalc: vi.fn(), setStatus: vi.fn(), selectArea: vi.fn() });
    const avis = document.getElementById('rp9-pan-module-ecart')!;
    expect(avis.hidden).toBe(false);
    expect(avis.textContent).toContain(`est posé en 720 W, le dossier déclare ${declare.pmaxWc} W.`);
    expect(areas[1].moduleId).toBeUndefined();
    document.getElementById('rp9-pan-module-reposer')!.click();
    expect(areas.map((p) => p.moduleId)).toEqual(['produit-1', declare.id]);
  });

  // Lot 73 (f) — deux pans posés, le pan 1 quitté sans pose enregistrée : le document l'émet depuis son plan de rendu
  // (7 panneaux) ; le tableau disait « à calculer » et son total ignorait ces 7 panneaux.
  it('Lot 73 (f) — un pan non actif posé par son plan de rendu : sa ligne et le total du tableau suivent le document', () => {
    const zoneDoc = (id: string, ring: unknown) => ({ id, label: id, vertices: ring, obstacles: [], roofType: 'flat', pitchDeg: 0,
      facingAzimuthDeg: 180, facingManual: false, neededPanels: 0, neededAuto: true });
    const zonesDoc = [zoneDoc('z1', rectRing(10, 8)), zoneDoc('z2', rectRing(6, 5, -7.5995, 33.5004))];
    const areas = hydrateFromDevis({ id: null, geometrie: { roof_layout: { version: 2, activeAreaId: 'z2', zones: zonesDoc } } as never, cibleVendue: false }).zones as AreaRecord[];
    areas[0].renderPlan = { pack: { azimuthDeg: 180, origin: [-7.6, 33.5] }, tiltDeg: 15, family: 'south', flush: false, count: 7,
      grid: { panels: Array.from({ length: 7 }, (_, i) => ({ cx: i * 1.2 - 3, cy: 0 })), kwc: 5.04 } } as unknown as AreaRecord['renderPlan'];
    document.body.innerHTML = '<div id="rp9-areas"><ul id="liste"></ul></div>';
    const ctx = { ...ctxDeBase(areas, 'z2'), activeArea: () => areas[1], closed: true, surfacesPose: [],
      dom: { areasWindowEl: document.getElementById('rp9-areas'), areasListEl: document.getElementById('liste'), areasTotalKwcEl: document.createElement('span') } } as unknown as Ctx;
    const doc = serializeLayout(ctx);
    expect(doc.zones[0].geometry?.count).toBe(7);
    expect(doc.zones[0].geometry?.kwc).toBeCloseTo(5.04, 6);
    createZones(ctx, { setStatus: vi.fn() }).renderAreasPanel();
    const ligne = document.querySelector('[data-site-ligne="z1"]')?.textContent ?? '';
    expect(ligne).toContain('7 modules');
    expect(ligne).not.toContain('à calculer');
    expect(document.querySelector('[data-site-resume]')?.textContent).toContain(`${doc.zones.reduce((s, z) => s + (z.geometry?.count ?? 0), 0)} modules`);
    expect(document.querySelector('[data-area-row="z1"]')?.textContent).toContain('7 panneaux');
    expect(document.querySelector('[data-area-row="z1"]')?.textContent).toContain('5,04');
    // Lot 93 (ACAL853) — le P50 servi de CE pan se lit sur sa ligne, à sa puissance seulement (la somme des zones se vérifie).
    const servir = (kwc: number) => Object.assign(ctx, { opts: { chiffrage: { simulation: { a_jour: true, pans: [{ cle: 'z1', kwc, p50_kwh: 8300 }] } } } });
    createZones(servir(5.04), { setStatus: vi.fn() }).renderAreasPanel();
    expect(document.querySelector('[data-area-row="z1"]')?.textContent).toContain(`5,04 kWc · ${(8300).toLocaleString('fr-FR')} kWh/an`);
    createZones(servir(3), { setStatus: vi.fn() }).renderAreasPanel();
    expect(document.querySelector('[data-area-row="z1"]')?.textContent).not.toContain('kWh/an');
    expect(ctx.dom.areasTotalKwcEl?.textContent).toBe('5,04 kWc'); // le pied : la puissance du document, pas celle d'un seul pan
  });
});

// Un seul chiffre par valeur : nombre × fiche du module posé ; un pan sans `moduleId` d'un dossier à UN module prend sa fiche.
describe('853 — un pan sans module dans un dossier à un seul module', () => {
  const m715 = { id: 'produit-8', produitId: 8, libelle: 'Module 715 W', longueurMm: 2384, largeurMm: 1303, epaisseurMm: 33, poidsKg: 38, pmaxWc: 715, source: 'fiche' };
  const pan = (id: string, count: number, watt: number, ring: unknown, moduleId?: string) => ({ id, label: id, vertices: ring,
    obstacles: [], roofType: 'flat', pitchDeg: 0, facingAzimuthDeg: 180, facingManual: false, neededPanels: count, neededAuto: false,
    geometry: { azimuthDeg: 180, tiltDeg: 15, family: 'south', flush: false, kwc: (count * watt) / 1000, count, origin: [-7.6, 33.5],
      panels: Array.from({ length: count }, (_, i) => ({ cx: i * 1.4 - 4, cy: 0 })), ...(moduleId ? { moduleId } : {}) } });
  const ouvrir = () => {
    const doc = { version: 2, activeAreaId: 'a', modules: [m715], panelWatt: 715, result: { panels: 12, kwc: 8.605 },
      zones: [pan('a', 7, 715, rectRing(14, 8), 'produit-8'), pan('b', 5, 720, rectRing(12, 6, -7.5995, 33.5004))] };
    const lu = hydrateFromDevis({ id: null, geometrie: { roof_layout: doc } as never, cibleVendue: false });
    const areas = lu.zones as AreaRecord[];
    poserModuleDeDepart(areas, doc.zones, null, doc);
    areas.push(panDeTest('c')); // le pan actif est vide : les deux pans posés se lisent sur leur pose enregistrée
    document.body.innerHTML = '<div id="rp9-areas"><ul id="liste"></ul></div>';
    const ctx = { ...ctxDeBase(areas, 'c'), activeArea: () => areas[2], closed: true, surfacesPose: [], documentRelu: lu.documentRelu,
      modulesDuDocument: lu.modulesDuDocument, dom: { areasWindowEl: document.getElementById('rp9-areas'),
        areasListEl: document.getElementById('liste'), areasTotalKwcEl: document.createElement('span'),
        areasTotalPanelsEl: document.createElement('span') } } as unknown as Ctx;
    return { ctx, areas };
  };

  it('ouverture : 8,58 à l’écran, l’avis le dit, et le document n’est pas réécrit', () => {
    const { ctx, areas } = ouvrir();
    createZones(ctx, { setStatus: vi.fn() }).renderAreasPanel();
    expect(ctx.dom.areasTotalKwcEl?.textContent).toBe('8,58 kWc');
    expect(ctx.dom.areasTotalPanelsEl?.textContent).toBe('12 × 715 W');
    expect(document.querySelector('[data-site-resume]')?.textContent).toContain('8,58');
    expect(document.getElementById('rp9-pan-module-ecart')?.textContent)
      .toContain('Zone 2 : enregistré à 720 W, affiché selon le panneau du dossier, 715 W. Pour effacer l’écart : « Reposer avec le panneau du dossier ».');
    expect(areas[1].moduleId).toBeUndefined();
    const enregistre = serializeLayout(ctx);
    expect(enregistre.zones[1].geometry?.kwc).toBe(3.6);
    expect(enregistre.zones[1].geometry?.moduleId).toBeUndefined();
    expect(enregistre.result?.kwc).toBeCloseTo(8.605, 9);
  });

  it('posé en 720 W, dossier [715] annoncé à 720 : le pan sans module garde son 720', () => {
    const doc = { version: 2, activeAreaId: 'b', modules: [m715], panelWatt: 720, result: { panels: 16, kwc: 11.52 },
      zones: [pan('b', 16, 720, rectRing(24, 8))] };
    const lu = hydrateFromDevis({ id: null, geometrie: { roof_layout: doc } as never, cibleVendue: false });
    const areas = lu.zones as AreaRecord[];
    poserModuleDeDepart(areas, doc.zones, null, doc);
    areas.push(panDeTest('c'));
    document.body.innerHTML = '<div id="rp9-areas"><ul id="liste"></ul></div>';
    const total = document.createElement('span');
    const ctx = { ...ctxDeBase(areas, 'c'), activeArea: () => areas[1], closed: true, surfacesPose: [], documentRelu: lu.documentRelu,
      modulesDuDocument: lu.modulesDuDocument, dom: { areasWindowEl: document.getElementById('rp9-areas'),
        areasListEl: document.getElementById('liste'), areasTotalKwcEl: total,
        areasTotalPanelsEl: document.createElement('span') } } as unknown as Ctx;
    createZones(ctx, { setStatus: vi.fn() }).renderAreasPanel();
    expect(total.textContent).toBe('11,52 kWc');
    expect(areas[0].moduleId).toBeUndefined();
  });

  it('pose recalculée puis enregistrée : le pan sans module s’écrit à la fiche du dossier', () => {
    const { ctx, areas } = ouvrir();
    areas[1].renderPlan = { pack: { azimuthDeg: 180, origin: [-7.6, 33.5] }, tiltDeg: 15, family: 'south', flush: false, count: 5,
      grid: { panels: Array.from({ length: 5 }, (_, i) => ({ cx: i * 1.4 - 4, cy: 0 })), kwc: 3.6 } } as unknown as AreaRecord['renderPlan'];
    delete areas[1].geometrieEnregistree;
    expect(serializeLayout(ctx).zones[1].geometry?.kwc).toBeCloseTo(3.575, 9);
  });
});

describe('un enregistrement ne change jamais le panneau d’un pan qu’on n’a pas changé', () => {
  const module = (id: string, pmaxWc: number) => ({ id, produitId: 8, libelle: `Module ${pmaxWc} W`, longueurMm: 2278, largeurMm: 1134, epaisseurMm: 30, poidsKg: 28, pmaxWc, source: 'fiche' });
  const m550 = module('produit-8', 550);
  const m450 = module('produit-9', 450);
  const pan = (id: string, count: number, watt: number, ring: unknown, moduleId?: string) => ({ id, label: id, vertices: ring,
    obstacles: [], roofType: 'flat', pitchDeg: 0, facingAzimuthDeg: 180, facingManual: false, neededPanels: count, neededAuto: false,
    ...(count ? { geometry: { azimuthDeg: 180, tiltDeg: 15, family: 'south', flush: false, kwc: (count * watt) / 1000, count, origin: [-7.6, 33.5],
      panels: Array.from({ length: count }, (_, i) => ({ cx: i * 1.4 - 4, cy: 0 })), ...(moduleId ? { moduleId } : {}) } } : {}) });
  const document450 = (plus: Record<string, unknown> = {}) => ({ version: 2, activeAreaId: 'a', modules: [m550], panelWatt: 450, result: { panels: 13, kwc: 6.65 },
    zones: [pan('a', 8, 550, rectRing(14, 8), 'produit-8'), pan('b', 5, 450, rectRing(12, 6, -7.5995, 33.5004))], ...plus });
  type Doc = ReturnType<typeof document450>;
  /** Le dossier ouvert comme la page hôte : pans relus, module de départ posé, pan actif au choix. */
  const ouvrir = (doc: Doc, actif = 'a', stock: ReturnType<typeof module>[] = [m550, m450]) => {
    const servis = { calepinage: 12, modules: stock.map((m) => ({ module: m, selectionnable: true, champs_manquants: [], motif: null })), champs_requis: [], motif_liste_vide: null };
    const catalogue = lireModulesDisponibles(servis);
    const lu = hydrateFromDevis({ id: null, geometrie: { roof_layout: doc } as never, cibleVendue: false });
    const areas = lu.zones as AreaRecord[];
    poserModuleDeDepart(areas, doc.zones as never, moduleDeDepart(catalogue), doc);
    document.body.innerHTML = '<div id="rp9-areas"><ul id="liste"></ul></div>';
    const a = areas.find((x) => x.id === actif)!;
    const ctx = { ...ctxDeBase(areas, actif), activeArea: () => a, closed: true, surfacesPose: [], documentRelu: lu.documentRelu,
      vertices: a.vertices, obstacles: a.obstacles, roofType: a.roofType, pitchDeg: a.pitchDeg, facingAzimuthDeg: a.facingAzimuthDeg,
      neededPanels: a.neededPanels, neededAuto: a.neededAuto, layoutPlan: null, opts: { modulesDisponibles: servis },
      modulesDuDocument: lu.modulesDuDocument, dom: { areasWindowEl: document.getElementById('rp9-areas'),
        areasListEl: document.getElementById('liste'), areasTotalKwcEl: document.createElement('span'),
        areasTotalPanelsEl: document.createElement('span') } } as unknown as Ctx;
    const enregistrer = (panelWatt?: number) => JSON.parse(JSON.stringify(serializeLayout(ctx, null, {
      ...(panelWatt ? { panelWatt } : {}), modules: affectationDesPans(catalogue.choisissables, ctx.areas, ctx.modulesDuDocument) }))) as Doc;
    return { ctx, areas, enregistrer };
  };
  /** Le plan vivant du pan actif après le rejeu de sa pose : pavé au module de l'atelier (720 W) faute de fiche. */
  const rejouer = (ctx: Ctx, count: number, decalage = 0) => {
    (ctx as unknown as Record<string, unknown>).layoutPlan = { pack: { azimuthDeg: 180, origin: [-7.6, 33.5] }, tiltDeg: 15, family: 'south', flush: false,
      grid: { panels: Array.from({ length: count }, (_, i) => ({ cx: i * 1.4 - 4 + decalage, cy: 0 })), kwc: count * 0.72 } };
    (ctx as unknown as Record<string, unknown>).layoutOptimalCount = count;
  };
  const poses = (doc: Doc) => doc.zones.map((z) => (z as { geometry?: { count: number; kwc: number; moduleId?: string } }).geometry)
    .map((g) => (g ? [g.count, g.kwc, g.moduleId ?? null] : null));

  it('8 × 550 W + 5 × 450 W : ouvrir puis enregistrer rend les mêmes pans et le même panneau', () => {
    const doc = document450();
    const ecrit = ouvrir(doc).enregistrer();
    expect(JSON.stringify(ecrit.zones.map((z) => (z as { geometry?: unknown }).geometry))).toBe(JSON.stringify(doc.zones.map((z) => (z as { geometry?: unknown }).geometry)));
    expect(ecrit.panelWatt).toBe(450);
    expect(ecrit.modules).toEqual(doc.modules);
    expect(ecrit.result.kwc).toBeCloseTo(6.65, 9);
  });

  it('rouvert et enregistré une deuxième fois, le document ne bouge toujours pas', () => {
    const un = ouvrir(document450()).enregistrer();
    expect(ouvrir(un).enregistrer()).toEqual(un);
  });

  it('un devis qui vend du 550 W ne change pas le panneau du pan posé en 450 W', () => {
    expect(ouvrir(document450()).enregistrer(550).panelWatt).toBe(450);
  });

  it('le pan en 450 W regardé, sa pose rejouée : enregistré tel quel', () => {
    const { ctx, enregistrer } = ouvrir(document450(), 'b');
    rejouer(ctx, 5);
    const ecrit = enregistrer();
    expect(poses(ecrit)).toEqual([[8, 4.4, 'produit-8'], [5, 2.25, null]]);
    expect(ecrit.panelWatt).toBe(450);
  });

  it('un panneau ajouté sur le pan en 450 W : il en compte six, toujours en 450 W', () => {
    const { ctx, enregistrer } = ouvrir(document450(), 'b');
    rejouer(ctx, 6, 0.2);
    expect(poses(enregistrer())[1]).toEqual([6, 2.7, null]);
  });

  it('le dossier déclarait les deux panneaux : le pan sans module ne passe pas au module resté seul', () => {
    const ecrit = ouvrir(document450({ modules: [m550, m450], panelWatt: 550 })).enregistrer();
    expect(poses(ecrit)[1]).toEqual([5, 2.25, null]);
    expect(moduleDeclare(ecrit)).toBeNull();
  });

  it('aucun module au dossier : le module de départ d’un pan ne vaut pas pour le pan posé en 450 W', () => {
    const doc = document450({ modules: undefined, panelWatt: 550, zones: [pan('a', 8, 550, rectRing(14, 8)), pan('b', 5, 450, rectRing(12, 6, -7.5995, 33.5004))] });
    const ecrit = ouvrir(doc, 'a', [m550]).enregistrer();
    expect(poses(ecrit)).toEqual([[8, 4.4, 'produit-8'], [5, 2.25, null]]);
    expect(moduleDeclare(ecrit)).toBeNull();
  });

  it('l’écart est dit, et « Reposer avec le panneau du dossier » écrit le 550 W', () => {
    // le pan regardé est vide : les deux pans posés se lisent dans le dossier
    const { ctx, areas, enregistrer } = ouvrir(document450({ zones: [...document450().zones, pan('c', 0, 0, rectRing(10, 6, -7.599, 33.5008))] }), 'c');
    createZones(ctx, { setStatus: vi.fn(), recalc: vi.fn() }).renderAreasPanel();
    expect(ctx.dom.areasTotalKwcEl?.textContent).toBe('6,65 kWc');
    expect(document.getElementById('rp9-pan-module-ecart')?.textContent)
      .toContain('Zone 2 est posé en 450 W, le dossier déclare 550 W. Pour effacer l’écart : « Reposer avec le panneau du dossier ».');
    document.getElementById('rp9-pan-module-reposer')!.click();
    expect(areas[1].moduleId).toBe('produit-8');
    const ecrit = enregistrer();
    expect(poses(ecrit)[1]).toEqual([5, 2.75, 'produit-8']);
    expect(ecrit.panelWatt).toBe(550);
    expect(ecrit.result.kwc).toBeCloseTo(7.15, 9);
  });

  it('un module choisi à l’écran s’écrit sur les pans', () => {
    const { ctx, enregistrer } = ouvrir(document450());
    expect(createZones(ctx, { setStatus: vi.fn(), recalc: vi.fn() }).choisirModuleDuPanActif('produit-9')).toBe(true);
    const ecrit = enregistrer();
    expect(poses(ecrit)).toEqual([[8, 3.6, 'produit-9'], [5, 2.25, 'produit-9']]);
    expect(ecrit.panelWatt).toBe(450);
  });

  it.each([
    ['dossier à 450 W sans fiche', undefined, 450],
    ['dossier à 550 W passé au 450 W', m550, 550],
  ])('%s avec 5 panneaux existants de 330 W : la fiche 450 W choisie laisse la racine à 450', (_nom, vendu, watt) => {
    const existants = { ...pan('b', 5, 330, rectRing(12, 6, -7.5995, 33.5004)), existant: true };
    const { ctx, enregistrer } = ouvrir(document450({ modules: vendu ? [vendu] : undefined, panelWatt: watt, zones: [pan('a', 8, watt, rectRing(14, 8), vendu?.id), existants] }));
    expect(createZones(ctx, { setStatus: vi.fn(), recalc: vi.fn() }).choisirModuleDuPanActif('produit-9')).toBe(true);
    const ecrit = enregistrer();
    expect(poses(ecrit)).toEqual([[8, 3.6, 'produit-9'], [5, 1.65, null]]);
    expect(ecrit.panelWatt).toBe(450);
  });

  it('le module par défaut choisi à l’écran s’écrit aussi : 720 W sur le pan regardé', () => {
    const { ctx, enregistrer } = ouvrir(document450(), 'b');
    createZones(ctx, { setStatus: vi.fn(), recalc: vi.fn() }).choisirModuleDuPanActif('');
    rejouer(ctx, 5);
    expect(poses(enregistrer())[1]).toEqual([5, 3.6, null]);
  });

  it('un pan sans pose ni module reçoit le panneau du dossier', () => {
    const zones = [pan('b', 5, 450, rectRing(12, 6, -7.5995, 33.5004)), pan('c', 0, 0, rectRing(10, 6, -7.599, 33.5008))];
    const { areas } = ouvrir(document450({ zones }), 'b', [m450, m550]);
    expect(areas[1].moduleId).toBe('produit-8');
  });
});

// ACAL574 — un pan « existant » refuse le changement de module : le sélecteur réaffiche le module RÉEL du pan.
describe('ACAL574 — sélecteur « Module du pan » après un refus', () => {
  it('pan existant : le choix refusé ne reste pas affiché, même sélecteur au focus', () => {
    const areas = [zone('area-1', { moduleId: 'produit-1', existant: true } as Partial<AreaRecord>)];
    const ctx = ctxAvecDom(areas, reponseCatalogue());
    const zones = createZones(ctx, { recalc: vi.fn(), setStatus: vi.fn() });
    const select = document.getElementById('rp9-pan-module-select') as HTMLSelectElement;
    select.focus(); // l'utilisateur vient de l'ouvrir : la garde de focus de `syncModulePicker` joue
    select.value = 'produit-2';
    expect(zones.choisirModuleDuPanActif('produit-2')).toBe(false);
    expect(areas[0].moduleId).toBe('produit-1');
    expect(select.value).toBe('produit-1');
  });

  it('modèle grisé refusé : le sélecteur revient aussi au module du pan', () => {
    const areas = [zone('area-1', { moduleId: 'produit-1' })];
    const ctx = ctxAvecDom(areas, reponseCatalogue());
    const zones = createZones(ctx, { recalc: vi.fn(), setStatus: vi.fn() });
    const select = document.getElementById('rp9-pan-module-select') as HTMLSelectElement;
    select.focus();
    select.value = 'produit-2';
    expect(zones.choisirModuleDuPanActif('produit-3')).toBe(false);
    expect(select.value).toBe('produit-1');
  });
});

import { buildAffectationColoring, type AffectationRow } from './scene3d';

describe('D-ACAL-315 — la légende et la bulle affichent le numéro sans trou', () => {
  it('numéros 1, 2, 4 servis affichés 1, 2, 3 : les clés gardent l’identifiant', () => {
    const table: AffectationRow[] = [1, 2, 4].map((chaine, i) => (
      { module: `PAN-A#${i + 1}`, chaine, chaine_affichee: i + 1, mppt: 1 }));
    const { legend, labelByModule } = buildAffectationColoring(table, 'chaine');
    expect(legend.map((e) => e.label)).toEqual(['Chaîne 1', 'Chaîne 2', 'Chaîne 3']);
    expect(legend.map((e) => e.key)).toEqual(['c1', 'c2', 'c4']);
    expect(labelByModule.get('PAN-A#3')).toBe('chaîne 3');
  });
});
