// CAL94 — OMBRAGE PROCHE PAR LANCER DE RAYONS depuis toutes les obstructions à hauteur.
// Jusqu'ici l'occultation était un test ANGULAIRE (cône autour de l'azimut de l'obstacle) :
// un rectangle de 6 × 1 m ombrait comme un disque de 6 m. On lance désormais un vrai rayon
// contre le prisme vertical (empreinte extrudée). Tout est PUR : aucun WebGL, donc le coût
// est mesurable en test.
import { describe, expect, it } from 'vitest';
import {
  rayEntryDistance,
  isSunBlocked,
  hourlyShadeFactors,
  annualShadeFactor,
  cellsSolarAccess,
  centresDeBandes,
  pointSolarAccess,
  shadeObstructionsENU,
  solarAccessSummary,
  combineSolarAccess,
  proposeShadedRemoval,
  rowSelfShading,
  isRowSelfShadedAt,
  DIFFUSE_FRACTION_WHEN_SHADED,
  MID_MONTH_DAY_OF_YEAR,
  type ShadeObstructionENU,
  type SolarAccessSummary,
} from './shadingEngine';
import { fallbackPerKwc } from './productionEngine';
import { layoutProRows2, PANEL2_SHORT_M, PANEL2_TILT_DEG, WINTER_SOLSTICE_DAY, sunDirection } from './roofPro2';

/** Rectangle ENU centré en (cx, cy), demi-largeur E-O `hw`, demi-longueur N-S `hl`. */
function rect(cx: number, cy: number, hw: number, hl: number): [number, number][] {
  return [
    [cx - hw, cy - hl],
    [cx + hw, cy - hl],
    [cx + hw, cy + hl],
    [cx - hw, cy + hl],
  ];
}

describe('CAL94 — rayEntryDistance : l’intersection rayon/empreinte, exacte', () => {
  const carre = rect(0, -10, 2, 2); // 4 × 4 m, centré 10 m au SUD

  it('un rayon vers le sud entre au bord NORD du carré (8 m), pas à son centre', () => {
    const t = rayEntryDistance(0, 0, 0, -1, carre);
    expect(t).not.toBeNull();
    expect(t as number).toBeCloseTo(8, 6);
  });

  it('un rayon qui passe à côté ne rencontre jamais l’empreinte', () => {
    expect(rayEntryDistance(0, 0, 1, 0, carre)).toBeNull(); // plein est
    expect(rayEntryDistance(0, 0, 0, 1, carre)).toBeNull(); // plein nord (dos à l’obstacle)
  });

  it('un point DANS l’empreinte entre à distance nulle', () => {
    expect(rayEntryDistance(0, -10, 0, -1, carre)).toBe(0);
  });

  it('une empreinte dégénérée (< 3 sommets) ne bloque rien', () => {
    expect(rayEntryDistance(0, 0, 0, -1, [[0, -1]] as [number, number][])).toBeNull();
  });
});

describe('CAL94 — isSunBlocked : la géométrie exacte remplace le cône QUAND l’empreinte existe', () => {
  it('un mur étroit ne masque QUE l’azimut qu’il couvre vraiment', () => {
    // Mur de 1 m (E-O) × 4 m (N-S), 5 m au sud, 6 m de haut.
    const mur: ShadeObstructionENU = {
      x: 0,
      y: -5,
      effHeightM: 6,
      halfWidthM: Math.hypot(1, 4) / 2,
      footprint: rect(0, -5, 0.5, 2),
    };
    // Soleil plein sud, bas sur l'horizon : le point pile au nord du mur est masqué.
    expect(isSunBlocked(0, 0, [mur], 20, 180)).toBe(true);
    // Le MÊME soleil, vu d'un point 6 m à l'est : le rayon passe à côté du mur.
    expect(isSunBlocked(6, 0, [mur], 20, 180)).toBe(false);
  });

  it('un soleil plus HAUT que le sommet du prisme passe par-dessus', () => {
    const mur: ShadeObstructionENU = {
      x: 0,
      y: -5,
      effHeightM: 1,
      halfWidthM: 2,
      footprint: rect(0, -5, 1, 1),
    };
    expect(isSunBlocked(0, 0, [mur], 10, 180)).toBe(true); // rayon encore bas à 4 m
    expect(isSunBlocked(0, 0, [mur], 60, 180)).toBe(false); // rayon déjà au-dessus
  });

  it('NON-RÉGRESSION : une obstruction SANS empreinte garde exactement le test angulaire', () => {
    const cone: ShadeObstructionENU = { x: 0, y: -10, effHeightM: 8, halfWidthM: 3 };
    // Dans le cône (atan(3/10) ≈ 16,7°) et sous le sommet (atan(8/10) ≈ 38,7°).
    expect(isSunBlocked(0, 0, [cone], 30, 180)).toBe(true);
    expect(isSunBlocked(0, 0, [cone], 30, 150)).toBe(false); // hors du cône
    expect(isSunBlocked(0, 0, [cone], 45, 180)).toBe(false); // au-dessus du sommet
  });
});

describe('CAL94 — la matrice d’ombrage : rien sans obstruction, du rouge derrière un obstacle', () => {
  const LAT = 33.5;

  it('AUCUNE obstruction → matrice strictement identique à l’identité (non-régression)', () => {
    const m = hourlyShadeFactors(LAT, []);
    expect(m).toHaveLength(12);
    expect(m.every((row) => row.length === 24 && row.every((f) => f === 1))).toBe(true);
  });

  it('une obstruction sous le niveau du toit est écartée → matrice identité', () => {
    const enu = shadeObstructionsENU(
      [{ id: 's', base: [-7.6, 33.4999], tip: [-7.6, 33.49995], heightM: 3, halfWidthM: 3 }],
      [-7.6, 33.5],
      6,
    );
    expect(enu).toEqual([]);
    expect(hourlyShadeFactors(LAT, enu).flat().every((f) => f === 1)).toBe(true);
  });

  it('une cheminée haute au sud masque des heures, ramenées à la PART DIFFUSE (jamais 0)', () => {
    const cheminee: ShadeObstructionENU = {
      x: 0,
      y: -3,
      effHeightM: 5,
      halfWidthM: Math.hypot(3, 3) / 2,
      footprint: rect(0, -3, 1.5, 1.5),
    };
    const m = hourlyShadeFactors(LAT, [cheminee]);
    const masquees = m.flat().filter((f) => f < 1);
    expect(masquees.length).toBeGreaterThan(0);
    // ACAL500 : une heure masquée en partie garde sa part de soleil ; jamais sous la part diffuse.
    expect(masquees.every((f) => f >= DIFFUSE_FRACTION_WHEN_SHADED)).toBe(true);
    expect(masquees.some((f) => f === DIFFUSE_FRACTION_WHEN_SHADED)).toBe(true);
  });

  it('ACAL500 — un poteau de 0,3 m perd ses minutes de midi en décembre, attendu tiré de la géométrie', () => {
    // Poteau à 2 m au sud, 2 m au-dessus du module : sommet à 45°, au-dessus du soleil de midi.
    const poteau: ShadeObstructionENU = { x: 0, y: -2, effHeightM: 2, halfWidthM: 0.15 };
    const dec = hourlyShadeFactors(LAT, [poteau])[11];
    const part = (f: number) => (1 - f) / (1 - DIFFUSE_FRACTION_WHEN_SHADED);
    const minutesPerdues = (part(dec[11]) + part(dec[12])) * 60;
    // Le poteau couvre 2·atan(0,15/2) d'azimut ; à midi l'azimut tourne de 15·cos δ / cos e_midi °/h.
    const eMidi = sunDirection(LAT, MID_MONTH_DAY_OF_YEAR[11], 12).elevationDeg;
    expect(eMidi).toBeLessThan(45);
    const rad = Math.PI / 180;
    const decl = LAT - (90 - eMidi);
    const largeurDeg = (2 * Math.atan(0.15 / 2)) / rad;
    const attendu = (60 * largeurDeg) / ((15 * Math.cos(decl * rad)) / Math.cos(eMidi * rad));
    expect(attendu).toBeGreaterThan(20);
    expect(Math.abs(minutesPerdues - attendu)).toBeLessThanOrEqual(10); // un instant de 5 min de chaque côté
    expect(dec.filter((f, h) => f < 1 && h !== 11 && h !== 12)).toEqual([]);
    expect(pointSolarAccess(LAT, [poteau], fallbackPerKwc(), 0, 0)).toBeLessThan(1);
  });

  it('ACAL500 — sans obstacle, rien ne bouge : matrice identité, accès exactement 1, aucun résumé', () => {
    expect(hourlyShadeFactors(LAT, []).flat().every((f) => f === 1)).toBe(true);
    expect(pointSolarAccess(LAT, [], fallbackPerKwc(), 0, 0)).toBe(1);
    expect(solarAccessSummary(LAT, [], fallbackPerKwc(), [{ x: 0, y: 0 }])).toBeNull();
  });

  it('« derrière elle et seulement elles » : les modules au nord perdent, ceux à l’est non', () => {
    const cheminee: ShadeObstructionENU = {
      x: 0,
      y: -3,
      effHeightM: 5,
      halfWidthM: Math.hypot(3, 3) / 2,
      footprint: rect(0, -3, 1.5, 1.5),
    };
    const prod = fallbackPerKwc();
    const access = cellsSolarAccess(LAT, [cheminee], prod, [
      { x: 0, y: 0 }, // juste au nord de la cheminée
      { x: 40, y: 0 }, // 40 m à l'est : hors de son ombre
    ]);
    expect(access[0]).toBeLessThan(1);
    // Le module à l'est n'est touché que par le soleil RASANT de fin de journée (la
    // cheminée est alors plein ouest, à 7° d'élévation) : la perte y est marginale et
    // vient d'une VRAIE géométrie, pas d'un facteur d'ombrage forfaitaire.
    expect(access[1]).toBeGreaterThan(0.99);
    expect(access[1]).toBeGreaterThan(access[0]);
  });
});

describe('ACAL721 — centresDeBandes : une valeur par bande, de l’aval à l’amont', () => {
  const LAT = 33.5;
  const cheminee: ShadeObstructionENU = {
    x: 0, y: -3, effHeightM: 5, halfWidthM: Math.hypot(3, 3) / 2, footprint: rect(0, -3, 1.5, 1.5),
  };
  const prod = fallbackPerKwc();
  const aval = { x: 0, y: -1 }; // pan face au sud : l'aval est au sud (y négatif)

  it('trois bandes : pointSolarAccess aux centres écrits à la main (0 ; −0,434 ; +0,434 m)', () => {
    // L'accès d'une bande = l'accès évalué à son centre (c'est ce que fait `bandesDuPan`).
    const bandes = cellsSolarAccess(LAT, [cheminee], prod, centresDeBandes({ x: 0, y: 0 }, aval, 1.303, 3));
    // Aval = y négatif : la bande basse est à y = −0,434, la haute à y = +0,434.
    const attendu = [-0.4343333, 0, 0.4343333].map((y) => pointSolarAccess(LAT, [cheminee], prod, 0, y));
    expect(bandes).toHaveLength(3);
    bandes.forEach((v, i) => expect(v).toBeCloseTo(attendu[i], 4));
    expect(bandes[0]).toBeLessThan(bandes[2]); // la bande basse est la plus ombrée
  });

  it('n = 1 : la valeur du centre du module', () => {
    expect(cellsSolarAccess(LAT, [cheminee], prod, centresDeBandes({ x: 0, y: 0 }, aval, 1.303, 1))).toEqual([
      pointSolarAccess(LAT, [cheminee], prod, 0, 0),
    ]);
  });
});

// CAL97 — l'accès solaire n'était utilisé que pour COLORER : aucun chiffre n'était publié.
// Il est désormais agrégé par module, par pan et pour l'installation, avec sa méthode et
// ses hypothèses — et il est ABSENT (jamais estimé) quand rien n'a été renseigné.
describe('CAL97 — solarAccessSummary : un chiffre reproductible, ou pas de chiffre du tout', () => {
  const LAT = 33.5;
  const prod = fallbackPerKwc();
  const cheminee: ShadeObstructionENU = {
    x: 0,
    y: -3,
    effHeightM: 5,
    halfWidthM: Math.hypot(3, 3) / 2,
    footprint: rect(0, -3, 1.5, 1.5),
  };
  const modules = [
    { x: 0, y: 0 },
    { x: 0, y: 2 },
    { x: 40, y: 0 },
  ];

  it('ACAL714 — sans seuil réglé `lowCount` est null ; avec un seuil il compte les modules dessous', () => {
    const sans = solarAccessSummary(LAT, [cheminee], prod, modules) as SolarAccessSummary;
    expect(sans.lowCount).toBeNull();
    const avec = solarAccessSummary(LAT, [cheminee], prod, modules, null, undefined, 0.6) as SolarAccessSummary;
    expect(avec.lowCount).toBe(avec.perModule.filter((a) => a < 0.6).length);
    expect(solarAccessSummary(LAT, [cheminee], prod, modules, null, undefined, 0)?.lowCount).toBe(0);
  });

  it('AUCUNE obstruction renseignée → null : le chiffre est ABSENT, pas estimé à 100 %', () => {
    expect(solarAccessSummary(LAT, [], prod, modules)).toBeNull();
  });

  it('AUCUN module → null (rien à agréger)', () => {
    expect(solarAccessSummary(LAT, [cheminee], prod, [])).toBeNull();
  });

  it('cas d’or : le chiffre est reproductible et cohérent avec les valeurs par module', () => {
    const s = solarAccessSummary(LAT, [cheminee], prod, modules);
    expect(s).not.toBeNull();
    const sum = s as SolarAccessSummary;
    expect(sum.count).toBe(3);
    expect(sum.perModule).toHaveLength(3);
    // Reproductible : deux appels identiques donnent EXACTEMENT le même chiffre.
    expect(solarAccessSummary(LAT, [cheminee], prod, modules)?.average).toBe(sum.average);
    // Cohérence interne : moyenne = moyenne arithmétique des modules, bornes justes.
    expect(sum.average).toBeCloseTo(sum.perModule.reduce((a, b) => a + b, 0) / 3, 12);
    expect(sum.min).toBe(Math.min(...sum.perModule));
    expect(sum.max).toBe(Math.max(...sum.perModule));
    expect(sum.min).toBeLessThan(sum.max);
    // Le module le plus proche de la cheminée est le plus ombragé des trois.
    expect(sum.perModule[0]).toBe(sum.min);
  });

  it('période annuelle indépendante du mois affiché (ACAL138)', () => {
    // La valeur PERSISTÉE est l'année entière (month = null) : choisir décembre sur la
    // carte de chaleur rend une autre lecture, MENSUELLE, nommée comme telle.
    const annuel = solarAccessSummary(LAT, [cheminee], prod, modules, null) as SolarAccessSummary;
    const decembre = solarAccessSummary(LAT, [cheminee], prod, modules, 11) as SolarAccessSummary;
    expect(annuel.method).toMatchObject({ resolution: 'annuelle', horizon: false, rangees: false });
    expect(decembre.method.resolution).toBe('mensuelle');
    expect(annuel.perModule).not.toEqual(decembre.perModule);
    expect(solarAccessSummary(LAT, [cheminee], prod, modules)).toEqual(annuel);
  });

  it('la méthode et les hypothèses accompagnent TOUJOURS le chiffre', () => {
    const s = solarAccessSummary(LAT, [cheminee], prod, modules) as SolarAccessSummary;
    // ACAL138 — méthode OBJET : sa description reste une phrase lisible.
    expect(s.method.description.length).toBeGreaterThan(40);
    expect(s.method.resolution).toBe('annuelle');
    expect(s.assumptions.length).toBeGreaterThanOrEqual(3);
    expect(s.assumptions.join(' ')).toContain(String(Math.round(DIFFUSE_FRACTION_WHEN_SHADED * 100)));
    expect(s.assumptions.join(' ').toLowerCase()).toContain('horizon');
  });

  it('ACAL2152 — les hypothèses affichées ne portent aucun mot en majuscules d’insistance', () => {
    const s = solarAccessSummary(LAT, [cheminee], prod, modules) as SolarAccessSummary;
    const mots = s.assumptions.join(' ').match(/[A-ZÉÈÀ]{4,}/g) ?? [];
    expect(mots).toEqual([]);
  });

  it('la lecture mensuelle est portée par le résumé (décembre < juin)', () => {
    const dec = solarAccessSummary(LAT, [cheminee], prod, modules, 11) as SolarAccessSummary;
    const jun = solarAccessSummary(LAT, [cheminee], prod, modules, 5) as SolarAccessSummary;
    expect(dec.month).toBe(11);
    expect(dec.average).toBeLessThan(jun.average);
  });

  it('combineSolarAccess pondère par le nombre de modules et IGNORE les pans non évaluables', () => {
    const a = solarAccessSummary(LAT, [cheminee], prod, [{ x: 0, y: 0 }]) as SolarAccessSummary;
    const b = solarAccessSummary(LAT, [cheminee], prod, [{ x: 40, y: 0 }, { x: 42, y: 0 }]) as SolarAccessSummary;
    const total = combineSolarAccess([a, b, null]);
    expect(total).not.toBeNull();
    expect((total as { pans: number }).pans).toBe(2); // le pan null n'est PAS compté à 100 %
    expect((total as { count: number }).count).toBe(3);
    expect((total as { average: number }).average).toBeCloseTo((a.average * 1 + b.average * 2) / 3, 12);
  });

  it('aucun pan évaluable → null (jamais un total inventé)', () => {
    expect(combineSolarAccess([null, null])).toBeNull();
  });
});

// CAL235 — proposer (jamais appliquer) le retrait des modules les plus ombragés.
describe('CAL235 — proposeShadedRemoval : une proposition chiffrée, jamais une application', () => {
  const PANEL_KWC = 0.72;

  it('aucun module sous le seuil → aucune proposition', () => {
    expect(proposeShadedRemoval([0.98, 0.95, 0.9], PANEL_KWC, 0.75)).toBeNull();
  });

  it('TOUS les modules sous le seuil → aucune proposition (on ne propose pas de tout retirer)', () => {
    expect(proposeShadedRemoval([0.3, 0.4, 0.5], PANEL_KWC, 0.75)).toBeNull();
  });

  it('liste vide ou puissance unitaire inconnue → aucune proposition (rien n’est supposé)', () => {
    expect(proposeShadedRemoval([], PANEL_KWC)).toBeNull();
    expect(proposeShadedRemoval([0.9, 0.2], 0)).toBeNull();
    expect(proposeShadedRemoval([0.9, 0.2], NaN)).toBeNull();
  });

  it('cible les bons modules et chiffre le gain depuis les calculs EXISTANTS', () => {
    const p = proposeShadedRemoval([0.98, 0.4, 0.9, 0.5], PANEL_KWC, 0.75);
    expect(p).not.toBeNull();
    const prop = p as NonNullable<typeof p>;
    expect(prop.indices).toEqual([1, 3]);
    expect(prop.count).toBe(2);
    expect(prop.remaining).toBe(2);
    expect(prop.kwcLost).toBeCloseTo(2 * PANEL_KWC, 12);
    expect(prop.averageBefore).toBeCloseTo((0.98 + 0.4 + 0.9 + 0.5) / 4, 12);
    expect(prop.averageAfter).toBeCloseTo((0.98 + 0.9) / 2, 12);
    expect(prop.averageAfter).toBeGreaterThan(prop.averageBefore);
  });

  it('ACAL2051 — la part de production perdue = Σ accès des modules retirés ÷ Σ accès de tous', () => {
    const p = proposeShadedRemoval([0.98, 0.4, 0.9, 0.5], PANEL_KWC, 0.75)!;
    expect(p.lostProductionShare).toBeCloseTo((0.4 + 0.5) / (0.98 + 0.4 + 0.9 + 0.5), 12);
    expect(proposeShadedRemoval([0.98, 0.4, 0.9, 0.5], PANEL_KWC, 0.75)!.lostProductionShare).not.toBeCloseTo(0.5, 2); // pas le simple compte 2/4
    expect(proposeShadedRemoval([0.9, 0, 0.9], PANEL_KWC, 0.5)!.lostProductionShare).toBe(0); // un module à accès nul ne porte rien
    expect(proposeShadedRemoval([0, 0.3, 0], PANEL_KWC, 0.5)).toBeNull(); // tous sous le seuil : proposition inchangée
  });

  it('ACAL2051 — accès par module manquant : la proposition reste, la part perdue vaut null (jamais NaN, jamais 2/4)', () => {
    const manquant = proposeShadedRemoval([0.98, 0.4, Number.NaN, 0.9], PANEL_KWC, 0.75)!;
    expect(manquant.indices).toEqual([1]); // le module sans accès n'est pas « sous le seuil » : il n'est pas retiré à l'aveugle
    expect(manquant.lostProductionShare).toBeNull();
    const absent = proposeShadedRemoval([0.98, 0.4, undefined as unknown as number, 0.9], PANEL_KWC, 0.75)!;
    expect(absent.lostProductionShare).toBeNull();
    const infini = proposeShadedRemoval([0.98, 0.4, Number.POSITIVE_INFINITY], PANEL_KWC, 0.75)!;
    expect(infini.lostProductionShare).toBeNull();
  });

  it('la proposition ne MUTE rien : la liste d’entrée est intacte (refuser ne change rien)', () => {
    const perModule = [0.98, 0.4, 0.9, 0.5];
    const copie = [...perModule];
    proposeShadedRemoval(perModule, PANEL_KWC, 0.75);
    expect(perModule).toEqual(copie);
  });

  it('ACAL714 — seuil absent ⇒ aucune proposition ; seuil 0,6 ⇒ les modules de 0,4 et 0,5', () => {
    const acces = [0.9, 0.4, 0.9, 0.5, 0.9];
    expect(proposeShadedRemoval(acces, PANEL_KWC, null)).toBeNull();
    expect(proposeShadedRemoval(acces, PANEL_KWC)).toBeNull();
    expect(proposeShadedRemoval(acces, PANEL_KWC, 0.6)?.indices).toEqual([1, 3]);
  });

  it('le seuil est paramétrable et pilote seul la sélection', () => {
    expect(proposeShadedRemoval([0.98, 0.8, 0.5], PANEL_KWC, 0.6)?.indices).toEqual([2]);
    expect(proposeShadedRemoval([0.98, 0.8, 0.5], PANEL_KWC, 0.9)?.indices).toEqual([1, 2]);
  });
});

// CAL99 — l'espacement anti-ombrage était CALCULÉ par formule analytique, mais jamais
// VÉRIFIÉ sur la pose réelle. On le mesure ici avec le même lancer de rayons que CAL94.
describe('CAL99 — auto-ombrage rangée à rangée de la pose lestée', () => {
  const LAT = 33.5;
  const TILT = PANEL2_TILT_DEG;
  /** La pose TELLE QU'ELLE EST POSÉE par le pavage, à cette latitude et cette inclinaison. */
  const pose = layoutProRows2(
    [
      [-7.6005, 33.4995],
      [-7.5995, 33.4995],
      [-7.5995, 33.5005],
      [-7.6005, 33.5005],
    ],
    'sud',
    LAT,
  );
  const geo = { rowPitchM: pose.rowPitchM, panelSlopeLenM: PANEL2_SHORT_M, tiltDeg: TILT };

  it('le pas appliqué laisse un jeu strictement positif entre rangées', () => {
    const r = rowSelfShading(LAT, geo);
    expect(r.gapM).toBeGreaterThan(0);
    expect(r.riseM).toBeCloseTo(PANEL2_SHORT_M * Math.sin((TILT * Math.PI) / 180), 9);
  });

  it('AU MOMENT D’HYPOTHÈSE (midi du solstice d’hiver), le pas appliqué ne s’auto-ombre PAS', () => {
    // C'est exactement l'instant sur lequel `rowPitchM` est dimensionné : la vérification
    // sur la pose réelle doit donc le confirmer, sinon la formule mentirait.
    expect(isRowSelfShadedAt(LAT, geo, WINTER_SOLSTICE_DAY, 12)).toBe(false);
  });

  it('un pas VOLONTAIREMENT trop court s’auto-ombre, et l’écran peut dire QUAND', () => {
    const serre = { ...geo, rowPitchM: PANEL2_SHORT_M * Math.cos((TILT * Math.PI) / 180) + 0.05 };
    const r = rowSelfShading(LAT, serre);
    expect(r.shadedHours).toBeGreaterThan(0);
    expect(r.firstShaded).not.toBeNull();
    expect(r.firstShaded!.sunElevationDeg).toBeGreaterThan(0);
  });

  it('AUGMENTER le pas repousse (puis supprime) le premier moment d’auto-ombrage', () => {
    const serre = { ...geo, rowPitchM: PANEL2_SHORT_M * Math.cos((TILT * Math.PI) / 180) + 0.05 };
    const moyen = { ...geo, rowPitchM: serre.rowPitchM + 0.3 };
    const large = { ...geo, rowPitchM: serre.rowPitchM + 5 };
    const hs = rowSelfShading(LAT, serre).shadedHours;
    const hm = rowSelfShading(LAT, moyen).shadedHours;
    const hl = rowSelfShading(LAT, large).shadedHours;
    expect(hm).toBeLessThan(hs);
    expect(hl).toBeLessThan(hm);
  });

  it('rangées jointives (pas = empreinte) : aucun jeu, l’auto-ombrage est immédiat', () => {
    const jointif = { ...geo, rowPitchM: PANEL2_SHORT_M * Math.cos((TILT * Math.PI) / 180) };
    const r = rowSelfShading(LAT, jointif);
    expect(r.gapM).toBeCloseTo(0, 9);
    expect(r.shadedHours).toBeGreaterThan(0);
  });

  it('pose AFFLEURANTE (0°) : aucune arête haute, donc aucun auto-ombrage', () => {
    const plat = { rowPitchM: PANEL2_SHORT_M, panelSlopeLenM: PANEL2_SHORT_M, tiltDeg: 0 };
    expect(rowSelfShading(LAT, plat).shadedHours).toBe(0);
    expect(rowSelfShading(LAT, plat).firstShaded).toBeNull();
  });
});

describe('CAL94 — budget de performance du lancer de rayons (coût PUR, sans WebGL)', () => {
  it('200 modules × 8 obstacles à empreinte tiennent largement sous la seconde', () => {
    const LAT = 33.5;
    const prod = fallbackPerKwc();
    const obstacles: ShadeObstructionENU[] = [];
    for (let i = 0; i < 8; i++) {
      const cx = -12 + i * 3;
      obstacles.push({
        x: cx,
        y: -6,
        effHeightM: 2 + (i % 3),
        halfWidthM: Math.hypot(2, 2) / 2,
        footprint: rect(cx, -6, 1, 1),
      });
    }
    const points = Array.from({ length: 200 }, (_, i) => ({ x: (i % 20) * 2.4, y: Math.floor(i / 20) * 2 }));
    const t0 = Date.now();
    const access = cellsSolarAccess(LAT, obstacles, prod, points);
    const elapsedMs = Date.now() - t0;
    expect(access).toHaveLength(200);
    // Budget volontairement large (machines de CI lentes) : l'important est que le coût
    // reste de l'ordre de la centaine de millisecondes, pas de la dizaine de secondes.
    expect(elapsedMs).toBeLessThan(3000);
  });
});

describe('ACAL381 — ombrage proche : écart au moteur sous 2 points (jumeau d’ACAL378)', () => {
  // Matrice de la mesure d'ACAL378 : un anneau d'obstacles à 25° sur 8 directions masque
  // EXACTEMENT les heures de l'horizon 25° du rejeu PA2.5 du 19/11/2026 (trace
  // docs/audits/acceptation/ACAL/traces/2026-11-19/PA2.5-ACAL356-mesure.txt) : simulation
  // horaire du moteur 12032.1 → 11066.6 (× 0,920) ; atelier, jour-type de repli, × 0,815.
  const LAT = 33.5731;
  const RAPPORT_MOTEUR = 11066.6 / 12032.1;
  const anneau: ShadeObstructionENU[] = [0, 45, 90, 135, 180, 225, 270, 315].map((a) => {
    const r = (a * Math.PI) / 180;
    return { x: 20 * Math.sin(r), y: 20 * Math.cos(r), effHeightM: 20 * Math.tan((25 * Math.PI) / 180), halfWidthM: 20 * Math.tan((24 * Math.PI) / 180) };
  });

  it('jour-type de repli : annualShadeFactor à moins de 2 points de la simulation du moteur', () => {
    const matrice = hourlyShadeFactors(LAT, anneau);
    expect(matrice.flat().some((f) => f < 1)).toBe(true);
    const rapport = annualShadeFactor(fallbackPerKwc(), matrice, LAT);
    expect(Math.abs(rapport - RAPPORT_MOTEUR)).toBeLessThan(0.02);
    // Mesuré 0,9204 contre 0,9198 : sous un demi-point. Part fixe 0,25 (× 0,905) ou cloche
    // sans étalement mensuel (× 0,863) ⇒ échec.
    expect(Math.abs(rapport - RAPPORT_MOTEUR)).toBeLessThan(0.005);
    // La matrice ENREGISTRÉE (shading12x24) reste entre la part diffuse et 1 (ACAL500 : heures partielles).
    expect(matrice.flat().every((f) => f >= DIFFUSE_FRACTION_WHEN_SHADED && f <= 1)).toBe(true);
  });

  it('une matrice nulle ou sans ombre rend 1', () => {
    expect(annualShadeFactor(fallbackPerKwc(), null, LAT)).toBe(1);
    expect(annualShadeFactor(fallbackPerKwc(), hourlyShadeFactors(LAT, []), LAT)).toBeCloseTo(1, 12);
  });

  it('une matrice RELUE uniforme à 0,8 rend 0,8 : la case est un plancher, jamais relue comme une heure partielle', () => {
    // Chaque case garde max(0,8 ; tranche d'élévation ≤ 0,57) = 0,8 ; perte du mois = 20 % étalée sur toutes ses heures.
    const matrice = Array.from({ length: 12 }, () => Array<number>(24).fill(0.8));
    expect(annualShadeFactor(fallbackPerKwc(), matrice, LAT)).toBeCloseTo(0.8, 9);
  });
});
