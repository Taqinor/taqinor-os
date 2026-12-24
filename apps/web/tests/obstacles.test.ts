// Géométrie pure des obstacles de toiture (preview privé /preview/toiture-3d-pro-3).
// Vérifie : un rectangle centre+dimensions retombe sur ses dimensions au cm près ;
// le glissé mesure la bonne taille ; le scale est uniforme ; les bornes tiennent.
import { describe, expect, it } from 'vitest';
import {
  OBSTACLE_MAX_DIM_M,
  OBSTACLE_MIN_DIM_M,
  OBSTACLE_MAX_HEIGHT_M,
  OBSTACLE_MIN_HEIGHT_M,
  OBSTACLE_STEP_FACTOR,
  NON_ENGAGEABLE_PROVENANCES,
  clampDim,
  defaultObstacle,
  duplicatedObstacle,
  gridPositions,
  isNonEngageable,
  obstacleFromDrag,
  obstacleRing,
  resizedObstacle,
  ringDimsM,
  scaledObstacle,
  withHeight,
  withProvenance,
  type Obstacle,
} from '../src/lib/obstacles';
import type { LngLat } from '../src/lib/roof';
import { degagementObstacle } from '../src/scripts/roofPro11/types';
import { titreZone } from '../src/scripts/roofPro11/zones'; // ACAL2152
import { panDuCentre, obstaclesDuPan, panDuClic } from '../src/scripts/roofPro11/obstacleHorsToit'; // D-ACAL-317
import { DEG2M, DEG2RAD } from '../src/scripts/roofPro11/constants'; // D-ACAL-317

const at = (lng: number, lat: number, lengthM: number, widthM: number): Obstacle => ({
  id: 'o1',
  centerLng: lng,
  centerLat: lat,
  lengthM,
  widthM,
});

describe('obstacleRing ⇆ ringDimsM — la mesure retombe sur les dimensions', () => {
  for (const [lengthM, widthM] of [
    [3, 2],
    [1.5, 4],
    [0.8, 0.8],
    [10, 6],
  ] as const) {
    it(`${lengthM} m × ${widthM} m retombe au cm près`, () => {
      const ring = obstacleRing(at(-7.62, 33.59, lengthM, widthM));
      const dims = ringDimsM(ring);
      expect(dims.lengthM).toBeCloseTo(lengthM, 2);
      expect(dims.widthM).toBeCloseTo(widthM, 2);
    });
  }

  it('mesure correcte à une autre latitude (correction du cosinus)', () => {
    const ring = obstacleRing(at(-5.0, 31.0, 5, 3));
    const dims = ringDimsM(ring);
    expect(dims.lengthM).toBeCloseTo(5, 2);
    expect(dims.widthM).toBeCloseTo(3, 2);
  });
});

describe('obstacleFromDrag — mesure le rectangle glissé', () => {
  it('un glissé de ~6 m × ~4 m donne ces dimensions', () => {
    const DEG2M = (Math.PI / 180) * 6378137;
    const lat = 33.59;
    const cosLat = Math.cos((lat * Math.PI) / 180);
    const a: LngLat = [-7.62, lat];
    const b: LngLat = [-7.62 + 4 / (DEG2M * cosLat), lat + 6 / DEG2M];
    const o = obstacleFromDrag('x', a, b);
    expect(o.lengthM).toBeCloseTo(6, 1);
    expect(o.widthM).toBeCloseTo(4, 1);
    // centre = milieu du glissé
    expect(o.centerLat).toBeCloseTo(lat + 3 / DEG2M, 6);
  });

  it('un glissé minuscule est borné au minimum', () => {
    const a: LngLat = [-7.62, 33.59];
    const b: LngLat = [-7.62 + 1e-7, 33.59 + 1e-7];
    const o = obstacleFromDrag('x', a, b);
    expect(o.lengthM).toBe(OBSTACLE_MIN_DIM_M);
    expect(o.widthM).toBe(OBSTACLE_MIN_DIM_M);
  });
});

describe('scaledObstacle — agrandissement UNIFORME, centre conservé', () => {
  it('le + multiplie les deux côtés par le même facteur', () => {
    const o = at(-7.62, 33.59, 3, 2);
    const bigger = scaledObstacle(o, OBSTACLE_STEP_FACTOR);
    expect(bigger.lengthM).toBeCloseTo(3 * OBSTACLE_STEP_FACTOR, 6);
    expect(bigger.widthM).toBeCloseTo(2 * OBSTACLE_STEP_FACTOR, 6);
    expect(bigger.centerLng).toBe(o.centerLng);
    expect(bigger.centerLat).toBe(o.centerLat);
    // ratio d'aspect inchangé = scale uniforme
    expect(bigger.lengthM / bigger.widthM).toBeCloseTo(o.lengthM / o.widthM, 6);
  });

  it('le − ne descend jamais sous le minimum', () => {
    const o = at(-7.62, 33.59, OBSTACLE_MIN_DIM_M, OBSTACLE_MIN_DIM_M);
    const smaller = scaledObstacle(o, 1 / OBSTACLE_STEP_FACTOR);
    expect(smaller.lengthM).toBe(OBSTACLE_MIN_DIM_M);
    expect(smaller.widthM).toBe(OBSTACLE_MIN_DIM_M);
  });
});

describe('resizedObstacle + clampDim — saisie exacte, bornée', () => {
  it('applique la longueur/largeur saisies en conservant le centre', () => {
    const o = at(-7.62, 33.59, 3, 2);
    const r = resizedObstacle(o, 5.5, 1.2);
    expect(r.lengthM).toBeCloseTo(5.5, 6);
    expect(r.widthM).toBeCloseTo(1.2, 6);
    expect(r.centerLng).toBe(o.centerLng);
  });

  it('borne les valeurs aberrantes', () => {
    expect(clampDim(0)).toBe(OBSTACLE_MIN_DIM_M);
    expect(clampDim(-4)).toBe(OBSTACLE_MIN_DIM_M);
    expect(clampDim(NaN)).toBe(OBSTACLE_MIN_DIM_M);
    expect(clampDim(1000)).toBe(OBSTACLE_MAX_DIM_M);
    expect(clampDim(3.3)).toBe(3.3);
  });

  it('defaultObstacle est un carré centré sur le point', () => {
    const o = defaultObstacle('z', [-7.62, 33.59]);
    expect(o.lengthM).toBe(o.widthM);
    expect(o.centerLng).toBe(-7.62);
  });
});

describe('CAL66 — withHeight : hauteur SAISIE, jamais inventée', () => {
  it('applique une hauteur finie et positive, bornée', () => {
    const o = at(-7.62, 33.59, 1.5, 1.5);
    expect(withHeight(o, 1.2).heightM).toBe(1.2);
    expect(withHeight(o, 1000).heightM).toBe(OBSTACLE_MAX_HEIGHT_M);
    expect(withHeight(o, 0.001).heightM).toBe(OBSTACLE_MIN_HEIGHT_M);
  });

  it('efface la hauteur (jamais une valeur par défaut) sur une saisie vide/nulle/aberrante', () => {
    const withH = withHeight(at(-7.62, 33.59, 1.5, 1.5), 2);
    expect('heightM' in withHeight(withH, null)).toBe(false);
    expect('heightM' in withHeight(withH, undefined)).toBe(false);
    expect('heightM' in withHeight(withH, 0)).toBe(false);
    expect('heightM' in withHeight(withH, -3)).toBe(false);
    expect('heightM' in withHeight(withH, NaN)).toBe(false);
  });

  it('un obstacle sans heightM (défaut) n’en porte toujours pas — comportement historique', () => {
    expect('heightM' in at(-7.62, 33.59, 1.5, 1.5)).toBe(false);
  });
});

describe('CAL72 — withProvenance + isNonEngageable', () => {
  it('applique/efface la provenance', () => {
    const o = at(-7.62, 33.59, 1.5, 1.5);
    expect(withProvenance(o, 'MESURE').provenance).toBe('MESURE');
    expect('provenance' in withProvenance(withProvenance(o, 'MESURE'), null)).toBe(false);
  });

  it('PLAN et DEVINE (et leurs équivalents RELEVE/MESURE) rendent le compte NON engageable', () => {
    expect(NON_ENGAGEABLE_PROVENANCES).toEqual(['PLAN', 'DEVINE']);
    expect(isNonEngageable('PLAN')).toBe(true);
    expect(isNonEngageable('DEVINE')).toBe(true);
    expect(isNonEngageable('MESURE')).toBe(false);
    expect(isNonEngageable('RELEVE')).toBe(false);
    expect(isNonEngageable('MESURE_DOUTEUX')).toBe(false);
    expect(isNonEngageable('DECLARE_CLIENT')).toBe(false);
    expect(isNonEngageable('ECARTE')).toBe(false);
  });

  it('provenance absente n’est jamais bloquante (comportement historique)', () => {
    expect(isNonEngageable(undefined)).toBe(false);
    expect(isNonEngageable(null)).toBe(false);
  });
});

describe('CAL73 — duplicatedObstacle + gridPositions', () => {
  it('duplicatedObstacle copie tout SAUF id et centre', () => {
    const o = withProvenance(withHeight(at(-7.62, 33.59, 2, 1.5), 1.2), 'MESURE');
    const dup = duplicatedObstacle(o, 'obs-2', [-7.63, 33.6]);
    expect(dup.id).toBe('obs-2');
    expect(dup.centerLng).toBe(-7.63);
    expect(dup.centerLat).toBe(33.6);
    expect(dup.lengthM).toBe(o.lengthM);
    expect(dup.widthM).toBe(o.widthM);
    expect(dup.heightM).toBe(o.heightM);
    expect(dup.provenance).toBe(o.provenance);
  });

  it('gridPositions : N×M points au pas saisi, centrés sur l’origine', () => {
    const pts = gridPositions([-7.62, 33.59], 5, 3, 1);
    expect(pts).toHaveLength(3);
    // Une seule rangée : les 3 points partagent la MÊME latitude (alignés est-ouest).
    expect(pts.every((p) => p[1] === pts[0][1])).toBe(true);
    expect(pts[1][0]).toBeCloseTo(-7.62, 6); // colonne centrale = l'origine
    expect(pts[1][1]).toBeCloseTo(33.59, 6);
  });

  it('gridPositions : pas/compte invalides → []', () => {
    expect(gridPositions([-7.62, 33.59], 0, 3, 3)).toEqual([]);
    expect(gridPositions([-7.62, 33.59], -5, 3, 3)).toEqual([]);
    expect(gridPositions([-7.62, 33.59], 5, 0, 3)).toEqual([]);
    expect(gridPositions([-7.62, 33.59], 5, 3, -1)).toEqual([]);
    expect(gridPositions([-7.62, 33.59], NaN, 3, 3)).toEqual([]);
  });

  it('gridPositions : 20 lanterneaux (4×5) en une trame', () => {
    expect(gridPositions([-7.62, 33.59], 3, 4, 5)).toHaveLength(20);
  });
});

// D-ACAL-317 (fondateur, 22/12/2026) — à cheval sur deux pans : rangé au pan de son CENTRE.
describe('D-ACAL-317 — le pan d’un obstacle est celui de son centre', () => {
  const m = (x: number, y: number): LngLat => [-7.62 + x / (DEG2M * Math.cos(33.59 * DEG2RAD)), 33.59 + y / DEG2M];
  const carre = (id: string, x0: number) => ({ id, vertices: [m(x0, 0), m(x0 + 10, 0), m(x0 + 10, 10), m(x0, 10)] });
  const A = carre('A', 0), B = carre('B', 10); // faîtage commun à x = 10
  const a = (x: number, y = 5) => ({ id: 'o', centerLng: m(x, y)[0], centerLat: m(x, y)[1], lengthM: 2, widthM: 2 });

  it('à cheval, centre côté A → A ; déplacé côté B → B ; d’où qu’il vienne', () => {
    for (const origine of ['A', 'B']) {
      expect(panDuCentre(a(9.5), [A, B], origine)).toBe('A');
      expect(panDuCentre(a(10.5), [A, B], origine)).toBe('B');
    }
  });
  it('centre hors de tout pan : le plus proche ; à égalité, le pan d’origine', () => {
    expect(panDuCentre(a(-3), [A, B], 'B')).toBe('A');
    expect(panDuCentre(a(23), [A, B], 'A')).toBe('B');
    expect(panDuCentre(a(10, 14), [A, B], 'B')).toBe('B');
    expect(panDuCentre(a(10, 14), [A, B], 'A')).toBe('A');
  });
  it('un pan verrouillé ne reçoit rien et garde les siens ; un tracé en cours garde le sien hors de tout pan', () => {
    expect(panDuCentre(a(9.5), [{ ...A, verrouille: true }, B], 'B')).toBe('B');
    expect(panDuCentre(a(10.5), [{ ...A, verrouille: true }, B], 'A')).toBe('B');
    expect(panDuCentre(a(-3), [{ ...A, verrouille: true }, B], 'A')).toBe('A');
    expect(panDuCentre(a(-3), [A, { id: 'C', vertices: [] }], 'C')).toBe('C');
  });
  it('relecture : la liste qui compte pour chaque pan suit le centre ; toit à un pan : la liste telle quelle', () => {
    const o = a(9.5);
    const ctx = { activeAreaId: 'B', closed: true, vertices: B.vertices, obstacles: [o], areas: [{ ...A, obstacles: [] }, { ...B, obstacles: [] }] };
    expect(obstaclesDuPan(ctx, 'A')).toEqual([o]);
    expect(obstaclesDuPan(ctx)).toEqual([]);
    expect(ctx.obstacles).toEqual([o]); // lecture seule
    const seul = { ...ctx, areas: [{ ...B, obstacles: [] }] };
    expect(obstaclesDuPan(seul)).toBe(seul.obstacles);
  });
});

describe('Rejeu 32 — un clic sur un autre pan le choisit', () => {
  const carre = (x0: number, y0: number): [number, number][] => [[x0, y0], [x0 + 1, y0], [x0 + 1, y0 + 1], [x0, y0 + 1]];
  const atelier = { activeAreaId: 'z1', closed: true, vertices: carre(0, 0), areas: [{ id: 'z1', vertices: carre(0, 0) }, { id: 'z2', vertices: carre(0, 1) }, { id: 'z3', vertices: carre(2, 0), verrouille: true }] };
  it('dans l’autre pan : son id ; dans le pan actif, hors de tout pan ou sur un obstacle : rien', () => {
    expect(panDuClic([0.5, 1.5], atelier, false)).toBe('z2');
    expect(panDuClic([0.5, 0.5], atelier, false)).toBeNull();
    expect(panDuClic([5, 5], atelier, false)).toBeNull();
    expect(panDuClic([0.5, 1.5], atelier, true)).toBeNull(); // le clic choisit l'obstacle, pas le pan
  });
  it('un pan verrouillé se choisit aussi (il se regarde ; ses gestes restent refusés)', () => {
    expect(panDuClic([2.5, 0.5], atelier, false)).toBe('z3');
  });
});

describe('ACAL2152 — le titre d’une zone sur la carte n’emploie aucun mot en majuscules', () => {
  it('repère + nature en minuscules ; sans repère, la nature seule', () => {
    expect(titreZone({ label: 'Bande technique', nature: 'INTERDITE' })).toBe('Bande technique — interdite');
    expect(titreZone({ label: 'Local', nature: 'RESERVEE' })).toBe('Local — réservée');
    expect(titreZone({ nature: 'PREFEREE' })).toBe('préférée');
  });
});

describe('OBS-TEXTES — la page d’aperçu ne promet pas un dégagement unique', () => {
  it('le dégagement dépend du type : la phrase ne donne pas 0,3 m pour tous', async () => {
    const { readFileSync } = await import('node:fs');
    const page = readFileSync('src/pages/preview/toiture-3d-pro-11.astro', 'utf8').replace(/\s+/g, ' ');
    expect(degagementObstacle({ type: 'cheminee' } as never)).toBe(0.5);
    expect(page).not.toContain('0,3 m est réservé');
    expect(page).toContain('Un dégagement est réservé autour de chaque obstacle, selon son type.');
  });
});
