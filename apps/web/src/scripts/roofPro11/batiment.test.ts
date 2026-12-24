// @vitest-environment jsdom
// CALX100/101/102 — le bâtiment vient du DOCUMENT (`buildings[]`, contrat CALX84), pas
// d'une constante : hauteur saisie + provenance, bandeau d'acrotère, lucarne qui perce le
// pan. Tout est testé HORS DOM et hors carte (les fonctions de `batiment.ts` sont pures).
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { creerLiberationDifferee } from './liberationDifferee'; // ACAL1347
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  HAUTEUR_DESSIN_M,
  ID_BATIMENT_SANS_ID,
  acrotereDuBatiment,
  anneauInterieur,
  appliquerPropositionOsm,
  appliquerSaisie,
  batimentDuPan,
  batimentPourId,
  construireAcrotere,
  construireLucarne,
  emettreBatiments,
  hauteurExtrusion,
  idBatimentDuPan,
  lireBatiments,
  lucarnesDuPan,
  mentionEtages,
  percerPanLucarnes,
  propositionOsm,
  serialiserBatiments,
  type Batiment,
  type BatimentOsmServeur,
} from './batiment';
import { createShadingUi } from './shadingUi';
import { createZones } from './zones';
import { montrerSelonToit } from './alignementRangees';
import { photoAtelierDepuisCtx } from './layoutHistory';
import { serializeLayout } from './prefill';
import { panDeTest, ctxDeBase, racineDepot, atelierPanneauBatiment } from './harnaisAtelier';
import { CLEARANCE_BY_TYPE } from './types';
import { FLOORS, FLOOR_HEIGHT_M } from './constants';
import { type Obstacle } from '../../lib/obstacles';
import { type Ctx } from './context';
import { type AreaRecord } from './types';
import { type LngLat } from '../../lib/roof';

// ───────────────────────────────────────────── l'échantillon de contrat committé (CALX132)
// La fixture n'est PAS écrite ici : elle est LUE dans l'échantillon de contrat committé
// (CALX106, `contract_samples/calepinage_empreinte_osm.json`) — le fichier que la moitié
// serveur affirme et que l'atelier lit (même patron que `electrique3d.test.ts`).


function contratEmpreinteOsm(): Record<string, { batiment: BatimentOsmServeur; message?: string }> {
  const chemin = join(
    racineDepot(), 'backend', 'django_core', 'apps', 'calepinage',
    'contract_samples', 'calepinage_empreinte_osm.json',
  );
  if (!existsSync(chemin)) {
    throw new Error(`Échantillon de contrat introuvable : ${chemin} — le contrat part EN PREMIER (PACT10).`);
  }
  return JSON.parse(readFileSync(chemin, 'utf8'));
}

const ECHANTILLON_OSM = contratEmpreinteOsm();

// ── Le fragment PARTAGÉ du contrat CALX84 (miroir EXACT de `EXEMPLE_BATIMENTS`,
// `backend/django_core/apps/calepinage/tests/test_calx84_batiments.py`) : un bâtiment dont
// la hauteur est SAISIE et tracée, un bâtiment dont personne n'a mesuré la hauteur.
const EXEMPLE_BATIMENTS: Batiment[] = [
  {
    id: 'bat-1',
    label: 'Villa (exemple)',
    hauteurM: 7.2,
    etages: 2,
    hauteurEtageM: 3.0,
    source: 'mesurée au télémètre sur site',
  },
  {
    id: 'bat-2',
    label: 'Garage (exemple)',
    hauteurM: null,
    etages: null,
    hauteurEtageM: null,
    source: null,
  },
];

function zone(id: string, opts: Partial<AreaRecord> = {}): AreaRecord {
  return panDeTest(id, { roofType: 'flat', pitchDeg: 0, ...opts });
}

function makeCtx(areas: AreaRecord[], batiments?: Batiment[]): Ctx {
  const active = areas[0];
  return { ...ctxDeBase(areas), activeArea: () => active, batiments } as unknown as Ctx;
}

/** Anneau ENU rectangulaire centré en (0, 0), largeur (E-O) × profondeur (N-S), en mètres. */
function ringENU(largeurM: number, profondeurM: number): [number, number][] {
  const hw = largeurM / 2;
  const hl = profondeurM / 2;
  return [
    [-hw, -hl],
    [hw, -hl],
    [hw, hl],
    [-hw, hl],
  ];
}

/** Aire (m²) RÉELLE d'un maillage : somme des aires de ses triangles. */
function aireMaillageM2(geo: THREE.BufferGeometry): number {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const idx = geo.index;
  const n = idx ? idx.count : pos.count;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  let total = 0;
  for (let i = 0; i < n; i += 3) {
    const i0 = idx ? idx.getX(i) : i;
    const i1 = idx ? idx.getX(i + 1) : i + 1;
    const i2 = idx ? idx.getX(i + 2) : i + 2;
    a.fromBufferAttribute(pos, i0);
    b.fromBufferAttribute(pos, i1);
    c.fromBufferAttribute(pos, i2);
    total += b.clone().sub(a).cross(c.clone().sub(a)).length() / 2;
  }
  return total;
}

// ═══════════════ CALX100 — la hauteur et sa provenance ═══════════════

describe('CALX100 — hauteurExtrusion : saisie, ou hauteur de dessin ANNONCÉE', () => {
  it('hauteur saisie 9 m avec sa provenance ⇒ la 3D extrude 9 m', () => {
    const lu = hauteurExtrusion({ id: 'b', hauteurM: 9, source: 'mesurée au télémètre' });
    expect(lu.hauteurM).toBe(9);
    expect(lu.origine).toBe('saisie');
    expect(lu.source).toBe('mesurée au télémètre');
    expect(lu.nonMesure).toEqual([]);
    expect(lu.mention).toContain('9,0 m');
    expect(lu.mention).toContain('mesurée au télémètre');
  });

  it('aucune saisie ⇒ hauteur de DESSIN (6 m, l’hypothèse d’aujourd’hui) et la mention le dit', () => {
    for (const bat of [null, undefined, { id: 'b' }, { id: 'b', hauteurM: null, source: null }]) {
      const lu = hauteurExtrusion(bat as Batiment | null);
      expect(lu.hauteurM).toBe(HAUTEUR_DESSIN_M);
      expect(lu.hauteurM).toBe(FLOORS * FLOOR_HEIGHT_M); // le repli historique, inchangé
      expect(lu.origine).toBe('dessin');
      expect(lu.source).toBeNull();
      expect(lu.mention).toContain('hypothèse');
      expect(lu.nonMesure).toEqual(['hauteur du bâtiment']);
    }
  });

  it('hauteur SANS provenance ⇒ pas engageable : hauteur de dessin, et le champ manquant est NOMMÉ', () => {
    const lu = hauteurExtrusion({ id: 'b', hauteurM: 9, source: '   ' });
    expect(lu.hauteurM).toBe(HAUTEUR_DESSIN_M);
    expect(lu.origine).toBe('dessin');
    expect(lu.nonMesure).toEqual(['provenance de la hauteur (source)']);
  });

  it('une hauteur nulle ou négative n’est pas une mesure — jamais 0 m extrudé', () => {
    expect(hauteurExtrusion({ id: 'b', hauteurM: 0, source: 'x' }).hauteurM).toBe(HAUTEUR_DESSIN_M);
    expect(hauteurExtrusion({ id: 'b', hauteurM: -3, source: 'x' }).hauteurM).toBe(HAUTEUR_DESSIN_M);
  });

  it('étages × hauteur d’étage = une information d’ÉCRAN, jamais la hauteur extrudée', () => {
    const bat: Batiment = { id: 'b', etages: 3, hauteurEtageM: 2.8, hauteurM: null, source: null };
    expect(mentionEtages(bat)).toContain('8,4 m');
    expect(hauteurExtrusion(bat).hauteurM).toBe(HAUTEUR_DESSIN_M); // AUCUNE déduction
    expect(mentionEtages({ id: 'b', etages: 3 })).toBeNull(); // un seul des deux ⇒ rien
  });
});

describe('CALX100 — le bâtiment d’un pan (CAL59 buildingId)', () => {
  it('un pan sans buildingId retombe sur la convention de document, pas sur rien', () => {
    expect(idBatimentDuPan(undefined)).toBe(ID_BATIMENT_SANS_ID);
    expect(idBatimentDuPan('   ')).toBe(ID_BATIMENT_SANS_ID);
    expect(idBatimentDuPan('bat-1')).toBe('bat-1');
  });

  it('retrouve le bâtiment que le pan désigne, et `null` quand il n’est pas décrit', () => {
    expect(batimentDuPan(EXEMPLE_BATIMENTS, 'bat-1')?.hauteurM).toBe(7.2);
    expect(batimentDuPan(EXEMPLE_BATIMENTS, 'bat-9')).toBeNull();
    expect(batimentDuPan(undefined, 'bat-1')).toBeNull();
  });
});

describe('CALX100 — saisie : un refus NOMME son champ, un vide EFFACE', () => {
  it('une hauteur sans provenance est REFUSÉE en nommant `source`, et rien n’est écrit', () => {
    const res = appliquerSaisie([], 'bat-1', { hauteurM: 9, source: '' });
    expect(res.refus).toHaveLength(1);
    expect(res.refus[0].champ).toBe('source');
    expect(res.batiments[0].hauteurM).toBeNull();
  });

  it('hauteur + provenance ⇒ écrite ; un champ vidé repart à `null`, jamais à 0', () => {
    const a = appliquerSaisie([], 'bat-1', { hauteurM: 9, source: 'lue sur le permis', hauteurEtageM: 2.9 });
    expect(a.refus).toEqual([]);
    expect(a.batiments[0]).toMatchObject({ id: 'bat-1', hauteurM: 9, source: 'lue sur le permis' });
    const b = appliquerSaisie(a.batiments, 'bat-1', { hauteurM: null, source: null, hauteurEtageM: null });
    expect(b.batiments[0].hauteurM).toBeNull();
    expect(b.batiments[0].hauteurEtageM).toBeNull();
    expect(hauteurExtrusion(b.batiments[0]).origine).toBe('dessin');
  });

  it('n’écrase pas les autres bâtiments et ne mute pas la liste reçue', () => {
    const avant = EXEMPLE_BATIMENTS.map((b) => ({ ...b }));
    const res = appliquerSaisie(avant, 'bat-2', { hauteurM: 3.4, source: 'déclarée par le client' });
    expect(res.batiments).toHaveLength(2);
    expect(res.batiments.find((b) => b.id === 'bat-1')?.hauteurM).toBe(7.2);
    expect(avant.find((b) => b.id === 'bat-2')?.hauteurM).toBeNull(); // l'entrée reçue est intacte
  });

  it('un bâtiment inconnu est AJOUTÉ (le pan décrit son bâtiment pour la première fois)', () => {
    const res = appliquerSaisie(EXEMPLE_BATIMENTS, 'bat-3', { hauteurAcrotereM: 1.1 });
    expect(res.batiments).toHaveLength(3);
    expect(res.batiments[2]).toMatchObject({ id: 'bat-3', hauteurAcrotereM: 1.1 });
  });
});

describe('CALX100 — le document : écriture, omission, réhydratation', () => {
  it('aucun bâtiment renseigné ⇒ AUCUNE clé `buildings` (document inchangé, byte pour byte)', () => {
    expect(emettreBatiments(undefined)).toEqual({});
    expect(emettreBatiments([])).toEqual({});
    expect(emettreBatiments([{ id: 'bat-1' }])).toEqual({}); // rien de renseigné = rien à dire
  });

  it('le fragment d’exemple CALX84 traverse écriture puis relecture sans perte', () => {
    const ecrit = serialiserBatiments(EXEMPLE_BATIMENTS);
    expect(ecrit).toHaveLength(2);
    expect(ecrit[0]).toMatchObject({
      id: 'bat-1',
      label: 'Villa (exemple)',
      hauteurM: 7.2,
      etages: 2,
      hauteurEtageM: 3.0,
      source: 'mesurée au télémètre sur site',
    });
    expect(ecrit[1]).toMatchObject({ id: 'bat-2', hauteurM: null, source: null });
    expect(lireBatiments({ buildings: ecrit })).toEqual(ecrit);
  });

  it('une hauteur SANS provenance ne s’écrit jamais dans le document (le contrat la refuserait)', () => {
    const ecrit = serialiserBatiments([{ id: 'bat-1', hauteurM: 9, source: null, etages: 1 }]);
    expect(ecrit[0].hauteurM).toBeNull();
    expect(ecrit[0].source).toBeNull();
  });

  it('un JSON douteux rend une liste vide plutôt que de casser l’ouverture', () => {
    expect(lireBatiments(null)).toEqual([]);
    expect(lireBatiments({ buildings: 'nope' })).toEqual([]);
    expect(lireBatiments({ buildings: [null, { id: '' }, 42] })).toEqual([]);
  });

  it('la hauteur SAISIE survit à serializeLayout puis à une réhydratation', () => {
    const saisie = appliquerSaisie([], 'bat-1', { hauteurM: 9, source: 'mesurée au télémètre' });
    const ctx = makeCtx([zone('z1', { buildingId: 'bat-1' })], saisie.batiments);
    const layout = serializeLayout(ctx);
    expect(layout.buildings).toHaveLength(1);
    expect(layout.buildings![0]).toMatchObject({ id: 'bat-1', hauteurM: 9, source: 'mesurée au télémètre' });
    // Réhydratation : la 3D re-extrude EXACTEMENT 9 m, pas l'hypothèse.
    const relus = lireBatiments(JSON.parse(JSON.stringify(layout)));
    expect(hauteurExtrusion(batimentDuPan(relus, 'bat-1')).hauteurM).toBe(9);
    expect(hauteurExtrusion(batimentDuPan(relus, 'bat-1')).origine).toBe('saisie');
  });

  it('sans bâtiment saisi, serializeLayout n’émet pas la clé (comportement d’aujourd’hui)', () => {
    const layout = serializeLayout(makeCtx([zone('z1')]));
    expect('buildings' in layout).toBe(false);
  });
});

// ═══════════════ CALX101 — le bandeau d'acrotère ═══════════════

describe('CALX101 — acrotère : un VOLUME quand il est SAISI, rien sinon', () => {
  it('aucune hauteur d’acrotère saisie ⇒ aucun volume (scène identique à aujourd’hui)', () => {
    expect(acrotereDuBatiment({ id: 'b' }, 0.5)).toBeNull();
    expect(acrotereDuBatiment({ id: 'b', hauteurAcrotereM: null }, 0.5)).toBeNull();
    expect(construireAcrotere(ringENU(10, 8), acrotereDuBatiment({ id: 'b' }, 0.5), 6, false)).toBeNull();
  });

  it('retrait d’acrotère non réglé (parapetM = 0) ⇒ aucun volume, même avec une hauteur saisie', () => {
    expect(acrotereDuBatiment({ id: 'b', hauteurAcrotereM: 1.1 }, 0)).toBeNull();
    expect(acrotereDuBatiment({ id: 'b', hauteurAcrotereM: 1.1 }, undefined)).toBeNull();
  });

  it('hauteur saisie + retrait réglé ⇒ un bandeau à cette hauteur, d’épaisseur = le retrait', () => {
    const v = acrotereDuBatiment({ id: 'b', hauteurAcrotereM: 1.1 }, 0.5)!;
    expect(v.hauteurM).toBe(1.1);
    expect(v.epaisseurM).toBe(0.5); // jamais une épaisseur inventée : le retrait CAL76
    expect(v.mention).toContain('1,1 m');
  });

  it('le maillage existe, est posé sur la dalle et PROJETTE une ombre', () => {
    const mesh = construireAcrotere(ringENU(10, 8), acrotereDuBatiment({ id: 'b', hauteurAcrotereM: 1.2 }, 0.5), 6.02, false)!;
    expect(mesh).toBeInstanceOf(THREE.Mesh);
    expect(mesh.castShadow).toBe(true);
    expect(mesh.position.z).toBeCloseTo(6.02, 6);
    const bbox = new THREE.Box3().setFromObject(mesh);
    expect(bbox.max.z - bbox.min.z).toBeCloseTo(1.2, 5); // le relevé SAISI, rien d'autre
  });

  it('anneauInterieur : un rentrant plus épais que le tracé ne tient pas ⇒ aucun bandeau', () => {
    expect(anneauInterieur(ringENU(10, 8), 0.5)).toHaveLength(4);
    expect(anneauInterieur(ringENU(1, 1), 3)).toBeNull(); // le tracé est plus étroit que l'acrotère
    expect(anneauInterieur([[0, 0], [1, 0]], 0.5)).toBeNull(); // moins de trois sommets
    expect(construireAcrotere(ringENU(1, 1), { hauteurM: 1, epaisseurM: 3, mention: '' }, 0, false)).toBeNull();
  });

  it('le rentrant est bien À L’INTÉRIEUR : l’anneau interne est plus petit du retrait, de chaque côté', () => {
    const interieur = anneauInterieur(ringENU(10, 8), 0.5)!;
    const xs = interieur.map(([x]) => x);
    const ys = interieur.map(([, y]) => y);
    expect(Math.max(...xs)).toBeCloseTo(4.5, 6); // 5 − 0,5
    expect(Math.max(...ys)).toBeCloseTo(3.5, 6); // 4 − 0,5
  });
});

// ═══════════════ CALX102 — la lucarne perce le pan ═══════════════

function chienAssis(over: Partial<Obstacle> = {}): Obstacle {
  return {
    id: 'obs-1',
    centerLng: 0,
    centerLat: 0,
    lengthM: 2, // nord-sud
    widthM: 3, // est-ouest
    type: 'chien_assis',
    heightM: 1.5,
    ...over,
  };
}

const ORIGINE: LngLat = [0, 0];

describe('CALX102 — lucarne : lue seulement quand sa hauteur est SAISIE', () => {
  it('sans hauteur saisie, aucun chien-assis n’est une lucarne (boîte d’aujourd’hui)', () => {
    expect(lucarnesDuPan([chienAssis({ heightM: undefined })], ORIGINE)).toEqual([]);
    expect(lucarnesDuPan([chienAssis({ type: 'cheminee' })], ORIGINE)).toEqual([]);
    expect(lucarnesDuPan(undefined, ORIGINE)).toEqual([]);
  });

  it('avec hauteur saisie : la pente est DÉRIVÉE de deux valeurs saisies, et dite', () => {
    const [l] = lucarnesDuPan([chienAssis()], ORIGINE);
    expect(l.hauteurM).toBe(1.5);
    // Faîtage sur le grand côté (3 m E-O) ⇒ pente depuis le demi-PETIT côté (1 m).
    expect(l.penteDeg).toBeCloseTo((Math.atan2(1.5, 1) * 180) / Math.PI, 6);
    expect(l.provenancePente).toContain('dérivée');
    expect(l.provenancePente).toContain('aucune pente forfaitaire');
  });
});

describe('CALX102 — le pan percé, et rien d’autre', () => {
  const ring = ringENU(20, 16);

  it('le maillage du pan perd EXACTEMENT l’emprise de la lucarne', () => {
    const lucarnes = lucarnesDuPan([chienAssis()], ORIGINE);
    const sans = new THREE.ShapeGeometry(percerPanLucarnes(ring, []).shape);
    const avec = new THREE.ShapeGeometry(percerPanLucarnes(ring, lucarnes).shape);
    const emprise = 2 * 3; // lengthM × widthM, SAISIS
    expect(aireMaillageM2(sans)).toBeCloseTo(20 * 16, 4);
    expect(aireMaillageM2(sans) - aireMaillageM2(avec)).toBeCloseTo(emprise, 4);
  });

  it('le percement se compte et se dit', () => {
    const p = percerPanLucarnes(ring, lucarnesDuPan([chienAssis()], ORIGINE));
    expect(p.percees).toEqual(['obs-1']);
    expect(p.aireRetireeM2).toBeCloseTo(6, 6);
    expect(p.shape.holes).toHaveLength(1);
    expect(p.nonPercees).toEqual([]);
  });

  it('une emprise qui mord la rive n’est PAS percée, et le motif est nommé', () => {
    const petit = ringENU(2, 2); // la lucarne 3 × 2 dépasse
    const p = percerPanLucarnes(petit, lucarnesDuPan([chienAssis()], ORIGINE));
    expect(p.percees).toEqual([]);
    expect(p.shape.holes).toHaveLength(0);
    expect(p.nonPercees[0].motif).toContain('hors du tracé');
  });

  it('sans lucarne, la forme du pan est celle d’aujourd’hui (aucun trou)', () => {
    const p = percerPanLucarnes(ring, []);
    expect(p.shape.holes).toHaveLength(0);
    expect(p.aireRetireeM2).toBe(0);
  });

  it('le percement est VISUEL : ni les obstacles ni le dégagement par type ne bougent', () => {
    const obstacles = [chienAssis()];
    const avant = JSON.parse(JSON.stringify(obstacles));
    const degagementAvant = CLEARANCE_BY_TYPE.chien_assis;
    percerPanLucarnes(ring, lucarnesDuPan(obstacles, ORIGINE));
    expect(obstacles).toEqual(avant); // l'entrée de l'optimiseur est intacte
    expect(CLEARANCE_BY_TYPE.chien_assis).toBe(degagementAvant); // jamais un second retrait
  });
});

describe('CALX102 — le volume à deux versants', () => {
  it('monte exactement à la hauteur SAISIE, est posé sur le pan et porte une ombre', () => {
    const [l] = lucarnesDuPan([chienAssis()], ORIGINE);
    const mesh = construireLucarne(l, 6.02, false)!;
    expect(mesh).toBeInstanceOf(THREE.Mesh);
    expect(mesh.castShadow).toBe(true);
    expect(mesh.position.z).toBeCloseTo(6.02, 6);
    const bbox = new THREE.Box3().setFromObject(mesh);
    expect(bbox.max.z - bbox.min.z).toBeCloseTo(1.5, 5);
    expect(bbox.max.x - bbox.min.x).toBeCloseTo(3, 4); // largeur SAISIE
    expect(bbox.max.y - bbox.min.y).toBeCloseTo(2, 4); // longueur SAISIE
  });

  it('le faîtage suit le GRAND côté saisi, dans les deux orientations', () => {
    const [eo] = lucarnesDuPan([chienAssis({ widthM: 4, lengthM: 2 })], ORIGINE);
    const [ns] = lucarnesDuPan([chienAssis({ widthM: 2, lengthM: 4 })], ORIGINE);
    // Le demi-petit côté vaut 1 m dans les deux cas ⇒ même pente dérivée.
    expect(eo.penteDeg).toBeCloseTo(ns.penteDeg, 6);
    const meshEO = construireLucarne(eo, 0, false)!;
    const posEO = meshEO.geometry.attributes.position as THREE.BufferAttribute;
    // Faîtage est-ouest : tous les sommets HAUTS sont à y = 0 (l'axe du grand côté).
    for (let i = 0; i < posEO.count; i++) {
      if (posEO.getZ(i) > 0) expect(Math.abs(posEO.getY(i))).toBeLessThan(1e-9);
    }
    const meshNS = construireLucarne(ns, 0, false)!;
    const posNS = meshNS.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < posNS.count; i++) {
      if (posNS.getZ(i) > 0) expect(Math.abs(posNS.getX(i))).toBeLessThan(1e-9);
    }
  });

  it('le volume est posé au CENTRE saisi de la lucarne, pas à l’origine de la scène', () => {
    const lucarnes = lucarnesDuPan([chienAssis()], ORIGINE, 12, -7);
    const bbox = new THREE.Box3().setFromObject(construireLucarne(lucarnes[0], 0, false)!);
    expect((bbox.max.x + bbox.min.x) / 2).toBeCloseTo(12, 4);
    expect((bbox.max.y + bbox.min.y) / 2).toBeCloseTo(-7, 4);
  });
});

describe('CALX132 — la PROPOSITION OSM, jamais appliquée d’office', () => {
  it('un bâtiment avec hauteur ET niveaux propose les deux, source = le tag EXACT', () => {
    const p = propositionOsm(ECHANTILLON_OSM.exemple.batiment)!;
    expect(p).not.toBeNull();
    expect(p.hauteurM).toBe(7.5);
    expect(p.etages).toBe(2);
    expect(p.source).toBe('osm:height'); // `provenance.height_m` du contrat, repris tel quel
    expect(p.osmWayId).toBe(123456);
    expect(p.mention).toContain('OpenStreetMap');
    expect(p.mention).toContain('à confirmer');
    expect(p.mention).toContain('7,5');
    expect(p.motifs).toEqual([]); // rien ne manque : les deux tags sont présents
  });

  it('un bâtiment SANS tag (`exemple_batiment_sans_tag` du contrat) n’affiche AUCUNE proposition', () => {
    expect(propositionOsm(ECHANTILLON_OSM.exemple_batiment_sans_tag.batiment)).toBeNull();
  });

  it('aucun bâtiment trouvé (`exemple_vide` du contrat) n’affiche AUCUNE proposition', () => {
    expect(propositionOsm(ECHANTILLON_OSM.exemple_vide.batiment)).toBeNull();
  });

  it('bâtiment absent/indéfini : aucune proposition', () => {
    expect(propositionOsm(null)).toBeNull();
    expect(propositionOsm(undefined)).toBeNull();
  });

  it('DEUX NIVEAUX SEULS NE FABRIQUENT AUCUNE HAUTEUR (zéro conversion)', () => {
    // Dérivé du contrat committé (mêmes tags OSM), `height_m` simplement absent — le
    // contrat n'expose pas cet état partiel, cette fixture ne réécrit QUE ce qui manque,
    // avec le motif que le serveur écrirait dans ce cas (repris de `exemple_batiment_sans_tag`).
    const base = ECHANTILLON_OSM.exemple.batiment;
    const niveauxSeuls: BatimentOsmServeur = {
      ...base,
      height_m: null,
      source: null,
      provenance: { levels: base.provenance!.levels },
      non_renseignes: { height_m: ECHANTILLON_OSM.exemple_batiment_sans_tag.batiment.non_renseignes!.height_m },
    };
    const p = propositionOsm(niveauxSeuls)!;
    expect(p).not.toBeNull();
    expect(p.hauteurM).toBeUndefined(); // AUCUNE hauteur n'est déduite des niveaux
    expect(p.etages).toBe(2);
    expect(p.source).toBe('osm:building:levels');
    expect(p.mention).toContain('aucune hauteur connue');
    expect(p.motifs).toEqual([ECHANTILLON_OSM.exemple_batiment_sans_tag.batiment.non_renseignes!.height_m]);
  });

  it('calculer une proposition n’écrit RIEN : le document reste ce qu’il était avant', () => {
    const avant: Batiment[] = [{ id: 'bat-osm', hauteurM: null, source: null }];
    propositionOsm(ECHANTILLON_OSM.exemple.batiment); // calcul SEUL, jamais passé à appliquerSaisie
    expect(batimentPourId(avant, 'bat-osm')?.hauteurM).toBeNull(); // rien n'a bougé
  });

  it('une proposition ACCEPTÉE s’écrit par le même chemin que toute saisie humaine, avec la provenance du serveur', () => {
    const p = propositionOsm(ECHANTILLON_OSM.exemple.batiment)!;
    const res = appliquerPropositionOsm([], 'bat-osm', p);
    expect(res.refus).toEqual([]);
    const b = batimentPourId(res.batiments, 'bat-osm')!;
    expect(b.hauteurM).toBe(7.5);
    expect(b.etages).toBe(2);
    expect(b.source).toBe('osm:height');
  });

  it('accepter une proposition « niveaux seuls » n’écrit NI n’efface une hauteur déjà SAISIE', () => {
    const existant: Batiment[] = [
      { id: 'bat-osm', hauteurM: 6.4, source: 'mesurée au télémètre sur site', etages: null },
    ];
    const p = propositionOsm({
      ...ECHANTILLON_OSM.exemple.batiment,
      height_m: null,
      source: null,
      provenance: { levels: ECHANTILLON_OSM.exemple.batiment.provenance!.levels },
    })!;
    expect(p.hauteurM).toBeUndefined();
    const res = appliquerPropositionOsm(existant, 'bat-osm', p);
    const b = batimentPourId(res.batiments, 'bat-osm')!;
    expect(b.hauteurM).toBe(6.4); // la hauteur SAISIE avant n'est pas écrasée
    expect(b.source).toBe('mesurée au télémètre sur site');
    expect(b.etages).toBe(2); // seuls les niveaux, proposés, sont entrés
  });
});

// ACAL1347 — la purge d'une scène ne libère rien AVANT le rendu de la suivante (sinon
// three détruit puis recompile les mêmes programmes GPU à chaque image du glissé).

function journalDeLiberation() {
  const liberes: string[] = [];
  return { liberes, liberation: creerLiberationDifferee((o) => { liberes.push(o.name); }) };
}
const objetAnime = (name: string, ...enfants: THREE.Object3D[]) => {
  const o = new THREE.Group(); o.name = name; enfants.forEach((e) => o.add(e)); return o;
};

describe('creerLiberationDifferee (ACAL1347)', () => {
  it('rien n’est libéré à la purge ; tout l’est, enfants compris, après le rendu suivant', () => {
    const { liberes, liberation } = journalDeLiberation();
    liberation.rotation();
    liberation.differer(objetAnime('toit', objetAnime('arete')));
    expect(liberes).toEqual([]);
    liberation.apresRendu();
    expect(liberes).toEqual(['toit', 'arete']);
    liberation.apresRendu();
    expect(liberes).toEqual(['toit', 'arete']);
  });

  it('deux purges sans rendu : la plus ancienne part à la seconde, la file reste bornée', () => {
    const { liberes, liberation } = journalDeLiberation();
    liberation.rotation(); liberation.differer(objetAnime('a'));
    liberation.rotation(); liberation.differer(objetAnime('b'));
    expect(liberes).toEqual([]);
    liberation.rotation(); liberation.differer(objetAnime('c'));
    expect(liberes).toEqual(['a']);
    liberation.apresRendu();
    expect(liberes).toEqual(['a', 'b', 'c']);
  });
});

// BAT-HAUTEURS — les champs du panneau « Bâtiment », joués comme à l'écran (saisie puis `change`).
describe('BAT-HAUTEURS — une saisie ne vide ni son champ ni celui d’à côté', () => {
  function monter() {
    document.body.innerHTML =
      '<div id="rp9-shade-batiment"><input id="rp9-shade-height" type="text"><p id="rp9-shade-height-note"></p></div>';
    const { ctx, map } = atelierPanneauBatiment('Toit');
    const ui = createShadingUi(ctx, { map, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {} });
    return { ctx, ui };
  }
  const champ = (id: string) => document.getElementById(id) as HTMLInputElement;
  const saisir = (id: string, v: string) => {
    champ(id).value = v;
    champ(id).dispatchEvent(new Event('change'));
  };

  it.each([
    ['étage puis acrotère', ['rp11-bat-hauteur-etage', 'rp11-bat-acrotere']],
    ['acrotère puis étage', ['rp11-bat-acrotere', 'rp11-bat-hauteur-etage']],
  ])('%s : les deux restent dans leurs champs et dans le document', (_nom, ordre) => {
    const { ctx, ui } = monter();
    const valeurs: Record<string, string> = { 'rp11-bat-hauteur-etage': '2,8', 'rp11-bat-acrotere': '0.5' };
    for (const id of ordre) saisir(id, valeurs[id]);
    ui.syncHeightUi();
    expect(champ('rp11-bat-hauteur-etage').value).toBe('2,8');
    expect(champ('rp11-bat-acrotere').value).toBe('0,5');
    expect(emettreBatiments(ctx.batiments).buildings).toMatchObject([{ hauteurEtageM: 2.8, hauteurAcrotereM: 0.5 }]);
  });

  it('hauteur du bâtiment sans provenance : elle reste dans son champ, la phrase est dessous, puis elle s’écrit', () => {
    const { ctx, ui } = monter();
    saisir('rp9-shade-height', '6,5');
    ui.syncHeightUi();
    expect(champ('rp9-shade-height').value).toBe('6,5');
    expect(document.getElementById('rp9-shade-height-note')?.textContent).toContain('Provenance de la hauteur');
    saisir('rp11-bat-source', 'mesurée au télémètre');
    expect(champ('rp9-shade-height').value).toBe('6,5');
    expect(emettreBatiments(ctx.batiments).buildings).toMatchObject([{ hauteurM: 6.5, source: 'mesurée au télémètre' }]);
    expect(document.getElementById('rp9-shade-height-note')?.textContent).toContain('Hauteur saisie');
  });

  it('W1 — provenance sans hauteur : le champ le DIT sous lui au lieu de l’oublier en silence', () => {
    const { ctx, ui } = monter();
    const dessous = () => champ('rp11-bat-source').closest('label')!.nextElementSibling?.textContent;
    saisir('rp11-bat-source', 'relevé sur place');
    ui.syncHeightUi();
    expect(dessous()).toBe('Saisissez la hauteur pour garder sa provenance.');
    saisir('rp9-shade-height', '6,5');
    ui.syncHeightUi();
    expect(dessous()).toBe('');
    expect(emettreBatiments(ctx.batiments).buildings).toMatchObject([{ hauteurM: 6.5, source: 'relevé sur place' }]);
  });
});

// E110-9 — « l'acrotère d'un toit plat est effacé par un geste voisin » : je règle le relevé, je fais le geste, il est toujours là.
describe('E110-9 — le relevé d’acrotère tient après un geste voisin', () => {
  const champ = (id: string) => document.getElementById(id) as HTMLInputElement;
  const saisir = (id: string, v: string) => {
    champ(id).value = v;
    champ(id).dispatchEvent(new Event('change'));
  };
  function monter(relevé: string) {
    document.body.innerHTML =
      '<label>Retrait d’acrotère (m) <input id="rp9-setback-parapet" value="0.6"></label>' +
      '<div id="rp9-shade-batiment"><input id="rp9-shade-height" type="text"><p id="rp9-shade-height-note"></p></div>';
    const { ctx, map } = atelierPanneauBatiment('Toit');
    const ui = createShadingUi(ctx, { map, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {} });
    saisir('rp11-bat-acrotere', relevé);
    champ('rp11-bat-acrotere').blur();
    ui.syncHeightUi();
    return { ctx, ui, pan: ctx.activeArea() as unknown as { buildingId: string | null } };
  }
  const releve = (ctx: Ctx, id = ID_BATIMENT_SANS_ID) => batimentPourId(ctx.batiments, id)?.hauteurAcrotereM;

  it.each([
    ['rp11-bat-hauteur-etage', '2,8'],
    ['rp11-bat-etages', '3'],
    ['rp11-bat-source', 'mesurée au télémètre'],
    ['rp9-shade-height', '6,5'],
  ])('0,25 m reste 0,25 m après une saisie dans %s', (id, v) => {
    const { ctx } = monter('0,25');
    saisir(id, v);
    expect(releve(ctx)).toBe(0.25);
    expect(champ('rp11-bat-acrotere').value).toBe('0,25');
  });

  it('un relevé de 4 cm n’est pas effacé par une saisie voisine', () => {
    const { ctx } = monter('0,04');
    saisir('rp11-bat-etages', '2');
    expect(releve(ctx)).toBe(0.04);
    expect(champ('rp11-bat-acrotere').value).toBe('0,04');
  });

  it('une hauteur tapée à deux décimales n’est pas arrondie par la saisie voisine', () => {
    const { ctx } = monter('0,5');
    saisir('rp11-bat-source', 'mesurée au télémètre');
    saisir('rp9-shade-height', '6,25');
    saisir('rp11-bat-etages', '2');
    expect(batimentPourId(ctx.batiments, ID_BATIMENT_SANS_ID)?.hauteurM).toBe(6.25);
  });

  it('plat, pente, plat : le relevé et le retrait au pourtour restent', () => {
    const { ctx, ui } = monter('0,5');
    montrerSelonToit('pitched');
    saisir('rp11-bat-etages', '2');
    ui.syncHeightUi();
    montrerSelonToit('flat');
    expect(releve(ctx)).toBe(0.5);
    expect(champ('rp11-bat-acrotere').value).toBe('0,5');
    expect(champ('rp9-setback-parapet').value).toBe('0.6');
  });

  it('pan actif changé, puis retour : chaque bâtiment garde son relevé (second pan compris)', () => {
    const { ctx, ui, pan } = monter('0,5');
    pan.buildingId = 'annexe';
    ui.recomputeHorizon(); // ce que `loadArea` appelle au changement de pan
    saisir('rp11-bat-acrotere', '0,3');
    champ('rp11-bat-acrotere').blur();
    pan.buildingId = null;
    ui.recomputeHorizon();
    saisir('rp11-bat-etages', '2');
    expect(releve(ctx)).toBe(0.5);
    expect(releve(ctx, 'annexe')).toBe(0.3);
  });

  it('le pan passe sur un autre bâtiment (champ « bâtiment » de la liste) : la saisie suivante n’efface pas le relevé', () => {
    const { ctx, pan } = monter('');
    ctx.batiments = [{ id: 'annexe', hauteurAcrotereM: 0.4 }];
    pan.buildingId = 'annexe'; // `setAreaBuilding` ne relit pas le panneau
    saisir('rp11-bat-etages', '2');
    expect(releve(ctx, 'annexe')).toBe(0.4);
    expect(champ('rp11-bat-acrotere').value).toBe('0,4');
  });

  it('BATIMENT-AFFICHE — pan rattaché à un autre bâtiment : le panneau montre aussitôt les valeurs de CE bâtiment', () => {
    const { ctx, ui } = monter('0,5');
    ctx.batiments = [...ctx.batiments, { id: 'annexe', hauteurAcrotereM: 0.4 }];
    const rien = () => {};
    Object.assign(ctx, { dom: {} }); // la liste des pans n'est pas montée ici
    const zones = createZones(ctx, { redrawTrace: rien, redrawObstacles: rien, recalc: rien, setStatus: rien, relireBatiment: () => ui.syncHeightUi() });
    zones.setAreaBuilding('z1', 'annexe');
    expect(champ('rp11-bat-acrotere').value).toBe('0,4');
    zones.setAreaBuilding('z1', '');
    expect(champ('rp11-bat-acrotere').value).toBe('0,5');
    const entree = readFileSync(join(racineDepot(), 'apps/web/src/scripts/roof-tool-pro11.ts'), 'utf8');
    expect(entree).toContain('relireBatiment: () => shadingUi.syncHeightUi()');
  });

  it('hauteur refusée faute de provenance : une saisie voisine ne la vide pas', () => {
    const { ctx } = monter('0,5');
    saisir('rp9-shade-height', '6,5');
    champ('rp9-shade-height').blur();
    saisir('rp11-bat-etages', '2');
    expect(champ('rp9-shade-height').value).toBe('6,5');
    expect(releve(ctx)).toBe(0.5);
  });

  it('Annuler / Rétablir d’un autre geste : la photo d’atelier ne porte pas les bâtiments, rien ne peut les rendre vides', () => {
    const { ctx } = monter('0,5');
    expect(photoAtelierDepuisCtx(ctx)).not.toHaveProperty('batiments');
    expect(releve(ctx)).toBe(0.5);
  });
});

// W3a — la phrase dit la valeur SAISIE (2 décimales utiles), et un total qui tombe juste avec elle.
describe('W3a — la phrase des étages ne ré-arrondit pas la saisie', () => {
  it('3 étages de 6,25 m = 18,75 m ; la hauteur saisie 6,25 m se dit « 6,25 »', () => {
    expect(mentionEtages({ etages: 3, hauteurEtageM: 6.25 } as never)).toContain('3 étage(s) × 6,25 m = 18,75 m');
    expect(hauteurExtrusion({ hauteurM: 6.25, source: 'relevé' } as never).mention).toBe('Hauteur saisie : 6,25 m (relevé).');
  });
});
