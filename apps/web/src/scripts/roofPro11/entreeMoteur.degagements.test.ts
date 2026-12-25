// ACAL257 — l'entrée MOTEUR applique les mêmes règles que le pavage de l'atelier : la forme
// RÉELLE de l'obstacle (`anneauObstacle`), son dégagement PROPRE (`degagementObstacle`), et
// l'allée du calepinage (sinon celle de la société). PURE : aucun DOM, aucune carte.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { boiteObstacle, NOM_DALLE, selonLaVue } from './obstacle3d';
import { COUCHE_DEGAGEMENT } from './obstacleDegagement';
import { type Ctx } from './context';
import { composerEntreeMoteur, type SceneMoteur } from './entreeMoteur';
import { anneauObstacle, type ObstacleEtendu } from './types';
import { uniformSetbacks } from '../../lib/roofPro2';
import { type LngLat } from '../../lib/roof';

const CARRE: LngLat[] = [[-7.6, 33.55], [-7.59987, 33.55], [-7.59987, 33.55011], [-7.6, 33.55011]];
const KIT = {
  code: 'ATELIER-720', libelle: 'Module', moduleLongM: 2.384, moduleCourtM: 1.303,
  puissanceModuleWc: 720, inclinaisonDeg: 13, orientation: 'PORTRAIT' as const, modulesParTable: 1,
};

function scene(obstacle: ObstacleEtendu, extra: Partial<SceneMoteur> = {}): SceneMoteur {
  return {
    repere: 'CAL-ESSAI',
    pans: [{ id: 'PAN-A', vertices: CARRE, obstacles: [obstacle], pitchDeg: 0, facingAzimuthDeg: 180 }],
    retraits: uniformSetbacks(),
    kit: KIT,
    ...extra,
  };
}

describe('ACAL257 — dégagement propre et forme réelle', () => {
  it('dégagement propre et forme réelle', () => {
    // Un obstacle ROND de 0,5 m de rayon portant son PROPRE dégagement (gabarit société 0,8).
    const rond = {
      id: 'obs-1', centerLng: -7.59993, centerLat: 33.55005, lengthM: 1, widthM: 1, type: 'cheminee',
      forme: 'cercle', rayonM: 0.5, degagementM: 0.8,
    } as unknown as ObstacleEtendu;
    const doc = composerEntreeMoteur(scene(rond))!;
    expect(doc.obstacles[0].degagement_m).toBe(0.8); // jamais le 0,3 du seul type
    // L'emprise est l'enveloppe du DISQUE réel, projeté dans le repère des rangées.
    const largeur = doc.obstacles[0].x1 - doc.obstacles[0].x0;
    expect(largeur).toBeGreaterThan(0.95);
    expect(largeur).toBeLessThanOrEqual(1.0 + 1e-6);
  });

  it('un obstacle en L : l’emprise vient du contour, jamais de la boîte lengthM × widthM', () => {
    const m = 1 / 111320;
    const cos = Math.cos((33.55 * Math.PI) / 180);
    const p = (x: number, y: number): LngLat => [-7.59995 + (x * m) / cos, 33.55003 + y * m];
    const contour = [p(0, 0), p(4, 0), p(4, 2), p(2, 2), p(2, 4), p(0, 4)];
    const enL = {
      id: 'obs-2', centerLng: -7.59995, centerLat: 33.55003, lengthM: 0.5, widthM: 0.5,
      forme: 'polygone', contour,
    } as unknown as ObstacleEtendu;
    const doc = composerEntreeMoteur(scene(enL))!;
    const o = doc.obstacles[0];
    // Boîte du contour : ~4 m × 4 m (la boîte « lengthM × widthM » aurait fait 0,5 m).
    expect(o.x1 - o.x0).toBeGreaterThan(3.9);
    expect(o.y1 - o.y0).toBeGreaterThan(3.9);
    // Et c'est bien l'anneau RÉEL du pavage (le même que l'atelier évite).
    expect(anneauObstacle(enL)).toEqual(contour);
  });
});

describe('ACAL257 — réglages société transmis au moteur', () => {
  const simple = { id: 'obs-1', centerLng: -7.59993, centerLat: 33.55005, lengthM: 1, widthM: 1 } as ObstacleEtendu;

  it('réglages société transmis au moteur', () => {
    const societe = { retrait_rive_m: 1.2, allee_technique_m: 1.0 };
    // L'allée du CALEPINAGE prime, puis celle de la société ; aucune ⇒ clé absente.
    expect(composerEntreeMoteur(scene(simple, { alleeTechniqueM: 0.8, degagementsSociete: societe }))!.parametres.allee_m).toBe(0.8);
    expect(composerEntreeMoteur(scene(simple, { degagementsSociete: societe }))!.parametres.allee_m).toBe(1.0);
    expect('allee_m' in composerEntreeMoteur(scene(simple))!.parametres).toBe(false);
    // Les rives sont celles que le pavage de l'atelier applique (retraits de la scène).
    expect(composerEntreeMoteur(scene(simple))!.parametres.rives.laterale_m).toBeCloseTo(uniformSetbacks().lateralM, 9);
  });
});

// ACAL1504 — le pavage d'un pan plat (solveur vivant ET balayage « Comparer les poses ») lit le retrait de CHAQUE
// arête posé par la table de la société (`retraitM`, `retraitOrigine: 'societe'`), pas seulement les retraits uniformes.
describe('ACAL1504 — retrait par arête dans le pavage plat', () => {
  async function poser(widthM: number, depthM: number, retraitM: number | null) {
    const { JSDOM } = await import('jsdom');
    const { createOptimizer } = await import('./optimizer');
    const { createMatrix } = await import('./matrix');
    const { rectRing } = await import('./harnaisAtelier');
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body><p id="rp9-need-note"></p></body>').window.document;
    try {
      const vertices = rectRing(widthM, depthM);
      const edges = retraitM == null ? undefined : [0, 1, 2, 3].map((index) => ({ index, type: 'rive', retraitM, retraitOrigine: 'societe' }));
      const pan = { id: 'z1', label: 'Pan A', vertices, obstacles: [], roofType: 'flat', pitchDeg: 0, facingAzimuthDeg: 180, neededPanels: 0, neededAuto: true, edges };
      const ctx = {
        closed: true, vertices, roofType: 'flat', areas: [pan], activeAreaId: 'z1', activeArea: () => pan, opts: {}, dom: {},
        centroid: vertices[0], centroidLat: 33.5, pinned: new Set(), sel: { family: 'south', tilt: 'reco', orient: 'auto', azimuth: 'south', margin: 'keep' },
        v4YieldCache: new Map(), overhangM: 0, documentRelu: null, batiments: [], environment: [], shadeObstructions: [], obstacles: [],
        neededAuto: true, neededPanels: 0, layoutPlan: null, matrixSort: { key: 'annualKwh', dir: 'desc' },
      } as unknown as Ctx;
      let pose = -1;
      const deps = {
        renderScene: (_p: unknown, _g: unknown, _t: unknown, _f: unknown, placed: number) => { pose = placed; },
        paintComparison: () => {}, highlightRow: () => {}, syncProductionWindow: () => {}, prefillLead: () => {}, syncChips: () => {},
        renderMatrixOptimumCard: () => {}, monthlyBill: () => 0, obstructionRings: () => [], setStatus: () => {},
      };
      const opt = createOptimizer(ctx, deps as unknown as Parameters<typeof createOptimizer>[1]);
      opt.liveResolveFlat();
      const maxDe = () => Math.max(0, ...((ctx as unknown as { matrixResult: { rows: { placedCount: number }[] } }).matrixResult.rows.map((r) => r.placedCount)));
      opt.buildMatrix([...vertices], 0);
      const balayage = maxDe();
      const matrice = createMatrix(ctx, { renderConfig: () => {}, monthlyBill: () => 0, obstructionRings: () => [] } as unknown as Parameters<typeof createMatrix>[1]);
      matrice.recomputeMatrix();
      return { pose, balayage, recompute: maxDe(), note: document.getElementById('rp9-need-note')?.textContent ?? '' };
    } finally {
      g.document = avant;
    }
  }

  it('4 rives à 0,80 m sur 3 × 1,5 m ⇒ 0 module (vivant, balayage, recalcul de la matrice)', async () => {
    const r = await poser(3, 1.5, 0.8);
    expect({ pose: r.pose, balayage: r.balayage, recompute: r.recompute }).toEqual({ pose: 0, balayage: 0, recompute: 0 });
  });

  // La note sous le champ du besoin dit la cause mesurée avec la table de la société (retraits par arête), pas sans eux.
  it('3 × 1,5 m aux 4 rives de la table société : la note dit les retraits saisis sur 4 arêtes', async () => {
    const r = await poser(3, 1.5, 0.8);
    expect(r.note).toMatch(/^Aucun module : les retraits saisis sur 4 arêtes/);
  });

  it('un plat 10 × 7 garde des panneaux, moins qu’au seul retrait uniforme', async () => {
    const sans = await poser(10, 7, null);
    const avec = await poser(10, 7, 0.8);
    expect(avec.pose).toBeGreaterThan(0); // le nombre POSÉ (solveur vivant), pas seulement le balayage
    expect(avec.pose).toBeLessThan(sans.pose);
    expect(avec.balayage).toBeGreaterThan(0);
    expect(avec.balayage).toBeLessThan(sans.balayage);
    expect(avec.recompute).toBeLessThan(sans.recompute);
  });
});

// ACAL1753 — bout en bout : un pan plat NEUF 3 × 1,5 m, sans arête saisie, avec la table de la société « rive 0,80 m » :
// la fermeture pose les retraits PUIS calcule une seule fois, et ce premier calcul donne déjà 0 panneau.
describe('ACAL1753 — table de la société → fermeture → premier pavage', () => {
  it('ACAL1753 — plat neuf 3 × 1,5 m, table rive 0,80 m : 0 panneau dès le premier calcul, un seul calcul, arêtes 4 × société', async () => {
    const { JSDOM } = await import('jsdom');
    const { createOptimizer } = await import('./optimizer');
    const { rectRing } = await import('./harnaisAtelier');
    const { poserRetraitsPuisRecalculer } = await import('./fermetureDuPan');
    const g = globalThis as unknown as { document?: Document };
    const avant = g.document;
    g.document = new JSDOM('<!doctype html><body></body>').window.document;
    try {
      const vertices = rectRing(3, 1.5);
      const pan = { id: 'z1', label: 'Pan A', vertices, obstacles: [], roofType: 'flat', pitchDeg: 0, facingAzimuthDeg: 180, neededPanels: 0, neededAuto: true } as Record<string, unknown>;
      const ctx = {
        closed: true, vertices, roofType: 'flat', pitchDeg: 0, facingAzimuthDeg: 180, areas: [pan], activeAreaId: 'z1', activeArea: () => pan,
        opts: { reglagesAtelier: { degagements: { retraits_par_arete: [{ type: 'rive', retrait_m: 0.8 }] } } }, dom: {},
        centroid: vertices[0], centroidLat: 33.5, pinned: new Set(), sel: { family: 'south', tilt: 'reco', orient: 'auto', azimuth: 'south', margin: 'keep' },
        v4YieldCache: new Map(), overhangM: 0, documentRelu: null, batiments: [], environment: [], shadeObstructions: [], obstacles: [],
        neededAuto: true, neededPanels: 0, layoutPlan: null, matrixSort: { key: 'annualKwh', dir: 'desc' },
      } as unknown as Ctx;
      const poses: number[] = [];
      const deps = {
        renderScene: (_p: unknown, _g: unknown, _t: unknown, _f: unknown, placed: number) => { poses.push(placed); },
        paintComparison: () => {}, highlightRow: () => {}, syncProductionWindow: () => {}, prefillLead: () => {}, syncChips: () => {},
        renderMatrixOptimumCard: () => {}, monthlyBill: () => 0, obstructionRings: () => [], setStatus: () => {},
      };
      const opt = createOptimizer(ctx, deps as unknown as Parameters<typeof createOptimizer>[1]);
      let calculs = 0;
      poserRetraitsPuisRecalculer(ctx, () => { calculs += 1; opt.liveResolveFlat(); });
      expect(calculs).toBe(1);
      expect(poses).toEqual([0]);
      const edges = pan.edges as { retraitM: number; retraitOrigine: string; type: string }[];
      expect(edges).toHaveLength(4);
      for (const e of edges) expect(e).toMatchObject({ type: 'rive', retraitM: 0.8, retraitOrigine: 'societe' });
    } finally {
      g.document = avant;
    }
  });
});

describe('W2 — en vue inclinée, le pointillé du dégagement suit le toit, jamais la façade', () => {
  const pente = Math.tan((25 * Math.PI) / 180);
  const toit = (y: number) => 6 + y * pente;
  const cheminee = { id: 'c', centerLng: -7.59993, centerLat: 33.55005, widthM: 1, lengthM: 1.2, heightM: 1, type: 'cheminee', degagementM: 0.5 };

  it('il est tracé au ras du pan, et la couche posée au sol se tait pour cet obstacle', () => {
    const racine = new THREE.Group();
    const dalle = new THREE.Mesh(new THREE.PlaneGeometry(20, 20));
    const pos = dalle.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, toit(pos.getY(i)));
    dalle.name = NOM_DALLE;
    const boite = boiteObstacle(cheminee, { x: 0, y: 0, murM: 6, teinte: 0, opacite: 0.4, ombres: true });
    racine.add(dalle, boite);
    const filtres = new Map<string, unknown>();
    const map = {
      getLayer: (id: string) => (id === COUCHE_DEGAGEMENT || id === 'rp9-obs-label' ? {} : undefined),
      setFilter: (id: string, f: unknown) => filtres.set(id, f),
      getLayoutProperty: () => 'visible',
    };
    const carte = { map, boites: new Map([['c', boite]]) };
    const trait = () => boite.children.find((c) => c.name === 'degagement') as THREE.Line;
    selonLaVue(racine, carte.boites.values(), 60, carte);
    expect(trait().visible).toBe(true);
    boite.updateMatrixWorld(true);
    const p = trait().geometry.attributes.position as THREE.BufferAttribute;
    let largeur = 0;
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(trait().matrixWorld);
      expect(v.z - toit(v.y)).toBeCloseTo(0.03, 5);
      largeur = Math.max(largeur, Math.abs(v.x));
    }
    expect(largeur).toBeCloseTo(1, 5); // demi-largeur 0,5 + dégagement 0,5
    expect(JSON.stringify(filtres.get(COUCHE_DEGAGEMENT))).toContain('"c"');
    selonLaVue(racine, carte.boites.values(), 0, carte); // en Plan, la couche de la carte reprend
    expect(trait().visible).toBe(false);
    expect(filtres.get(COUCHE_DEGAGEMENT)).toBeNull();
  });
});
