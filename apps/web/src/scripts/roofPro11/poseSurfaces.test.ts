// CALX123 — la SAISIE GÉOMÉTRIQUE d'un champ au sol dans l'atelier : le contour tracé
// devient `vertices` + `contourM` (la MÊME surface, dite deux fois), aucune valeur non
// saisie n'est écrite, et AUCUN pas inter-rangées n'est calculé côté client.
import { describe, expect, it } from 'vitest';
import {
  aireAnneauM2,
  champARecalculer,
  PHRASE_CHAMP_A_RECALCULER,
  construireChampSolPose,
  construireFacadePose,
  construireMaillagesPose,
  construireOmbrierePose,
  contourMetres,
  creerChampSol,
  creerFacade,
  creerOmbriere,
  surfacePosableFacadeM2,
  emettreSurfacesPose,
  lireSurfacesPose,
  modulesPoses,
  monterAtelierPose,
  engineDepuisReponseMoteur,
  normaliserSurfacePose,
  origineContour,
  pasInterRangeeAffiche,
  prochainRang,
  PLAFOND_APPUIS_DESSINES,
  positionsAppuis,
  type SurfacePose,
} from './poseSurfaces';
import { geodesicAreaM2, type LngLat } from '../../lib/roof';
import { azimutNormaleArete } from './snap';
// CALX126 — la table du site vit dans `panStats.ts` ; elle est testée ici avec les
// surfaces de pose qui l'alimentent.
import { computePanStats, computeSiteStats, htmlTableSite } from './panStats';
import { type ModuleDocument } from './moduleSelect';
import { panDeTest, racineDepot, ctxDeBase } from './harnaisAtelier';
import { serialiserDocumentAtelier } from './hydratation'; // ACAL1412
import { uniformSetbacks } from '../../lib/roofPro2'; // ACAL1412
import { emptyCurve } from '../../lib/applianceConsumption'; // ACAL1412
import { type Ctx } from './context'; // ACAL1412
import { readFileSync } from 'node:fs'; // ACAL918
import { join } from 'node:path'; // ACAL918
import { JSDOM } from 'jsdom'; // ACAL918
import { vi } from 'vitest'; // ACAL918
import { partageDuChamp, type PartageDuChamp } from './recouvrementPans'; // P102-01
import { type AreaRecord } from './types';
import { type AreaResult } from '../../lib/roofAreas';
import * as THREE from 'three'; // J1 (lot 25)
import { versRepereRangees } from './numerotation'; // J1 (lot 25) — la rotation de la demande, aucune copie

const DEG = Math.PI / 180;

/** Un rectangle d'environ `largeurM` × `hauteurM` autour de Casablanca (anneau OUVERT,
 *  même convention que `ctx.vertices`). */
function rectangle(largeurM: number, hauteurM: number, lat = 33.55, lng = -7.6): LngLat[] {
  const dLat = hauteurM / 111320;
  const dLng = largeurM / (111320 * Math.cos((lat * Math.PI) / 180));
  return [
    [lng, lat],
    [lng + dLng, lat],
    [lng + dLng, lat + dLat],
    [lng, lat + dLat],
  ];
}

describe('CALX123 — le contour tracé donne vertices ET contourM, et ils disent la même surface', () => {
  it('l’aire du contour en mètres égale l’aire géodésique du tracé à 10⁻³ près', () => {
    for (const [l, h] of [[40, 25], [120, 80], [300, 220]]) {
      const anneau = rectangle(l, h);
      const contourM = contourMetres(anneau);
      expect(contourM).not.toBeNull();
      const aireM = aireAnneauM2(contourM);
      const aireGeo = geodesicAreaM2(anneau);
      expect(Math.abs(aireM - aireGeo) / aireGeo).toBeLessThan(1e-3);
    }
  });

  it('la surface écrite porte les DEUX contours, et `areaM2` est mesurée sur le tracé', () => {
    const anneau = rectangle(100, 50);
    const v = creerChampSol({ id: 'sol-1', vertices: anneau });
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.surface.kind).toBe('sol');
    expect(v.surface.vertices).toHaveLength(4);
    expect(v.surface.contourM).toHaveLength(4);
    const aireContour = aireAnneauM2(v.surface.contourM);
    expect(Math.abs((v.surface.areaM2 as number) - aireContour) / aireContour).toBeLessThan(1e-3);
  });

  it('un contour de moins de trois coins est REFUSÉ en nommant le champ « contour »', () => {
    const v = creerChampSol({ id: 'sol-1', vertices: [[-7.6, 33.55], [-7.599, 33.55]] });
    expect(v.ok).toBe(false);
    if (v.ok) return;
    expect(v.champ).toBe('contour');
    expect(v.motif).toContain('trois coins');
  });

  it('un contour sans aire (coins alignés) est REFUSÉ, jamais enregistré à moitié', () => {
    const v = creerChampSol({
      id: 'sol-1',
      vertices: [[-7.6, 33.55], [-7.599, 33.55], [-7.598, 33.55]],
    });
    expect(v.ok).toBe(false);
    if (v.ok) return;
    expect(v.champ).toBe('contour');
  });

  it('un identifiant vide est REFUSÉ en nommant le champ « identifiant »', () => {
    const v = creerChampSol({ id: '   ', vertices: rectangle(50, 50) });
    expect(v.ok).toBe(false);
    if (v.ok) return;
    expect(v.champ).toBe('identifiant');
  });
});

describe('CALX123 — aucune valeur de pente n’est écrite tant qu’elle n’est pas saisie', () => {
  it('sans pente saisie, `terrainSlopeDeg` est ABSENTE (jamais 0) et le manque est nommé', () => {
    const v = creerChampSol({ id: 'sol-1', vertices: rectangle(80, 60) });
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect('terrainSlopeDeg' in v.surface).toBe(false);
    expect(v.surface.terrainSlopeDeg).toBeUndefined();
    expect(v.nonSaisi).toContain('pente du terrain');
  });

  it('pente saisie à 0 ⇒ écrite telle quelle (0 saisi n’est pas 0 supposé)', () => {
    const v = creerChampSol({ id: 'sol-1', vertices: rectangle(80, 60), penteTerrainDeg: 0 });
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.surface.terrainSlopeDeg).toBe(0);
    expect(v.nonSaisi).not.toContain('pente du terrain');
  });

  it('azimut de rangée et inclinaison suivent la même règle, chacun nommé quand il manque', () => {
    const v = creerChampSol({ id: 'sol-1', vertices: rectangle(80, 60), azimutRangeeDeg: 180 });
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.surface.rowAzimuthDeg).toBe(180);
    expect('tiltDeg' in v.surface).toBe(false);
    expect(v.nonSaisi).toContain('inclinaison des tables');
  });
});

describe('CALX123 — aucun pas inter-rangées n’est calculé dans le builder', () => {
  it('la surface écrite ne porte AUCUN plan moteur tant que le moteur n’a pas répondu', () => {
    const v = creerChampSol({ id: 'sol-1', vertices: rectangle(200, 120), inclinaisonDeg: 25 });
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.surface.engine).toBeUndefined();
    expect(modulesPoses(v.surface)).toBeNull();
  });

  it('le pas affiché est celui du moteur ; sans lui, la cellule reste VIDE', () => {
    const contour = rectangle(200, 120);
    const v = creerChampSol({ id: 'sol-1', vertices: contour, inclinaisonDeg: 25 });
    if (!v.ok) throw new Error('la saisie aurait dû être acceptée');
    // Plan du moteur SANS pas publié (moins de deux rangées) : rien n'est déduit.
    expect(pasInterRangeeAffiche({ ...v.surface, engine: { modules: 12 } })).toBeNull();
    // Plan du moteur AVEC pas publié : on affiche exactement ce qu'il a rendu.
    expect(pasInterRangeeAffiche({ ...v.surface, engine: { modules: 120, rowPitchM: 5.4 } })).toBe(5.4);
    // La géométrie saisie (inclinaison, aire) ne fabrique aucun pas par elle-même.
    expect(pasInterRangeeAffiche(v.surface)).toBeNull();
  });

  it('les modules posés sont ceux du moteur, jamais recomptés', () => {
    const surface: SurfacePose = {
      kind: 'sol',
      id: 'sol-1',
      areaM2: 5000,
      engine: { modules: 312, rowPitchM: 5.4 },
    };
    expect(modulesPoses(surface)).toBe(312);
    // Une surface deux fois plus grande SANS nouveau plan moteur garde le même compte.
    expect(modulesPoses({ ...surface, areaM2: 10000 })).toBe(312);
  });
});

describe('CALX123 — ce qui voyage par le document', () => {
  it('aucune surface ⇒ AUCUNE clé (le document repart inchangé)', () => {
    expect(emettreSurfacesPose([])).toEqual({});
    expect(emettreSurfacesPose(undefined)).toEqual({});
  });

  it('la clé `poseSurfaces` porte une COPIE, jamais la référence vivante de l’atelier', () => {
    const v = creerChampSol({ id: 'sol-1', vertices: rectangle(60, 40), penteTerrainDeg: 3 });
    if (!v.ok) throw new Error('la saisie aurait dû être acceptée');
    const doc = emettreSurfacesPose([v.surface]);
    expect(doc.poseSurfaces).toHaveLength(1);
    (doc.poseSurfaces as SurfacePose[])[0].vertices![0][0] = 999;
    expect(v.surface.vertices![0][0]).not.toBe(999);
  });

  it('aller-retour : ce qui est écrit se relit à l’identique', () => {
    const v = creerChampSol({
      id: 'sol-1',
      label: 'Parcelle nord',
      vertices: rectangle(150, 90),
      buildingId: 'bat-A',
      penteTerrainDeg: 4.5,
      azimutRangeeDeg: 180,
      inclinaisonDeg: 25,
    });
    if (!v.ok) throw new Error('la saisie aurait dû être acceptée');
    const relu = lireSurfacesPose(emettreSurfacesPose([v.surface]));
    expect(relu).toHaveLength(1);
    expect(relu[0]).toEqual(v.surface);
  });

  it('une entrée illisible du document est IGNORÉE, jamais « réparée »', () => {
    expect(normaliserSurfacePose({ kind: 'toit', id: 'x' })).toBeNull();
    expect(normaliserSurfacePose({ kind: 'sol', id: '  ' })).toBeNull();
    expect(lireSurfacesPose({ poseSurfaces: [{ kind: 'sol' }, null, 7] })).toEqual([]);
    expect(lireSurfacesPose({})).toEqual([]);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// CALX124 — l'ombrière, poteaux compris.
// ─────────────────────────────────────────────────────────────────────────────

const ORIGINE_SCENE: LngLat = [-7.6, 33.55];

/** Une ombrière valide, avec ce que le test veut bien lui saisir. */
function ombriere(saisie: Partial<Parameters<typeof creerOmbriere>[0]> = {}) {
  const v = creerOmbriere({
    id: 'omb-1',
    vertices: rectangle(20, 10),
    inclinaisonDeg: 10,
    ...saisie,
  });
  if (!v.ok) throw new Error(`saisie refusée : ${v.motif}`);
  return v;
}

/** Un plan moteur minimal : deux tables posées dans le repère de la surface. */
const PLAN_MOTEUR = {
  modules: 24,
  rowPitchM: 4,
  tables: [
    { x0: -8, x1: -2, y0: -3, y1: 0 },
    { x0: 2, x1: 8, y0: -3, y1: 0 },
  ],
};

describe('CALX124 — sans hauteur libre saisie, la couverture reste au sol et le motif est affiché', () => {
  it('hauteur libre absente ⇒ clé absente du document et manque nommé', () => {
    const v = ombriere();
    expect('clearHeightM' in v.surface).toBe(false);
    expect(v.nonSaisi).toContain('hauteur libre');
  });

  it('hauteur libre absente ⇒ couverture posée à z = 0, et le motif est rendu', () => {
    const rendu = construireOmbrierePose(ombriere().surface, ORIGINE_SCENE, false);
    const couverture = rendu.maillages.find((m) => m.name.endsWith('-couverture'));
    expect(couverture).toBeDefined();
    expect(couverture!.position.z).toBe(0);
    expect(rendu.nonDessine.join(' ')).toContain('hauteur libre non renseignée');
    // Le placement de CAL91 le dit AUSSI, et c'est lui que l'atelier réutilise.
    expect(rendu.placement!.nonMesure.join(' ')).toContain('hauteur libre');
  });

  it('hauteur libre saisie ⇒ couverture levée à cette hauteur exacte, sans motif', () => {
    const rendu = construireOmbrierePose(
      ombriere({ hauteurLibreM: 2.8 }).surface,
      ORIGINE_SCENE,
      false,
    );
    const couverture = rendu.maillages.find((m) => m.name.endsWith('-couverture'));
    expect(couverture!.position.z).toBe(2.8);
    expect(rendu.nonDessine.join(' ')).not.toContain('hauteur libre non renseignée');
  });
});

describe('CALX124 — sans pas d’appui saisi, aucun poteau n’est rendu', () => {
  it('entraxe absent ⇒ zéro position d’appui, zéro poteau, motif nommé', () => {
    const v = ombriere({ hauteurLibreM: 2.5 });
    expect(v.surface.appuis?.pasM).toBeUndefined();
    expect(positionsAppuis(v.surface.contourM, v.surface.appuis?.pasM)).toEqual([]);
    const rendu = construireOmbrierePose(v.surface, ORIGINE_SCENE, false);
    expect(rendu.maillages.filter((m) => m.name.includes('-appui-'))).toHaveLength(0);
    expect(rendu.nonDessine.join(' ')).toContain('entraxe des appuis non renseigné');
  });

  it('entraxe saisi mais section absente ⇒ toujours aucun poteau, motif nommé', () => {
    const v = ombriere({ hauteurLibreM: 2.5, pasAppuiM: 5 });
    const rendu = construireOmbrierePose(v.surface, ORIGINE_SCENE, false);
    expect(rendu.maillages.filter((m) => m.name.includes('-appui-'))).toHaveLength(0);
    expect(rendu.nonDessine.join(' ')).toContain('section des appuis non renseignée');
  });

  it('entraxe + section + hauteur saisis ⇒ des poteaux, à l’entraxe saisi', () => {
    const v = ombriere({ hauteurLibreM: 2.5, pasAppuiM: 5, sectionAppuiM: 0.15 });
    expect(v.surface.appuis).toEqual({ pasM: 5, sectionM: 0.15 });
    const points = positionsAppuis(v.surface.contourM, 5);
    // Périmètre ≈ 2 × (20 + 10) = 60 m ⇒ ≈ 12 appuis à 5 m d'entraxe.
    expect(points.length).toBe(12);
    const rendu = construireOmbrierePose(v.surface, ORIGINE_SCENE, false);
    const poteaux = rendu.maillages.filter((m) => m.name.includes('-appui-'));
    expect(poteaux).toHaveLength(12);
    // Un poteau monte du sol à la couverture : son centre est à mi-hauteur.
    expect(poteaux[0].position.z).toBeCloseTo(1.25, 9);
  });

  it('R69 — un périmètre multiple du pas ne repose pas un poteau sur le point de départ', () => {
    // Jumeau de test_calx359_bom_fixation : 12,40 × 8,60 m au pas de 3 m, périmètre 42 m ⇒ 14 poteaux,
    // jamais un 15ᵉ posé sur le premier au gré des arrondis (contour décalé loin de l'origine).
    const [x, y] = [9.1, 17.32];
    const contour = [[x, y], [x + 12.4, y], [x + 12.4, y + 8.6], [x, y + 8.6]];
    const points = positionsAppuis(contour, 3);
    expect(points).toHaveLength(14);
    expect(new Set(points.map(([px, py]) => `${px.toFixed(6)},${py.toFixed(6)}`)).size).toBe(14);
    expect(points[0]).toEqual([x, y]);
  });

  it('un entraxe minuscule ne fige pas l’atelier : le plafond de dessin est DIT', () => {
    const v = ombriere({ hauteurLibreM: 2.5, pasAppuiM: 0.005, sectionAppuiM: 0.1 });
    const rendu = construireOmbrierePose(v.surface, ORIGINE_SCENE, false);
    const poteaux = rendu.maillages.filter((m) => m.name.includes('-appui-'));
    expect(poteaux.length).toBe(PLAFOND_APPUIS_DESSINES);
    expect(rendu.nonDessine.join(' ')).toContain('plafonnés');
  });
});

describe('CALX124 — l’ombre portée de l’ombrière apparaît dans la scène', () => {
  it('couverture, poteaux et tables projettent tous leur ombre', () => {
    const v = ombriere({ hauteurLibreM: 3, pasAppuiM: 6, sectionAppuiM: 0.2 });
    const surface = { ...v.surface, engine: PLAN_MOTEUR };
    const rendu = construireOmbrierePose(surface, ORIGINE_SCENE, false);
    expect(rendu.maillages.length).toBeGreaterThan(1);
    for (const m of rendu.maillages) {
      expect(m.castShadow).toBe(true);
      expect(m.receiveShadow).toBe(true);
    }
    expect(rendu.maillages.filter((m) => m.name.includes('-table-'))).toHaveLength(2);
  });

  it('les tables viennent du MOTEUR : sans plan, aucune table et le manque est dit', () => {
    const rendu = construireOmbrierePose(ombriere({ hauteurLibreM: 3 }).surface, ORIGINE_SCENE, false);
    expect(rendu.maillages.filter((m) => m.name.includes('-table-'))).toHaveLength(0);
    expect(rendu.nonDessine.join(' ')).toContain('plan du moteur non reçu');
  });

  it('les tables d’un champ au sol viennent du moteur elles aussi, et portent leur ombre', () => {
    const v = creerChampSol({ id: 'sol-1', vertices: rectangle(40, 30), inclinaisonDeg: 20 });
    if (!v.ok) throw new Error('la saisie aurait dû être acceptée');
    const rendu = construireChampSolPose(
      { ...v.surface, engine: PLAN_MOTEUR },
      ORIGINE_SCENE,
      false,
    );
    const tables = rendu.maillages.filter((m) => m.name.includes('-table-'));
    expect(tables).toHaveLength(2);
    expect(tables.every((m) => m.castShadow)).toBe(true);
    // Le compte de modules reste celui du moteur, jamais recompté.
    expect(rendu.placement!.modules).toBe(24);
  });

  it('ACAL1412 — un champ au sol enregistré reste DESSINÉ sur la carte, même sans plan du moteur', () => {
    const v = creerChampSol({ id: 'sol-1', vertices: rectangle(40, 30), inclinaisonDeg: 20 });
    if (!v.ok) throw new Error('la saisie aurait dû être acceptée');
    for (const surface of [v.surface, { ...v.surface, engine: PLAN_MOTEUR }]) {
      const contour = construireChampSolPose(surface, ORIGINE_SCENE, false).maillages.filter((m) =>
        m.name.endsWith('-contour'),
      );
      expect(contour).toHaveLength(1);
      expect(contour[0].visible).toBe(true);
      expect(contour[0].castShadow).toBe(false);
    }
  });

  it('aucune surface tracée ⇒ AUCUN maillage : la scène reste celle d’aujourd’hui', () => {
    expect(construireMaillagesPose([], ORIGINE_SCENE, false)).toEqual([]);
    expect(construireMaillagesPose(undefined, ORIGINE_SCENE, false)).toEqual([]);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// J1 (lot 25) — un champ au sol TRACÉ part au moteur tourné dans le repère des rangées
// (`ModeTerrain.helpers.js::contourVersRangees`, `useAtelierBoot.js::demanderPlanSurfaceDepuis`) : ses tables
// enregistrées sont dans ce repère. La 3D doit les ramener dans le repère est/nord du contour.
// ─────────────────────────────────────────────────────────────────────────────

/** Le point (x, y) est-il dans le polygone (bords compris, à 1 mm près) ? */
function dansContour([x, y]: readonly number[], poly: readonly (readonly number[])[]): boolean {
  let dedans = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const surBord = Math.abs((xj - xi) * (y - yi) - (yj - yi) * (x - xi)) / Math.hypot(xj - xi, yj - yi) < 1e-3
      && x >= Math.min(xi, xj) - 1e-3 && x <= Math.max(xi, xj) + 1e-3 && y >= Math.min(yi, yj) - 1e-3 && y <= Math.max(yi, yj) + 1e-3;
    if (surBord) return true;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dedans = !dedans;
  }
  return dedans;
}

/** Les quatre coins (x, y) au sol d'une table 3D, dans le repère de la scène. */
function coinsTable(m: THREE.Mesh): number[][] {
  m.updateMatrixWorld(true);
  const p = (m.geometry as THREE.BoxGeometry).parameters;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
    const v = new THREE.Vector3((sx * p.width) / 2, (sy * p.height) / 2, 0).applyMatrix4(m.matrixWorld);
    return [v.x, v.y];
  });
}

/** Des tables (1,5 × 1 m) posées par le « moteur » DANS un contour de son repère : vers chaque coin, aux 6/10. */
function tablesDans(contour: readonly (readonly number[])[]) {
  return contour.map(([x, y]) => ({ x0: 0.6 * x - 0.75, x1: 0.6 * x + 0.75, y0: 0.6 * y - 0.5, y1: 0.6 * y + 0.5 }));
}

describe('J1 (lot 25) — la 3D d’un champ au sol tracé ramène ses tables dans le repère de son contour', () => {
  const v = creerChampSol({ id: 'sol-1', vertices: rectangle(40, 10), inclinaisonDeg: 20 });
  if (!v.ok) throw new Error('la saisie aurait dû être acceptée');
  const origine = origineContour(v.surface.vertices!)!;
  const contourCarte = v.surface.contourM!;

  for (const az of [180, 90, 270, 135]) {
    it(`azimut ${az}° AVEC le marqueur repereTables : chaque coin de chaque table retombe dans le contour tracé, rangées perpendiculaires à la visée`, () => {
      // Le contour tel que la demande l'envoie (plein sud : tel quel ; sinon `versRepereRangees`, la rotation de l'envoi).
      const contourMoteur = az === 180 ? contourCarte : contourCarte.map(([x, y]) => versRepereRangees(x, y, az));
      const engine = { modules: 8, tables: tablesDans(contourMoteur), ...(az === 180 ? {} : { repereTables: 'rangees' as const }) };
      const surface: SurfacePose = { ...v.surface, rowAzimuthDeg: az, engine };
      const tables = construireMaillagesPose([surface], origine, false).filter((m) => m.name.includes('-table-'));
      expect(tables).toHaveLength(4);
      const visee = [Math.sin(az * DEG), Math.cos(az * DEG)];
      for (const t of tables) {
        for (const coin of coinsTable(t)) expect(dansContour(coin, contourCarte)).toBe(true);
        // Le long côté de la table (son axe x) court le long de la rangée : perpendiculaire à la visée.
        const axe = new THREE.Vector3(1, 0, 0).applyQuaternion(t.quaternion);
        expect(axe.x * visee[0] + axe.y * visee[1]).toBeCloseTo(0, 9);
      }
    });
  }

  for (const az of [180, null]) {
    it(`plein sud (${az ?? 'non saisi'}) : position et rotation des tables au bit près, celles du placement`, () => {
      const surface: SurfacePose = { ...v.surface, engine: PLAN_MOTEUR };
      if (az === null) delete surface.rowAzimuthDeg;
      else surface.rowAzimuthDeg = az;
      const rendu = construireChampSolPose(surface, origine, false);
      const tables = rendu.maillages.filter((m) => m.name.includes('-table-'));
      rendu.placement!.tables.forEach((p, i) => {
        expect(tables[i].position.toArray()).toEqual([p.cx, p.cy, p.z]);
        expect(tables[i].rotation.toArray()).toEqual([p.inclinaisonRad, 0, 0, 'XYZ']);
      });
    });
  }

  /** Position, quaternion et rotation de chaque table rendue — la comparaison « au bit près ». */
  const empreinteTables = (s: SurfacePose) =>
    construireMaillagesPose([s], origine, false)
      .filter((m) => m.name.includes('-table-'))
      .map((m) => ({ p: m.position.toArray(), q: m.quaternion.toArray(), r: m.rotation.toArray() }));

  for (const az of [90, 270, 135]) {
    it(`azimut ${az}° SANS marqueur (document d’avant le lot 25) : aucune rotation, tables identiques à celles du plein sud`, () => {
      const tables = tablesDans(contourCarte);
      const sansMarqueur: SurfacePose = { ...v.surface, rowAzimuthDeg: az, engine: { modules: 8, tables } };
      const pleinSud: SurfacePose = { ...v.surface, rowAzimuthDeg: 180, engine: { modules: 8, tables } };
      const rendu = empreinteTables(sansMarqueur);
      expect(rendu).toHaveLength(4);
      expect(rendu).toEqual(empreinteTables(pleinSud));
      // Le chemin d'avant : position `t.cx + offX, t.cy + offY`, `rotation.x` seul.
      const placement = construireChampSolPose(sansMarqueur, origine, false).placement!;
      rendu.forEach((m, i) => {
        const t = placement.tables[i];
        expect(m.p).toEqual([t.cx, t.cy, t.z]); // offX = offY = 0 : la scène a l'origine du contour
        expect(m.r).toEqual([t.inclinaisonRad, 0, 0, 'XYZ']);
      });
    });
  }

  for (const az of [180, -180, 540, null]) {
    it(`plein sud (${az ?? 'non saisi'}) : avec ou sans marqueur, tables identiques au bit près`, () => {
      const base: SurfacePose = { ...v.surface, engine: PLAN_MOTEUR };
      if (az === null) delete base.rowAzimuthDeg;
      else base.rowAzimuthDeg = az;
      const marque: SurfacePose = { ...base, engine: { ...PLAN_MOTEUR, repereTables: 'rangees' } };
      expect(empreinteTables(marque)).toEqual(empreinteTables(base));
      const sud: SurfacePose = { ...v.surface, rowAzimuthDeg: 180, engine: PLAN_MOTEUR };
      expect(empreinteTables(base)).toEqual(empreinteTables(sud));
    });
  }

  it('le marqueur ne vaut que pour la valeur « rangees » : toute autre valeur est lue comme absente', () => {
    const tables = tablesDans(contourCarte);
    const autre = { ...v.surface, rowAzimuthDeg: 90, engine: { modules: 8, tables, repereTables: 'carte' } } as unknown as SurfacePose;
    const sud: SurfacePose = { ...v.surface, rowAzimuthDeg: 180, engine: { modules: 8, tables } };
    expect(empreinteTables(autre)).toEqual(empreinteTables(sud));
  });
});

describe('J1 (lot 25) — l’ombrière tracée : contour envoyé tel quel, tables dans le repère du contour', () => {
  for (const az of [180, 90, 270, 135]) {
    it(`écoulement et rangées à ${az}° : tables dans le contour, couverture posée SUR le contour tracé`, () => {
      const v = ombriere({
        vertices: rectangle(20, 10), hauteurLibreM: 3, inclinaisonDeg: 0, sensEcoulementDeg: az, azimutRangeeDeg: az,
      });
      const origine = origineContour(v.surface.vertices!)!;
      const contour = v.surface.contourM!;
      // `demanderPlanSurfaceDepuis` envoie le contour d'une ombrière TEL QUEL : le moteur pose dans le repère du contour.
      const surface: SurfacePose = { ...v.surface, engine: { modules: 8, tables: tablesDans(contour) } };
      const maillages = construireMaillagesPose([surface], origine, false);
      for (const t of maillages.filter((m) => m.name.includes('-table-'))) {
        for (const coin of coinsTable(t)) expect(dansContour(coin, contour)).toBe(true);
      }
      // La couverture (sans pente ici) recouvre EXACTEMENT le contour tracé : aucun sommet tourné ailleurs.
      const couverture = maillages.find((m) => m.name.endsWith('-couverture'))!;
      couverture.updateMatrixWorld(true);
      const pos = couverture.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const p = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(couverture.matrixWorld);
        expect(contour.some(([x, y]) => Math.hypot(p.x - x, p.y - y) < 1e-6)).toBe(true);
      }
    });
  }
});

describe('CALX124 — aucune charge, aucune structure n’est calculée', () => {
  it('le document ne porte QUE les deux mesures d’appui du contrat', () => {
    const v = ombriere({ hauteurLibreM: 3, pasAppuiM: 6, sectionAppuiM: 0.2 });
    const doc = emettreSurfacesPose([v.surface]);
    expect(Object.keys((doc.poseSurfaces as SurfacePose[])[0].appuis!).sort()).toEqual([
      'pasM',
      'sectionM',
    ]);
  });

  it('une ombrière ne réclame ni n’écrit de pente de terrain', () => {
    const v = ombriere({ hauteurLibreM: 3 });
    expect('terrainSlopeDeg' in v.surface).toBe(false);
    expect(v.nonSaisi).not.toContain('pente du terrain');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// CALX125 — les modules en façade, sur un mur désigné du bâtiment.
// ─────────────────────────────────────────────────────────────────────────────

/** Le carré de la preuve de CALX99, tracé SO → SE → NE → NO : son côté 0 est le
 *  côté SUD, dont la normale sortante est plein sud (180°). */
function carreSOSENENO(coteM = 20, lat = 33.55, lng = -7.6): LngLat[] {
  const dLat = coteM / 111320;
  const dLng = coteM / (111320 * Math.cos((lat * Math.PI) / 180));
  return [
    [lng, lat], // SO
    [lng + dLng, lat], // SE
    [lng + dLng, lat + dLat], // NE
    [lng, lat + dLat], // NO
  ];
}

describe('CALX125 — aucune hauteur saisie ⇒ aucune surface créée, motif affiché', () => {
  it('hauteur basse absente ⇒ REFUS nommant « hauteurBasse », rien n’est créé', () => {
    const v = creerFacade({
      id: 'fac-1',
      contourBatiment: carreSOSENENO(),
      areteIndex: 0,
      hauteurHauteM: 9,
    });
    expect(v.ok).toBe(false);
    if (v.ok) return;
    expect(v.champ).toBe('hauteurBasse');
    expect(v.motif).toContain('aucune surface de façade n’est créée');
  });

  it('hauteur haute absente ⇒ REFUS nommant « hauteurHaute », jamais déduite du bâtiment', () => {
    const v = creerFacade({
      id: 'fac-1',
      contourBatiment: carreSOSENENO(),
      areteIndex: 0,
      hauteurBasseM: 3,
    });
    expect(v.ok).toBe(false);
    if (v.ok) return;
    expect(v.champ).toBe('hauteurHaute');
    expect(v.motif).toContain('jamais déduite de la hauteur du bâtiment');
  });

  it('bande sans étendue verticale (haute ≤ basse) ⇒ REFUS nommé', () => {
    const v = creerFacade({
      id: 'fac-1',
      contourBatiment: carreSOSENENO(),
      areteIndex: 0,
      hauteurBasseM: 6,
      hauteurHauteM: 6,
    });
    expect(v.ok).toBe(false);
    if (v.ok) return;
    expect(v.champ).toBe('hauteurHaute');
  });

  it('un mur qui n’existe pas sur le contour ⇒ REFUS nommant « mur »', () => {
    const v = creerFacade({
      id: 'fac-1',
      contourBatiment: carreSOSENENO(),
      areteIndex: 9,
      hauteurBasseM: 3,
      hauteurHauteM: 9,
    });
    expect(v.ok).toBe(false);
    if (v.ok) return;
    expect(v.champ).toBe('mur');
  });
});

describe('CALX125 — l’azimut retenu est la normale sortante du mur désigné', () => {
  it('le côté SUD d’un carré tracé SO→SE→NE→NO rend 180°, et l’inclinaison 90°', () => {
    const contour = carreSOSENENO();
    const v = creerFacade({
      id: 'fac-sud',
      contourBatiment: contour,
      areteIndex: 0,
      hauteurBasseM: 3,
      hauteurHauteM: 9,
    });
    if (!v.ok) throw new Error(v.motif);
    expect(v.surface.kind).toBe('facade');
    expect(v.surface.rowAzimuthDeg).toBeCloseTo(azimutNormaleArete(contour[0], contour[1]), 9);
    expect(v.surface.rowAzimuthDeg).toBeCloseTo(180, 3);
    expect(v.surface.tiltDeg).toBe(90);
  });

  it('chaque côté rend SA propre normale sortante (est, nord, ouest)', () => {
    const contour = carreSOSENENO();
    const attendus = [180, 90, 0, 270];
    for (let i = 0; i < 4; i++) {
      const v = creerFacade({
        id: `fac-${i}`,
        contourBatiment: contour,
        areteIndex: i,
        hauteurBasseM: 3,
        hauteurHauteM: 9,
      });
      if (!v.ok) throw new Error(v.motif);
      expect(v.surface.rowAzimuthDeg).toBeCloseTo(attendus[i], 3);
    }
  });
});

describe('CALX125 — les modules posés suivent la surface du mur diminuée des retraits', () => {
  it('la surface posable est exactement (longueur − 2 latéraux) × (bande − haut − bas)', () => {
    expect(surfacePosableFacadeM2(20, 3, 9, {})).toBeCloseTo(20 * 6, 9);
    expect(surfacePosableFacadeM2(20, 3, 9, { lateralM: 1, basM: 0.5, hautM: 0.5 })).toBeCloseTo(
      18 * 5,
      9,
    );
    // Des retraits plus larges que le mur ⇒ AUCUNE surface (jamais ramenée à zéro).
    expect(surfacePosableFacadeM2(20, 3, 9, { lateralM: 12 })).toBeNull();
  });

  it('le contour envoyé au moteur est la bande RÉDUITE, en (le long du mur, hauteur)', () => {
    const v = creerFacade({
      id: 'fac-1',
      contourBatiment: carreSOSENENO(20),
      areteIndex: 0,
      hauteurBasseM: 3,
      hauteurHauteM: 9,
      retraitsM: { lateralM: 1, basM: 0.5, hautM: 0.5 },
    });
    if (!v.ok) throw new Error(v.motif);
    const c = v.surface.contourM as number[][];
    expect(c[0][0]).toBeCloseTo(1, 6);
    expect(c[1][0]).toBeCloseTo(19, 3);
    expect(c[0][1]).toBeCloseTo(3.5, 9);
    expect(c[2][1]).toBeCloseTo(8.5, 9);
    expect(aireAnneauM2(c)).toBeCloseTo(v.surface.areaM2 as number, 6);
  });

  it('agrandir les retraits réduit STRICTEMENT la surface envoyée au moteur', () => {
    const base = {
      contourBatiment: carreSOSENENO(20),
      areteIndex: 0,
      hauteurBasseM: 3,
      hauteurHauteM: 9,
    };
    const sans = creerFacade({ id: 'a', ...base });
    const avec = creerFacade({ id: 'b', ...base, retraitsM: { lateralM: 2, basM: 1, hautM: 1 } });
    if (!sans.ok || !avec.ok) throw new Error('les deux saisies auraient dû être acceptées');
    expect(avec.surface.areaM2 as number).toBeLessThan(sans.surface.areaM2 as number);
    expect(avec.surface.areaM2).toBeCloseTo(16 * 4, 3);
  });

  it('un retrait non saisi n’est pas inventé : il vaut 0 appliqué ET il est NOMMÉ', () => {
    const v = creerFacade({
      id: 'fac-1',
      contourBatiment: carreSOSENENO(20),
      areteIndex: 0,
      hauteurBasseM: 3,
      hauteurHauteM: 9,
    });
    if (!v.ok) throw new Error(v.motif);
    expect(v.nonSaisi).toContain('retrait latéral de la façade');
    expect(v.nonSaisi).toContain('retrait bas de la façade');
    expect(v.nonSaisi).toContain('retrait haut de la façade');
  });

  it('le NOMBRE de modules reste celui du moteur : la table n’en recompte aucun', () => {
    const v = creerFacade({
      id: 'fac-1',
      contourBatiment: carreSOSENENO(20),
      areteIndex: 0,
      hauteurBasseM: 3,
      hauteurHauteM: 9,
    });
    if (!v.ok) throw new Error(v.motif);
    expect(modulesPoses(v.surface)).toBeNull();
    expect(modulesPoses({ ...v.surface, engine: { modules: 42 } })).toBe(42);
  });

  it('des retraits qui ne laissent aucune bande ⇒ REFUS nommant « retraits »', () => {
    const v = creerFacade({
      id: 'fac-1',
      contourBatiment: carreSOSENENO(20),
      areteIndex: 0,
      hauteurBasseM: 3,
      hauteurHauteM: 9,
      retraitsM: { lateralM: 15 },
    });
    expect(v.ok).toBe(false);
    if (v.ok) return;
    expect(v.champ).toBe('retraits');
  });
});

describe('CALX125 — les modules sont rendus PLAQUÉS sur le mur, avec leur ombre', () => {
  /** Une façade sud valide, avec un plan moteur de deux modules. */
  function facadeSud() {
    const v = creerFacade({
      id: 'fac-1',
      contourBatiment: carreSOSENENO(20),
      areteIndex: 0,
      hauteurBasseM: 3,
      hauteurHauteM: 9,
    });
    if (!v.ok) throw new Error(v.motif);
    return {
      ...v.surface,
      engine: {
        modules: 2,
        tables: [
          { x0: 2, x1: 4, y0: 4, y1: 5 },
          { x0: 6, x1: 8, y0: 4, y1: 5 },
        ],
      },
    };
  }

  it('la bande et chaque module portent leur ombre, à la HAUTEUR du plan moteur', () => {
    const rendu = construireFacadePose(facadeSud(), ORIGINE_SCENE, false);
    const modules = rendu.maillages.filter((m) => m.name.includes('-module-'));
    expect(rendu.maillages.some((m) => m.name.endsWith('-bande'))).toBe(true);
    expect(modules).toHaveLength(2);
    for (const m of rendu.maillages) {
      expect(m.castShadow).toBe(true);
      expect(m.receiveShadow).toBe(true);
    }
    // Le repère du mur est (le long du mur, hauteur) : un module à y = 4,5 est à 4,5 m du sol.
    expect(modules[0].position.z).toBeCloseTo(4.5, 6);
    expect(modules[1].position.z).toBeCloseTo(4.5, 6);
    // Et il est PLAQUÉ : le mur sud est à la latitude de l'origine, donc y ≈ 0.
    expect(Math.abs(modules[0].position.y)).toBeLessThan(0.1);
    expect(Math.abs(modules[1].position.y)).toBeLessThan(0.1);
    // Les deux modules sont bien décalés LE LONG du mur (x0 = 3 m puis 7 m).
    expect(modules[1].position.x - modules[0].position.x).toBeCloseTo(4, 3);
  });

  it('sans plan moteur, la bande est dessinée mais AUCUN module, et le manque est dit', () => {
    const v = creerFacade({
      id: 'fac-1',
      contourBatiment: carreSOSENENO(20),
      areteIndex: 0,
      hauteurBasseM: 3,
      hauteurHauteM: 9,
    });
    if (!v.ok) throw new Error(v.motif);
    const rendu = construireFacadePose(v.surface, ORIGINE_SCENE, false);
    expect(rendu.maillages.filter((m) => m.name.includes('-module-'))).toHaveLength(0);
    expect(rendu.nonDessine.join(' ')).toContain('plan du moteur non reçu');
  });

  it('une façade voyage par le document avec SES deux hauteurs obligatoires', () => {
    const v = creerFacade({
      id: 'fac-1',
      contourBatiment: carreSOSENENO(20),
      areteIndex: 0,
      hauteurBasseM: 3,
      hauteurHauteM: 9,
      buildingId: 'bat-A',
    });
    if (!v.ok) throw new Error(v.motif);
    const relu = lireSurfacesPose(emettreSurfacesPose([v.surface]));
    expect(relu).toHaveLength(1);
    expect(relu[0].kind).toBe('facade');
    expect(relu[0].hauteurBasseM).toBe(3);
    expect(relu[0].hauteurHauteM).toBe(9);
    expect(relu[0].buildingId).toBe('bat-A');
    expect(relu[0]).toEqual(v.surface);
  });

  it('`construireMaillagesPose` rend les trois genres ensemble', () => {
    const sol = creerChampSol({ id: 's', vertices: rectangle(30, 20), inclinaisonDeg: 20 });
    const omb = ombriere({ hauteurLibreM: 3 });
    const fac = creerFacade({
      id: 'f',
      contourBatiment: carreSOSENENO(20),
      areteIndex: 0,
      hauteurBasseM: 3,
      hauteurHauteM: 9,
    });
    if (!sol.ok || !fac.ok) throw new Error('les saisies auraient dû être acceptées');
    const maillages = construireMaillagesPose(
      [{ ...sol.surface, engine: PLAN_MOTEUR }, omb.surface, fac.surface],
      ORIGINE_SCENE,
      false,
    );
    expect(maillages.some((m) => m.name.startsWith('rp11-sol-'))).toBe(true);
    expect(maillages.some((m) => m.name.startsWith('rp11-ombriere-'))).toBe(true);
    expect(maillages.some((m) => m.name.startsWith('rp11-facade-'))).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// CALX126 — totaliser le site par bâtiment ET par surface de pose.
// (Le code de la table vit dans `panStats.ts` ; il est testé ici, avec les
//  surfaces de pose qui l'alimentent, plutôt que dans le test partagé de CAL84.)
// ─────────────────────────────────────────────────────────────────────────────

const CONTOUR_PAN: LngLat[] = rectangle(30, 20, 33.59, -7.6);

/** Un pan de toit rattaché à un bâtiment (CAL59). */
function pan(id: string, buildingId: string | null): AreaRecord {
  return panDeTest(id, {
    label: `Pan ${id}`,
    vertices: CONTOUR_PAN.map(([lng, lat]) => [lng, lat] as LngLat),
    ...(buildingId ? { buildingId } : {}),
  } as Partial<AreaRecord>);
}

const RESULTAT_PAN: AreaResult = {
  panels: 10,
  kwc: 5.5,
  annualKwh: 9000,
  savingsLow: 800,
  savingsHigh: 1200,
};

/** Un module de catalogue avec sa puissance SAISIE. */
const MODULE_550: ModuleDocument = {
  id: 'produit-1',
  produitId: 1,
  libelle: 'Module 550 Wc',
  longueurMm: 2278,
  largeurMm: 1134,
  epaisseurMm: 35,
  poidsKg: 28,
  pmaxWc: 550,
  source: 'fiche produit',
};

describe('CALX126 — deux bâtiments et une ombrière rendent trois lignes et deux totaux', () => {
  const pans = computePanStats([pan('a', 'bat-A'), pan('b', 'bat-B')], () => RESULTAT_PAN);
  const ombriereBatA = {
    kind: 'ombriere',
    id: 'omb-1',
    label: 'Ombrière parking',
    buildingId: 'bat-A',
    areaM2: 200,
    engine: { modules: 60 },
  };

  it('trois lignes (deux pans + une ombrière) et deux totaux de bâtiment', () => {
    const stats = computeSiteStats(pans, [ombriereBatA]);
    expect(stats.lignes).toHaveLength(3);
    expect(stats.lignes.map((l) => l.genre)).toEqual(['pan', 'pan', 'ombriere']);
    expect(stats.parBatiment).toHaveLength(2);
    expect(stats.parBatiment.map((t) => t.buildingId)).toEqual(['bat-A', 'bat-B']);
  });

  it('le total d’un bâtiment est la somme de SES lignes, pas une de plus', () => {
    const stats = computeSiteStats(pans, [ombriereBatA], () => MODULE_550);
    const batA = stats.parBatiment.find((t) => t.buildingId === 'bat-A')!;
    const batB = stats.parBatiment.find((t) => t.buildingId === 'bat-B')!;
    expect(batA.modules).toBe(10 + 60);
    expect(batB.modules).toBe(10);
    expect(stats.site.modules).toBe(80);
    expect(batA.motif).toBe('');
  });

  it('la table rendue porte trois lignes et deux totaux', () => {
    const html = htmlTableSite(computeSiteStats(pans, [ombriereBatA], () => MODULE_550));
    expect(html.match(/data-site-ligne="/g)).toHaveLength(3);
    expect(html.match(/data-site-total="/g)).toHaveLength(2);
    expect(html).toContain('Ombrière parking');
  });
});

describe('CALX126 — une surface sans plan moteur affiche des cellules vides et le DIT', () => {
  const pans = computePanStats([pan('a', 'bat-A')], () => RESULTAT_PAN);
  const solSansPlan = { kind: 'sol', id: 'sol-1', label: 'Parcelle', buildingId: 'bat-A', areaM2: 4000 };

  it('modules et kWc restent `null` — jamais 0 — et le motif nomme ce qui manque', () => {
    const ligne = computeSiteStats(pans, [solSansPlan]).lignes.find((l) => l.id === 'sol-1')!;
    expect(ligne.modules).toBeNull();
    expect(ligne.kwc).toBeNull();
    expect(ligne.areaM2).toBe(4000);
    expect(ligne.motif).toContain('plan du moteur non reçu');
  });

  it('la cellule rendue est VIDE, pas un zéro, et le total se dit PARTIEL', () => {
    const stats = computeSiteStats(pans, [solSansPlan]);
    const html = htmlTableSite(stats);
    expect(html).toContain('data-cellule-vide');
    expect(stats.parBatiment[0].motif).toContain('sans plan du moteur');
    // Le total garde ce qui est connu (le pan) sans compter la surface inconnue pour 0.
    expect(stats.parBatiment[0].modules).toBe(10);
  });

  it('un plan moteur SANS puissance de module ⇒ modules affichés, kWc vide et nommé', () => {
    const sansWatt: ModuleDocument = { ...MODULE_550, pmaxWc: null };
    const ligne = computeSiteStats(
      pans,
      [{ ...solSansPlan, engine: { modules: 120 } }],
      () => sansWatt,
    ).lignes.find((l) => l.id === 'sol-1')!;
    expect(ligne.modules).toBe(120);
    expect(ligne.kwc).toBeNull();
    expect(ligne.motif).toContain('puissance du module non renseignée');
  });

  it('une surface sans contour mesuré laisse l’aire VIDE et le dit', () => {
    const ligne = computeSiteStats(pans, [
      { kind: 'facade', id: 'fac-1', buildingId: 'bat-A', engine: { modules: 8 } },
    ]).lignes.find((l) => l.id === 'fac-1')!;
    expect(ligne.areaM2).toBeNull();
    expect(ligne.motif).toContain('contour non mesuré');
  });
});

describe('CALX126 — aucune valeur n’est recalculée dans la table', () => {
  const pans = computePanStats([pan('a', 'bat-A')], () => RESULTAT_PAN);

  it('le kWc d’un pan est celui que CAL84 a déjà calculé, repris tel quel', () => {
    const stats = computeSiteStats(pans, []);
    expect(stats.lignes[0].kwc).toBe(pans.pans[0].kwc);
    expect(stats.lignes[0].modules).toBe(pans.pans[0].panels);
  });

  it('doubler l’aire d’une surface SANS nouveau plan moteur ne change aucun compte', () => {
    const base = { kind: 'sol', id: 'sol-1', buildingId: 'bat-A', areaM2: 1000, engine: { modules: 40 } };
    const a = computeSiteStats(pans, [base], () => MODULE_550);
    const b = computeSiteStats(pans, [{ ...base, areaM2: 2000 }], () => MODULE_550);
    const ligneA = a.lignes.find((l) => l.id === 'sol-1')!;
    const ligneB = b.lignes.find((l) => l.id === 'sol-1')!;
    expect(ligneB.modules).toBe(ligneA.modules);
    expect(ligneB.kwc).toBe(ligneA.kwc);
    expect(ligneB.areaM2).toBe(2000);
  });

  it('le kWc d’une surface est `modules × puissance SAISIE`, jamais une puissance supposée', () => {
    const ligne = computeSiteStats(
      pans,
      [{ kind: 'sol', id: 'sol-1', areaM2: 900, engine: { modules: 100 } }],
      () => MODULE_550,
    ).lignes.find((l) => l.id === 'sol-1')!;
    expect(ligne.kwc).toBeCloseTo(55, 9);
    // Sans résolveur de module, AUCUN kWc n'est fabriqué.
    const sansModule = computeSiteStats(pans, [
      { kind: 'sol', id: 'sol-1', areaM2: 900, engine: { modules: 100 } },
    ]).lignes.find((l) => l.id === 'sol-1')!;
    expect(sansModule.kwc).toBeNull();
  });

  it('les surfaces de pose du document alimentent la table telles qu’elles sont écrites', () => {
    const v = creerOmbriere({
      id: 'omb-1',
      vertices: rectangle(20, 10),
      hauteurLibreM: 3,
      inclinaisonDeg: 10,
    });
    if (!v.ok) throw new Error(v.motif);
    const relu = lireSurfacesPose(emettreSurfacesPose([v.surface]));
    const ligne = computeSiteStats(pans, relu).lignes.find((l) => l.id === 'omb-1')!;
    expect(ligne.genre).toBe('ombriere');
    expect(ligne.areaM2).toBeCloseTo(v.surface.areaM2 as number, 6);
    expect(ligne.modules).toBeNull();
  });
});

// ACAL607 — le kWc d'un champ au sol / d'une ombrière vient de la puissance SAISIE `moduleWc`.
describe('ACAL607 — kWc d’une surface de pose depuis moduleWc', () => {
  const pans = computePanStats([pan('a', 'bat-A')], () => RESULTAT_PAN);
  const champ = { kind: 'sol', id: 'sol-1', label: 'Champ', buildingId: 'bat-A', areaM2: 900, engine: { modules: 176 } };

  it('176 modules × 710 Wc sans moduleFor ⇒ 124,96 kWc, sans motif de manque, additionné aux totaux', () => {
    const stats = computeSiteStats(pans, [{ ...champ, moduleWc: 710 }]);
    const ligne = stats.lignes.find((l) => l.id === 'sol-1')!;
    expect(ligne.kwc).toBeCloseTo(124.96, 6);
    expect(ligne.motif).toBe('');
    expect(stats.site.kwc).toBeCloseTo(124.96 + (stats.lignes[0].kwc ?? 0), 6);
  });

  it('moduleWc absent, nul ou négatif ⇒ kwc null et le motif reste', () => {
    for (const moduleWc of [undefined, null, 0, -5]) {
      const ligne = computeSiteStats(pans, [{ ...champ, moduleWc }]).lignes.find((l) => l.id === 'sol-1')!;
      expect(ligne.kwc).toBeNull();
      expect(ligne.motif).toContain('puissance du module non renseignée');
    }
  });

  it('un moduleFor fourni garde la priorité sur moduleWc', () => {
    const ligne = computeSiteStats(pans, [{ ...champ, moduleWc: 710 }], () => MODULE_550).lignes.find((l) => l.id === 'sol-1')!;
    expect(ligne.kwc).toBeCloseTo((176 * 550) / 1000, 6);
  });
});

// ACAL918 — « Enregistrer le contour tracé » demande le plan au MOTEUR (option injectée par la page hôte) :
// `engine` stocké, la liste dit « N modules » ; refus ⇒ motif sous le bouton, surface gardée sans `engine`.
describe('ACAL918 — le plan du moteur pour la surface enregistrée', () => {
  const POSE = JSON.parse(readFileSync(join(racineDepot(), 'backend', 'django_core', 'apps', 'calepinage', 'contract_samples', 'pose.json'), 'utf8')) as Record<string, unknown>;
  const REPONSE = POSE.exemple_sol;
  const monter = (demander?: (s: SurfacePose, partage?: PartageDuChamp | null) => Promise<unknown>) => {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body><div id="zones"></div></body>').window.document;
    const ctx = {
      vertices: rectangle(30, 22), areas: [], activeArea: () => undefined, dom: { areasWindowEl: g.document.getElementById('zones') },
      opts: demander ? { demanderPlanSurface: demander } : {},
    } as unknown as Parameters<typeof monterAtelierPose>[0];
    const pose = monterAtelierPose(ctx, { setStatus: vi.fn() })!;
    return { pose, ctx, restaurer: () => { g.document = avant; }, liste: () => g.document!.querySelector('[data-pose-liste]')!.textContent ?? '', motif: () => g.document!.querySelector('[data-pose-motif-plan]')!.textContent ?? '' };
  };

  it('l’option rend l’exemple de pose.json ⇒ engine.modules posé, liste « 132 modules », module du pan actif écrit', async () => {
    const demande = vi.fn(async () => REPONSE);
    const m = monter(demande);
    try {
      m.pose.enregistrerContour('sol');
      await m.pose.attendrePlan();
      const s = m.pose.surfaces()[0];
      expect(demande).toHaveBeenCalledOnce();
      expect(s.engine?.modules).toBe(132);
      expect(s.engine?.hashEntree).toBe((REPONSE as { hash_entree: string }).hash_entree);
      expect(m.liste()).toContain('132 modules');
      expect(s.moduleWc).toBeGreaterThan(0); // le module par défaut NOMMÉ de l'atelier, ses cotes et sa puissance
      expect(s.moduleLongM).toBeGreaterThan(s.moduleCourtM!);
    } finally { m.restaurer(); }
  });

  // ACAL2030 — le sélecteur « Genre » mesurait 28 px, rayon 4, hors du cadre du Guidé : il portait des classes Tailwind
  // (`rounded px-2 py-1`) que l'atelier ERP ne compile pas, alors que tous les autres sélecteurs du panneau portent `rp9-input`
  // (44 px, rayon du langage v2, `roofbuilder.css`).
  it('ACAL2030 — le sélecteur « Genre » porte la classe des autres sélecteurs du panneau (rp9-input : 44 px, rayon v2), plus les classes de 28 px', () => {
    const m = monter();
    try {
      const genre = (globalThis as unknown as { document: Document }).document.querySelector('[data-pose-genre]')!;
      expect(genre.classList.contains('rp9-input')).toBe(true);
      for (const nu of ['rounded', 'px-2', 'py-1']) expect(genre.classList.contains(nu)).toBe(false);
    } finally { m.restaurer(); }
  });

  // T4-X9-012 — la barre du projet comptait la surface (45 panneaux), le tableau du site non (37) jusqu'au rechargement :
  // la page hôte ne redessinait pas le tableau. Le panneau le redemande (`rendreSite`) aux mêmes instants que la barre change.
  it('T4-X9-012 — le tableau du site est redessiné à l’enregistrement de la surface ET à l’arrivée du plan du moteur', async () => {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body><div id="zones"></div></body>').window.document;
    try {
      const ctx = {
        vertices: rectangle(30, 22), areas: [], activeArea: () => undefined, dom: { areasWindowEl: g.document.getElementById('zones') },
        opts: { demanderPlanSurface: async () => REPONSE },
      } as unknown as Parameters<typeof monterAtelierPose>[0];
      const modulesVus: Array<number | null> = [];
      const rendreSite = vi.fn(() => { modulesVus.push(ctx.surfacesPose?.[0]?.engine?.modules ?? null); });
      const pose = monterAtelierPose(ctx, { setStatus: vi.fn(), rendreSite })!;
      pose.enregistrerContour('sol');
      expect(rendreSite).toHaveBeenCalledTimes(1);
      await pose.attendrePlan();
      expect(modulesVus).toEqual([null, 132]); // le second rendu voit les modules du moteur, comme la barre
    } finally { g.document = avant; }
  });

  it('refus du moteur ⇒ motif sous le bouton, surface gardée sans engine ; option absente ⇒ comme avant', async () => {
    const m = monter(async () => { throw new Error('contour inconstructible'); });
    try {
      m.pose.enregistrerContour('sol');
      await m.pose.attendrePlan();
      expect(m.pose.surfaces()).toHaveLength(1);
      expect(m.pose.surfaces()[0].engine).toBeUndefined();
      expect(m.motif()).toContain('contour inconstructible');
      expect(m.liste()).toContain('plan du moteur non reçu');
    } finally { m.restaurer(); }
    const sans = monter();
    try {
      sans.pose.enregistrerContour('sol');
      await sans.pose.attendrePlan();
      expect(sans.pose.surfaces()[0].engine).toBeUndefined();
      expect(sans.motif()).toBe('');
    } finally { sans.restaurer(); }
  });

  // P102-01 — un pan occupe déjà une part du champ : le moteur reçoit cette part, en mètres dans le repère de `contourM`.
  it('champ au sol tracé sur un pan : la partie commune part au moteur, et l’écran dit qu’elle reste vide', async () => {
    const demande = vi.fn(async (_s: SurfacePose, _partage?: PartageDuChamp | null) => REPONSE as unknown);
    const m = monter(demande);
    try {
      const est = 15 / (111320 * Math.cos((33.55 * Math.PI) / 180));
      const contour = rectangle(30, 22);
      const [trace, voisin] = [{ id: 'p1', vertices: contour }, { id: 'p2', vertices: contour.map(([lng, lat]) => [lng + est, lat] as LngLat) }];
      // le « × » de la liste retire le pan de tracé, comme à l'écran ; l'autre pan reste
      const liste = document.createElement('div');
      liste.innerHTML = '<button data-area-del="p1"></button>';
      liste.querySelector('button')!.addEventListener('click', () => Object.assign(m.ctx, { areas: [voisin], activeAreaId: 'p2', vertices: voisin.vertices }));
      Object.assign(m.ctx, { areas: [trace, voisin], activeAreaId: 'p1', activeArea: () => trace, dom: { ...m.ctx.dom, areasListEl: liste } });
      m.pose.enregistrerContour('sol');
      await m.pose.attendrePlan();
      const partage = demande.mock.calls[0][1]!;
      const points = partage.morceauxM.flat();
      expect(Math.min(...points.map((p) => p[0]))).toBeCloseTo(0, 2);
      expect(Math.max(...points.map((p) => p[0]))).toBeCloseTo(15, 2);
      expect(Math.max(...points.map((p) => p[1]))).toBeCloseTo(11, 2);
      expect(partage.morceauxM.reduce((s, c) => s + aireAnneauM2(c), 0)).toBeCloseTo(15 * 22, 0);
      expect(m.motif()).toBe('La partie commune avec le pan « Zone 1 » reste vide : un même endroit ne porte qu’un panneau.');
    } finally { m.restaurer(); }
  });

  it('deux champs au sol superposés : chacun, recalculé, laisse vide ce que l’autre occupe ; disjoints, rien n’est interdit', () => {
    const est = (m: number) => rectangle(30, 22).map(([lng, lat]) => [lng + m / (111320 * Math.cos((33.55 * Math.PI) / 180)), lat] as LngLat);
    const site = (m: number) => ({ surfacesPose: [{ kind: 'sol', id: 's1', label: 'Champ A', vertices: est(0) }, { kind: 'sol', id: 's2', label: 'Champ B', vertices: est(m) }] });
    const aire = (p: PartageDuChamp | null) => p!.morceauxM.reduce((s, c) => s + aireAnneauM2(c), 0);
    for (const [i, autre] of [[0, 'Champ B'], [1, 'Champ A']] as const) {
      const partage = partageDuChamp(site(20), site(20).surfacesPose[i]);
      expect(partage?.phrase).toBe(`La partie commune avec le champ au sol « ${autre} » reste vide : un même endroit ne porte qu’un panneau.`);
      expect(aire(partage)).toBeCloseTo(10 * 22, 0);
    }
    expect(partageDuChamp(site(30), site(30).surfacesPose[1])).toBeNull();
  });

  it('engineDepuisReponseMoteur : un plan sans modules publiés vaut null, jamais 0', () => {
    expect(engineDepuisReponseMoteur({ plans: [{}] }, 100).modules).toBeNull();
    expect(engineDepuisReponseMoteur(undefined, null).rowPitchM).toBeNull();
  });

  // Lot 25 — la réponse rendue par `useAtelierBoot.js::demanderPlanSurfaceDepuis` porte `_repereTables: 'rangees'`
  // exactement quand la demande a été tournée ; `engine` le recopie, et RIEN d'autre ne change.
  it('lot 25 — engineDepuisReponseMoteur écrit repereTables seulement sur _repereTables === « rangees », sinon aucune clé', () => {
    const avant = engineDepuisReponseMoteur(REPONSE, 660);
    expect(Object.keys(avant)).toEqual(['modules', 'rowPitchM', 'tables', 'groundCoverageRatio', 'versionMoteur', 'hashEntree']);
    expect('repereTables' in avant).toBe(false);
    const tourne = engineDepuisReponseMoteur({ ...(REPONSE as object), _repereTables: 'rangees' }, 660);
    expect(tourne.repereTables).toBe('rangees');
    const { repereTables: _m, ...reste } = tourne;
    expect(reste).toStrictEqual(avant);
    for (const autre of ['carte', true, null, undefined, 'Rangees']) {
      const e = engineDepuisReponseMoteur({ ...(REPONSE as object), _repereTables: autre }, 660);
      expect(e).toStrictEqual(avant);
      expect(JSON.stringify(e)).toBe(JSON.stringify(avant));
    }
  });

  it('lot 25 — le marqueur fait l’aller-retour du document ; un document sans marqueur ressort identique', async () => {
    const m = monter(async () => ({ ...(REPONSE as object), _repereTables: 'rangees' }));
    try {
      m.pose.enregistrerContour('sol');
      await m.pose.attendrePlan();
      const s = m.pose.surfaces()[0];
      expect(s.engine?.repereTables).toBe('rangees');
      const doc = JSON.parse(JSON.stringify(emettreSurfacesPose([s])));
      expect(doc.poseSurfaces[0].engine.repereTables).toBe('rangees');
      expect(lireSurfacesPose(doc)[0].engine?.repereTables).toBe('rangees');
      expect(emettreSurfacesPose(lireSurfacesPose(doc))).toStrictEqual(doc);
    } finally { m.restaurer(); }
    const sans = monter(async () => REPONSE);
    try {
      sans.pose.enregistrerContour('sol');
      await sans.pose.attendrePlan();
      const doc = JSON.parse(JSON.stringify(emettreSurfacesPose(sans.pose.surfaces())));
      expect('repereTables' in doc.poseSurfaces[0].engine).toBe(false);
      expect(emettreSurfacesPose(lireSurfacesPose(doc))).toStrictEqual(doc);
      expect(JSON.stringify(emettreSurfacesPose(lireSurfacesPose(doc)))).toBe(JSON.stringify(doc));
    } finally { sans.restaurer(); }
  });

  // Lot 25 — un champ au sol tracé, enregistré AVANT le lot avec un azimut ≠ sud, a des tables calculées sur le contour
  // non tourné et rien ne le disait : l'atelier le dit en une phrase, sans changer le dessin.
  const ancien = (): SurfacePose => {
    const v = creerChampSol({ id: 'sol-1', vertices: rectangle(40, 10), inclinaisonDeg: 20 });
    if (!v.ok) throw new Error('la saisie aurait dû être acceptée');
    return { ...v.surface, rowAzimuthDeg: 90, engine: { modules: 24, tables: [{ x0: 0, x1: 6, y0: 0, y1: 2 }] } };
  };

  it('lot 25 — champARecalculer : sol tracé, azimut ≠ 180, tables présentes, marqueur absent — et rien d’autre', () => {
    const a = ancien();
    expect(champARecalculer(a)).toBe(true);
    expect(champARecalculer({ ...a, rowAzimuthDeg: 135 })).toBe(true);
    expect(champARecalculer({ ...a, engine: { ...a.engine, repereTables: 'rangees' } })).toBe(false);
    for (const az of [180, -180, 540]) expect(champARecalculer({ ...a, rowAzimuthDeg: az })).toBe(false);
    expect(champARecalculer({ ...a, rowAzimuthDeg: null })).toBe(false);
    const sansAz = { ...a };
    delete sansAz.rowAzimuthDeg;
    expect(champARecalculer(sansAz)).toBe(false);
    expect(champARecalculer({ ...a, engine: { modules: 0, tables: [] } })).toBe(false);
    expect(champARecalculer({ ...a, engine: undefined })).toBe(false);
    const rectangleSaisi = { ...a };
    delete rectangleSaisi.vertices;
    expect(champARecalculer(rectangleSaisi)).toBe(false);
    expect(champARecalculer({ ...a, vertices: a.vertices!.slice(0, 2) })).toBe(false);
    expect(champARecalculer({ ...a, kind: 'ombriere' })).toBe(false);
    expect(champARecalculer(null)).toBe(false);
  });

  it('lot 25 — la liste de l’atelier dit en une phrase qu’un ancien champ est à recalculer ; le dessin ne change pas', () => {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body><div id="zones"></div></body>').window.document;
    try {
      const a = ancien();
      const marque: SurfacePose = { ...ancien(), id: 'sol-2', engine: { ...a.engine, repereTables: 'rangees' } };
      const sud: SurfacePose = { ...ancien(), id: 'sol-3', rowAzimuthDeg: 180 };
      const ctx = {
        vertices: [], areas: [], activeArea: () => undefined, dom: { areasWindowEl: g.document!.getElementById('zones') },
        opts: {}, surfacesPose: [a, marque, sud],
      } as unknown as Parameters<typeof monterAtelierPose>[0];
      const dessinAvant = JSON.stringify(construireMaillagesPose([a], origineContour(a.vertices!)!, false).map((m) => [m.name, m.position.toArray(), m.quaternion.toArray()]));
      monterAtelierPose(ctx, { setStatus: vi.fn() });
      const phrase = (id: string) => g.document!.querySelector(`[data-pose-ligne-surface="${id}"] [data-pose-a-recalculer]`)?.textContent ?? null;
      expect(phrase('sol-1')).toBe(PHRASE_CHAMP_A_RECALCULER);
      expect(PHRASE_CHAMP_A_RECALCULER).toContain('recalculez-le');
      expect(phrase('sol-2')).toBeNull();
      expect(phrase('sol-3')).toBeNull();
      expect(JSON.stringify(construireMaillagesPose([a], origineContour(a.vertices!)!, false).map((m) => [m.name, m.position.toArray(), m.quaternion.toArray()]))).toBe(dessinAvant);
      expect(a.engine?.repereTables).toBeUndefined(); // l'afficher ne pose pas le marqueur
    } finally { g.document = avant; }
  });
});

// ACAL1412 — le pan qui a servi à tracer le champ au sol restait À CÔTÉ de la surface : le devis chiffrait le
// champ deux fois (Zone 1 (6) + Zone 2 (50) + Champ au sol 1 (50) = 106). La liste des pans est ici celle de la
// page hôte : boutons « × » / « Voir » de zones.ts, écouteur de roof-tool-pro11.ts (deleteArea / selectArea).
describe('ACAL1412 — « Enregistrer le contour tracé » remplace le pan de tracé, annulable', () => {
  const monter = () => {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    const doc: Document = new JSDOM('<!doctype html><body><div id="zones"></div><ul id="pans"></ul></body>').window.document;
    g.document = doc;
    const z1 = { id: 'z1', label: 'Zone 1', vertices: rectangle(5, 4), obstacles: [] } as unknown as AreaRecord;
    const z2 = { id: 'z2', label: 'Zone 2', vertices: [], obstacles: [] } as unknown as AreaRecord;
    const areas: AreaRecord[] = [z1, z2];
    const listeEl = doc.getElementById('pans')!;
    const ctx = {
      vertices: rectangle(15, 12.2), obstacles: [], areas, activeAreaId: 'z2',
      activeArea: () => areas.find((a) => a.id === ctx.activeAreaId),
      dom: { areasWindowEl: doc.getElementById('zones'), areasListEl: listeEl }, opts: {},
    } as unknown as Parameters<typeof monterAtelierPose>[0] & { activeAreaId: string };
    const rendrePans = () => { listeEl.innerHTML = areas.map((a) => `<li><button data-area-select="${a.id}">Voir</button><button data-area-del="${a.id}">×</button></li>`).join(''); };
    listeEl.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const sel = t.closest<HTMLElement>('[data-area-select]')?.dataset.areaSelect;
      const del = t.closest<HTMLElement>('[data-area-del]')?.dataset.areaDel;
      if (sel) { ctx.activeAreaId = sel; ctx.vertices = areas.find((a) => a.id === sel)!.vertices.slice(); }
      else if (del) { areas.splice(areas.findIndex((a) => a.id === del), 1); ctx.activeAreaId = areas[0].id; ctx.vertices = areas[0].vertices.slice(); }
      rendrePans();
    });
    rendrePans();
    const statut = vi.fn();
    const pose = monterAtelierPose(ctx, { setStatus: statut })!;
    return { pose, ctx, areas, statut, doc, restaurer: () => { g.document = avant; } };
  };

  it('après enregistrement du contour, le pan de tracé n’existe plus, un Annuler le rétablit', () => {
    const m = monter();
    try {
      const trace = m.ctx.vertices.slice();
      m.pose.enregistrerContour('sol');
      expect(m.areas.map((a) => a.id)).toEqual(['z1']);
      expect(m.pose.surfaces().map((s) => s.label)).toEqual(['Champ au sol 1']);
      expect(m.statut).toHaveBeenLastCalledWith(expect.stringContaining('Le tracé est devenu la surface Champ au sol 1 — Annuler le défait'));
      const annuler = m.doc.querySelector<HTMLButtonElement>('[data-pose-annuler]')!;
      expect(annuler.hidden).toBe(false);
      annuler.click();
      expect(m.areas.map((a) => a.id)).toEqual(['z1', 'z2']);
      expect(m.areas[1].vertices).toEqual(trace);
      expect(m.ctx.activeAreaId).toBe('z2');
      expect(m.pose.surfaces()).toHaveLength(0);
      expect(annuler.hidden).toBe(true);
      // Lot 22 — le nom du pan est libre (« Zone 3 », « Garage »…) : la phrase s'accorde avec « pan », jamais avec le nom.
      const dit = String(m.statut.mock.calls.at(-1)?.[0]);
      expect(dit).toBe(`${m.areas[1].label} : pan rétabli, la surface tracée est retirée.`);
      expect(dit).not.toMatch(/ rétabli :/);
    } finally { m.restaurer(); }
  });

  // Persistance — le document sérialisé APRÈS « Enregistrer le contour tracé » n'a plus le pan de tracé : rouvert,
  // il porte Zone 1 et la seule surface de pose, jamais « Zone 1 + Zone 2 + Champ au sol ».
  it('le document sérialisé après l’enregistrement du contour ne porte plus le pan de tracé', () => {
    const m = monter();
    try {
      m.pose.enregistrerContour('sol');
      const ctxDoc = { ...ctxDeBase(m.areas, 'z1'), surfacesPose: m.ctx.surfacesPose, shadeObstructions: [], environment: [],
        shadeFactors: null, shadeAnnualFactor: 1, prodPerKwc: null, sunDay: Number.NaN, sunHour: Number.NaN,
        consCurve: emptyCurve(), consHandEdited: false, consAppliances: [], consDailyTarget: 0, consSeasonal: false,
        consSummerFactor: 1.3, consWinterFactor: 0.9 } as unknown as Ctx;
      const doc = serialiserDocumentAtelier(ctxDoc, null,
        { devisOrigin: null, solarAccess: null, setbacks: uniformSetbacks(), horizonProfile: null, modules: null, coucheElectrique: null });
      expect((doc.zones as Array<{ id: string }>).map((z) => z.id)).toEqual(['z1']);
      const surfaces = (doc as unknown as { poseSurfaces?: Array<{ id: string }> }).poseSurfaces ?? [];
      expect(surfaces.map((s) => s.id)).toEqual(['sol-1']);
    } finally { m.restaurer(); }
  });

  // T4-X2-010 — le pan de tracé d'une ombrière restait un pan de toit : rouvert, il se pavait (6 modules en plus).
  it('ombrière : le pan de tracé est retiré aussi ; une façade garde le pan (c’est le bâtiment)', () => {
    const m = monter();
    try {
      m.pose.enregistrerContour('ombriere');
      expect(m.areas.map((a) => a.id)).toEqual(['z1']);
      expect(m.pose.surfaces().map((s) => s.kind)).toEqual(['ombriere']);
    } finally { m.restaurer(); }
    const f = monter();
    try {
      f.pose.enregistrerContour('facade');
      expect(f.areas.map((a) => a.id)).toEqual(['z1', 'z2']);
    } finally { f.restaurer(); }
  });

  it('sans bouton « × » ni « + Ajouter une zone », aucun pan n’est retiré : la surface s’ajoute, rien d’autre', () => {
    const m = monter();
    try {
      m.doc.getElementById('pans')!.innerHTML = '';
      m.pose.enregistrerContour('sol');
      expect(m.areas.map((a) => a.id)).toEqual(['z1', 'z2']);
      expect(m.pose.surfaces()).toHaveLength(1);
      expect(m.doc.querySelector<HTMLButtonElement>('[data-pose-annuler]')!.hidden).toBe(true);
    } finally { m.restaurer(); }
  });
});

// Demande croisée (ACAL1412, critique de la vague A) — le champ au sol tracé sur le SEUL pan du site : la liste n'a pas
// de « × » (un seul pan), le pan restait à côté de la surface et le site comptait le champ deux fois.
describe('ACAL1412 — champ au sol tracé sur le seul pan : il reste UNE surface, Annuler rétablit le pan', () => {
  it.each(['sol', 'ombriere'] as const)('pan unique : un pan vierge le remplace (aucun panneau), la surface est seule à compter ; Annuler rend le pan tracé (%s, ACAL1965)', (genre) => {
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    const doc: Document = new JSDOM('<!doctype html><body><div id="zones"></div><ul id="pans"></ul><button id="ajout"></button></body>').window.document;
    g.document = doc;
    try {
      const trace = rectangle(15, 12.2);
      const areas: AreaRecord[] = [{ id: 'z1', label: 'Zone 1', vertices: trace.slice(), obstacles: [] } as unknown as AreaRecord];
      const listeEl = doc.getElementById('pans')!;
      const ajout = doc.getElementById('ajout') as HTMLButtonElement;
      const ctx = {
        vertices: trace.slice(), obstacles: [], areas, activeAreaId: 'z1', activeArea: () => areas.find((a) => a.id === ctx.activeAreaId),
        dom: { areasWindowEl: doc.getElementById('zones'), areasListEl: listeEl, addAreaBtn: ajout }, opts: {},
      } as unknown as Parameters<typeof monterAtelierPose>[0] & { activeAreaId: string; vertices: unknown[] };
      // Comme zones.ts : le « × » n'existe qu'à partir de deux pans ; « + Ajouter une zone » crée un pan vierge actif.
      const rendrePans = () => { listeEl.innerHTML = areas.map((a) => `<li><button data-area-select="${a.id}">Voir</button>${areas.length > 1 ? `<button data-area-del="${a.id}">×</button>` : ''}</li>`).join(''); };
      ajout.addEventListener('click', () => { areas.push({ id: 'z2', label: 'Zone 2', vertices: [], obstacles: [] } as unknown as AreaRecord); ctx.activeAreaId = 'z2'; ctx.vertices = []; rendrePans(); });
      listeEl.addEventListener('click', (e) => {
        const t = e.target as HTMLElement;
        const sel = t.closest<HTMLElement>('[data-area-select]')?.dataset.areaSelect;
        const del = t.closest<HTMLElement>('[data-area-del]')?.dataset.areaDel;
        if (sel) { ctx.activeAreaId = sel; ctx.vertices = areas.find((a) => a.id === sel)!.vertices.slice(); }
        else if (del) { const actif = ctx.activeAreaId === del; areas.splice(areas.findIndex((a) => a.id === del), 1); if (actif) ctx.activeAreaId = areas[0].id; }
        rendrePans();
      });
      rendrePans();
      const pose = monterAtelierPose(ctx, { setStatus: vi.fn() })!;
      pose.enregistrerContour(genre);
      expect(areas.map((a) => a.vertices.length)).toEqual([0]); // un seul pan, vierge : aucun panneau chiffré deux fois
      expect(pose.surfaces()).toHaveLength(1);
      const annuler = doc.querySelector<HTMLButtonElement>('[data-pose-annuler]')!;
      expect(annuler.hidden).toBe(false);
      annuler.click();
      expect(areas.map((a) => a.id)).toEqual(['z1']);
      expect(areas[0].vertices).toEqual(trace);
      expect(ctx.activeAreaId).toBe('z1');
      expect(pose.surfaces()).toHaveLength(0);
    } finally { g.document = avant; }
  });
});

describe('prochainRang — un compteur par genre, jamais un identifiant déjà pris', () => {
  it('le premier sol après une ombrière est « 1 », pas « 2 »', () => {
    expect(prochainRang([{ id: 'ombriere-1' }], 'sol')).toBe(1);
    expect(prochainRang([{ id: 'sol-1' }, { id: 'ombriere-1' }], 'ombriere')).toBe(2);
  });
  it('sol-1 et sol-2 puis sol-1 supprimée : la suivante est sol-1, pas un second sol-2', () => {
    expect(prochainRang([{ id: 'sol-2' }], 'sol')).toBe(1);
    expect(prochainRang([{ id: 'sol-1' }, { id: 'sol-2' }], 'sol')).toBe(3);
  });
});
