/**
 * ACAL308 (D-ACAL-20) — le jeu de réglages mémorisé (`jeuReglages`) s'applique à CHAQUE
 * nouveau pan, jamais aux pans existants, et une valeur saisie à la main prime.
 *
 * Source réelle : `panVierge` (la fabrique de pans du builder) et la liste `CLES_DE_ZONE` de
 * `services/gabarits.py` (lue dans le fichier Python, pas recopiée à la main).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { describe, it, expect } from 'vitest';
import { panVierge } from './zones';
import { panDeTest } from './harnaisAtelier'; // ACAL2088
import { motifPanExistant } from './panExistant'; // ACAL2088
import { ouvrirBoiteReport } from './boiteReport.testutil';
import {
  CLES_JEU,
  MODES_POSE_AFFLEURANTS,
  avecPoseDeclaree,
  appliquerJeuAuPan,
  appliquerReglagesAuxPans,
  pansReglesAMain,
  lireJeuReglages,
  mentionJeuReglages,
  valeursPourPan,
} from './jeuReglages';

const DOCUMENT = {
  version: 2,
  zones: [],
  jeuReglages: {
    presetId: 'toiture-plate-sud',
    libelle: 'Toiture inclinée Est-Ouest',
    valeurs: {
      roofType: 'pitched',
      pitchDeg: 30,
      facingAzimuthDeg: 90,
      facingManual: true,
      // Clés d'un jeu qui ne sont PAS des champs de pan (règles du traducteur) :
      orientation: 'portrait',
      famille: 'est_ouest',
      allee_m: 0.6,
    },
  },
};

describe('ACAL308 — lecture du jeu mémorisé', () => {
  it('relit {presetId, libelle, valeurs} du document', () => {
    const jeu = lireJeuReglages(DOCUMENT);
    expect(jeu?.libelle).toBe('Toiture inclinée Est-Ouest');
    expect(jeu?.presetId).toBe('toiture-plate-sud');
  });

  it('document sans jeu, ou jeu illisible : null', () => {
    expect(lireJeuReglages(null)).toBeNull();
    expect(lireJeuReglages({ zones: [] })).toBeNull();
    expect(lireJeuReglages({ jeuReglages: { libelle: 'x' } })).toBeNull();
    expect(lireJeuReglages({ jeuReglages: { libelle: 'x', valeurs: [] } })).toBeNull();
  });

  it('la mention de l’en-tête nomme le jeu', () => {
    expect(mentionJeuReglages(lireJeuReglages(DOCUMENT)))
      .toBe('Jeu de réglages Toiture inclinée Est-Ouest appliqué aux nouveaux pans');
    expect(mentionJeuReglages(null)).toBe('');
  });
});

describe('ACAL308 — application aux nouveaux pans', () => {
  it('un pan ajouté reçoit les valeurs du jeu', () => {
    const jeu = lireJeuReglages(DOCUMENT);
    const pan = panVierge([]);
    const posees = appliquerJeuAuPan(pan, jeu);

    expect(pan.roofType).toBe('pitched');
    expect(pan.pitchDeg).toBe(30);
    expect(pan.facingAzimuthDeg).toBe(90);
    expect(pan.facingManual).toBe(true);
    expect(posees).toEqual({ roofType: 'pitched', pitchDeg: 30, facingAzimuthDeg: 90, facingManual: true });
    // Les clés qui ne sont pas des champs de pan ne sont JAMAIS posées sur le pan.
    expect(pan).not.toHaveProperty('orientation');
    expect(pan).not.toHaveProperty('famille');
    expect(pan).not.toHaveProperty('allee_m');
  });

  it('deux pans dessinés portent chacun les valeurs du jeu', () => {
    const jeu = lireJeuReglages(DOCUMENT);
    const pans = [panVierge([])];
    pans.push(panVierge(pans));
    for (const pan of pans) appliquerJeuAuPan(pan, jeu);
    expect(pans.map((p) => p.pitchDeg)).toEqual([30, 30]);
    expect(pans.map((p) => p.id)).toEqual(['area-1', 'area-2']);
  });

  it('les pans existants ne changent pas', () => {
    const jeu = lireJeuReglages(DOCUMENT);
    const existant = panVierge([]);
    const avant = JSON.stringify(existant);
    // Ajouter un pan : seul le NOUVEAU reçoit le jeu.
    const neuf = panVierge([existant]);
    appliquerJeuAuPan(neuf, jeu);
    expect(JSON.stringify(existant)).toBe(avant);
    expect(existant.roofType).toBe('flat');
    expect(neuf.roofType).toBe('pitched');
  });

  it('une valeur saisie à la main prime : le jeu n’est posé qu’à la naissance du pan', () => {
    const jeu = lireJeuReglages(DOCUMENT);
    const pan = panVierge([]);
    appliquerJeuAuPan(pan, jeu);
    pan.pitchDeg = 12; // saisie à la main après la création
    // Rien ne ré-applique le jeu au pan existant : la valeur saisie reste.
    expect(pan.pitchDeg).toBe(12);
    // Et une valeur déjà posée sur un pan n'est écrasée que par une NOUVELLE création.
    const autre = panVierge([pan]);
    appliquerJeuAuPan(autre, jeu);
    expect(pan.pitchDeg).toBe(12);
    expect(autre.pitchDeg).toBe(30);
  });

  it('une valeur illisible est ignorée : le pan garde son défaut sur ce point', () => {
    const jeu = lireJeuReglages({
      jeuReglages: { libelle: 'x', valeurs: { roofType: 'dome', pitchDeg: 'raide', facingAzimuthDeg: 400, neededAuto: false } },
    });
    expect(valeursPourPan(jeu)).toEqual({ neededAuto: false });
    const pan = panVierge([]);
    appliquerJeuAuPan(pan, jeu);
    expect(pan.roofType).toBe('flat');
    expect(pan.pitchDeg).toBe(22);
    expect(pan.neededAuto).toBe(false);
  });

  it('R2-15 — toit du lead en tuiles (document `modePoseDeclare: toiture_inclinee`) : le pan neuf passe en pente, rien d’autre', () => {
    const pan = panVierge([]);
    const avant = { pitchDeg: pan.pitchDeg, facingAzimuthDeg: pan.facingAzimuthDeg, facingManual: pan.facingManual };
    const jeu = avecPoseDeclaree(null, { modePoseDeclare: 'toiture_inclinee' });
    expect(pan.roofType).toBe('flat'); // l'état d'avant : « Toit plat »
    expect(appliquerJeuAuPan(pan, jeu)).toEqual({ roofType: 'pitched' });
    expect({ pitchDeg: pan.pitchDeg, facingAzimuthDeg: pan.facingAzimuthDeg, facingManual: pan.facingManual }).toEqual(avant);
    expect(mentionJeuReglages(jeu)).toBe('Toit du lead : toiture inclinée — nouveaux pans posés en pente');
  });

  it('R2-15 — le mode de pose s’ajoute au jeu de société sans en retirer une valeur', () => {
    const jeu = avecPoseDeclaree(lireJeuReglages({ ...DOCUMENT, modePoseDeclare: 'bac_acier' }), { modePoseDeclare: 'bac_acier' });
    expect(valeursPourPan(jeu)).toEqual({ roofType: 'pitched', pitchDeg: 30, facingAzimuthDeg: 90, facingManual: true });
    expect(mentionJeuReglages(jeu)).toBe(
      'Jeu de réglages Toiture inclinée Est-Ouest appliqué aux nouveaux pans · Toit du lead : bac acier — nouveaux pans posés en pente');
  });

  it('R2-15 — document sans mode affleurant (site public, terrasse, sol, ombrière) : le jeu tel quel', () => {
    const jeu = lireJeuReglages(DOCUMENT);
    for (const document of [null, {}, { modePoseDeclare: 'sol' }, { modePoseDeclare: 'ombriere' }, { modePoseDeclare: '' }]) {
      expect(avecPoseDeclaree(jeu, document)).toBe(jeu);
      expect(avecPoseDeclaree(null, document)).toBeNull();
    }
  });

  it('sans jeu : le pan reste celui d’aujourd’hui, octet pour octet', () => {
    const pan = panVierge([]);
    const avant = JSON.stringify(pan);
    expect(appliquerJeuAuPan(pan, null)).toEqual({});
    expect(JSON.stringify(pan)).toBe(avant);
  });
});

describe('ACAL308 — parité avec le serveur et câblage', () => {
  it('CLES_JEU = CLES_DE_ZONE de services/gabarits.py (aucune seconde définition d’un jeu)', () => {
    const source = readFileSync(
      resolve(process.cwd(), '../../backend/django_core/apps/calepinage/services/gabarits.py'), 'utf8');
    const bloc = /CLES_DE_ZONE\s*=\s*\(([^)]*)\)/.exec(source)?.[1] ?? '';
    const serveur = [...bloc.matchAll(/'([A-Za-z]+)'/g)].map((m) => m[1]);
    expect([...CLES_JEU]).toEqual(serveur);
  });

  it('R2-15 — MODES_POSE_AFFLEURANTS = traduction.MODES_POSE_AFFLEURANTS (le mode que le serveur pave en pente)', () => {
    const source = readFileSync(
      resolve(process.cwd(), '../../backend/django_core/apps/calepinage/services/traduction.py'), 'utf8');
    const bloc = /MODES_POSE_AFFLEURANTS\s*=\s*\(([^)]*)\)/.exec(source)?.[1] ?? '';
    expect([...MODES_POSE_AFFLEURANTS]).toEqual([...bloc.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]));
  });

  it('R2-15 — les deux lectures du jeu (pan vierge, pan ajouté) portent le mode de pose du document', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/scripts/roof-tool-pro11.ts'), 'utf8');
    expect(source.split('avecPoseDeclaree(lireJeuReglages(ctx.documentRelu), ctx.documentRelu)')).toHaveLength(3);
  });

  it('addArea applique le jeu au pan NEUF (garde de câblage)', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/scripts/roof-tool-pro11.ts'), 'utf8');
    const debut = source.indexOf('function addArea()');
    const corps = source.slice(debut, source.indexOf('function poserValeursJeuVives', debut));
    expect(corps).toContain('appliquerJeuAuPan(fresh, jeu)');
    expect(corps).toContain('poserValeursJeuVives(posees)');
  });
});

describe('ACAL554 — appliquer les réglages d’un pan à d’autres pans', () => {
  const pan = (id: string, o: Record<string, unknown> = {}) =>
    ({ ...panVierge([], [[0, 0], [0.0001, 0], [0.0001, 0.0001]]), id, label: `Pan ${id}`, ...o }) as ReturnType<typeof panVierge>;
  it('copie moduleId et CLES_JEU sauf neededAuto, garde la géométrie, efface la pose, liste les pans réglés à la main', () => {
    const a = pan('A', { moduleId: 'M550', roofType: 'flat', pitchDeg: 0, facingAzimuthDeg: 200, facingManual: true, neededAuto: false });
    const b = pan('B', { roofType: 'pitched', pitchDeg: 22, facingAzimuthDeg: 90, neededAuto: true, result: { panels: 3 }, renderPlan: {} });
    const c = pan('C', { roofType: 'pitched', pitchDeg: 30, moduleId: 'AUTRE', label: 'Pan C' });
    const sommetsB = b.vertices;
    expect(pansReglesAMain([b, c]).map((x) => x.id)).toEqual(['C']);
    const ecrases = appliquerReglagesAuxPans(a, [b, c]);
    expect(ecrases.map((x) => x.id)).toEqual(['C']);
    for (const x of [b, c]) {
      expect(x.moduleId).toBe('M550');
      expect(x.facingAzimuthDeg).toBe(200);
      expect(x.facingManual).toBe(true);
      expect(x.roofType).toBe('flat'); // ACAL554 — le type de toit de la source est copié (départ « A en toit plat »)
      expect(x.pitchDeg).toBe(0); // et la pente avec lui
      expect(x.result).toBeNull();
      expect(x.renderPlan).toBeNull();
    }
    expect(b.neededAuto).toBe(true); // le besoin du pan cible lui est propre
    expect(b.vertices).toBe(sommetsB);
    expect(b.label).toBe('Pan B'); // le libellé n'est pas un réglage
  });
  it('une source sans module remet la cible au module par défaut', () => {
    const b = pan('B', { moduleId: 'X' });
    appliquerReglagesAuxPans(pan('A'), [b]);
    expect(b.moduleId).toBeUndefined();
  });
  it('ACAL2088 — un pan « existant » ne reçoit aucun réglage : module, type de toit, pente, face, pose et résultat intacts', () => {
    const a = pan('A', { moduleId: 'M550', roofType: 'flat', pitchDeg: 0, facingAzimuthDeg: 200, facingManual: true });
    const pose = { panels: 8 };
    const b = pan('B', { existant: true, moduleId: 'ANCIEN', roofType: 'pitched', pitchDeg: 22, facingAzimuthDeg: 90, result: pose, renderPlan: {} });
    const avant = structuredClone(b);
    const c = pan('C', { roofType: 'pitched', pitchDeg: 30 });
    expect(appliquerReglagesAuxPans(a, [b, c])).toEqual([]); // jamais compté parmi les pans écrasés
    expect(b).toEqual(avant);
    expect(c.moduleId).toBe('M550');
  });
});

// ACAL2088 (contre ACAL574) — la boîte ne propose pas un pan « existant ».
describe('ACAL2088 — la boîte « Appliquer ces réglages à… » et le pan existant', () => {
  it('case désactivée avec le motif unique ; hors des cibles, du compte et des « Déjà réglés à la main »', () => {
    const areas = [
      panDeTest('area-1', { label: 'Zone 1' }),
      panDeTest('area-2', { label: 'Zone 2', existant: true, moduleId: 'ANCIEN' }),
      panDeTest('area-3', { label: 'Zone 3' }),
    ];
    const { boite: ouverte, fermer } = ouvrirBoiteReport(areas);
    try {
      const boite = ouverte!;
      const cases = [...boite.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
      expect(cases.map((c) => [c.value, c.disabled])).toEqual([['area-2', true], ['area-3', false]]);
      expect(cases[0].parentElement!.textContent).toBe(motifPanExistant(areas[1], 1));
      for (const c of cases) c.checked = true; // même cochée de force, la case désactivée n'est pas une cible
      boite.querySelector<HTMLButtonElement>('[data-report="ok"]')!.click();
      expect(boite.querySelector('#rp9-pan-report-note')!.textContent).toBe('1 pan sera re-pavé.');
    } finally { fermer(); }
  });

  it('L94 (Q5) — module sorti du catalogue : le refus dit son nom, jamais « produit-1041 » ; sans nom, « le module de ce pan »', () => {
    const note = (modulesDuDocument: unknown[]) => {
      const { boite, fermer } = ouvrirBoiteReport([panDeTest('area-1', { label: 'Zone 1', moduleId: 'produit-1041' }), panDeTest('area-2', { label: 'Zone 2' })], undefined, { modulesDuDocument });
      try {
        boite!.querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked = true;
        boite!.querySelector<HTMLButtonElement>('[data-report="ok"]')!.click();
        return boite!.querySelector('#rp9-pan-report-note')!.textContent!;
      } finally { fermer(); }
    };
    expect(note([{ id: 'produit-1041', libelle: 'Panneau mono 550W' }])).toMatch(/^Zone 1 : Le module « Panneau mono 550W » ne figure pas dans le catalogue/);
    expect(note([])).toMatch(/^Zone 1 : Le module de ce pan ne figure pas dans le catalogue/);
  });

  it('Lot 90 — la note s’accorde : « 2 pans seront re-pavés. »', () => {
    const { boite, fermer } = ouvrirBoiteReport([panDeTest('area-1', { label: 'Zone 1' }), panDeTest('area-2', { label: 'Zone 2' }), panDeTest('area-3', { label: 'Zone 3' })]);
    try {
      for (const c of boite!.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')) c.checked = true;
      boite!.querySelector<HTMLButtonElement>('[data-report="ok"]')!.click();
      expect(boite!.querySelector('#rp9-pan-report-note')!.textContent).toBe('2 pans seront re-pavés.');
    } finally { fermer(); }
  });
});

// N1 (ACAL2088, fiche L93F-1) — un pan cible déjà OUVERT porte sa pose enregistrée : gardée au report, « Voir » la reposait telle quelle
// (rangées au pas de l'ancien module et de l'ancienne pente), sous un message qui dit « re-pavés ».
describe('ACAL554 (N1) — le report re-pave aussi un pan déjà ouvert', () => {
  it('trois pans, B ouvert avant, C jamais : tous deux au pas de A ; annuler rend l’état d’avant aux deux', async () => {
    const { JSDOM } = await import('jsdom');
    const { createZones } = await import('./zones');
    const { createLayoutEditor } = await import('./layoutEditor');
    const { createOptimizer } = await import('./optimizer');
    const { carteEditeurFactice, depsEditeur, rectRing } = await import('./harnaisAtelier');
    const { montagePlat } = await import('./montageOptimiseur.testutil');
    const fen = new JSDOM('<!doctype html><body><ul id="l"><button data-area-report="z1"></button></ul><div id="w"></div></body>').window;
    const g = globalThis as unknown as Record<string, unknown>;
    const avant = { document: g.document, window: g.window, Event: g.Event };
    Object.assign(g, { document: fen.document, window: fen, Event: fen.Event });
    try {
      const { ctx, deps } = montagePlat(rectRing(10, 7), { chiffrage: null, rendementPvgis: null }, 0);
      const areas = ctx.areas as ReturnType<typeof panDeTest>[];
      for (const id of ['z2', 'z3']) areas.push(panDeTest(id, { vertices: rectRing(10, 7), roofType: 'flat' } as never));
      Object.assign(ctx, { activeArea: () => ctx.areas.find((a) => a.id === ctx.activeAreaId), layoutMode: false, layoutSel: null, pitchDeg: 0, facingAzimuthDeg: 180, facingManual: false,
        dom: { areasListEl: fen.document.getElementById('l'), areasWindowEl: fen.document.getElementById('w') } });
      const opt = createOptimizer(ctx, deps);
      const editeur = createLayoutEditor(ctx, depsEditeur(carteEditeurFactice(fen.document.createElement('div'))));
      const poses: Record<string, number[]> = {};
      const rangees = () => [...new Set([...ctx.layoutState!.occupied].map((i) => Math.round(ctx.layoutState!.cells[i].cy * 100) / 100))].sort((a, b) => a - b);
      // « Voir » (roof-tool-pro11.ts::selectArea puis loadArea) : re-pave le pan, puis rejoue sa pose enregistrée s'il en a une.
      const voir = (id: string) => {
        ctx.activeAreaId = id;
        opt.liveResolveFlat();
        editeur.ensureLayoutState();
        editeur.rejouerPoseEnregistree(ctx.areas.find((a) => a.id === id)!.geometrieEnregistree);
        poses[id] = rangees();
      };
      voir('z1');
      const deuxRangees = ctx.layoutState!.cells.slice(0, 1).map((c) => ({ cx: c.cx, cy: c.cy }));
      ctx.areas[1].geometrieEnregistree = { panels: deuxRangees, count: 1, kwc: 0.71, mode: 'lattice' } as never; // B, quitté après « Voir »
      voir('z2');
      expect(poses.z2).toHaveLength(1);
      expect(poses.z1.length).toBeGreaterThan(1);
      voir('z1');
      ctx.pansVus = { z3: { empreinte: null, intact: true } }; // C : pan sans pose au document, seulement proposé
      createZones(ctx, { redrawTrace: () => {}, redrawObstacles: () => {}, recalc: () => {}, setStatus: () => {}, selectArea: voir } as never);
      fen.document.querySelector('button')!.dispatchEvent(new fen.MouseEvent('click', { bubbles: true }));
      const boite = fen.document.getElementById('rp9-pan-report')!;
      for (const c of boite.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')) c.checked = true;
      const ok = boite.querySelector<HTMLButtonElement>('[data-report="ok"]')!;
      ok.click();
      ok.click();
      expect(poses.z2).toEqual(poses.z1);
      expect(poses.z3).toEqual(poses.z1);
      expect(ctx.pansVus).toEqual({}); // un pan re-pavé par ce geste est posé, compté et enregistré, jamais une simple proposition
      expect(editeur.undo()).toBe(true);
      expect(ctx.areas.map((a) => a.geometrieEnregistree?.panels?.length ?? null)).toEqual([null, 1, null]);
    } finally { Object.assign(g, avant); }
  });
});
