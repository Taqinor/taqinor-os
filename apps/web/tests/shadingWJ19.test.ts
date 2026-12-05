// WJ19 — moteur d'ombrage pur : hauteur déduite d'une ombre tracée (h = L·tan α),
// masquage angulaire du soleil par une obstruction, matrice horaire de dérate et
// application aux profils PVGIS (cohérence jour → mois → an, jamais de production
// gonflée). Le module est PUR : ces tests tournent hors DOM et hors réseau.
import { describe, expect, it } from 'vitest';
import {
  dayOfYearFromIsoDate,
  declarationSoleilPriseDeVue,
  MOTIF_SOLEIL_PRISE_DE_VUE_ABSENT,
  DIFFUSE_FRACTION_WHEN_SHADED,
  MID_MONTH_DAY_OF_YEAR,
  shadowVector,
  obstructionHeightFromShadow,
  shadeObstructionsENU,
  isSunBlocked,
  hourlyShadeFactors,
  applyShadeFactors,
  annualShadeFactor,
  type ShadeObstruction,
  type ShadeObstructionENU,
} from '../src/lib/shadingEngine';
import { sunDirection } from '../src/lib/roofPro2';
import { fallbackPerKwc, DAYS_IN_MONTH } from '../src/lib/productionEngine';

const CASA_LAT = 33.57;

describe('WJ19 — géométrie de l’ombre tracée', () => {
  it('shadowVector : longueur et azimut d’un tracé vers le nord', () => {
    // ~11,1 m vers le nord (0,0001° de latitude ≈ 11,13 m).
    const v = shadowVector([-7.6, 33.57], [-7.6, 33.5701]);
    expect(v.lengthM).toBeCloseTo(11.13, 1);
    expect(v.azimuthDeg).toBeCloseTo(0, 5);
  });

  it('obstructionHeightFromShadow : h = L·tan(α) — soleil à 45° → h = L', () => {
    expect(obstructionHeightFromShadow(10, 45)).toBeCloseTo(10, 6);
    expect(obstructionHeightFromShadow(12, 30)).toBeCloseTo(12 * Math.tan((30 * Math.PI) / 180), 6);
  });

  it('refuse de déduire une hauteur sans donnée exploitable (pas de précision inventée)', () => {
    expect(obstructionHeightFromShadow(0, 45)).toBeNull();
    expect(obstructionHeightFromShadow(-3, 45)).toBeNull();
    expect(obstructionHeightFromShadow(10, 0)).toBeNull(); // soleil rasant : tangente explosive
    expect(obstructionHeightFromShadow(10, 2.9)).toBeNull();
  });

  it('ACAL496 — dayOfYearFromIsoDate : 2025-03-21 → 80, date illisible → null', () => {
    expect(dayOfYearFromIsoDate('2025-03-21')).toBe(80);
    expect(dayOfYearFromIsoDate('2025-02-30')).toBeNull();
    expect(dayOfYearFromIsoDate('21/03/2025')).toBeNull();
    expect(dayOfYearFromIsoDate(undefined)).toBeNull();
  });

  it('ACAL496 — sans date ni heure : motif français, aucune élévation supposée', () => {
    for (const [d, h] of [[undefined, 10.5], ['2025-03-21', null], [null, null], ['2025-03-21', '']] as const) {
      const r = declarationSoleilPriseDeVue(CASA_LAT, d, h);
      expect(r).toEqual({ ok: false, motif: MOTIF_SOLEIL_PRISE_DE_VUE_ABSENT });
    }
    expect(MOTIF_SOLEIL_PRISE_DE_VUE_ABSENT).toBe('Renseignez la date et l’heure solaire de prise de vue de l’image avant de mesurer une ombre.');
    const hors = declarationSoleilPriseDeVue(CASA_LAT, '2025-03-21', 25);
    expect(hors.ok).toBe(false);
    expect(declarationSoleilPriseDeVue(CASA_LAT, '2025-03-21', 'abc').ok).toBe(false);
  });

  it('ACAL496 — date + heure : élévation = sunDirection, hauteur = ombre × tan(élévation)', () => {
    const r = declarationSoleilPriseDeVue(CASA_LAT, '2025-03-21', 10.5);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.elevationDeg).toBeCloseTo(sunDirection(CASA_LAT, 80, 10.5).elevationDeg, 9);
    expect(r.ligne).toMatch(/^soleil à \d+,\d° le 21\/03 à 10,5 h solaire$/);
    expect(obstructionHeightFromShadow(10, r.elevationDeg)).toBeCloseTo(10 * Math.tan((r.elevationDeg * Math.PI) / 180), 9);
    expect(obstructionHeightFromShadow(10, 45)).toBeCloseTo(10, 6); // soleil à 45,0° : 10 m d'ombre = 10,0 m
  });

  it('shadeObstructionsENU retire la hauteur de toit et écarte ce qui reste sous le plan', () => {
    const list: ShadeObstruction[] = [
      { id: 'a', base: [-7.6, 33.57], tip: [-7.6, 33.5701], heightM: 10, halfWidthM: 3 },
      { id: 'b', base: [-7.6, 33.57], tip: [-7.6, 33.5701], heightM: 5, halfWidthM: 3 }, // sous le toit (6 m)
    ];
    const enu = shadeObstructionsENU(list, [-7.6, 33.57], 6);
    expect(enu.length).toBe(1);
    expect(enu[0].effHeightM).toBeCloseTo(4, 6);
    expect(enu[0].x).toBeCloseTo(0, 3);
    expect(enu[0].y).toBeCloseTo(0, 3);
  });
});

describe('WJ19 — masquage angulaire du soleil', () => {
  // Obstruction effective de 10 m à 10 m PLEIN SUD du point (azimut 180°).
  const southObs: ShadeObstructionENU[] = [{ x: 0, y: -10, effHeightM: 10, halfWidthM: 3 }];

  it('masque un soleil bas dans son azimut, laisse passer un soleil plus haut', () => {
    // Sommet vu à atan(10/10) = 45° d'élévation, plein sud.
    expect(isSunBlocked(0, 0, southObs, 30, 180)).toBe(true);
    expect(isSunBlocked(0, 0, southObs, 60, 180)).toBe(false);
  });

  it('ne masque pas hors de son cône azimutal', () => {
    // Demi-largeur angulaire = atan(3/10) ≈ 16,7° : à 90° (est) le soleil passe.
    expect(isSunBlocked(0, 0, southObs, 30, 90)).toBe(false);
    expect(isSunBlocked(0, 0, southObs, 30, 180 + 10)).toBe(true); // dans le cône
    expect(isSunBlocked(0, 0, southObs, 30, 180 + 30)).toBe(false); // hors cône
  });

  it('nuit (élévation ≤ 0) : jamais « masqué »', () => {
    expect(isSunBlocked(0, 0, southObs, -5, 180)).toBe(false);
  });
});

describe('WJ19 — matrice horaire de dérate + application aux profils PVGIS', () => {
  it('sans obstruction : matrice identité (12 × 24 de 1)', () => {
    const f = hourlyShadeFactors(CASA_LAT, []);
    expect(f.length).toBe(12);
    for (const row of f) {
      expect(row.length).toBe(24);
      for (const v of row) expect(v).toBe(1);
    }
  });

  it('un mur au sud masque des heures d’hiver (soleil bas) plus que d’été', () => {
    // Obstruction effective massive plein sud : 12 m de haut à 8 m, large (10 m).
    const obs: ShadeObstructionENU[] = [{ x: 0, y: -8, effHeightM: 12, halfWidthM: 10 }];
    const f = hourlyShadeFactors(CASA_LAT, obs);
    const shadedHours = (m: number) => f[m].filter((v) => v < 1).length;
    // Décembre (index 11) : midi d'hiver ~33° < atan(12/8) ≈ 56° → masqué.
    expect(shadedHours(11)).toBeGreaterThan(0);
    // L'hiver est plus masqué que juin (soleil d'été bien plus haut à midi).
    expect(shadedHours(11)).toBeGreaterThanOrEqual(shadedHours(5));
    // Une heure ENTIÈREMENT masquée conserve exactement la part diffuse (ACAL500 : la première heure
    // masquée n'est qu'en partie derrière le mur, voir le test suivant).
    expect(f[11]).toContain(DIFFUSE_FRACTION_WHEN_SHADED);
  });

  it('ACAL500 — l’heure où le soleil passe derrière le mur ne perd que sa part masquée, tirée de l’azimut', () => {
    const obs: ShadeObstructionENU[] = [{ x: 0, y: -8, effHeightM: 12, halfWidthM: 10 }];
    // Décembre : le soleil reste sous atan(12/8) ≈ 56°, il est donc masqué ssi |azimut − 180°| ≤ atan(10/8) ≈ 51,3°.
    // Instant d'entrée t : azimut(t) = 180° − 51,3°, azimut par la formule standard (angle horaire 15°/h).
    const RAD = Math.PI / 180;
    const decl = -23.44 * Math.cos((2 * Math.PI * (MID_MONTH_DAY_OF_YEAR[11] + 10)) / 365) * RAD;
    const phi = CASA_LAT * RAD;
    const azimut = (t: number) => {
      const H = (t - 12) * 15 * RAD;
      return 180 + Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(decl) * Math.cos(phi)) / RAD;
    };
    const bord = 180 - Math.atan2(10, 8) / RAD;
    let [a, b] = [6, 12];
    for (let i = 0; i < 60; i++) [a, b] = azimut((a + b) / 2) < bord ? [(a + b) / 2, b] : [a, (a + b) / 2];
    const h = Math.floor(a);
    const f = hourlyShadeFactors(CASA_LAT, obs)[11];
    const part = (1 - f[h]) / (1 - DIFFUSE_FRACTION_WHEN_SHADED);
    expect(Math.abs(part - (h + 1 - a))).toBeLessThanOrEqual(1 / 12); // un instant de 5 min
    expect(f[h - 1]).toBe(1);
    for (let k = h + 1; k < 23 - h; k++) expect(f[k]).toBe(DIFFUSE_FRACTION_WHEN_SHADED);
    expect(f[23 - h]).toBe(f[h]); // sortie symétrique autour de midi solaire
  });

  it('applyShadeFactors : totaux re-intégrés cohérents, jamais de production gonflée', () => {
    const prod = fallbackPerKwc(1600);
    const obs: ShadeObstructionENU[] = [{ x: 0, y: -8, effHeightM: 12, halfWidthM: 10 }];
    const f = hourlyShadeFactors(CASA_LAT, obs);
    const derated = applyShadeFactors(prod, f);
    // Jamais plus qu'avant, jamais moins que la part diffuse.
    expect(derated.annualKwh).toBeLessThan(prod.annualKwh);
    expect(derated.annualKwh).toBeGreaterThanOrEqual(prod.annualKwh * DIFFUSE_FRACTION_WHEN_SHADED);
    // Cohérence jour → mois → an.
    for (let m = 0; m < 12; m++) {
      const daily = derated.typicalDayByMonth[m].reduce((a, b) => a + b, 0);
      expect(derated.dailyKwhByMonth[m]).toBeCloseTo(daily, 9);
      expect(derated.monthlyKwh[m]).toBeCloseTo(daily * DAYS_IN_MONTH[m], 9);
    }
    expect(derated.annualKwh).toBeCloseTo(derated.monthlyKwh.reduce((a, b) => a + b, 0), 9);
    // L'original n'est pas muté.
    expect(prod.annualKwh).toBeCloseTo(1600, 6);
  });

  it('facteurs identité → production inchangée ; annualShadeFactor ∈ (0, 1]', () => {
    const prod = fallbackPerKwc(1600);
    const same = applyShadeFactors(prod, hourlyShadeFactors(CASA_LAT, []));
    expect(same.annualKwh).toBeCloseTo(prod.annualKwh, 9);
    expect(annualShadeFactor(prod, null)).toBe(1);
    const obs: ShadeObstructionENU[] = [{ x: 0, y: -8, effHeightM: 12, halfWidthM: 10 }];
    const f = annualShadeFactor(prod, hourlyShadeFactors(CASA_LAT, obs));
    expect(f).toBeGreaterThan(0);
    expect(f).toBeLessThan(1);
  });

  it('les jours représentatifs mensuels couvrent bien l’année', () => {
    expect(MID_MONTH_DAY_OF_YEAR.length).toBe(12);
    expect(MID_MONTH_DAY_OF_YEAR[0]).toBe(15);
    expect(MID_MONTH_DAY_OF_YEAR[11]).toBeGreaterThan(340);
  });
});
