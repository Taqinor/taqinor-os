// @vitest-environment jsdom
// ACAL576 — coupures automatiques du pavage (contrat ACAL586) : bandes INTERDITES générées depuis
// `zones[].coupuresPavage`, évitées par un `packConfig` inchangé.
import { describe, expect, it } from 'vitest';
import { packConfig } from '../../lib/estimatorBrainV2';
import { makeCoinDansLeToit } from '../../lib/estimatorBrainGeom';
import { distToBoundary, pointInPolygon } from '../../lib/roof';
import { compterDans, compteurDe, auPlus, type Bande } from '../../lib/bandesLibres';
import { PANEL_SIDE_GAP_M } from '../../lib/roofPro2';
import { rectRing } from './harnaisAtelier';
import { monterChampsChassis } from './chassisPavage';
import { monterChampPortee } from './piedsChassis';
import { grouperStructurePose, signalerPanActif } from './structurePose';
import {
  anneauxDeCoupures, colonnesParCoupure, emettreCoupures, lireCoupures, monterChampsCoupures, noteCoupure, validerCoupures,
  type CoupuresPavage,
} from './coupuresPavage';

const LAT = 33.5;
const OPTS = { family: 'south' as const, tiltDeg: 0, azimuthDeg: 180, setbackM: 0 };
const COUPURE: CoupuresPavage = { tousLesNModules: 8, largeurCoupureM: 0.5, source: 'allée de maintenance' };

/** Un rectangle large de 20 colonnes exactement (au pas du pavage), profond de 3 rangées. */
function scene() {
  const vide = packConfig(rectRing(10, 10), LAT, OPTS);
  const grid = vide.landscape;
  const pas = grid.rowWidthM + PANEL_SIDE_GAP_M;
  const ring = rectRing(20 * pas - PANEL_SIDE_GAP_M + 0.05, 3 * grid.rowPitchM + 0.2);
  return { ring, pas };
}
/** Modules posés par rangée (rangée = même v arrondie), triés. */
function parRangee(panels: { cx: number; cy: number }[]): number[][] {
  const rangs = new Map<number, number[]>();
  for (const p of panels) {
    const k = Math.round(p.cy * 100);
    rangs.set(k, [...(rangs.get(k) ?? []), p.cx]); // azimut 180 : u = +x (geomAxes)
  }
  return [...rangs.values()].map((r) => r.sort((a, b) => a - b));
}

describe('ACAL576 — coupuresPavage', () => {
  it('20 colonnes, N = 8, 0,50 m ⇒ bandes aux colonnes 9 et 18, rangées de 8 + 8 + 2', () => {
    const { ring, pas } = scene();
    const sans = packConfig(ring, LAT, OPTS).landscape;
    const anneaux = anneauxDeCoupures(ring, COUPURE, { azimuthDeg: 180, pasColonneM: pas, retraitLateralM: 0 });
    expect(anneaux).toHaveLength(2);
    const avec = packConfig(ring, LAT, { ...OPTS, obstructions: anneaux, obstructionClearancesM: anneaux.map(() => 0) }).landscape;
    const rangeesSans = parRangee(sans.panels);
    expect(rangeesSans[0]).toHaveLength(20);
    for (const r of parRangee(avec.panels)) {
      expect(r).toHaveLength(18); // 8 + 8 + 2
      const sauts = r.slice(1).map((u, i) => Math.round((u - r[i]) / pas));
      expect(sauts.filter((d) => d === 2).length).toBe(2); // une colonne manque deux fois
      expect(sauts.indexOf(2)).toBe(7); // après 8 modules (colonne 9 retirée)
      expect(sauts.lastIndexOf(2)).toBe(15); // après 16 modules (colonne 18 retirée)
    }
    expect(avec.count).toBe(sans.count - 2 * rangeesSans.length);
  });

  it('largeur > pas ⇒ n = 2 colonnes ; la note dit la coupure réelle', () => {
    const { pas } = scene();
    expect(colonnesParCoupure(0.5, pas)).toBe(1);
    expect(colonnesParCoupure(pas + 0.01, pas)).toBe(2);
    expect(noteCoupure(COUPURE, pas)).toBe('Coupure réelle : 1 colonne retirée (largeur lue au pas du pavage) pour 0,50 m demandés');
  });

  it('sans clé ⇒ aucun anneau ; valeur ≤ 0 refusée en nommant le champ ; champ vidé ⇒ aucune coupure', () => {
    const { ring, pas } = scene();
    expect(anneauxDeCoupures(ring, null, { azimuthDeg: 180, pasColonneM: pas, retraitLateralM: 0 })).toEqual([]);
    expect(lireCoupures({ tousLesNModules: 8, largeurCoupureM: 0, source: 'x' })).toBeNull();
    expect(lireCoupures({ tousLesNModules: 8, largeurCoupureM: 0.5, source: ' ' })).toBeNull();
    expect(emettreCoupures(undefined)).toEqual({});
    expect(emettreCoupures(COUPURE)).toEqual({ coupuresPavage: COUPURE });
    const r = validerCoupures('8', '0', 'allée');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.motif).toContain('Largeur de la coupure (m)');
    expect(validerCoupures('8', '', 'allée')).toEqual({ ok: true, coupures: null });
    expect(validerCoupures('8', '0,5', 'allée de maintenance')).toEqual({ ok: true, coupures: COUPURE });
  });

  it('ordre des dégagements = ordre des anneaux (un 0 par bande, ajoutés après les autres obstructions)', () => {
    const { ring, pas } = scene();
    const anneaux = anneauxDeCoupures(ring, COUPURE, { azimuthDeg: 180, pasColonneM: pas, retraitLateralM: 0 });
    const autres: [number, number][][] = [];
    const tous = [...autres, ...anneaux];
    const degagements = [...autres.map(() => 0.3), ...anneaux.map(() => 0)];
    expect(degagements).toHaveLength(tous.length);
    expect(degagements.slice(-anneaux.length)).toEqual([0, 0]);
  });
});

describe('ACAL577 — parité atelier / serveur : mêmes débuts littéraux', () => {
  it('rectangle 40 × 30 m, pas 1,134 m, N = 8, 0,50 m ⇒ débuts uMin + 9,072 et + 19,278, largeur 1,134 m', () => {
    const ring = rectRing(40, 30);
    const anneaux = anneauxDeCoupures(ring, COUPURE, { azimuthDeg: 180, pasColonneM: 1.134, retraitLateralM: 0 });
    expect(anneaux.length).toBeGreaterThanOrEqual(2);
    const m = 111320 * Math.cos((33.5 * Math.PI) / 180); // mètres par degré de longitude (azimut 180 : u = +x)
    const uMin = Math.min(...ring.map((p) => p[0])) * m;
    const bornes = anneaux.map((a) => [Math.min(...a.map((p) => p[0])) * m - uMin, Math.max(...a.map((p) => p[0])) * m - uMin]);
    [9.072, 19.278].forEach((attendu, i) => {
      expect(bornes[i][0]).toBeCloseTo(attendu, 2);
      expect(bornes[i][1] - bornes[i][0]).toBeCloseTo(1.134, 2);
    });
  });
});

describe('ACAL1522 — « Structure et pose » sans l\'outil de déplacement', () => {
  it('les champs de structure sont visibles sans l\'outil de déplacement', () => {
    document.body.innerHTML = '<div id="rp9-layout-window"><div id="rp9-layout-panel" hidden></div></div>';
    const ctx = { activeArea: () => undefined } as never;
    const deps = { recalc: () => undefined };
    monterChampsCoupures(ctx, deps); monterChampPortee(ctx, deps); monterChampsChassis(ctx, deps);
    const groupe = grouperStructurePose();
    expect(groupe?.querySelector('p')?.textContent).toBe('Structure et pose');
    for (const id of ['rp9-coupures', 'rp9-portee', 'rp9-chassis']) {
      const el = document.getElementById(id) as HTMLDetailsElement;
      expect(el.parentElement).toBe(groupe);
      expect(el.closest('[hidden]')).toBeNull(); // plus rien de caché par « Déplacer les panneaux »
      expect(el.open).toBe(true);
    }
    expect(document.getElementById('rp9-layout-panel')?.hidden).toBe(true); // le panneau reste réservé au déplacement
    grouperStructurePose(); // idempotent
    expect(document.querySelectorAll('#rp9-structure-pose').length).toBe(1);
  });
});

/* ACAL1749 (D11, rejeu R68 sur 608) — en placement libre, la pose est gardée telle quelle (« Placement libre conservé ») :
   aucune colonne n'est retirée, la note ne dit donc jamais « Coupure réelle : 1 colonne retirée ». Test-du-test : retirer la
   condition `ctx.freeMode` de `peindre` ⇒ la note libre redit « Coupure réelle », rouge. */
describe('ACAL1749 — la note de coupure ne dit une colonne retirée que si le pavage la retire', () => {
  const saisir = (n: string, largeur: string, source: string) => {
    for (const [id, v] of [['rp9-coupure-n', n], ['rp9-coupure-largeur', largeur], ['rp9-coupure-source', source]]) {
      (document.getElementById(id) as HTMLInputElement).value = v;
    }
    document.getElementById('rp9-coupures')?.dispatchEvent(new Event('change', { bubbles: true }));
    return document.getElementById('rp9-coupure-note')?.textContent ?? '';
  };
  const monter = (freeMode: boolean) => {
    document.body.innerHTML = '<div id="rp9-layout-window"><div id="rp9-layout-panel"></div></div>';
    const pan: Record<string, unknown> = {};
    const ctx = { activeArea: () => pan, freeMode, layoutPlan: { grid: { rowWidthM: 2.38 } }, colGapM: 0.02 } as never;
    monterChampsCoupures(ctx, { recalc: () => undefined });
  };
  it('pose calculée : « Coupure réelle : 1 colonne retirée … »', () => {
    monter(false);
    expect(saisir('8', '0,5', 'allée de maintenance')).toMatch(/^Coupure réelle : 1 colonne retirée/);
  });
  it('placement libre : la note dit qu’aucune colonne n’est retirée, et pourquoi', () => {
    monter(true);
    const note = saisir('8', '0,5', 'allée de maintenance');
    expect(note).not.toMatch(/Coupure réelle|retirée \(/);
    expect(note).toBe('Coupure enregistrée, non appliquée : en placement libre, les panneaux restent où vous les avez posés — aucune colonne retirée.');
  });
});

describe('ACAL1523 — les champs de « Structure et pose » se remplissent sur le vrai ordre : rubriques ouvertes, PUIS hydratation', () => {
  it('rubriques déjà ouvertes, puis le pan reçoit ses réglages ⇒ champs remplis sans clic, et refaits au changement de pan', () => {
    document.body.innerHTML = '<div id="rp9-layout-window"><div id="rp9-layout-panel" hidden></div></div>';
    const pans: Array<Record<string, unknown>> = [{}];
    let actif = 0;
    const ctx = { activeArea: () => pans[actif] } as never;
    const deps = { recalc: () => undefined };
    monterChampsCoupures(ctx, deps); monterChampPortee(ctx, deps); monterChampsChassis(ctx, deps);
    grouperStructurePose(); // ouvre les rubriques AVANT l'hydratation
    const lire = (id: string) => (document.getElementById(id) as HTMLInputElement).value;
    expect(lire('rp9-chassis-rangs')).toBe('');
    pans[0] = {
      chassis: { rangs: 2, modulesParRang: 10, jeuEntreRangsM: 0.03, source: 'fiche structure' },
      coupuresPavage: { tousLesNModules: 8, largeurCoupureM: 0.5, source: 'allée' },
      porteeEntrePieds: { valeurM: 2.4, source: 'notice' },
    };
    signalerPanActif(); // le pan hydraté devient le pan actif
    expect([lire('rp9-chassis-rangs'), lire('rp9-chassis-modules'), lire('rp9-chassis-jeu'), lire('rp9-chassis-source')]).toEqual(['2', '10', '0,03', 'fiche structure']);
    expect([lire('rp9-coupure-n'), lire('rp9-coupure-largeur'), lire('rp9-coupure-source')]).toEqual(['8', '0,5', 'allée']);
    expect([lire('rp9-portee-valeur'), lire('rp9-portee-source')]).toEqual(['2,4', 'notice']);
    pans.push({}); actif = 1; signalerPanActif(); // pan sans réglage : champs vidés
    expect(lire('rp9-chassis-rangs')).toBe('');
    expect(lire('rp9-portee-valeur')).toBe('');
  });
  it('pendant la frappe dans la rubrique, le changement de pan ne réécrit pas le champ', async () => {
    document.body.innerHTML = '<div id="rp9-layout-window"><div id="rp9-layout-panel" hidden></div></div>';
    const pan = { chassis: { rangs: 2, modulesParRang: 10, jeuEntreRangsM: 0.03, source: 's' } };
    monterChampsChassis({ activeArea: () => pan } as never, { recalc: () => undefined });
    grouperStructurePose();
    const champ = document.getElementById('rp9-chassis-rangs') as HTMLInputElement;
    champ.focus(); champ.value = '3';
    await new Promise((r) => setTimeout(r, 0)); // le `toggle` d'ouverture arrive après, en tâche
    signalerPanActif();
    expect(champ.value).toBe('3');
  });
});

describe('ACAL579 — l’écouteur du champ « Portée entre pieds (m) »', () => {
  const monter = (pan: Record<string, unknown> | undefined) => {
    document.body.innerHTML = '<div id="rp9-layout-window"><div id="rp9-layout-panel" hidden></div></div>';
    let recalc = 0;
    monterChampPortee({ activeArea: () => pan } as never, { recalc: () => { recalc++; } });
    const el = (id: string) => document.getElementById(id) as HTMLInputElement;
    const saisir = (v: string, s: string) => {
      el('rp9-portee-valeur').value = v; el('rp9-portee-source').value = s;
      document.getElementById('rp9-portee')!.dispatchEvent(new Event('change', { bubbles: true }));
    };
    return { saisir, erreur: el('rp9-portee-erreur'), recalcs: () => recalc };
  };
  it('ACAL579 — une saisie valide écrit la portée sur le pan et relance le calcul ; la vider la retire', () => {
    const pan: Record<string, unknown> = {};
    const { saisir, erreur, recalcs } = monter(pan);
    saisir('2,7', 'notice du système');
    expect(pan.porteeEntrePieds).toEqual({ valeurM: 2.7, source: 'notice du système' });
    expect(recalcs()).toBe(1);
    expect(erreur.hidden).toBe(true);
    saisir('', '');
    expect('porteeEntrePieds' in pan).toBe(false);
    expect(recalcs()).toBe(2);
  });
  it('ACAL579 — une valeur ≤ 0 ou une source vide est refusée en nommant le champ, sans toucher le pan', () => {
    const pan: Record<string, unknown> = {};
    const { saisir, erreur, recalcs } = monter(pan);
    saisir('0', 'notice');
    expect(erreur.hidden).toBe(false);
    expect(erreur.textContent).toContain('Portée entre pieds (m)');
    saisir('2,7', '');
    expect(erreur.textContent).toContain('Source de la portée');
    expect(pan.porteeEntrePieds).toBeUndefined();
    expect(recalcs()).toBe(0);
  });
});

// L94 (Q6) — un pan de 200 × 200 m gelait l'atelier : chaque case de chaque rangée essayée mesurait sa distance à chaque rive.
describe('L94 (Q6) — pavage plus rapide, MÊMES poses', () => {
  type Pt = [number, number];
  const MLAT = 1 / 111320;
  const MLNG = MLAT / Math.cos((33.6 * Math.PI) / 180);
  const geo = (pts: Pt[]): Pt[] => pts.map(([x, y]) => [-7.6 + x * MLNG, 33.6 + y * MLAT]);
  const PAN = geo([[0, 0], [90, 20], [70, 110], [30, 60], [-20, 90]]); // cinq côtés, un angle rentrant, aucun d'équerre
  const OBSTACLE = geo([[20, 30], [24, 31], [23, 36], [19, 35]]);

  it('les poses d’avant, au panneau et au millimètre près (relevées sur l’ancien calcul), sans mesurer chaque case', () => {
    const { hypot } = Math;
    let mesures = 0;
    Math.hypot = (...x) => { mesures += 1; return hypot(...x); };
    try {
      const somme = (g: { panels: { cx: number; cy: number }[] }) => Math.round(g.panels.reduce((t, q) => t + q.cx * 3 + q.cy * 7, 0) * 1000);
      const poses = (['south', 'eastwest'] as const).map((family) => {
        const p = packConfig(PAN, 33.6, { family, tiltDeg: 10, azimuthDeg: 163, obstructions: [OBSTACLE] });
        return [p.portrait.count, p.landscape.count, p.mixed?.count, somme(p.portrait), somme(p.landscape)];
      });
      expect(poses).toEqual([[1463, 1442, 1508, -89629721, -90541181], [1802, 1773, 1802, -112127817, -112599692]]);
    } finally { Math.hypot = hypot; }
    expect(mesures).toBeLessThan(60_000); // 478 895 avant
  });

  it('le test d’un coin et le compte d’une grille rendent exactement ceux d’avant, au ras des seuils compris', () => {
    let graine = 7;
    const tirer = () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };
    const ring: Pt[] = [[0, 0], [30, 4], [26, 25], [14, 12], [-5, 22]];
    for (const seuil of [0.5, 0.2, 0, -1e-6, -0.3]) {
      const tient = makeCoinDansLeToit(ring, seuil);
      for (let i = 0; i < 3000; i++) {
        const k = i % ring.length;
        const [a, b] = [ring[k], ring[(k + 1) % ring.length]];
        const [t, l] = [tirer(), Math.hypot(b[0] - a[0], b[1] - a[1])];
        const recul = i % 3 ? tirer() * 6 - 3 : seuil + (tirer() - 0.5) * 1e-9; // un tiers des points au ras du seuil
        const c: Pt = [a[0] + t * (b[0] - a[0]) - (recul * (b[1] - a[1])) / l, a[1] + t * (b[1] - a[1]) + (recul * (b[0] - a[0])) / l];
        const d = distToBoundary(c, ring);
        expect(tient(c)).toBe((pointInPolygon(c, ring) ? d : -d) >= seuil);
      }
    }
    for (let i = 0; i < 300; i++) {
      const bandes = Array.from({ length: 1 + (i % 9) }, (): Bande => { const x = tirer() * 40; return [x, x + tirer() * 12]; });
      const plafond = auPlus(bandes, 1.32).reduce((t, x) => t + x, 0);
      const compter = compteurDe(bandes, 1.32);
      for (const [phase] of bandes) for (const min of [0, 10, plafond - 1]) expect(compter(phase, min)).toBe(compterDans(bandes, phase, 1.32, plafond, min));
    }
  });
});
