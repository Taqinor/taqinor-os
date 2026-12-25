// CAL100 — étendre annuler/rétablir à TOUT l'atelier (obstacles, zones, tracé, pose), pas au
// seul panneau de disposition. Généralisation de la mécanique DÉJÀ pure de layoutHistory.ts
// (createValueHistory : photo + tampon circulaire + drop) à un instantané qui couvre tout
// l'atelier — testée hors DOM, même esprit que layoutHistoryPV26.test.ts.
// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fakeMaps, FakeMap, loadTool, setBill, setupDom, squareCorners, traceRoof } from './estimatorRuntimePro11.harnais';
import type { Ctx } from '../src/scripts/roofPro11/context';
import type { LayoutEditor } from '../src/scripts/roofPro11/layoutEditor';
import type { RoofToolApi } from '../src/scripts/roofPro11/types';
import { createWorkshopHistory, copyWorkshopSnapshot, decrireEcartObstacles, type WorkshopSnapshot } from '../src/scripts/roofPro11/layoutHistory';
import { type Obstacle } from '../src/lib/obstacles';
import { type AreaRecord } from '../src/scripts/roofPro11/types';

function snap(over: Partial<WorkshopSnapshot> = {}): WorkshopSnapshot {
  return {
    vertices: [[-7.6, 33.5]],
    obstacles: [],
    areas: [],
    roofType: 'flat',
    pitchDeg: 13,
    facingAzimuthDeg: 180,
    ...over,
  };
}

const obstacle = (over: Partial<Obstacle> = {}): Obstacle => ({
  id: 'obs1',
  centerLng: -7.6,
  centerLat: 33.5,
  lengthM: 0.6,
  widthM: 0.6,
  type: 'cheminee',
  ...over,
});

const area = (over: Partial<AreaRecord> = {}): AreaRecord => ({
  id: 'z1',
  label: 'Zone 1',
  vertices: [],
  obstacles: [],
  roofType: 'pitched',
  pitchDeg: 25,
  facingAzimuthDeg: 90,
  neededPanels: 0,
  neededAuto: true,
  result: null,
  renderPlan: null,
  ...over,
});

describe('CAL100 — createWorkshopHistory', () => {
  it('supprimer un obstacle puis annuler le restaure À L’IDENTIQUE (dimensions, type, provenance)', () => {
    const h = createWorkshopHistory();
    const obs = obstacle();
    const before = snap({ obstacles: [obs] });
    h.push(before);
    const after = snap({ obstacles: [] }); // l'obstacle a été retiré
    const restored = h.undo(after);
    expect(restored).toEqual(before);
    expect(restored?.obstacles[0]).toEqual(obs); // dimensions/type/provenance intacts
  });

  it('couvre AUSSI zones et tracé (pas seulement les obstacles)', () => {
    const h = createWorkshopHistory();
    const before = snap({
      vertices: [[-7.6, 33.5], [-7.601, 33.5]],
      areas: [area()],
    });
    h.push(before);
    const emptied = snap();
    const restored = h.undo(emptied);
    expect(restored?.vertices).toHaveLength(2);
    expect(restored?.areas).toHaveLength(1);
    expect(restored?.areas[0].pitchDeg).toBe(25);
  });

  it('rétablit ce qui vient d’être annulé (redo)', () => {
    const h = createWorkshopHistory();
    const before = snap({ pitchDeg: 10 });
    h.push(before);
    const after = snap({ pitchDeg: 30 });
    h.undo(after);
    expect(h.canRedo()).toBe(true);
    const redone = h.redo(before);
    expect(redone).toEqual(after);
  });

  it('les photos sont des COPIES PROFONDES : muter l’instantané vivant ne réécrit pas l’historique', () => {
    const h = createWorkshopHistory();
    const obs = obstacle();
    const live = snap({ obstacles: [obs] });
    h.push(live);
    live.obstacles[0].widthM = 99; // mutation APRÈS la photo
    live.vertices.push([0, 0]);
    const restored = h.undo(snap());
    expect(restored?.obstacles[0].widthM).toBe(0.6); // la photo, intacte
    expect(restored?.vertices).toHaveLength(1);
  });

  it('un geste finalement REFUSÉ : drop() jette la photo sans toucher au rétablir', () => {
    const h = createWorkshopHistory();
    h.push(snap({ pitchDeg: 5 }));
    expect(h.size().undo).toBe(1);
    expect(h.drop()).toBe(true);
    expect(h.size()).toEqual({ undo: 0, redo: 0 });
  });
});

describe('CAL100 — copyWorkshopSnapshot', () => {
  it('copie profonde des obstacles à l’intérieur des zones (areas[].obstacles)', () => {
    const original = snap({ areas: [area({ obstacles: [obstacle({ widthM: 1 })] })] });
    const copy = copyWorkshopSnapshot(original);
    copy.areas[0].obstacles[0].widthM = 999;
    expect(original.areas[0].obstacles[0].widthM).toBe(1);
  });
});

// ═══════════ R105-12 — Annuler / Rétablir rend aussi les RÉGLAGES de pose ═══════════
// L'outil RÉEL est joué dans jsdom, avec sa scène 3D (seul le `WebGLRenderer` est remplacé) : les gestes sont de vrais
// clics et de vraies saisies. On capte `ctx` et l'éditeur au passage pour comparer l'état, jamais pour le modifier.
const capte = vi.hoisted(() => ({ ctx: null as unknown, editeur: null as unknown }));
vi.mock('three', async (original) => {
  class WebGLRenderer { shadowMap = {}; domElement = null; dispose() {} render() {} resetState() {} setViewport() {} setSize() {} setPixelRatio() {} setClearColor() {} }
  return { ...(await original<Record<string, unknown>>()), WebGLRenderer };
});
vi.mock('../src/scripts/roofPro11/layoutEditor', async (original) => {
  const m = await original<{ createLayoutEditor: (...a: unknown[]) => unknown }>();
  return { ...m, createLayoutEditor: (...a: unknown[]) => { capte.ctx = a[0]; return (capte.editeur = m.createLayoutEditor(...a)); } };
});

type Hasard = () => number;
/** mulberry32 — graine fixe : un échec se rejoue à l'identique. */
const graine = (n: number): Hasard => () => {
  n = (n + 0x6d2b79f5) | 0;
  let t = Math.imul(n ^ (n >>> 15), 1 | n);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const parmi = <T,>(h: Hasard, l: readonly T[]): T => l[Math.floor(h() * l.length)];
const q = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const champ = (id: string) => document.getElementById(id) as HTMLInputElement;
/** Une saisie comme au clavier : une frappe par caractère, puis la validation. */
function taper(id: string, valeur: string) {
  const e = champ(id);
  for (let i = 1; i <= valeur.length; i++) { e.value = valeur.slice(0, i); e.dispatchEvent(new Event('input', { bubbles: true })); }
  e.dispatchEvent(new Event('change', { bubbles: true }));
}
/** Un curseur glissé : plusieurs positions, un seul relâchement. */
function glisser(id: string, positions: number[]) {
  const e = champ(id);
  for (const p of positions) { e.value = String(p); e.dispatchEvent(new Event('input', { bubbles: true })); }
  e.dispatchEvent(new Event('change', { bubbles: true }));
}

const CHAMPS_LUS = ['rp9-setback-lateral', 'rp9-setback-extremity', 'rp9-setback-parapet', 'rp9-setback-joint', 'rp9-need-input',
  'rp9-overhang-input', 'rp9-ew-ridge', 'rp9-ew-gap', 'rp9-priorite-remplissage', 'rp9-pitch-range', 'rp9-facing-range'];

/** Les écoutes posées sur le document et la fenêtre par l'atelier précédent : sans retrait, il répondrait encore au clavier. */
const ecoutes: (() => void)[] = [];
for (const cible of [document, window] as EventTarget[]) {
  const poser = cible.addEventListener.bind(cible);
  cible.addEventListener = (...a: Parameters<EventTarget['addEventListener']>) => { ecoutes.push(() => cible.removeEventListener(...a)); poser(...a); };
}

async function atelier(tracer: (() => void) | null = () => traceRoof(fakeMaps[0], 18), relu?: unknown) {
  for (const retirer of ecoutes.splice(0)) retirer();
  vi.resetModules(); // l'outil ne se monte qu'une fois par module
  vi.stubGlobal('fetch', () => new Promise(() => {})); // aucun appel réseau : le productible reste la table du dépôt
  vi.stubGlobal('confirm', () => true);
  setupDom();
  for (const id of ['rp9-ew-ridge', 'rp9-ew-gap']) { const i = document.createElement('input'); i.id = id; document.body.appendChild(i); }
  const mixte = document.createElement('button'); mixte.setAttribute('data-orient', 'mixed'); document.body.appendChild(mixte);
  fakeMaps.length = 0;
  const couche = vi.spyOn(FakeMap.prototype, 'addLayer').mockImplementation(function (this: FakeMap, l?: unknown) {
    (l as { onAdd?: (m: unknown, gl: unknown) => void })?.onAdd?.(this, {});
    return this;
  });
  FakeMap.prototype.getCanvas = () => document.createElement('canvas') as never;
  let api: RoofToolApi | null = null;
  (await loadTool())({ maptilerKey: 'test', reducedMotion: true, onApiReady: (a: RoofToolApi) => { api = a; },
    ...(relu ? { hydrate: { devis: { id: 9, geometrie: { roof_layout: relu }, cibleVendue: false } } } : {}) } as never);
  fakeMaps[0].fire('load', {});
  couche.mockRestore();
  if (tracer) { setBill('3000'); tracer(); }
  const ctx = capte.ctx as Ctx;
  champ('rp9-pitch-range').value = String(ctx.pitchDeg); champ('rp9-overhang-input').value = '0'; // comme la page les pose
  const editeur = capte.editeur as LayoutEditor;
  /** L'état du travail, lu ICI sans passer par l'instantané d'historique : réglages, pose dessinée, document, écran. */
  const etat = () => {
    const c = ctx as Ctx & Record<string, unknown>;
    const { savedAt: _horloge, ...doc } = api!.serializeLayout() as unknown as Record<string, unknown>;
    return JSON.stringify({
      reglages: [ctx.sel, [...ctx.pinned].sort(), ctx.pitchedLocks, ctx.setbacks, ctx.overhangM, c.colGapM, c.rowGapExtraM, ctx.freeMargins,
        ctx.neededPanels, ctx.neededAuto, ctx.facingManual, ctx.facingAzimuthDeg, ctx.pitchDeg, ctx.roofType, ctx.useRecommended],
      obstacles: ctx.obstacles,
      pose: ctx.layoutPlan && [ctx.layoutPlan.tiltDeg, ctx.layoutPlan.family, ctx.layoutPlan.flush, ctx.layoutPlan.grid.panels, ctx.layoutOptimalCount],
      occupation: ctx.layoutState && [...ctx.layoutState.occupied].sort((a, b) => a - b),
      libre: [ctx.freeMode, ctx.freeState?.panels ?? null],
      doc,
      puces: [...document.querySelectorAll<HTMLElement>('[aria-pressed="true"]')].map((b) => b.id || JSON.stringify(b.dataset)),
      champs: CHAMPS_LUS.map((id) => { const v = champ(id)?.value; const n = Number(String(v).replace(',', '.')); return v && Number.isFinite(n) ? n : v ?? null; }), // « 0,60 » et « 0.6 » disent la même cote
      dit: ['rp9-config', 'rp9-reco-panels', 'rp9-reco-kwc'].map((id) => document.getElementById(id)?.textContent),
    });
  };
  return { ctx, editeur, etat, api: api!, annuler: () => q('[data-geste-atelier="annuler"]').click(), retablir: () => q('[data-geste-atelier="retablir"]').click(), map: fakeMaps[0] };
}

type Atelier = Awaited<ReturnType<typeof atelier>>;
type Geste = readonly [string, (a: Atelier, h: Hasard) => void];
const puce = (attr: string, valeurs: readonly string[]): Geste => [attr, (_a, h) => q(`[${attr}="${parmi(h, valeurs)}"]`).click()];
const cote = (h: Hasard, max: number) => (Math.floor(h() * max * 20) / 20).toFixed(2).replace('.', ',');
const REGLAGES: readonly Geste[] = [
  puce('data-family', ['south', 'eastwest']), puce('data-tilt', ['reco', '29', '15', '10']),
  puce('data-orient', ['auto', 'portrait', 'landscape', 'mixed']), puce('data-azimuth', ['south', 'aligned']),
  puce('data-margin', ['keep', 'remove']), puce('data-rooftype', ['flat', 'pitched']),
  puce('data-pitch', ['15', '22', '30', '45']), puce('data-facing', ['180', '135', '225', '90', '270']),
  ['retrait', (_a, h) => taper(parmi(h, CHAMPS_LUS.slice(0, 4)), cote(h, 2))],
  ['débord', (_a, h) => taper('rp9-overhang-input', cote(h, 0.6))],
  ['besoin tapé', (_a, h) => taper('rp9-need-input', String(1 + Math.floor(h() * 30)))],
  ['besoin − / +', (_a, h) => q(parmi(h, ['#rp9-need-minus', '#rp9-need-plus'])).click()],
  ['cible en kWh', (_a, h) => taper('rp9-cible-kwh', String(2000 + Math.floor(h() * 20) * 1000))],
  ['curseur de pente', (_a, h) => glisser('rp9-pitch-range', [20 + h() * 5, 25 + h() * 5, 12 + Math.floor(h() * 20)])],
  ['curseur de face', (_a, h) => glisser('rp9-facing-range', [170, 175, 90 + Math.floor(h() * 180)])],
  ['curseur d’inclinaison', (_a, h) => glisser('rp9-tilt-range', [12, 14, 10 + Math.floor(h() * 20)])],
  ['faîtage est-ouest', (_a, h) => taper('rp9-ew-ridge', cote(h, 0.5))],
  ['entraxe des chevrons', (_a, h) => taper('rp9-ew-gap', cote(h, 1.5))],
  ['priorité de remplissage', (_a, h) => { const s = champ('rp9-priorite-remplissage') as unknown as HTMLSelectElement; s.value = parmi(h, [...s.options].map((o) => o.value)); s.dispatchEvent(new Event('change', { bubbles: true })); }],
  ['Réinitialiser', () => q('#rp9-optimum').click()], ['optimum de la matrice', () => q('#rp9-optimum-apply').click()],
];
const AUTRES: readonly Geste[] = [
  ['obstacle posé', (a, h) => {
    vi.useFakeTimers();
    q('#rp9-obstacle').click();
    const [lng, lat] = squareCorners(2 + h() * 10)[Math.floor(h() * 4)];
    const souris = (type: string, d: number) => a.map.fire(type, { lngLat: { lng: lng + d, lat: lat - d }, point: { x: d * 1e6, y: d * 1e6 }, preventDefault() {}, originalEvent: {} });
    souris('mousedown', 0); souris('mousemove', 0.00001); souris('mouseup', 0.00001);
    vi.advanceTimersByTime(300);
    vi.useRealTimers();
    if (a.ctx.obstacleMode) q('#rp9-obstacle').click();
  }],
  ['panneau retiré', (a, h) => {
    const n = a.ctx.freeMode ? a.ctx.freeState?.panels.length ?? 0 : 0;
    const poses = n ? Array.from({ length: n }, (_v, i) => i) : [...(a.ctx.layoutState?.occupied ?? [])];
    if (poses.length) a.editeur.removeCells([parmi(h, poses)]);
  }],
];
const PROPRES_A_LA_PENTE = ['data-pitch', 'data-facing', 'data-orient', 'data-margin', 'retrait', 'curseur de pente', 'curseur de face'];
const REGIMES: Record<string, (a: Atelier) => void> = {
  'pose automatique': () => {},
  'pose personnalisée': (a) => a.editeur.setLayoutMode(true),
  'placement libre': (a) => { a.editeur.setLayoutMode(true); a.editeur.setFreeMode(true); },
};
const frapper = (key: string) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true, cancelable: true }));

/** Vide quand les deux états sont identiques octet pour octet ; sinon le premier endroit où ils divergent, et sa rubrique. */
function ecart(obtenu: string, voulu: string): string {
  if (obtenu === voulu) return '';
  let i = 0;
  while (obtenu[i] === voulu[i]) i++;
  const rubrique = Object.keys(JSON.parse(voulu)).filter((k) => JSON.stringify(JSON.parse(obtenu)[k]) !== JSON.stringify(JSON.parse(voulu)[k]));
  return `${rubrique.join(', ')} : obtenu « ${obtenu.slice(Math.max(0, i - 60), i + 50)} », voulu « ${voulu.slice(Math.max(0, i - 60), i + 50)} »`;
}

const sansBruit = (e: string) => e.replace(/("annualKwh":\d+\.\d{4})\d+/g, '$1');

/** Joue N gestes, puis autant d'annulations que d'états traversés, puis autant de rétablissements. Chaque état se compare OCTET POUR OCTET. */
async function jouer(regime: string, n: number, N: number, auClavier: boolean) {
  const a = await atelier();
  REGIMES[regime](a);
  const h = graine(n);
  const etats = [a.etat()];
  const noms = ['départ'];
  for (let i = 0; i < N; i++) {
    const [nom, geste] = h() < 0.3 ? parmi(h, AUTRES) : parmi(h, REGLAGES);
    geste(a, h);
    const e = a.etat();
    // Un geste sans effet peut recalculer le même kWh à la dernière décimale près : ce n'est pas un pas, mais c'est l'état à retrouver.
    if (sansBruit(e) === sansBruit(etats[etats.length - 1])) etats[etats.length - 1] = e; else { etats.push(e); noms.push(nom); }
  }
  const quoi = (i: number, sens: string) => `${sens} « ${noms[i]} » (graine ${n}, ${regime}, gestes : ${noms.join(' > ')})`;
  for (let i = etats.length - 1; i > 0; i--) { if (auClavier) frapper('z'); else a.annuler(); expect(ecart(a.etat(), etats[i - 1]), quoi(i, 'annuler')).toBe(''); }
  for (let i = 1; i < etats.length; i++) { if (auClavier) frapper('y'); else a.retablir(); expect(ecart(a.etat(), etats[i]), quoi(i, 'rétablir')).toBe(''); }
  return etats.length - 1;
}

/** Délai des cas qui montent plusieurs fois l’atelier et rejouent beaucoup de gestes (machine chargée). */
const DELAI_ATELIER_LONG_MS = 120_000;

describe('R105-12 — Annuler rend les réglages de pose', () => {
  it('chaque réglage, seul, se défait et se rétablit exactement', async () => {
    const h = graine(105);
    const rates: string[] = [];
    let joues = 0;
    for (const toit of ['flat', 'pitched']) {
      const a = await atelier();
      if (toit !== 'flat') q(`[data-rooftype="${toit}"]`).click();
      for (const [nom, geste] of toit === 'flat' ? REGLAGES : REGLAGES.filter(([nom]) => PROPRES_A_LA_PENTE.includes(nom))) {
        const depart = a.etat();
        for (let essai = 0; essai < 6 && a.etat() === depart; essai++) geste(a, h);
        const fini = a.etat();
        if (fini === depart) continue;
        joues++;
        a.annuler();
        if (a.etat() !== depart) rates.push(`${toit} : ${nom} (annuler) : ${ecart(a.etat(), depart)}`);
        a.retablir();
        if (a.etat() !== fini) rates.push(`${toit} : ${nom} (rétablir) : ${ecart(a.etat(), fini)}`);
      }
    }
    expect(rates).toEqual([]);
    expect(joues).toBeGreaterThan(20);
  }, DELAI_ATELIER_LONG_MS);

  // « Retirer un panneau » de l'ERP (`constructeur.js::gestes.besoin`) : la pose − 1 posée dans le champ du besoin, puis validée.
  it('« Retirer un panneau » : chaque appui est un pas, Annuler rend le panneau et Rétablir le retire', async () => {
    const a = await atelier();
    const annuler = q<HTMLButtonElement>('#rp9-layout-undo');
    taper('rp9-need-input', '12');
    const douze = a.etat();
    taper('rp9-need-input', '11');
    const onze = a.etat();
    taper('rp9-need-input', '10');
    const dix = a.etat();
    expect(annuler.disabled).toBe(false);
    a.annuler();
    expect(ecart(a.etat(), onze)).toBe('');
    a.annuler();
    expect(ecart(a.etat(), douze)).toBe('');
    a.retablir(); a.retablir();
    expect(ecart(a.etat(), dix)).toBe('');
  }, 60_000);

  it('un historique vidé clôt la saisie ouverte : le réglage suivant allume Annuler', async () => {
    const a = await atelier();
    const saisir = (v: string) => { const c = champ('rp9-need-input'); c.value = v; c.dispatchEvent(new Event('input', { bubbles: true })); };
    saisir('12'); // saisie jamais validée
    a.editeur.setLayoutMode(true); // nouvelle session de disposition : l'historique repart vide
    const avant = a.etat();
    saisir('11');
    expect(q<HTMLButtonElement>('#rp9-layout-undo').disabled).toBe(false);
    a.annuler();
    expect(ecart(a.etat(), avant)).toBe('');
  }, 60_000);

  it('Ctrl+Z dans un champ ne défait aucun réglage', async () => {
    const a = await atelier();
    REGIMES['pose personnalisée'](a);
    q('[data-family="eastwest"]').click();
    const avant = a.etat();
    champ('rp9-setback-lateral').dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }));
    expect(ecart(a.etat(), avant)).toBe('');
    frapper('z');
    expect(a.etat()).not.toBe(avant);
  }, 60_000);

  for (const regime of Object.keys(REGIMES)) for (const n of [3, 4]) { // 36 graines jouées à l'écriture ; deux par régime ici, une aux boutons, une au clavier
    it(`N gestes mêlés puis N annulations rendent l’état de départ — ${regime}, graine ${n}`, async () => {
      expect(await jouer(regime, n, 10, n % 2 === 0)).toBeGreaterThan(4);
    }, 60_000);
  }
});

// N4 — « Effacer » puis « Annuler » rend tout le toit : la bulle nomme ce geste, pas un obstacle remis.
describe('N4 — la bulle nomme le toit effacé ou rétabli', () => {
  const coins: [number, number][] = [[-7.6, 33.5], [-7.5999, 33.5], [-7.5999, 33.5001]];
  const toit = snap({ vertices: coins, closed: true, obstacles: [obstacle()] });
  const vide = snap({ vertices: [], closed: false });

  it('le toit revient ou disparaît avec ses obstacles', () => {
    expect(decrireEcartObstacles(vide, toit)).toBe('toit rétabli');
    expect(decrireEcartObstacles(toit, vide)).toBe('toit effacé');
  });

  it('toit en place : seul l’obstacle est nommé', () => {
    expect(decrireEcartObstacles(snap({ vertices: coins, closed: true }), toit)).toBe('obstacle remis (cheminée)');
  });
});

// Un L 13 × 12 (aile 7 × 6) : sa pose automatique est MIXTE (par ailes).
const tracer = (coins: number[][]) => () => {
  const K = 111319.49 * Math.cos((33.5 * Math.PI) / 180);
  vi.useFakeTimers();
  for (const [x, y] of coins) {
    fakeMaps[0].fire('click', { lngLat: { lng: -7.6 + x / K, lat: 33.5 + y / 111319.49 }, point: { x: 0, y: 0 } });
    vi.advanceTimersByTime(241);
  }
  vi.useRealTimers();
  q('#rp9-finish').click();
};
const tracerL = tracer([[0, 0], [13, 0], [13, 6], [6, 6], [6, 12], [0, 12]]);
type PanEcrit = { count: number; kwc: number; panelOrientation?: string; panels: { orient?: string }[] };
const panEcrit = (a: Atelier) => (a.api.serializeLayout() as unknown as { zones: { geometry: PanEcrit }[] }).zones[0].geometry;
const texte = (id: string) => document.getElementById(id)!.textContent!;
/** Le sens que la planche serveur dessine (`planche.py` : celui du pan, sauf `mixed`) est celui de chaque module. */
const sensLus = (g: PanEcrit) => g.panels.every((p) => (g.panelOrientation === 'mixed' ? !!p.orient : !p.orient || p.orient === g.panelOrientation));

describe('pose libre mixte - le sélecteur de sens : l’écran et le document disent le même pan', () => {
  it.each(['landscape', 'portrait'])('puce « %s » : même nombre et même kWc à l’écran, au document et à la réouverture', async (sens) => {
    const a = await atelier(tracerL);
    a.editeur.setLayoutMode(true);
    a.editeur.setFreeMode(true);
    expect(panEcrit(a).panelOrientation).toBe('mixed');
    q(`[data-orient="${sens}"]`).click();
    const g = panEcrit(a);
    expect(g.panels).toHaveLength(g.count);
    expect(sensLus(g)).toBe(true);
    for (const id of ['rp9-reco-panels', 'rp9-areas-total-panels']) expect(texte(id)).toContain(`${g.count} ×`);
    expect(texte('rp9-layout-count')).toBe(String(g.count));
    expect(texte('rp9-reco-kwc')).toContain(g.kwc.toFixed(2).replace('.', ','));
    const relu = await atelier(null, a.api.serializeLayout());
    fakeMaps[0].fire('load', {});
    expect(panEcrit(relu).count).toBe(g.count);
    expect(panEcrit(relu).kwc).toBeCloseTo(g.kwc, 6);
  }, 60_000);

  it.each([
    ['13 × 12, aile 7 × 6', 'portrait', tracerL],
    ['13 × 12, aile 7 × 6', 'landscape', tracerL],
    ['16 × 14, aile 7 × 6', 'portrait', tracer([[0, 0], [16, 0], [16, 8], [9, 8], [9, 14], [0, 14]])],
    ['16 × 14, aile 7 × 6', 'landscape', tracer([[0, 0], [16, 0], [16, 8], [9, 8], [9, 14], [0, 14]])],
    ['14 × 11, aile 6 × 5', 'portrait', tracer([[0, 0], [14, 0], [14, 6], [8, 6], [8, 11], [0, 11]])],
    ['14 × 11, aile 6 × 5', 'landscape', tracer([[0, 0], [14, 0], [14, 6], [8, 6], [8, 11], [0, 11]])],
  ])('L %s : « %s » puis « Auto » rend la pose automatique d’origine', async (_toit, sens, trace) => {
    const a = await atelier(trace);
    const origine = panEcrit(a);
    a.editeur.setLayoutMode(true);
    a.editeur.setFreeMode(true);
    q(`[data-orient="${sens}"]`).click();
    q('[data-orient="auto"]').click();
    const g = panEcrit(a);
    expect([g.count, g.kwc, g.panelOrientation]).toEqual([origine.count, origine.kwc, origine.panelOrientation]);
    expect(g.panels).toHaveLength(g.count);
    expect(sensLus(g)).toBe(true);
    expect(texte('rp9-layout-count')).toBe(String(g.count));
    expect(texte('rp9-reco-kwc')).toContain(g.kwc.toFixed(2).replace('.', ','));
    const relu = await atelier(null, a.api.serializeLayout());
    fakeMaps[0].fire('load', {});
    expect([panEcrit(relu).count, panEcrit(relu).kwc]).toEqual([g.count, g.kwc]);
  }, DELAI_ATELIER_LONG_MS);

  it('un autre réglage en pose libre : le sens écrit au pan reste celui des modules tenus', async () => {
    const a = await atelier(tracerL);
    a.editeur.setLayoutMode(true);
    a.editeur.setFreeMode(true);
    q('[data-family="eastwest"]').click();
    expect(sensLus(panEcrit(a))).toBe(true);
  }, 60_000);
});
