// @vitest-environment jsdom
// CALX89 — MAGNÉTISME ANGULAIRE DU TRACÉ. Ce fichier prouve la partie qui FAIT la tâche,
// sans DOM ni carte : le segment se cale sur le multiple de pas le plus proche quand l'écart
// est sous la tolérance, le point est rendu TEL QUEL hors tolérance, le PREMIER point d'un
// tracé n'est jamais contraint, et un pas nul (puce éteinte) rend le point cliqué point pour
// point — le tracé d'aujourd'hui.
import { describe, expect, it, vi } from 'vitest';
import {
  contraindreAngle,
  capEntreDeg,
  distanceEntreM,
  normaliserDeg,
  pointDepuisCap,
  projeterSurArete,
  distanceAAreteM,
  insertionSurContour,
  supprimerSommet,
  metresParPixel,
  aimanterAuxZones,
  accrocheAuxZones,
  pivoterAnneau,
  pivoterPoint,
  centroideAnneau,
  dimensionsRectangleM,
  redimensionnerRectangle,
  azimutNormaleArete,
  PAS_ANGLE_DEG,
  TOLERANCE_ANGLE_DEG,
} from './snap';
import { DEG2M, DEG2RAD, MOROCCO_CENTER, WGS84_RADIUS } from './constants';
import { anneauEnForme, lireCotes, monterToitParCotes, rectangleDepuisCotes } from './toitParCotes';
import { decouperContour, formeDuToit, monterFormesToit } from './formesToit';
import { generateRoofShapePans } from './scene3d';
import { type AreaRecord } from '../../lib/roofAreas';
import { geodesicAreaM2 } from '../../lib/roof';
import { type LngLat } from '../../lib/roof';

const DEG2M = DEG2RAD * WGS84_RADIUS;

/** Point à `dM` mètres de `o` dans la direction `capDeg` — construit à la main (plan
 *  tangent local), pour ne pas fabriquer le cas de test avec la fonction testée. */
function depuis(o: LngLat, capDeg: number, dM: number): LngLat {
  const cosLat = Math.cos(o[1] * DEG2RAD);
  const dNord = dM * Math.cos(capDeg * DEG2RAD);
  const dEst = dM * Math.sin(capDeg * DEG2RAD);
  return [o[0] + dEst / (DEG2M * cosLat), o[1] + dNord / DEG2M];
}

const P: LngLat = [-7.6, 33.5];
/** Sommet AVANT `P`, plein sud de P : le segment de référence pointe donc plein NORD (cap 0). */
const AVANT: LngLat = depuis(P, 180, 40);

describe('CALX89 — normaliserDeg', () => {
  it('ramène tout angle dans (-180, 180]', () => {
    expect(normaliserDeg(0)).toBe(0);
    expect(normaliserDeg(90)).toBe(90);
    expect(normaliserDeg(370)).toBeCloseTo(10, 10);
    expect(normaliserDeg(-190)).toBeCloseTo(170, 10);
    expect(normaliserDeg(180)).toBe(180);
    expect(normaliserDeg(-180)).toBe(180);
  });
});

describe('CALX89 — contraindreAngle : le multiple exact', () => {
  it('un segment à 88° du côté précédent se cale EXACTEMENT sur 90°, distance conservée', () => {
    const brut = depuis(P, 88, 100);
    const cale = contraindreAngle(P, AVANT, brut, 90);
    expect(cale).not.toEqual(brut);
    // Référence = cap du segment AVANT→P (plein nord, 0°) ⇒ la cible absolue est 90°.
    expect(capEntreDeg(P, cale)).toBeCloseTo(90, 6);
    expect(distanceEntreM(P, cale)).toBeCloseTo(distanceEntreM(P, brut), 6);
  });

  it('un pas de 45° capture aussi les pans coupés', () => {
    const brut = depuis(P, 47, 60);
    const cale = contraindreAngle(P, AVANT, brut, 45);
    expect(capEntreDeg(P, cale)).toBeCloseTo(45, 6);
  });

  it('un segment DÉJÀ sur le multiple ne bouge pas de façon perceptible', () => {
    const brut = depuis(P, 0, 50); // prolonge le côté précédent : écart relatif nul
    const cale = contraindreAngle(P, AVANT, brut, 90);
    expect(distanceEntreM(brut, cale)).toBeLessThan(0.001);
  });

  it('les deux pas proposés sont bien 90° puis 45°', () => {
    expect([...PAS_ANGLE_DEG]).toEqual([90, 45]);
  });
});

describe('CALX89 — contraindreAngle : hors tolérance, le point cliqué est intouché', () => {
  it('un écart de 30° au pas de 90° laisse le point EXACTEMENT où il a été cliqué', () => {
    const brut = depuis(P, 60, 100); // 30° du multiple 90°, très au-delà de la tolérance
    const cale = contraindreAngle(P, AVANT, brut, 90);
    expect(cale).toBe(brut); // même référence : rien n'a été recalculé
  });

  it('juste au-delà de la tolérance : intouché ; juste en deçà : calé', () => {
    const dehors = depuis(P, 90 + TOLERANCE_ANGLE_DEG + 1, 80);
    expect(contraindreAngle(P, AVANT, dehors, 90)).toBe(dehors);
    const dedans = depuis(P, 90 + TOLERANCE_ANGLE_DEG - 1, 80);
    expect(capEntreDeg(P, contraindreAngle(P, AVANT, dedans, 90))).toBeCloseTo(90, 6);
  });
});

describe('CALX89 — le PREMIER point d’un tracé n’est jamais contraint', () => {
  it('sans sommet précédent, le candidat est rendu tel quel', () => {
    const brut: LngLat = [-7.5991, 33.5007];
    expect(contraindreAngle(null, null, brut, 90)).toBe(brut);
    expect(contraindreAngle(undefined, undefined, brut, 45)).toBe(brut);
  });

  it('un candidat confondu avec le sommet précédent n’est pas déplacé', () => {
    const brut: LngLat = [P[0], P[1]];
    expect(contraindreAngle(P, AVANT, brut, 90)).toBe(brut);
  });
});

describe('CALX89 — deuxième point : la référence est le NORD VRAI', () => {
  it('un seul sommet posé : le premier côté s’aligne sur les points cardinaux', () => {
    const brut = depuis(P, 4, 70);
    const cale = contraindreAngle(P, null, brut, 90);
    expect(capEntreDeg(P, cale)).toBeCloseTo(0, 6);
  });
});

describe('CALX89 — PUCE ÉTEINTE : tracé identique à celui d’aujourd’hui, point pour point', () => {
  it('un pas nul/négatif/non fini rend le point cliqué tel quel', () => {
    const brut = depuis(P, 88, 100); // pourtant à portée d'accrochage
    expect(contraindreAngle(P, AVANT, brut, 0)).toBe(brut);
    expect(contraindreAngle(P, AVANT, brut, -90)).toBe(brut);
    expect(contraindreAngle(P, AVANT, brut, Number.NaN)).toBe(brut);
  });

  it('une suite de points posée puce éteinte est octet pour octet la suite cliquée', () => {
    const clics: LngLat[] = [
      [-7.6, 33.5],
      depuis(P, 88, 100),
      depuis(P, 3, 60),
      depuis(P, 271, 45),
    ];
    const poses: LngLat[] = [];
    for (const c of clics) {
      poses.push(contraindreAngle(poses[poses.length - 1], poses[poses.length - 2], c, 0));
    }
    expect(poses).toEqual(clics);
  });
});

// ————————————————————————————————————————————————————————————————————————
// CALX90 — SAISIE CLAVIER DE LA LONGUEUR ET DE L'ANGLE DU SEGMENT EN COURS.
// `pointDepuisCap` est la géométrie de la tâche : le sommet doit atterrir EXACTEMENT à la
// distance géodésique et au cap demandés — sinon une cote tapée au clavier est un mensonge.
// ————————————————————————————————————————————————————————————————————————
describe('CALX90 — pointDepuisCap : la cote tapée est la cote obtenue', () => {
  it('restitue la distance géodésique à moins d’un centimètre sur 100 m, aux quatre caps', () => {
    for (const cap of [0, 90, 180, 270]) {
      const p = pointDepuisCap(P, cap, 100);
      expect(Math.abs(distanceEntreM(P, p) - 100)).toBeLessThan(0.01);
    }
  });

  it('restitue le cap demandé aux quatre points cardinaux', () => {
    expect(capEntreDeg(P, pointDepuisCap(P, 0, 100))).toBeCloseTo(0, 6);
    expect(capEntreDeg(P, pointDepuisCap(P, 90, 100))).toBeCloseTo(90, 6);
    expect(Math.abs(capEntreDeg(P, pointDepuisCap(P, 180, 100)))).toBeCloseTo(180, 6);
    expect(capEntreDeg(P, pointDepuisCap(P, 270, 100))).toBeCloseTo(-90, 6);
  });

  it('cap 0 va vers le NORD, cap 90 vers l’EST (aucune convention inversée)', () => {
    expect(pointDepuisCap(P, 0, 100)[1]).toBeGreaterThan(P[1]);
    expect(pointDepuisCap(P, 90, 100)[0]).toBeGreaterThan(P[0]);
    expect(pointDepuisCap(P, 180, 100)[1]).toBeLessThan(P[1]);
    expect(pointDepuisCap(P, 270, 100)[0]).toBeLessThan(P[0]);
  });

  it('tient la précision sur des longueurs très différentes', () => {
    for (const d of [0.5, 12.34, 100, 987.65]) {
      expect(Math.abs(distanceEntreM(P, pointDepuisCap(P, 37, d)) - d)).toBeLessThan(0.01);
    }
  });

  it('une distance nulle ou non finie ne déplace RIEN (aucune longueur supposée)', () => {
    expect(pointDepuisCap(P, 90, 0)).toBe(P);
    expect(pointDepuisCap(P, 90, -10)).toBe(P);
    expect(pointDepuisCap(P, 90, Number.NaN)).toBe(P);
    expect(pointDepuisCap(P, Number.NaN, 100)).toBe(P);
  });
});

// ————————————————————————————————————————————————————————————————————————
// CALX91 — INSÉRER ET SUPPRIMER UN SOMMET SUR UNE ARÊTE D'UN CONTOUR FERMÉ.
// ————————————————————————————————————————————————————————————————————————
const A_ARETE: LngLat = [-7.6, 33.5];
const B_ARETE: LngLat = [-7.599, 33.5]; // plein est de A

describe('CALX91 — projeterSurArete', () => {
  it('un clic au-dessus du milieu rend le MILIEU exact de l’arête', () => {
    const milieuVrai: LngLat = [(A_ARETE[0] + B_ARETE[0]) / 2, (A_ARETE[1] + B_ARETE[1]) / 2];
    const clic: LngLat = [milieuVrai[0], milieuVrai[1] + 0.0002]; // au nord du milieu
    const projete = projeterSurArete(A_ARETE, B_ARETE, clic);
    expect(projete).not.toBeNull();
    expect(projete![0]).toBeCloseTo(milieuVrai[0], 12);
    expect(projete![1]).toBeCloseTo(milieuVrai[1], 12);
  });

  it('rend le point au quart quand le clic est au quart', () => {
    const clic: LngLat = [A_ARETE[0] + 0.00025, A_ARETE[1] + 0.0003];
    const projete = projeterSurArete(A_ARETE, B_ARETE, clic);
    expect(projete).not.toBeNull();
    expect(projete![0]).toBeCloseTo(A_ARETE[0] + 0.00025, 12);
  });

  it('un projeté HORS du segment est refusé (avant A comme après B)', () => {
    expect(projeterSurArete(A_ARETE, B_ARETE, [A_ARETE[0] - 0.0005, 33.5003])).toBeNull();
    expect(projeterSurArete(A_ARETE, B_ARETE, [B_ARETE[0] + 0.0005, 33.5003])).toBeNull();
  });

  it('un clic pile sur un sommet existant n’insère pas de doublon', () => {
    expect(projeterSurArete(A_ARETE, B_ARETE, A_ARETE)).toBeNull();
    expect(projeterSurArete(A_ARETE, B_ARETE, B_ARETE)).toBeNull();
  });

  it('une arête dégénérée (deux sommets confondus) n’a aucun projeté', () => {
    expect(projeterSurArete(A_ARETE, [...A_ARETE] as LngLat, [-7.5995, 33.5003])).toBeNull();
  });

  it('distanceAAreteM mesure bien l’écart perpendiculaire, en mètres', () => {
    const milieu: LngLat = [(A_ARETE[0] + B_ARETE[0]) / 2, A_ARETE[1]];
    const clic: LngLat = [milieu[0], milieu[1] + 0.0002];
    const d = distanceAAreteM(A_ARETE, B_ARETE, clic);
    expect(d).not.toBeNull();
    expect(d!).toBeCloseTo(distanceEntreM(clic, milieu), 6);
    expect(distanceAAreteM(A_ARETE, B_ARETE, [B_ARETE[0] + 0.001, 33.5])).toBeNull();
  });
});

describe('CALX91 — insertionSurContour', () => {
  const carre: [number, number][] = [
    [-7.6, 33.5],
    [-7.599, 33.5],
    [-7.599, 33.501],
    [-7.6, 33.501],
  ];

  it('désigne l’arête cliquée et le point d’insertion, sous la tolérance', () => {
    const clic: LngLat = [-7.5995, 33.50002]; // juste au-dessus du côté sud
    const trouve = insertionSurContour(carre, clic, 10);
    expect(trouve).not.toBeNull();
    expect(trouve!.index).toBe(0); // le nouveau sommet s'insère en index + 1
    expect(trouve!.point[1]).toBeCloseTo(33.5, 10);
  });

  it('un clic loin de tout côté n’insère RIEN', () => {
    expect(insertionSurContour(carre, [-7.5995, 33.5005], 5)).toBeNull();
  });

  it('une tolérance nulle ou absente n’insère RIEN', () => {
    const clic: LngLat = [-7.5995, 33.50002];
    expect(insertionSurContour(carre, clic, 0)).toBeNull();
    expect(insertionSurContour(carre, clic, Number.NaN)).toBeNull();
  });

  it('retient l’arête la PLUS PROCHE quand deux sont à portée', () => {
    const coin: LngLat = [-7.59995, 33.50001]; // proche du côté sud ET du côté ouest
    const trouve = insertionSurContour(carre, coin, 50);
    expect(trouve).not.toBeNull();
    // Le côté sud (index 0) est à ~1 m, le côté ouest (index 3) à ~4 m.
    expect(trouve!.index).toBe(0);
  });
});

describe('CALX91 — supprimerSommet', () => {
  const carre: [number, number][] = [
    [-7.6, 33.5],
    [-7.599, 33.5],
    [-7.599, 33.501],
    [-7.6, 33.501],
  ];

  it('retire le sommet demandé sans toucher aux autres', () => {
    const v = supprimerSommet(carre, 1);
    expect(v.ok).toBe(true);
    if (!v.ok) throw new Error('suppression attendue');
    expect(v.anneau).toHaveLength(3);
    expect(v.anneau).toEqual([carre[0], carre[2], carre[3]]);
    expect(carre).toHaveLength(4); // l'anneau d'origine est intact
  });

  it('refuse en NOMMANT la raison quand il ne resterait plus 3 sommets', () => {
    const triangle = carre.slice(0, 3);
    const v = supprimerSommet(triangle, 0);
    expect(v.ok).toBe(false);
    if (v.ok) throw new Error('refus attendu');
    expect(v.motif).toContain('au moins 3 sommets');
  });

  it('refuse en NOMMANT la raison un index qui ne désigne aucun sommet', () => {
    for (const i of [-1, 4, 1.5]) {
      const v = supprimerSommet(carre, i);
      expect(v.ok).toBe(false);
      if (!v.ok) expect(v.motif).toContain('Sommet introuvable');
    }
  });

  it('refuse, en nommant la raison, la suppression qui ferait CROISER le contour', () => {
    // Contour SIMPLE dont le retrait du sommet 1 fait passer la corde à travers une arête
    // non adjacente (nœud papillon). Coordonnées ancrées près de Casablanca.
    const base: LngLat = [-7.6, 33.5];
    const pt = (x: number, y: number): LngLat => [base[0] + x * 0.0001, base[1] + y * 0.0001];
    const contour: LngLat[] = [pt(0, 0), pt(5, 10), pt(10, 0), pt(8, -4), pt(3, 4)];
    // Prémisse du test : le contour de départ est bien simple.
    expect(supprimerSommet(contour, 0).ok).toBe(true);

    const v = supprimerSommet(contour, 1);
    expect(v.ok).toBe(false);
    if (v.ok) throw new Error('refus attendu');
    expect(v.motif).toContain('se croiserait');
    expect(v.motif).toContain('nœud papillon');
  });
});

describe('CALX91 — metresParPixel : la tolérance pixel se lit en mètres', () => {
  it('décroît d’un facteur 2 à chaque niveau de zoom', () => {
    const a = metresParPixel(33.5, 18);
    const b = metresParPixel(33.5, 19);
    expect(a / b).toBeCloseTo(2, 10);
  });

  it('vaut 0 pour une latitude ou un zoom illisibles (aucune tolérance inventée)', () => {
    expect(metresParPixel(Number.NaN, 19)).toBe(0);
    expect(metresParPixel(33.5, Number.NaN)).toBe(0);
  });

  it('au zoom de travail du builder, un rayon de saisie reste de l’ordre du mètre', () => {
    expect(metresParPixel(33.5, 19)).toBeGreaterThan(0);
    expect(metresParPixel(33.5, 19)).toBeLessThan(1);
  });
});

// ————————————————————————————————————————————————————————————————————————
// CALX92 — AIMANTATION AUX SOMMETS ET AUX ARÊTES DES PANS DÉJÀ TRACÉS.
// ————————————————————————————————————————————————————————————————————————
describe('CALX92 — aimanterAuxZones', () => {
  const panVoisin: LngLat[] = [
    [-7.6, 33.5],
    [-7.599, 33.5],
    [-7.599, 33.501],
    [-7.6, 33.501],
  ];
  const SOMMET: LngLat = panVoisin[1];

  /** Un point à `dM` mètres plein est de `o` (plan tangent local). */
  const aEst = (o: LngLat, dM: number): LngLat => [o[0] + dM / (DEG2M * Math.cos(o[1] * DEG2RAD)), o[1]];

  it('un sommet à 10 cm d’un sommet voisin s’y colle EXACTEMENT', () => {
    const candidat = aEst(SOMMET, 0.1);
    expect(distanceEntreM(candidat, SOMMET)).toBeCloseTo(0.1, 3);
    const cale = aimanterAuxZones(candidat, [panVoisin], 1);
    expect(cale[0]).toBeCloseTo(SOMMET[0], 12);
    expect(cale[1]).toBeCloseTo(SOMMET[1], 12);
  });

  it('un sommet à 5 m ne bouge PAS (hors tolérance)', () => {
    const candidat = aEst(SOMMET, 5);
    expect(aimanterAuxZones(candidat, [panVoisin], 1)).toBe(candidat);
  });

  it('PUCE ÉTEINTE (tolérance nulle/absente) : aucun déplacement, jamais', () => {
    const candidat = aEst(SOMMET, 0.1); // pourtant à portée
    expect(aimanterAuxZones(candidat, [panVoisin], 0)).toBe(candidat);
    expect(aimanterAuxZones(candidat, [panVoisin], -1)).toBe(candidat);
    expect(aimanterAuxZones(candidat, [panVoisin], Number.NaN)).toBe(candidat);
  });

  it('aucun pan voisin ⇒ aucun déplacement', () => {
    const candidat = aEst(SOMMET, 0.1);
    expect(aimanterAuxZones(candidat, [], 5)).toBe(candidat);
    expect(aimanterAuxZones(candidat, null, 5)).toBe(candidat);
    expect(aimanterAuxZones(candidat, undefined, 5)).toBe(candidat);
  });

  it('accroche une ARÊTE quand aucun sommet n’est à portée', () => {
    // Milieu du côté sud du pan voisin, décalé de ~20 cm vers le nord.
    const milieuSud: LngLat = [(panVoisin[0][0] + panVoisin[1][0]) / 2, 33.5];
    const candidat: LngLat = [milieuSud[0], milieuSud[1] + 0.0000018];
    const accroche = accrocheAuxZones(candidat, [panVoisin], 1);
    expect(accroche).not.toBeNull();
    expect(accroche!.nature).toBe('arete');
    expect(accroche!.point[1]).toBeCloseTo(33.5, 10);
  });

  it('un SOMMET l’emporte sur une arête quand les deux sont à portée', () => {
    // Proche du coin sud-est : le sommet est à ~0,3 m, le côté sud à ~0,2 m sous lui.
    const candidat: LngLat = [SOMMET[0] - 0.0000005, SOMMET[1] + 0.0000018];
    const accroche = accrocheAuxZones(candidat, [panVoisin], 2);
    expect(accroche).not.toBeNull();
    expect(accroche!.nature).toBe('sommet');
    expect(accroche!.point).toEqual([SOMMET[0], SOMMET[1]]);
  });

  it('retient le pan le plus proche quand plusieurs sont à portée, et le nomme', () => {
    const autrePan: LngLat[] = panVoisin.map(([lng, lat]) => [lng, lat + 0.00002] as LngLat);
    const candidat = aEst(SOMMET, 0.05);
    const accroche = accrocheAuxZones(candidat, [autrePan, panVoisin], 5);
    expect(accroche).not.toBeNull();
    expect(accroche!.anneau).toBe(1); // le pan d'origine, le plus proche
    expect(accroche!.distanceM).toBeLessThan(0.1);
  });
});

// ————————————————————————————————————————————————————————————————————————
// CALX97 — COTES EXACTES D'UN PAN ET ROTATION D'UN BLOC.
// ————————————————————————————————————————————————————————————————————————
const PAN_RECT: LngLat[] = [
  [-7.6, 33.5],
  [-7.599, 33.5],
  [-7.599, 33.5005],
  [-7.6, 33.5005],
];

describe('CALX97 — pivoterAnneau', () => {
  it('une rotation de 360° rend un anneau identique à 10⁻⁹ près', () => {
    const tourne = pivoterAnneau(PAN_RECT, 360);
    expect(tourne).toHaveLength(PAN_RECT.length);
    tourne.forEach((v, i) => {
      expect(Math.abs(v[0] - PAN_RECT[i][0])).toBeLessThan(1e-9);
      expect(Math.abs(v[1] - PAN_RECT[i][1])).toBeLessThan(1e-9);
    });
  });

  it('quatre quarts de tour reviennent au point de départ', () => {
    let a: LngLat[] = PAN_RECT.map((v) => [v[0], v[1]] as LngLat);
    for (let i = 0; i < 4; i++) a = pivoterAnneau(a, 90);
    a.forEach((v, i) => {
      expect(Math.abs(v[0] - PAN_RECT[i][0])).toBeLessThan(1e-9);
      expect(Math.abs(v[1] - PAN_RECT[i][1])).toBeLessThan(1e-9);
    });
  });

  it('conserve le centroïde et les longueurs des côtés', () => {
    const c = centroideAnneau(PAN_RECT)!;
    const tourne = pivoterAnneau(PAN_RECT, 37);
    const c2 = centroideAnneau(tourne)!;
    expect(distanceEntreM(c, c2)).toBeLessThan(0.001);
    // La rotation a lieu dans le plan tangent au centroïde : sur un côté de ~93 m ramené
    // d'est-ouest vers nord-sud, l'écart à la longueur géodésique vraie reste SOUS LE
    // MILLIMÈTRE — sans commune mesure avec la précision d'un tracé de toiture.
    expect(Math.abs(distanceEntreM(tourne[0], tourne[1]) - distanceEntreM(PAN_RECT[0], PAN_RECT[1]))).toBeLessThan(0.001);
    expect(Math.abs(distanceEntreM(tourne[1], tourne[2]) - distanceEntreM(PAN_RECT[1], PAN_RECT[2]))).toBeLessThan(0.001);
  });

  it('une rotation POSITIVE tourne dans le sens HORAIRE (nord → est)', () => {
    const centre: [number, number] = [-7.6, 33.5];
    const auNord: LngLat = [-7.6, 33.5005];
    const tourne = pivoterPoint(auNord, 90, centre);
    expect(tourne[0]).toBeGreaterThan(centre[0]); // parti vers l'est
    expect(Math.abs(tourne[1] - centre[1])).toBeLessThan(1e-9);
  });

  it('un angle non fini ou un centre illisible ne déplace rien', () => {
    expect(pivoterPoint(PAN_RECT[0], Number.NaN, [-7.6, 33.5])).toBe(PAN_RECT[0]);
    expect(pivoterAnneau([], 45)).toEqual([]);
  });
});

describe('CALX97 — redimensionnerRectangle', () => {
  it('applique les cotes saisies EN CONSERVANT le centroïde', () => {
    const avant = centroideAnneau(PAN_RECT)!;
    const v = redimensionnerRectangle(PAN_RECT, 30, 120);
    expect(v.ok).toBe(true);
    if (!v.ok) throw new Error('redimensionnement attendu');
    const apres = centroideAnneau(v.anneau)!;
    expect(distanceEntreM(avant, apres)).toBeLessThan(0.001);
  });

  it('les côtés obtenus mesurent EXACTEMENT ce qui a été saisi', () => {
    const v = redimensionnerRectangle(PAN_RECT, 30, 120);
    if (!v.ok) throw new Error('redimensionnement attendu');
    const dims = dimensionsRectangleM(v.anneau);
    expect(dims).not.toBeNull();
    expect(dims!.longueurM).toBeCloseTo(120, 2);
    expect(dims!.largeurM).toBeCloseTo(30, 2);
  });

  it('ne modifie PAS l’anneau d’origine', () => {
    const copie = PAN_RECT.map((v) => [v[0], v[1]] as LngLat);
    redimensionnerRectangle(PAN_RECT, 30, 120);
    expect(PAN_RECT).toEqual(copie);
  });

  it('conserve l’ORDRE des sommets (le pan ne se retourne pas)', () => {
    const v = redimensionnerRectangle(PAN_RECT, 30, 120);
    if (!v.ok) throw new Error('redimensionnement attendu');
    // Le côté 0→1 reste orienté comme avant (vers l'est ici).
    expect(capEntreDeg(v.anneau[0], v.anneau[1])).toBeCloseTo(capEntreDeg(PAN_RECT[0], PAN_RECT[1]), 3);
  });

  it('REFUSE en nommant la raison un contour qui n’est pas un quadrilatère', () => {
    const triangle = PAN_RECT.slice(0, 3);
    const v = redimensionnerRectangle(triangle, 30, 120);
    expect(v.ok).toBe(false);
    if (v.ok) throw new Error('refus attendu');
    expect(v.motif).toContain('4 côtés');
    expect(v.motif).toContain('3'); // le nombre réel de sommets est dit
  });

  it('REFUSE en nommant le champ une cote absente ou ≤ 0', () => {
    const sansLongueur = redimensionnerRectangle(PAN_RECT, 30, 0);
    expect(sansLongueur.ok).toBe(false);
    if (!sansLongueur.ok) expect(sansLongueur.motif).toContain('longueur');
    const sansLargeur = redimensionnerRectangle(PAN_RECT, Number.NaN, 120);
    expect(sansLargeur.ok).toBe(false);
    if (!sansLargeur.ok) expect(sansLargeur.motif).toContain('largeur');
  });
});

describe('CALX97 — dimensionsRectangleM', () => {
  it('lit les cotes réelles d’un pan à 4 côtés', () => {
    const dims = dimensionsRectangleM(PAN_RECT);
    expect(dims).not.toBeNull();
    // `dimensionsRectangleM` MOYENNE les deux côtés opposés : sur la sphère, les côtés nord
    // et sud d'un « rectangle » lng/lat n'ont pas exactement la même longueur géodésique
    // (ici ~0,3 mm d'écart sur 93 m). La cote lue reste donc au millimètre de chaque côté.
    expect(Math.abs(dims!.longueurM - distanceEntreM(PAN_RECT[0], PAN_RECT[1]))).toBeLessThan(0.001);
    expect(Math.abs(dims!.largeurM - distanceEntreM(PAN_RECT[1], PAN_RECT[2]))).toBeLessThan(0.001);
  });

  it('ne DEVINE aucune cote pour une forme quelconque', () => {
    expect(dimensionsRectangleM(PAN_RECT.slice(0, 3))).toBeNull();
    expect(dimensionsRectangleM([...PAN_RECT, [-7.5995, 33.5008]])).toBeNull();
  });
});

describe('CALX99 — azimutNormaleArete : cap de la normale sortante', () => {
  // `pointDepuisCap` (CALX90, formule EXACTE du point de destination sur la sphère) construit
  // ici les points a→b à un cap connu — contrairement à `depuis()` (plan tangent local, une
  // approximation distincte volontaire pour les tests de `contraindreAngle` plus haut), il
  // partage la MÊME géométrie sphérique que `capEntreDeg` : le cap du segment obtenu est donc
  // celui demandé à la précision flottante, sans résidu d'approximation à absorber ici.
  it('sur une arête est-ouest (a→b plein est), la normale sud rend 180°', () => {
    const a = P;
    const b = pointDepuisCap(P, 90, 40); // segment plein EST
    expect(azimutNormaleArete(a, b)).toBeCloseTo(180, 6);
  });

  it('sur une arête nord-sud (a→b plein nord), la normale est rend 90°', () => {
    const a = P;
    const b = pointDepuisCap(P, 0, 40); // segment plein NORD
    expect(azimutNormaleArete(a, b)).toBeCloseTo(90, 6);
  });

  it('parcourue en sens inverse, la normale s’inverse de ~180° (convergence des méridiens négligeable sur 40 m)', () => {
    const a = P;
    const b = pointDepuisCap(P, 90, 40);
    const aller = azimutNormaleArete(a, b);
    const retour = azimutNormaleArete(b, a);
    // Distance CIRCULAIRE à 180° (jamais une simple soustraction : `retour`/`aller` peuvent
    // tomber de part et d'autre de la coupure ±180° sans que la relation en soit fausse).
    const ecart = normaliserDeg(retour - aller - 180);
    expect(Math.abs(ecart)).toBeLessThan(0.001);
  });

  it('reste dans [0, 360) même pour un cap proche de 360°', () => {
    const a = P;
    const b = pointDepuisCap(P, 280, 40); // + 90 dépasse 360° : doit se ramener dans [0, 360)
    const az = azimutNormaleArete(a, b);
    expect(az).toBeGreaterThanOrEqual(0);
    expect(az).toBeLessThan(360);
    expect(az).toBeCloseTo(10, 6);
  });

  it('point inexploitable : NaN plutôt qu’un azimut inventé', () => {
    expect(Number.isNaN(azimutNormaleArete(P, [Number.NaN, 33.5]))).toBe(true);
    expect(Number.isNaN(azimutNormaleArete(null as unknown as LngLat, P))).toBe(true);
  });
});

// ACAL422 — contour créé depuis des cotes saisies.
describe('ACAL422 — rectangle depuis cotes : aire 96 m², 4 angles droits, orientation appliquée', () => {
  const C: LngLat = [-7.6, 33.5];

  it('12 × 8, orientation 0 : côté long vers l’est (12 m), 8 m de large, aire 96 m², angles droits', () => {
    const r = rectangleDepuisCotes(C, 12, 8, 0);
    expect(r).toHaveLength(4);
    expect(distanceEntreM(r[0], r[1])).toBeCloseTo(12, 2);
    expect(distanceEntreM(r[1], r[2])).toBeCloseTo(8, 2);
    expect(distanceEntreM(r[2], r[3])).toBeCloseTo(12, 2);
    expect(distanceEntreM(r[3], r[0])).toBeCloseTo(8, 2);
    expect(distanceEntreM(r[0], r[2])).toBeCloseTo(Math.hypot(12, 8), 2); // diagonales = angles droits
    expect(distanceEntreM(r[1], r[3])).toBeCloseTo(Math.hypot(12, 8), 2);
    expect(geodesicAreaM2(r)).toBeGreaterThan(95.9);
    expect(geodesicAreaM2(r)).toBeLessThan(96.1);
    expect(capEntreDeg(r[0], r[1])).toBeCloseTo(90, 1);
    const centre = centroideAnneau(r) as LngLat;
    expect(distanceEntreM(centre, C)).toBeLessThan(0.01);
  });

  it('l’orientation tourne le côté long dans le sens horaire ; l’aire ne change pas', () => {
    const r = rectangleDepuisCotes(C, 12, 8, 30);
    expect(capEntreDeg(r[0], r[1])).toBeCloseTo(120, 1);
    expect(distanceEntreM(r[0], r[1])).toBeCloseTo(12, 2);
    expect(geodesicAreaM2(r)).toBeGreaterThan(95.9);
  });

  it('ACAL1422 — la barre d’état dit « Toit créé : 12,4 × 8,6 m. » avec des virgules', () => {
    const setStatus = vi.fn();
    const { creerDepuisSaisie } = monterToitParCotes({ ancre: null, centre: () => C, vide: () => true, creer: vi.fn(), setStatus });
    expect(creerDepuisSaisie('12.4', '8.6', '')).toBe(true);
    expect(setStatus).toHaveBeenCalledWith('Toit créé : 12,4 × 8,6 m.');
  });

  // ACAL1827 critique D1 — `#rp9-toit-cotes` n'est jamais vidé : l'écran guidé ne doit lire que `toitEntier()`, qui suit le dessin.
  describe('toitEntier — les cotes du toit tant que les pans dessinés sont ceux de « Créer le toit »', () => {
    // Un dessin simulé : la liste des anneaux fermés ; l'empreinte est son enveloppe (comme `roof-tool-pro11.ts`).
    const empreinteDe = (anneaux: LngLat[][]): string => {
      const pts = anneaux.flat();
      if (pts.length === 0) return '';
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map((v) => v.toFixed(6)).join('|');
    };
    function monter(dejaDessine: LngLat[][] = []) {
      const dessin = { pans: dejaDessine };
      document.body.innerHTML = '<button id="ancre"></button>';
      const m = monterToitParCotes({
        ancre: document.getElementById('ancre'), centre: () => C, vide: () => true, setStatus: vi.fn(),
        creer: (anneau) => { dessin.pans = [...dessin.pans, anneau]; },
        empreinte: () => empreinteDe(dessin.pans),
      });
      const form = document.getElementById('rp9-toit-cotes') as HTMLFormElement & { toitEntier?: () => unknown };
      return { m, dessin, form };
    }

    it('toit créé par cotes, dessin inchangé : les cotes saisies à la création, lues sur le formulaire', () => {
      const { m, form } = monter();
      expect(form.toitEntier?.()).toBeNull(); // rien créé : rien d'affirmé
      expect(m.creerDepuisSaisie(' 12,4 ', '8.6', '')).toBe(true);
      expect(form.toitEntier?.()).toEqual({ longueur: '12,4', largeur: '8.6' });
      (form.querySelector('input[name="longueur"]') as HTMLInputElement).value = '99'; // une frappe après coup n'y change rien
      expect(form.toitEntier?.()).toEqual({ longueur: '12,4', largeur: '8.6' });
    });

    it('un pan tracé en plus, un recotage ou un effacement : plus de cotes (jamais le chiffre périmé)', () => {
      const a = monter();
      a.m.creerDepuisSaisie('12', '8', '');
      a.dessin.pans = [...a.dessin.pans, rectangleDepuisCotes([-7.6, 33.5005], 6, 4, 0)]; // un pan tracé en plus, hors de l'emprise
      expect(a.form.toitEntier?.()).toBeNull();
      const b = monter();
      b.m.creerDepuisSaisie('12', '8', '');
      b.dessin.pans = [rectangleDepuisCotes(C, 14, 8, 0)]; // « Appliquer les cotes » : le pan est recoté
      expect(b.form.toitEntier?.()).toBeNull();
      const c = monter();
      c.m.creerDepuisSaisie('12', '8', '');
      c.dessin.pans = []; // effacé…
      expect(c.form.toitEntier?.()).toBeNull();
      c.dessin.pans = [rectangleDepuisCotes(C, 12, 5, 0), rectangleDepuisCotes([-7.6, 33.5004], 12, 3, 0)]; // …puis retracé à la main
      expect(c.form.toitEntier?.()).toBeNull();
    });

    it('découpe en pans : l’enveloppe est la même, les cotes du toit tiennent ; créé sur un toit déjà dessiné : aucune cote', () => {
      const a = monter();
      a.m.creerDepuisSaisie('12', '8', '');
      const [p] = a.dessin.pans;
      a.dessin.pans = [p, p.slice(0, 3)]; // le contour découpé en deux pans : même enveloppe
      expect(a.form.toitEntier?.()).toEqual({ longueur: '12', largeur: '8' });
      const b = monter([rectangleDepuisCotes([-7.6, 33.5008], 10, 6, 0)]); // un pan existe déjà : le rectangle créé n'est pas le toit
      b.m.creerDepuisSaisie('12', '8', '');
      expect(b.form.toitEntier?.()).toBeNull();
    });
  });

  it('saisies refusées en nommant le champ ; aucun arrondi ni borne', () => {
    for (const [l, w, o, champ] of [
      ['', '8', '', 'Longueur'],
      ['abc', '8', '', 'Longueur'],
      ['12', '0', '', 'Largeur'],
      ['12', '-3', '', 'Largeur'],
      ['12', '8', 'x', 'Orientation'],
    ] as const) {
      const v = lireCotes(l, w, o);
      expect(v.ok).toBe(false);
      if (!v.ok) expect(v.motif).toContain(champ);
    }
    expect(lireCotes('12,345', '8.5', '-45.25')).toEqual({ ok: true, longueurM: 12.345, largeurM: 8.5, orientationDeg: -45.25 });
  });
});

describe('M1 (lot 69) — une cote de toit est bornée à 1 000 m, champ nommé', () => {
  it('« Créer le toit » : 5 000 m refusé, 1 000 m accepté', () => {
    for (const [l, w, champ] of [['5000', '8', 'Longueur'], ['8', '1000,5', 'Largeur']]) {
      const v = lireCotes(l, w, '');
      expect(v.ok === false && v.motif).toContain(`${champ} : `);
      expect(v.ok === false && v.motif).toContain('au maximum');
    }
    expect(lireCotes('1000', '8', '').ok).toBe(true);
  });
  it('recoter un pan : la même borne', () => {
    const anneau = rectangleDepuisCotes(MOROCCO_CENTER as LngLat, 12, 8, 0);
    const v = redimensionnerRectangle(anneau, 8, 5000);
    expect(v.ok === false && v.motif).toContain('Longueur : ');
  });
});

describe('ACAL2121 (R43-2) — la cote d’un obstacle évite son repère rouge', () => {
  it('ACAL2121 — la cote évite le repère de l’obstacle : posée sous lui à tout zoom', async () => {
    const { createExpression } = await import('@maplibre/maplibre-gl-style-spec');
    const { rayonCotePx0, DECALAGE_COTE_OBSTACLE } = await import('./snap');
    const centre: [number, number] = [-7.6, 33.5];
    const dLat = 0.65 / DEG2M;
    const dLng = dLat / Math.cos(centre[1] * DEG2RAD);
    const carre: [number, number][] = [[centre[0] - dLng, centre[1] - dLat], [centre[0] + dLng, centre[1] - dLat],
      [centre[0] + dLng, centre[1] + dLat], [centre[0] - dLng, centre[1] + dLat]]; // 1,3 × 1,3 m
    const r0 = rayonCotePx0(carre, centre);
    expect(r0 * metresParPixel(centre[1], 0)).toBeCloseTo(Math.hypot(0.65, 0.65), 6); // demi-diagonale, en px au zoom 0
    const expr = createExpression(DECALAGE_COTE_OBSTACLE, {
      type: 'number', 'property-type': 'data-driven', expression: { interpolated: true, parameters: ['zoom', 'feature'] },
    } as never);
    expect(expr.result).toBe('success');
    for (const zTuile of [14, 17, 19, 21]) {
      const em = (expr.value as unknown as { evaluate: (g: object, f: object) => number })
        .evaluate({ zoom: zTuile }, { type: 'Point', properties: { coteR0: r0 } });
      // la tuile est calculée à son zoom entier et affichée jusqu'au suivant : la cote reste hors du disque de l'obstacle
      expect(em * 13).toBeGreaterThan(r0 * 2 ** (zTuile + 1));
    }
  });
  it('ACAL2121 — obstacle près du bord sud d’un grand toit : la cote se pose vers l’intérieur du toit', async () => {
    const { ancreCoteObstacle } = await import('./snap');
    const [lng0, lat0] = [-7.6, 33.5];
    const dLat = 1 / DEG2M; // 1 m en latitude
    const dLng = dLat / Math.cos(lat0 * DEG2RAD);
    const toit: [number, number][] = [[lng0, lat0], [lng0 + 40 * dLng, lat0], [lng0 + 40 * dLng, lat0 + 24 * dLat],
      [lng0, lat0 + 24 * dLat]]; // 40 × 24 m, bord sud à lat0
    // à 1 m du bord sud, la cote posée SOUS l'obstacle sortait du toit, sous les pièces du téléphone : elle monte
    expect(ancreCoteObstacle(lat0 + 1 * dLat, toit)).toBe('bottom');
    // à 1 m du bord nord, elle reste sous lui (dans le toit) ; sans toit tracé, la pose d'hier
    expect(ancreCoteObstacle(lat0 + 23 * dLat, toit)).toBe('top');
    expect(ancreCoteObstacle(lat0, [])).toBe('top');
  });
});

describe('ACAL2121 — les cotes d’obstacle à l’écran (window.__rp9EtiquettesEcran) et l’écart avec la bande interdite', () => {
  // projection orthographique : x_clip = x / 50, y_clip = y / 50 → sur 200 × 200 px, px = 2 × m + 100
  const ortho = [1 / 50, 0, 0, 0, 0, 1 / 50, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  it('ACAL2121 — un sprite de cote connu donne la boîte écran attendue', async () => {
    const { projeterEtiquette3d } = await import('./etiquettesEcran');
    const b = projeterEtiquette3d('1,3 × 1,3 m', { x: 0, y: 0, z: 3 }, 10, 4, ortho, 200, 200);
    expect(b).toMatchObject({ texte: '1,3 × 1,3 m', x: 90, y: 96, hauteur: 8 });
    expect(b?.largeur).toBeCloseTo(20, 6);
    expect(projeterEtiquette3d('x', { x: 0, y: 0, z: 0 }, 1, 1, [...ortho.slice(0, 15), -1], 200, 200)).toBeNull(); // derrière la caméra
  });
  it('ACAL2121 — la liste ne compte que les cotes visibles, dans le repère du viewport', async () => {
    const { etiquettesObstaclesEcran } = await import('./etiquettesEcran');
    const o = (id: number, x: number) => ({ id, centerLng: x, centerLat: 33.5, lengthM: 1.3, widthM: 1.3 });
    const entree = {
      obstacles: [o(1, 0), o(2, 40)], sprites: new Map([[1, { texte: 'a', x: 0, y: 0, z: 0, largeurM: 10, hauteurM: 4 }], [2, { texte: 'b', x: 500, y: 0, z: 0, largeurM: 10, hauteurM: 4 }]]),
      penteDeg: 45, m: ortho, zoom: 19, toit: [] as [number, number][], projeter: () => ({ x: 0, y: 0 }),
      cadre: { left: 10, top: 20, width: 200, height: 200 }, largeurTexte: () => 60, dims: () => 'dims',
    };
    const l = etiquettesObstaclesEcran(entree);
    expect(l).toHaveLength(1); // la seconde cote tombe hors du cadre
    expect(l[0]).toMatchObject({ texte: 'a', x: 100, y: 116, hauteur: 8 });
    expect(l[0].largeur).toBeCloseTo(20, 6);
    expect(etiquettesObstaclesEcran({ ...entree, obstacles: [] })).toEqual([]);
  });
  it('ACAL2121 — en vue Plan la cote est celle de la carte : sous l’obstacle, à l’écart du repère', async () => {
    const { boiteCotePlan } = await import('./etiquettesEcran');
    const b = boiteCotePlan('1,3 × 1,3 m', { x: 100, y: 100 }, 5, 19, 'top', 60);
    expect(b.y).toBeGreaterThan(100 + 5 * 2 ** 19); // sous le disque de l'obstacle
    expect(boiteCotePlan('x', { x: 100, y: 100 }, 5, 19, 'bottom', 60).y + b.hauteur).toBeLessThan(100 - 5 * 2 ** 19);
  });
  it('ACAL2121 — la cote se tient à l’écart minimal du texte de la bande interdite', async () => {
    const { ecarterDesBandes, ECART_ETIQUETTES_PX } = await import('./etiquettesEcran');
    const cote = { texte: 'c', x: 100, y: 100, largeur: 60, hauteur: 16 };
    const bande = { texte: 'Zone interdite', x: 90, y: 104, largeur: 90, hauteur: 16 }; // se mêle à la cote
    const r = ecarterDesBandes(cote, [bande]);
    const recouvre = r.y < bande.y + bande.hauteur + ECART_ETIQUETTES_PX && r.y + r.hauteur > bande.y - ECART_ETIQUETTES_PX;
    expect(recouvre).toBe(false);
    expect(ecarterDesBandes(cote, [{ ...bande, y: 300 }])).toEqual(cote); // loin : inchangée
  });
  it('Lot 50 (b) snap.test.ts::placerCotesAretes — la cote et la pastille au même point : les boîtes calculées ne se recouvrent pas', async () => {
    const { placerCotesAretes, boiteCoteArete, ECART_ETIQUETTES_PX } = await import('./etiquettesEcran');
    const arete = { texte: '12,0 m', a: { x: 0, y: 100 }, b: { x: 200, y: 100 } };
    const pastille = { texte: 'Chaîne 1', x: 65, y: 88, largeur: 70, hauteur: 24 }; // centrée sur le milieu (100, 100)
    const [t] = placerCotesAretes([arete], [pastille]);
    expect(t).not.toBeNull();
    expect(t).not.toBe(0.5);
    const c = boiteCoteArete(arete.texte, { x: arete.a.x + (arete.b.x - arete.a.x) * (t as number), y: 100 });
    expect(c.x + c.largeur + ECART_ETIQUETTES_PX <= pastille.x || pastille.x + pastille.largeur + ECART_ETIQUETTES_PX <= c.x).toBe(true);
    expect(placerCotesAretes([arete], [])).toEqual([0.5]); // rien à éviter : au milieu
    expect(placerCotesAretes([arete], [{ ...pastille, x: -10, largeur: 300 }])).toEqual([null]); // aucune place : la cote se tait
    // deux cotes au même point ne se recouvrent pas non plus
    const [t1, t2] = placerCotesAretes([arete, { ...arete, texte: '9,1 m' }], []);
    expect(t1).toBe(0.5);
    expect(t2).not.toBe(0.5);
  });
  it('Lot 50 (b) snap.test.ts::la cote « 12,4 m » montée sur la carte ne recouvre pas la pastille « Chaîne 1 » : elle glisse sur son arête, ou se tait', async () => {
    const { declarerEtiquettesPosees, boiteCoteArete } = await import('./etiquettesEcran');
    const { monterCotesAretes } = await import('./cotesAretes');
    const { rectRing } = await import('./harnaisAtelier');
    const ring = rectRing(12.4, 8.1);
    const k = 200 / (ring[1][0] - ring[0][0]); // 200 px pour la première arête
    const project = (p: LngLat) => ({ x: (p[0] - ring[0][0]) * k, y: -(p[1] - ring[0][1]) * k });
    const milieu = { x: (project(ring[0]).x + project(ring[1]).x) / 2, y: (project(ring[0]).y + project(ring[1]).y) / 2 };
    const donnees = new Map<string, { features: Array<{ properties: { texte: string }; geometry: { coordinates: LngLat } }> }>();
    const ecoute: Array<() => void> = [];
    const calques = new Set<string>();
    const carte = {
      addSource: (id: string, s: { data: never }) => { donnees.set(id, s.data); }, getSource: (id: string) => ({ setData: (d: never) => { donnees.set(id, d); } }),
      addLayer: (l: { id: string }) => { calques.add(l.id); }, getLayer: (id: string) => (calques.has(id) ? {} : undefined),
      getLayoutProperty: () => 'visible', setLayoutProperty: () => {}, getPitch: () => 0, project,
      on: (t: string, fn: () => void) => { if (t === 'idle') ecoute.push(fn); },
    };
    const posees: Array<{ texte: string; x: number; y: number; largeur: number; hauteur: number }> = [];
    declarerEtiquettesPosees(carte as never, () => posees);
    monterCotesAretes(carte as never, () => [{ sommets: ring, ferme: true }], true);
    const idle = () => ecoute.forEach((fn) => fn());
    const cote = () => (donnees.get('rp9-cotes')?.features ?? []).filter((f) => f.properties.texte === '12,4 m').map((f) => f.geometry.coordinates);
    idle();
    expect(cote()[0][0]).toBeCloseTo((ring[0][0] + ring[1][0]) / 2, 12); // sans pastille : au milieu de l'arête
    posees.push({ texte: 'Chaîne 1', x: milieu.x - 35, y: milieu.y - 12, largeur: 70, hauteur: 24 }); // posée sur le milieu
    idle();
    const b = boiteCoteArete('12,4 m', project(cote()[0] as LngLat));
    const p = posees[0];
    expect(b.x + b.largeur <= p.x || p.x + p.largeur <= b.x || b.y + b.hauteur <= p.y || p.y + p.hauteur <= b.y).toBe(true);
    posees[0] = { texte: 'Chaîne 1', x: -50, y: -50, largeur: 300, hauteur: 100 }; // couvre toute l'arête
    idle();
    expect(cote().length).toBe(1); // la cote se tait, seule l'arête opposée garde la sienne ; la pastille reste
  });
  // ACAL2042 (lot 65) — maquette v2 Main : le toit à deux pans (faîtage commun) est contouré EN ENTIER, faîtage compris dans
  // l'intérieur ; un autre bâtiment, sans arête commune, n'est pas contouré. Vu en direct : seul le pan choisi l'était.
  it('ACAL2042 — deux pans à faîtage commun : le contour or entoure tout le toit, sans le faîtage ni le bâtiment voisin', async () => {
    const { monterCotesAretes, CALQUE_CONTOUR } = await import('./cotesAretes');
    const q = (x: number, y: number): LngLat => [-7.5 + x * 1e-4, 33.5 + y * 1e-4];
    const nord = [q(0, 1), q(2, 1), q(2, 0.5), q(0, 0.5)];
    const sud = [q(0, 0), q(0, 0.5), q(2, 0.5), q(2, 0)]; // enroulement opposé : l'arête commune se lit dans les deux sens
    const voisin = [q(5, 0), q(6, 0), q(6, 1), q(5, 1)];
    const donnees = new Map<string, { features: Array<{ geometry: { coordinates: LngLat[] } }> }>();
    const carte = {
      addSource: (id: string, s: { data: never }) => { donnees.set(id, s.data); }, getSource: () => ({ setData: () => {} }),
      addLayer: () => {}, getLayer: () => ({}), getLayoutProperty: () => 'visible', setLayoutProperty: () => {}, getPitch: () => 0, on: () => {},
    };
    monterCotesAretes(carte as never, () => [{ sommets: nord, ferme: true, actif: true }, { sommets: sud, ferme: true }, { sommets: voisin, ferme: true }], true);
    const segments = (donnees.get(CALQUE_CONTOUR)?.features ?? []).flatMap((f) => f.geometry.coordinates.slice(1).map((p, i) => [f.geometry.coordinates[i], p]));
    const long = segments.reduce((t, [a, b]) => t + Math.hypot(b[0] - a[0], b[1] - a[1]) / 1e-4, 0);
    expect(long).toBeCloseTo(6, 6); // périmètre du toit entier (2 × 1), jamais 5 (pan seul) ni 10 (pans + voisin)
    expect(segments.some(([a, b]) => Math.abs(a[1] - q(0, 0.5)[1]) < 1e-9 && Math.abs(b[1] - q(0, 0.5)[1]) < 1e-9)).toBe(false); // pas le faîtage
  });
  it('ACAL2121 — la cote et le texte de bande montent au-dessus de la 3D, la cote tout en haut ; un seul écart', async () => {
    const { remonterEtiquettes, REGLAGE_ECART_TEXTE, ECART_ETIQUETTES_PX } = await import('./etiquettesEcran');
    const ordre: string[] = [];
    remonterEtiquettes({ getLayer: (id) => (id === 'absente' ? undefined : {}), moveLayer: (id) => { ordre.push(id); } });
    expect(ordre).toEqual(['rp9-zones-label', 'rp9-obs-label']); // le dernier déplacé est le plus haut : la cote
    const sans: string[] = [];
    remonterEtiquettes({ getLayer: () => undefined, moveLayer: (id) => { sans.push(id); } });
    expect(sans).toEqual([]); // couche pas encore ajoutée : rien à déplacer
    expect(REGLAGE_ECART_TEXTE['text-padding']).toBe(ECART_ETIQUETTES_PX);
    const { REGLAGE_TEXTE_ZONE } = await import('./etiquettesEcran');
    expect(REGLAGE_TEXTE_ZONE['text-allow-overlap']).toBe(false); // ACAL2166 : le texte de bande cède devant une cote, il ne la recouvre pas
    expect(REGLAGE_TEXTE_ZONE['text-padding']).toBe(ECART_ETIQUETTES_PX);
  });
});

// ACAL2121 — style de la cote d'obstacle : texte et halo pris du thème, halo fin (empâtée en clair : blanc cerné de bleu nuit 1,6 px).
describe('ACAL2121 — la cote d’un obstacle est nette en thème clair et sombre', () => {
  const lum = (c: string) => {
    const [r, g, b] = (c.match(/\d+/g) ?? []).map(Number).map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contraste = (a: string, b: string) => { const [h, l] = [lum(a), lum(b)].sort((x, y) => y - x); return (h + 0.05) / (l + 0.05); };
  it('ACAL2121 — style de la cote servi par thème : texte et halo des jetons, halo fin, contraste lisible', async () => {
    const { monterStyleCoteObstacle, HALO_COTE_OBSTACLE_PX } = await import('./cotesAretes');
    const conteneur = {} as Element;
    let theme: Record<string, string> = { '--cal-texte-1': 'rgb(12 19 53)', '--cal-surface': 'rgb(255 255 255)' };
    const avant = globalThis.getComputedStyle;
    globalThis.getComputedStyle = ((el: Element) => ({ getPropertyValue: (n: string) => (el === conteneur ? theme[n] ?? '' : '') })) as never;
    const peint: Record<string, unknown> = {};
    let idle = () => {};
    try {
      monterStyleCoteObstacle({
        on: (_t: string, fn: () => void) => { idle = fn; },
        getLayer: (id: string) => (id === 'rp9-obs-label' ? {} : undefined),
        setPaintProperty: (id: string, nom: string, v: unknown) => { if (id === 'rp9-obs-label') peint[nom] = v; },
        getContainer: () => conteneur,
      } as never);
      idle();
      expect([peint['text-color'], peint['text-halo-color'], peint['text-halo-width']]).toEqual(['rgb(12, 19, 53)', 'rgb(255, 255, 255)', HALO_COTE_OBSTACLE_PX]);
      expect(contraste(peint['text-color'] as string, peint['text-halo-color'] as string)).toBeGreaterThan(7);
      expect(HALO_COTE_OBSTACLE_PX).toBeLessThanOrEqual(1);
      theme = { '--cal-texte-1': '#f3f5fb', '--cal-surface': '#121a3f' }; // thème sombre (jetons en hexadécimal)
      idle();
      expect([peint['text-color'], peint['text-halo-color']]).toEqual(['rgb(243, 245, 251)', 'rgb(18, 26, 63)']);
      expect(contraste(peint['text-color'] as string, peint['text-halo-color'] as string)).toBeGreaterThan(7);
    } finally {
      globalThis.getComputedStyle = avant;
    }
  });
});

describe('P93-01 — « Créer le toit » ne fige jamais le centre par défaut avant la position du site', () => {
  const GPS = { lat: 33.589886, lng: -7.603869 };
  const monter = (hydratation: unknown) => {
    document.body.innerHTML = '<div><button id="ancre"></button></div>';
    let centre: LngLat = MOROCCO_CENTER;
    let zoom = 5;
    const crees: LngLat[][] = [];
    const statuts: string[] = [];
    const toit = monterToitParCotes({
      ancre: document.getElementById('ancre'), vide: () => true, centre: () => centre,
      creer: (a) => crees.push(a), setStatus: (m) => statuts.push(m), empreinte: () => '',
      hydratation: hydratation as never, zoom: () => zoom,
    });
    return {
      toit, crees, statuts,
      bouton: () => document.querySelector<HTMLButtonElement>('#rp9-toit-cotes button')!,
      voler: (c: LngLat, z: number) => { centre = c; zoom = z; },
    };
  };
  const milieu = (a: LngLat[]) => [a.reduce((s, p) => s + p[0], 0) / 4, a.reduce((s, p) => s + p[1], 0) / 4];

  it('GPS qui arrive après le geste : rien n’est créé avant, puis le toit est posé sur le GPS', () => {
    const t = monter({ devis: { geometrie: { roof_point: GPS } } });
    expect(t.bouton().disabled).toBe(true);
    expect(t.toit.creerDepuisSaisie('30', '20', '')).toBe(false);
    expect(t.crees).toHaveLength(0);
    expect(t.statuts.at(-1)).toContain('se charge encore');
    t.voler([GPS.lng, GPS.lat], 19);
    t.toit.siteCharge();
    expect(t.bouton().disabled).toBe(false);
    expect(t.toit.creerDepuisSaisie('30', '20', '')).toBe(true);
    const [lng, lat] = milieu(t.crees[0]);
    expect(lng).toBeCloseTo(GPS.lng, 5);
    expect(lat).toBeCloseTo(GPS.lat, 5);
  });

  it('dossier sans GPS : l’écran le dit et demande de placer le toit, au chargement et à la création', () => {
    const t = monter({ lead: { roof_point: null } });
    t.toit.siteCharge();
    expect(t.statuts.at(-1)).toContain('pas de position GPS');
    expect(t.toit.creerDepuisSaisie('30', '20', '')).toBe(true);
    expect(t.statuts.at(-1)).toContain('placez le toit');
    t.voler([GPS.lng, GPS.lat], 19);
    t.toit.creerDepuisSaisie('30', '20', '');
    expect(t.statuts.at(-1)).not.toContain('placez le toit');
  });

  it('site public (aucun dossier) : inchangé, la création reste immédiate', () => {
    const t = monter(undefined);
    expect(t.bouton().disabled).toBe(false);
    expect(t.toit.creerDepuisSaisie('30', '20', '')).toBe(true);
    expect(t.crees).toHaveLength(1);
  });
});

describe('E110-1 — « En L » / « En T » puis « Créer le toit » : le contour choisi, aux cotes saisies', () => {
  const C: LngLat = [-7.6, 33.5];
  function monter(forme: 'l_gable' | 't_gable') {
    document.body.innerHTML = '<div class="cal-coque"><button id="ancre"></button></div>';
    let contour: LngLat[] = [];
    const appliques: AreaRecord[][] = [];
    const dites: string[] = [];
    let toit: ReturnType<typeof monterToitParCotes> | null = null;
    const formes = monterFormesToit({
      ancre: document.getElementById('ancre'), contour: () => contour, pente: () => 22, existants: () => [], obstacles: () => 0,
      appliquer: (pans) => void appliques.push(pans), setStatus: (m) => void dites.push(m), surChoix: () => toit?.rafraichir(),
    });
    toit = monterToitParCotes({
      ancre: document.getElementById('ancre'), centre: () => C, vide: () => contour.length === 0, setStatus: (m) => void dites.push(m),
      creer: (anneau) => { contour = anneau; formes.rafraichir(); toit?.rafraichir(); }, forme: () => formes.formeEnAttente(), // comme `apresRendu`
    });
    const champ = (nom: string) => document.querySelector(`#rp9-toit-cotes input[name="${nom}"]`) as HTMLInputElement;
    const creer = (valeurs: Record<string, string>) => {
      for (const [nom, v] of Object.entries(valeurs)) champ(nom).value = v;
      (document.getElementById('rp9-toit-cotes') as HTMLFormElement).dispatchEvent(new Event('submit', { cancelable: true }));
    };
    (document.querySelector(`[data-forme="${forme}"]`) as HTMLButtonElement).click();
    return { champ, creer, contour: () => contour, appliques, dites };
  }
  const cotes = (r: LngLat[]) => r.map((p, i) => Math.round(distanceEntreM(p, r[(i + 1) % r.length]) * 100) / 100);

  it('« En L » 14 × 12, décroché 6,37 × 5 : six côtés au centimètre, découpé en pans ; sans décroché rien n’est créé', () => {
    const m = monter('l_gable');
    expect(m.champ('aile1').hidden).toBe(false);
    m.creer({ longueur: '14', largeur: '12' });
    expect(m.contour()).toHaveLength(0); // jamais un rectangle à la place du L
    expect(m.dites.at(-1)).toContain('Décroché longueur');
    m.creer({ aile1: '6,37', aile2: '5' });
    expect(cotes(m.contour())).toEqual([7.63, 5, 6.37, 7, 14, 12]);
    expect(m.appliques).toHaveLength(1);
    expect(m.appliques[0].length).toBeGreaterThanOrEqual(4); // deux ailes, deux pans chacune
    const aire = m.appliques[0].reduce((s, p) => s + geodesicAreaM2(p.vertices), 0);
    expect(aire).toBeCloseTo(geodesicAreaM2(m.contour()), 1);
    expect(m.champ('aile1').hidden).toBe(true);
  });

  it('« En T » 14 × 9, pied 4 × 3 : huit côtés au centimètre, découpé ; un pied plus large que le toit est refusé', () => {
    const m = monter('t_gable');
    m.creer({ longueur: '14', largeur: '9', aile1: '14', aile2: '3' });
    expect(m.contour()).toHaveLength(0);
    expect(m.dites.at(-1)).toContain('Pied largeur');
    m.creer({ aile1: '4' });
    expect(cotes(m.contour())).toEqual([14, 6, 5, 3, 4, 3, 5, 6]);
    expect(m.appliques).toHaveLength(1);
    const aire = m.appliques[0].reduce((s, p) => s + geodesicAreaM2(p.vertices), 0);
    expect(aire).toBeCloseTo(geodesicAreaM2(m.contour()), 1);
  });
});

describe('E110-6 — « 4 pans » : faîtage sur un rectangle, pyramide sur un carré', () => {
  const harnais = () => import('./harnaisAtelier');
  it('14 × 9 m : un faîtage de 5 m, la même profondeur (4,5 m) et une face sortante par pan', async () => {
    const { rectRing } = await harnais();
    const lat0 = 33.5;
    const k = 111320 * Math.cos((lat0 * Math.PI) / 180);
    const pans = generateRoofShapePans(rectRing(14, 9), 'hip');
    const enM = pans.map((p) => p.vertices.map(([lng, lat]): [number, number] => [(lng + 7.6) * k, (lat - lat0) * 111320]));
    const longs = enM.filter((v) => v.length === 4);
    const faitage = longs[0].filter(([x, y]) => longs[1].some(([u, w]) => Math.hypot(x - u, y - w) < 0.01));
    expect(faitage).toHaveLength(2);
    expect(Math.hypot(faitage[0][0] - faitage[1][0], faitage[0][1] - faitage[1][1])).toBeCloseTo(5, 1);
    for (const [i, v] of enM.entries()) {
      // La profondeur de chaque pan, mesurée dans le sens de sa face : la même pente donne la même hauteur.
      const az = (pans[i].facingAzimuthDeg * Math.PI) / 180;
      const s = v.map(([x, y]) => x * Math.sin(az) + y * Math.cos(az));
      expect(Math.max(...s) - Math.min(...s)).toBeCloseTo(4.5, 1);
    }
    expect(pans.map((p) => Math.round(p.facingAzimuthDeg) % 360).sort((a, b) => a - b)).toEqual([0, 90, 180, 270]);
    const v = decouperContour(rectRing(14, 9), 'hip', 22, []);
    expect(v.ok && formeDuToit(v.pans)).toBe('hip'); // la tuile « 4 pans » d'un toit rouvert
  });

  it('carré : quatre triangles, sans faîtage', async () => {
    const { rectRing } = await harnais();
    expect(generateRoofShapePans(rectRing(6, 6), 'hip').map((p) => p.vertices.length)).toEqual([3, 3, 3, 3]);
  });
});

describe('E110-1 — 300 L et 300 T par leurs cotes : aucun pan vide, aires tenues, contours enregistrables', () => {
  type P = [number, number];
  const enM = (r: readonly LngLat[], o: LngLat): P[] => {
    const k = 111320 * Math.cos((o[1] * Math.PI) / 180);
    return r.map(([lng, lat]) => [(lng - o[0]) * k, (lat - o[1]) * 111320]);
  };
  const aire = (p: P[]): number => Math.abs(p.reduce((s, [x, y], i) => s + x * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * y, 0)) / 2;
  // La règle du serveur (`core/calepinage/geometrie.py::est_polygone_simple`), sur les degrés du document, sans tolérance.
  const signe = (a: P, b: P, c: P): number => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  const dansBoite = (a: P, b: P, c: P): boolean =>
    Math.min(a[0], b[0]) <= c[0] && c[0] <= Math.max(a[0], b[0]) && Math.min(a[1], b[1]) <= c[1] && c[1] <= Math.max(a[1], b[1]);
  const simple = (pts: P[]): boolean =>
    pts.every((a, i) => pts.every((c, j) => {
      const n = pts.length;
      if (j <= i) return true;
      const b = pts[(i + 1) % n];
      const d = pts[(j + 1) % n];
      if (j === i + 1 || (i === 0 && j === n - 1)) {
        const [commun, u, v] = j === i + 1 ? [b, a, d] : [a, b, c];
        return !(signe(u, commun, v) === 0 && (u[0] - commun[0]) * (v[0] - commun[0]) + (u[1] - commun[1]) * (v[1] - commun[1]) > 0);
      }
      const [o1, o2, o3, o4] = [signe(a, b, c), signe(a, b, d), signe(c, d, a), signe(c, d, b)];
      if (o1 !== o2 && o3 !== o4 && ![o1, o2, o3, o4].includes(0)) return false;
      return !((o1 === 0 && dansBoite(a, b, c)) || (o2 === 0 && dansBoite(a, b, d)) || (o3 === 0 && dansBoite(c, d, a)) || (o4 === 0 && dansBoite(c, d, b)));
    }));
  const fautes = (forme: 'l_gable' | 't_gable', cas: readonly (readonly number[])[]): string[] =>
    cas.flatMap(([L, l, a, b, cap]) => {
      const ring = anneauEnForme(forme, MOROCCO_CENTER, L, l, a, b, cap);
      const pans = generateRoofShapePans(ring, forme).map((p) => p.vertices);
      const aires = pans.map((p) => aire(enM(p, ring[0])));
      const nom = `${forme} ${L} × ${l}, ${a} × ${b}, ${cap}°`;
      if (aires.some((s) => s < 0.01)) return [`${nom} : pan vide ${aires.map((s) => s.toFixed(2)).join('/')}`];
      if (Math.abs(aires.reduce((s, x) => s + x, 0) - aire(enM(ring, ring[0]))) >= 1e-4) return [`${nom} : aires`];
      return pans.every((p) => simple(p.map(([x, y]): P => [x, y]))) ? [] : [`${nom} : contour croisé`];
    });
  const tirer = (graine: number): number[][] => {
    let e = graine;
    const u = (min: number, max: number): number => {
      e = (e * 48271) % 2147483647;
      return Math.round((min + (e / 2147483647) * (max - min)) * 100) / 100;
    };
    return Array.from({ length: 300 }, () => {
      const [L, l] = [u(6, 20), u(6, 16)];
      return [L, l, u(1, L - 1), u(1, l - 1), Math.round(u(0, 359))];
    });
  };
  const releves = [[14, 9, 4, 3, 0], [12, 10, 4, 5, 0], [18, 14, 9, 10, 0]];

  it('En T', () => expect(fautes('t_gable', [...releves, ...tirer(110)])).toEqual([]));
  it('En L', () => expect(fautes('l_gable', tirer(111))).toEqual([]));
});
