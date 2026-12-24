// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { geleDefilementPendantGeste, optionsGestesCarte, poserGardeDeuxDoigts, type GlisseTactile } from './gestesCarte';
import { reafficherEpingleApresEffacement } from './repriseEpingle'; // ACAL1423
import { masquerMarqueur } from './epingleClient';
import { peindreAvis } from './obstacleSaisie'; // D-D
import { createObstaclesUi } from './obstaclesUi'; // D-A, D-C
import { type Ctx } from './context';

describe('ACAL952 — gestes de la carte au toucher', () => {
  it('pointeur tactile : gestes coopératifs et libellé français', () => {
    const o = optionsGestesCarte({ matchMedia: (q) => ({ matches: q === '(pointer: coarse)' }) });
    expect(o.cooperativeGestures).toBe(true);
    expect(o.locale?.['CooperativeGesturesHandler.MobileHelpText']).toMatch(/deux doigts/);
  });

  it('pointeur fin ou sans matchMedia : pas de gestes coopératifs', () => {
    expect(optionsGestesCarte({ matchMedia: () => ({ matches: false }) }).cooperativeGestures).toBe(false);
    expect(optionsGestesCarte({}).cooperativeGestures).toBe(false);
  });

  // T4-X2-011 — la boussole s'appelait « Drag to rotate map, click to reset north » et son voisin « Find my location » :
  // textes anglais de la bibliothèque de carte, lus par un lecteur d'écran et en infobulle.
  it('T4-X2-011 — tactile ou non : les boutons de la carte portent des noms français', () => {
    for (const fenetre of [{ matchMedia: () => ({ matches: true }) }, { matchMedia: () => ({ matches: false }) }, {}]) {
      const locale = optionsGestesCarte(fenetre).locale ?? {};
      expect(locale['NavigationControl.ResetBearing']).toBe('Faire pivoter la carte (glisser) ; cliquer pour revenir au nord');
      expect(locale['GeolocateControl.FindMyLocation']).toBe('Me localiser');
      expect(locale['NavigationControl.ZoomIn']).toBe('Zoomer');
      expect(locale['NavigationControl.ZoomOut']).toBe('Dézoomer');
      expect(Object.values(locale).join(' ')).not.toMatch(/\b(map|my|location|Zoom in|Zoom out)\b/);
    }
  });

  it("annule l'événement DOM seulement quand un geste est actif", () => {
    const preventDefault = vi.fn();
    geleDefilementPendantGeste({ originalEvent: { preventDefault } }, false);
    expect(preventDefault).not.toHaveBeenCalled();
    geleDefilementPendantGeste({ originalEvent: { preventDefault } }, true);
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(() => geleDefilementPendantGeste({}, true)).not.toThrow();
  });
});

describe('ACAL1423 — Effacer : le marqueur du lead est replanté', () => {
  it('l’épingle masquée à la fermeture redevient visible, sans être retirée', () => {
    const el = { hidden: false } as HTMLElement;
    const remove = vi.fn();
    const marqueur = { remove, getElement: () => el };
    masquerMarqueur(marqueur); // fermeture du toit (ACAL972)
    expect(el.hidden).toBe(true);
    reafficherEpingleApresEffacement(marqueur); // « Effacer »
    expect(el.hidden).toBe(false);
    expect(remove).not.toHaveBeenCalled();
    masquerMarqueur(marqueur); // un nouveau tracé la masque à nouveau à la fermeture
    expect(el.hidden).toBe(true);
  });

  it('sans épingle : aucune erreur', () => {
    expect(() => reafficherEpingleApresEffacement(null)).not.toThrow();
  });
});

describe('P101-00 — un second doigt ne déplace jamais un sommet', () => {
  function banc(etat: Partial<GlisseTactile>) {
    const ecouteurs: Record<string, (e: { points?: unknown[] }) => void> = {};
    const carte = {
      dragPan: { enable: vi.fn() },
      on: (type: string, f: (e: { points?: unknown[] }) => void) => { ecouteurs[type] = f; },
    };
    const complet: GlisseTactile = {
      drawing: false, drawStart: null, moveVertex: null, moveObs: null, suppressClick: false,
      jeterPhotoAtelier: vi.fn(), ...etat,
    };
    const reprises = { sommet: vi.fn(), obstacle: vi.fn(), apercu: vi.fn() };
    poserGardeDeuxDoigts(carte, complet, reprises);
    return { ecouteurs, carte, etat: complet, reprises };
  }

  it('sommet déjà déplacé : rendu à son départ, photo jetée, glissé terminé', () => {
    const b = banc({ moveVertex: { startLng: -7.6, startLat: 33.5, moved: true } });
    b.ecouteurs.touchstart({ points: [{}, {}] });
    expect(b.reprises.sommet).toHaveBeenCalledWith([-7.6, 33.5]);
    expect(b.etat.jeterPhotoAtelier).toHaveBeenCalledTimes(1);
    expect(b.etat.moveVertex).toBeNull();
    expect(b.carte.dragPan.enable).toHaveBeenCalled();
    b.ecouteurs.touchmove({ points: [{}, {}] });
    expect(b.reprises.sommet).toHaveBeenCalledTimes(1);
  });

  it('un seul doigt : le glissé continue', () => {
    const b = banc({ moveVertex: { startLng: 0, startLat: 0, moved: true } });
    b.ecouteurs.touchstart({ points: [{}] });
    b.ecouteurs.touchmove({ points: [{}] });
    expect(b.etat.moveVertex).not.toBeNull();
    expect(b.reprises.sommet).not.toHaveBeenCalled();
  });

  it('coin seulement touché, obstacle en cours de dessin, geste coupé par le système', () => {
    const saisi = banc({ moveVertex: { startLng: 0, startLat: 0, moved: false } });
    saisi.ecouteurs.touchmove({ points: [{}, {}] });
    expect(saisi.reprises.sommet).not.toHaveBeenCalled();
    expect(saisi.etat.jeterPhotoAtelier).not.toHaveBeenCalled();
    expect(saisi.etat.moveVertex).toBeNull();
    const dessin = banc({ drawing: true, drawStart: {} });
    dessin.ecouteurs.touchcancel({});
    expect(dessin.etat.drawing).toBe(false);
    expect(dessin.reprises.apercu).toHaveBeenCalled();
    const obstacle = banc({ moveObs: { startLng: 1, startLat: 2, moved: true } });
    obstacle.ecouteurs.touchstart({ points: [{}, {}] });
    expect(obstacle.reprises.obstacle).toHaveBeenCalledWith([1, 2]);
  });
});

describe('D-D : l’avis d’un obstacle se dit sous ses cotes, pas au bas de la fiche', () => {
  it('« en recouvre un autre » suit la rangée Longueur / Largeur', () => {
    document.body.innerHTML = '<div id="rp9-obs-edit"><p>Titre</p><div id="cotes"><label><input id="rp9-obs-length"></label><label><input id="rp9-obs-width"></label></div><button id="bas"></button></div>';
    const o = { id: 'a', centerLng: -7.6, centerLat: 33.5, lengthM: 1, widthM: 1 };
    const hote = document.getElementById('rp9-obs-edit');
    peindreAvis(hote, o as never, { obstacles: [o, { ...o, id: 'b' }] } as never);
    expect(document.getElementById('cotes')?.nextElementSibling?.textContent).toBe('Cet obstacle en recouvre un autre.');
  });
});

/** Le vrai atelier d'obstacles, la carte réduite à ce qu'il lit (`sous` = l'obstacle rendu sous le doigt). */
function atelierObstacles(corps: string, sous = '') {
  document.head.innerHTML = '';
  document.body.innerHTML = `<button id="rp9-obstacle"></button>${corps}`;
  const ctx = { obstacles: [], exclusionZones: [], areas: [], selectedObsId: null, obstacleMode: false, environment: [], closed: true, vertices: [] } as unknown as Ctx;
  const map = { getSource: () => undefined, getLayer: () => undefined, getCanvas: () => ({ style: {} }), on: () => {}, triggerRepaint: () => {}, dragPan: { enable() {}, disable() {} }, queryRenderedFeatures: () => (sous ? [{ properties: { id: sous } }] : []) } as never;
  const dits: string[] = [];
  const ui = createObstaclesUi(ctx, { map, recalc: () => {}, setStatus: (m) => dits.push(m), redrawTrace: () => {} });
  return { ctx, ui, dits };
}

describe('D-A : au doigt, la fiche d’obstacle et le bloc Bâtiment font 44 px', () => {
  it('l’atelier pose la règle, sous `pointer: coarse` seulement', () => {
    atelierObstacles('<div id="rp9-obs-edit"></div>');
    const css = [...document.querySelectorAll('style')].map((e) => e.textContent).join('');
    expect(css).toMatch(/^@media \(pointer: coarse\) \{/);
    for (const zone of ['#rp9-obs-edit', '#rp9-shade-batiment', '#rp11-batiment']) expect(css).toContain(zone);
    expect(css).toContain('min-height: 44px');
  });
});

describe('D-C : toucher un obstacle amène sa fiche à la vue', () => {
  const REF: [number, number] = [-7.6, 33.5];
  it('toucher sans glisser : la zone qui défile remonte jusqu’à la fiche, et elle seule', () => {
    const { ctx, ui } = atelierObstacles('<div id="hors"><div id="zone" style="overflow-y: auto"><div id="rp9-obs-edit" hidden></div></div></div>', 'a');
    ctx.obstacles.push({ id: 'a', centerLng: REF[0], centerLat: REF[1], lengthM: 1, widthM: 1 } as never);
    const [hors, zone, fiche] = ['hors', 'zone', 'rp9-obs-edit'].map((id) => document.getElementById(id) as HTMLElement);
    Object.defineProperties(zone, { scrollHeight: { value: 900 }, clientHeight: { value: 200 } });
    zone.getBoundingClientRect = () => ({ top: 100, bottom: 300 }) as DOMRect;
    fiche.getBoundingClientRect = () => ({ top: 640, bottom: 940 }) as DOMRect;
    expect(ui.tryBeginMove(REF, { x: 10, y: 10 } as never)).toBe(true);
    ui.endMove();
    expect(zone.scrollTop).toBe(540);
    expect(hors.scrollTop).toBe(0);
  });
  it('la phrase de pose ne promet plus qu’un toucher suffit : elle nomme la fiche', () => {
    const { ui, dits } = atelierObstacles('<div id="rp9-obs-edit" hidden></div>');
    ui.setObstacleMode(true);
    ui.beginDraw(REF, { x: 10, y: 10 } as never);
    ui.endDraw(REF, { x: 10, y: 10 } as never);
    expect(dits.at(-1)).toBe('Obstacle ajouté, le calepinage l’évite. Ajustez-le dans sa fiche « Obstacle sélectionné », ou ajoutez-en un autre.');
  });
});
