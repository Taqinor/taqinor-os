// @vitest-environment jsdom
// CALX91 — GESTES SUR LES SOMMETS D'UN CONTOUR FERMÉ. La géométrie (projeté orthogonal,
// refus de suppression) est prouvée dans `snap.test.ts` ; ce fichier couvre la DÉCISION que
// `obstaclesUi.ts` prend avant d'agir : Alt maintenue = suppression et JAMAIS un glissé, et
// aucun geste sommet hors des gardes déjà en place (contour fermé, hors mode obstacle /
// disposition) — donc le comportement d'aujourd'hui tant qu'Alt n'est pas maintenue.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom'; // ACAL2143
import { createScene3d } from './scene3d'; // ACAL2143
import { DEG2M, DEG2RAD } from './constants'; // ACAL2143
import {
  createObstaclesUi, // ACAL1406
  gesteSommet,
  deplacementSommetAdmis, // ACAL77
  MOTIF_SOMMET_CROISE, // ACAL77
  obstacleHorsDesPans, // T4-U1-024
  MOTIF_OBSTACLE_HORS_PAN, // lane 50-i — la phrase dite à la pose hors du toit
  gestesObstacle, // Lot 15
} from './obstaclesUi';
import { createClavier } from './clavier'; // Lot 15
import * as THREE from 'three'; // obstacle 3D
import { boiteObstacle, cotesObstaclesSelonVue, coteBoite, COTE_BOITE_HAUTEUR_PX, NOM_DALLE, poserCotesBoites, selonLaVue } from './obstacle3d'; // obstacle 3D ; ACAL2069 (dalles nommées) ; ACAL2143 ; Lot 52
import { coinsCoteBoite, ECART_ETIQUETTES_PX, NOM_COTE_BOITE } from './etiquettesEcran'; // Lot 52
import { featureFilter, type FilterSpecification } from '@maplibre/maplibre-gl-style-spec'; // ACAL2143 — le filtre réel de la couche, évalué
import { metresParPixel } from './snap'; // Lot 51 — l'échelle de l'écran de la carte
import {
  newEnvironmentObject,
  newLigneEnvironment, // ACAL1406
  withEnvHeight,
  withPoleDiameter,
  withCrownDiameter,
  withEpaisseurLigne,
} from './environment';
import { appliquerHydratationAuCtx } from './hydratation'; // ACAL1406
import { type Ctx } from './context'; // ACAL1406
import {
  aireObstacleM2,
  aireRetireeM2,
  anneauObstacle,
  champsFormeObstacle,
  poserDegagementsSociete,
  clearanceForType,
  degagementObstacle,
  lireGabaritsObstacle,
  lireGabaritsZone, // ACAL1433
  motifContourObstacle,
  motifRayonObstacle,
  obstacleCercle,
  obstacleDepuisGabarit,
  obstaclePolygone,
  obstructionClearancesFor,
  type GabaritObstacle,
  type ObstacleEtendu,
} from './types';
import { bandesDepuisGabarit } from './bandeGabarit'; // ACAL1432
import {
  aireAlleeM2,
  alleeCirculation,
  couloirDepuisAxe,
  deplacerAllee,
  deserializeExclusionZones,
  empriseModuleENU,
  exclusionObstructionRings,
  exclusionZoneFromDrag,
  largeurAlleeDepuisReglages,
  poserMotifAvecLien,
  modulesSurAllee,
  motifLargeurAllee,
  serializeExclusionZones,
  type ModulePose,
} from './zones';
import { obstacleRing } from '../../lib/obstacles';
import { viderObstaclesAnnulable, LIBELLE_EFFACER_OBSTACLES_DU_PAN, questionEffacer, demanderEffacer } from './bandeauAnnuler'; // ACAL413
import { type LngLat } from '../../lib/roof';
import { lignesObjetsSite, monterObjetsSite, ouvrirObjet } from './objetsSite'; // ACAL533, ACAL1409
import { obstacleDansLePan, positionDeCopie, obstaclesSurLeToit, pansDuToit, obstaclesDuPan } from './obstacleHorsToit'; // ACAL2143 ; D-ACAL-317
import { matriceOmbrageDesSources } from './shadingUi'; // ACAL2143
import { fakeMaps, loadTool, setBill, setupDom, squareCorners, type FakeMap } from '../../../tests/estimatorRuntimePro11.harnais'; // lot 65
import { createRoofTypeSelect } from '../../lib/roofTypeSelect'; // lot 65
import { TEINTES_PRESENTATION } from './jeuPresentation'; // ACAL1839
import { poserPresentation } from './presentationCarte'; // ACAL1839
import { serializeLayout } from './prefill'; // lot 65

// Lot 65 — l'OUTIL monté (`initRoofToolPro8`, carte factice) : le `ctx` est pris à la construction de la scène (passe-plat).
const outilMonte: { ctx: Ctx | null; plan?: boolean } = { ctx: null };
vi.mock('./scene3d', async (orig) => {
  const reel = await orig<typeof import('./scene3d')>();
  return { ...reel, createScene3d: (ctx: Ctx, ...r: unknown[]) => {
    outilMonte.ctx = ctx;
    const scene = (reel.createScene3d as (...a: unknown[]) => ReturnType<typeof reel.createScene3d>)(ctx, ...r);
    if (!outilMonte.plan) return scene;
    // Sans WebGL, `renderScene` sort avant de retenir le plan gagnant : on le retient comme lui (scene3d.ts, W69), pour une vraie pose.
    return { ...scene, renderScene: (...a: Parameters<typeof scene.renderScene>) => {
      const [pack, grid, tiltDeg, family, maxCount, flush, occupe] = a;
      if (!occupe) Object.assign(ctx, { layoutPlan: { pack, grid, tiltDeg, family, flush: !!flush }, layoutOptimalCount: Math.max(0, Math.min(grid.panels.length, Math.round(maxCount))), layoutState: null, layoutSel: null });
      return scene.renderScene(...a);
    } };
  } };
});

const ETAT = {
  sommet: 2 as number | null,
  altEnfoncee: false,
  ferme: true,
  modeObstacle: false,
  modeDisposition: false,
};

describe('CALX91 — gesteSommet : Alt maintenue supprime, jamais ne glisse', () => {
  it('sans Alt, un appui sur un sommet reste le GLISSÉ d’aujourd’hui', () => {
    expect(gesteSommet({ ...ETAT })).toBe('deplacer');
  });

  it('avec Alt, le même appui devient une SUPPRESSION', () => {
    expect(gesteSommet({ ...ETAT, altEnfoncee: true })).toBe('supprimer');
  });

  it('le sommet 0 est un sommet comme un autre (aucun index falsy oublié)', () => {
    expect(gesteSommet({ ...ETAT, sommet: 0 })).toBe('deplacer');
    expect(gesteSommet({ ...ETAT, sommet: 0, altEnfoncee: true })).toBe('supprimer');
  });
});

describe('CALX91 — gesteSommet : les gardes W92 restent intactes', () => {
  it('aucun geste hors d’un sommet', () => {
    expect(gesteSommet({ ...ETAT, sommet: null })).toBe('aucun');
    expect(gesteSommet({ ...ETAT, sommet: null, altEnfoncee: true })).toBe('aucun');
  });

  it('aucun geste tant que le contour n’est pas fermé', () => {
    expect(gesteSommet({ ...ETAT, ferme: false })).toBe('aucun');
    expect(gesteSommet({ ...ETAT, ferme: false, altEnfoncee: true })).toBe('aucun');
  });

  it('aucun geste en mode obstacle ni en mode disposition', () => {
    expect(gesteSommet({ ...ETAT, modeObstacle: true })).toBe('aucun');
    expect(gesteSommet({ ...ETAT, modeObstacle: true, altEnfoncee: true })).toBe('aucun');
    expect(gesteSommet({ ...ETAT, modeDisposition: true })).toBe('aucun');
    expect(gesteSommet({ ...ETAT, modeDisposition: true, altEnfoncee: true })).toBe('aucun');
  });
});

// ————————————————————————————————————————————————————————————————————————
// CALX103 — TRACER UN OBSTACLE POLYGONAL · CALX104 — CERCLE ET GABARITS
// CALX403 — TRACER UNE ALLÉE DE CIRCULATION
//
// Repère de travail : un point de référence au Maroc, et deux conversions mètres ⇆ lng/lat
// à sa latitude — celles de la géométrie testée. Toutes les cotes des tests sont donc des
// mètres LISIBLES (une souche en L de 4 m × 4 m dont on a retiré un carré de 2 m, une allée
// de 1 m sur 10 m), et les aires attendues se vérifient à la main.
// ————————————————————————————————————————————————————————————————————————

const REF: LngLat = [-7.6, 33.5];
const TEST_DEG2M = (Math.PI / 180) * 6378137;
const TEST_COS_LAT = Math.cos((33.5 * Math.PI) / 180);
/** Point à `estM` mètres à l'est et `nordM` mètres au nord de la référence. */
const pt = (estM: number, nordM: number): LngLat => [
  REF[0] + estM / (TEST_DEG2M * TEST_COS_LAT),
  REF[1] + nordM / TEST_DEG2M,
];

/** Souche en L : un carré de 4 m × 4 m amputé du carré de 2 m de son coin nord-est.
 *  Aire 12 m², périmètre 16 m — sa boîte englobante, elle, fait 16 m². */
const CONTOUR_EN_L: LngLat[] = [pt(0, 0), pt(4, 0), pt(4, 2), pt(2, 2), pt(2, 4), pt(0, 4)];

describe('CALX103 — un obstacle polygonal se trace, et sa forme RÉELLE fait foi', () => {
  it('le contour tracé devient la forme de l’obstacle, la boîte restant le repli explicite', () => {
    const verdict = obstaclePolygone('obs-1', CONTOUR_EN_L);
    expect(verdict.ok).toBe(true);
    if (!verdict.ok) return;
    expect(verdict.obstacle.forme).toBe('polygone');
    expect(verdict.obstacle.contour).toHaveLength(6);
    // Repli explicite : la boîte englobante du L, soit 4 m × 4 m.
    expect(verdict.obstacle.lengthM).toBeCloseTo(4, 2);
    expect(verdict.obstacle.widthM).toBeCloseTo(4, 2);
    // L'anneau dessiné est le contour lui-même, pas sa boîte.
    expect(anneauObstacle(verdict.obstacle)).toHaveLength(6);
  });

  it('l’aire RETIRÉE suit le polygone dilaté du dégagement, PAS son rectangle englobant', () => {
    const verdict = obstaclePolygone('obs-1', CONTOUR_EN_L);
    expect(verdict.ok).toBe(true);
    if (!verdict.ok) return;
    const polygone = verdict.obstacle;
    // Le MÊME obstacle réduit à sa boîte englobante (ce que l'atelier faisait hier).
    const boite: ObstacleEtendu = {
      id: 'obs-boite',
      centerLng: polygone.centerLng,
      centerLat: polygone.centerLat,
      lengthM: 4,
      widthM: 4,
    };
    const d = degagementObstacle(polygone); // aucun type saisi ⇒ dégagement de base
    expect(aireObstacleM2(polygone)).toBeCloseTo(12, 1);
    expect(aireObstacleM2(boite)).toBeCloseTo(16, 1);
    // Steiner sur la forme réelle : 12 + 16·d + π·d².
    expect(aireRetireeM2(polygone)).toBeCloseTo(12 + 16 * d + Math.PI * d * d, 1);
    // …et l'encoche de 4 m² n'est PAS retirée du posable, contrairement à la boîte.
    expect(aireRetireeM2(boite) - aireRetireeM2(polygone)).toBeCloseTo(4, 1);
    expect(aireRetireeM2(polygone)).toBeLessThan(aireRetireeM2(boite));
  });

  it('un polygone CROISÉ est refusé, et le motif nomme le croisement', () => {
    const noeudPapillon: LngLat[] = [pt(0, 0), pt(4, 4), pt(4, 0), pt(0, 4)];
    const verdict = obstaclePolygone('obs-1', noeudPapillon);
    expect(verdict.ok).toBe(false);
    if (verdict.ok) return;
    expect(verdict.motif).toContain('se croise');
    expect(motifContourObstacle(noeudPapillon)).toContain('se croise');
  });

  it('moins de trois points est refusé en le disant', () => {
    const verdict = obstaclePolygone('obs-1', [pt(0, 0), pt(4, 0)]);
    expect(verdict.ok).toBe(false);
    if (verdict.ok) return;
    expect(verdict.motif).toContain('au moins trois points');
  });

  it('un obstacle SANS forme reste le rectangle d’aujourd’hui, à l’identique', () => {
    const rect = { id: 'obs-1', centerLng: REF[0], centerLat: REF[1], lengthM: 2, widthM: 3 };
    expect(anneauObstacle(rect)).toEqual(obstacleRing(rect));
    expect(champsFormeObstacle(rect)).toEqual({}); // rien d'additif n'est émis
    expect(degagementObstacle(rect)).toBe(clearanceForType(undefined));
  });

  it('la forme VOYAGE par le document (aller-retour de `champsFormeObstacle`)', () => {
    const verdict = obstaclePolygone('obs-1', CONTOUR_EN_L);
    if (!verdict.ok) throw new Error('polygone refusé');
    const emis = champsFormeObstacle(verdict.obstacle);
    expect(emis.forme).toBe('polygone');
    expect(emis.contour).toHaveLength(6);
    // Relu tel quel depuis le document (JSON pur) : identique.
    expect(champsFormeObstacle(JSON.parse(JSON.stringify(emis)))).toEqual(emis);
  });
});

describe('CALX104 — un obstacle circulaire, au rayon SAISI', () => {
  it('sans rayon saisi, la pose est refusée en nommant le champ', () => {
    const verdict = obstacleCercle('obs-1', REF, Number.NaN);
    expect(verdict.ok).toBe(false);
    if (verdict.ok) return;
    expect(verdict.motif).toContain('rayon');
    expect(motifRayonObstacle(0)).toContain('rayon');
  });

  it('avec son rayon, le disque est la forme réelle et la boîte reste son repli', () => {
    const verdict = obstacleCercle('obs-1', REF, 1.5, { type: 'cheminee' });
    expect(verdict.ok).toBe(true);
    if (!verdict.ok) return;
    expect(verdict.obstacle.forme).toBe('cercle');
    expect(verdict.obstacle.rayonM).toBe(1.5);
    expect(verdict.obstacle.lengthM).toBe(3); // carré circonscrit, 2 r
    expect(verdict.obstacle.widthM).toBe(3);
    expect(aireObstacleM2(verdict.obstacle)).toBeCloseTo(Math.PI * 1.5 * 1.5, 6);
    const d = degagementObstacle(verdict.obstacle); // cheminée : 0,50 m (PV61)
    expect(aireRetireeM2(verdict.obstacle)).toBeCloseTo(Math.PI * (1.5 + d) ** 2, 6);
  });
});

// Les réglages société utilisés par CALX104 et CALX403 — AUCUNE de ces valeurs ne vient du
// dépôt : ce sont des saisies de société, écrites ici pour le test.
const ZONES_TYPES = {
  souche: {
    libelle: 'Souche de cheminée',
    type: 'cheminee',
    longueur_m: 0.8,
    largeur_m: 0.8,
    hauteur_m: 1.2,
    retrait_m: 0.9,
    source: 'Consigne de pose de la société',
  },
  vmc_ronde: { libelle: 'VMC ronde', type: 'ventilation', rayon_m: 0.25 },
  edicule_a_mesurer: { libelle: 'Édicule à mesurer', type: 'edicule' },
};

describe('CALX104 — les gabarits d’obstacle viennent des réglages, jamais du dépôt', () => {
  it('réglages vides ⇒ AUCUN gabarit proposé (état vide, pas de cheminée « standard »)', () => {
    expect(lireGabaritsObstacle(undefined).gabarits).toEqual([]);
    expect(lireGabaritsObstacle({}).gabarits).toEqual([]);
    expect(lireGabaritsObstacle(null).refuses).toEqual([]);
  });

  it('un gabarit sans cote n’est PAS proposé, et le motif nomme les champs manquants', () => {
    const { gabarits, refuses } = lireGabaritsObstacle(ZONES_TYPES);
    expect(gabarits.map((g) => g.cle).sort()).toEqual(['souche', 'vmc_ronde']);
    expect(refuses).toHaveLength(1);
    expect(refuses[0].cle).toBe('edicule_a_mesurer');
    expect(refuses[0].motif).toContain('la longueur et la largeur');
    expect(refuses[0].motif).not.toMatch(/_m/); // ACAL1433 — aucun nom de clé interne à l'écran
  });

  it('ACAL1433 — gabarit de zone absent des refus d’obstacle ; motifs sans `longueur_m`', () => {
    const section = {
      ...ZONES_TYPES,
      bande_nord: { libelle: 'Bande coupe-feu', genre: 'bande', nature: 'INTERDITE', largeur_m: 1.2, source: 'Règle SDIS' },
      bande_sans_cote: { libelle: 'Bande sans cote', genre: 'bande', nature: 'INTERDITE' },
      rond: { libelle: 'Rond', forme: 'cercle' },
      contour: { libelle: 'Contour', forme: 'polygone', sommets: [[0, 0], [1, 0]] },
      long_seul: { libelle: 'Long seul', longueur_m: 2 },
    };
    const { gabarits, refuses } = lireGabaritsObstacle(section);
    expect(gabarits.map((g) => g.cle)).not.toContain('bande_nord');
    expect(refuses.map((r) => r.cle)).not.toContain('bande_nord');
    expect(refuses.map((r) => r.cle)).not.toContain('bande_sans_cote');
    for (const r of refuses) expect(r.motif).not.toMatch(/_m|\(sommets\)/);
    expect(refuses.find((r) => r.cle === 'long_seul')?.motif).toContain('la largeur n’est pas saisie');
    expect(lireGabaritsZone(section).gabarits.map((g) => g.cle)).toEqual(['bande_nord']);
  });

  it('ACAL1432 — gabarit bande nord 1,2 m : sommets au nord du pan, largeur 1,2 m', () => {
    const section = { bande_nord: { libelle: 'Bande coupe-feu', genre: 'bande', nature: 'INTERDITE', largeur_m: 1.2, cote: 'nord', source: 'Règle SDIS' } };
    const g = lireGabaritsZone(section).gabarits[0];
    expect(g).toMatchObject({ genre: 'bande', largeurM: 1.2, cote: 'nord' });
    const lat0 = 33.5;
    const dLat = (m: number) => m / 111319.49;
    const dLng = (m: number) => m / (111319.49 * Math.cos((lat0 * Math.PI) / 180));
    const pan: [number, number][] = [[-7.6, lat0], [-7.6 + dLng(10), lat0], [-7.6 + dLng(10), lat0 + dLat(6)], [-7.6, lat0 + dLat(6)]];
    for (const contour of [pan, [...pan].reverse()]) { // l'orientation des sommets n'y change rien
      const v = bandesDepuisGabarit(contour, g);
      if (!v.ok) throw new Error(v.motif);
      expect(v.bandes).toHaveLength(1);
      const lats = v.bandes[0].map((p) => p[1]);
      expect(Math.max(...lats)).toBeCloseTo(lat0 + dLat(6), 9); // le bord nord du pan
      expect(Math.min(...lats)).toBeCloseTo(lat0 + dLat(6 - 1.2), 9); // 1,2 m plus au sud
      const lngs = v.bandes[0].map((p) => p[0]);
      expect(Math.max(...lngs) - Math.min(...lngs)).toBeCloseTo(dLng(10), 9);
    }
  });

  it('ACAL1432 — sans côté ou sans largeur saisis, le geste dit ce qui manque ; périmètre : une bande par arête', () => {
    const pan: [number, number][] = [[-7.6, 33.5], [-7.5999, 33.5], [-7.5999, 33.5001], [-7.6, 33.5001]];
    const base = { cle: 'b', libelle: 'Bande', nature: 'INTERDITE' as const, retraitM: 0, source: 's', genre: 'bande' as const };
    const sansLargeur = bandesDepuisGabarit(pan, { ...base, cote: 'nord' });
    expect(!sansLargeur.ok && sansLargeur.motif).toContain('largeur');
    const sansCote = bandesDepuisGabarit(pan, { ...base, largeurM: 1.2 });
    expect(!sansCote.ok && sansCote.motif).toContain('côté');
    const tour = bandesDepuisGabarit(pan, { ...base, largeurM: 0.5, cote: 'perimetre' });
    expect(tour.ok && tour.bandes).toHaveLength(4);
  });

  // ACAL1432 / ACAL1433 — l'écran réel : le geste « Poser une zone depuis ce gabarit » et les deux listes de gabarits.
  function monterGabarits(reglagesAtelier: unknown, pan: [number, number][]) {
    document.body.innerHTML = '<div><button id="rp9-obstacle"></button></div>'
      + '<select id="rp9-zone-gabarit"></select><button id="rp9-zone-gabarit-poser"></button><span id="rp9-zone-gabarit-vide"></span><ul id="rp9-zone-list"></ul>';
    const ctx = { obstacles: [], selectedObsId: null, obstacleMode: false, environment: [], activeAreaId: 'a1', areas: [{ id: 'a1', label: 'Pan 1', obstacles: [] }], closed: true, vertices: pan, opts: { reglagesAtelier } } as unknown as Ctx;
    const map = { getSource: () => undefined, getLayer: () => undefined, getCanvas: () => ({ style: {} }), on: () => {}, dragPan: { enable() {}, disable() {} }, queryRenderedFeatures: () => [] } as never;
    const statuts: string[] = [];
    createObstaclesUi(ctx, { map, recalc: () => {}, setStatus: (m: string) => statuts.push(m), redrawTrace: () => {} });
    return { ctx, statuts };
  }
  const PAN_1932: [number, number][] = [[-7.6, 33.5], [-7.5999, 33.5], [-7.5999, 33.5001], [-7.6, 33.5001]];

  it('ACAL1432 — le clic « Poser une zone depuis ce gabarit » pose la bande nord sans glissé ; sans côté, le geste dit ce qui manque', () => {
    const bande = { libelle: 'Bande coupe-feu', genre: 'bande', nature: 'INTERDITE', largeur_m: 1.2, cote: 'nord', source: 'Règle SDIS' };
    const { ctx, statuts } = monterGabarits({ zones_types: { bande_nord: bande } }, PAN_1932);
    (document.getElementById('rp9-zone-gabarit-poser') as HTMLButtonElement).click();
    expect(statuts.at(-1)).toBe('Zone « Bande coupe-feu » posée (Règle SDIS).');
    expect(ctx.exclusionZones).toHaveLength(1);
    const lats = ctx.exclusionZones![0].vertices.map((p) => p[1]);
    expect(Math.max(...lats)).toBeCloseTo(33.5001, 9); // le bord nord du pan
    expect(ctx.obstacleMode).toBe(false); // aucun rectangle à glisser
    const sansCote = monterGabarits({ zones_types: { bande_nord: { ...bande, cote: undefined } } }, PAN_1932);
    (document.getElementById('rp9-zone-gabarit-poser') as HTMLButtonElement).click();
    expect(sansCote.statuts.at(-1)).toContain('côté');
    expect(sansCote.ctx.exclusionZones ?? []).toHaveLength(0);
  });

  it('ACAL1433 — « Gabarit de votre société » ne liste que la souche ; la bande n\'apparaît que sous « Gabarit réglementaire »', () => {
    const zones_types = {
      souche: { libelle: 'Souche', type: 'cheminee', longueur_m: 0.9, largeur_m: 0.6 },
      bande_nord: { libelle: 'Bande coupe-feu', genre: 'bande', nature: 'INTERDITE', largeur_m: 1.2, cote: 'nord', source: 'Règle SDIS' },
    };
    monterGabarits({ zones_types }, PAN_1932);
    const options = (id: string) => Array.from(document.querySelectorAll(`#${id} option`)).map((o) => o.textContent ?? '');
    expect(options('rp9-obs-gabarit')).toHaveLength(1);
    expect(options('rp9-obs-gabarit')[0]).toContain('Souche');
    expect(options('rp9-obs-gabarit').join(' ')).not.toContain('Bande');
    expect(options('rp9-zone-gabarit')).toEqual(['Bande coupe-feu — Règle SDIS']);
    expect(document.getElementById('rp9-obs-gabarit-vide')?.textContent ?? '').not.toMatch(/longueur_m|largeur_m/);
  });

  it('poser un gabarit donne un obstacle AUX COTES DU GABARIT', () => {
    const { gabarits } = lireGabaritsObstacle(ZONES_TYPES);
    const souche = gabarits.find((g) => g.cle === 'souche') as GabaritObstacle;
    const verdict = obstacleDepuisGabarit('obs-7', souche, REF);
    expect(verdict.ok).toBe(true);
    if (!verdict.ok) return;
    expect(verdict.obstacle.lengthM).toBeCloseTo(0.8, 6);
    expect(verdict.obstacle.widthM).toBeCloseTo(0.8, 6);
    expect(verdict.obstacle.heightM).toBe(1.2);
    expect(verdict.obstacle.type).toBe('cheminee');
    // Un gabarit circulaire pose un DISQUE au rayon saisi.
    const vmc = gabarits.find((g) => g.cle === 'vmc_ronde') as GabaritObstacle;
    const rond = obstacleDepuisGabarit('obs-8', vmc, REF);
    expect(rond.ok).toBe(true);
    if (!rond.ok) return;
    expect(rond.obstacle.forme).toBe('cercle');
    expect(rond.obstacle.rayonM).toBe(0.25);
  });

  it('le dégagement PROPRE d’un gabarit prime sur celui de son type, avec sa source', () => {
    const { gabarits } = lireGabaritsObstacle(ZONES_TYPES);
    const souche = gabarits.find((g) => g.cle === 'souche') as GabaritObstacle;
    const verdict = obstacleDepuisGabarit('obs-7', souche, REF);
    if (!verdict.ok) throw new Error('gabarit refusé');
    // Le type « cheminee » vaut 0,50 m (PV61) ; le gabarit, lui, porte 0,90 m.
    expect(clearanceForType('cheminee')).toBe(0.5);
    expect(degagementObstacle(verdict.obstacle)).toBe(0.9);
    expect(obstructionClearancesFor([verdict.obstacle])).toEqual([0.9]);
    expect(verdict.obstacle.sourceDegagement).toBe('Consigne de pose de la société');
    // L'aire retirée suit CE dégagement, pas celui du type.
    expect(aireRetireeM2(verdict.obstacle)).toBeCloseTo(
      0.8 * 0.8 + 3.2 * 0.9 + Math.PI * 0.81,
      1,
    );
    // Le dégagement propre et sa source VOYAGENT par le document.
    expect(champsFormeObstacle(verdict.obstacle)).toMatchObject({
      degagementM: 0.9,
      sourceDegagement: 'Consigne de pose de la société',
    });
  });

  it('un gabarit SANS dégagement propre laisse le dégagement par type inchangé', () => {
    const { gabarits } = lireGabaritsObstacle(ZONES_TYPES);
    const vmc = gabarits.find((g) => g.cle === 'vmc_ronde') as GabaritObstacle;
    const verdict = obstacleDepuisGabarit('obs-8', vmc, REF);
    if (!verdict.ok) throw new Error('gabarit refusé');
    expect(verdict.obstacle.degagementM).toBeUndefined();
    expect(degagementObstacle(verdict.obstacle)).toBe(clearanceForType('ventilation'));
  });
});

// Réglages `degagements` d'une société : UNE largeur d'allée, saisie pour le Maroc.
const DEGAGEMENTS = {
  allees_circulation: [
    { pays: 'ma', largeur_m: 1, source: 'Consigne interne', reference: 'note du 12/09' },
  ],
};

describe('CALX403 — une allée de circulation se trace, et retire sa surface', () => {
  it('une allée de 1 m sur 10 m retire 10 m² de posable', () => {
    const verdict = alleeCirculation('zone-1', [pt(0, 0), pt(10, 0)], 1, 'ma');
    expect(verdict.ok).toBe(true);
    if (!verdict.ok) return;
    expect(verdict.zone.nature).toBe('INTERDITE'); // sa surface est retirée du posable
    expect(verdict.zone.usage).toBe('circulation');
    expect(verdict.zone.axe).toHaveLength(2);
    expect(verdict.zone.largeurM).toBe(1);
    expect(aireAlleeM2(verdict.zone)).toBeCloseTo(10, 1);
    // Elle rejoint bien les obstructions du pavage (comme toute zone INTERDITE).
    expect(exclusionObstructionRings([verdict.zone])).toHaveLength(1);
  });

  it('pays sans largeur saisie ⇒ champ vide, allée refusée, réglage manquant NOMMÉ', () => {
    const lu = largeurAlleeDepuisReglages(DEGAGEMENTS, 'fr');
    expect(lu.largeurM).toBeNull(); // le champ reste vide : rien n'est supposé
    expect(lu.motif).toContain('« fr »');
    const verdict = alleeCirculation('zone-1', [pt(0, 0), pt(10, 0)], lu.largeurM, 'fr');
    expect(verdict.ok).toBe(false);
    if (verdict.ok) return;
    expect(verdict.motif).toContain('« fr »');
    expect(motifLargeurAllee(null, 'fr')).toContain('« fr »');
  });

  it('ACAL962 — le refus d’allée ne montre aucune clé brute et nomme le pays ou dit qu’il n’est pas réglé', () => {
    const phrases = [
      motifLargeurAllee(null, 'ma'),
      motifLargeurAllee(null, null),
      largeurAlleeDepuisReglages(DEGAGEMENTS, 'fr').motif,
      largeurAlleeDepuisReglages(DEGAGEMENTS, null).motif,
    ];
    for (const p of phrases) {
      expect(p).not.toContain('degagements.');
      expect(p).not.toContain('?');
    }
    expect(phrases[0]).toBe('Allée non tracée : aucune largeur d’allée n’est réglée pour le pays « ma ». Réglez-la dans Réglages › Allées.');
    expect(phrases[1]).toBe('Allée non tracée : le pays du site n’est pas réglé. Réglez-le dans Réglages simulation › Site & imagerie.');
    expect(phrases[3]).toBe(phrases[1]);
  });

  it('ACAL1737 (revue) — la phrase d’allée porte un lien vers l’ancre #site, comme l’heure légale', () => {
    const el = document.createElement('span');
    poserMotifAvecLien(el, largeurAlleeDepuisReglages(DEGAGEMENTS, null).motif);
    const a = el.querySelector('a');
    expect(a?.getAttribute('href')).toBe('/calepinage/reglages#site');
    expect(a?.textContent).toBe('Réglages simulation › Site & imagerie');
    expect(el.textContent).toBe(largeurAlleeDepuisReglages(DEGAGEMENTS, null).motif); // le texte lu ne change pas
    const sans = document.createElement('span');
    poserMotifAvecLien(sans, largeurAlleeDepuisReglages(DEGAGEMENTS, 'ma').motif);
    expect(sans.querySelector('a')).toBeNull(); // « Réglages › Allées » : pas de lien inventé
  });

  it('un pays réglé prérremplit la largeur SAISIE et CITE sa source', () => {
    const lu = largeurAlleeDepuisReglages(DEGAGEMENTS, 'ma');
    expect(lu.largeurM).toBe(1);
    expect(lu.motif).toContain('Consigne interne');
    expect(lu.motif).toContain('note du 12/09');
  });

  it('un axe d’un seul point ne fait pas une allée', () => {
    const verdict = alleeCirculation('zone-1', [pt(0, 0)], 1, 'ma');
    expect(verdict.ok).toBe(false);
    if (verdict.ok) return;
    expect(verdict.motif).toContain('au moins deux points');
  });

  it('un glissé conserve `largeurM` au millimètre et translate l’axe ET le couloir', () => {
    const verdict = alleeCirculation('zone-1', [pt(0, 0), pt(10, 0)], 1.234, 'ma');
    if (!verdict.ok) throw new Error('allée refusée');
    const avant = verdict.zone;
    const apres = deplacerAllee(avant, 0.0005, -0.0003);
    expect(apres.largeurM).toBe(1.234); // strictement la même largeur
    expect(apres.axe?.[0][0]).toBeCloseTo((avant.axe as LngLat[])[0][0] + 0.0005, 12);
    expect(apres.axe?.[0][1]).toBeCloseTo((avant.axe as LngLat[])[0][1] - 0.0003, 12);
    expect(apres.vertices[0][0]).toBeCloseTo(avant.vertices[0][0] + 0.0005, 12);
    expect(aireAlleeM2(apres)).toBeCloseTo(aireAlleeM2(avant), 3); // même couloir
  });

  it('deux modules en travers sont COMPTÉS, et AUCUN n’est retiré', () => {
    const verdict = alleeCirculation('zone-1', [pt(0, 0), pt(10, 0)], 1, 'ma');
    if (!verdict.ok) throw new Error('allée refusée');
    // Trois modules de 1,70 m (rangée) × 1,60 m (profondeur au sol) : deux posés EN TRAVERS
    // de l'allée (ils l'enjambent sans qu'aucun coin n'y tombe), un à 6 m au nord.
    const module = (repere: string, cx: number, cy: number): ModulePose => ({
      repere,
      empriseM: empriseModuleENU({ cx, cy }, 180, 1.7, 1.6),
    });
    const modules = [module('M1', 2, 0), module('M2', 5, 0), module('M3', 2, 6)];
    const touches = modulesSurAllee(modules, verdict.zone, REF);
    expect(touches.sort()).toEqual(['M1', 'M2']);
    expect(modules).toHaveLength(3); // rien n'a été supprimé : on COMPTE, on n'efface pas
  });

  it('l’allée VOYAGE par le document : usage, axe et largeur survivent à l’aller-retour', () => {
    const verdict = alleeCirculation('zone-1', [pt(0, 0), pt(6, 0), pt(6, 5)], 1.2, 'ma');
    if (!verdict.ok) throw new Error('allée refusée');
    const emis = serializeExclusionZones([verdict.zone]);
    expect(emis[0].usage).toBe('circulation');
    expect(emis[0].axe).toHaveLength(3);
    expect(emis[0].largeurM).toBe(1.2);
    const relu = deserializeExclusionZones(JSON.parse(JSON.stringify(emis)));
    expect(relu[0].usage).toBe('circulation');
    expect(relu[0].largeurM).toBe(1.2);
    expect(relu[0].axe).toHaveLength(3);
  });

  it('une zone d’exclusion ORDINAIRE ne gagne aucune clé d’allée (comportement inchangé)', () => {
    const ordinaire = exclusionZoneFromDrag('zone-9', 'INTERDITE', pt(0, 0), pt(3, 3));
    const emis = serializeExclusionZones([ordinaire]);
    expect(emis[0].usage).toBeUndefined();
    expect(emis[0].axe).toBeUndefined();
    expect(emis[0].largeurM).toBeUndefined();
    expect(modulesSurAllee([], ordinaire, REF)).toEqual([]);
    expect(deplacerAllee(ordinaire, 0.001, 0.001)).toBe(ordinaire); // inchangée
  });

  it('le couloir garde la largeur saisie au coude (décalage sur la bissectrice)', () => {
    const couloir = couloirDepuisAxe([pt(0, 0), pt(6, 0), pt(6, 6)], 1) as LngLat[];
    expect(couloir).toHaveLength(6);
    // Deux branches de 6 m à 1 m de large, coude compris : entre 11 et 12 m².
    const zone = { id: 'z', nature: 'INTERDITE' as const, vertices: couloir, setbackM: 0 };
    expect(aireAlleeM2(zone)).toBeGreaterThan(11);
    expect(aireAlleeM2(zone)).toBeLessThan(12.1);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ACAL77 — le glissé d'un sommet de contour FERMÉ est gardé contre le croisement.
// ═══════════════════════════════════════════════════════════════════════════════
describe('ACAL77 — glisser un sommet vers un papillon', () => {
  const carre: LngLat[] = [[0, 0], [10, 0], [10, 10], [0, 10]];

  it('glisser un sommet vers un papillon → sommets inchangés et motif affiché', () => {
    // Le sommet 2 tiré au-delà du côté opposé (à l'ouest du côté 3→0) : nœud papillon.
    expect(deplacementSommetAdmis(carre, 2, [-5, 5])).toBe(false);
    // Un déplacement raisonnable reste admis.
    expect(deplacementSommetAdmis(carre, 2, [12, 11])).toBe(true);
    expect(MOTIF_SOMMET_CROISE).toMatch(/nœud papillon/);
  });
});

describe('ACAL413 — un filet pour les effacements de masse', () => {
  it('« Tout effacer » puis Annuler rend les obstacles (photo AVANT de vider)', () => {
    const obstacles = [1, 2, 3, 4, 5, 6];
    const piles: number[][] = [];
    const ctx = { obstacles: [...obstacles] as unknown[], pushWorkshopHistory: () => void piles.push([...(ctx.obstacles as number[])]) };
    expect(viderObstaclesAnnulable(ctx)).toBe(6);
    expect(ctx.obstacles).toEqual([]);
    // annuler = ré-appliquer la dernière photo : les 6 obstacles, identiques
    expect(piles.at(-1)).toEqual(obstacles);
  });
  it('lot 69 — le bouton dit qu’il ne vide que le pan actif : les obstacles d’un autre pan restent', () => {
    expect(LIBELLE_EFFACER_OBSTACLES_DU_PAN).toBe('Effacer les obstacles de ce pan');
    const autrePan = [{ id: 'b' }];
    const ctx = { obstacles: [{ id: 'a' }] as unknown[], pushWorkshopHistory: () => undefined };
    viderObstaclesAnnulable(ctx);
    expect(ctx.obstacles).toEqual([]);
    expect(autrePan).toHaveLength(1);
    // ACAL2165 — le bouton affiché porte ce libellé : l'outil l'écrit à la mise en place, quel que soit le texte de la page.
    document.body.innerHTML = '<button id="rp9-obstacle-clear">Effacer les obstacles</button>';
    const map = { getSource: () => undefined, getLayer: () => undefined, getCanvas: () => ({ style: {} }), on: () => {}, dragPan: { enable() {}, disable() {} } } as never;
    createObstaclesUi({ obstacles: [], environment: [] } as unknown as Ctx, { map, recalc: () => {}, setStatus: () => {}, redrawTrace: () => {} });
    expect(document.getElementById('rp9-obstacle-clear')!.textContent).toBe('Effacer les obstacles de ce pan');
  });
  it('sans obstacle : rien n’est photographié ni vidé', () => {
    const piles: number[] = [];
    const ctx = { obstacles: [] as unknown[], pushWorkshopHistory: () => void piles.push(1) };
    expect(viderObstaclesAnnulable(ctx)).toBe(0);
    expect(piles).toEqual([]);
  });
  it('« Effacer » nomme ce qui sera perdu, et ne demande rien sans rien à perdre', () => {
    expect(questionEffacer({ pans: 1, obstacles: 2, consommation: true, ombres: true })).toBe(
      'Effacer 1 pan, 2 obstacles, la consommation saisie et les ombres tracées ?',
    );
    expect(questionEffacer({ pans: 0, obstacles: 0, consommation: false, ombres: false })).toBeNull();
  });
  it('« Effacer » sans rien à perdre part aussitôt ; avec quelque chose, rien n’est effacé avant la réponse', () => {
    let n = 0;
    demanderEffacer(null, { pans: 0, obstacles: 0, consommation: false, ombres: false }, () => { n += 1; });
    expect(n).toBe(1);
    demanderEffacer(null, { pans: 1, obstacles: 3, consommation: false, ombres: false }, () => { n += 1; });
    expect(n).toBe(1);
  });
});

// ACAL1441 — la carte « Obstacle sélectionné » : le titre vient en tête, avant Provenance et Type.
describe('ACAL1441 — titre de la carte obstacle avant les menus', () => {
  it('les sélecteurs Provenance et Type se posent APRÈS la ligne de titre, dans l’ordre d’avant', () => {
    document.body.innerHTML = '<div><button id="rp9-obstacle"></button></div><div id="rp9-obs-edit"><div id="rp9-obs-titre"><span>Obstacle sélectionné</span></div><p id="rp9-obs-corps"></p></div>';
    const ctx = { obstacles: [], selectedObsId: null, obstacleMode: false, environment: [] } as unknown as Ctx;
    const map = { getSource: () => undefined, getLayer: () => undefined, getCanvas: () => ({ style: {} }), on: () => {}, dragPan: { enable() {}, disable() {} }, queryRenderedFeatures: () => [] } as never;
    createObstaclesUi(ctx, { map, recalc: () => {}, setStatus: () => {}, redrawTrace: () => {} });
    const enfants = Array.from(document.getElementById('rp9-obs-edit')!.children).map((e) => e.id || e.className);
    expect(enfants).toEqual(['rp9-obs-titre', 'rp9-obs-provenance-row', 'rp9-obs-type-row', 'rp9-obs-corps']);
  });
});

// Lot 15 — Échap quitte l'outil obstacle (table des raccourcis : « Sortir du mode en cours (rien n'est posé) »).
describe('Lot 15 — Échap en mode obstacle ou zone', () => {
  function monter() {
    document.body.innerHTML = '<div><button id="rp9-obstacle"></button></div>';
    const ctx = { obstacles: [], exclusionZones: [], selectedObsId: null, obstacleMode: false, environment: [], closed: true } as unknown as Ctx;
    const map = { getSource: () => undefined, getLayer: () => undefined, getCanvas: () => ({ style: {} }), on: () => {}, dragPan: { enable() {}, disable() {} }, queryRenderedFeatures: () => [] } as never;
    const ui = createObstaclesUi(ctx, { map, recalc: () => {}, setStatus: () => {}, redrawTrace: () => {} });
    const clavier = createClavier({ mode: () => (ctx.pendingZoneNature ? 'zone' : 'obstacle'), gestes: () => gestesObstacle(ui) });
    return { ctx, ui, clavier };
  }
  it('un rectangle commencé est abandonné et l’outil quitté, sans rien poser ni retirer', () => {
    const { ctx, ui, clavier } = monter();
    ctx.obstacles.push({ id: 'obs-1' } as never);
    ui.setObstacleMode(true);
    ui.beginDraw(REF, { x: 10, y: 10 } as never);
    const annonce = clavier.frappe({ key: 'Escape' });
    expect(annonce?.texte).toContain('rien n’a été posé');
    expect(ctx.obstacleMode).toBe(false);
    expect(ctx.drawing).toBe(false);
    ui.endDraw(REF, { x: 90, y: 90 } as never); // le relâché qui suit ne pose rien
    expect(ctx.obstacles.map((o) => o.id)).toEqual(['obs-1']);
  });
  it('une zone armée est désarmée ; hors outil, Échap le dit sans rien toucher', () => {
    const { ctx, ui, clavier } = monter();
    ui.beginZone('INTERDITE' as never);
    expect(clavier.frappe({ key: 'Escape' })?.texte).toContain('Outil zone quitté');
    expect(ctx.obstacleMode).toBe(false);
    expect(ctx.pendingZoneNature).toBeNull();
    expect(clavier.frappe({ key: 'Escape' })?.texte).toContain('rien à quitter');
  });
});

// ACAL1409 — le tableau « Objets du site » suit chaque pose d'obstacle et la réouverture (même pan).
describe('ACAL1409 — Objets du site à chaque pose et à la réouverture', () => {
  it('poser un obstacle puis hydrater : le bloc objets-site porte deux boutons `data-objet`', () => {
    document.body.innerHTML = '<div><button id="rp9-obstacle"></button></div>';
    const ctx = { obstacles: [], selectedObsId: null, obstacleMode: false, environment: [], activeAreaId: 'a1', areas: [{ id: 'a1', label: 'Pan 1', obstacles: [] }] } as unknown as Ctx;
    const map = { getSource: () => undefined, getLayer: () => undefined, getCanvas: () => ({ style: {} }), on: () => {}, dragPan: { enable() {}, disable() {} }, queryRenderedFeatures: () => [] } as never;
    const ui = createObstaclesUi(ctx, { map, recalc: () => {}, setStatus: () => {}, redrawTrace: () => {} });
    const selectionnes: string[] = [];
    const objetsSite = monterObjetsSite(ctx, { selectArea: () => {}, selectObstacle: (id) => selectionnes.push(id) });
    ui.apresRedessin(objetsSite.redessiner);
    const boutons = () => Array.from(document.querySelectorAll<HTMLButtonElement>('#rp9-objets-site [data-objet]'));
    expect(document.getElementById('rp9-objets-site')?.hidden).toBe(true);
    const cheminee = { id: 'obs-1', centerLng: -7.6, centerLat: 33.5, lengthM: 0.8, widthM: 0.8, heightM: 1.2, type: 'cheminee' };
    ui.addObstacle({ ...cheminee });
    ui.addObstacle({ ...cheminee, id: 'obs-2', centerLng: -7.5999, lengthM: 1.2, widthM: 1, heightM: 0.5, type: 'velux' });
    expect(boutons().map((b) => b.dataset.objet)).toEqual(['obs-1', 'obs-2']);
    // Réouverture : le document relu remplace les obstacles du pan, puis l'atelier les redessine.
    ctx.obstacles = JSON.parse(JSON.stringify(ctx.obstacles));
    document.getElementById('rp9-objets-site')!.innerHTML = '';
    ui.redrawObstacles();
    expect(document.getElementById('rp9-objets-site')?.hidden).toBe(false);
    expect(boutons()).toHaveLength(2);
    expect(boutons()[0].textContent).toContain('0,8 × 0,8 m · hauteur 1,2 m');
    boutons()[1].click();
    expect(selectionnes).toEqual(['obs-2']);
  });

  it('ACAL1291 — le texte réel des lignes « Objets du site » est celui que `lireObstacles` de l’écran découpe en nom · cotes · hauteur', () => {
    document.body.innerHTML = '<div><button id="rp9-obstacle"></button></div>';
    const ctx = { obstacles: [], selectedObsId: null, obstacleMode: false, environment: [], activeAreaId: 'a1', areas: [{ id: 'a1', label: 'Pan 1', obstacles: [] }] } as unknown as Ctx;
    const map = { getSource: () => undefined, getLayer: () => undefined, getCanvas: () => ({ style: {} }), on: () => {}, dragPan: { enable() {}, disable() {} }, queryRenderedFeatures: () => [] } as never;
    const ui = createObstaclesUi(ctx, { map, recalc: () => {}, setStatus: () => {}, redrawTrace: () => {} });
    const objetsSite = monterObjetsSite(ctx, { selectArea: () => {}, selectObstacle: () => {} });
    ui.apresRedessin(objetsSite.redessiner);
    ui.addObstacle({ id: 'obs-1', centerLng: -7.6, centerLat: 33.5, lengthM: 0.8, widthM: 0.8, heightM: 1.2, type: 'cheminee' });
    // Même motif que frontend/src/features/calepinage/atelier/coque/etapes/EtapeToit.helpers.js::lireObstacles
    // (texte normalisé, découpe sur ' · ', « hauteur » retiré) — l'import inter-paquets apps/web ↔ frontend n'existe pas.
    const lire = (b: Element) => {
      const [nom = '', cotes = '', hauteur = ''] = (b.textContent ?? '').replace(/\s+/g, ' ').trim().split(' · ');
      return { nom, cotes, hauteur: hauteur.replace(/^hauteur\s*/, '') };
    };
    const lignes = Array.from(document.querySelectorAll('#rp9-objets-site [data-objet]')).map(lire);
    expect(lignes).toEqual([{ nom: 'Cheminée', cotes: '0,8 × 0,8 m', hauteur: '1,2 m' }]);
  });

  it('ACAL1901 : le dernier obstacle retiré, la liste est masquée ET vidée (aucune ligne périmée à compter)', () => {
    document.body.innerHTML = '<div id="rp9-env-panel"></div><div><button id="rp9-obstacle"></button></div>';
    const ctx = { obstacles: [], selectedObsId: null, obstacleMode: false, environment: [], activeAreaId: 'a1', areas: [{ id: 'a1', label: 'Pan 1', obstacles: [] }] } as unknown as Ctx;
    const objetsSite = monterObjetsSite(ctx, { selectArea: () => {}, selectObstacle: () => {} });
    ctx.obstacles = [{ id: 'obs-1', centerLng: -7.6, centerLat: 33.5, lengthM: 0.8, widthM: 0.8, heightM: 1.2, type: 'cheminee' }] as never;
    objetsSite.redessiner();
    expect(document.querySelectorAll('#rp9-objets-site [data-objet]')).toHaveLength(1);
    ctx.obstacles = [];
    objetsSite.redessiner();
    expect(document.getElementById('rp9-objets-site')?.hidden).toBe(true);
    expect(document.querySelectorAll('#rp9-objets-site [data-objet]')).toHaveLength(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ACAL533 — le tableau « Objets du site ».
// ═══════════════════════════════════════════════════════════════════════════════
describe('ACAL533 — lignesObjetsSite', () => {
  it('D-ACAL-317 — l’étiquette nomme le pan du CENTRE de l’obstacle, `panId` reste le pan de rangement', () => {
    const anneau = (x: number): [number, number][] => [[x, 33.5], [x + 0.001, 33.5], [x + 0.001, 33.501], [x, 33.501]];
    const rangeEnA = { id: 'o', centerLng: -7.5985, centerLat: 33.5005, lengthM: 1, widthM: 1 };
    const ctx = {
      areas: [{ id: 'A', vertices: anneau(-7.6), obstacles: [rangeEnA] }, { id: 'B', vertices: anneau(-7.599), obstacles: [] }],
      activeAreaId: 'B', obstacles: [], closed: true, vertices: anneau(-7.599),
    } as unknown as Parameters<typeof lignesObjetsSite>[0];
    const [ligne] = lignesObjetsSite(ctx);
    expect(ligne.pan).toBe('Zone 2');
    expect(ligne.panId).toBe('A');
  });
  const obs = (id: string, provenance?: string, type?: string) =>
    ({ id, centerLng: -7.6, centerLat: 33.5, lengthM: 2, widthM: 1.5, ...(provenance ? { provenance } : {}), ...(type ? { type } : {}) });
  // 30 obstacles sur 2 pans : tous les 5e « devinés », le reste relevé.
  const pan1 = Array.from({ length: 15 }, (_, i) => obs(`o${i}`, i % 5 === 0 ? 'DEVINE' : 'RELEVE', 'cheminee'));
  const pan2 = Array.from({ length: 15 }, (_, i) => obs(`p${i}`, i % 5 === 0 ? 'DEVINE' : 'RELEVE', 'climatiseur'));
  const ctx = {
    activeAreaId: 'a1',
    obstacles: pan1,
    areas: [
      { id: 'a1', label: 'Pan 1', obstacles: [] },
      { id: 'a2', label: 'Pan 2', obstacles: pan2 },
    ],
  } as never;

  it('30 obstacles se listent avec le nom de leur pan (son RANG, jamais un nom resté dans le document — demande croisée ACAL1430)', () => {
    const l = lignesObjetsSite(ctx);
    expect(l).toHaveLength(30);
    expect(l.filter((x) => x.pan === 'Zone 1')).toHaveLength(15);
    expect(l.filter((x) => x.pan === 'Zone 2')).toHaveLength(15);
  });

  it('les provenances non mesurées passent d’abord (pas un tri par id)', () => {
    const l = lignesObjetsSite(ctx);
    expect(l.slice(0, 6).every((x) => x.nonMesure)).toBe(true);
    expect(l.slice(6).some((x) => x.nonMesure)).toBe(false);
    expect(l[0].provenanceLabel).toBe('Deviné');
  });

  it('le filtre de provenance et le filtre de type réduisent la liste', () => {
    expect(lignesObjetsSite(ctx, { provenance: 'DEVINE' })).toHaveLength(6);
    expect(lignesObjetsSite(ctx, { type: 'climatiseur' }).every((x) => x.pan === 'Zone 2')).toBe(true);
  });

  it('un clic sur un obstacle d’un autre pan active d’abord ce pan puis sélectionne l’obstacle', () => {
    const appels: string[] = [];
    const deps = { selectArea: (id: string) => appels.push(`pan:${id}`), selectObstacle: (id: string) => appels.push(`obs:${id}`) };
    ouvrirObjet({ id: 'p3', panId: 'a2' }, 'a1', deps);
    ouvrirObjet({ id: 'o4', panId: 'a1' }, 'a1', deps);
    expect(appels).toEqual(['pan:a2', 'obs:p3', 'obs:o4']);
  });
});

// ACAL533 — rendu du tableau : « — » sans hauteur, provenance en mots, câblage des deux listes.
describe('ACAL533 — monterObjetsSite : lignes rendues et listes « Type » / « Provenance »', () => {
  const obs = (id: string, type: string, provenance: string, heightM?: number) =>
    ({ id, centerLng: -7.6, centerLat: 33.5, lengthM: 2, widthM: 1.5, type, provenance, ...(heightM != null ? { heightM } : {}) });
  function monter() {
    document.body.innerHTML = '<div id="rp9-env-panel"></div>';
    const pan1 = [obs('a', 'cheminee', 'DEVINE'), obs('b', 'cheminee', 'RELEVE', 1.2), obs('c', 'cheminee', 'PLAN', 0.8)];
    const pan2 = Array.from({ length: 4 }, (_, i) => obs(`p${i}`, 'climatiseur', 'RELEVE', 0.5));
    const ctx = { activeAreaId: 'a1', obstacles: pan1, areas: [{ id: 'a1', label: 'x', obstacles: [] }, { id: 'a2', label: 'y', obstacles: pan2 }] } as never;
    monterObjetsSite(ctx, { selectArea: () => undefined, selectObstacle: () => undefined });
    const boutons = () => Array.from(document.querySelectorAll<HTMLElement>('#rp9-objets-site [data-objet]'));
    const choisir = (id: string, v: string) => {
      const sel = document.getElementById(id) as HTMLSelectElement;
      sel.value = v;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    };
    return { boutons, choisir };
  }
  const ligne = (b: HTMLElement[], id: string) => b.find((x) => x.dataset.objet === id)?.textContent ?? '';

  it('ACAL533 — sans hauteur : « hauteur — » ; provenance dite en mots (Deviné, Relevé sur place, Plan)', () => {
    const { boutons } = monter();
    expect(ligne(boutons(), 'a')).toContain('hauteur — ');
    expect(ligne(boutons(), 'a')).toContain(' · Deviné · ');
    expect(ligne(boutons(), 'b')).toContain('hauteur 1,2 m');
    expect(ligne(boutons(), 'b')).toContain(' · Relevé sur place · ');
    expect(ligne(boutons(), 'c')).toContain(' · Plan · ');
  });

  it('ACAL533 — les listes « Provenance » puis « Type » réduisent les lignes affichées', () => {
    const { boutons, choisir } = monter();
    expect(boutons()).toHaveLength(7);
    choisir('rp9-objets-prov', 'DEVINE');
    expect(boutons().map((b) => b.dataset.objet)).toEqual(['a']);
    choisir('rp9-objets-prov', '');
    choisir('rp9-objets-type', 'climatiseur');
    expect(boutons()).toHaveLength(4);
  });

  // Lot 64 (ACAL533, rejeu) — un filtre sans résultat vidait la liste sans un mot ; le résumé, en flex, perdait son triangle.
  it('ACAL533 — un filtre sans résultat le dit ; le résumé garde le signe d’ouverture de « Poser en série »', () => {
    const { boutons, choisir } = monter();
    const vide = () => document.querySelector('#rp9-objets-site [data-objets-vide]')?.textContent ?? null;
    expect(vide()).toBeNull();
    choisir('rp9-objets-prov', 'DEVINE');
    choisir('rp9-objets-type', 'climatiseur');
    expect(boutons()).toHaveLength(0);
    expect(vide()).toBe('Aucun objet pour ces filtres.');
    const resume = document.querySelector('#rp9-objets-site > summary')!;
    expect([...resume.classList].filter((c) => c === 'flex' || c === 'list-none')).toEqual([]);
  });

  // Lot 64 (ACAL533, rejeu) — avec 30 lignes, « Obstacle sélectionné » s'ouvrait ~2 700 px sous la liste, hors écran.
  it('ACAL533 — un clic sur une ligne amène « Obstacle sélectionné » à l’écran, sans lui donner le focus', () => {
    document.body.innerHTML = '<div id="rp9-env-panel"></div><div id="rp9-obs-edit" hidden></div>';
    const ramenee = vi.fn();
    (Element.prototype as unknown as { scrollIntoView: unknown }).scrollIntoView = ramenee;
    try {
      const carte = document.getElementById('rp9-obs-edit')!;
      const ctx = { activeAreaId: 'a1', obstacles: [obs('a', 'cheminee', 'RELEVE')], areas: [{ id: 'a1', label: 'x', obstacles: [] }] } as never;
      monterObjetsSite(ctx, { selectArea: () => undefined, selectObstacle: () => { carte.hidden = false; } });
      const ligneA = document.querySelector<HTMLButtonElement>('#rp9-objets-site [data-objet="a"]')!;
      ligneA.focus();
      ligneA.click();
      expect(ramenee.mock.contexts).toEqual([carte]);
      expect(ramenee).toHaveBeenCalledWith(expect.objectContaining({ block: 'nearest' }));
      expect(document.activeElement).toBe(ligneA);
    } finally {
      delete (Element.prototype as unknown as { scrollIntoView?: unknown }).scrollIntoView;
    }
  });
});

/* T4-U1-024 — une cheminée posée À CÔTÉ du toit était acceptée « le calepinage l'évite », sans avertissement. */
describe('T4-U1-024 — obstacleHorsDesPans : un obstacle dont le centre n’est sur aucun pan est signalé', () => {
  const pan = { id: 'area-1', vertices: [[-7.6, 33.5], [-7.5999, 33.5], [-7.5999, 33.5001], [-7.6, 33.5001]] as [number, number][] };
  const sur = { centerLng: -7.59995, centerLat: 33.50005 };
  const aCote = { centerLng: -7.5997, centerLat: 33.50005 };
  it('sur le pan : non ; à côté : oui', () => {
    expect(obstacleHorsDesPans(sur, [pan])).toBe(false);
    expect(obstacleHorsDesPans(aCote, [pan])).toBe(true);
  });
  // ACAL1749 (D13, rejeu R68 sur 606) — une cheminée de 2 × 2 m posée sur le bord du toit, centre 13 cm au-delà du faîtage :
  // elle chevauche le pan (le placement libre a déplacé 6 panneaux) ; la pastille « hors du toit » ne s'affiche pas.
  it('emprise qui chevauche le pan (centre juste au-delà du bord) : non ; emprise entièrement à côté : oui', () => {
    const bord = { centerLng: -7.59995, centerLat: 33.5001 + 0.13 / 111_320, lengthM: 2, widthM: 2 };
    expect(obstacleHorsDesPans(bord, [pan])).toBe(false);
    const loin = { centerLng: -7.59995, centerLat: 33.5001 + 3 / 111_320, lengthM: 2, widthM: 2 };
    expect(obstacleHorsDesPans(loin, [pan])).toBe(true);
    // Une bande qui traverse le pan sans qu'aucun coin de l'un ne soit dans l'autre : elle le chevauche.
    const travers = { centerLng: -7.5997, centerLat: 33.50005, lengthM: 2, widthM: 60 }; // centre à côté du pan
    expect(obstacleHorsDesPans(travers, [pan])).toBe(false);
  });
  // Lane 50-i — la phrase de la pose hors du toit dit ce qui est VRAI : l'ombre est comptée, aucun panneau n'est retiré.
  it('la phrase dite à la pose hors du toit : son ombre est comptée, il ne retire aucun panneau (jamais « aucun effet »)', () => {
    expect(MOTIF_OBSTACLE_HORS_PAN).toBe('Obstacle posé hors du toit : son ombre est comptée, mais il ne retire aucun panneau. Déplacez-le sur un pan, ou supprimez-le.');
  });
  it('un pan vide (moins de trois sommets) ne contient rien ; aucun pan tracé : rien n’est signalé (rien à éviter)', () => {
    expect(obstacleHorsDesPans(sur, [{ id: 'z', vertices: [] }])).toBe(false);
    expect(obstacleHorsDesPans(sur, [])).toBe(false);
  });
});

// R72 D9 + D10 — une haie se dessine comme une ligne ; chaque champ de l'environnement a son libellé.
describe('R72 D9 / D10 — haie dessinée comme une ligne, champs libellés', () => {
  function monter() {
    document.body.innerHTML = '<div><button id="rp9-obstacle"></button></div><ul id="rp9-env-list"></ul>';
    const ctx = { obstacles: [], selectedObsId: null, obstacleMode: false, environment: [] } as unknown as Ctx;
    const sources = new Map<string, { data?: unknown; setData(d: unknown): void }>();
    const couches: string[] = [];
    const map = {
      getSource: (id: string) => sources.get(id),
      addSource: (id: string) => { sources.set(id, { setData(d: unknown) { this.data = d; } }); },
      getLayer: (id: string) => (couches.includes(id) ? {} : undefined),
      addLayer: (l: { id: string }) => { couches.push(l.id); },
      getCanvas: () => ({ style: {} }), on: () => {}, dragPan: { enable() {}, disable() {} }, queryRenderedFeatures: () => [],
    } as never;
    const ui = createObstaclesUi(ctx, { map, recalc: () => {}, setStatus: () => {}, redrawTrace: () => {}, recomputeShading: () => {} });
    const poteau = withPoleDiameter(withEnvHeight(newEnvironmentObject('env-1', 'poteau', [-7.6, 33.4999]), 8), 0.3);
    const arbre = withCrownDiameter(withEnvHeight(newEnvironmentObject('env-2', 'arbre', [-7.6001, 33.4999]), 8), 4);
    const batiment = withEnvHeight(newEnvironmentObject('env-4', 'batiment', [-7.6003, 33.4999]), 6);
    const haie = withEpaisseurLigne(withEnvHeight(newLigneEnvironment('env-3', [[-7.6002, 33.4998], [-7.6001, 33.4998]]), 3), 0.5);
    appliquerHydratationAuCtx(ctx, { environment: [poteau, arbre, haie, batiment] });
    ui.relireEnvironment();
    return { sources, couches };
  }

  it('D9 : la haie ajoute une LIGNE de son tracé (2 points) ; la poignée de chaque objet reste un point', () => {
    const { sources, couches } = monter();
    const lignes = (sources.get('rp9-env-lignes')?.data as { features: { geometry: { type: string; coordinates: number[][] }; properties: { id: string } }[] }).features;
    expect(lignes).toHaveLength(1);
    expect(lignes[0].properties.id).toBe('env-3');
    expect(lignes[0].geometry.type).toBe('LineString');
    expect(lignes[0].geometry.coordinates).toEqual([[-7.6002, 33.4998], [-7.6001, 33.4998]]);
    expect(couches).toContain('rp9-env-lignes');
    const points = (sources.get('rp9-env')?.data as { features: unknown[] }).features;
    expect(points).toHaveLength(4);
  });

  it('D10 : chaque champ de la liste est enveloppé d’un libellé visible qui porte son unité', () => {
    monter();
    const champs = Array.from(document.querySelectorAll<HTMLInputElement>('#rp9-env-list input[type="text"]'));
    expect(champs.length).toBeGreaterThanOrEqual(9);
    for (const c of champs) {
      const libelle = c.closest('label')?.textContent?.trim() ?? '';
      expect(libelle, c.outerHTML).toMatch(/\(m\)|\(années\)/);
    }
    const de = (sel: string) => document.querySelector(sel)?.closest('label')?.textContent?.trim();
    expect(de('[data-env-height="env-3"]')).toContain('Hauteur (m)');
    expect(de('[data-env-epaisseur="env-3"]')).toContain('Épaisseur (m)');
    expect(de('[data-env-pole="env-1"]')).toContain('Diamètre (m)');
    expect(de('[data-env-crown="env-2"]')).toContain('Ø houppier (m)');
    expect(de('[data-env-length="env-4"]')).toContain('Longueur (m)');
    expect(de('[data-env-width="env-4"]')).toContain('Largeur (m)');
  });
});

// ACAL962 (clause 6) — le pays du site atteint le panneau d'allée : réglé ⇒ le refus le NOMME, sinon il dit qu'il n'est pas réglé.
describe('ACAL962 — le pays réglé atteint le refus d’allée affiché', () => {
  function reglageAffiche(opts: Record<string, unknown>): string {
    document.body.innerHTML = '<div><button id="rp9-obstacle"></button></div>';
    const ctx = { obstacles: [], selectedObsId: null, obstacleMode: false, environment: [], opts } as unknown as Ctx;
    const map = { getSource: () => undefined, getLayer: () => undefined, getCanvas: () => ({ style: {} }), on: () => {}, dragPan: { enable() {}, disable() {} }, queryRenderedFeatures: () => [] } as never;
    createObstaclesUi(ctx, { map, recalc: () => {}, setStatus: () => {}, redrawTrace: () => {} });
    return document.getElementById('rp9-allee-reglage')?.textContent ?? '';
  }
  const PAYS_MA = 'aucune largeur d’allée n’est réglée pour le pays « ma »';

  it('pays porté par reglagesAtelier seul (sans imagery) ⇒ la phrase nomme « ma »', () => {
    const t = reglageAffiche({ reglagesAtelier: { pays: 'ma', degagements: {} } });
    expect(t).toContain(PAYS_MA);
    expect(t).not.toContain('pays du site');
  });
  it('pays porté par imagery seul ⇒ la même phrase', () => {
    const t = reglageAffiche({ imagery: { pays: 'ma' }, reglagesAtelier: { degagements: {} } });
    expect(t).toContain(PAYS_MA);
    expect(t).not.toContain('pays du site');
  });
  it('aucun pays réglé ⇒ « le pays du site n’est pas réglé »', () => {
    const t = reglageAffiche({ reglagesAtelier: { degagements: {} } });
    expect(t).toContain('le pays du site n’est pas réglé');
    expect(t).not.toContain('« ma »');
  });
});

// ACAL962 (C5, C6) — par l'outil réel : le refus affiché à la FERMETURE de l'allée et la largeur réglée préremplie.
describe('ACAL962 — fermer une allée : refus affiché et largeur préremplie', () => {
  function monterAllee(opts: Record<string, unknown>) {
    document.body.innerHTML = '<div><button id="rp9-obstacle"></button></div>';
    const handlers: Record<string, Array<(e: unknown) => void>> = {};
    const ctx = { obstacles: [], selectedObsId: null, obstacleMode: false, environment: [], exclusionZones: [], opts } as unknown as Ctx;
    const map = { getSource: () => undefined, getLayer: () => undefined, getCanvas: () => ({ style: {} }),
      on: (ev: string, fn: (e: unknown) => void) => { if (typeof fn === 'function') (handlers[ev] ??= []).push(fn); },
      dragPan: { enable() {}, disable() {} }, queryRenderedFeatures: () => [], getZoom: () => 20 } as never;
    const statuts: string[] = [];
    createObstaclesUi(ctx, { map, recalc: () => {}, setStatus: (t: string) => { statuts.push(t); }, redrawTrace: () => {} });
    const el = (id: string) => document.getElementById(id) as HTMLInputElement;
    const clic = (lng: number, lat: number) => (handlers.click ?? []).forEach((f) => f({ lngLat: { lng, lat }, point: { x: 0, y: 0 } }));
    const dbl = (e: unknown) => (handlers.dblclick ?? []).forEach((f) => f(e));
    return { ctx, el, clic, dbl, statuts, fermer: () => (handlers.dblclick ?? []).forEach((f) => f({ preventDefault() {}, lngLat: { lng: 0, lat: 0 } })) };
  }
  // Lot 97 (fiche L96H-ACAL1286) — fermer un obstacle polygonal par un double-clic SUR LE BORD du toit ne touche pas au
  // contour : le même double-clic, une fois le tracé fermé, insérait aussi un sommet (« Sommet inséré sur le côté »).
  it('fermer un obstacle polygonal par un double-clic sur le bord du toit n’ajoute aucun sommet au contour', () => {
    const m = monterAllee({});
    const etats: string[] = [];
    const carre = [[-7.6, 33.5], [-7.5998, 33.5], [-7.5998, 33.5002], [-7.6, 33.5002]] as Array<[number, number]>;
    Object.assign(m.ctx, { closed: true, vertices: carre.map((v) => [...v]), areas: [], activeAreaId: null });
    m.el('rp9-obs-polygone').click();
    m.clic(-7.59993, 33.50012);
    m.clic(-7.59987, 33.50012);
    m.clic(-7.5999, 33.5); // le troisième point est sur le côté bas du toit
    const evenement = {
      defaultPrevented: false, lngLat: { lng: -7.5999, lat: 33.5 }, point: { x: 0, y: 0 },
      preventDefault() { this.defaultPrevented = true; },
    };
    m.dbl(evenement);
    etats.push(...m.statuts);
    expect(m.ctx.obstacles.filter((o) => (o as { forme?: string }).forme === 'polygone')).toHaveLength(1);
    expect((m.ctx as unknown as { vertices: unknown[] }).vertices).toHaveLength(4);
    expect(etats.join(' | ')).not.toContain('Sommet inséré');
    // Le double-clic sur un côté, hors de tout tracé, insère toujours son sommet (CALX91).
    m.dbl({ defaultPrevented: false, lngLat: { lng: -7.5999, lat: 33.5002 }, point: { x: 0, y: 0 }, preventDefault() {} });
    expect((m.ctx as unknown as { vertices: unknown[] }).vertices).toHaveLength(5);
  });
  function tracerEtFermer(opts: Record<string, unknown>, viderLargeur: boolean) {
    const m = monterAllee(opts);
    m.el('rp9-allee-tracer').click();
    m.clic(-7.6, 33.5);
    m.clic(-7.5999, 33.5);
    if (viderLargeur) m.el('rp9-allee-largeur').value = '';
    m.fermer();
    return m;
  }

  it('largeur vide, pays « ma » réglé ⇒ le refus à la fermeture nomme « ma » (mutant : pays non transmis à fermerAllee)', () => {
    const m = tracerEtFermer({ reglagesAtelier: { pays: 'ma', degagements: {} } }, true);
    const refus = m.el('rp9-forme-motif');
    expect(refus.hidden).toBe(false);
    expect(refus.textContent).toContain('aucune largeur d’allée n’est réglée pour le pays « ma »');
    expect(m.ctx.exclusionZones).toHaveLength(0);
  });
  it('largeur vide, aucun pays ⇒ le refus à la fermeture dit que le pays du site n’est pas réglé', () => {
    const m = tracerEtFermer({ reglagesAtelier: { degagements: {} } }, true);
    expect(m.el('rp9-forme-motif').textContent).toContain('le pays du site n’est pas réglé');
  });
  it('largeur réglée pour le pays ⇒ #rp9-allee-largeur est préremplie, et la fermeture pose l’allée', () => {
    const m = monterAllee({ reglagesAtelier: { pays: 'ma', degagements: DEGAGEMENTS } });
    expect(parseFloat(m.el('rp9-allee-largeur').value.replace(',', '.'))).toBe(1);
    m.el('rp9-allee-tracer').click();
    m.clic(-7.6, 33.5);
    m.clic(-7.5999, 33.5);
    m.fermer();
    expect(m.ctx.exclusionZones).toHaveLength(1);
  });
});

// ACAL1441 — la mesure et son dégagement tiennent sur une ligne ; la parenthèse d'origine est une note à part.
describe('ACAL1441 — phrase de dégagement de la carte obstacle', () => {
  it('la mesure est seule dans la ligne, la parenthèse du motif passe dans une note distincte', () => {
    document.body.innerHTML = '<div><button id="rp9-obstacle"></button></div><div id="rp9-obs-edit"><span id="rp9-obs-dims">—</span></div>';
    const o = { id: 'obs-1', centerLng: -7.6, centerLat: 33.5, lengthM: 1.2, widthM: 1.7, type: 'lanterneau' };
    const ctx = { obstacles: [o], selectedObsId: null, obstacleMode: false, environment: [] } as unknown as Ctx;
    const map = { getSource: () => undefined, getLayer: () => undefined, getCanvas: () => ({ style: {} }), on: () => {}, dragPan: { enable() {}, disable() {} }, queryRenderedFeatures: () => [] } as never;
    const ui = createObstaclesUi(ctx, { map, recalc: () => {}, setStatus: () => {}, redrawTrace: () => {} });
    ui.selectObstacle('obs-1');
    const dims = document.getElementById('rp9-obs-dims')!;
    const note = dims.querySelector('.rp9-obs-dims-note');
    expect(note?.textContent).toBe('(recul de base, aucun dégagement société pour ce type)');
    expect(dims.firstChild?.textContent).toBe('1,2 × 1,7 m · Dégagement autour : 0,3 m');
  });
});

// OBS-DEGAGEMENT — le dégagement se règle dans la fiche (il devient celui de l'obstacle) et se dessine.
describe('OBS-DEGAGEMENT — champ « Dégagement (m) » et pointillé sur le plan', () => {
  const monter = () => {
    document.body.innerHTML = '<div><button id="rp9-obstacle"></button></div><div id="rp9-obs-edit"><div><span id="rp9-obs-dims">—</span></div></div>';
    const o = { id: 'obs-1', centerLng: -7.6, centerLat: 33.5, lengthM: 2, widthM: 2, type: 'cheminee' };
    const ctx = { obstacles: [o], selectedObsId: null, obstacleMode: false, environment: [], closed: false, vertices: [], activeAreaId: 'a1', areas: [] } as unknown as Ctx;
    const sources = new Map<string, { data: any; setData(d: unknown): void }>();
    const couches: any[] = [];
    const source = () => ({ data: null as any, setData(d: unknown) { this.data = d; } });
    sources.set('rp9-obs', source());
    const map = { getSource: (id: string) => sources.get(id), addSource: (id: string) => sources.set(id, source()), getLayer: () => undefined, addLayer: (c: unknown) => couches.push(c), getCanvas: () => ({ style: {} }), on: () => {}, dragPan: { enable() {}, disable() {} }, queryRenderedFeatures: () => [] } as never;
    const ui = createObstaclesUi(ctx, { map, recalc: () => {}, setStatus: () => {}, redrawTrace: () => {} });
    ui.redrawObstacles();
    ui.selectObstacle('obs-1');
    const champ = () => document.getElementById('rp9-obs-degagement') as HTMLInputElement;
    const source2 = () => document.getElementById('rp9-obs-degagement-source')?.textContent;
    const saisir = (v: string) => { champ().value = v; champ().dispatchEvent(new window.Event('change')); };
    /** Écart (m) entre le bord est de l'obstacle et le pointillé. */
    const ecart = () => {
      const c = sources.get('rp9-obs-degagement')!.data.features[0].geometry.coordinates as number[][];
      return (Math.max(...c.map((p) => p[0])) + 7.6) * DEG2M * Math.cos(33.5 * DEG2RAD) - 1;
    };
    return { ctx, champ, source: source2, saisir, ecart, couches, redire: () => ui.selectObstacle('obs-1') };
  };
  it('prérempli de la valeur appliquée, source dite, contour pointillé à cette distance', () => {
    const m = monter();
    expect(m.champ().value).toBe('0,5');
    expect(m.source()).toBe('valeur du type');
    expect(m.couches.find((c) => c.id === 'rp9-obs-degagement')).toMatchObject({ id: 'rp9-obs-degagement', paint: { 'line-dasharray': [2, 2] } });
    expect(m.ecart()).toBeCloseTo(0.5, 3);
  });
  it('une valeur réglée par la société est dite comme telle', () => {
    const m = monter();
    poserDegagementsSociete({ fenetre_toit: 0.8 }); // après le montage, qui lit la section de la page
    m.ctx.obstacles[0].type = 'fenetre_toit';
    m.redire();
    expect(m.champ().value).toBe('0,8');
    expect(m.source()).toBe('réglage de votre société');
    poserDegagementsSociete(null);
  });
  it('une saisie valide devient le dégagement propre, et un champ vidé rend celui du type', () => {
    const m = monter();
    m.saisir('1,25');
    expect(m.ctx.obstacles[0]).toMatchObject({ degagementM: 1.25, sourceDegagement: 'saisi ici' });
    expect(m.source()).toBe('saisi ici');
    expect(m.champ().value).toBe('1,25');
    expect(m.ecart()).toBeCloseTo(1.25, 3);
    expect(document.getElementById('rp9-obs-dims')!.textContent).toContain('Dégagement autour : 1,25 m(saisi ici)');
    expect(champsFormeObstacle(m.ctx.obstacles[0])).toEqual({ degagementM: 1.25, sourceDegagement: 'saisi ici' });
    m.saisir('');
    expect(m.ctx.obstacles[0]).not.toHaveProperty('degagementM');
    expect(m.source()).toBe('valeur du type');
    expect(m.champ().value).toBe('0,5');
  });
  it('OBS-ROTATION — sans angle au document, la fiche renvoie au tracé polygonal par son vrai nom', () => {
    monter();
    expect(document.getElementById('rp9-obs-biais')!.textContent).toBe(`Obstacle de biais ? Tracez-le avec « ${document.getElementById('rp9-obs-polygone')!.textContent} ».`);
  });
  it.each(['-1', '80', 'abc'])('« %s » est refusé sous le champ, la valeur reste', (saisie) => {
    const m = monter();
    m.saisir(saisie);
    const phrase = m.champ().parentElement!.querySelector('[role="alert"]')?.textContent;
    expect(phrase).toContain('Le dégagement doit être entre 0 m et 5 m.');
    expect(m.champ().value).toBe('0,5');
    expect(m.ctx.obstacles[0]).not.toHaveProperty('degagementM');
  });
});

// obstacle 3D — « l'obstacle qui flotte en 3D avec une étiquette doublée ». (1) Sur un pan en pente, la boîte (verticale, base
// plate) était posée à la hauteur de la dalle en son CENTRE : côté égout, sa base restait en l'air de ½ longueur × tan(pente).
// (2) En vue Plan, la carte pose déjà la cote « L × l m » (couche rp9-obs-label, ACAL2121) ; l'étiquette 3D de la boîte s'y
// ajoutait, en travers de l'obstacle. La scène (scene3d.ts) passe le plan de sa dalle et appelle le second à chaque image.
describe('obstacle 3D — la boîte s’assoit sur la pente, une seule cote par vue', () => {
  const pente = Math.tan(25 * Math.PI / 180);
  const dalle = (_x: number, y: number) => 6 + y * pente; // pan à 25°, égout au sud (y = 0)
  const cheminee = { widthM: 1, lengthM: 1.2, heightM: 1 };
  it('obstacle 3D : sur un pan en pente, la base touche la dalle à son coin le plus bas (elle ne flotte plus)', () => {
    const b = boiteObstacle(cheminee, { x: 4, y: 4, murM: 6, dessusDalleM: dalle, teinte: 0xff6b6b, opacite: 0.42, ombres: true });
    const base = b.position.z - cheminee.heightM / 2;
    const ecarts = [[-0.5, -0.6], [0.5, -0.6], [0.5, 0.6], [-0.5, 0.6]].map(([dx, dy]) => base - dalle(4 + dx, 4 + dy));
    expect(Math.max(...ecarts)).toBeGreaterThanOrEqual(0); // au coin bas, la base n’est pas sous la dalle
    expect(Math.max(...ecarts)).toBeLessThanOrEqual(0.05 + 1e-9); // ni en l’air : le jeu d’assise d’hier (5 cm) au plus
    // une valeur seule (dalle plate) garde l'assise d'hier
    expect(boiteObstacle(cheminee, { x: 0, y: 0, murM: 6, dessusDalleM: 7.49, teinte: 0, opacite: 0.4, ombres: true }).position.z).toBeCloseTo(7.49 + 0.5 + 0.05, 9);
  });
  it('obstacle 3D : une seule cote par vue — en Plan celle de la carte, en 3D l’étiquette de la boîte', () => {
    const b = boiteObstacle(cheminee, { x: 0, y: 0, murM: 6, teinte: 0, opacite: 0.4, ombres: true });
    const etiquette = coteBoite('1,0 × 1,2 m');
    b.add(etiquette);
    cotesObstaclesSelonVue([b], 0); // vue Plan (cibleVue('dessus') : inclinaison 0)
    expect([etiquette.visible, b.children.every((c) => c === etiquette || c.visible)]).toEqual([false, true]); // arêtes gardées
    cotesObstaclesSelonVue([b], 58); // vue 3D
    expect(etiquette.visible).toBe(true);
  });
  // ACAL2143 (2046) — « deux étiquettes » : en vue inclinée, l'étiquette de la boîte s'allumait ET la cote de la carte
  // (couche rp9-obs-label, posée au sol) restait affichée : deux « 1,3 × 1,3 m » pour un obstacle. On compte, par obstacle et par
  // vue, les étiquettes réellement montrées : la cote de la carte si le filtre de SA couche la laisse passer, plus le sprite visible.
  /** Une carte qui garde le filtre posé sur la couche rp9-obs-label, des boîtes sur un mur de 6 m (avec la cote `coteBoite` comme
   *  scene3d.ts, ou sans : lecture seule / client), et les étiquettes réellement montrées d'un obstacle (points du monde) :
   *  la cote de la carte, posée à l'altitude 0 sous le centre, si le filtre de SA couche la laisse passer, plus le sprite visible. */
  function carteEtBoites(avecSprite: string[], sansSprite: string[]) {
    let filtre: unknown = null;
    const carte = { getLayer: (id: string) => (id === 'rp9-obs-label' ? {} : undefined), setFilter: (id: string, f: unknown) => { if (id === 'rp9-obs-label') filtre = f; } };
    const boites = new Map<string, THREE.Object3D>();
    for (const id of [...avecSprite, ...sansSprite]) {
      const b = boiteObstacle(cheminee, { x: 0, y: 0, murM: 6, teinte: 0, opacite: 0.4, ombres: true });
      if (avecSprite.includes(id)) b.add(coteBoite('1,0 × 1,2 m'));
      boites.set(id, b);
    }
    const montrees = (id: string): THREE.Vector3[] => {
      const b = boites.get(id)!;
      b.updateMatrixWorld(true);
      const surCarte = featureFilter((filtre ?? undefined) as FilterSpecification | undefined, 'filter').filter({ zoom: 20 }, { type: 1, properties: { id }, geometry: [] } as never);
      return [...(surCarte ? [new THREE.Vector3(0, 0, 0)] : []), ...b.children.filter((c) => c.name === NOM_COTE_BOITE && c.visible).map((c) => c.getWorldPosition(new THREE.Vector3()))];
    };
    const vue = (pente: number) => selonLaVue(null, boites.values(), pente, { map: carte, boites });
    return { boites, montrees, vue };
  }
  it('ACAL2143 — une seule étiquette par obstacle et par vue (Plan et 3D), comptée sur la carte ET sur la boîte', () => {
    const { montrees, vue } = carteEtBoites(['a', 'b'], ['c']);
    for (const pente of [0, 60, 0]) {
      vue(pente);
      // Lot 51 — en 3D, la boîte sans sprite (lecture seule, client : aucune cote voulue) ne garde plus la cote posée au sol
      expect(['a', 'b', 'c'].map((id) => montrees(id).length)).toEqual([1, 1, pente > 0 ? 0 : 1]);
    }
  });
  // Lot 51 (2046, 2012) puis Lot 52 (2046, rejeu 21) — « en vue 3D rasante, l'étiquette de l'obstacle décroche sous lui ». Par le
  // calcul : la caméra de la carte (champ vertical 36,87°, distance 1,5 × hauteur d'écran) vise l'obstacle (mur 6 m), à 1440 × 900
  // et 390 × 844, zooms 20 et 21, caps 0 et 35°, de 0 à 80°. Une seule cote montrée par obstacle et par vue ; en 3D, la cote telle
  // qu'elle est DESSINÉE (ses coins, `coinsCoteBoite`) a son bord bas à ECART_ETIQUETTES_PX (6 px) au plus au-dessus du haut de la
  // boîte projetée, chevauche la boîte en x, garde COTE_BOITE_HAUTEUR_PX de haut et reste dans le cadre. Le sprite d'avant (1,9 m à
  // 0,6 m au-dessus du dessus) se couchait dans le plan est/nord : 0,1 à 3 px de haut à 60–80°.
  it.each([[1440, 900], [390, 844]])('Lot 52 — vue rasante %s × %s : une cote par obstacle, collée au haut de la boîte projetée, de 0 à 80°', (L, H) => {
    const { boites, montrees, vue } = carteEtBoites(['a'], ['c']);
    for (const zoom of [20, 21]) for (const cap of [0, 35]) for (const pente of [0, 30, 60, 70, 80]) {
      vue(pente);
      const d = (1.5 * H) * metresParPixel(33.6, zoom);
      const [p, c] = [pente * DEG2RAD, cap * DEG2RAD];
      const cam = new THREE.PerspectiveCamera(36.87, L / H, 0.1, 1e4);
      cam.up.set(Math.sin(c), Math.cos(c), 0); cam.position.set(-d * Math.sin(p) * Math.sin(c), -d * Math.sin(p) * Math.cos(c), d * Math.cos(p));
      cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
      poserCotesBoites(boites.values(), cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse).elements, L, H);
      const ecran = (v: THREE.Vector3) => { const n = v.clone().project(cam); return [((n.x + 1) / 2) * L, ((1 - n.y) / 2) * H]; };
      const vue2 = `${L}×${H}, zoom ${zoom}, cap ${cap}°, ${pente}°`;
      for (const [id, b] of boites) {
        expect(montrees(id).length, `${id}, ${vue2}`).toBe(id === 'a' || pente === 0 ? 1 : 0);
        const g = (b as THREE.Mesh).geometry; g.computeBoundingBox();
        const bb = g.boundingBox!.clone().applyMatrix4(b.matrixWorld);
        const coins = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ecran(new THREE.Vector3(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z)));
        const [x0, x1, y0] = [Math.min(...coins.map((k) => k[0])), Math.max(...coins.map((k) => k[0])), Math.min(...coins.map((k) => k[1]))];
        for (const cote of b.children.filter((k) => k.name === NOM_COTE_BOITE && k.visible)) {
          const r = coinsCoteBoite(cote).map(ecran);
          const [gx0, gx1, gy0, gy1] = [Math.min(...r.map((k) => k[0])), Math.max(...r.map((k) => k[0])), Math.min(...r.map((k) => k[1])), Math.max(...r.map((k) => k[1]))];
          expect({ ecart: +(y0 - gy1).toFixed(1), haut: +(gy1 - gy0).toFixed(1), chevauche: Math.min(gx1, x1) > Math.max(gx0, x0), cadre: gx0 >= -0.5 && gx1 <= L + 0.5 && gy0 >= -0.5 }, vue2)
            .toEqual({ ecart: ECART_ETIQUETTES_PX, haut: COTE_BOITE_HAUTEUR_PX, chevauche: true, cadre: true });
        }
      }
    }
  });
});

// ACAL2143 — « l'obstacle qui paraît flotter en 3D » (2046, rejeu 13), établi PAR LE CALCUL sur le chemin renderScene : pour chaque
// boîte, l'écart entre sa base et le dessus de la dalle RÉELLE (triangles des dalles de la scène) aux 4 coins et au centre ; le plus
// grand écart est le jeu d'assise (5 cm) au point le plus bas, les autres points sont DANS la dalle (boîte verticale à base plate).
// Un seul pan (plat ; 10, 25, 45° ; quatre orientations ; près de l'égout et du faîtage ; hauteur saisie ou non ; atelier ERP et
// lien de confiance) : posé. Le défaut : un toit à deux pans (zones A et B, faîtage commun) — la boîte s'asseyait sur le plan de SA
// zone PROLONGÉ au-delà du faîtage : à cheval sur le faîtage, 0,40 m au-dessus de la dalle de B ; posée sur B, 2,36 m.
describe('ACAL2143 — la boîte d’un obstacle touche la dalle réelle sous elle, sur un pan comme à cheval sur deux', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const faux = (): unknown => new Proxy(function () { /* no-op */ }, { get: (_c, k) => (typeof k === 'symbol' ? (k === Symbol.toPrimitive ? () => 0 : undefined) : k === 'then' ? undefined : faux()), apply: () => faux(), set: () => true });
  const o: LngLat = [-7.6, 33.5];
  const cosLat = Math.cos(o[1] * DEG2RAD);
  const enLL = (x: number, y: number): LngLat => [o[0] + x / (DEG2M * cosLat), o[1] + y / DEG2M];
  const obs = (id: string, x: number, y: number, heightM?: number) => ({ id, centerLng: enLL(x, y)[0], centerLat: enLL(x, y)[1], widthM: 1.3, lengthM: 1.3, ...(heightM ? { heightM } : {}) });
  type Pan = { ring: [number, number][]; az: number; tilt: number; obstacles?: ReturnType<typeof obs>[] };
  const grille = { panelOrientation: 'portrait', count: 0, kwc: 0, rowPitchM: 2, panels: [], slopeLenM: 1.1, rowWidthM: 1.7, footprintPerPanelM2: 1.9 };
  const packDe = (p: Pan) => ({ origin: o, ringENU: p.ring, azimuthDeg: p.az, tiltDeg: p.tilt, family: 'south', areaM2: 64, usableAreaM2: 64, portrait: grille, landscape: grille, best: grille });
  const zoneDe = (id: string, p: Pan) => ({ id, roofType: p.tilt > 0 ? 'pitched' : 'flat', pitchDeg: p.tilt, facingAzimuthDeg: p.az, vertices: p.ring.map(([x, y]) => enLL(x, y)) });
  function monter(A: Pan, B: Pan | null, opts: object) {
    const dom = new JSDOM('<!doctype html><html class=""><body></body></html>');
    vi.stubGlobal('document', { createElement: () => faux(), documentElement: dom.window.document.documentElement, getElementById: () => null });
    const vue = { pente: 60 }; // pente de la vue (Plan < 10°, ACAL2069)
    const map = { getPitch: () => vue.pente, getZoom: () => 18, getLayer: () => undefined, triggerRepaint: vi.fn(), on: vi.fn(), off: vi.fn() };
    const zone = zoneDe('A', A);
    const voisin = B && { ...zoneDe('B', B), renderPlan: { pack: packDe(B), grid: grille, tiltDeg: B.tilt, family: 'south', flush: B.tilt > 0, count: 0, obstacles: B.obstacles ?? [] } };
    const ctx = { opts, activeAreaId: 'A', areas: voisin ? [zone, voisin] : [zone], activeArea: () => zone, vertices: zone.vertices, obstacles: A.obstacles ?? [], batiments: [], affectationColoration: null, obstacleMeshes: new Map(), activePanelCellIndex: [], dom: { areasWindowEl: null }, shadeObstructions: [] } as unknown as Ctx;
    const scene = createScene3d(ctx, { map: map as never, lowEnd: true, shadowSize: 512 });
    try { scene.customLayer.onAdd?.(map as never, {} as never); } catch { /* aucun moteur de rendu hors navigateur */ }
    const groupe = new THREE.Group();
    scene.setCoucheElectrique(groupe);
    scene.renderScene(packDe(A) as never, grille as never, A.tilt, 'south', 0, A.tilt > 0);
    const image = () => scene.customLayer.render({} as never, {} as never); // une image : ce que l'écran montre
    image();
    return { ctx, racine: groupe.parent!, image, vue, scene, map };
  }
  /** Dessus de la plus haute dalle (ShapeGeometry de la scène) au point (x, y) du repère de la scène ; NaN hors de toute dalle. */
  function dessus(racine: THREE.Object3D, x: number, y: number): number {
    let haut = NaN;
    for (const d of racine.children) {
      const m = d as THREE.Mesh;
      if (!m.isMesh || m.geometry.type !== 'ShapeGeometry') continue;
      const p = m.geometry.attributes.position as THREE.BufferAttribute;
      const ix = m.geometry.index;
      for (let t = 0; t < (ix ? ix.count : p.count); t += 3) {
        const v = [0, 1, 2].map((k) => { const i = ix ? ix.getX(t + k) : t + k; return [p.getX(i) + m.position.x, p.getY(i) + m.position.y, p.getZ(i) + m.position.z]; });
        const den = (v[1][1] - v[2][1]) * (v[0][0] - v[2][0]) + (v[2][0] - v[1][0]) * (v[0][1] - v[2][1]);
        const a = ((v[1][1] - v[2][1]) * (x - v[2][0]) + (v[2][0] - v[1][0]) * (y - v[2][1])) / den;
        const b = ((v[2][1] - v[0][1]) * (x - v[2][0]) + (v[0][0] - v[2][0]) * (y - v[2][1])) / den;
        if (a < -1e-9 || b < -1e-9 || 1 - a - b < -1e-9) continue;
        haut = Math.max(Number.isNaN(haut) ? -Infinity : haut, a * v[0][2] + b * v[1][2] + (1 - a - b) * v[2][2]);
      }
    }
    return haut;
  }
  /** Par boîte : base − dessus de la dalle aux 4 coins et au centre (points hors de toute dalle écartés). */
  const ecarts = (racine: THREE.Object3D, boite: THREE.Mesh) => {
    const g = (boite.geometry as THREE.BoxGeometry).parameters;
    const base = boite.position.z - g.depth / 2;
    return [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([sx, sy]) => base - dessus(racine, boite.position.x + sx * g.width / 2, boite.position.y + sy * g.height / 2)).filter(Number.isFinite);
  };
  const boites = (racine: THREE.Object3D) => racine.children.filter((m): m is THREE.Mesh => (m as THREE.Mesh).isMesh === true && (m as THREE.Mesh).geometry.type === 'BoxGeometry');
  const pose = (racine: THREE.Object3D) => boites(racine).map((b) => Math.max(...ecarts(racine, b)));
  const S: [number, number][] = [[0, 0], [8, 0], [8, 8], [0, 8]];
  const surUnPan = (tilt: number, az: number): Pan => ({ ring: S, az, tilt, obstacles: [obs('milieu', 4, 4), obs('egout', 1, 1, 1.5), obs('faitage', 7, 7.3, 2)] });
  const A = (t: number, ...ob: ReturnType<typeof obs>[]): Pan => ({ ring: [[0, 0], [8, 0], [8, 4], [0, 4]], az: 180, tilt: t, obstacles: ob }); // égout au sud, faîtage y = 4
  const B = (t: number, ...ob: ReturnType<typeof obs>[]): Pan => ({ ring: [[0, 4], [8, 4], [8, 8], [0, 8]], az: 0, tilt: t, obstacles: ob }); // égout au nord
  const cas: [string, Pan, Pan | null, number][] = [
    ['pan plat', { ring: S, az: 180, tilt: 0, obstacles: [obs('milieu', 4, 4), obs('coin', 1, 1, 2)] }, null, 2],
    ...[10, 25, 45].flatMap((t) => [180, 90, 45, 270].map((az): [string, Pan, null, number] => [`pan ${t}°, face ${az}° (milieu, égout, faîtage)`, surUnPan(t, az), null, 3])),
    ['deux pans 30° : obstacle de A à cheval sur le faîtage', A(30, obs('x', 4, 4.3)), B(30), 1],
    ['deux pans 30° : obstacle de A posé sur B', A(30, obs('x', 4, 6)), B(30), 1],
    ['deux pans 30° : obstacle de la zone B (autre zone) à cheval', A(30), B(30, obs('y', 4, 3.7, 1.2)), 1],
    ['deux pans 30° : obstacle de la zone B sur B', A(30), B(30, obs('y', 4, 6)), 1],
    ['deux pans 15° / 35° : obstacle de A à cheval', A(15, obs('x', 4, 4)), B(35), 1],
  ];
  for (const [nomJeu, opts] of [['atelier ERP', { productionAtelier: {} }], ['lien de confiance', { presentationClient: true }]] as const) {
    it.each(cas)(`ACAL2143 (${nomJeu}) — %s : la base touche la dalle à son point le plus bas (5 cm), aucun point ne flotte`, (_n, pa, pb, n) => {
      const { racine } = monter(pa, pb, opts);
      const p = pose(racine);
      expect(p).toHaveLength(n);
      for (const e of p) expect(e).toBeCloseTo(0.05, 6); // > 0,05 : un coin flotte ; < 0,05 : le point le plus bas est enfoui
    });
  }
  it('ACAL2143 — au glissé en direct (x, y seuls, obstaclesUi), l’image suivante assoit la boîte sur la dalle sous elle', () => {
    const { ctx, racine, image } = monter(A(30, obs('x', 4, 3)), B(30), { productionAtelier: {} });
    const boite = ctx.obstacleMeshes.get('x') as THREE.Mesh;
    boite.position.x = 4; boite.position.y = 6; // glissé de A vers B, avant le re-pavage du lâcher
    image();
    expect(Math.max(...ecarts(racine, boite))).toBeCloseTo(0.05, 6);
  });
  // Dalle vivante — au glissé d'un coin (étape Toit), la ligne et les pastilles suivaient le doigt (`redrawTrace`) mais la
  // DALLE grise du pan actif (scène 3D, `buildZoneMeshes`) gardait l'ancien contour jusqu'au relâché (`endVertexMove` → `recalc`).
  it.each([0, 30])('dalle vivante — pan %s° : pendant le glissé d’un coin (doVertexMove, sans endVertexMove), la dalle et le bâtiment épousent les nouveaux sommets, sur le même plan, sans re-pavage', (tilt) => {
    const { ctx, racine } = monter({ ring: S, az: 180, tilt }, null, { productionAtelier: {} });
    const dessusAvant = (y: number) => dessus(racine, 4, y); // égout au sud (y = 0) : le dessus ne dépend que de y
    const [z0, z8] = [dessusAvant(0.001), dessusAvant(7.999)];
    vi.unstubAllGlobals(); // la scène est montée : l'atelier reprend le document jsdom
    document.body.innerHTML = '<div><button id="rp9-obstacle"></button></div>';
    Object.assign(ctx, { closed: true, obstacleMode: false, environment: [], exclusionZones: [], selectedObsId: null });
    const carte = { getSource: () => undefined, getLayer: () => undefined, getCanvas: () => ({ style: {} }), on: () => {}, dragPan: { enable() {}, disable() {} }, queryRenderedFeatures: () => [] } as never;
    const recalc = vi.fn();
    const ui = createObstaclesUi(ctx, { map: carte, recalc, setStatus: () => {}, redrawTrace: () => {} });
    const [lng, lat] = ctx.vertices[2];
    ctx.moveVertex = { idx: 2, startLng: lng, startLat: lat, vLng: lng, vLat: lat, moved: false };
    ui.doVertexMove(enLL(11, 10)); // le coin (8, 8) tiré en (11, 10), doigt toujours posé
    expect(recalc).not.toHaveBeenCalled(); // aucun re-pavage pendant le glissé
    const coins = (m: THREE.Mesh) => {
      const p = m.geometry.attributes.position as THREE.BufferAttribute;
      const vus = new Map<string, number[]>();
      for (let i = 0; i < p.count; i++) vus.set(`${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)}`, [p.getX(i), p.getY(i)]);
      return [...vus.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    };
    const attendus = [[0, 0], [0, 8], [8, 0], [11, 10]];
    const dalle = racine.children.find((m) => m.name === NOM_DALLE) as THREE.Mesh;
    const dc = coins(dalle);
    expect(dc).toHaveLength(4);
    dc.forEach(([x, y], i) => { expect(x).toBeCloseTo(attendus[i][0], 6); expect(y).toBeCloseTo(attendus[i][1], 6); });
    expect(dessus(racine, 10.5, 9.5)).toBeCloseTo(z0 + ((z8 - z0) / 7.998) * (9.5 - 0.001), 6); // la partie gagnée est sur le plan d'avant
    const batiment = racine.children.find((m) => (m as THREE.Mesh).geometry?.type === 'ExtrudeGeometry') as THREE.Mesh;
    const bc = coins(batiment);
    expect(bc).toHaveLength(4);
    bc.forEach(([x, y], i) => { expect(x).toBeCloseTo(attendus[i][0], 6); expect(y).toBeCloseTo(attendus[i][1], 6); });
  });
  // Lot 65 — pan en pente : la JUPE (pignons, scene3d.ts::buildZoneMeshes) et les porteurs d'ombre invisibles (`ombre-jupe`,
  // `ombre-murs`) gardaient l'ancien contour pendant le glissé : le mur de l'ancien coin restait debout à côté de la dalle neuve.
  it('dalle vivante — pan 22° : pendant le glissé d’un coin, la jupe et les porteurs d’ombre (jupe, murs) suivent les nouveaux sommets', () => {
    const { ctx, racine } = monter({ ring: S, az: 180, tilt: 22 }, null, { productionAtelier: {} });
    vi.unstubAllGlobals();
    document.body.innerHTML = '<div><button id="rp9-obstacle"></button></div>';
    Object.assign(ctx, { closed: true, obstacleMode: false, environment: [], exclusionZones: [], selectedObsId: null });
    const carte = { getSource: () => undefined, getLayer: () => undefined, getCanvas: () => ({ style: {} }), on: () => {}, dragPan: { enable() {}, disable() {} }, queryRenderedFeatures: () => [] } as never;
    const ui = createObstaclesUi(ctx, { map: carte, recalc: vi.fn(), setStatus: () => {}, redrawTrace: () => {} });
    const [lng, lat] = ctx.vertices[2];
    ctx.moveVertex = { idx: 2, startLng: lng, startLat: lat, vLng: lng, vLat: lat, moved: false };
    ui.doVertexMove(enLL(11, 10)); // le coin (8, 8) tiré en (11, 10), sans endVertexMove
    const sommetsXY = (m: THREE.Mesh) => {
      const p = m.geometry.attributes.position as THREE.BufferAttribute;
      const vus = new Set<string>();
      for (let i = 0; i < p.count; i++) vus.add(`${(p.getX(i) + 0).toFixed(3)},${(p.getY(i) + 0).toFixed(3)}`);
      return [...vus].sort();
    };
    const attendus = ['0.000,0.000', '0.000,8.000', '11.000,10.000', '8.000,0.000'];
    const jupe = racine.children.find((m) => m.children.some((c) => c.name === 'ombre-jupe')) as THREE.Mesh;
    const batiment = racine.children.find((m) => m.children.some((c) => c.name === 'ombre-murs')) as THREE.Mesh;
    expect(jupe).toBeTruthy();
    for (const m of [jupe, jupe.children.find((c) => c.name === 'ombre-jupe'), batiment.children.find((c) => c.name === 'ombre-murs')] as THREE.Mesh[]) {
      expect(sommetsXY(m)).toEqual(attendus);
    }
    // le haut de la jupe au coin tiré touche le dessous de la dalle (même plan qu'avant le glissé)
    const p = jupe.geometry.attributes.position as THREE.BufferAttribute;
    let haut = -Infinity;
    for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i) - 11) < 1e-6 && Math.abs(p.getY(i) - 10) < 1e-6) haut = Math.max(haut, p.getZ(i));
    expect(jupe.position.z + haut).toBeCloseTo(dessus(racine, 10.99, 9.99), 2);
  });
  // Lot 67 — un coin tiré VERS LE BAS de la pente (au-delà de l'égout) : la dalle prolongée sur l'ancien plan passait sous le
  // haut des murs, qui la cachaient ; seul l'ancien rectangle restait visible, plus sombre, jusqu'au relâché. L'égout du
  // nouveau contour reste au haut des murs, comme au rendu complet.
  it('dalle vivante — pan 22° : un coin tiré sous l’égout garde le bas de la dalle au haut des murs', () => {
    const { ctx, racine } = monter({ ring: S, az: 180, tilt: 22 }, null, { productionAtelier: {} });
    vi.unstubAllGlobals();
    document.body.innerHTML = '<div><button id="rp9-obstacle"></button></div>';
    Object.assign(ctx, { closed: true, obstacleMode: false, environment: [], exclusionZones: [], selectedObsId: null });
    const carte = { getSource: () => undefined, getLayer: () => undefined, getCanvas: () => ({ style: {} }), on: () => {}, dragPan: { enable() {}, disable() {} }, queryRenderedFeatures: () => [] } as never;
    const ui = createObstaclesUi(ctx, { map: carte, recalc: vi.fn(), setStatus: () => {}, redrawTrace: () => {} });
    const dalle = () => racine.children.find((m) => m.name === 'dalle') as THREE.Mesh;
    const basMonde = (m: THREE.Mesh) => { const p = m.geometry.attributes.position as THREE.BufferAttribute; let b = Infinity; for (let i = 0; i < p.count; i++) b = Math.min(b, p.getZ(i)); return m.position.z + b; };
    const egout = basMonde(dalle());
    const idx = ctx.vertices.findIndex(([lng, lat]) => { const [x, y] = [enLL(8, 0)[0], enLL(8, 0)[1]]; return Math.abs(lng - x) < 1e-9 && Math.abs(lat - y) < 1e-9; });
    expect(idx).toBeGreaterThanOrEqual(0);
    const [lng, lat] = ctx.vertices[idx];
    ctx.moveVertex = { idx, startLng: lng, startLat: lat, vLng: lng, vLat: lat, moved: false };
    ui.doVertexMove(enLL(11, -3)); // le coin (8, 0), sur l'égout, tiré 3 m plus bas dans la pente
    expect(basMonde(dalle())).toBeCloseTo(egout, 3);
  });
  // Lot 66 — les ARÊTES colorées du pan actif (trait 3D posé à ras de la dalle, CALX94) gardaient l'ancien contour : l'ancien
  // bord restait tracé en gris pendant le glissé, à côté de la dalle neuve.
  it('dalle vivante — pan 22° : pendant le glissé d’un coin, les arêtes du pan suivent les nouveaux sommets, à ras de la dalle', () => {
    const { ctx, racine } = monter({ ring: S, az: 180, tilt: 22 }, null, { productionAtelier: {} });
    vi.unstubAllGlobals();
    document.body.innerHTML = '<div><button id="rp9-obstacle"></button></div>';
    Object.assign(ctx, { closed: true, obstacleMode: false, environment: [], exclusionZones: [], selectedObsId: null });
    const carte = { getSource: () => undefined, getLayer: () => undefined, getCanvas: () => ({ style: {} }), on: () => {}, dragPan: { enable() {}, disable() {} }, queryRenderedFeatures: () => [] } as never;
    const ui = createObstaclesUi(ctx, { map: carte, recalc: vi.fn(), setStatus: () => {}, redrawTrace: () => {} });
    const aretes = () => racine.children.filter((o) => o.type === 'Line') as THREE.Line[];
    expect(aretes()).toHaveLength(4);
    const leve = (() => { const q = aretes()[0].geometry.attributes.position as THREE.BufferAttribute; return q.getZ(0) - dessus(racine, q.getX(0), q.getY(0)); })();
    const [lng, lat] = ctx.vertices[2];
    ctx.moveVertex = { idx: 2, startLng: lng, startLat: lat, vLng: lng, vLat: lat, moved: false };
    ui.doVertexMove(enLL(11, 10)); // le coin (8, 8) tiré en (11, 10), sans endVertexMove
    const bouts = new Set<string>();
    for (const l of aretes()) {
      const q = l.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < q.count; i++) {
        bouts.add(`${(q.getX(i) + 0).toFixed(3)},${(q.getY(i) + 0).toFixed(3)}`);
        if (Math.abs(q.getX(i) - 11) < 1e-6) expect(q.getZ(i)).toBeCloseTo(dessus(racine, 10.99, 9.99) + leve, 2);
      }
    }
    expect([...bouts].sort()).toEqual(['0.000,0.000', '0.000,8.000', '11.000,10.000', '8.000,0.000']);
  });
  // ACAL2069 — en vue Plan, la dalle ne reçoit d'autre ombre que celle d'un vrai volume posé dessus : sur un toit à deux pans
  // (zone voisine DESSINÉE, chemin appendOtherZones, non couvert par scene3d.test.ts), seuls les obstacles projettent ; en 3D,
  // les porteurs invisibles des murs et des jupes des deux pans projettent aussi. Les dalles reçoivent toujours (ombre d'obstacle).
  for (const [nomJeu, opts] of [['atelier ERP', { productionAtelier: {} }], ['lien de confiance', { presentationClient: true }]] as const) {
    it.each([[0, false], [9.9, false], [10, true], [60, true]])(`ACAL2069 (${nomJeu}) — deux pans, pente de vue %s° : murs et jupes des deux pans projettent = %s, seuls les obstacles sinon`, (pente, portent) => {
      const { racine, image, vue } = monter(A(30, obs('x', 4, 2)), B(30, obs('y', 4, 6)), opts);
      vue.pente = pente; image();
      const projetants: THREE.Mesh[] = [];
      racine.traverse((m) => { if ((m as THREE.Mesh).isMesh && m.castShadow) projetants.push(m as THREE.Mesh); });
      const obstacles = boites(racine);
      expect(obstacles).toHaveLength(2);
      for (const b of obstacles) expect(projetants).toContain(b);
      expect(projetants.filter((m) => !obstacles.includes(m)).map((m) => m.name).sort())
        .toEqual(portent ? ['ombre-jupe', 'ombre-jupe', 'ombre-murs', 'ombre-murs'] : []);
      const dalles = racine.children.filter((m) => m.name === NOM_DALLE);
      expect(dalles).toHaveLength(2);
      for (const d of dalles) expect(d.receiveShadow).toBe(true);
    });
  }
  // ACAL1839 — l'habit client doit ARRIVER sur les panneaux de la scène (verre bleu nuit, cadre clair), pas seulement exister.
  it.each([['atelier ERP puis « Présenter »', { productionAtelier: {} }], ['lien de confiance', { presentationClient: true }]] as const)(
    'ACAL1839 (%s) — le panneau dessiné porte le verre et le cadre du jeu présentation ; l’atelier garde les siens', (nomJeu, opts) => {
      const { racine, scene, map } = monter({ ring: S, az: 180, tilt: 0 }, null, opts);
      const posee = { ...grille, count: 1, panels: [{ cx: 4, cy: 4 }] };
      scene.renderScene(packDe({ ring: S, az: 180, tilt: 0 }) as never, posee as never, 0, 'south', 1, false);
      const habit = () => {
        let m: THREE.MeshStandardMaterial[] | undefined;
        racine.traverse((o) => { const x = o as THREE.InstancedMesh; if (x.isInstancedMesh && Array.isArray(x.material) && x.material.length === 6) m = x.material as THREE.MeshStandardMaterial[]; });
        return { cadre: m![0].color.getHex(), metal: m![0].metalness, verre: m![4].map!.colorSpace === THREE.SRGBColorSpace };
      };
      const client = { cadre: TEINTES_PRESENTATION.cadre, metal: 0.2, verre: true };
      const atelier = { cadre: 0x9aa0aa, metal: 0.85, verre: false };
      if (nomJeu === 'lien de confiance') return expect(habit()).toEqual(client);
      expect(habit()).toEqual(atelier);
      poserPresentation(map as never, true);
      expect(habit()).toEqual(client);
      poserPresentation(map as never, false);
      expect(habit()).toEqual(atelier);
    });
  // ACAL2143 (replay 18, décision de la mission) — un obstacle hors de TOUT pan n'a plus de boîte (elle flottait à côté du
  // bâtiment) : l'atelier le nomme « À régler » à la place. L'ancien test attendait une boîte « à côté du bâtiment ».
  it('ACAL2143 — hors de toute dalle (position hors contour), aucune boîte : rien ne flotte à côté du bâtiment', () => {
    const { ctx, racine } = monter({ ring: S, az: 180, tilt: 0, obstacles: [obs('h', 12, 4), obs('d', 4, 4)] }, null, { productionAtelier: {} });
    expect(ctx.obstacleMeshes.has('h')).toBe(false);
    expect(ctx.obstacleMeshes.has('d')).toBe(true); // l'obstacle sur le pan garde sa boîte
    expect(boites(racine)).toHaveLength(1);
  });
});

// ACAL2143 (replay 18) — CAUSE : la duplication CAL73 posait la copie `widthM + 1` m À L'EST sans regarder le pan.
describe('ACAL2143 — dupliquer un obstacle le garde sur son pan', () => {
  const cos = Math.cos(33.5 * DEG2RAD);
  const pt = (x: number, y: number): LngLat => [-7.6 + x / (DEG2M * cos), 33.5 + y / DEG2M];
  const carre = (c: number): LngLat[] => [pt(-c, -c), pt(c, -c), pt(c, c), pt(-c, c)];
  const monterDup = (demiCote: number, x = 1.5) => {
    document.body.innerHTML = '<div><button id="rp9-obstacle"></button><button id="rp9-obs-duplicate"></button></div>';
    const [lng, lat] = pt(x, 0);
    const o = { id: 'obs-1', centerLng: lng, centerLat: lat, lengthM: 1.3, widthM: 1.3, heightM: 1, type: 'cheminee' };
    const ctx = { obstacles: [o], selectedObsId: 'obs-1', obstacleMode: false, environment: [], closed: true, vertices: carre(demiCote), activeAreaId: 'a1', areas: [] } as unknown as Ctx;
    const map = { getSource: () => undefined, getLayer: () => undefined, getCanvas: () => ({ style: {} }), on: () => {}, dragPan: { enable() {}, disable() {} }, queryRenderedFeatures: () => [] } as never;
    const statuts: string[] = [];
    createObstaclesUi(ctx, { map, recalc: () => {}, setStatus: (m: string) => statuts.push(m), redrawTrace: () => {} });
    const dupliquer = () => { ctx.selectedObsId = 'obs-1'; document.getElementById('rp9-obs-duplicate')!.click(); };
    return { ctx, statuts, dupliquer };
  };
  it('deux duplications près du bord est : chaque copie tient ENTIÈRE dans le pan (aucune hors du toit)', () => {
    const { ctx, dupliquer } = monterDup(3);
    dupliquer();
    dupliquer();
    expect(ctx.obstacles).toHaveLength(3);
    for (const o of ctx.obstacles) expect(obstacleDansLePan(o, ctx.vertices)).toBe(true);
  });
  it('aucune place sur le pan : la copie n’est PAS posée, et c’est dit', () => {
    const { ctx, statuts, dupliquer } = monterDup(1.5, 0); // 1,3 m au centre d'un pan de 3 m : aucune copie ne tient
    dupliquer();
    expect(ctx.obstacles).toHaveLength(1);
    expect(statuts.at(-1)).toContain('Copie non posée');
  });
  it('sans pan fermé, la copie reste posée à l’est comme avant', () => {
    const o = { centerLng: -7.6, centerLat: 33.5, lengthM: 1.3, widthM: 1.3 };
    expect(positionDeCopie(o, null)?.[0]).toBeGreaterThan(-7.6);
  });
});

// ACAL2143 — un obstacle déjà hors du contour : nommé « À régler », sélectionnable ; il ne retire rien mais garde son ombre (lane 50-i).
describe('ACAL2143 — un obstacle hors du toit est dit, garde son ombre et ne retire rien', () => {
  const cos = Math.cos(33.5 * DEG2RAD);
  const pt = (x: number, y: number): LngLat => [-7.6 + x / (DEG2M * cos), 33.5 + y / DEG2M];
  const pan: LngLat[] = [pt(-4, -4), pt(4, -4), pt(4, 4), pt(-4, 4)];
  const hors = { id: 'obs-9', centerLng: pt(9, 0)[0], centerLat: pt(9, 0)[1], lengthM: 1.3, widthM: 1.3, heightM: 2, type: 'cheminee' as const };
  it('la phrase « À régler : l’obstacle « … » est hors du toit » et un bouton qui SÉLECTIONNE (jamais ne supprime)', () => {
    document.body.innerHTML = '<div id="rp9-env-panel"></div>';
    const ctx = { obstacles: [hors], selectedObsId: null, closed: true, vertices: pan, activeAreaId: 'a1', areas: [{ id: 'a1', vertices: pan, obstacles: [] }] } as unknown as Ctx;
    const choisis: string[] = [];
    monterObjetsSite(ctx, { selectArea: () => {}, selectObstacle: (id) => choisis.push(id) });
    const alerte = document.getElementById('rp9-hors-toit')!;
    expect(alerte.hidden).toBe(false);
    expect(alerte.textContent).toContain('À régler : l\'obstacle « Cheminée 1,3 × 1,3 m » est hors du toit');
    // Lane 50-i — la phrase dit VRAI : son ombre est comptée, il ne retire aucun panneau (plus « il n'ombre ni … »).
    expect(alerte.textContent).toContain('D\'ici là, son ombre est comptée, mais il ne retire aucun panneau.');
    expect(alerte.textContent).not.toMatch(/n'ombre|aucun effet/);
    alerte.querySelector<HTMLButtonElement>('[data-regler]')!.click();
    expect(choisis).toEqual(['obs-9']);
    expect(ctx.obstacles).toHaveLength(1); // rien n'est supprimé
    expect(document.querySelectorAll('#rp9-objets-site [data-objet]')).toHaveLength(1); // la liste lue par l'ERP reste une ligne par obstacle
  });
  it('sur le pan, aucune alerte', () => {
    document.body.innerHTML = '<div id="rp9-env-panel"></div>';
    const dedans = { ...hors, centerLng: pt(0, 0)[0], centerLat: pt(0, 0)[1] };
    const ctx = { obstacles: [dedans], closed: true, vertices: pan, activeAreaId: 'a1', areas: [{ id: 'a1', vertices: pan, obstacles: [] }] } as unknown as Ctx;
    monterObjetsSite(ctx, { selectArea: () => {}, selectObstacle: () => {} });
    expect(document.getElementById('rp9-hors-toit')!.hidden).toBe(true);
  });
  // Lane 50-i — CHANGEMENT DE SPÉCIFICATION décidé (règle prudente) : un objet haut juste à côté du toit ombre réellement la
  // pose ; l'ignorer gonflerait la production. Hors du toit, l'obstacle GARDE son ombre, et ne retire toujours aucun panneau.
  it('hors du toit, il OMBRE (son ombre est comptée) mais ne retire aucun panneau ; ramené sur le pan, il ombre et retire', () => {
    const base = { shadeObstructions: [], environment: [], centroid: pt(0, 0), centroidLat: 33.5, vertices: pan, closed: true, areas: [{ id: 'a1', vertices: pan }] };
    const ombre = (o: typeof hors) => matriceOmbrageDesSources({ ...base, obstacles: [o] } as never, 6).factors;
    const dehors = ombre(hors);
    expect(dehors).not.toBeNull();
    expect(dehors!.flat().some((f) => f < 1)).toBe(true); // une ombre réelle, pas une matrice neutre
    expect(obstaclesSurLeToit([hors], pansDuToit(base as never))).toEqual([]); // ne retire rien
    const pres = { ...hors, centerLng: pt(3, 0)[0] };
    expect(ombre(pres)).not.toBeNull();
    expect(obstaclesSurLeToit([pres], pansDuToit(base as never))).toEqual([pres]);
  });
});

// Lot 65 — un obstacle appartient au pan qui CONTIENT SON CENTRE (dessin, déplacement, trame), jamais d'office au pan actif.
// Deux pans carrés de 16 m, à ~46 m l'un de l'autre ; le pan 2 (tracé en dernier) est actif.
describe('Lot 65 — l’obstacle rejoint le pan qui contient son centre', () => {
  const CENTRES: LngLat[] = [[-7.62, 33.59], [-7.6195, 33.59]];
  const milieu: LngLat = [-7.61975, 33.59]; // entre les deux pans : hors de tout pan
  beforeEach(() => {
    fakeMaps.length = 0; outilMonte.ctx = null; outilMonte.plan = false;
    setupDom();
    for (const id of ['rp9-obs-grid-spacing', 'rp9-obs-grid-cols', 'rp9-obs-grid-rows', 'rp9-obs-height']) document.body.appendChild(Object.assign(document.createElement('input'), { id }));
    document.body.appendChild(Object.assign(document.createElement('button'), { id: 'rp9-obs-grid-place' }));
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network'))));
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.resetModules(); });

  function tracer(map: FakeMap, [lng0, lat0]: LngLat) {
    vi.useFakeTimers();
    for (const [lng, lat] of squareCorners(16, lng0, lat0)) {
      map.fire('click', { lngLat: { lng, lat }, point: { x: 0, y: 0 } });
      vi.advanceTimersByTime(241);
    }
    vi.useRealTimers();
    (document.getElementById('rp9-finish') as HTMLButtonElement).click();
  }
  async function deuxPans(hydrate?: Record<string, unknown>) {
    const init = await loadTool();
    init({ maptilerKey: 'test', reducedMotion: true, roofType: createRoofTypeSelect(document), ...(hydrate ? { hydrate: hydrate as never } : {}),
      onApiReady: (a) => { api.doc = () => a.serializeLayout() as ReturnType<typeof serializeLayout>; api.moteur = () => a.entreeMoteur() as { affectations?: unknown } | null; } });
    const map = fakeMaps[0];
    if (hydrate) map.fire('load', {});
    const ctx = outilMonte.ctx!;
    if (!hydrate) {
      setBill('40000'); // besoin au-delà de la place : le compte est celui du toit, qu'un obstacle fait baisser
      tracer(map, CENTRES[0]);
      (document.getElementById('rp9-add-area') as HTMLButtonElement).click();
      tracer(map, CENTRES[1]);
    }
    const [p1, p2] = ctx.areas.map((a) => a.id);
    return { map, ctx, p1, p2 };
  }
  const api: { doc: () => ReturnType<typeof serializeLayout>; moteur: () => { affectations?: unknown } | null } = { doc: () => { throw new Error('outil non monté'); }, moteur: () => null };
  const zone = (_ctx: Ctx, id: string) => api.doc().zones.find((z) => z.id === id)!;
  const compte = (_ctx: Ctx, id: string) => Number(document.querySelector(`#rp9-areas-list [data-area-row="${id}"]`)?.textContent?.match(/(\d+) panneaux/)?.[1]); // la carte de zone
  const ids = (ctx: Ctx, id: string) => zone(ctx, id).obstacles.map((o) => o.id);
  const total = () => Number((document.getElementById('rp9-areas-total-panels')?.textContent ?? '').match(/\d+/)?.[0]);
  function dessiner(map: FakeMap, [lng, lat]: LngLat) {
    (document.getElementById('rp9-obstacle') as HTMLButtonElement).click();
    const d = 1.5 / 111320;
    map.fire('mousedown', { lngLat: { lng: lng - d, lat: lat - d }, point: { x: 0, y: 0 }, originalEvent: {}, preventDefault() {} });
    map.fire('mousemove', { lngLat: { lng: lng + d, lat: lat + d }, point: { x: 40, y: 40 } });
    map.fire('mouseup', { lngLat: { lng: lng + d, lat: lat + d }, point: { x: 40, y: 40 } });
  }

  it('dessiné dans le pan NON actif : il est à ce pan, son compte baisse, celui du pan actif ne bouge pas', async () => {
    const { map, ctx, p1, p2 } = await deuxPans();
    expect(ctx.activeAreaId).toBe(p2);
    const [avant1, avant2] = [compte(ctx, p1), compte(ctx, p2)];
    expect(avant1).toBeGreaterThan(0);
    dessiner(map, CENTRES[0]);
    const id = ctx.selectedObsId!;
    expect(ids(ctx, p1)).toEqual([id]);
    expect(ids(ctx, p2)).toEqual([]);
    expect(compte(ctx, p1)).toBeLessThan(avant1);
    expect(compte(ctx, p2)).toBe(avant2);
    expect(total()).toBe(compte(ctx, p1) + avant2);
  });

  it('hors de tout pan, à égale distance : au pan actif, les phrases « hors du toit » et « au plus proche »', async () => {
    const { map, ctx, p1, p2 } = await deuxPans();
    const [avant1, avant2] = [compte(ctx, p1), compte(ctx, p2)];
    dessiner(map, milieu);
    expect(ctx.activeAreaId).toBe(p2);
    expect(ids(ctx, p2)).toEqual([ctx.selectedObsId]);
    expect(ids(ctx, p1)).toEqual([]);
    expect([compte(ctx, p1), compte(ctx, p2)]).toEqual([avant1, avant2]);
    expect(document.getElementById('rp9-status')?.textContent)
      .toBe(`${MOTIF_OBSTACLE_HORS_PAN} Son centre n’est dans aucun pan : il est rangé au plus proche, ${ctx.areas[1].label}.`);
  });

  it('centre hors de tout pan : rangé au pan le PLUS PROCHE (ici le non actif), et c’est dit', async () => {
    const { map, ctx, p1, p2 } = await deuxPans();
    const [lng, lat] = CENTRES[0];
    dessiner(map, [lng + 14 / (DEG2M * Math.cos(lat * DEG2RAD)), lat]); // 6 m à l’est du pan 1, 24 m du pan 2
    expect(ctx.activeAreaId).toBe(p1);
    expect(ids(ctx, p1)).toEqual([ctx.selectedObsId]);
    expect(ids(ctx, p2)).toEqual([]);
    expect(document.getElementById('rp9-status')?.textContent).toContain(`rangé au plus proche, ${ctx.areas[0].label}.`);
  });

  it('déplacé d’un pan à l’autre : il change de pan, et les deux pans sont recalculés', async () => {
    const { map, ctx, p1, p2 } = await deuxPans();
    const [avant1, avant2] = [compte(ctx, p1), compte(ctx, p2)];
    dessiner(map, CENTRES[1]);
    const id = ctx.selectedObsId!;
    expect(compte(ctx, p2)).toBeLessThan(avant2);
    map.queryHits['rp9-obs'] = [{ properties: { id } }];
    const [[l0, b0], [l1, b1]] = CENTRES;
    map.fire('mousedown', { lngLat: { lng: l1, lat: b1 }, point: { x: 0, y: 0 }, originalEvent: {}, preventDefault() {} });
    map.fire('mousemove', { lngLat: { lng: l0, lat: b0 }, point: { x: 40, y: 0 } });
    map.fire('mouseup', { lngLat: { lng: l0, lat: b0 }, point: { x: 40, y: 0 } });
    expect(ids(ctx, p1)).toEqual([id]);
    expect(ids(ctx, p2)).toEqual([]);
    expect(compte(ctx, p1)).toBeLessThan(avant1);
    expect(compte(ctx, p2)).toBe(avant2);
  });

  // Rejeu 32 (point 2) — le pan choisi par un GESTE sur la carte (obstacle glissé vers l'autre pan, clic sur l'autre pan)
  // ne recadre plus la caméra : le fond de carte restait sous le doigt mais bougeait. « Voir » (la liste) recadre toujours.
  it('glissé vers l’autre pan, puis clic sur un pan : la caméra ne bouge pas ; « Voir » la recadre', async () => {
    const { map, ctx, p1, p2 } = await deuxPans();
    dessiner(map, CENTRES[1]);
    const id = ctx.selectedObsId!;
    const cadrages = () => map.jumpToCalls.length + map.easeToCalls.length + map.flyToCalls.length;
    const avant = cadrages();
    map.queryHits['rp9-obs'] = [{ properties: { id } }];
    const [[l0, b0], [l1, b1]] = CENTRES;
    map.fire('mousedown', { lngLat: { lng: l1, lat: b1 }, point: { x: 0, y: 0 }, originalEvent: {}, preventDefault() {} });
    map.fire('mousemove', { lngLat: { lng: l0, lat: b0 }, point: { x: 40, y: 0 } });
    map.fire('mouseup', { lngLat: { lng: l0, lat: b0 }, point: { x: 40, y: 0 } });
    expect(ctx.activeAreaId).toBe(p1);
    map.fire('click', { lngLat: { lng: l0, lat: b0 }, point: { x: 40, y: 0 } }); // le `click` qui suit le relâché (navigateur) : avalé
    expect(cadrages()).toBe(avant);
    map.queryHits['rp9-obs'] = [];
    map.fire('click', { lngLat: { lng: l1, lat: b1 }, point: { x: 0, y: 0 } });
    expect(ctx.activeAreaId).toBe(p2);
    expect(cadrages()).toBe(avant);
    (document.querySelector(`[data-area-select="${p1}"]`) as HTMLElement).click();
    expect(ctx.activeAreaId).toBe(p1);
    expect(cadrages()).toBeGreaterThan(avant);
  });

  it('une trame à cheval sur deux pans : chaque copie rejoint le pan qui contient son centre', async () => {
    const { map, ctx, p1, p2 } = await deuxPans();
    const [avant1, avant2] = [compte(ctx, p1), compte(ctx, p2)];
    dessiner(map, milieu); // hors de tout pan : reste au pan actif (2)
    const id = ctx.selectedObsId!;
    const ecart = (CENTRES[1][0] - CENTRES[0][0]) * DEG2M * Math.cos(milieu[1] * DEG2RAD);
    const champ = (i: string, v: string) => { (document.getElementById(i) as HTMLInputElement).value = v; };
    champ('rp9-obs-grid-spacing', String(ecart)); champ('rp9-obs-grid-cols', '2'); champ('rp9-obs-grid-rows', '1');
    (document.getElementById('rp9-obs-grid-place') as HTMLButtonElement).click();
    expect(ids(ctx, p1)).toEqual([id]); // le premier point de la trame garde l'id de l'original
    expect(ids(ctx, p2)).toHaveLength(1);
    expect(ids(ctx, p2)[0]).not.toBe(id);
    expect(compte(ctx, p1)).toBeLessThan(avant1);
    expect(compte(ctx, p2)).toBeLessThan(avant2);
    expect(document.getElementById('rp9-status')?.textContent).toMatch(/^2 obstacles posés en trame \(2 × 1, pas [\d,]+ m\)\.$/); // aucune copie « dépasse du pan »
  });

  it('un document relu avec un obstacle mal rattaché n’est PAS réécrit à l’ouverture', async () => {
    const { map, ctx, p1, p2 } = await deuxPans();
    dessiner(map, milieu);
    const doc = JSON.parse(JSON.stringify(api.doc())) as ReturnType<typeof serializeLayout>;
    const mal = doc.zones.find((z) => z.id === p2)!.obstacles[0];
    Object.assign(mal, { centerLng: CENTRES[0][0], centerLat: CENTRES[0][1] }); // au centre du pan 1, rangé au pan 2
    fakeMaps.length = 0; outilMonte.ctx = null; setupDom(); vi.resetModules();
    const relu = await deuxPans({ devis: { id: 7, geometrie: { roof_layout: doc }, cibleVendue: false } });
    expect(ids(relu.ctx, p2)).toEqual([mal.id]); // le document garde son rattachement
    expect(ids(relu.ctx, p1)).toEqual([]);
    // D-ACAL-317 — mais retraits, ombrage et moteur le comptent au pan de son centre.
    expect(obstaclesDuPan(relu.ctx, p1).map((o) => o.id)).toEqual([mal.id]);
    expect(obstaclesDuPan(relu.ctx, p2)).toEqual([]);
    const affectations = api.moteur()!.affectations as Record<string, string[]>;
    expect([affectations[p1], affectations[p2]]).toEqual([[mal.id], []]);
  });
  // Lot 65 (point 2) — premier pavage d'un pan à obstacle haut, « Enregistrer », puis « Voir » l'autre pan et revenir : le
  // document comparé (`empreinteSansVue` de l'ERP ignore pan actif, contour, épingle, `result`) reste celui enregistré.
  it('activer l’autre pan sans rien changer laisse le document tel qu’enregistré (table d’ombrage et vue du ciel comprises)', async () => {
    outilMonte.plan = true; // une vraie pose (géométrie émise), comme dans le navigateur
    const { map, ctx, p1, p2 } = await deuxPans();
    dessiner(map, CENTRES[1]);
    const hauteur = document.getElementById('rp9-obs-height') as HTMLInputElement;
    hauteur.value = '2'; hauteur.dispatchEvent(new Event('change'));
    expect(ctx.activeAreaId).toBe(p2);
    const comparable = () => JSON.parse(JSON.stringify(api.doc(), (k, v) => (['activeAreaId', 'outline', 'pin', 'result', 'computedAt'].includes(k) ? undefined : v)));
    const enregistre = comparable();
    expect(enregistre.zones.find((z: { id: string }) => z.id === p2).geometry.shadeTable).toBeTruthy(); // l'obstacle haut ombre ce pan
    (document.querySelector(`[data-area-select="${p1}"]`) as HTMLElement).click();
    expect(ctx.activeAreaId).toBe(p1);
    expect(comparable()).toEqual(enregistre);
    (document.querySelector(`[data-area-select="${p2}"]`) as HTMLElement).click();
    expect(comparable()).toEqual(enregistre);
  });
  // Lot 67 (d7) — un pan posé à un AUTRE pas entre rangées (site localisé après sa pose : la latitude du calcul a changé),
  // relu avec l'autre pan actif : « Voir » ce pan ne le repave pas (rangée basse, numéros, besoin de l'autre pan inchangés).
  it('activer un pan à plusieurs rangées posé à un autre pas ne le repave pas : document identique, aller et retour', async () => {
    outilMonte.plan = true;
    const { p1 } = await deuxPans();
    const doc = JSON.parse(JSON.stringify(api.doc())) as ReturnType<typeof serializeLayout>;
    const panneaux = doc.zones.find((z) => z.id === p1)!.geometry!.panels;
    const basse = Math.min(...panneaux.map((p) => p.cy));
    expect(new Set(panneaux.map((p) => p.cy.toFixed(3))).size).toBeGreaterThan(1); // plusieurs rangées
    for (const p of panneaux) if (Math.abs(p.cy - basse) < 1e-6) p.cy -= 0.12; // la rangée basse 12 cm plus bas : un pas plus long
    fakeMaps.length = 0; outilMonte.ctx = null; setupDom(); vi.resetModules();
    const relu = await deuxPans({ devis: { id: 7, geometrie: { roof_layout: doc }, cibleVendue: false } });
    expect(relu.ctx.activeAreaId).toBe(relu.p2);
    const comparable = () => JSON.parse(JSON.stringify(api.doc(), (k, v) => (['activeAreaId', 'outline', 'pin', 'result', 'computedAt', 'scene'].includes(k) ? undefined : v)));
    const enregistre = comparable();
    expect(enregistre.zones.find((z: { id: string }) => z.id === p1).geometry.panels).toEqual(JSON.parse(JSON.stringify(panneaux)));
    for (const id of [p1, relu.p2, p1]) {
      (document.querySelector(`[data-area-select="${id}"]`) as HTMLElement).click();
      expect(relu.ctx.activeAreaId).toBe(id);
      relu.ctx.areas.find((a) => a.id === id)!.renderPlan = null; // la scène (non montée ici) le remplace par la grille vivante (scene3d.ts)
      expect(comparable()).toEqual(enregistre);
    }
  });
  // ACAL2167 (D-ACAL-318, 22/12/2026) — pour un pan resté en automatique on ne stocke RIEN : son nombre est recalculé à
  // chaque ouverture, et le regarder ne modifie jamais le dossier. Hors comparaison : le pan actif et son contour (la vue).
  const voir = (id: string) => (document.querySelector(`[data-area-select="${id}"]`) as HTMLElement).click();
  const texteDoc = () => JSON.stringify(api.doc(), (k, v) => (['activeAreaId', 'outline', 'pin', 'result', 'computedAt'].includes(k) ? undefined : v));
  async function rouvrir(doc: unknown) {
    fakeMaps.length = 0; outilMonte.ctx = null; setupDom(); vi.resetModules();
    return deuxPans({ devis: { id: 7, geometrie: { roof_layout: doc }, cibleVendue: false } });
  }
  it('ACAL2167 — pan automatique : aucun nombre dans le document, sélectionner puis quitter le laisse identique octet pour octet', async () => {
    outilMonte.plan = true;
    const { p1, p2 } = await deuxPans();
    const doc = JSON.parse(JSON.stringify(api.doc())) as ReturnType<typeof serializeLayout>;
    for (const z of doc.zones) { expect(z.neededAuto).toBe(true); expect(z).not.toHaveProperty('neededPanels'); }
    await rouvrir(doc);
    const avant = texteDoc();
    for (const id of [p1, p2, p1]) { voir(id); expect(texteDoc()).toBe(avant); }
  });
  it.each([0, 4e-14])('ACAL2167 — un document ancien qui porte ce nombre (poussière de kWc : %s) est lu sans effet, et le garde tel quel tant que le pan n’est pas édité', async (ecart) => {
    outilMonte.plan = true;
    const { p1, p2 } = await deuxPans();
    const doc = JSON.parse(JSON.stringify(api.doc())) as ReturnType<typeof serializeLayout>;
    const ancien = JSON.parse(JSON.stringify(doc)) as ReturnType<typeof serializeLayout>;
    for (const z of ancien.zones) { z.neededPanels = 3; z.geometry!.kwc += ecart; } // 16,560000000000002 kWc pour 16,56 : la même pose
    const { map, ctx } = await rouvrir(ancien);
    const nombres = () => api.doc().zones.map((z) => [z.id, z.neededPanels]);
    const ouvert = texteDoc(); // sans geste : le document relu, donc la même empreinte au serveur
    if (!ecart) expect(JSON.parse(ouvert).zones).toEqual(JSON.parse(JSON.stringify(ancien.zones, (k, v) => (['result', 'computedAt'].includes(k) ? undefined : v))));
    for (const id of [p1, p2, p1]) { voir(id); expect(ctx.neededAuto).toBe(true); expect(ctx.neededPanels).not.toBe(3); expect(texteDoc()).toBe(ouvert); }
    expect(nombres()).toEqual([[p1, 3], [p2, 3]]);
    dessiner(map, CENTRES[0]); // un vrai geste sur ce pan : son ancien nombre part, celui de l'autre reste
    expect(nombres()).toEqual([[p1, undefined], [p2, 3]]);
  });
  it('ACAL2167 — un nombre choisi à la main reste écrit et relu tel quel', async () => {
    outilMonte.plan = true;
    const { p1, p2 } = await deuxPans();
    const champ = document.getElementById('rp9-need-input') as HTMLInputElement;
    champ.value = '4'; champ.dispatchEvent(new Event('input'));
    const doc = JSON.parse(JSON.stringify(api.doc())) as ReturnType<typeof serializeLayout>;
    expect(doc.zones.map((z) => [z.id, z.neededAuto, z.neededPanels])).toEqual([[p1, true, undefined], [p2, false, 4]]);
    await rouvrir(doc);
    for (const id of [p1, p2]) { voir(id); expect(api.doc().zones.find((z) => z.id === p2)).toMatchObject({ neededAuto: false, neededPanels: 4 }); }
  });
  // Même règle pour la pose : un pan que le document porte SANS géométrie, choisi par « Voir », se calcule pour l'écran seul.
  it.each(['flat', 'pitched'])('ACAL2167 — pan (%s) sans pose au document : le regarder n’écrit rien, un geste d’édition écrit sa pose', async (roofType) => {
    outilMonte.plan = true;
    const { p1, p2 } = await deuxPans();
    const doc = JSON.parse(JSON.stringify(api.doc())) as ReturnType<typeof serializeLayout>;
    const sans = doc.zones.find((z) => z.id === p1)!;
    delete sans.geometry; delete sans.result;
    if (roofType === 'pitched') Object.assign(sans, { roofType, pitchDeg: 22, facingAzimuthDeg: 135 });
    const { map, ctx } = await rouvrir(doc);
    const avant = texteDoc();
    const pose = () => api.doc().zones.find((z) => z.id === p1)!;
    for (const id of [p1, p2, p1]) {
      voir(id);
      expect(texteDoc()).toBe(avant);
      expect(pose()).not.toHaveProperty('geometry'); expect(pose()).not.toHaveProperty('result');
    }
    expect(ctx.layoutPlan!.grid.panels.length).toBeGreaterThan(0); // l'écran, lui, montre une pose calculée
    dessiner(map, CENTRES[0]);
    const posee = JSON.stringify(pose().geometry);
    expect(pose().geometry!.panels.length).toBeGreaterThan(0);
    voir(p2);
    expect(JSON.stringify(pose().geometry)).toBe(posee); // et le quitter ensuite la garde
  });
  // Ce que l'écran compte comme POSÉ est ce que le document enregistre, à tout moment.
  const enregistres = () => { const d = api.doc(); const n = d.zones.reduce((t, z) => t + (z.geometry?.count ?? 0), 0); expect(d.result!.panels).toBe(n); return n; };
  async function pan1SansPose(actif?: 'p1') {
    const { p1, p2 } = await deuxPans();
    const doc = JSON.parse(JSON.stringify(api.doc())) as ReturnType<typeof serializeLayout>;
    const sans = doc.zones.find((z) => z.id === p1)!;
    delete sans.geometry; delete sans.result; delete (doc as { result?: unknown }).result; // le total stocké comptait les deux pans
    if (actif) doc.activeAreaId = p1;
    return { ...(await rouvrir(doc)), p1, p2 };
  }
  const garder = (id: string) => document.querySelector<HTMLElement>(`[data-area-garder="${id}"]`);
  it.each([null, '3000'])('ACAL2167 — pan sans pose regardé (facture tapée : %s) : total affiché == total du document, avant et après « Garder cette pose »', async (facture) => {
    outilMonte.plan = true;
    const { p1, p2 } = await pan1SansPose();
    const avant = total();
    expect(avant).toBeGreaterThan(0); expect(avant).toBe(enregistres());
    voir(p1);
    if (facture) setBill(facture);
    expect(total()).toBe(enregistres());
    if (!facture) {
      expect(total()).toBe(avant);
      expect(document.querySelector(`[data-area-row="${p1}"]`)!.textContent).toMatch(/Aucune pose enregistrée · proposition de \d+ panneaux, non comptée/);
    }
    garder(p1)?.click();
    expect(garder(p1)).toBeNull();
    expect(total()).toBe(enregistres());
    expect(total()).toBeGreaterThan(facture ? 0 : avant);
    expect(zone(null as never, p1).geometry!.count).toBeGreaterThan(0); // la pose du pan est enregistrée
    voir(p2);
    expect(total()).toBe(enregistres());
    expect(zone(null as never, p1).geometry!.count).toBeGreaterThan(0);
  });
  it('ACAL2167 — pan sans pose déjà actif à l’ouverture : ouvrir n’écrit rien et ne compte rien, le quitter non plus', async () => {
    outilMonte.plan = true;
    const { ctx, p1, p2 } = await pan1SansPose('p1');
    expect(ctx.activeAreaId).toBe(p1);
    const ouvert = texteDoc();
    expect(zone(ctx, p1)).not.toHaveProperty('geometry');
    expect(total()).toBe(enregistres()); expect(garder(p1)).not.toBeNull();
    voir(p2);
    expect(texteDoc()).toBe(ouvert); expect(total()).toBe(enregistres());
    expect(ctx.areas.find((a) => a.id === p1)).toMatchObject({ result: null, renderPlan: null }); // la carte ne le dessine pas posé
  });
  it.each(['relu, pan regardé', 'relu, obstacle posé', 'neuf'])('ACAL2167 — nombre de panneaux tapé (dossier %s) : total affiché == total du document', async (cas) => {
    outilMonte.plan = true;
    const neuf = await deuxPans(), { p1, p2 } = neuf;
    const { map, ctx } = cas === 'neuf' ? neuf : await rouvrir(JSON.parse(JSON.stringify(api.doc())));
    if (cas === 'relu, obstacle posé') dessiner(map, CENTRES[0]); else voir(p1);
    const champ = document.getElementById('rp9-need-input') as HTMLInputElement;
    champ.value = '5'; champ.dispatchEvent(new Event('input'));
    for (const id of [p1, p2]) {
      if (ctx.activeAreaId !== id) voir(id);
      expect(zone(ctx, p1)).toMatchObject({ neededAuto: false, neededPanels: 5, geometry: { count: 5 } });
      expect(total()).toBe(enregistres());
    }
  });
  it('ACAL2167 — document vierge (aucun pan posé) : sa première pose automatique est comptée ET enregistrée', async () => {
    outilMonte.plan = true;
    const { p1, p2 } = await deuxPans();
    const doc = JSON.parse(JSON.stringify(api.doc())) as ReturnType<typeof serializeLayout>;
    for (const z of doc.zones) { delete z.geometry; delete z.result; }
    await rouvrir(doc);
    for (const id of [p1, p2]) { voir(id); expect(total()).toBeGreaterThan(0); expect(total()).toBe(enregistres()); }
  });
});

// Rejeu 32 — toit à deux pans fermé : un clic (souris, ou tap au doigt, même `click` de MapLibre) sur l'AUTRE pan ne le
// choisissait pas — seul un obstacle se choisissait ; la zone active ne changeait qu'en y dessinant un obstacle.
// OBS-VAL — une cote absurde était REMPLACÉE sans un mot (500 m → 30, 0 → 0,5, hauteur négative → effacée).
describe('OBS-VAL — une cote hors bornes est refusée et dite sous son champ', () => {
  const champ = (id: string) => `<label class="block"><input type="text" id="${id}" /></label>`;
  const monter = () => {
    document.body.innerHTML = `<div><button id="rp9-obstacle"></button></div><div id="rp9-obs-edit">${champ('rp9-obs-length')}${champ('rp9-obs-width')}${champ('rp9-obs-height')}</div>`;
    const o = { id: 'obs-1', centerLng: -7.6, centerLat: 33.5, lengthM: 2, widthM: 3, heightM: 1.2 };
    const autre = { ...o, id: 'obs-2' };
    const compte = { historique: 0, calculs: 0, statuts: [] as string[] };
    const ctx = { obstacles: [o, autre], selectedObsId: 'obs-1', obstacleMode: false, environment: [], closed: false, vertices: [], activeAreaId: 'a1', areas: [], pushWorkshopHistory: () => { compte.historique += 1; } } as unknown as Ctx;
    const clics: ((e: unknown) => void)[] = [];
    const map = { getSource: () => undefined, getLayer: () => undefined, getCanvas: () => ({ style: {} }), on: (ev: string, fn: (e: unknown) => void) => { if (ev === 'click') clics.push(fn); }, dragPan: { enable() {}, disable() {} }, queryRenderedFeatures: () => [] } as never;
    const ui = createObstaclesUi(ctx, { map, recalc: () => { compte.calculs += 1; }, setStatus: (m: string) => compte.statuts.push(m), redrawTrace: () => {} });
    const el = (id: string) => document.getElementById(id) as HTMLInputElement;
    const saisir = (id: string, v: string) => { el(id).value = v; el(id).dispatchEvent(new window.Event('change')); };
    const phrase = (id: string) => el(id).parentElement!.querySelector('[role="alert"]')?.textContent ?? '';
    const cliquer = () => clics.forEach((f) => f({ lngLat: { lng: -7.6, lat: 33.5 } }));
    return { ctx, ui, compte, el, saisir, phrase, cliquer };
  };
  it.each([
    ['rp9-obs-length', '500', 'La longueur doit être entre 0,5 m et 30 m.', '2,0'],
    ['rp9-obs-width', '0', 'La largeur doit être entre 0,5 m et 30 m.', '3,0'],
    ['rp9-obs-width', '-2', 'La largeur doit être entre 0,5 m et 30 m.', '3,0'],
    ['rp9-obs-length', '', 'La longueur doit être entre 0,5 m et 30 m.', '2,0'],
    ['rp9-obs-height', '500', 'La hauteur doit être entre 0,1 m et 30 m.', '1,2'],
    ['rp9-obs-height', '-1', 'La hauteur doit être entre 0,1 m et 30 m.', '1,2'],
    ['rp9-obs-height', 'abc', 'La hauteur doit être entre 0,1 m et 30 m.', '1,2'],
  ])('%s = « %s » : refusé, la valeur reste, rien n’est recalculé', (id, saisie, bornes, garde) => {
    const { ctx, compte, el, saisir, phrase } = monter();
    saisir(id, saisie);
    expect(phrase(id)).toContain(bornes);
    expect(phrase(id)).toContain('La valeur précédente est gardée.');
    expect(el(id).value).toBe(garde);
    expect(el(id).getAttribute('aria-invalid')).toBe('true');
    expect(ctx.obstacles[0]).toMatchObject({ lengthM: 2, widthM: 3, heightM: 1.2 });
    expect(compte).toMatchObject({ historique: 0, calculs: 0 });
  });
  it('la phrase disparaît à la saisie valide suivante ; la hauteur vidée reste permise', () => {
    const { ctx, saisir, phrase, el } = monter();
    saisir('rp9-obs-length', '500');
    saisir('rp9-obs-length', '4,5');
    expect(phrase('rp9-obs-length')).toBe('');
    expect(el('rp9-obs-length').hasAttribute('aria-invalid')).toBe(false);
    expect(ctx.obstacles[0].lengthM).toBe(4.5);
    saisir('rp9-obs-height', '');
    expect(phrase('rp9-obs-height')).toBe('');
    expect(ctx.obstacles[0].heightM).toBeUndefined();
  });
  it('choisir un autre obstacle efface la phrase', () => {
    const { ui, saisir, phrase } = monter();
    saisir('rp9-obs-width', '99');
    ui.selectObstacle('obs-2');
    expect(phrase('rp9-obs-width')).toBe('');
  });
  it('un rayon hors bornes ne pose rien et le dit sous le champ du rayon', () => {
    const { ctx, ui, el, saisir, cliquer } = monter();
    ui.armerTrace('cercle');
    saisir('rp9-obs-rayon', '40');
    cliquer();
    expect(ctx.obstacles).toHaveLength(2);
    const bloc = el('rp9-obs-rayon').closest('label')!.parentElement!;
    expect(bloc.textContent).toContain('Le rayon doit être entre 0,25 m et 15 m.');
    saisir('rp9-obs-rayon', '1');
    expect(bloc.textContent).not.toContain('Le rayon doit être');
  });
});

// OBS-GRAND — un obstacle plus grand que le toit était accepté sans un mot.
describe('OBS-GRAND — un obstacle plus grand que son pan est dit, ou refusé à la saisie', () => {
  const cos = Math.cos(33.5 * DEG2RAD);
  const pt = (x: number, y: number): LngLat => [-7.6 + x / (DEG2M * cos), 33.5 + y / DEG2M];
  const pan: LngLat[] = [pt(-2, -2), pt(2, -2), pt(2, 2), pt(-2, 2)]; // 4 m sur 4 m
  const monter = (lengthM: number, widthM: number) => {
    document.body.innerHTML = '<div id="rp9-obs-edit"><label class="block"><input id="rp9-obs-length" /></label><label class="block"><input id="rp9-obs-width" /></label></div>';
    const [lng, lat] = pt(0, 0);
    const ctx = { obstacles: [{ id: 'obs-1', centerLng: lng, centerLat: lat, lengthM, widthM }], selectedObsId: 'obs-1', obstacleMode: false, environment: [], closed: true, vertices: pan, activeAreaId: 'a1', areas: [] } as unknown as Ctx;
    const map = { getSource: () => undefined, getLayer: () => undefined, getCanvas: () => ({ style: {} }), on: () => {}, dragPan: { enable() {}, disable() {} }, queryRenderedFeatures: () => [] } as never;
    createObstaclesUi(ctx, { map, recalc: () => {}, setStatus: () => {} , redrawTrace: () => {} }).selectObstacle('obs-1');
    const saisir = (id: string, v: string) => { const e = document.getElementById(id) as HTMLInputElement; e.value = v; e.dispatchEvent(new window.Event('change')); };
    const avis = () => document.getElementById('rp9-obs-avis')?.textContent ?? '';
    return { ctx, saisir, avis };
  };
  it('qui tient sur le pan : aucune phrase', () => {
    expect(monter(1, 1).avis()).toBe('');
  });
  it('plus grand sur une seule dimension : accepté, et dit ; la phrase part quand la cote redevient juste', () => {
    const { ctx, saisir, avis } = monter(1, 1);
    saisir('rp9-obs-length', '6');
    expect(ctx.obstacles[0].lengthM).toBe(6);
    expect(avis()).toContain('Cet obstacle est plus grand que le pan');
    saisir('rp9-obs-length', '1');
    expect(avis()).toBe('');
  });
  it('plus grand sur les deux dimensions à la saisie : refusé sous le champ, la valeur reste', () => {
    const { ctx, saisir } = monter(6, 1);
    saisir('rp9-obs-width', '6');
    expect(ctx.obstacles[0].widthM).toBe(1);
    expect(document.getElementById('rp9-obs-width-refus')!.textContent).toContain('plus grand que le pan sur ses deux côtés');
  });
  it('dessiné sur tout le pan : « aucun panneau n’y tiendra », et on peut encore le réduire', () => {
    const { ctx, saisir, avis } = monter(8, 8);
    expect(avis()).toContain('Cet obstacle couvre tout le pan. Aucun panneau n’y tiendra.');
    saisir('rp9-obs-width', '6');
    expect(ctx.obstacles[0].widthM).toBe(6);
  });
});

// OBS-CHEVAUCHE — deux obstacles superposés, ou un obstacle à cheval sur deux pans, étaient acceptés sans un mot.
describe('OBS-CHEVAUCHE — un recouvrement ou un débord sur le pan voisin est dit', () => {
  const cos = Math.cos(33.5 * DEG2RAD);
  const pt = (x: number, y: number): LngLat => [-7.6 + x / (DEG2M * cos), 33.5 + y / DEG2M];
  const pan = (x0: number, x1: number): LngLat[] => [pt(x0, -3), pt(x1, -3), pt(x1, 3), pt(x0, 3)];
  const obs = (id: string, x: number) => ({ id, centerLng: pt(x, 0)[0], centerLat: pt(x, 0)[1], lengthM: 1, widthM: 1 });
  const avis = (...xs: number[]) => {
    document.body.innerHTML = '<div id="rp9-obs-edit"></div>';
    const obstacles = xs.map((x, i) => obs(`obs-${i + 1}`, x));
    const areas = [{ id: 'a1', vertices: pan(-6, 0), obstacles: [] }, { id: 'a2', vertices: pan(0, 6), obstacles: [] }];
    const ctx = { obstacles, selectedObsId: 'obs-1', obstacleMode: false, environment: [], closed: true, vertices: pan(-6, 0), activeAreaId: 'a1', areas } as unknown as Ctx;
    const map = { getSource: () => undefined, getLayer: () => undefined, getCanvas: () => ({ style: {} }), on: () => {}, dragPan: { enable() {}, disable() {} }, queryRenderedFeatures: () => [] } as never;
    createObstaclesUi(ctx, { map, recalc: () => {}, setStatus: () => {}, redrawTrace: () => {} }).selectObstacle('obs-1');
    return document.getElementById('rp9-obs-avis')?.textContent ?? '';
  };
  it('seuls et entiers sur leur pan : rien', () => {
    expect(avis(-3, -1.5)).toBe('');
  });
  it('deux obstacles qui se recouvrent, même exactement superposés', () => {
    expect(avis(-3, -2.5)).toBe('Cet obstacle en recouvre un autre.');
    expect(avis(-3, -3)).toBe('Cet obstacle en recouvre un autre.');
  });
  it('à cheval sur deux pans : compté sur un seul, et c’est dit', () => {
    expect(avis(-0.2)).toBe('Cet obstacle déborde sur le pan voisin. Il est compté sur ce pan seulement.');
  });
});
