// @vitest-environment jsdom
//
// SUITE du banc de parcours userJourneyPro11 (le banc d'origine est au plafond de 2 000 lignes) : même harnais, recopié.
// estimatorRuntimePro10Pro11.test.ts (même convention de fichier auto-suffisant).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoofTypeSelect } from '../src/lib/roofTypeSelect';
import { zoomToFitRing } from '../src/lib/roof';
import { PITCH_VIEW } from '../src/scripts/roofPro11/constants';
import { memoParCle } from '../src/scripts/roofPro11/memoParCle';
import * as THREE from 'three';

// ACAL1620 — sans WebGL la scène ne mémorise jamais le plan de pose (`renderScene` sort avant) : `ctx.layoutPlan` reste nul et
// aucun module n'existe à ombrer. Pour les cas qui le demandent (`banc.plan`), le banc mémorise le plan que l'optimiseur
// REND à la scène — les quatre écritures que `scene3d.ts::renderScene` fait en tête d'un rendu de l'optimiseur, rien d'autre.
// R26-4 — `banc.racine` : la racine Three est montée (onAdd sans moteur GL) pour lire le VRAI maillage des modules.
const banc = { plan: false, racine: false, rendus: [] as unknown[][], scenes: [] as Array<{ setCoucheElectrique(g: unknown): void }> };
vi.mock('../src/scripts/roofPro11/scene3d', async (orig) => {
  const reel = await orig<typeof import('../src/scripts/roofPro11/scene3d')>();
  type Scene = ReturnType<typeof reel.createScene3d>;
  return { ...reel, createScene3d: (ctx: Record<string, unknown>, ...r: unknown[]) => {
    const scene = (reel.createScene3d as (...x: unknown[]) => Scene)(ctx, ...r);
    if (banc.racine) { banc.scenes.push(scene); try { scene.customLayer.onAdd?.(r[0] && (r[0] as { map: never }).map, {} as never); } catch { /* aucun moteur GL : la racine, elle, est montée */ } }
    const rendre = scene.renderScene;
    scene.renderScene = (pack, grid, tiltDeg, family, maxCount, flush, occupe) => {
      if (banc.plan && !occupe) Object.assign(ctx, { layoutPlan: { pack, grid, tiltDeg, family, flush: !!flush }, layoutOptimalCount: Math.max(0, Math.min(grid.panels.length, Math.round(maxCount))), layoutState: null, layoutSel: null });
      banc.rendus.push([pack, grid, tiltDeg, maxCount, occupe && new Set(occupe)]); // Z2 — ce que la 3D a reçu
      rendre(pack, grid, tiltDeg, family, maxCount, flush, occupe);
    };
    return scene;
  } };
});

// Lot 59 — les résolutions en pente au plafond (`need` = 400, l'annonce « Le plus ») sont comptées, sans rien changer d'autre.
const solvesPente = vi.hoisted(() => ({ plafond: 0 }));
vi.mock('../src/lib/estimatorBrainV8', async (orig) => {
  const reel = await orig<typeof import('../src/lib/estimatorBrainV8')>();
  return { ...reel, solveLivePitched: (...a: Parameters<typeof reel.solveLivePitched>) => { if (a[6]?.need === 400) solvesPente.plafond++; return reel.solveLivePitched(...a); } };
});

// ── MapLibre mock : un faux Map qui capture les handlers et n'instancie AUCUN WebGL.
//    addLayer N'APPELLE PAS onAdd → le calque Three.js ne démarre jamais → sceneRoot reste
//    null → renderScene s'auto-annule. L'optimiseur + le DOM tournent quand même.
const fakeMaps: FakeMap[] = [];
class FakeMap {
  handlers: Record<string, ((e: unknown) => void)[]> = {};
  controls: unknown[] = [];
  flyToCalls: unknown[] = [];
  jumpToCalls: unknown[] = [];
  doubleClickZoom = { disable() {}, enable() {} };
  dragPan = { disable() {}, enable() {} };
  constructor(opts: Record<string, unknown> = {}) {
    this.options = opts;
    if (carteAtelier) Object.assign(this, methodesAtelier(this));
    fakeMaps.push(this);
  }
  on(ev: string, h: (e: unknown) => void) {
    (this.handlers[ev] ||= []).push(h);
    return this;
  }
  fire(ev: string, e: unknown) {
    (this.handlers[ev] || []).forEach((h) => h(e));
  }
  addControl(ctrl: unknown) { this.controls.push(ctrl); return this; }
  addLayer() { return this; }
  addSource() { return this; }
  sourceData: Record<string, unknown> = {};
  getSource(id?: string) {
    const self = this;
    return { setData(d: unknown) { if (id) self.sourceData[id] = d; } };
  }
  getLayer() { return null; }
  removeLayer() {}
  easeTo() { return this; }
  flyTo(opts: unknown) { this.flyToCalls.push(opts); return this; }
  jumpTo(opts: unknown) { this.jumpToCalls.push(opts); return this; }
  getBearing() { return 0; }
  getCanvas() { return { style: {} as Record<string, string>, width: 800, height: 600 }; }
  getContainer() { return document.getElementById('rp9-map'); }
  queryHits: Record<string, Array<{ properties: Record<string, unknown> }>> = {};
  queryRenderedFeatures(_pt: unknown, opts?: { layers?: string[] }) {
    const layer = opts?.layers?.[0];
    return (layer && this.queryHits[layer]) || [];
  }
  triggerRepaint() {}
  project() { return { x: 0, y: 0 }; }
  unproject() { return { lng: 0, lat: 0 }; }
  remove() {}
  setStyle() {}
  options: Record<string, unknown>; // ACAL2068 — les options passées au constructeur (maxZoom…)
}

// ACAL2081 — l'atelier ERP lit pitch/zoom/couches au `load` et à la fermeture : ces méthodes ne sont ajoutées qu'à ce banc
// (les parcours historiques de ce fichier gardent la FakeMap minimale).
let carteAtelier = false;
function methodesAtelier(self: FakeMap) {
  return {
  getPitch() { return 0; },
  getZoom() { return 18; },
  getLayoutProperty() { return undefined; },
  setLayoutProperty() { return self; },
  setPaintProperty() { return self; },
  setFilter() { return self; },
  setBearing() { return self; },
  setPitch() { return self; },
  getCenter() { return { lng: -7.62, lat: 33.59 }; },
  getBounds() { return { getWest: () => -7.7, getEast: () => -7.5, getSouth: () => 33.5, getNorth: () => 33.7 }; },
  getStyle() { return { layers: [], sources: {} }; },
  setMaxZoom() { return self; },
  once() { return self; },
  isMoving() { return false; },
  off() { return self; },
  resize() { return self; },
  isStyleLoaded() { return true; },
  getMaxZoom() { return 24; },
  fitBounds() { return self; },
  cameraForBounds() { return { center: { lng: -7.62, lat: 33.59 }, zoom: 19 }; },
  };
}

vi.mock('maplibre-gl', () => {
  class NavigationControl {}
  class GeolocateControl {
    geoHandlers: Record<string, ((e: unknown) => void)[]> = {};
    on(ev: string, h: (e: unknown) => void) { (this.geoHandlers[ev] ||= []).push(h); return this; }
    fire(ev: string, e: unknown) { (this.geoHandlers[ev] || []).forEach((h) => h(e)); }
  }
  class Point {
    x: number; y: number;
    constructor(x: number, y: number) { this.x = x; this.y = y; }
  }
  const MercatorCoordinate = {
    fromLngLat: () => ({ x: 0, y: 0, z: 0, meterInMercatorCoordinateUnits: () => 1e-7 }),
  };
  // Acceptation ACAL490 — un document rouvert sur un pan actif VIDE porte désormais son épingle :
  // l'atelier y plante le repère du site (marqueur inerte, comme dans estimatorRuntimePro10Pro11).
  class Marker {
    setLngLat() { return this; }
    addTo() { return this; }
    remove() { return this; }
  }
  const api = { Map: FakeMap, NavigationControl, GeolocateControl, Marker, Point, MercatorCoordinate, GeoJSONSource: class {} };
  return { default: api, ...api };
});

// Un carré de `side` mètres autour d'un point — 4 coins lng/lat pour tracer un toit.
function squareCorners(side: number, lng0 = -7.62, lat0 = 33.59): [number, number][] {
  const dLat = side / 111320;
  const dLng = side / (111320 * Math.cos((lat0 * Math.PI) / 180));
  return [
    [lng0 - dLng / 2, lat0 - dLat / 2],
    [lng0 + dLng / 2, lat0 - dLat / 2],
    [lng0 + dLng / 2, lat0 + dLat / 2],
    [lng0 - dLng / 2, lat0 + dLat / 2],
  ];
}

const ID_INPUTS = ['rp9-bill', 'rp9-address', 'rp9-need-input', 'rp9-cible-kwh', 'rp9-obs-length', 'rp9-obs-width'];
const ID_RANGES = ['rp9-tilt-range', 'rp9-pitch-range'];
const ID_BUTTONS = [
  'rp9-finish', 'rp9-clear', 'rp9-undo-point', 'rp9-need-minus', 'rp9-need-plus', 'rp9-tilt-reco',
  'rp9-obstacle', 'rp9-obstacle-clear', 'rp9-obs-delete', 'rp9-obs-plus', 'rp9-obs-minus',
  'rp9-optimum', 'rp9-optimum-apply', 'rp9-cta',
  'rp9-prod-month-prev', 'rp9-prod-month-next',
  'rp9-prod-day-prev', 'rp9-prod-day-next', 'rp9-prod-day-reset',
  'rp9-add-area',
  // W68/W69 — affinage de consommation + édition de disposition.
  'rp9-cons-toggle', 'rp9-cons-recal', 'rp9-cons-reset', 'rp9-appl-add', 'rp9-cons-seasonal-toggle',
  'rp9-layout-toggle', 'rp9-layout-plus', 'rp9-layout-minus', 'rp9-layout-reset',
];
const ID_GENERIC = [
  'rp9-map', 'rp9-status', 'rp9-bill-kwh', 'rp9-config', 'rp9-azimuth-group', 'rp9-compass-arrow',
  'rp9-area-value', 'rp9-need-note', 'rp9-tilt-value', 'rp9-obs-edit', 'rp9-obs-dims',
  'rp9-optimum-note', 'rp9-optimum-card', 'rp9-optimum-label', 'rp9-optimum-source', 'rp9-optimum-kwc',
  'rp9-optimum-panels', 'rp9-optimum-prod', 'rp9-optimum-cover', 'rp9-optimum-why',
  'rp9-flat-controls', 'rp9-flat-only', 'rp9-pitched-controls', 'rp9-pitch-value', 'rp9-pitched-note', 'rp9-facing-note',
  'rp9-reco-title', 'rp9-reco-kwc', 'rp9-reco-panels', 'rp9-reco-prod', 'rp9-reco-cover',
  'rp9-reco-savings', 'rp9-reco-why', 'rp9-reco-bifacial', 'rp9-reco-band', 'rp9-results',
  'rp9-maxline', 'rp9-compare-wrap',
  'rp9-prod-window', 'rp9-prod-scope', 'rp9-prod-month-picker', 'rp9-prod-month-label',
  'rp9-prod-day-picker', 'rp9-prod-day-label', 'rp9-prod-headline', 'rp9-prod-sub',
  'rp9-prod-graph', 'rp9-prod-source', 'rp9-prod-savings',
  'rp9-areas-window', 'rp9-areas-list', 'rp9-areas-total-panels', 'rp9-areas-total-kwc',
  'rp9-areas-total-prod', 'rp9-areas-total-savings',
  // W68/W69 — conteneurs des fenêtres conso + disposition.
  'rp9-cons-window', 'rp9-cons-panel', 'rp9-cons-total', 'rp9-cons-self', 'rp9-cons-savings',
  'rp9-cons-batt', 'rp9-cons-payback', 'rp9-cons-graph', 'rp9-cons-inputs', 'rp9-cons-month-chart',
  'rp9-cons-seasonal-controls', 'rp9-appl-ac', 'rp9-appl-ev', 'rp9-ac-watts', 'rp9-ev-note',
  'rp9-appl-note', 'rp9-appl-list',
  'rp9-layout-window', 'rp9-layout-panel', 'rp9-layout-count', 'rp9-layout-kwc', 'rp9-layout-free',
  'rp9-layout-cover', 'rp9-layout-grid', 'rp9-layout-note',
];

const CHIP_GROUPS: { attr: string; values: string[]; badge?: boolean }[] = [
  { attr: 'data-rooftype', values: ['flat', 'pitched'] },
  { attr: 'data-family', values: ['south', 'eastwest'], badge: true },
  { attr: 'data-tilt', values: ['reco', '29', '15', '10'], badge: true },
  { attr: 'data-orient', values: ['auto', 'portrait', 'landscape'], badge: true },
  { attr: 'data-azimuth', values: ['south', 'aligned'], badge: true },
  { attr: 'data-margin', values: ['keep', 'remove'], badge: true },
  { attr: 'data-pitch', values: ['15', '22', '30', '45'] },
  { attr: 'data-facing', values: ['180', '135', '225', '90', '270'] },
];

function el(tag: string, id?: string): HTMLElement {
  const e = document.createElement(tag);
  if (id) e.id = id;
  return e;
}

/** Construit un DOM minimal mais COMPLET (tous les ids/attributs que le script interroge). */
let dansCoque = false; // ACAL2081 — monte la page dans `.cal-coque` (la rangée des formes y porte `aria-pressed`)
function setupDom() {
  const grad = { addColorStop() {} };
  const ctx2d = new Proxy(
    {},
    {
      get(_t, prop) {
        if (prop === 'createLinearGradient' || prop === 'createRadialGradient' || prop === 'createPattern') return () => grad;
        if (prop === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
        if (prop === 'measureText') return () => ({ width: 0 });
        if (prop === 'canvas') return { width: 512, height: 280 };
        return () => undefined;
      },
      set() {
        return true;
      },
    },
  );
  (HTMLCanvasElement.prototype as unknown as { getContext: () => unknown }).getContext = () => ctx2d;
  document.body.innerHTML = '';
  const root = el('div');
  for (const id of ID_GENERIC) root.appendChild(el('div', id));
  for (const id of ID_INPUTS) root.appendChild(el('input', id));
  for (const id of ID_RANGES) {
    const r = el('input', id) as HTMLInputElement;
    r.type = 'range';
    root.appendChild(r);
  }
  for (const id of ID_BUTTONS) root.appendChild(el('button', id));
  // <select> de l'affinage conso (appareil, BTU, chargeur) + facteurs saisonniers.
  for (const id of ['rp9-appl-kind', 'rp9-ac-btu', 'rp9-ev-kw']) root.appendChild(el('select', id));
  for (const id of ['rp9-ac-eer', 'rp9-ac-hours', 'rp9-ev-hours', 'rp9-ev-km', 'rp9-cons-summer', 'rp9-cons-winter']) {
    root.appendChild(el('input', id));
  }
  const form = el('form', 'rp9-search');
  root.appendChild(form);
  root.appendChild(el('ul', 'rp9-suggestions'));
  for (const g of CHIP_GROUPS) {
    for (const v of g.values) {
      const b = el('button') as HTMLButtonElement;
      b.setAttribute(g.attr, v);
      b.setAttribute('aria-pressed', 'false');
      if (g.badge) {
        const badge = el('span');
        badge.className = 'rp9-reco-badge';
        badge.hidden = true;
        b.appendChild(badge);
      }
      root.appendChild(b);
    }
  }
  const scopeWrap = root.querySelector('#rp9-prod-scope');
  if (scopeWrap) {
    for (const v of ['year', 'month', 'day']) {
      const b = el('button') as HTMLButtonElement;
      b.setAttribute('data-prod-scope', v);
      b.setAttribute('aria-pressed', String(v === 'year'));
      scopeWrap.appendChild(b);
    }
  }
  const table = el('table');
  const thead = el('thead');
  for (const key of ['placedCount', 'annualKwh', 'pctOfTarget']) {
    const th = el('th');
    const btn = el('button') as HTMLButtonElement;
    btn.setAttribute('data-rp9-sort', key);
    const arrow = el('span');
    arrow.className = 'rp9-sort-arrow';
    btn.appendChild(arrow);
    th.appendChild(btn);
    thead.appendChild(th);
  }
  table.appendChild(thead);
  const tbody = el('tbody', 'rp9-compare');
  table.appendChild(tbody);
  root.appendChild(table);
  const filter = el('select', 'rp9-matrix-filter');
  root.appendChild(filter);
  // Champs du diagnostic enrichi que prefillLead pré-remplit (handoff, jamais un POST).
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
  const diag = el('details', 'diag') as HTMLDetailsElement;
  diag.appendChild(el('input', 'lf-area'));
  const orient = el('select', 'lf-orient') as HTMLSelectElement;
  for (const id of ['sud', 'sud-est', 'sud-ouest', 'est', 'ouest']) {
    const o = document.createElement('option');
    o.value = id;
    orient.appendChild(o);
  }
  diag.appendChild(orient);
  diag.appendChild(el('input', 'lf-kwc-est'));
  root.appendChild(diag);
  root.appendChild(el('div', 'simulateur'));
  if (dansCoque) root.classList.add('cal-coque');
  if (banc.racine) root.appendChild(el('button', 'rp9-heatmap-toggle')); // R26-4 — la bascule de la carte d'accès
  document.body.appendChild(root);
}

async function loadTool() {
  const mod = await import('../src/scripts/roof-tool-pro11.ts');
  return mod.initRoofToolPro8;
}

function setBill(v: string) {
  const bill = document.getElementById('rp9-bill') as HTMLInputElement;
  bill.value = v;
  bill.dispatchEvent(new window.Event('input', { bubbles: true }));
}

/** Trace un toit : 4 clics carte (timer 240 ms entre chaque) puis « Terminer ». */
function traceRoof(map: FakeMap, side = 16, lng0 = -7.62, lat0 = 33.59) {
  vi.useFakeTimers();
  for (const [lng, lat] of squareCorners(side, lng0, lat0)) {
    map.fire('click', { lngLat: { lng, lat }, point: { x: 0, y: 0 } });
    vi.advanceTimersByTime(241);
  }
  vi.useRealTimers();
  (document.getElementById('rp9-finish') as HTMLButtonElement).click();
}

/** Laisse résoudre les promesses (warming PVGIS/production async) + le débattement 280 ms. */
async function flush() {
  for (let i = 0; i < 25; i++) await Promise.resolve();
  await new Promise((r) => setTimeout(r, 350));
  for (let i = 0; i < 25; i++) await Promise.resolve();
}

const txt = (id: string) => document.getElementById(id)?.textContent ?? '';

/** Premier entier (sépare les espaces fines françaises) du texte d'un id. */
const intOf = (id: string): number => Number((txt(id).match(/[\d   ]+/)?.[0] ?? '0').replace(/[^\d]/g, ''));
/** kWc décimal (français) du texte d'un id. */
const kwcOf = (id: string): number => {
  const m = txt(id).match(/[\d   ]+(?:[.,]\d+)?/);
  return m ? Number(m[0].replace(/[   ]/g, '').replace(',', '.')) : 0;
};
/** Borne haute (le plus grand nombre) d'un texte « X – Y/an ». */
function highNum(id: string): number {
  const nums = (txt(id).match(/[\d   ]+/g) ?? []).map((s) => Number(s.replace(/[^\d]/g, ''))).filter((n) => n > 0);
  return nums.length ? Math.max(...nums) : 0;
}

/** INVARIANT D'HONNÊTETÉ universel : aucun chiffre rendu ne contient NaN/Infinity/undefined. */
function assertNoGarbage(ids: string[]) {
  for (const id of ids) {
    const s = txt(id);
    expect(s, `${id} ne doit jamais montrer NaN`).not.toMatch(/NaN/);
    expect(s, `${id} ne doit jamais montrer Infinity`).not.toMatch(/Infinity/i);
    expect(s, `${id} ne doit jamais montrer "undefined"`).not.toMatch(/undefined/);
  }
}

const RECO_IDS = ['rp9-reco-kwc', 'rp9-reco-panels', 'rp9-reco-prod', 'rp9-reco-cover', 'rp9-reco-savings', 'rp9-reco-title'];

/** Mock fetch pour les flux qui ont besoin d'une vraie production (fenêtre conso/prod) :
 *  /api/roof-production renvoie une fixture par-kWc mise à l'échelle ; /api/roof-yield un
 *  rendement plausible. Toute URL est enregistrée pour la garde « aucun POST de lead ». */
const PANEL_KWC_TEST = 0.72;
function perKwcFixture() {
  const monthly = [80, 90, 120, 140, 160, 175, 180, 170, 145, 120, 95, 75];
  const annual = monthly.reduce((a, b) => a + b, 0);
  const daysIn = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const bell = (peak: number) => {
    const out = new Array<number>(24).fill(0);
    for (let h = 6; h <= 18; h++) {
      const x = (h - 12) / 4;
      out[h] = peak * Math.exp(-0.5 * x * x);
    }
    return out;
  };
  const typicalDayByMonth: number[][] = [];
  const dailyKwhByMonth: number[] = [];
  for (let m = 0; m < 12; m++) {
    const targetDaily = monthly[m] / daysIn[m];
    const shape = bell(1);
    const shapeSum = shape.reduce((a, b) => a + b, 0);
    const k = shapeSum > 0 ? targetDaily / shapeSum : 0;
    const prof = shape.map((v) => v * k);
    typicalDayByMonth.push(prof);
    dailyKwhByMonth.push(prof.reduce((a, b) => a + b, 0));
  }
  return { annual, monthly, typicalDayByMonth, dailyKwhByMonth };
}
/** ACAL982 (revue) — rendement par kWc d'UN plan (lat, inclinaison, aspect PVGIS) : un nombre fixe, ou la table
 *  COMMITTÉE (`specificYield`) pour que les deux routes du banc répondent selon l'orientation réelle. */
type RendementBanc = number | ((lat: number, tiltDeg: number, aspect: number) => number);
function installProductionFetch(urls: string[], kwhParKwcRendement: RendementBanc = 1700) {
  const fx = perKwcFixture();
  const rendement = (lat: unknown, tilt: unknown, aspect: unknown): number =>
    typeof kwhParKwcRendement === 'number' ? kwhParKwcRendement : kwhParKwcRendement(Number(lat), Number(tilt), Number(aspect));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: { body?: string }) => {
      urls.push(url);
      const body = init?.body ? (JSON.parse(init.body) as Record<string, unknown>) : {};
      if (url.includes('/api/roof-production')) {
        const panels = Number(body.placedPanels) || 1;
        // Rendement fixe : la fixture telle quelle (inchangé) ; table : la même forme ramenée au rendement du PLAN demandé.
        const kwc = panels * PANEL_KWC_TEST * (typeof kwhParKwcRendement === 'number' ? 1 : rendement(body.lat, body.tiltDeg, body.aspect) / fx.annual);
        return {
          ok: true,
          json: async () => ({
            ok: true,
            source: 'pvgis',
            cacheHit: false,
            placedPanels: panels,
            panelKwc: PANEL_KWC_TEST,
            placedKwc: panels * PANEL_KWC_TEST,
            annualKwh: fx.annual * kwc,
            monthlyKwh: fx.monthly.map((v) => v * kwc),
            dailyKwhByMonth: fx.dailyKwhByMonth.map((v) => v * kwc),
            typicalDayByMonth: fx.typicalDayByMonth.map((prof) => prof.map((v) => v * kwc)),
            specificDate: null,
          }),
        } as unknown as Response;
      }
      const legs = (body.legs as { kwc?: number; tiltDeg?: number; aspect?: number }[]) || [];
      const annual = legs.reduce((a, lg) => a + (lg.kwc || 1) * rendement(body.lat, lg.tiltDeg, lg.aspect), 0);
      return { ok: true, json: async () => ({ ok: true, annualKwh: annual }) } as unknown as Response;
    }),
  );
}

/** Garde : AUCUNE requête vers une route lead / simulation (handoff, jamais un POST). */
function assertNoLeadPost() {
  const f = fetch as unknown as { mock?: { calls: unknown[][] } };
  if (!f.mock) return;
  for (const c of f.mock.calls) {
    const url = String(c[0]);
    expect(url, 'la preview ne POSTe JAMAIS de lead').not.toContain('/api/preview-lead');
    expect(url, 'la preview ne POSTe JAMAIS de simulation').not.toContain('/api/simulate');
  }
}

const copie = <T>(d: T): T => JSON.parse(JSON.stringify(d)) as T;
type Api = import('../src/scripts/roofPro11/types').RoofToolApi;

describe('suite pro-11 — ACAL1422 : « Créer le toit » 12,4 × 8,6 en atelier ERP', () => {
  let inactifs: Array<() => void> = [];
  beforeEach(() => {
    fakeMaps.length = 0;
    inactifs = [];
    setupDom();
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network'))));
    carteAtelier = true;
    const carte = document.getElementById('rp9-map')!;
    Object.defineProperty(carte, 'clientWidth', { value: 1440, configurable: true });
    Object.defineProperty(carte, 'clientHeight', { value: 900, configurable: true });
  });
  afterEach(() => {
    carteAtelier = false;
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('ACAL1422 — « Créer le toit » 12,4 × 8,6 : la carte reste en Plan, le toit est cadré (≥ 40 pour cent), la barre d’état le dit', async () => {
    vi.resetModules();
    const init = await loadTool();
    let api: Api | null = null;
    init({
      maptilerKey: 'test', reducedMotion: true, roofType: createRoofTypeSelect(document), chiffrage: null,
      onApiReady: (a) => { api = a; },
    } as Parameters<typeof init>[0]);
    (fakeMaps[0] as unknown as { once: (ev: string, h: () => void) => unknown }).once = function (ev, h) { if (ev === 'idle') inactifs.push(h); return this; };
    fakeMaps[0].fire('load', {});
    api!.cadrerToit({ margesPx: { haut: 88, gauche: 108, droite: 416, bas: 84 } } as never);
    const cotes = document.getElementById('rp9-toit-cotes')!;
    const champs = Array.from(cotes.querySelectorAll<HTMLInputElement>('input'));
    for (const [i, v] of ['12,4', '8,6', '0'].entries()) {
      champs[i].value = v;
      champs[i].dispatchEvent(new Event('input', { bubbles: true }));
    }
    const avant = fakeMaps[0].jumpToCalls.length;
    Array.from(cotes.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent === 'Créer le toit')!.click();
    await flush();
    expect(txt('rp9-status')).toBe('Toit créé : 12,4 × 8,6 m.');
    const poses = fakeMaps[0].jumpToCalls as Array<{ zoom?: number; pitch?: number }>;
    expect(poses.length, 'le toit est cadré').toBeGreaterThan(avant);
    const dernier = poses.at(-1)!;
    expect(dernier.pitch ?? 0, 'la carte reste en Plan').toBe(0);
    const mParPx = (40075016.686 * Math.cos((33.59 * Math.PI) / 180)) / (512 * 2 ** dernier.zoom!);
    expect(12.4 / mParPx / 1440, 'toit de 12,4 m ≥ 40 % de la largeur').toBeGreaterThanOrEqual(0.4);
    expect(inactifs.length, 'la caméra de l’hôte attend `idle`').toBeGreaterThan(0);
  }, 300000);
});

// ── Boot neuf (module rechargé) avec ou sans document rouvert — recopié de userJourneyPro11.test.ts.
type Doc = Record<string, unknown> & { result: { annualKwh: number }; zones: Array<{ vertices: [number, number][] }> };
async function bootSuite(hydrate?: Record<string, unknown>, extra: Record<string, unknown> = {}): Promise<() => Api> {
  setupDom();
  fakeMaps.length = 0;
  vi.resetModules();
  document.body.appendChild(el('button', 'rp9-shade-add'));
  const { avantBoot, ...reste } = extra as { avantBoot?: () => void }; avantBoot?.(); // ACAL780 (lot 62) — DOM d'hôte posé avant le boot
  const init = await loadTool();
  let api: Api | null = null;
  init({
    maptilerKey: 'test', reducedMotion: true, roofType: createRoofTypeSelect(document),
    ...(hydrate ? { hydrate: hydrate as never } : {}),
    ...(reste as object),
    onApiReady: (a) => { api = a; },
  });
  fakeMaps[0].fire('load', {});
  return () => api!;
}
const rouvrirSuite = (doc: unknown, id: number) =>
  bootSuite({ devis: { id, geometrie: { roof_layout: copie(doc) }, cibleVendue: false } });
async function exempleContrat(): Promise<Record<string, unknown>> {
  // ACAL2167 — l'exemple du contrat, pans à l'échelle d'un toit (le harnais partagé : sinon, des mètres lus comme des degrés, écartés).
  const { exempleRoofLayoutV2 } = await import('../src/scripts/roofPro11/harnaisDocument');
  return exempleRoofLayoutV2();
}

describe('suite pro-11 — ACAL1405 : la mesure d’une ombre après réouverture n’exige plus de retaper la date', () => {
  beforeEach(() => {
    fakeMaps.length = 0;
    setupDom();
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network'))));
    Object.assign(FakeMap.prototype, { resize() { return this; }, once() { return this; } });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('ACAL1405 — rouvert avec date et source de la photo : armer une ombre et cliquer ne redemande pas la date', async () => {
    const exemple = await exempleContrat();
    const doc = { ...exemple, imageCapture: { date: '2026-06-21', source: 'page du fournisseur' } };
    const enCours = rouvrirSuite(doc, 15);
    const heure = document.createElement('input'); heure.id = 'rp9-shade-hour';
    const valeurHeure = document.createElement('p'); valeurHeure.id = 'rp9-shade-hour-value';
    document.body.append(heure, valeurHeure);
    const api = await enCours;
    expect((document.getElementById('rp9-image-date') as HTMLInputElement).value).toBe('2026-06-21');
    heure.value = '10';
    heure.dispatchEvent(new Event('input', { bubbles: true }));
    (document.getElementById('rp9-shade-add') as HTMLButtonElement).click();
    const [[lng, lat]] = [(api().serializeLayout() as Doc).zones[0].vertices[0]];
    fakeMaps[0].fire('click', { lngLat: { lng, lat }, point: { x: 0, y: 0 }, preventDefault() {} });
    const statut = txt('rp9-status');
    expect(statut, 'la mesure démarre : le pied de l’ombre est posé').toContain('Pied posé');
    expect(statut).not.toContain('Renseignez la date de la photo');
    expect(statut).not.toContain('Renseignez l’heure');
  }, 120000);
});

describe('suite pro-11 — ACAL1503 : un toit plat 3 × 1,5 m, retraits de la société, enregistré puis rechargé', () => {
  const TABLE = { degagements: { retraits_par_arete: [
    { type: 'rive', retrait_m: 0.8 }, { type: 'egout', retrait_m: 0.4 }, { type: 'faitage', retrait_m: 0.2 },
  ] } };
  beforeEach(() => {
    fakeMaps.length = 0;
    setupDom();
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network'))));
    Object.assign(FakeMap.prototype, { resize() { return this; }, once() { return this; }, getCenter() { return { lng: -7.62, lat: 33.59 }; } });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it('ACAL1503 — rechargé : le toit est fermé, la note dit la même phrase, aucune erreur, le document n’est pas réécrit', async () => {
    const erreurs = vi.spyOn(console, 'error').mockImplementation(() => {});
    const reglages = { reglagesAtelier: TABLE };
    const api = await bootSuite(undefined, reglages);
    setBill('3000');
    const cotes = document.getElementById('rp9-toit-cotes')!;
    const champs = Array.from(cotes.querySelectorAll<HTMLInputElement>('input'));
    for (const [i, v] of ['3', '1,5', '0'].entries()) {
      champs[i].value = v;
      champs[i].dispatchEvent(new Event('input', { bubbles: true }));
    }
    document.querySelector<HTMLButtonElement>('[data-rooftype="flat"]')!.click();
    Array.from(cotes.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent === 'Créer le toit')!.click();
    await flush();
    const phrase = (id: string) => txt(id).match(/Aucun module[^.]*(?:\.\d+[^.]*)*?de large\./)?.[0] ?? '';
    const noteAvant = phrase('rp9-need-note');
    const doc = copie(api().serializeLayout() as Doc);
    expect(doc.zones.length).toBe(1);

    const rouvert = await bootSuite({ devis: { id: 21, geometrie: { roof_layout: copie(doc) }, cibleVendue: false } }, reglages);
    await flush();
    expect((document.getElementById('rp9-finish') as HTMLButtonElement).disabled, 'le tracé n’est plus à terminer').toBe(true);
    expect(noteAvant, 'la note nomme les retraits').toContain('Aucun module : les retraits');
    expect(phrase('rp9-need-note'), 'même phrase « Aucun module… » avant et après').toBe(noteAvant);
    expect(erreurs, 'aucune erreur console au rechargement').not.toHaveBeenCalled();
    // Seules la provenance (devis ouvert) et son numéro changent : tout le reste du document est identique.
    const relu = copie(rouvert().serializeLayout() as Doc);
    expect({ ...relu, devisId: doc.devisId, source: doc.source }, 'l’ouverture ne réécrit pas le document').toEqual(doc);
  }, 300000);
});

describe('suite pro-11 — ACAL1618 : taper une cible au-delà du toit bascule la pose dans le sens annoncé', () => {
  beforeEach(() => {
    fakeMaps.length = 0;
    setupDom();
    installProductionFetch([]);
    Object.assign(FakeMap.prototype, { resize() { return this; }, once() { return this; }, getCenter() { return { lng: -7.62, lat: 33.59 }; } });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('ACAL1618 — toit plat 12 × 8 m, cible énorme tapée : la phrase dit le sens, la pose prend ce sens et ce nombre', async () => {
    const api = await bootSuite();
    setBill('3000');
    const cotes = document.getElementById('rp9-toit-cotes')!;
    const champs = Array.from(cotes.querySelectorAll<HTMLInputElement>('input'));
    for (const [i, v] of ['12', '8', '0'].entries()) {
      champs[i].value = v;
      champs[i].dispatchEvent(new Event('input', { bubbles: true }));
    }
    Array.from(cotes.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent === 'Créer le toit')!.click();
    await flush();
    const champ = document.getElementById('rp9-cible-kwh') as HTMLInputElement;
    champ.value = '900000000';
    champ.dispatchEvent(new window.Event('input', { bubbles: true }));
    await flush();
    const m = txt('rp9-need-note').match(/^Le toit donne au plus [\d\s  ]+ kWh\/an avec ([\d\s  ]+) panneaux en (portrait|paysage)/);
    expect(m, txt('rp9-need-note')).not.toBeNull();
    const n = Number(m![1].replace(/[^\d]/g, ''));
    const zone = (api().serializeLayout() as unknown as { zones: Array<Record<string, unknown>> }).zones[0];
    expect(zone.neededPanels, 'le besoin du pan = le maximum annoncé').toBe(n);
    expect(intOf('rp9-reco-panels'), 'la pose compte autant de panneaux que la phrase').toBe(n);
    expect(txt('rp9-reco-title'), 'la pose est dans le sens annoncé').toMatch(new RegExp(`· ${m![2]}$`));
    expect(n, 'le maximum est celui des deux sens').toBeGreaterThanOrEqual(10);
  }, 300000);
});

describe('suite pro-11 — ACAL1501 : la pastille « Panneaux » lit le même kWh/an avant, après rechargement et après le rendement', () => {
  beforeEach(() => {
    fakeMaps.length = 0;
    setupDom();
    Object.assign(FakeMap.prototype, { resize() { return this; }, once() { return this; }, getCenter() { return { lng: -7.62, lat: 33.59 }; } });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('ACAL1501 — toit plat 10 × 7 m, 6 panneaux, cheminée de 3 m : trois lectures égales de #rp9-reco-prod', async () => {
    installProductionFetch([]);
    // Rendement d'hiver (nov.–fév. ×4) : la cheminée ne pèse pas comme sur la forme du repli, donc la pondération se voit.
    const k = (m: number) => ([0, 1, 10, 11].includes(m) ? 4 : 1);
    const brut = globalThis.fetch;
    const hiver = async (...a: Parameters<typeof fetch>): Promise<Response> => {
      const rep = await brut(...a);
      if (!String(a[0]).includes('/api/roof-production')) return rep;
      const j = (await rep.json()) as Record<string, number[] & number[][]> & { annualKwh: number };
      const monthlyKwh = j.monthlyKwh.map((v, m) => v * k(m));
      return { ok: true, json: async () => ({ ...j, monthlyKwh, annualKwh: monthlyKwh.reduce((x, y) => x + y, 0),
        dailyKwhByMonth: j.dailyKwhByMonth.map((v, m) => v * k(m)), typicalDayByMonth: j.typicalDayByMonth.map((p, m) => p.map((v) => v * k(m))) }) } as unknown as Response;
    };
    vi.stubGlobal('fetch', vi.fn(hiver));
    const api0 = await bootSuite();
    setBill('3000');
    const cotes = document.getElementById('rp9-toit-cotes')!;
    const champs = Array.from(cotes.querySelectorAll<HTMLInputElement>('input'));
    for (const [i, v] of ['10', '7', '0'].entries()) {
      champs[i].value = v;
      champs[i].dispatchEvent(new Event('input', { bubbles: true }));
    }
    Array.from(cotes.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent === 'Créer le toit')!.click();
    await flush();
    const besoin = document.getElementById('rp9-need-input') as HTMLInputElement;
    besoin.value = '6';
    besoin.dispatchEvent(new Event('input', { bubbles: true }));
    await flush();
    const lectureNue = intOf('rp9-reco-prod');
    const nue = copie(api0().serializeLayout() as Doc);
    const dLat = 1 / 111320, dLng = 1 / (111320 * Math.cos((33.59 * Math.PI) / 180));
    const avecCheminee = copie(nue) as Doc & { zones: Array<Record<string, unknown>> };
    avecCheminee.zones[0].obstacles = [{ id: 'ch-1', centerLng: -7.62 + 0 * dLng, centerLat: 33.59 - 1.5 * dLat, lengthM: 1, widthM: 1, heightM: 3, type: 'cheminee' }];

    const session = await rouvrirSuite(avecCheminee, 31);
    await flush();
    const lectureSession = intOf('rp9-reco-prod');
    expect(lectureSession, 'la cheminée de 3 m retire de la production').toBeLessThan(lectureNue);
    const enregistre = copie(session().serializeLayout() as Doc & { shading12x24: number[][] });
    // Oracle indépendant : le facteur d'ombrage annuel pesé par le rendement d'hiver du banc (jamais par la forme du repli).
    const fx = perKwcFixture();
    const mensuel = fx.monthly.map((v, m) => v * k(m));
    const profil = { ok: true, source: 'pvgis', placedKwc: 1, annualKwh: mensuel.reduce((x, y) => x + y, 0), monthlyKwh: mensuel,
      dailyKwhByMonth: fx.dailyKwhByMonth.map((v, m) => v * k(m)), typicalDayByMonth: fx.typicalDayByMonth.map((p, m) => p.map((v) => v * k(m))) };
    const { annualShadeFactor } = await import('../src/lib/shadingEngine');
    const facteur = annualShadeFactor(profil as never, (enregistre as { shading12x24: number[][] }).shading12x24, 33.59);
    expect(facteur, 'l’ombre de la cheminée est bien comptée').toBeLessThan(0.99);
    expect(lectureSession / lectureNue, 'la pastille perd exactement l’ombrage pesé par le rendement').toBeCloseTo(facteur, 3);

    // Rechargement : la réponse du rendement est RETENUE tant que la première lecture n'est pas faite.
    let liberer: () => void = () => {};
    const porte = new Promise<void>((ok) => { liberer = ok; });
    const reponse = hiver;
    vi.stubGlobal('fetch', vi.fn(async (...a: Parameters<typeof fetch>) => { await porte; return reponse(...a); }));
    await rouvrirSuite(enregistre, 32);
    await flush();
    const avantRendement = intOf('rp9-reco-prod');
    liberer();
    vi.useFakeTimers();
    vi.advanceTimersByTime(15000);
    vi.useRealTimers();
    await flush();
    const apresRendement = intOf('rp9-reco-prod');
    // Avant la réponse, la pastille est l'estimation « table par latitude » (autre nature, autre étiquette) : sa valeur
    // diffère de la production servie ; elle n'est donc pas comparée ici (voir le rapport).
    expect(avantRendement, 'avant le rendement : une estimation lue').toBeGreaterThan(0);
    expect(apresRendement, 'après rechargement et rendement : le kWh/an de la session de pose').toBe(lectureSession);
    vi.useFakeTimers();
    vi.advanceTimersByTime(15000);
    vi.useRealTimers();
    await flush();
    expect(intOf('rp9-reco-prod'), 'à t + 15 s la pastille ne bouge plus').toBe(lectureSession);
  }, 300000);
});

describe('suite pro-11 — ACAL1407 : la même perte d’ombrage dans la note et la bande « Année 1 », après « Effacer les ombres »', () => {
  beforeEach(() => {
    fakeMaps.length = 0;
    setupDom();
    installProductionFetch([]);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('ACAL1407 — ombre de 30 m, « Effacer les ombres », poteau : la bande lit le kWh du document, la note la perte du seul poteau', async () => {
    const E = await import('../src/scripts/roofPro11/environment');
    const enCours = bootSuite();
    const heure = document.createElement('input'); heure.id = 'rp9-shade-hour'; heure.value = '10.5';
    const note = document.createElement('p'); note.id = 'rp9-shade-note';
    document.body.append(heure, note, el('button', 'rp9-shade-clear'));
    const api = await enCours;
    setBill('3000');
    traceRoof(fakeMaps[0]);
    await flush();
    for (const [id, v] of [['rp9-image-date', '2026-06-21'], ['rp9-image-date-source', 'page du fournisseur']] as const) {
      const c = document.getElementById(id) as HTMLInputElement;
      c.value = v;
      c.dispatchEvent(new Event('input', { bubbles: true }));
      c.dispatchEvent(new Event('change', { bubbles: true }));
    }
    heure.dispatchEvent(new Event('input', { bubbles: true }));
    const dLat = 1 / 111320;
    (document.getElementById('rp9-shade-add') as HTMLButtonElement).click();
    fakeMaps[0].fire('click', { lngLat: { lng: -7.62, lat: 33.59 - 12 * dLat }, point: { x: 0, y: 0 }, preventDefault() {} });
    fakeMaps[0].fire('click', { lngLat: { lng: -7.62, lat: 33.59 + 18 * dLat }, point: { x: 0, y: 0 }, preventDefault() {} });
    await flush();
    expect(txt('rp9-status')).toContain('Obstacle ajouté');
    expect(note.textContent, 'avant « Effacer » : l’ombre de 30 m pèse lourd').not.toContain('perte : moins de 1 %');
    (document.getElementById('rp9-shade-clear') as HTMLButtonElement).click();
    heure.dispatchEvent(new Event('input', { bubbles: true }));
    await flush();
    const lireAn1 = () => Number((txt('rp9-reco-band').match(/Année 1 ~([\d\s\u00a0\u202f]+) kWh\/an/)?.[1] ?? '').replace(/[^\d]/g, ''));
    const an1SansOmbre = lireAn1();
    expect(an1SansOmbre, 'bande « Année 1 » sans aucune ombre : un kWh lisible').toBeGreaterThan(0);
    const poteau = E.withPoleDiameter(E.withEnvHeight(E.newEnvironmentObject('env-1', 'poteau', [-7.61996, 33.59]), 8), 1.5);
    api().appliquerSection('environment', copie([poteau]));
    heure.dispatchEvent(new Event('input', { bubbles: true }));
    await flush();
    const doc = copie(api().serializeLayout() as Doc & { shading12x24: number[][] | null });
    // La bande « Année 1 » lit le kWh du document (même nombre, arrondi), pas celui de l'ombre effacée.
    const an1 = Number((txt('rp9-reco-band').match(/Année 1 ~([\d\s\u00a0\u202f]+) kWh\/an/)?.[1] ?? '').replace(/[^\d]/g, ''));
    expect(an1, 'bande « Année 1 » = kWh du document').toBe(Math.round(doc.result.annualKwh));
    // La note dit la perte du seul poteau : 1 − facteur annuel de la matrice enregistrée, pesé par le rendement servi.
    const fx = perKwcFixture();
    const profil = { ok: true, source: 'pvgis', placedKwc: 1, annualKwh: fx.annual, monthlyKwh: fx.monthly, dailyKwhByMonth: fx.dailyKwhByMonth, typicalDayByMonth: fx.typicalDayByMonth };
    const { annualShadeFactor } = await import('../src/lib/shadingEngine');
    const { textePerteOmbrage } = await import('../src/scripts/roofPro11/verdictOmbrage');
    const facteur = annualShadeFactor(profil as never, doc.shading12x24!, 33.59);
    expect(1 - facteur, 'le poteau seul : quelques pour cent au plus').toBeLessThan(0.05);
    const attendu = textePerteOmbrage(facteur);
    expect(attendu, 'le poteau pèse au moins un peu').not.toBeNull();
    expect(note.textContent).toContain(attendu!);
    // Le lien : le kWh de la bande baisse avec le poteau, du même rapport que la perte dite par la note.
    expect(an1, 'avec le poteau la bande « Année 1 » perd du kWh').toBeLessThan(an1SansOmbre);
    expect(an1 / an1SansOmbre, 'rapport des deux bandes = facteur annuel dit par la note').toBeCloseTo(facteur, 3);
  }, 300000);
});

describe('suite pro-11 — ACAL546 : les écouteurs du tableau « Comparer les poses » (tri par en-tête, filtre par orientation)', () => {
  beforeEach(() => {
    fakeMaps.length = 0;
    setupDom();
    installProductionFetch([]);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('ACAL546 — un clic sur l’en-tête inverse l’ordre des lignes peintes ; le select ne garde que le groupe choisi', async () => {
    const enCours = bootSuite();
    await enCours;
    setBill('3000');
    traceRoof(fakeMaps[0]);
    await flush();
    const lignes = () => Array.from(document.querySelectorAll<HTMLElement>('#rp9-compare tr'));
    // Le gagnant est épinglé en tête : l'ordre trié se lit sur les lignes suivantes.
    const kwhDuReste = () => lignes().slice(1).map((tr) => Number((tr.querySelectorAll('td')[3].textContent ?? '').replace(/[^\d]/g, '')));
    const idsDuReste = () => lignes().slice(1).map((tr) => tr.dataset.id);
    const tous = lignes().length;
    expect(tous, 'le tableau est peint avec plusieurs poses').toBeGreaterThan(3);
    const entete = document.querySelector<HTMLElement>('[data-rp9-sort="annualKwh"]')!;
    // Tri : on joue le VRAI clic ; l'ordre peint se retourne au second clic.
    entete.click();
    const premier = kwhDuReste();
    const idsPremier = idsDuReste();
    entete.click();
    const second = kwhDuReste();
    expect(new Set(premier).size, 'les kWh des poses diffèrent (sinon le tri ne se voit pas)').toBeGreaterThan(2);
    const croissant = (v: number[]) => v.every((x, i) => i === 0 || x >= v[i - 1]);
    const decroissant = (v: number[]) => v.every((x, i) => i === 0 || x <= v[i - 1]);
    expect(croissant(premier) !== croissant(second) && decroissant(premier) !== decroissant(second), 'les deux clics donnent deux sens opposés').toBe(true);
    expect(second, 'second clic = ordre inverse du premier').toEqual([...premier].reverse());
    expect(idsDuReste(), 'les lignes ont réellement changé de place').not.toEqual(idsPremier);
    // Filtre : on CHANGE le vrai select.
    const select = document.getElementById('rp9-matrix-filter') as HTMLSelectElement;
    const groupes = Array.from(select.options).map((o) => o.value).filter((v) => v !== 'all');
    expect(groupes.length, 'au moins deux groupes d’orientation').toBeGreaterThan(1);
    select.value = groupes[0];
    select.dispatchEvent(new Event('change', { bubbles: true }));
    const filtrees = lignes();
    expect(filtrees.length, 'le groupe choisi ne garde qu’une partie des lignes').toBeLessThan(tous);
    expect(filtrees.length).toBeGreaterThan(0);
    expect(select.value).toBe(groupes[0]);
    select.value = 'all';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    expect(lignes().length, '« Toutes » rend toutes les lignes').toBe(tous);
  }, 300000);
});

// ACAL1902 (persistance) — des retraits SAISIS dans les champs (latéral, extrémité, acrotère à 2 m) retirent des panneaux
// d'un plat 10 × 7 m ; le document enregistré porte `setbacksM`, et l'outil rouvert sur ce document (hydratation →
// `setbacks` lu par le pavage) repave avec ces retraits : mêmes comptes, dans la pose comme dans « Comparer les poses ».
describe('suite pro-11 — ACAL1902 : les retraits saisis survivent à la réouverture (setbacksM)', () => {
  beforeEach(() => {
    fakeMaps.length = 0;
    setupDom();
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network'))));
    Object.assign(FakeMap.prototype, { resize() { return this; }, once() { return this; }, getCenter() { return { lng: -7.62, lat: 33.59 }; } });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  const maxBalayage = () => Math.max(0, ...Array.from(document.querySelectorAll('#rp9-compare tr'))
    .map((tr) => Number((tr.querySelector('td')?.textContent ?? '').replace(/[^\d]/g, '')) || 0));
  const saisirRetraits = (v: string) => {
    for (const id of ['rp9-setback-lateral', 'rp9-setback-extremity', 'rp9-setback-parapet']) {
      const champ = document.getElementById(id) as HTMLInputElement;
      champ.value = v;
      champ.dispatchEvent(new Event('change', { bubbles: true }));
    }
  };
  /** Le pan relu est repavé (re-clic sur la marge gardée, comme un réglage changé) : ce sont les retraits relus qui comptent. */
  const repaver = () => document.querySelector<HTMLButtonElement>('[data-margin="keep"]')!.click();

  it('W3d — un clic d’orientation garde la marge montrée ; un retrait saisi la remet à « Garder »', async () => {
    await bootSuite();
    setBill('6000');
    const marge = () => document.querySelector('[data-margin][aria-pressed="true"]')?.getAttribute('data-margin');
    const clic = async (s: string) => { document.querySelector<HTMLButtonElement>(s)!.click(); await flush(); };
    const cotes = document.getElementById('rp9-toit-cotes')!;
    const champs = Array.from(cotes.querySelectorAll<HTMLInputElement>('input'));
    for (const [i, v] of ['12', '9', '0'].entries()) { champs[i].value = v; champs[i].dispatchEvent(new Event('input', { bubbles: true })); }
    await clic('[data-rooftype="flat"]');
    Array.from(cotes.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent === 'Créer le toit')!.click();
    await flush();
    expect(marge(), 'le toit neuf est posé en pleine rive').toBe('remove');
    for (const s of ['[data-family="eastwest"]', '[data-family="south"]', '[data-azimuth="aligned"]']) {
      await clic(s);
      expect(marge(), s).toBe('remove');
    }
    saisirRetraits('1');
    await flush();
    expect(marge(), 'en saisir un la choisit').toBe('keep');
  }, 300000);

  it('N1 — un retrait saisi est gardé, même égal au défaut (0,5 m) : jamais « Pleine rive » toute seule', async () => {
    await bootSuite();
    setBill('6000');
    const marge = () => document.querySelector('[data-margin][aria-pressed="true"]')?.getAttribute('data-margin');
    const cotes = document.getElementById('rp9-toit-cotes')!;
    const champs = Array.from(cotes.querySelectorAll<HTMLInputElement>('input'));
    for (const [i, v] of ['12', '9', '0'].entries()) { champs[i].value = v; champs[i].dispatchEvent(new Event('input', { bubbles: true })); }
    document.querySelector<HTMLButtonElement>('[data-rooftype="flat"]')!.click();
    Array.from(cotes.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent === 'Créer le toit')!.click();
    await flush();
    const lateral = async (v: string) => {
      const champ = document.getElementById('rp9-setback-lateral') as HTMLInputElement;
      champ.value = v;
      champ.dispatchEvent(new Event('change', { bubbles: true }));
      await flush();
    };
    expect(marge()).toBe('remove');
    await lateral('0,5');
    expect(marge(), '0,5 tapé dès le départ').toBe('keep');
    const garde = intOf('rp9-reco-panels');
    await lateral('0,6');
    await lateral('0,5');
    expect(marge(), '0,6 puis 0,5').toBe('keep');
    expect(intOf('rp9-reco-panels'), 'la pose de « Garder » à 0,5').toBe(garde);
    const note = () => document.getElementById('rp9-setback-note')!;
    expect(note().hidden).toBe(false);
    document.querySelector<HTMLButtonElement>('[data-margin="remove"]')!.click();
    await flush();
    expect(document.getElementById('rp9-setback-marge')!.textContent).toContain('aucun retrait');
    expect(note().hidden, 'jamais « Retraits appliqués » en pleine rive').toBe(true);
    await lateral('0,5');
    expect(marge(), 'retapé à l’identique en pleine rive').toBe('keep');
    expect(note().hidden).toBe(false);
    for (const [frappe, affiche] of [['0.3', '0,3'], [' 0.45 ', ' 0,45 '], ['abc.', 'abc.']]) { // N5 — à la validation, à la virgule
      await lateral(frappe);
      expect((document.getElementById('rp9-setback-lateral') as HTMLInputElement).value, frappe).toBe(affiche);
    }
  }, 300000);

  it('ACAL1902 — plat 10 × 7 m, retraits saisis à 2 m : moins de panneaux, document à 2 m, rouvert ⇒ mêmes comptes pose et balayage', async () => {
    const api = await bootSuite();
    setBill('3000');
    const cotes = document.getElementById('rp9-toit-cotes')!;
    const champs = Array.from(cotes.querySelectorAll<HTMLInputElement>('input'));
    for (const [i, v] of ['10', '7', '0'].entries()) {
      champs[i].value = v;
      champs[i].dispatchEvent(new Event('input', { bubbles: true }));
    }
    document.querySelector<HTMLButtonElement>('[data-rooftype="flat"]')!.click();
    Array.from(cotes.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent === 'Créer le toit')!.click();
    await flush();
    const sansRetrait = intOf('rp9-reco-panels');
    saisirRetraits('2');
    await flush();
    const pose = intOf('rp9-reco-panels');
    const balayage = maxBalayage();
    expect(pose, 'les retraits à 2 m retirent des panneaux').toBeLessThan(sansRetrait);
    expect(pose).toBeGreaterThan(0);
    expect(balayage, 'le balayage compte aussi des panneaux').toBeGreaterThan(0);
    const doc = copie(api().serializeLayout() as Doc) as Doc & { setbacksM: Record<string, number> };
    expect(doc.setbacksM).toMatchObject({ lateralM: 2, extremityM: 2, parapetM: 2 });

    const rouvert = await bootSuite({ devis: { id: 22, geometrie: { roof_layout: copie(doc) }, cibleVendue: false } });
    await flush();
    // Le champ rouvert dit le retrait que le pavage applique (il restait à 0,5, la valeur de démarrage).
    for (const id of ['rp9-setback-lateral', 'rp9-setback-extremity', 'rp9-setback-parapet']) {
      expect(Number((document.getElementById(id) as HTMLInputElement).value), id).toBe(2);
    }
    repaver();
    await flush();
    expect(intOf('rp9-reco-panels'), 'rouvert et repavé : même pose').toBe(pose);
    expect(maxBalayage(), 'rouvert : même balayage').toBe(balayage);
    expect((rouvert().serializeLayout() as unknown as { setbacksM: unknown }).setbacksM).toEqual(doc.setbacksM);
  }, 300000);

  it('W3b — les champs de retrait s’écrivent à la virgule, à l’ouverture comme à la réouverture', async () => {
    const champ = (id: string) => (document.getElementById(`rp9-setback-${id}`) as HTMLInputElement).value;
    const api = await bootSuite();
    for (const id of ['lateral', 'extremity', 'parapet', 'joint']) expect(champ(id), id).not.toContain('.');
    const doc = copie(api().serializeLayout() as Doc) as Doc & { setbacksM?: unknown };
    doc.setbacksM = { lateralM: 1.25, extremityM: 0.6, parapetM: 0.6, jointM: 0 };
    await bootSuite({ devis: { id: 23, geometrie: { roof_layout: doc }, cibleVendue: false } });
    await flush();
    expect([champ('lateral'), champ('extremity'), champ('parapet'), champ('joint')]).toEqual(['1,25', '0,6', '0,6', '0']);
  }, 120000);
});

// ── Toit plat 10 × 7 m posé par « Créer le toit » (6 modules) : le document sérialisé sert de base aux cas ci-dessous.
async function documentToitPlat(): Promise<Doc & { zones: Array<Record<string, unknown>> }> {
  const api = await bootSuite();
  setBill('3000');
  const cotes = document.getElementById('rp9-toit-cotes')!;
  const champs = Array.from(cotes.querySelectorAll<HTMLInputElement>('input'));
  for (const [i, v] of ['10', '7', '0'].entries()) {
    champs[i].value = v;
    champs[i].dispatchEvent(new Event('input', { bubbles: true }));
  }
  document.querySelector<HTMLButtonElement>('[data-rooftype="flat"]')!.click();
  Array.from(cotes.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent === 'Créer le toit')!.click();
  await flush();
  const besoin = document.getElementById('rp9-need-input') as HTMLInputElement;
  besoin.value = '6';
  besoin.dispatchEvent(new Event('input', { bubbles: true }));
  await flush();
  return copie(api().serializeLayout()) as Doc & { zones: Array<Record<string, unknown>> };
}

// ACAL533 — le tableau « Objets du site » monté par la VRAIE entrée (`roof-tool-pro11.ts`, `monterObjetsSite` branché sur
// `selectArea` et `obstaclesUi.selectObstacle`) : un clic sur la ligne d'un obstacle de l'AUTRE pan active ce pan puis
// ouvre le panneau d'édition de cet obstacle. Mutants : `selectArea` ou `selectObstacle` inerte au branchement ⇒ rouge.
describe('suite pro-11 — ACAL533 : un clic dans « Objets du site » active le pan de l’obstacle et l’ouvre', () => {
  beforeEach(() => {
    fakeMaps.length = 0;
    setupDom();
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network'))));
    Object.assign(FakeMap.prototype, { resize() { return this; }, once() { return this; }, getCenter() { return { lng: -7.62, lat: 33.59 }; } });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('ACAL533 — deux pans, un obstacle chacun : la ligne de l’autre pan active ce pan et ouvre l’édition de son obstacle', async () => {
    const base = await documentToitPlat();
    const pan = base.zones[0] as Record<string, unknown> & { id: string; vertices: [number, number][] };
    const [lng0, lat0] = pan.vertices[0];
    const dLng = 20 / (111320 * Math.cos((lat0 * Math.PI) / 180));
    const autre = { ...copie(pan), id: 'pan-b', vertices: pan.vertices.map(([x, y]) => [x + dLng, y]) };
    const obstacle = (id: string, centerLng: number, lengthM: number, widthM: number, provenance: string) =>
      ({ id, centerLng, centerLat: lat0 + 3 / 111320, lengthM, widthM, heightM: 1.2, type: 'cheminee', provenance });
    pan.obstacles = [obstacle('obs-a', lng0 + 5 * dLng / 20, 0.8, 0.8, 'RELEVE')];
    (autre as Record<string, unknown>).obstacles = [obstacle('obs-b', lng0 + 25 * dLng / 20, 2, 1.2, 'DEVINE')];
    const doc = { ...base, activeAreaId: pan.id, zones: [pan, autre] };
    const enCours = rouvrirSuite(doc, 41);
    document.body.appendChild(el('div', 'rp9-env-panel')); // l'ancre du bloc, comme dans l'atelier
    const api = await enCours;
    await flush();
    const bloc = document.getElementById('rp9-objets-site')!;
    expect(bloc.hidden, 'le bloc existe dès qu’il y a un obstacle').toBe(false);
    const lignes = Array.from(bloc.querySelectorAll<HTMLButtonElement>('[data-objet]'));
    expect(lignes.map((b) => b.dataset.objet), 'les non relevés d’abord').toEqual(['obs-b', 'obs-a']);
    expect((document.getElementById('rp9-obs-length') as HTMLInputElement).value, 'l’obstacle de l’autre pan n’est pas ouvert avant le clic').not.toBe('2,0');
    lignes[0].click();
    expect((api().serializeLayout() as Doc & { activeAreaId: string }).activeAreaId, 'le pan de l’obstacle devient actif').toBe('pan-b');
    expect(document.getElementById('rp9-obs-edit')!.hidden, 'le panneau d’édition s’ouvre').toBe(false);
    expect((document.getElementById('rp9-obs-length') as HTMLInputElement).value, 'c’est bien l’obstacle cliqué (2,0 m)').toBe('2,0');
    expect((document.getElementById('rp9-obs-width') as HTMLInputElement).value).toBe('1,2');
  }, 300000);
});

// ACAL1620 — la RÉOUVERTURE jouée par la vraie entrée (`roof-tool-pro11.ts::applyDevisHydration`) : l'UI d'ombrage naît avant
// le document (« non renseigné »), puis le pan, son obstacle et sa pose arrivent. Sans geste, le panneau doit chiffrer l'accès.
// Mutant : retirer `shadingUi.refreshHeatmap(); // ACAL1620` après la pose rejouée ⇒ le panneau reste « non renseigné ».
describe('suite pro-11 — ACAL1620 : rouvert avec un obstacle de 3 × 3 × 8 m, le panneau Accès solaire est chiffré sans geste', () => {
  beforeEach(() => {
    fakeMaps.length = 0;
    banc.plan = true;
    setupDom();
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network'))));
    Object.assign(FakeMap.prototype, { resize() { return this; }, once() { return this; }, getCenter() { return { lng: -7.62, lat: 33.59 }; } });
  });
  afterEach(() => {
    banc.plan = false;
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('ACAL1620 — toit plat 10 × 7 m, 6 panneaux, obstacle 3 × 3 × 8 m, aucune ombre tracée : « Accès solaire … % » dès l’ouverture, document inchangé', async () => {
    const base = await documentToitPlat();
    const pan = base.zones[0] as Record<string, unknown> & { vertices: [number, number][]; geometry?: { panels: unknown[] } };
    expect(pan.geometry?.panels.length, 'le banc enregistre bien une pose').toBeGreaterThan(0);
    const lng = pan.vertices.reduce((s, v) => s + v[0], 0) / pan.vertices.length;
    const lat = pan.vertices.reduce((s, v) => s + v[1], 0) / pan.vertices.length;
    pan.obstacles = [{ id: 'obs-1', centerLng: lng, centerLat: lat - 6 / 111320, lengthM: 3, widthM: 3, heightM: 8, type: 'cheminee' }]; // 6 m au sud du centre
    delete (base as Record<string, unknown>).shadeObstructions; // aucune ombre tracée : seul l'obstacle enregistré ombre
    // Même boot que `rouvrirSuite`, avec le bloc d'accès solaire de la page (l'UI d'ombrage le cherche à sa naissance).
    setupDom();
    fakeMaps.length = 0;
    vi.resetModules();
    document.body.append(el('button', 'rp9-shade-add'), el('div', 'rp9-solar-access'));
    let ouvert: Api | null = null;
    (await loadTool())({
      maptilerKey: 'test', reducedMotion: true, roofType: createRoofTypeSelect(document),
      hydrate: { devis: { id: 51, geometrie: { roof_layout: copie(base) }, cibleVendue: false } } as never, onApiReady: (a) => { ouvert = a; },
    });
    expect(txt('rp9-solar-access'), 'à sa naissance, avant le document, l’UI ne connaît aucune obstruction').toContain('non renseigné');
    fakeMaps[0].fire('load', {});
    const api = () => ouvert!;
    const acces = txt('rp9-solar-access'); // lu AVANT tout délai et tout geste : l'ouverture seule
    expect(acces).not.toContain('non renseigné');
    expect(acces).not.toContain('non calculé');
    const moyenne = Number((acces.match(/moyenne du pan\s*([\d,]+)\s*%/)?.[1] ?? '').replace(',', '.'));
    expect(moyenne, acces).toBeGreaterThan(0);
    expect(moyenne, 'un obstacle de 8 m au sud ombre la pose').toBeLessThan(100);
    await flush();
    expect(txt('rp9-solar-access'), 'le chiffre tient après les calculs différés').toContain('moyenne du pan');
    const relu = api().serializeLayout() as Doc & { zones: Array<{ obstacles: unknown[] }> };
    expect(relu.zones[0].obstacles, 'rien n’est réécrit à l’ouverture').toEqual(pan.obstacles);
  }, 300000);
});

// R26-4 (suite) — parcours du relecteur : toit plat posé, « Couvrir la facture » (6 modules), enregistré, ROUVERT. La carte
// d'accès est allumée à l'entrée de l'étape, AVANT que le plan n'existe (`useEnsoleillementALEntree`) : la teinte était
// figée sur « aucun plan » (null) et les 6 modules reconstruits restaient sans teinte sous la légende allumée.
describe('suite pro-11 — R26-4 : après reconstruction, les modules ACTUELS portent la teinte d’accès', () => {
  beforeEach(() => { fakeMaps.length = 0; banc.plan = true; banc.racine = true; banc.scenes.length = 0; setupDom(); vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network')))); Object.assign(FakeMap.prototype, { resize() { return this; }, once() { return this; }, getCenter() { return { lng: -7.62, lat: 33.59 }; } }); });
  afterEach(() => { banc.plan = false; banc.racine = false; vi.useRealTimers(); vi.unstubAllGlobals(); vi.resetModules(); });
  /** Le maillage des modules du pan actif : le premier InstancedMesh porteur d'`instanceColor` sous la racine de la scène. */
  const modules = () => {
    const g = new THREE.Group();
    banc.scenes.at(-1)!.setCoucheElectrique(g);
    return (g.parent?.children ?? []).find((o) => (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).instanceColor) as THREE.InstancedMesh;
  };
  it('R26-4 — toit plat 10 × 8 m, carte allumée, « Couvrir la facture » (6), enregistré, rouvert : chaque module ACTUEL porte sa teinte ; sans teinte, 1,1,1 sur le verre sombre', async () => {
    const api = await bootSuite();
    setBill('3000');
    const cotes = document.getElementById('rp9-toit-cotes')!;
    const champs = Array.from(cotes.querySelectorAll<HTMLInputElement>('input'));
    for (const [i, v] of ['10', '8', '0'].entries()) { champs[i].value = v; champs[i].dispatchEvent(new Event('input', { bubbles: true })); }
    document.querySelector<HTMLButtonElement>('[data-rooftype="flat"]')!.click();
    Array.from(cotes.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent === 'Créer le toit')!.click();
    await flush();
    const { couleurAccesActive } = await import('../src/lib/shadingEngine');
    const { srgbVersLineaire, GAIN_TEINTE_PANNEAU } = await import('../src/scripts/roofPro11/scene3d');
    const c = couleurAccesActive(1); // aucune obstruction : accès 1 partout (calcul), jamais une valeur choisie
    const teinte = [c.r, c.g, c.b].map((v) => srgbVersLineaire(v) * GAIN_TEINTE_PANNEAU);
    /** Le VRAI maillage : `n` modules, chacun à `attendu` (instanceColor), sur le verre de travail (base blanche × texture sombre). */
    const lire = (n: number, attendu: number[], etape: string) => {
      const mesh = modules();
      expect(mesh.count, etape).toBe(n);
      Array.from((mesh.instanceColor as THREE.InstancedBufferAttribute).array).slice(0, n * 3)
        .forEach((v, i) => expect(v, `${etape} — module ${Math.floor(i / 3)}`).toBeCloseTo(attendu[i % 3], 4));
      const verre = (mesh.material as THREE.Material[]).find((m) => (m as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) as THREE.MeshPhysicalMaterial;
      expect([verre.color.getHex(), verre.map?.colorSpace], `${etape} — verre : base blanche, texture de travail sombre (non sRGB)`).toEqual([0xffffff, THREE.NoColorSpace]);
      // Point 3 — la légende de l'atelier (`lireSoleil`) ne s'allume que si les modules PORTENT la teinte.
      expect(document.getElementById('rp9-heatmap-toggle')!.dataset.teintePosee, `${etape} — teinte posée`).toBe(attendu === teinte ? 'oui' : 'non');
    };
    const n0 = modules().count;
    expect(n0, 'toit plat 10 × 8 m : 24 modules proposés').toBe(24);
    document.getElementById('rp9-heatmap-toggle')!.click();
    lire(n0, teinte, 'proposés, carte allumée');
    const besoin = document.getElementById('rp9-need-input') as HTMLInputElement;
    besoin.value = '6'; // « Couvrir la facture » (g.besoin)
    besoin.dispatchEvent(new Event('input', { bubbles: true }));
    await flush();
    lire(6, teinte, 'Couvrir la facture');
    const doc = copie(api().serializeLayout()); // « Enregistrer »
    document.getElementById('rp9-heatmap-toggle')!.click();
    lire(6, [1, 1, 1], 'carte éteinte : aucun module blanc');
    setupDom();
    fakeMaps.length = 0;
    vi.resetModules();
    document.body.append(el('button', 'rp9-shade-add'), el('div', 'rp9-solar-access'));
    (await loadTool())({ maptilerKey: 'test', reducedMotion: true, roofType: createRoofTypeSelect(document), hydrate: { devis: { id: 64, geometrie: { roof_layout: doc }, cibleVendue: false } } as never });
    document.getElementById('rp9-heatmap-toggle')!.click(); // l'entrée de l'étape allume la carte : aucun plan encore
    expect(document.getElementById('rp9-heatmap-toggle')!.dataset, 'bascule allumée, aucun module teinté : légende éteinte').toMatchObject({ teintePosee: 'non' });
    fakeMaps[0].fire('load', {});
    await flush();
    lire(6, teinte, 'rouvert');
  }, 300000);
});

// ACAL2081 — la TUILE « Plat » (`[data-forme="flat"]`, `formesToit.ts`) montée par la vraie entrée, sur un pan fermé en pente
// qui porte un obstacle : le pan passe à plat (document), la tuile s'allume, les réglages du toit plat s'affichent, et
// l'obstacle reste. Mutant : retirer `mettreAPlat` du montage dans `roof-tool-pro11.ts` ⇒ la découpe refuse, rouge.
describe('suite pro-11 — ACAL2081 : la tuile « Plat » répond sur un pan fermé', () => {
  beforeEach(() => {
    fakeMaps.length = 0;
    setupDom();
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network'))));
    Object.assign(FakeMap.prototype, { resize() { return this; }, once() { return this; }, getCenter() { return { lng: -7.62, lat: 33.59 }; } });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('ACAL2081 — pan en pente 10 × 7 m avec un obstacle : un clic sur la tuile « Plat » le rend plat, la tuile s’allume, l’obstacle reste', async () => {
    const base = await documentToitPlat();
    const pan = base.zones[0] as Record<string, unknown> & { vertices: [number, number][] };
    const [lng0, lat0] = pan.vertices[0];
    Object.assign(pan, { roofType: 'pitched', pitchDeg: 22, obstacles: [{ id: 'obs-1', centerLng: lng0, centerLat: lat0, lengthM: 1, widthM: 1, heightM: 1, type: 'cheminee' }] });
    delete pan.geometry; // pan tracé, pas encore posé : ni verrouillé ni « existant »
    const api = await rouvrirSuite(base, 61);
    await flush();
    type Zones = { zones: Array<{ roofType: string; obstacles: unknown[] }> };
    const zones = () => (api().serializeLayout() as unknown as Zones).zones;
    const tuile = (f: string) => document.querySelector<HTMLButtonElement>(`#rp9-formes-toit [data-forme="${f}"]`)!;
    expect(zones().map((z) => z.roofType)).toEqual(['pitched']);
    tuile('flat').click();
    await flush();
    expect(zones().map((z) => z.roofType), 'le pan passe à plat, il n’est pas découpé').toEqual(['flat']);
    expect(zones()[0].obstacles, 'l’obstacle reste sur le pan').toHaveLength(1);
    expect(document.querySelector('[data-rooftype="flat"]')!.getAttribute('aria-pressed'), 'la puce du type de toit suit').toBe('true');
    expect(document.getElementById('rp9-flat-only')?.hidden ?? false, 'le rendu suit : réglages du toit plat affichés').toBe(false);
    expect(document.getElementById('rp9-pitched-controls')?.hidden ?? true, 'ceux de la pente masqués').toBe(true);
  }, 300000);

  // R1 (rejeu écran) — un toit plat rouvert : la carte dit « Toit plat », la tuile « Plat » doit être allumée (la liste des pans ne
  // porte la géométrie du pan actif qu'après un instantané). Mutant : retirer `pansVivants` du montage ⇒ rouge.
  it('ACAL2081 — toit plat rouvert : la tuile « Plat » est allumée, les autres éteintes', async () => {
    dansCoque = true; // l'atelier plein écran : la rangée des formes y est montée
    const base = await documentToitPlat();
    const api = await rouvrirSuite(base, 62);
    await flush();
    expect((api().serializeLayout() as unknown as { zones: Array<{ roofType: string }> }).zones.map((z) => z.roofType)).toEqual(['flat']);
    const pressed = (f: string) => document.querySelector<HTMLButtonElement>(`#rp9-formes-toit [data-forme="${f}"]`)!.getAttribute('aria-pressed');
    expect(pressed('flat')).toBe('true');
    expect(pressed('gable')).toBe('false');
    dansCoque = false;
  }, 300000);
});

describe('suite pro-11 — rejeu 24 : « Le plus » sur une pose ENREGISTRÉE rouverte — annonce = pose = enregistré = rouvert', () => {
  beforeEach(() => {
    fakeMaps.length = 0; banc.plan = true; carteAtelier = true; setupDom();
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network'))));
    Object.assign(FakeMap.prototype, { resize() { return this; }, once() { return this; }, getCenter() { return { lng: -7.62, lat: 33.59 }; } });
  });
  afterEach(() => { banc.plan = false; carteAtelier = false; vi.useRealTimers(); vi.unstubAllGlobals(); vi.resetModules(); });
  type DocPans = Doc & { activeAreaId?: string; zones: Array<Record<string, unknown> & { id: string; vertices: [number, number][]; geometry?: Record<string, unknown> & { panels?: unknown[] } }> };
  const posesDu = (d: unknown) => (d as DocPans).zones.map((z) => z.geometry?.panels?.length ?? null);
  const besoin = (n: string) => { const b = document.getElementById('rp9-need-input') as HTMLInputElement; b.value = n; b.dispatchEvent(new Event('input', { bubbles: true })); };
  const ouvrirErp = (d: unknown, id: number) => bootSuite({ devis: { id, geometrie: { roof_layout: copie(d) }, cibleVendue: false } }, { chiffrage: null });
  /** Un toit plat neutre L × W m (données de démonstration), posé à `n` panneaux et enregistré. */
  async function docUnPan(L: number, W: number, n: string): Promise<DocPans> {
    const api = await bootSuite(undefined, { chiffrage: null });
    setBill('3000');
    const cotes = document.getElementById('rp9-toit-cotes')!, champs = Array.from(cotes.querySelectorAll<HTMLInputElement>('input'));
    for (const [i, v] of [String(L), String(W), '0'].entries()) { champs[i].value = v; champs[i].dispatchEvent(new Event('input', { bubbles: true })); }
    document.querySelector<HTMLButtonElement>('[data-rooftype="flat"]')!.click();
    Array.from(cotes.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent === 'Créer le toit')!.click();
    await flush(); besoin(n); await flush();
    return copie(api().serializeLayout()) as DocPans;
  }
  const libre = (z: DocPans['zones'][number], patch: Record<string, unknown> = {}) => ({ ...z, geometry: { ...z.geometry, ...patch, mode: 'free' } });
  /** Rouvre `doc` (ERP), clique « Le plus » (besoin au plafond) : annonce de la carte, pose affichée, document enregistré, document rouvert. */
  async function verifier(doc: DocPans, actif: number) {
    const api = await ouvrirErp(doc, 71); await flush();
    const annonce = Number(document.getElementById('rp9-need-note')!.dataset.tiennent);
    besoin('400'); await flush();
    const pose = Number(txt('rp9-reco-panels').split(' ')[0]);
    const enregistre = copie(api().serializeLayout()) as DocPans;
    const api2 = await ouvrirErp(enregistre, 72); await flush();
    const rouvert = posesDu(api2().serializeLayout());
    return { annonce, pose, enregistre: posesDu(enregistre)[actif], rouvert: rouvert[actif], autres: posesDu(enregistre).filter((_, i) => i !== actif) };
  }
  it('un pan en pose libre enregistrée (5 panneaux) : le clic pose, enregistre et rouvre ce que la carte annonce', async () => {
    const d = await docUnPan(6.5, 5, '5');
    const r = await verifier({ ...d, zones: [libre(d.zones[0])] }, 0);
    expect(r.annonce).toBeGreaterThan(5);
    expect(r).toMatchObject({ pose: r.annonce, enregistre: r.annonce, rouvert: r.annonce });
  }, 120000);
  it('une pose libre figée en portrait : l’annonce (sens figé) reste ce que le clic pose et ce qui rouvre', async () => {
    const d = await docUnPan(6.5, 5, '5');
    const r = await verifier({ ...d, zones: [libre(d.zones[0], { panelOrientation: 'portrait' })] }, 0);
    expect(r).toMatchObject({ pose: r.annonce, enregistre: r.annonce, rouvert: r.annonce });
  }, 120000);
  it('deux pans en pose libre, le second actif : le pan actif suit l’annonce, l’autre garde ses 5', async () => {
    const base = await docUnPan(10, 7, '5');
    const pan = base.zones[0], lat0 = pan.vertices[0][1], mx = Math.min(...pan.vertices.map((v) => v[0]));
    const dLng = 20 / (111320 * Math.cos((lat0 * Math.PI) / 180));
    const autre = { ...copie(pan), id: 'pan-b', vertices: pan.vertices.map(([x, y]) => [mx + (x - mx) * 0.6 + dLng, y] as [number, number]) };
    const r = await verifier({ ...base, activeAreaId: 'pan-b', zones: [libre(pan), libre(autre)] }, 1);
    expect(r.annonce).toBeGreaterThan(5);
    expect(r).toMatchObject({ pose: r.annonce, enregistre: r.annonce, rouvert: r.annonce, autres: [5] });
  }, 120000);
  it('la taille automatique de l’ERP (EtapePanneaux, sans geste) ne part jamais sur une pose libre enregistrée rouverte : elle reste entière', async () => {
    const d = await docUnPan(6.5, 5, '5');
    const api = await ouvrirErp({ ...d, zones: [libre(d.zones[0])] }, 71); await flush();
    expect(api().tailleAutoPermise?.()).toBe(false); // l'effet d'EtapePanneaux n'appelle `besoin` que si elle vaut `true`
    const relu = copie(api().serializeLayout()) as DocPans;
    expect({ poses: posesDu(relu), mode: relu.zones[0].geometry?.mode }).toEqual({ poses: [5], mode: 'free' });
  }, 120000);
  it('témoin : une pose réseau déjà au maximum reste égale partout', async () => {
    const d = await docUnPan(6.6, 5, '400');
    const r = await verifier(d, 0);
    expect(r).toMatchObject({ pose: r.annonce, enregistre: r.annonce, rouvert: r.annonce });
  }, 120000);
  /* Rejeu 25 — les cas ci-dessus sont tous sur toit PLAT ; en PENTE, au besoin 5 les deux marges posent 5 et le départage garde la
     rive, au plafond la pleine rive pose davantage : la carte annonçait la capacité de la première (8 annoncés, 9 posés).
     Mutant dit : `plusEnPente()` rendu à `capacite` dans `syncNeedControl` ⇒ le premier cas rouge (6 annoncés, 14 posés). */
  const enPente = (z: DocPans['zones'][number]) => ({ ...z, roofType: 'pitched', pitchDeg: 22, facingManual: true, facingAzimuthDeg: 180 });
  it('un pan EN PENTE où la pose « Le plus » change de marge : l’annonce est ce que le clic pose, enregistre et rouvre', async () => {
    const d = await docUnPan(10, 5, '5');
    const r = await verifier({ ...d, zones: [enPente(d.zones[0])] }, 0);
    expect(r.pose).toBeGreaterThan(6);
    expect(r).toMatchObject({ annonce: r.pose, enregistre: r.pose, rouvert: r.pose });
  }, 120000);
  it('un pan EN PENTE en pose libre de 5, besoin enregistré au plafond : même égalité', async () => {
    const d = await docUnPan(10, 5, '5');
    const r = await verifier({ ...d, zones: [{ ...enPente(libre(d.zones[0], { panelOrientation: 'portrait' })), neededPanels: 400, neededAuto: false }] }, 0);
    expect(r.pose).toBeGreaterThan(5);
    expect(r).toMatchObject({ annonce: r.pose, enregistre: r.pose, rouvert: r.pose });
  }, 120000);
  /* Lot 59 (lane o) — UN SEUL nombre pour « le plus » : chaque lecteur lit l'annonce de la carte (`data-tiennent`), à l'ouverture. */
  const annonceOuverte = () => Number(document.getElementById('rp9-need-note')!.dataset.tiennent);
  // (a) Mutant dit : `noteLePlus(placed, besoinFacture(), tient)` rendu à `noteLePlus(placed, besoinFacture())` ⇒ rouge (« possible : 5 posés » à côté de 7).
  it('(a) pose LIBRE de 5 rouverte au plafond quand davantage tient : la note dit le « plus possible » de la carte, pas les 5 posés', async () => {
    const d = await docUnPan(6.5, 5, '5');
    await ouvrirErp({ ...d, zones: [{ ...libre(d.zones[0]), neededPanels: 400, neededAuto: false }] }, 71); await flush();
    const annonce = annonceOuverte(), note = txt('rp9-need-note');
    expect(annonce).toBeGreaterThan(5);
    expect(/possible : (\d+)/.exec(note)?.[1], note).toBe(String(annonce));
    expect(note).toContain('5 posés');
  }, 120000);
  // (b) Mutant dit : `tiennentSurPan(plusEnPente(), …)` de la note du pan rendu à `w.fitCount` ⇒ rouge (la capacité au besoin courant).
  it('(b) pan EN PENTE rouvert : « Panneaux qui tiennent » de la note du pan = l’annonce = ce que le clic pose', async () => {
    const d = await docUnPan(10, 5, '5');
    await ouvrirErp({ ...d, zones: [enPente(d.zones[0])] }, 71); await flush();
    const annonce = annonceOuverte(), notePan = txt('rp9-pitched-note');
    expect(/tiennent : (\d+)/.exec(notePan)?.[1], notePan).toBe(String(annonce));
    besoin('400'); await flush();
    expect(Number(txt('rp9-reco-panels').split(' ')[0])).toBe(annonce);
  }, 120000);
  // (c) Mutant dit : la branche pente de `maxSensCarte` retirée (`tiennent` = capacité au besoin courant) ⇒ rouge.
  it('(c) pan EN PENTE : un objectif en kWh au-delà du toit se borne à l’annonce de la carte, et la pose la suit', async () => {
    const d = await docUnPan(10, 5, '5');
    await ouvrirErp({ ...d, zones: [enPente(d.zones[0])] }, 71); await flush();
    const annonce = annonceOuverte(), champ = document.getElementById('rp9-cible-kwh') as HTMLInputElement;
    champ.value = '900000000'; champ.dispatchEvent(new Event('input', { bubbles: true })); await flush();
    const m = /au plus [\d\s  ]+ kWh\/an avec ([\d\s  ]+) panneaux/.exec(txt('rp9-need-note'));
    expect(m, txt('rp9-need-note')).not.toBeNull();
    expect(Number(m![1].replace(/\D/g, ''))).toBe(annonce);
    expect(Number(txt('rp9-reco-panels').split(' ')[0])).toBe(annonce);
  }, 120000);
  /* Lot 59 (d) — `plusEnPente` (≈ 30 ms par résolution sur un pan de 30 × 15 m) est mémorisé : une mise à jour du besoin ne
     relance pas la résolution au plafond ; un réglage qui change sa réponse (la pente) la relance, et l'annonce suit.
     Mutant dit : `memoParCle` rendu à un appel direct (`() => calcul()`) ⇒ rouge (une résolution au plafond par mise à jour). */
  it('(d) memoParCle : recalcule quand la clé change, jamais à clé égale', () => {
    let n = 0, cle = { a: 1, b: [1, 2] };
    const lire = memoParCle(() => cle, () => ++n);
    expect([lire(), lire()]).toEqual([1, 1]);
    cle = { a: 1, b: [1, 2] }; expect(lire()).toBe(1); // même forme, autre objet : gardé
    cle = { a: 2, b: [1, 2] }; expect(lire()).toBe(2);
    cle = { a: 2, b: [1, 3] }; expect(lire()).toBe(3);
  });
  it('(d) pan EN PENTE : dix mises à jour du besoin ne relancent pas la résolution au plafond ; changer la pente la relance', async () => {
    const d = await docUnPan(10, 5, '5');
    await ouvrirErp({ ...d, zones: [enPente(d.zones[0])] }, 71); await flush();
    const avant = annonceOuverte();
    solvesPente.plafond = 0;
    for (let i = 1; i <= 10; i++) { besoin(String(i)); await flush(); }
    expect(solvesPente.plafond).toBe(0);
    expect(annonceOuverte()).toBe(avant);
    document.querySelector<HTMLButtonElement>('[data-pitch="45"]')!.click(); await flush();
    expect(solvesPente.plafond).toBeGreaterThan(0);
    besoin('400'); await flush();
    expect(Number(txt('rp9-reco-panels').split(' ')[0])).toBe(annonceOuverte());
  }, 120000);
});

describe('suite pro-11 — ACAL780 (lot 62) : les charges à venir relues à la réouverture, sans ouvrir « Affiner ma consommation »', () => {
  beforeEach(() => {
    fakeMaps.length = 0; setupDom(); vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network'))));
    Object.assign(FakeMap.prototype, { resize() { return this; }, once() { return this; } });
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

  it('document rouvert avec une voiture (30 km/j, 16 kWh/100 km, 22-24 h) : la liste des charges la montre dès le chargement', async () => {
    const exemple = await exempleContrat();
    const voiture = { type: 'vehicule', km_par_jour: 30, kwh_par_100km: 16, fenetre_recharge: [22, 23] };
    const doc = { ...exemple, consumption: { ...((exemple.consumption as object) ?? {}), charges: [voiture] } };
    const hote = document.createElement('div'); hote.setAttribute('data-cons-charges', '');
    await bootSuite({ devis: { id: 62, geometrie: { roof_layout: copie(doc) }, cibleVendue: false } },
      { proposerConsommation: () => Promise.resolve(null), avantBoot: () => document.getElementById('rp9-cons-panel')!.appendChild(hote) });
    await flush();
    expect(hote.querySelector('[data-cons-charge-form]'), 'le panneau des charges est monté').not.toBeNull();
    const lignes = Array.from(hote.querySelectorAll('li[data-cons-charge]')).map((li) => li.textContent?.replace(/\s+/g, ' ').trim());
    expect(lignes, 'la voiture du document est listée sans ouvrir le panneau').toHaveLength(1);
    expect(lignes[0]).toContain('30 km/jour · 16 kWh/100 km');
  }, 120000);
});

describe('suite pro-11 — V3 : un toit en pente rouvert garde le comparatif des deux sens de pose', () => {
  beforeEach(() => {
    fakeMaps.length = 0; setupDom(); vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network'))));
    banc.plan = true; carteAtelier = true;
  });
  afterEach(() => { banc.plan = false; carteAtelier = false; vi.unstubAllGlobals(); vi.resetModules(); });
  const comparatif = () => Array.from(document.querySelectorAll('#rp9-compare tr')).map((tr) => Array.from(tr.querySelectorAll('td')).slice(0, 4).map((td) => td.textContent).join(' | '));

  it('pan en pente enregistré puis rouvert : les lignes Portrait ET Paysage sont là, et la pose ne bouge pas', async () => {
    let api = await bootSuite(undefined, { chiffrage: null });
    setBill('3000');
    traceRoof(fakeMaps[0], 16);
    document.querySelector<HTMLButtonElement>('[data-rooftype="pitched"]')!.click();
    await flush();
    const [avant, pose] = [comparatif(), txt('rp9-reco-panels')];
    expect(avant.some((l) => /paysage/i.test(l)), 'l’atelier neuf compare les deux sens').toBe(true);
    const doc = copie(api().serializeLayout());
    api = await bootSuite({ devis: { id: 90, geometrie: { roof_layout: doc }, cibleVendue: false } }, { chiffrage: null });
    await flush();
    expect(txt('rp9-reco-panels'), 'la pose rouverte est celle enregistrée').toBe(pose);
    expect(comparatif()).toEqual(avant);
  }, 120000);
});

describe('suite pro-11 — E110-11 : un toit effacé ne rend jamais son ancienne pose libre', () => {
  beforeEach(() => {
    fakeMaps.length = 0; setupDom(); vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network'))));
    banc.plan = true; carteAtelier = true;
  });
  afterEach(() => { banc.plan = false; carteAtelier = false; vi.unstubAllGlobals(); vi.resetModules(); });
  const clic = (id: string) => document.getElementById(id)!.click();
  const libre = () => document.getElementById('rp9-layout-mode-free')?.getAttribute('aria-pressed') === 'true';
  const effacer = () => { clic('rp9-clear'); Array.from(document.querySelectorAll<HTMLButtonElement>('#rp9-question-effacer button')).find((b) => b.textContent === 'Effacer')!.click(); };
  const geste = (g: string) => document.querySelector<HTMLButtonElement>(`[data-geste-atelier="${g}"]`)!.click();
  /** Le panneau de disposition du repli (celui de l'ERP, avec le bouton « Libre »). */
  async function atelierLibre() {
    const api = await bootSuite(undefined, { avantBoot: () => { for (const e of Array.from(document.querySelectorAll('[id^=rp9-layout-]'))) e.remove(); } });
    setBill('3000'); traceRoof(fakeMaps[0]); await flush();
    clic('rp9-layout-toggle');
    return api;
  }

  it('« Effacer » oublie la pose libre : le toit neuf est pavé comme un toit neuf, mode automatique', async () => {
    await atelierLibre();
    const neuf = txt('rp9-layout-count');
    clic('rp9-layout-mode-free'); clic('rp9-layout-minus'); clic('rp9-layout-minus');
    expect(Number(txt('rp9-layout-count'))).toBeLessThan(Number(neuf));
    effacer();
    traceRoof(fakeMaps[0]); await flush();
    clic('rp9-layout-toggle'); // « Effacer » a fermé le panneau : on le rouvre sur le toit neuf
    expect(libre()).toBe(false);
    expect(txt('rp9-layout-count')).toBe(neuf);
  }, 120000);

  it('W3c — « Effacer » vide les textes de la recommandation avec le toit', async () => {
    const ids = ['rp9-reco-title', 'rp9-need-note', 'rp9-reco-kwc', 'rp9-reco-panels', 'rp9-reco-why'];
    await bootSuite(undefined, { avantBoot: () => {} });
    const vierges = ids.map(txt);
    setBill('3000'); traceRoof(fakeMaps[0]); await flush();
    expect(ids.map(txt).slice(0, 2)).not.toEqual(vierges.slice(0, 2));
    effacer(); await flush();
    expect(ids.map(txt)).toEqual(vierges);
    traceRoof(fakeMaps[0]); await flush();
    expect(txt('rp9-reco-title')).not.toBe(vierges[0]);
  }, 120000);

  it('« Rétablir » après « Effacer » et un nouveau tracé ne ramène jamais le toit effacé', async () => {
    const api = await atelierLibre();
    clic('rp9-layout-mode-free'); clic('rp9-layout-minus'); clic('rp9-layout-minus'); geste('annuler'); await flush();
    effacer(); traceRoof(fakeMaps[0], 12); await flush();
    const zones = () => JSON.stringify((api().serializeLayout() as { zones: unknown[] }).zones);
    const neuf = zones();
    geste('retablir'); await flush();
    expect(zones()).toBe(neuf);
  }, 120000);

  it('E110-12 — « + » repose un panneau dans la place que « − » vient de libérer', async () => {
    await atelierLibre();
    const neuf = txt('rp9-layout-count');
    clic('rp9-layout-mode-free'); clic('rp9-layout-minus'); clic('rp9-layout-plus');
    expect(txt('rp9-layout-note')).toContain('Panneau ajouté');
    expect(txt('rp9-layout-count')).toBe(neuf);
  }, 120000);

  const zone0 = (api: () => Api) => (api().serializeLayout() as unknown as { zones: Array<Record<string, unknown> & { geometry?: { panels: unknown[]; mode?: string } }> }).zones[0];
  const etat = (api: () => Api) => ({ libre: libre(), compte: txt('rp9-layout-count'), zones: (api().serializeLayout() as { zones: unknown[] }).zones });

  it('« Annuler » juste après « Effacer » rend EXACTEMENT l’instant d’avant (toit fermé, pose libre), « Rétablir » ré-efface', async () => {
    const api = await atelierLibre();
    const neuf = txt('rp9-layout-count');
    clic('rp9-layout-mode-free'); clic('rp9-layout-minus'); clic('rp9-layout-minus');
    const avant = etat(api);
    effacer(); await flush();
    const efface = zone0(api).vertices;
    geste('annuler'); await flush();
    expect((document.getElementById('rp9-finish') as HTMLButtonElement).disabled, 'le contour est fermé').toBe(true);
    expect(zone0(api).geometry?.mode).toBe('free');
    expect(zone0(api).geometry?.panels.length).toBe(Number(neuf) - 2);
    geste('retablir'); await flush();
    expect(zone0(api).vertices).toEqual(efface);
    expect((document.getElementById('rp9-finish') as HTMLButtonElement).disabled).toBe(true);
    geste('annuler'); await flush();
    clic('rp9-layout-toggle');
    expect(etat(api)).toEqual(avant);
  }, 120000);
  it('en disposition calculée, avec un obstacle et deux panneaux retirés : « Annuler » après « Effacer » rend le même toit', async () => {
    const api = await atelierLibre();
    clic('rp9-obstacle');
    const ici = { lngLat: { lng: -7.62, lat: 33.59 }, point: { x: 180, y: 180 } };
    fakeMaps[0].fire('mousedown', ici); fakeMaps[0].fire('mouseup', ici); await flush();
    clic('rp9-layout-minus'); clic('rp9-layout-minus'); await flush();
    const avant = etat(api);
    expect((zone0(api).obstacles as unknown[]).length).toBe(1);
    effacer(); geste('annuler'); await flush();
    clic('rp9-layout-toggle');
    expect(etat(api)).toEqual(avant);
  }, 120000);
});

describe('suite pro-11 — E110-10 : le plan dessine les mêmes panneaux que la vue 3D', () => {
  beforeEach(() => { fakeMaps.length = 0; banc.plan = true; banc.racine = true; banc.scenes.length = 0; setupDom(); vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network')))); Object.assign(FakeMap.prototype, { resize() { return this; }, once() { return this; }, getCenter() { return { lng: -7.62, lat: 33.59 }; } }); });
  afterEach(() => { banc.plan = false; banc.racine = false; vi.unstubAllGlobals(); vi.resetModules(); });
  type Pose = { cx: number; cy: number };
  type Rendu = [{ origin: [number, number]; azimuthDeg: number }, { panels: Pose[]; slopeLenM: number; rowWidthM: number }, number, number, Set<number> | undefined];

  it('retirer le 3e panneau puis déplacer en pose libre : mêmes positions dans le plan et la 3D', async () => {
    const api = await bootSuite(undefined, { avantBoot: () => { for (const e of Array.from(document.querySelectorAll('[id^=rp9-layout-]'))) e.remove(); } });
    setBill('3000'); traceRoof(fakeMaps[0]); await flush();
    document.getElementById('rp9-layout-toggle')!.click();
    const { panelQuadsLngLat } = await import('../src/scripts/roofPro11/modulesGeo');
    const { projectPlanView } = await import('../src/scripts/roofPro11/scene3d');
    const troisD = () => {
      const [pack, grid, tilt, maxCount, occupe] = banc.rendus.at(-1) as Rendu;
      const poses = occupe ? grid.panels.filter((_, i) => occupe.has(i)) : grid.panels.slice(0, maxCount);
      return { pack, grid, tilt, poses };
    };
    const planEtTroisD = () => {
      const { pack, grid, tilt, poses } = troisD();
      const ring = (api().serializeLayout() as Doc).zones[0].vertices as [number, number][];
      const quads = panelQuadsLngLat(pack.origin, poses, grid.slopeLenM, grid.rowWidthM, tilt, pack.azimuthDeg);
      expect(api().planView(800, 600)).toMatchObject(projectPlanView(ring, quads, { widthPx: 800, heightPx: 600, marginPx: 28 })!);
      return poses.length;
    };
    /** Le point de carte du panneau de rang `k` de la 3D (la FakeMap déprojette ce qu'on lui dicte). */
    const viser = (p: Pose, dx = 0) => {
      const [lng0, lat0] = troisD().pack.origin;
      const m = (Math.PI / 180) * 6378137;
      fakeMaps[0].unproject = () => ({ lng: lng0 + (p.cx + dx) / (m * Math.cos((lat0 * Math.PI) / 180)), lat: lat0 + p.cy / m });
    };
    const point = (x: number) => ({ point: { x, y: 100 }, lngLat: { lng: 0, lat: 0 }, originalEvent: { altKey: true }, preventDefault() {} });
    const altClic = () => { fakeMaps[0].fire('mousedown', point(100)); fakeMaps[0].fire('mouseup', point(100)); };

    const pose = planEtTroisD();
    const trou = troisD().poses[2];
    viser(trou); altClic(); // le 3e panneau, au milieu du pavage
    expect(planEtTroisD()).toBe(pose - 1);

    document.getElementById('rp9-layout-mode-free')!.click();
    const avant = troisD().poses.at(-1)!; // seul au bout de sa rangée : la place à sa droite est libre
    viser(avant); fakeMaps[0].fire('mousedown', { ...point(100), originalEvent: {} });
    viser(avant, 2.646); fakeMaps[0].fire('mousemove', point(160)); fakeMaps[0].fire('mouseup', point(160));
    expect(troisD().poses.at(-1)!.cx).not.toBeCloseTo(avant.cx, 2);
    planEtTroisD();
  }, 120000);
});

// N3 — la bulle « Hauteur non enregistrée » s'efface dès que la provenance manquante est renseignée.
describe('suite pro-11 — N3 : la bulle de refus de hauteur ne survit pas à la saisie acceptée', () => {
  it('7 m sans provenance puis « plan architecte » : hauteur rangée, bulle effacée ; une autre bulle reste', async () => {
    const { createShadingUi } = await import('../src/scripts/roofPro11/shadingUi');
    document.body.innerHTML = '<p id="rp9-status"></p><div id="rp9-shade-batiment"><input id="rp9-shade-height"><p id="rp9-shade-height-note"></p></div>';
    const zone = { id: 'z1', label: 'Pan', vertices: [], obstacles: [], buildingId: null };
    const ctx = {
      areas: [zone], activeAreaId: 'z1', vertices: [], closed: false, obstacles: [], batiments: [],
      shadeObstructions: [], activeArea: () => zone, pushWorkshopHistory: () => {},
    };
    const bulle = document.getElementById('rp9-status')!;
    createShadingUi(ctx as never, { map: new Proxy({}, { get: () => () => undefined }) as never, setStatus: (m) => { bulle.textContent = m; }, recalcDisplays: () => {}, applyHeatmap: () => {} });
    const saisir = (id: string, v: string) => {
      const champ = document.getElementById(id) as HTMLInputElement;
      champ.value = v;
      champ.dispatchEvent(new Event('change', { bubbles: true }));
    };
    saisir('rp9-shade-height', '7');
    expect(bulle.textContent).toContain('Hauteur non enregistrée');
    saisir('rp11-bat-source', 'plan architecte');
    expect(bulle.textContent).toBe('');
    bulle.textContent = 'Toit créé.';
    saisir('rp9-shade-height', '8');
    expect(bulle.textContent).toBe('Toit créé.');
  });
});

// « Comparer les poses » : la carte, le Total, la fenêtre de production et le document lisent la pose DESSINÉE.
describe('suite pro-11 — la ligne choisie de « Comparer les poses » est la pose à l’écran, partout', () => {
  beforeEach(() => {
    carteAtelier = true; banc.plan = true; banc.racine = true; vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network'))));
    Object.assign(FakeMap.prototype, { resize() { return this; }, once() { return this; }, getCenter() { return { lng: -7.62, lat: 33.59 }; } });
  });
  afterEach(() => { carteAtelier = false; banc.plan = false; banc.racine = false; vi.useRealTimers(); vi.unstubAllGlobals(); vi.resetModules(); });
  type Plan = Array<{ inclinaison_deg: number; azimut_deg: number }>;
  type Bloc = ReturnType<typeof bloc>;
  type ApiErp = Api & { majChiffrage: (b: Bloc) => void };
  const net = (s: string) => s.replace(/[\u202f\u00a0]/g, ' ');
  const bloc = (kwc: number, plan: Plan | null, source = 'standard_ville') => ({
    kwc: { valeur: kwc, etat: 'servi' }, production_annuelle_kwh: { valeur: 8919, etat: 'servi', source },
    economie_annee1_mad: { valeur: 12599, etat: 'servi', option: 'sans_batterie' }, ...(plan ? { plan_conception: plan.length === 1 ? plan[0] : plan } : {}),
  });
  const PS: Plan = [{ inclinaison_deg: 20, azimut_deg: 180 }];
  /** Les lignes du comparatif : « famille|inclinaison|azimut|orientation|retrait », panneaux et kWh/an lus dans la ligne. */
  const lignes = () => Array.from(document.querySelectorAll<HTMLElement>('#rp9-compare tr[data-id]')).map((tr) => {
    const [fam, incl, az] = tr.dataset.id!.split('|');
    const nb = (i: number) => Number(tr.children[i].textContent!.replace(/[^\d]/g, ''));
    return { id: tr.dataset.id!, fam, incl: Number(incl), az: Number(az), n: nb(1), kwh: nb(3) };
  });
  const ligne = (ok: (l: ReturnType<typeof lignes>[number]) => boolean) => { const l = lignes().find(ok); expect(l, 'la ligne cherchée est au comparatif').toBeTruthy(); return l!; };
  const cliquer = (id: string) => document.querySelector<HTMLElement>(`#rp9-compare tr[data-id="${id}"]`)!.click();
  const vu = (bloc: 'reco' | 'areas-total') => ({
    n: parseInt(txt(`rp9-${bloc}-panels`), 10), kwc: kwcOf(`rp9-${bloc}-kwc`), prod: net(txt(`rp9-${bloc}-prod`)), eco: net(txt(`rp9-${bloc}-savings`)),
  });
  type DocPose = Doc & { result: { panels: number; kwc: number; annualKwh: number }; zones: Array<{ geometry: { count: number; kwc: number; tiltDeg: number; azimuthDeg: number; family: string } }> };
  const doc = (api: () => ApiErp) => { const d = api().serializeLayout() as unknown as DocPose; return { ...d.result, geo: d.zones[0].geometry }; };
  async function monter(cote: [number, number], besoin: string, b: Bloc, extra: Record<string, unknown> = {}) {
    const { productionHorsPose } = await import('../../../frontend/src/features/calepinage/productionDeLaPose' as string) as { productionHorsPose: unknown };
    const api = await bootSuite(undefined, { rendementPvgis: null, jugerLaPose: productionHorsPose, chiffrage: b, ...extra }) as () => ApiErp;
    setBill('1500');
    const [lx, ly] = cote, c = Math.cos((33.59 * Math.PI) / 180);
    vi.useFakeTimers();
    for (const [x, y] of [[0, 0], [lx, 0], [lx, ly], [0, ly]]) {
      fakeMaps[0].fire('click', { lngLat: { lng: -7.62 + x / (111320 * c), lat: 33.59 + y / 111320 }, point: { x: 0, y: 0 } });
      vi.advanceTimersByTime(241);
    }
    vi.useRealTimers(); document.getElementById('rp9-finish')!.click();
    const champ = document.getElementById('rp9-need-input') as HTMLInputElement;
    champ.value = besoin; for (const e of ['input', 'change']) champ.dispatchEvent(new Event(e, { bubbles: true }));
    await flush(); return api;
  }
  /** Le chiffrage servi pour LA pose dessinée : on clique sa ligne puis l'hôte pousse le bloc calculé pour elle. */
  const servir = (api: () => ApiErp, l: ReturnType<typeof lignes>[number], source?: string) => {
    cliquer(l.id);
    api().majChiffrage(bloc(Math.round(l.n * 72) / 100, l.fam === 'eastwest' ? [{ inclinaison_deg: l.incl, azimut_deg: 90 }, { inclinaison_deg: l.incl, azimut_deg: 270 }] : [{ inclinaison_deg: l.incl, azimut_deg: l.az }], source));
  };
  const attendreNonChiffre = (v: ReturnType<typeof vu>, quoi: string) => {
    expect(v.prod, `${quoi} : la production d'une autre pose n'est pas reprise`).not.toContain('8 919');
    expect(v.eco, `${quoi} : l'économie d'une autre pose n'est pas reprise`).not.toContain('12 599');
  };
  const attendreServi = (quoi: string) => {
    for (const v of [vu('reco'), vu('areas-total')]) { expect(v.prod, quoi).toContain('8 919 kWh/an'); expect(v.eco, quoi).toContain('12 599 MAD'); }
  };

  it('D-A — une ligne d’un AUTRE plan de même nombre : carte et Total ne gardent ni 8 919 kWh/an ni 12 599 MAD', async () => {
    const api = await monter([16, 16], '8', bloc(5.76, PS));
    const g = doc(api).geo;
    servir(api, ligne((l) => l.fam === g.family && l.incl === g.tiltDeg && l.az === Math.round(g.azimuthDeg) && l.n === 8));
    attendreServi('la pose servie');
    const eo = ligne((l) => l.fam === 'eastwest' && l.incl === 10 && l.n === 8);
    cliquer(eo.id);
    attendreNonChiffre(vu('reco'), 'carte'); attendreNonChiffre(vu('areas-total'), 'Total');
    expect(vu('areas-total')).toEqual(vu('reco'));
    const d = doc(api);
    expect([d.panels, Math.round(d.kwc * 100) / 100, d.geo.family, d.geo.tiltDeg]).toEqual([8, 5.76, 'eastwest', 10]);
    // 7 347 = le chiffre de la CARTE de cette pose (tente Est-Ouest écrêtée), celui que la puce « Est-Ouest » enregistre aussi.
    expect(Math.round(d.annualKwh), 'le document porte la production de la ligne dessinée').toBe(7347);
    expect(lignes().find((l) => l.id === eo.id)!.kwh, 'le tableau annonce ce chiffre (tente écrêtée par l’onduleur)').toBe(7347);
  }, 120000);

  it('C1 — Est-Ouest enregistrée et chiffrée, clic sur SA ligne : ses chiffres restent', async () => {
    const api = await monter([16, 16], '8', bloc(5.76, PS));
    document.querySelector<HTMLElement>('[data-family="eastwest"]')!.click(); await flush();
    const g = doc(api).geo;
    api().majChiffrage(bloc(5.76, [{ inclinaison_deg: g.tiltDeg, azimut_deg: 90 }, { inclinaison_deg: g.tiltDeg, azimut_deg: 270 }], 'calepinage_enregistre'));
    attendreServi('la pose enregistrée');
    cliquer(ligne((l) => l.fam === 'eastwest' && l.incl === g.tiltDeg && l.n === 8).id);
    attendreServi('sa propre ligne');
    expect(doc(api).geo).toMatchObject({ family: 'eastwest', tiltDeg: g.tiltDeg, count: 8 });
  }, 120000);

  it('C2 — une ligne à moins de panneaux : Total et document disent 9 panneaux, 6,48 kWc et LEUR production', async () => {
    const api = await monter([9, 6], '12', bloc(5.76, PS));
    const g = doc(api);
    servir(api, ligne((l) => l.fam === g.geo.family && l.incl === g.geo.tiltDeg && l.az === Math.round(g.geo.azimuthDeg) && l.n === g.panels));
    const douze = doc(api).annualKwh;
    const neuf = ligne((l) => l.n === 9 && l.fam === g.geo.family);
    cliquer(neuf.id);
    for (const v of [vu('reco'), vu('areas-total')]) { expect([v.n, v.kwc]).toEqual([9, 6.48]); attendreNonChiffre(v, '9 panneaux'); }
    const d = doc(api);
    expect([d.panels, Math.round(d.kwc * 100) / 100, d.geo.count]).toEqual([9, 6.48, 9]);
    expect(Math.round(d.annualKwh)).toBe(neuf.kwh);
    expect(Math.round(d.annualKwh), 'la production de 9 panneaux n’est pas celle de 12').not.toBe(Math.round(douze));
  }, 120000);

  it('C3 — source calepinage enregistré : la ligne à 165° ne reprend pas les chiffres de la pose à 195°', async () => {
    const api = await monter([16, 16], '8', bloc(5.76, null, 'calepinage_enregistre'));
    const a = ligne((l) => l.fam === 'south' && l.az === 195);
    const b = ligne((l) => l.fam === 'south' && l.az === 165 && l.incl === a.incl && l.n === a.n);
    cliquer(a.id); api().majChiffrage(bloc(Math.round(a.n * 72) / 100, null, 'calepinage_enregistre'));
    attendreServi('la pose à 195°');
    cliquer(b.id);
    attendreNonChiffre(vu('reco'), 'carte à 165°'); attendreNonChiffre(vu('areas-total'), 'Total à 165°');
    expect(Math.round(doc(api).annualKwh)).toBe(b.kwh);
    cliquer(a.id);
    attendreServi('retour à 195°');
  }, 120000);

  it('C4 — « Affiner ma consommation » s’appuie sur la ligne dessinée, pas sur le gagnant', async () => {
    const recus: Array<{ tiltDeg: number; family: string; panels: number }> = [];
    await monter([9, 6], '12', bloc(5.76, PS), {
      avantBoot: () => document.getElementById('rp9-prod-window')?.remove(),
      productionAtelier: (c: { tiltDeg: number; family: string; panels: number }) => { recus.push({ tiltDeg: c.tiltDeg, family: c.family, panels: c.panels }); return { source: 'table', annualKwh: 1600, monthlyKwh: Array(12).fill(133), typicalDayByMonth: Array(12).fill(Array(24).fill(0.2)), dailyKwhByMonth: Array(12).fill(4.4) }; },
    });
    const eo = ligne((l) => l.fam === 'eastwest' && l.n === 12);
    cliquer(eo.id); await flush();
    expect(recus.at(-1)).toEqual({ tiltDeg: eo.incl, family: 'eastwest', panels: 12 });
    const onze = ligne((l) => l.fam === 'south' && l.n === 11);
    cliquer(onze.id); await flush();
    expect(recus.at(-1)).toEqual({ tiltDeg: onze.incl, family: 'south', panels: 11 });
  }, 120000);

  it('R5 — cinq allers-retours : les chiffres d’origine reviennent, le panneau Zones est repeint une fois par clic', async () => {
    const api = await monter([16, 16], '8', bloc(5.76, PS));
    const g = doc(api).geo;
    const o = ligne((l) => l.fam === g.family && l.incl === g.tiltDeg && l.az === Math.round(g.azimuthDeg) && l.n === 8);
    servir(api, o);
    expect(Math.round(doc(api).annualKwh), 'le document prend le chiffre servi dès la poussée de l’hôte').toBe(8919);
    cliquer(o.id);
    const photo = () => ({ carte: vu('reco'), total: vu('areas-total'), doc: doc(api) });
    const origine = photo();
    expect(origine.doc.annualKwh).toBe(8919);
    const eo = ligne((l) => l.fam === 'eastwest' && l.incl === 10 && l.n === 8);
    const liste = document.getElementById('rp9-areas-list')!, html = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML')!;
    let repeints = 0;
    Object.defineProperty(liste, 'innerHTML', { configurable: true, get() { return html.get!.call(this); }, set(v) { repeints += 1; html.set!.call(this, v); } });
    let ailleurs: ReturnType<typeof photo> | null = null;
    for (let i = 0; i < 5; i += 1) {
      repeints = 0; cliquer(eo.id); expect(repeints, 'un repaint par clic').toBe(1);
      const a = photo(); if (ailleurs) expect(a).toEqual(ailleurs); ailleurs = a;
      expect(Math.round(a.doc.annualKwh)).toBe(7347);
      repeints = 0; cliquer(o.id); expect(repeints).toBe(1);
      expect(photo()).toEqual(origine);
    }
  }, 180000);

  // Le module posé n'est pas celui du pavage (720 W) : la production de la ligne est celle de SA puissance, comme son kWc.
  it.each([550, 620, 710])('module de %i W — la ligne cliquée (Sud, Est-Ouest) porte la production de cette puissance, à l’écran et au document', async (watt) => {
    const { productionKwh } = await import('../src/lib/estimatorBrainV2');
    const module = { id: `m-${watt}`, produitId: 40, libelle: `Module ${watt} W`, longueurMm: 2384, largeurMm: 1303, epaisseurMm: 35, poidsKg: 34, pmaxWc: watt, source: 'fiche produit du stock' };
    // Sans bloc servi ni juge : la carte et le Total peignent l'estimation, le même chiffre que le document.
    const api = await monter([16, 16], '8', bloc(5.76, PS), {
      chiffrage: undefined, jugerLaPose: undefined,
      modulesDisponibles: { calepinage: 1, champs_requis: [], motif_liste_vide: null, modules: [{ module, selectionnable: true, champs_manquants: [], motif: null }] },
    });
    for (const l of [ligne((x) => x.fam === 'south' && x.incl === 35 && x.az === 180 && x.n === 8), ligne((x) => x.fam === 'eastwest' && x.incl === 10 && x.n === 8)]) {
      cliquer(l.id);
      const attendu = Math.round(productionKwh(33.59, l.fam as 'south' | 'eastwest', l.incl, (8 * watt) / 1000, l.az - (l.fam === 'eastwest' ? 90 : 180)));
      const d = doc(api);
      expect([d.panels, Math.round(d.kwc * 100) / 100], l.id).toEqual([8, (8 * watt) / 1000]);
      expect(Math.round(d.annualKwh), `document, ${l.id}`).toBe(attendu);
      expect(lignes().find((x) => x.id === l.id)!.kwh, `tableau, ${l.id}`).toBe(attendu);
      for (const v of [vu('reco'), vu('areas-total')]) {
        expect([v.n, v.kwc], l.id).toEqual([8, (8 * watt) / 1000]);
        expect(v.prod.replace(/ /g, ''), `écran, ${l.id}`).toContain(`${attendu}kWh`);
      }
    }
  }, 180000);

  it('horizon lointain à 25° — le tableau annonce la production que le document reçoit', async () => {
    const api = await monter([16, 16], '8', bloc(5.76, PS), { chiffrage: undefined, jugerLaPose: undefined });
    const sud = () => ligne((x) => x.fam === 'south' && x.incl === 35 && x.az === 180 && x.n === 8);
    const eo = () => ligne((x) => x.fam === 'eastwest' && x.incl === 10 && x.n === 8);
    const sansHorizon = [sud().kwh, eo().kwh];
    (api() as unknown as { appliquerSection: (c: string, v: unknown) => void }).appliquerSection('horizonProfile', { source: 'saisie', points: [0, 60, 120, 180, 240, 300].map((azimuthDeg) => ({ azimuthDeg, heightDeg: 25 })) });
    await flush();
    for (const [i, l] of [sud, eo].entries()) {
      cliquer(l().id);
      const d = Math.round(doc(api).annualKwh);
      expect(d, `l’horizon retire de la production, ${l().id}`).toBeLessThan(sansHorizon[i]);
      expect(l().kwh, `tableau, ${l().id}`).toBe(d);
    }
  }, 180000);

  // La séquence du défaut : pose A enregistrée, clic sur une autre ligne B de même puissance, l'hôte repousse le bloc de A. Le
  // document de B porte les kWh de B ; revenu sur A, il reprend la production de A. Deux sessions : celle qui vient
  // d'enregistrer (le document de A porte la production simulée servie) et la réouverture (A intact s'écrit tel qu'enregistré).
  it.each([550, 720])('module de %i W — le bloc que l’hôte repousse pour la pose enregistrée ne chiffre jamais une autre ligne', async (watt) => {
    const { chiffrageDuContexte, productionHorsPose } = await import('../../../frontend/src/features/calepinage/productionDeLaPose' as string) as { chiffrageDuContexte: (c: unknown) => Bloc; productionHorsPose: unknown };
    const module = { id: `m-${watt}`, produitId: 40, libelle: `Module ${watt} W`, longueurMm: 2384, largeurMm: 1303, epaisseurMm: 35, poidsKg: 34, pmaxWc: watt, source: 'fiche produit du stock' };
    const catalogue = { modulesDisponibles: { calepinage: 1, champs_requis: [], motif_liste_vide: null, modules: [{ module, selectionnable: true, champs_manquants: [], motif: null }] } };
    let api = await monter([16, 16], '8', bloc(5.76, PS), { ...catalogue, chiffrage: undefined, jugerLaPose: productionHorsPose });
    const g = doc(api).geo;
    const a = ligne((l) => l.fam === g.family && l.incl === g.tiltDeg && l.az === Math.round(g.azimuthDeg) && l.n === 8);
    cliquer(a.id);
    const enregistre = copie(api().serializeLayout()); // « Enregistrer » : le document porte la pose A
    const hote = (source: string) => chiffrageDuContexte({ chiffrage: bloc((8 * watt) / 1000, null, source), geometrie: { roof_layout: enregistre } });
    const sequence = (session: string, kwhA: number) => {
      const surA = (quoi: string) => { expect(Math.round(doc(api).annualKwh), `${session}, ${quoi}`).toBe(kwhA); attendreServi(`${session}, ${quoi}`); };
      cliquer(a.id); api().majChiffrage(hote('simulation')); surA('la pose enregistrée porte sa production simulée');
      const autres = ([['eastwest', 10, 90], ['eastwest', 15, 90], ['south', 35, 180]] as const).map(([f, i, z]) => ligne((l) => l.fam === f && l.incl === i && l.az === z && l.n === 8));
      for (const [rang, { id }] of autres.entries()) {
        const surB = (quoi: string) => expect(Math.round(doc(api).annualKwh), `${session}, ${quoi}, ${id}`).toBe(lignes().find((l) => l.id === id)!.kwh);
        cliquer(id); surB('clic');
        api().majChiffrage(hote(rang % 2 ? 'calepinage_enregistre' : 'simulation')); surB('l’hôte repousse');
        attendreNonChiffre(vu('reco'), 'carte'); attendreNonChiffre(vu('areas-total'), 'Total');
        cliquer(id); surB('nouveau clic');
        cliquer(a.id); surA('retour sur A');
        cliquer(id); surB('A puis B');
        api().majChiffrage(null as never); surB('poussée vide');
        cliquer(a.id); api().majChiffrage(hote('simulation')); surA('retour sur A après la poussée');
      }
    };
    api().majChiffrage(hote('simulation'));
    sequence('après enregistrement', 8919);
    api = await bootSuite({ devis: { id: 16, geometrie: { roof_layout: copie(enregistre) }, cibleVendue: false } },
      { ...catalogue, rendementPvgis: null, jugerLaPose: productionHorsPose, chiffrage: hote('calepinage_enregistre') }) as () => ApiErp;
    await flush();
    sequence('rouvert', Math.round(doc(api).annualKwh));
  }, 420000); // deux sessions complètes : ≈ 30 s seul, > 200 s en fin de fichier sur une machine chargée

  it('le besoin change (saisie, +, −) — le tableau est recalculé : la ligne annonce ce que le clic pose', async () => {
    const api = await monter([16, 16], '8', bloc(5.76, PS));
    const champ = document.getElementById('rp9-need-input') as HTMLInputElement;
    const gestes: Array<[string, number, () => void]> = [
      ['saisie 12', 12, () => { champ.value = '12'; champ.dispatchEvent(new Event('input', { bubbles: true })); }],
      ['+', 13, () => document.getElementById('rp9-need-plus')!.click()],
      ['−', 12, () => document.getElementById('rp9-need-minus')!.click()],
    ];
    for (const [quoi, besoin, geste] of gestes) {
      geste();
      const l = ligne((x) => x.fam === 'eastwest' && x.incl === 10);
      expect(l.n, `${quoi} : panneaux annoncés`).toBe(besoin);
      cliquer(l.id);
      const d = doc(api);
      expect(d.geo.count, `${quoi} : panneaux posés`).toBe(l.n);
      expect(Math.round(d.annualKwh), `${quoi} : document = ligne`).toBe(lignes().find((x) => x.id === l.id)!.kwh);
    }
  }, 180000);
});
