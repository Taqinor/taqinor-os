// @vitest-environment jsdom
// ACAL304 (D-ACAL-27, moitié site) — CAPTURE MULTI-PANS sur /devis/mon-toit.
//
// SOURCE RÉELLE : `bootCaptureOnly` + `createMapDraw` + `isSimplePolygon` ne sont pas
// simulés. Seule la FRONTIÈRE carte (MapLibre) est remplacée par une carte factice qui
// route clics/double-clics comme le ferait la vraie, et le géocodage inverse réseau est
// coupé (fetch factice).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Handler = (e: unknown) => void;
const handlers: Record<string, Handler[]> = {};
const sources: Record<string, { data: unknown }> = {};

vi.mock('maplibre-gl', () => {
  class FakeMap {
    doubleClickZoom = { disable: () => {} };
    constructor() {
      for (const k of Object.keys(handlers)) delete handlers[k];
      for (const k of Object.keys(sources)) delete sources[k];
    }
    on(ev: string, fn: Handler) {
      (handlers[ev] ??= []).push(fn);
    }
    once(ev: string, fn: Handler) {
      (handlers[ev] ??= []).push(fn);
    }
    addControl() {}
    addSource(id: string, spec: { data: unknown }) {
      sources[id] = { data: spec.data };
    }
    addLayer() {}
    getSource(id: string) {
      const s = sources[id];
      return s ? { setData: (d: unknown) => { s.data = d; } } : undefined;
    }
    getZoom() { return 10; }
    jumpTo() {}
    flyTo() {}
    getCenter() { return { lng: -7.6, lat: 33.5 }; }
  }
  class Ctl {}
  return { Map: FakeMap, NavigationControl: Ctl, GeolocateControl: class { on() {} } };
});
vi.mock('maplibre-gl/dist/maplibre-gl.css?url', () => ({ default: 'x.css' }));

import { bootCaptureOnly, buildRoofLayout, type CaptureState } from './captureBoot';

const fire = (ev: string, e: unknown) => (handlers[ev] ?? []).forEach((h) => h(e));
const click = (lng: number, lat: number) => fire('click', { lngLat: { lng, lat } });
const dbl = (lng: number, lat: number) => fire('dblclick', { lngLat: { lng, lat }, preventDefault: () => {} });
const press = (id: string) => (document.getElementById(id) as HTMLButtonElement).click();

/** Dessine un carré fermé (3 clics + « Terminer le tracé ») d'origine (lng0, lat0). */
function dessinerPan(lng0: number, lat0: number) {
  click(lng0, lat0);
  click(lng0 + 0.0002, lat0);
  click(lng0 + 0.0002, lat0 + 0.0002);
  click(lng0, lat0 + 0.0002);
  press('rp9-finish');
}

let etats: CaptureState[];
const dernier = () => etats[etats.length - 1];

function monter(extra: Partial<Parameters<typeof bootCaptureOnly>[0]> = {}) {
  etats = [];
  bootCaptureOnly({
    maptilerKey: 'K',
    reducedMotion: true,
    roofInputMode: () => 'draw',
    onCaptureChange: (s) => etats.push(s),
    ...extra,
  } as Parameters<typeof bootCaptureOnly>[0]);
  fire('load', {});
}

beforeEach(() => {
  document.body.innerHTML = `
    <div id="rp9-map"></div><p id="rp9-status"></p>
    <button id="rp9-finish" disabled></button>
    <button id="rp9-undo-point" hidden></button>
    <button id="rp9-clear"></button>
    <button id="rp9-add-pan" hidden></button>
    <button id="rp9-remove-pan" hidden></button>
    <span id="rp9-area-value"></span>`;
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
});
afterEach(() => vi.unstubAllGlobals());

describe('ACAL304 — capture multi-pans', () => {
  it('trois pans fermés donnent roofLayout à trois zones et roofOutline = premier pan', () => {
    monter();
    dessinerPan(-7.6, 33.5);
    press('rp9-add-pan');
    dessinerPan(-7.5995, 33.5);
    press('rp9-add-pan');
    dessinerPan(-7.599, 33.5);

    const s = dernier();
    expect(s.layout?.version).toBe(2);
    expect(s.layout?.source).toBe('lead');
    expect(s.layout?.zones).toHaveLength(3);
    expect(s.layout?.zones.map((z) => z.label)).toEqual(['Pan 1', 'Pan 2', 'Pan 3']);
    // sommets zones en [lng, lat]
    expect(s.layout?.zones[0].vertices[0]).toEqual([-7.6, 33.5]);
    // roofOutline = PREMIER pan, en [lat, lng]
    expect(s.outline).toHaveLength(4);
    expect(s.outline[0]).toEqual([33.5, -7.6]);
    expect(s.outline[1][1]).toBeCloseTo(-7.5998, 9);
    expect(s.outline[3]).toEqual([33.5002, -7.6]);
    // roofPoint = centroïde du premier pan
    expect(s.pin?.lng).toBeCloseTo(-7.5999, 6);
    expect(s.pin?.lat).toBeCloseTo(33.5001, 6);
    expect(s.pans).toHaveLength(3);
    // aucun chiffre ajouté (ni pente, ni module, ni puissance)
    expect(Object.keys(s.layout!).sort()).toEqual(['pin', 'source', 'version', 'zones']);
    expect(Object.keys(s.layout!.zones[0]).sort()).toEqual(['id', 'label', 'vertices']);
    // chaque pan reste visible : la source des pans contient les deux pans précédents
    const fc = sources['rp9-pans'].data as { features: unknown[] };
    expect(fc.features).toHaveLength(2);
  });

  it('un seul pan : corps identique à aujourd’hui', () => {
    monter();
    dessinerPan(-7.6, 33.5);
    const s = dernier();
    expect(s.layout).toBeNull();
    expect(s.pans).toHaveLength(1);
    expect(s.outline).toHaveLength(4);
    expect(buildRoofLayout([])).toBeNull();
  });

  it('contour croisé refusé', () => {
    monter();
    // nœud papillon : le 4e point ferait croiser l'anneau => refusé par isSimplePolygon
    click(-7.6, 33.5);
    click(-7.5998, 33.5002);
    click(-7.5998, 33.5);
    click(-7.6, 33.5002);
    // le 4e point (qui croiserait AB et CD) n'est PAS posé : le contour reste à 3 sommets
    expect(dernier().outline).toHaveLength(3);
    expect(dernier().outline).not.toContainEqual([33.5002, -7.6]);
    expect(document.getElementById('rp9-status')!.textContent).toMatch(/Coin 4 refusé : .*du coin 3 au coin 4 croiserait le côté du coin 1 au coin 2/);
    expect(dernier().layout).toBeNull();
  });

  it('E110-2 — un U commencé au coin haut gauche : aucun coin légitime n’est refusé', () => {
    monter();
    // Parcours du relecteur : (0,0), 4,37 m est, 7,21 m sud, 6 m est (fond de la cour)…
    const coins: [number, number][] = [
      [0, 0], [4.37, 0], [4.37, -7.21], [10.37, -7.21], [10.37, 0], [14.74, 0], [14.74, -12], [0, -12],
    ];
    for (const [est, nord] of coins) click(-7.6 + est / 92_790, 33.5 + nord / 111_195);
    expect(dernier().outline).toHaveLength(8);
    press('rp9-finish');
    expect(document.getElementById('rp9-status')!.textContent).not.toMatch(/crois/);
    expect(dernier().pans).toHaveLength(1);
  });

  it('« Retirer ce pan » retire le dernier pan', () => {
    monter();
    dessinerPan(-7.6, 33.5);
    press('rp9-add-pan');
    dessinerPan(-7.5995, 33.5);
    expect(dernier().layout?.zones).toHaveLength(2);
    press('rp9-remove-pan');
    expect(dernier().pans).toHaveLength(1);
    expect(dernier().layout).toBeNull();
    expect(dernier().outline[0]).toEqual([33.5, -7.6]);
  });

  it('restauration sessionStorage des pans', () => {
    monter();
    dessinerPan(-7.6, 33.5);
    press('rp9-add-pan');
    dessinerPan(-7.5995, 33.5);
    press('rp9-add-pan');
    dessinerPan(-7.599, 33.5);
    const sauve = JSON.parse(JSON.stringify(dernier().pans));

    // remontée : la page repasse les pans persistés
    monter({ hydratePans: sauve });
    const s = dernier();
    expect(s.pans).toEqual(sauve);
    expect(s.layout?.zones).toHaveLength(3);
    expect(s.outline).toEqual(sauve[0]);
  });
});

describe('toits-110 — un contour en cours qui se croise n’est jamais transmis', () => {
  /** Coin (x, y) en mètres autour de (-7.6, 33.5) : la même valeur sert au clic et à l'attendu. */
  const coin = (x: number, y: number): [number, number] => [
    -7.6 + x / (111_320 * Math.cos((33.5 * Math.PI) / 180)),
    33.5 + y / 111_320,
  ];
  const tracer = (...metres: Array<[number, number]>) => metres.forEach(([x, y]) => click(...coin(x, y)));
  const attendu = (...metres: Array<[number, number]>) => metres.map(([x, y]) => coin(x, y).reverse());
  const TROIS: Array<[number, number]> = [[0, 0], [10, 0], [10, 10]];

  it.each<[number, number]>([[14, 6], [15, 5]])('4ᵉ coin (%d, %d) croisant la fermeture : le dernier contour simple reste transmis', (x, y) => {
    monter();
    tracer(...TROIS, [x, y]);
    expect(dernier().outline).toEqual(attendu(...TROIS));
    expect(dernier().pans).toEqual([]);
  });

  it('quatre coins simples non fermés : transmis tous les quatre', () => {
    monter();
    tracer(...TROIS, [0, 10]);
    expect(dernier().outline).toEqual(attendu(...TROIS, [0, 10]));
  });

  it('un 5ᵉ coin qui redresse le tracé : tout le contour est de nouveau transmis', () => {
    monter();
    tracer(...TROIS, [14, 6], [14, 16]);
    expect(dernier().outline).toEqual(attendu(...TROIS, [14, 6], [14, 16]));
  });

  // Un vrai double-clic = deux `click` au même point puis un `dblclick` (MapLibre).
  const doubleCliquer = (x: number, y: number) => {
    tracer([x, y], [x, y]);
    dbl(...coin(x, y));
  };
  const statut = () => document.getElementById('rp9-status')!.textContent;
  const QUATRE: Array<[number, number]> = [[0, 0], [12, 1], [11, 9], [-1, 8]];

  it.each([
    ['antihoraire', QUATRE],
    ['horaire', [QUATRE[0], QUATRE[3], QUATRE[2], QUATRE[1]]],
  ])('double-clic sur le 4ᵉ coin (sens %s) : pan fermé à 4 coins exacts', (_sens, coins) => {
    monter();
    tracer(...coins.slice(0, 3));
    doubleCliquer(...coins[3]);
    expect(dernier().pans).toEqual([attendu(...coins)]);
    expect(dernier().outline).toEqual(attendu(...coins));
  });

  it.each([
    ['antihoraire', QUATRE],
    ['horaire', [QUATRE[0], QUATRE[3], QUATRE[2], QUATRE[1]]],
  ])('dernier coin doublé (sens %s) puis « Terminer » : fermé, jamais « se croise »', (_sens, coins) => {
    monter();
    tracer(...coins, coins[3]);
    press('rp9-finish');
    expect(statut()).not.toMatch(/crois/);
    expect(dernier().pans).toEqual([attendu(...coins)]);
  });

  it('double-clic en premier geste : ni contour fermé ni contour transmis', () => {
    monter();
    doubleCliquer(0, 0);
    expect(dernier().pans).toEqual([]);
    expect(dernier().outline).toEqual([]);
  });

  it('un coin puis double-clic sur un 2ᵉ : ni contour fermé ni contour transmis', () => {
    monter();
    tracer([0, 0]);
    doubleCliquer(10, 0);
    expect(dernier().pans).toEqual([]);
    expect(dernier().outline).toEqual([]);
  });

  it('aller-retour A-B-A (aire nulle) : ni fermé ni transmis', () => {
    monter();
    tracer([0, 0], [10, 0]);
    doubleCliquer(0, 0);
    press('rp9-finish');
    expect(dernier().pans).toEqual([]);
    expect(dernier().outline).toEqual([]);
  });

  it('trois coins alignés puis « Terminer » : ni fermé ni transmis', () => {
    monter();
    tracer([0, 0], [5, 0], [10, 0]);
    press('rp9-finish');
    expect(dernier().pans).toEqual([]);
    expect(dernier().outline).toEqual([]);
  });
});
