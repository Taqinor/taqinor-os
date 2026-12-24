// ACAL262 - parseRoofLayout lit les cles publiees par ACAL261 et tolere leur absence.
import { describe, expect, it } from 'vitest';
import {
  buildViewerModel, parseRoofLayout, batteryCoverageInfo, batteryReadingAt, batteryBlockState, BATTERY_SIM_INDISPONIBLE,
} from './proposition';
import { libellesVue3d } from './proposition/champSol';

const VERTS = [[-7.6001, 33.4999], [-7.5999, 33.4999], [-7.5999, 33.5001], [-7.6001, 33.5001]];
const GEO = { azimuthDeg: 180, tiltDeg: 17, family: 'south', flush: false, count: 1, origin: [-7.6, 33.5] };

describe('ACAL262 - parseRoofLayout, nouvelles cles', () => {
  it('parse modules et poseSurfaces', () => {
    const layout = parseRoofLayout({
      version: 2,
      zones: [{ id: 'z', vertices: VERTS, geometry: { ...GEO, moduleId: 'm550', mode: 'free', panels: [{ cx: 1, cy: 2, angleDeg: 17 }] } }],
      modules: [{ id: 'm550', longueurMm: 2279, largeurMm: 1134, pmaxWc: 550 }, { id: 'casse' }],
      setbacksM: { lateralM: 2, extremityM: 2, parapetM: 2, bidon: 9 },
      exclusionZones: [
        { id: 'e1', nature: 'INTERDITE', vertices: VERTS, setbackM: 1 },
        { nature: 'AUTRE', vertices: VERTS },
      ],
      poseSurfaces: [{ id: 'omb', kind: 'ombriere', engine: { tables: [] } }],
    });
    expect(layout?.modules).toEqual([{ id: 'm550', longueurMm: 2279, largeurMm: 1134, pmaxWc: 550 }]);
    expect(layout?.setbacksM).toEqual({ lateralM: 2, extremityM: 2, parapetM: 2 });
    expect(layout?.exclusionZones).toHaveLength(1);
    expect(layout?.poseSurfaces).toHaveLength(1);
    const g = layout!.zones[0].geometry!;
    expect(g.moduleId).toBe('m550');
    expect(g.mode).toBe('free');
    expect(g.panels[0].angleDeg).toBe(17);
  });

  it("tolere l'absence des nouvelles cles (anciens devis)", () => {
    const layout = parseRoofLayout({
      version: 1,
      zones: [{ id: 'z', vertices: VERTS, geometry: { ...GEO, panels: [{ cx: 1, cy: 2 }] } }],
    });
    expect(layout).not.toBeNull();
    expect(layout).not.toHaveProperty('modules');
    expect(layout).not.toHaveProperty('poseSurfaces');
    expect(layout!.zones[0].geometry!.moduleId).toBeUndefined();
    expect(layout!.zones[0].geometry!.panels[0].angleDeg).toBeUndefined();
  });
});

// ACON93 (D-ACON-4) - plafond de 2 000 PAR ZONE, fin du budget partage de 600.
describe('ACON93 - buildViewerModel, plafond par zone', () => {
  const grille = (n: number) => Array.from({ length: n }, (_, i) => ({ cx: (i % 50) * 1.2, cy: Math.floor(i / 50) * 2.3 }));
  const zone = (id: string, count: number, n: number) => ({ id, vertices: VERTS, geometry: { ...GEO, count, panels: grille(n) } });

  it('buildViewerModel : 4 x 500 dessines, zone de 2 400 simplifiee', () => {
    const quatre = buildViewerModel(parseRoofLayout({ version: 2, zones: ['a', 'b', 'c', 'd'].map((id) => zone(id, 500, 500)) }));
    expect(quatre?.totalPanels).toBe(2000);
    expect(quatre?.zones.map((z) => z.panels.length)).toEqual([500, 500, 500, 500]);
    expect(quatre?.simplifie).toBe(false);
    const grand = buildViewerModel(parseRoofLayout({ version: 2, zones: [zone('g', 2400, 2000)] }));
    expect(grand?.totalPanels).toBe(2000);
    expect(grand?.simplifie).toBe(true);
  });
});

// ACAL2167 - un pan automatique sans pose servie n'a aucun nombre connu : la 3D du client n'y invente aucun panneau.
describe('ACAL2167 - pan automatique sans géométrie', () => {
  const pose = { ...GEO, count: 2, panels: [{ cx: 1, cy: 2 }, { cx: 3, cy: 2 }] };
  const dessines = (zone: Record<string, unknown>, ...autres: Record<string, unknown>[]) =>
    buildViewerModel(parseRoofLayout({ version: 2, zones: [zone, ...autres].map((z, i) => ({ id: `z${i}`, vertices: VERTS, ...z })) }))!;

  it.each([{}, { neededPanels: 0 }, { neededPanels: 12 }])('aucun panneau dessiné sur ce pan (%j), son contour reste', (nombre) => {
    const m = dessines({ neededAuto: true, ...nombre });
    expect(m.zones[0].panels).toEqual([]);
    expect(m.zones[0].ringENU).toHaveLength(4);
    expect(m.totalPanels).toBe(0);
  });

  it('un autre pan posé garde ses panneaux réels, et eux seuls sont comptés', () => {
    const m = dessines({ neededAuto: true }, { neededAuto: true, geometry: pose });
    expect(m.zones.map((z) => z.panels.length)).toEqual([0, 2]);
    expect(m.totalPanels).toBe(2);
  });

  it('un pan dont le nombre est choisi, ou un ancien document sans ce champ, reste dessiné comme avant', () => {
    const ancien = dessines({ neededPanels: 3 });
    expect(ancien.totalPanels).toBe(3);
    expect(dessines({ neededPanels: 3, neededAuto: false })).toEqual(ancien);
    expect(dessines({}).totalPanels).toBeGreaterThan(3);
  });
});

describe('P97-01 - champ au sol dans la vue 3D du client', () => {
  const profondeur = 2 * 2.384 * Math.cos((25 * Math.PI) / 180);
  const tables = Array.from({ length: 14 }, (_, i) => ({ x0: 0.5 + i * 1.323, x1: 0.5 + i * 1.323 + 1.303, y0: 5, y1: 5 + profondeur }));
  const sol = {
    id: 'TERRAIN', kind: 'sol', contourM: [[0, 0], [20, 0], [20, 10], [0, 10]], tiltDeg: 25, rowAzimuthDeg: 180,
    moduleLongM: 2.384, moduleCourtM: 1.303, engine: { modules: 28, tables },
  };
  const toitVide = { id: 'z', vertices: VERTS, roofType: 'pitched', pitchDeg: 22, facingAzimuthDeg: 0, neededPanels: 0 };
  const modele = (surfaces: unknown[], zone: Record<string, unknown> = toitVide) =>
    buildViewerModel(parseRoofLayout({ version: 2, zones: [zone], poseSurfaces: surfaces }));

  it('devis tout au sol : les 28 modules du champ, aucun panneau inventé sur la toiture vide', () => {
    const m = modele([sol])!;
    expect(m.totalPanels).toBe(28);
    expect(m.zones).toHaveLength(1);
    expect(m.zones[0]).toMatchObject({ auSol: true, tiltDeg: 25, azimuthDeg: 180, panelPose: 'portrait' });
    expect(m.zones[0].panels.filter((p) => p.z! > 0)).toHaveLength(14);
    expect(libellesVue3d(m).support.fr).toBe('Votre terrain');
  });

  it('rangées tournées : le haut des tables part à l’opposé de la façade regardée', () => {
    const carre = [[-10, -10], [10, -10], [10, 10], [-10, 10]];
    const azimut = (140 * Math.PI) / 180;
    const [bas, haut] = modele([{ ...sol, contourM: carre, rowAzimuthDeg: 140, engine: { modules: 28, tables, repereTables: 'rangees' } }])!.zones[0].panels;
    const pas = profondeur / 2;
    expect(haut.x - bas.x).toBeCloseTo(-Math.sin(azimut) * pas, 6);
    expect(haut.y - bas.y).toBeCloseTo(-Math.cos(azimut) * pas, 6);
  });

  it('tables illisibles ou compte différent du moteur : aucune vue plutôt qu’un faux nombre', () => {
    expect(modele([{ ...sol, engine: { modules: 30, tables } }])).toBeNull();
    expect(modele([{ ...sol, moduleLongM: null }])).toBeNull();
    expect(modele([{ ...sol, kind: 'facade' }])).toBeNull();
  });

  it('toiture posée et champ tracé sur la carte : les deux sont dessinés et comptés', () => {
    const toit = { ...toitVide, geometry: { ...GEO, count: 2, panels: [{ cx: 1, cy: 2 }, { cx: 3, cy: 2 }] } };
    const m = modele([{ ...sol, vertices: VERTS }], toit)!;
    expect(m.zones.map((z) => z.panels.length)).toEqual([2, 28]);
    expect(m.totalPanels).toBe(30);
    expect(m.simplifie).toBe(false);
    expect(libellesVue3d(m).support.fr).toBe('Votre toiture');
    // Champ sans tracé : il n'est pas placé au hasard, la vue se dit simplifiée.
    const sansTrace = modele([sol], toit)!;
    expect([sansTrace.totalPanels, sansTrace.simplifie]).toEqual([2, true]);
  });
});

const jour = (pct: number) => ({
  direct_kwh: Array(24).fill(0.5), batterie_kwh: Array(24).fill(0.25), reseau_kwh: Array(24).fill(0.25),
  couverture_pct: pct,
});

function info(cranDevis: Record<string, unknown>) {
  return batteryCoverageInfo({
    couverture_batterie: {
      capacite_utile_pack_kwh: 4.6, nb_packs_max: 3,
      pas: [
        { nb_packs: 1, capacite_kwh: 4.6, couverture_pct: 50, jours_types: { '7': jour(60) } },
        { nb_packs: 2, capacite_kwh: 9.2, ...cranDevis },
      ],
    },
  } as never);
}

describe('D-ACAL-311 — lecture servie du curseur batterie', () => {
  it('cran du calepinage : chiffres de l’année, aucune bande', () => {
    const r = batteryReadingAt(info({
      source: 'calepinage', couverture_pct: 71.3, autoconsommation_pct: 64.2, jours_types: {},
      jour_moyen_kwh: { direct: 6.6, batterie: 4.5, reseau: 4.4 },
    }), 2, '7');
    expect(r).toEqual({
      source: 'calepinage', bands: null, couverturePct: 71.3, autoconsommationPct: 64.2,
      directKwh: 6.6, batteryKwh: 4.5, gridKwh: 4.4,
    });
  });

  it('autre taille : le jour type servi du moteur du devis', () => {
    const r = batteryReadingAt(info({ source: 'calepinage', couverture_pct: 71.3,
      jour_moyen_kwh: { direct: 1, batterie: 1, reseau: 1 } }), 1, '7');
    expect(r?.source).toBe('jour_type');
    expect(r?.couverturePct).toBe(60);
    expect(r?.directKwh).toBeCloseTo(12, 6);
  });

  it('R4 lot 69 — remplissage du cran du calepinage : inconnu reste inconnu', () => {
    const avec = (v: unknown) => info({ source: 'calepinage', couverture_pct: 71.3,
      jour_moyen_kwh: { direct: 1, batterie: 1, reseau: 1 }, se_remplit_tous_les_jours: v })
      ?.pas.find((p) => p.nbPacks === 2)?.seRemplitTousLesJours;
    expect(avec(null)).toBeNull();
    expect(avec(undefined)).toBeNull();
    expect(avec(false)).toBe(false);
    expect(avec(true)).toBe(true);
    // Le jour type garde sa lecture : clé absente ⇒ se remplit.
    expect(info({})?.pas.find((p) => p.nbPacks === 1)?.seRemplitTousLesJours).toBe(true);
  });

  it('rien de servi ⇒ null (jamais le simulateur en repli)', () => {
    const sansJourMoyen = info({ source: 'calepinage', couverture_pct: 71.3 });
    expect(sansJourMoyen?.pas.map((p) => p.nbPacks)).toEqual([1]);
    expect(batteryReadingAt(sansJourMoyen, 2, '7')).toBeNull();
    expect(batteryReadingAt(sansJourMoyen, 1, '1')).toBeNull();
    expect(batteryReadingAt(null, 1, '7')).toBeNull();
  });
});

describe('R4 — la phrase « simulation indisponible » (bloc attendu ≠ bloc affichable)', () => {
  it('devis avec batterie, couverture nulle : phrase, pas de bloc', () => {
    expect(batteryBlockState({ attendu: true, affichable: false })).toBe('indisponible');
  });
  it('devis avec batterie, couverture lue : bloc, pas de phrase', () => {
    expect(batteryBlockState({ attendu: true, affichable: true })).toBe('bloc');
  });
  it('devis sans batterie : ni bloc ni phrase', () => {
    expect(batteryBlockState({ attendu: false, affichable: false })).toBe('aucun');
    expect(batteryBlockState({ attendu: false, affichable: true })).toBe('aucun');
  });
  it('fiche muette : son omission nommée suffit, pas de seconde phrase', () => {
    expect(batteryBlockState({ attendu: true, affichable: false, omissionNommee: true })).toBe('aucun');
  });
  it('cran du devis illisible : la couverture existe mais pas la lecture, la phrase le dit', () => {
    const sansJourMoyen = info({ source: 'calepinage', couverture_pct: 71.3, jours_types: {} });
    const lecture = sansJourMoyen ? batteryReadingAt(sansJourMoyen, 2, '7') : null;
    expect(lecture).toBeNull();
    expect(batteryBlockState({ attendu: true, affichable: lecture !== null })).toBe('indisponible');
  });
  it('la phrase existe dans les trois langues, sans chiffre ni promesse', () => {
    for (const l of ['fr', 'en', 'ar'] as const) {
      expect(BATTERY_SIM_INDISPONIBLE[l].length).toBeGreaterThan(10);
      expect(BATTERY_SIM_INDISPONIBLE[l]).not.toMatch(/\d/);
    }
  });
});
