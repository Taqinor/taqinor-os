/* ============================================================================
   CALX3 — l'entrée du moteur composée depuis la scène, et son chemin retour.
   ----------------------------------------------------------------------------
   Ce que ces tests tiennent :
     * un tracé fermé à deux zones produit un document que la porte moteur
       accepte — chaque section déclarée présente, au type déclaré ;
     * un tracé vide produit `null`, jamais un document creux ;
     * les huit actions de raccourci existent et sont des fonctions ;
     * `calquesDisponibles()` ne rend que du vocabulaire de calque d'atelier ;
     * les neuf clés d'API déjà exposées par le constructeur sont toujours là.
   ========================================================================== */
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { gardeApi, gardeRaccourcis, RACCOURCIS_DE_LECTURE, ZONES_D_ECRITURE } from './lectureSeule';
import { fakeMaps, loadTool, setBill, setupDom, traceRoof } from '../../../tests/estimatorRuntimePro11.harnais';
import { createRoofTypeSelect } from '../../lib/roofTypeSelect';
import type { RoofToolApi } from './types';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

/** Un fichier voisin de ce test — sous jsdom, `new URL(…, import.meta.url)` ne rend pas un `file:`. */
const voisin = (relatif: string) => resolve(dirname(fileURLToPath(import.meta.url)), relatif);

import {
  composerEntreeMoteur,
  centresDepuisPlan,
  versRepereDuPack,
  rangeesDuResultat,
  calquesDisponibles,
  construireRaccourcis,
  ACTIONS_RACCOURCIS,
  axeRangeeImpose,
  versRepereRangee,
  versEstNord,
  SCHEMA_VERSION_MOTEUR,
  typeObstacleMoteur,
  type SceneMoteur,
  type DocumentMoteur,
} from './entreeMoteur';
import { resnapEnMasse, modulesAnnoncesParLePlan, phrasePlanApplique, creerBandeauDuPlan } from './layoutResnap';
import { ORDRE_RENDU_CALQUES, MAPLIBRE_LAYERS_PAR_CALQUE } from './mapDraw';
import { OBSTACLE_TYPES } from './types';
import { type LngLat } from '../../lib/roof';

// ── Le CONTRÔLE DE FORME de la porte moteur ────────────────────────────────
// Les neuf sections que `POST /calepinage/moteur/calculer/` déclare accepter,
// avec le type de chacune. Un document qui passe ici est un document que la
// porte sait lire ; il n'est pas question ici de ce que le moteur en fera.
function refusDeLaPorte(doc: unknown): string[] {
  const refus: string[] = [];
  if (!doc || typeof doc !== 'object') return ['le corps n’est pas un objet'];
  const d = doc as Record<string, unknown>;
  if (!Number.isInteger(d.schema_version)) refus.push('schema_version');
  if (typeof d.repere !== 'string') refus.push('repere');
  const listeDePoints = (v: unknown) =>
    Array.isArray(v) && v.every((p) => Array.isArray(p) && p.every((n) => typeof n === 'number' && Number.isFinite(n)));
  if (!listeDePoints(d.contour)) refus.push('contour');
  const listeDObjets = (v: unknown) =>
    Array.isArray(v) && v.every((o) => !!o && typeof o === 'object' && !Array.isArray(o));
  if (!listeDObjets(d.surfaces)) refus.push('surfaces');
  if (!listeDObjets(d.kits)) refus.push('kits');
  if (!d.parametres || typeof d.parametres !== 'object' || Array.isArray(d.parametres)) refus.push('parametres');
  if (!listeDObjets(d.obstacles)) refus.push('obstacles');
  if (!listeDObjets(d.zones)) refus.push('zones');
  if (!Array.isArray(d.engagements)) refus.push('engagements');
  return refus;
}

// ── Une scène d'essai : un carré d'environ 12 m de côté près de Casablanca ──
const CARRE: LngLat[] = [
  [-7.6, 33.55],
  [-7.59987, 33.55],
  [-7.59987, 33.55011],
  [-7.6, 33.55011],
];

const KIT = {
  code: 'ATELIER-720',
  libelle: 'Module de l’atelier',
  moduleLongM: 2.384,
  moduleCourtM: 1.303,
  puissanceModuleWc: 720,
  inclinaisonDeg: 13,
  orientation: 'PORTRAIT' as const,
  modulesParTable: 1,
};

function scene(overrides: Partial<SceneMoteur> = {}): SceneMoteur {
  return {
    repere: 'CAL-ESSAI',
    pans: [
      {
        id: 'PAN-A',
        label: 'Pan A',
        vertices: CARRE,
        obstacles: [
          {
            id: 'obs-1',
            centerLng: -7.59995,
            centerLat: 33.55005,
            lengthM: 1.2,
            widthM: 0.8,
            type: 'cheminee',
            heightM: 1.5,
          },
        ],
        pitchDeg: 0,
        facingAzimuthDeg: 180,
        neededPanels: 18,
        neededAuto: false,
      },
    ],
    zonesExclusion: [
      {
        id: 'zone-interdite',
        nature: 'INTERDITE',
        vertices: [
          [-7.59998, 33.55002],
          [-7.59996, 33.55002],
          [-7.59996, 33.55004],
          [-7.59998, 33.55004],
        ],
        setbackM: 0.4,
        heightM: 0.9,
      },
      {
        id: 'zone-preferee',
        nature: 'PREFEREE',
        vertices: [
          [-7.59992, 33.55006],
          [-7.5999, 33.55006],
          [-7.5999, 33.55008],
          [-7.59992, 33.55008],
        ],
        setbackM: 0,
      },
    ],
    retraits: { lateralM: 0.5, extremityM: 0.5, parapetM: 0.5, jointM: 0 },
    kit: KIT,
    ...overrides,
  };
}

describe('CALX3 — composerEntreeMoteur', () => {
  it('un tracé fermé à deux zones produit un document que la porte accepte', () => {
    const doc = composerEntreeMoteur(scene()) as DocumentMoteur;
    expect(doc).not.toBeNull();
    expect(refusDeLaPorte(doc)).toEqual([]);

    expect(doc.schema_version).toBe(SCHEMA_VERSION_MOTEUR);
    expect(doc.repere).toBe('CAL-ESSAI');
    expect(doc.surfaces).toHaveLength(1);
    expect(doc.surfaces[0].repere).toBe('PAN-A');
    expect(doc.surfaces[0].type).toBe('polygone');
    expect(doc.surfaces[0].contour).toHaveLength(4);
    expect(doc.zones.map((z) => z.repere)).toEqual(['zone-interdite', 'zone-preferee']);
    expect(doc.zones[0].nature).toBe('INTERDITE');
    expect(doc.zones[0].sommets).toHaveLength(4);
    expect(doc.obstacles).toHaveLength(1);
    expect(doc.kits).toHaveLength(1);
    expect(doc.parametres.kits).toEqual([KIT.code]);
    // L'axe est le MÊME sur la surface et dans les paramètres : le moteur
    // refuse un document où les deux divergent.
    expect(doc.surfaces[0].axe_rangee).toBe(doc.parametres.axe_rangee);
  });

  it('les quatre retraits saisis sortent sur les quatre rives du moteur', () => {
    const doc = composerEntreeMoteur(
      scene({ retraits: { lateralM: 0.35, extremityM: 0.6, parapetM: 0.2, jointM: 0.05 } }),
    ) as DocumentMoteur;
    expect(doc.parametres.rives).toEqual({
      laterale_m: 0.35,
      extremite_m: 0.6,
      acrotere_m: 0.2,
      joint_m: 0.05,
    });
  });

  it('une hauteur d’obstacle non renseignée sort à null, jamais à zéro', () => {
    const s = scene();
    const sansHauteur: SceneMoteur = {
      ...s,
      pans: [{ ...s.pans[0], obstacles: [{ ...s.pans[0].obstacles![0], heightM: undefined }] }],
    };
    const doc = composerEntreeMoteur(sansHauteur) as DocumentMoteur;
    expect(doc.obstacles[0].hauteur_m).toBeNull();
    expect(doc.obstacles[0].degagement_m).toBeGreaterThan(0);
  });

  it('un engagement n’existe que là où la cible a été saisie', () => {
    const s = scene();
    const auto: SceneMoteur = { ...s, pans: [{ ...s.pans[0], neededAuto: true }] };
    expect((composerEntreeMoteur(s) as DocumentMoteur).engagements).toEqual([['PAN-A', 18]]);
    expect((composerEntreeMoteur(auto) as DocumentMoteur).engagements).toEqual([]);
  });

  // Lot 11 (rejeu R1a) — « Remplir automatiquement » sur un toit à 2 pans ⇒ HTTP 409 : le serveur
  // (moteur_io.affectations_du_document) exige `affectations` dès 2 surfaces, même sans obstacle.
  it('plusieurs pans : chaque surface déclare ses obstacles (`affectations`), chaque obstacle une seule fois', () => {
    const s = scene();
    const panB = { id: 'PAN-B', label: 'Pan B', vertices: CARRE.map(([lng, lat]) => [lng, lat + 0.0002] as LngLat), pitchDeg: 0, facingAzimuthDeg: 180 };
    const deuxPans = composerEntreeMoteur({ ...s, pans: [s.pans[0], panB] }) as DocumentMoteur;
    expect(deuxPans.surfaces.map((x) => x.repere)).toEqual(['PAN-A', 'PAN-B']);
    expect(deuxPans.affectations).toEqual({ 'PAN-A': ['obs-1'], 'PAN-B': [] });
    const affectes = Object.values(deuxPans.affectations).flat();
    expect(affectes.sort()).toEqual(deuxPans.obstacles.map((o) => o.repere).sort());
    // sans aucun obstacle : la clé est là quand même, une liste vide par pan
    const nus = composerEntreeMoteur({ ...s, pans: [{ ...s.pans[0], obstacles: [] }, panB] }) as DocumentMoteur;
    expect(nus.affectations).toEqual({ 'PAN-A': [], 'PAN-B': [] });
    // un obstacle sans id prend le repère composé par le document, et lui seul
    const sansId = composerEntreeMoteur({ ...s, pans: [s.pans[0], { ...panB, obstacles: [{ ...s.pans[0].obstacles![0], id: '', centerLat: 33.55025 }] }] }) as DocumentMoteur;
    expect(sansId.affectations['PAN-B']).toEqual(['PAN-B-OBS1']);
    expect(sansId.obstacles.map((o) => o.repere)).toEqual(['obs-1', 'PAN-B-OBS1']);
  });

  it('un tracé vide produit null', () => {
    expect(composerEntreeMoteur(scene({ pans: [] }))).toBeNull();
    expect(
      composerEntreeMoteur(
        scene({ pans: [{ id: 'PAN-A', vertices: [CARRE[0], CARRE[1]], pitchDeg: 0, facingAzimuthDeg: 180 }] }),
      ),
    ).toBeNull();
  });
});

describe('CALX3 — repère des rangées', () => {
  it('l’axe est dérivé du kit et de la visée, jamais saisi', () => {
    expect(axeRangeeImpose(2, 180)).toBe('NORD_SUD');
    expect(axeRangeeImpose(1, 180)).toBe('EST_OUEST');
    expect(axeRangeeImpose(1, 90)).toBe('NORD_SUD');
  });

  it('la conversion (est, nord) → (x, y) est réversible sur les deux axes', () => {
    for (const axe of ['NORD_SUD', 'EST_OUEST'] as const) {
      const [x, y] = versRepereRangee(3, -7, axe);
      expect(versEstNord(x, y, axe)).toEqual([3, -7]);
    }
  });
});

describe('CALX3 — centresDepuisPlan (le retour du plan)', () => {
  const resultat = {
    plan: {
      rangees: [
        { surface: 'PAN-A', y0: 0.5, emprise_m: 2.28, modules: 3, kit: 'ATELIER-720', troncons: [[0.5, 4.5]] },
        { surface: 'PAN-A', y0: 3.3, emprise_m: 2.28, modules: 2, kit: 'ATELIER-720', troncons: [[0.5, 3.2]] },
      ],
    },
  };

  it('lit les rangées quelle que soit la forme publiée', () => {
    expect(rangeesDuResultat(resultat)).toHaveLength(2);
    expect(rangeesDuResultat({ plans: [{ rangees: resultat.plan.rangees }] })).toHaveLength(2);
    expect(rangeesDuResultat({ rangees: resultat.plan.rangees })).toHaveLength(2);
    expect(rangeesDuResultat(null)).toEqual([]);
    expect(rangeesDuResultat({})).toEqual([]);
  });

  it('rend autant de centres que le moteur a compté de modules', () => {
    const sortie = centresDepuisPlan(resultat, scene());
    expect(sortie).not.toBeNull();
    expect(sortie!.centres).toHaveLength(5);
    for (const c of sortie!.centres) {
      expect(Number.isFinite(c.cx)).toBe(true);
      expect(Number.isFinite(c.cy)).toBe(true);
    }
  });

  it('un résultat sans rangée ne pose rien', () => {
    expect(centresDepuisPlan({ plan: { rangees: [] } }, scene())).toBeNull();
    expect(centresDepuisPlan(resultat, scene({ pans: [] }))).toBeNull();
  });

  it('changer d’origine translate les centres, sans les tourner', () => {
    const sortie = centresDepuisPlan(resultat, scene())!;
    const memeOrigine = versRepereDuPack(sortie.centres, sortie.ancrage, [
      sortie.ancrage.lng0,
      sortie.ancrage.lat0,
    ]);
    memeOrigine.forEach((c, i) => {
      expect(c.cx).toBeCloseTo(sortie.centres[i].cx, 9);
      expect(c.cy).toBeCloseTo(sortie.centres[i].cy, 9);
    });
    const decale = versRepereDuPack(sortie.centres, sortie.ancrage, [
      sortie.ancrage.lng0 - 0.001,
      sortie.ancrage.lat0,
    ]);
    const dx = decale[0].cx - sortie.centres[0].cx;
    decale.forEach((c, i) => {
      expect(c.cx - sortie.centres[i].cx).toBeCloseTo(dx, 9);
      expect(c.cy).toBeCloseTo(sortie.centres[i].cy, 9);
    });
    expect(dx).toBeGreaterThan(0);
  });
});

describe('R75 — « Remplir automatiquement » : 16 annoncés, 8 posés, et le bandeau le DIT', () => {
  // Le plan prouvé du moteur : 16 modules en 4 rangées de 4 (ce que « Optimum prouvé (16) » affiche).
  const plan16 = {
    total_modules: 16,
    preuve: { total_retenu: 16, optimal: true, methode_exacte: true },
    plans: [{
      rangees: [0.5, 3.3, 6.1, 8.9].map((y0) => (
        { surface: 'PAN-A', y0, emprise_m: 2.28, modules: 4, kit: 'ATELIER-720', troncons: [[0.5, 6]] })),
    }],
  };
  const fmt = (n: number) => String(n);

  it('la cause : le re-snap repose au plus les cellules de la disposition EN COURS (8), pas les 16 du plan', () => {
    const sortie = centresDepuisPlan(plan16, scene())!;
    expect(sortie.centres).toHaveLength(16); // le retour du plan ne perd rien
    // La grille du gagnant vivant (autre inclinaison, autre pas) : 8 cellules seulement.
    const cellules = Array.from({ length: 8 }, (_, i) => ({ index: i, cx: 1.3 * (i % 4), cy: 3 * Math.floor(i / 4) }));
    expect(resnapEnMasse(cellules, sortie.centres)).toHaveLength(8);
  });

  it('le bandeau dit les deux comptes et la raison, en français simple', () => {
    const annonces = modulesAnnoncesParLePlan(plan16, 16);
    expect(annonces).toBe(16);
    const phrase = phrasePlanApplique({ annonces, reposes: 8, emplacements: 8, positions: 16 }, fmt);
    expect(phrase).toBe('Plan du moteur appliqué en partie — 8 modules reposés sur les 16 du plan : '
      + 'la disposition en cours de ce pan n\'offre que 8 emplacements. Ctrl+Z revient à la disposition précédente.');
    // 42 annoncés, 28 posés (rejeu R75, 604) : même phrase, mêmes comptes.
    expect(phrasePlanApplique({ annonces: 42, reposes: 28, emplacements: 28, positions: 42 }, fmt))
      .toContain('28 modules reposés sur les 42 du plan');
    // Tout posé : la phrase d'avant, inchangée.
    expect(phrasePlanApplique({ annonces: 16, reposes: 16, emplacements: 30, positions: 16 }, fmt))
      .toBe('Plan du moteur appliqué — 16 modules reposés. Ctrl+Z revient à la disposition précédente.');
    // Le plan rendu décrit moins de positions qu'annoncé : c'est cette raison-là qui est dite.
    expect(phrasePlanApplique({ annonces: 16, reposes: 12, emplacements: 30, positions: 12 }, fmt))
      .toContain('le plan rendu ne décrit que 12 positions de modules');
    // Aucun compte publié : le compte annoncé est celui des positions lues.
    expect(modulesAnnoncesParLePlan({ plans: [] }, 5)).toBe(5);
  });

  it('« Appliquer ce plan » passe par cette phrase dans les deux modes (grille et libre)', () => {
    const source = readFileSync(voisin('../roof-tool-pro11.ts'), 'utf8');
    const corps = source.slice(source.indexOf('function appliquerPlan('), source.indexOf('let aimantationActive'));
    expect(corps).toContain('modulesAnnoncesParLePlan(resultat, centres.length)');
    expect(corps.match(/direPlanApplique\(phrasePlanApplique\(/g)).toHaveLength(2);
    expect(corps).not.toContain('`Plan du moteur appliqué —');
  });
});

describe('R75 — le bandeau « Plan du moteur appliqué » ne reste jamais à côté d’un autre compte', () => {
  const statut = { texte: '' };
  const bandeau = () => creerBandeauDuPlan(() => statut.texte, () => { statut.texte = ''; });
  const PHRASE = 'Plan du moteur appliqué — 28 modules reposés. Ctrl+Z revient à la disposition précédente.';

  it('« Panneaux à poser » passé à 60 après un plan de 28 : le bandeau s’efface', () => {
    const b = bandeau();
    statut.texte = PHRASE;
    b.retenir(PHRASE, 28);
    b.suivre(28); // le rendu de la pose appliquée elle-même : le bandeau reste
    expect(statut.texte).toBe(PHRASE);
    b.suivre(60); // re-pavage à 60 : le compte change
    expect(statut.texte).toBe('');
    statut.texte = 'autre chose';
    b.suivre(12); // déjà effacé : plus rien n’est touché
    expect(statut.texte).toBe('autre chose');
  });

  it('un bandeau écrit depuis par un autre geste n’est jamais effacé', () => {
    const b = bandeau();
    statut.texte = PHRASE;
    b.retenir(PHRASE, 28);
    statut.texte = 'Disposition enregistrée.';
    b.suivre(60);
    expect(statut.texte).toBe('Disposition enregistrée.');
  });

  it('câblage : tout rendu de la scène suit le compte posé, et « Appliquer ce plan » retient le sien', () => {
    const source = readFileSync(voisin('../roof-tool-pro11.ts'), 'utf8');
    expect(source).toContain('const bandeauDuPlan = creerBandeauDuPlan(');
    expect(source).toMatch(/const renderScene: typeof scene3d\.renderScene = [\s\S]{0,200}scene3d\.renderScene\([\s\S]{0,120}bandeauDuPlan\.suivre\(occupiedSet \? occupiedSet\.size/);
    expect(source).toMatch(/function direPlanApplique\([\s\S]{0,160}bandeauDuPlan\.retenir\(texte, compte\)/);
  });
});

describe('CALX3 — raccourcis', () => {
  it('les dix actions existent et sont des fonctions', () => {
    const raccourcis = construireRaccourcis({});
    expect(Object.keys(raccourcis).sort()).toEqual([...ACTIONS_RACCOURCIS].sort());
    expect(ACTIONS_RACCOURCIS).toHaveLength(10); // ACAL553 : + copier, coller
    for (const action of ACTIONS_RACCOURCIS) {
      expect(typeof raccourcis[action]).toBe('function');
      expect(() => raccourcis[action]()).not.toThrow();
    }
  });

  it('chaque clé appelle le geste qu’on lui a branché', () => {
    const appels: string[] = [];
    const raccourcis = construireRaccourcis({
      outilTrace: () => appels.push('outilTrace'),
      supprimer: () => appels.push('supprimer'),
    });
    raccourcis.outilTrace();
    raccourcis.supprimer();
    raccourcis.dupliquer();
    expect(appels).toEqual(['outilTrace', 'supprimer']);
  });
});

describe('CALX3 — calquesDisponibles', () => {
  /** Le vocabulaire des calques de l'atelier, du fond vers le dessus. */
  const CALQUES_ATELIER = [
    'imagerie',
    'cadastre',
    'photo',
    'plan',
    'trace_client',
    'obstacles',
    'zones',
    'panneaux',
    'ombres',
    'mesures',
  ];

  it('le constructeur et l’atelier parlent du même jeu d’identifiants', () => {
    expect([...ORDRE_RENDU_CALQUES]).toEqual(CALQUES_ATELIER);
  });

  it('ne rend que des identifiants de calque, dans l’ordre de rendu', () => {
    const installees = new Set([
      ...MAPLIBRE_LAYERS_PAR_CALQUE.zones,
      ...MAPLIBRE_LAYERS_PAR_CALQUE.obstacles,
      'une-couche-qui-n-est-pas-un-calque',
    ]);
    const carte = { getLayer: (id: string) => (installees.has(id) ? { id, type: 'fill' } : undefined) };
    const dispo = calquesDisponibles(carte);
    expect(dispo).toEqual(['obstacles', 'zones']);
    for (const id of dispo) expect(CALQUES_ATELIER).toContain(id);
  });

  it('aucune carte, ou aucune couche posée, ne rend aucun calque — jamais une exception', () => {
    expect(calquesDisponibles(null)).toEqual([]);
    expect(calquesDisponibles(undefined)).toEqual([]);
    expect(calquesDisponibles({})).toEqual([]);
    expect(calquesDisponibles({ getLayer: () => undefined })).toEqual([]);
    expect(
      calquesDisponibles({
        getLayer: () => {
          throw new Error('style pas encore chargé');
        },
      }),
    ).toEqual([]);
  });
});

describe('CALX3 — l’API du constructeur', () => {
  const source = readFileSync(
    voisin('../roof-tool-pro11.ts'),
    'utf8',
  );
  const bloc = source.slice(source.indexOf('opts.onApiReady?.({'));

  // ACAL342 — RÉÉCRIT : `setHorizonProfile` / `horizonStatus` ne sont plus exposés (aucun
  // appelant ERP) ; l'onglet Horizon passe par `appliquerSection` (ACAL26).
  it('les clés déjà exposées sont toujours là', () => {
    expect(bloc.length).toBeGreaterThan(0);
    for (const cle of [
      'serializeLayout',
      'snapshot',
      'renderImageHd',
      'planView',
      'setLayerState',
      'setReferenceContourVisible',
      'recommencerDepuisTraceClient',
      'appliquerSection',
    ]) {
      expect(bloc).toContain(`${cle}:`);
    }
  });

  it('les quatre clés de CALX3 s’y ajoutent', () => {
    for (const cle of ['entreeMoteur', 'appliquerPlan', 'raccourcis', 'calquesDisponibles']) {
      expect(bloc).toContain(`${cle}:`);
    }
  });
});

describe('ACAL498 — typeObstacleMoteur = TYPES_MOTEUR du serveur', () => {
  it('chaque type du menu rend le type moteur de la table serveur', () => {
    const py = readFileSync(
      voisin('../../../../../backend/django_core/apps/calepinage/services/traduction.py'),
      'utf8',
    );
    const bloc = py.slice(py.indexOf('TYPES_MOTEUR = {'), py.indexOf('}', py.indexOf('TYPES_MOTEUR = {')));
    const table: Record<string, string> = {};
    for (const m of bloc.matchAll(/'([a-z_]+)':\s*'([A-Z_]+)'/g)) table[m[1]] = m[2];
    expect(table.garde_corps).toBe('GARDE_CORPS');
    for (const t of OBSTACLE_TYPES) {
      expect(typeObstacleMoteur(t.id), `type ${t.id}`).toBe(table[t.id] ?? 'NATURE_INCONNUE');
    }
  });
});

describe('atelier en lecture seule', () => {
  it('seuls les raccourcis de lecture restent actifs : toute autre action, même neuve, est fermée', () => {
    const faits: string[] = [];
    const noms = ['outilObstacle', 'supprimer', 'coller', 'actionNeuve', ...RACCOURCIS_DE_LECTURE];
    let fige = true;
    const gardes = gardeRaccourcis(Object.fromEntries(noms.map((n) => [n, () => { faits.push(n); }])), () => fige);
    noms.forEach((n) => gardes[n]!());
    expect(faits).toEqual([...RACCOURCIS_DE_LECTURE]);
    fige = false;
    gardes.supprimer!();
    expect(faits.at(-1)).toBe('supprimer');
  });
});

// Le VRAI script de l'outil, monté sous jsdom, rangé comme l'écran le range (`.cal-coque`).
describe('atelier en lecture seule — chaque commande d’écriture de l’outil réel', () => {
  beforeEach(() => {
    fakeMaps.length = 0;
    setupDom();
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network'))));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

  /** Deux pans tracés au compte ordinaire ; les blocs portent les mêmes ids que l'écran. */
  async function atelierTrace(options: Record<string, unknown> = {}): Promise<{ coque: HTMLElement; api: () => RoofToolApi }> {
    const coque = document.createElement('div');
    coque.className = 'cal-coque';
    coque.append(...Array.from(document.body.childNodes));
    document.body.appendChild(coque);
    const ranger = (id: string, contenu: string) => {
      const bloc = document.getElementById(id) ?? coque.appendChild(Object.assign(document.createElement('div'), { id }));
      document.querySelectorAll(contenu).forEach((e) => bloc.appendChild(e));
    };
    ranger('rp9-results', '#rp9-need-minus, #rp9-need-plus, #rp9-need-input, #rp9-cible-kwh');
    ranger('rp9-areas-window', '#rp9-areas-list');
    ranger('rp9-config', '[data-rooftype], [data-margin], [data-orient]');
    const init = await loadTool();
    let api: RoofToolApi | null = null;
    init({ maptilerKey: 'test', reducedMotion: true, roofType: createRoofTypeSelect(document), onApiReady: (a) => { api = a; }, ...options });
    fakeMaps[0].fire('load', {});
    setBill('3000');
    traceRoof(fakeMaps[0], 16);
    $('#rp9-add-area').click();
    traceRoof(fakeMaps[0], 14, -7.6197); // à côté du premier : deux pans superposés ne portent pas deux fois les panneaux (P102-01)
    return { coque, api: () => api! };
  }

  const etat = (api: () => RoofToolApi) => {
    const { savedAt: _horloge, ...doc } = api().serializeLayout() as Record<string, unknown>;
    return JSON.stringify([doc, $('#rp9-areas-list').innerHTML]);
  };
  const saisir = (sel: string, valeur: string, type = 'input') => {
    const champ = $<HTMLInputElement>(sel);
    champ.value = valeur;
    champ.dispatchEvent(new window.Event(type, { bubbles: true }));
  };

  const COMMANDES: Array<[string, () => void]> = [
    ['× supprimer un pan', () => $('#rp9-areas-list [data-area-del]').click()],
    ['« − » un panneau de moins', () => $('#rp9-need-minus').click()],
    ['« + » un panneau de plus', () => $('#rp9-need-plus').click()],
    ['saisie « panneaux à poser »', () => saisir('#rp9-need-input', '5')],
    ['saisie « production visée »', () => saisir('#rp9-cible-kwh', '4000')],
    ['cadenas du pan', () => $('#rp9-areas-list [data-area-lock]').click()],
    ['nom du bâtiment', () => saisir('#rp9-areas-list [data-area-building]', 'Villa B', 'change')],
    ['ajouter une zone', () => $('#rp9-add-area').click()],
    ['toit en pente', () => $('[data-rooftype="pitched"]').click()],
    ['marge de rive', () => $('[data-margin="remove"]').click()],
    ['tourner le pan', () => { saisir('#rp9-pan-rotation', '30'); $('#rp9-pan-pivoter').click(); }],
    ['redimensionner le pan', () => { saisir('#rp9-pan-largeur', '11'); saisir('#rp9-pan-longueur', '12'); $('#rp9-pan-coter').click(); }],
    ['dupliquer le pan', () => { saisir('#rp9-pan-dup-pas', '20'); $('#rp9-pan-dup').click(); }],
    ['effacer le tracé', () => { $('#rp9-clear').click(); document.querySelector<HTMLButtonElement>('#rp9-question-effacer button')?.click(); }],
  ];

  it.each(COMMANDES)('%s : fermé en lecture seule, ouvert au compte qui passe outre', async (_nom, commande) => {
    const { coque, api } = await atelierTrace();
    const avant = etat(api);
    coque.setAttribute('data-lecture-seule', '1');
    commande();
    expect(etat(api)).toBe(avant);
    coque.removeAttribute('data-lecture-seule'); // le directeur : l'écran ne pose pas l'attribut
    commande();
    expect(etat(api)).not.toBe(avant);
  });

  const VOISIN = [[-7.6190, 33.5890], [-7.6188, 33.5890], [-7.6188, 33.5891], [-7.6190, 33.5891]];
  it.each<[string, (a: RoofToolApi) => unknown, unknown]>([
    ['recommencer depuis le tracé client', (a) => a.recommencerDepuisTraceClient(), false],
    ['ajouter un pan depuis un contour', (a) => a.ajouterPanDepuisContour(VOISIN).ok, false],
    ['appliquer une section du document', (a) => a.appliquerSection('choixConception', { orient: 'landscape', epingles: ['orient'] }), undefined],
  ])('l’écran hôte — %s : fermé en lecture seule, ouvert au compte qui passe outre', async (_nom, ecrire, refus) => {
    const { coque, api } = await atelierTrace({ referenceContour: VOISIN.map(([lng, lat]) => ({ lng, lat })) });
    const avant = etat(api);
    coque.setAttribute('data-lecture-seule', '1');
    expect(ecrire(api())).toBe(refus);
    expect(etat(api)).toBe(avant);
    coque.removeAttribute('data-lecture-seule');
    ecrire(api());
    expect(etat(api)).not.toBe(avant);
  });

  it('l’écran hôte — les refus d’un pan ou d’un obstacle disent la lecture seule, la lecture reste servie', () => {
    const refus = { ok: false, motif: expect.stringMatching(/lecture seule/) };
    const api = gardeApi({
      ajouterPanDepuisContour: () => ({ ok: true }), ajouterObstacleDepuisContour: () => ({ ok: true }),
      appliquerPlan: () => true, serializeLayout: () => 'document',
    }, () => true);
    expect(api.ajouterPanDepuisContour()).toEqual(refus);
    expect(api.ajouterObstacleDepuisContour()).toEqual(refus);
    expect(api.appliquerPlan()).toBe(false);
    expect(api.serializeLayout()).toBe('document');
  });

  it.each(ZONES_D_ECRITURE)('zone d’écriture %s : aucun geste n’atteint ses gestionnaires', (selecteur) => {
    const coque = document.createElement('div');
    coque.className = 'cal-coque';
    coque.setAttribute('data-lecture-seule', '1');
    const zone = document.createElement('div');
    const attribut = /^\[([a-z-]+)\]$/.exec(selecteur);
    if (attribut) zone.setAttribute(attribut[1], '');
    else if (selecteur.startsWith('#')) zone.id = selecteur.slice(1);
    else zone.className = selecteur.slice(1);
    const bouton = zone.appendChild(document.createElement('button'));
    coque.appendChild(zone);
    document.body.appendChild(coque);
    const recus: string[] = [];
    for (const type of ['click', 'input', 'change', 'pointerdown']) bouton.addEventListener(type, () => recus.push(type));
    for (const type of ['click', 'input', 'change', 'pointerdown']) bouton.dispatchEvent(new window.Event(type, { bubbles: true, cancelable: true }));
    expect(recus).toEqual([]);
  });
});
