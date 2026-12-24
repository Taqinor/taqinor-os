// @vitest-environment jsdom
// ACAL584 — alignement des rangées par post-traitement du pavage (fonction pure, sans DOM).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeMaps, loadTool, setupDom } from '../../../tests/estimatorRuntimePro11.harnais';
import { createRoofTypeSelect } from '../../lib/roofTypeSelect';
import { alignerRangees, monterAlignementRangees, EVT_POSE_RELUE, pavagePoseDe, retraitAlignementM, peindreMargeAppliquee, MOTIF_ORIGINE_INCONNUE } from './alignementRangees';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  type FreeGeom, FREE_EDGE_EPS_M, hardViolationsFor, panelOutsideOutline, panelCornersFor, panelCornersUV, toENU, toUV,
  type FreeViolation, type Vec2,
} from '../../lib/freeLayout';
import { rangeesDeModules } from './numerotation';
import { type ModeAlignement, MODES_ALIGNEMENT } from './alignementRangees';
import { createLayoutEditor } from './layoutEditor';
import { carteEditeurFactice, depsEditeur } from './harnaisAtelier';
import { type Ctx } from './context';
import { type LayoutPlan } from './types';
import { deserializeLayout, serializeLayout } from './prefill'; // ACAL2072 — persistance

// ACAL2072 — le contexte du VRAI outil : la scène WebGL est absente en jsdom, on relève le `ctx` que l'outil lui passe.
const pris: { ctx: Ctx | null } = { ctx: null };
vi.mock('./scene3d', async (orig) => {
  const reel = await orig<typeof import('./scene3d')>();
  return { ...reel, createScene3d: (ctx: Ctx, ...r: unknown[]) => { pris.ctx = ctx; return (reel.createScene3d as (...a: unknown[]) => unknown)(ctx, ...r); } };
});

// ACAL890 — compteur des comparaisons de chevauchement (le contrôle réel est appelé tel quel).
const comparaisons = vi.hoisted(() => ({ autres: [] as number[] }));
vi.mock('../../lib/freeLayout', async (orig) => {
  const reel = await orig<typeof import('../../lib/freeLayout')>();
  return { ...reel, hardViolationsFor: (...a: Parameters<typeof reel.hardViolationsFor>) => { comparaisons.autres.push(a[3].length); return reel.hardViolationsFor(...a); } };
});

const W = 1.13;
/** Tronçon libre de 10,30 m (x de 0 à 10,30), 6 m de profondeur ; u = x, v = y. */
const geom = (obstacles: FreeGeom['obstacles'] = []): FreeGeom => ({
  u: [1, 0], s: [0, 1], widthM: W, depthM: 1,
  ringENU: [[0, -3], [10.3, -3], [10.3, 3], [0, 3]], obstacles,
});
const rangee = (n: number, x0 = W / 2, y = 0) => Array.from({ length: n }, (_, k) => ({ cx: x0 + k * W, cy: y }));
const bords = (p: { cx: number }[]) => ({ g: p[0].cx - W / 2, d: 10.3 - (p[p.length - 1].cx + W / 2) });

describe('ACAL584 — alignerRangees', () => {
  it('Centre : 9 modules jointifs de 1,13 m dans 10,30 m ⇒ 0,065 m de chaque côté (1 cm), compte constant', () => {
    const r = alignerRangees(geom(), rangee(9), 'centre');
    expect(r.panels).toHaveLength(9);
    const b = bords(r.panels);
    expect(Math.abs(b.g - 0.065)).toBeLessThan(0.01);
    expect(Math.abs(b.d - 0.065)).toBeLessThan(0.01);
    expect(r.immobiles).toEqual([]);
  });
  it('Droite colle la rangée au bout du tronçon', () => {
    const b = bords(alignerRangees(geom(), rangee(9), 'droite').panels);
    expect(b.d).toBeLessThan(0.01);
  });
  it('Justifié : premier et dernier aux bouts, jeux égaux', () => {
    const p = alignerRangees(geom(), rangee(5), 'justifie').panels;
    const b = bords(p);
    expect(b.g).toBeLessThan(0.01);
    expect(b.d).toBeLessThan(0.01);
    const jeux = p.slice(1).map((q, k) => q.cx - p[k].cx);
    for (const j of jeux) expect(j).toBeCloseTo(jeux[0], 6);
  });
  it('Gauche ⇒ positions identiques', () => {
    const p = rangee(4);
    expect(alignerRangees(geom(), p, 'gauche').panels).toEqual(p);
  });
  it('un obstacle bloque la translation ⇒ rangée en place + motif nommé', () => {
    const obs = [{ ring: [[9.9, -0.5], [10.2, -0.5], [10.2, 0.5], [9.9, 0.5]] as [number, number][], clearanceM: 0 }];
    const p = rangee(8); // se termine à 9,04 m ; 0,86 m jusqu'à l'obstacle
    const r = alignerRangees(geom(obs), p, 'droite');
    const b = bords(r.panels);
    expect(b.d).toBeGreaterThan(0.2); // bloqué avant le bout du tronçon, jamais dans l'obstacle
    expect(r.panels.every((q) => q.cx + W / 2 <= 9.9 + 1e-6)).toBe(true);
    const bloque = alignerRangees(geom(obs), rangee(9), 'justifie'); // 9 modules : jusqu'à 10,17 m, sur l'obstacle
    expect(bloque.immobiles[0]?.motif).toContain('rangée 1 : ne peut pas bouger');
    expect(bloque.panels).toEqual(rangee(9));
  });
  it('le motif nomme la rangée par son étiquette du document (« rangée B »), le numéro à défaut', () => {
    const obs = [{ ring: [[9.9, -0.5], [10.2, -0.5], [10.2, 0.5], [9.9, 0.5]] as [number, number][], clearanceM: 0 }];
    const etiquetees = rangee(9).map((q) => ({ ...q, rangee: 'B' }));
    expect(alignerRangees(geom(obs), etiquetees, 'justifie').immobiles[0]?.motif).toContain('rangée B : ne peut pas bouger');
    expect(alignerRangees(geom(obs), rangee(9), 'justifie').immobiles[0]?.motif).toContain('rangée 1 : ne peut pas bouger');
  });
  it('le décalage n’est pas arrondi au module (mutant)', () => {
    const r = alignerRangees(geom(), rangee(9), 'centre');
    expect(r.panels[0].cx - W / 2).not.toBe(0); // un décalage fin, pas un module entier
    expect(r.panels[0].cx - W / 2).toBeLessThan(W / 2);
  });
});

// ACAL1521 — Ctrl+Z défait l'alignement ; la liste dit la pose réelle (à la réouverture aussi).
describe('ACAL1521 — Ctrl+Z après « Droite » et lecture du mode à la réouverture', () => {
  /** `grille` : la pose part de la GRILLE (lattice) comme un toit fraîchement pavé, lue par le câblage réel `pavagePoseDe`. */
  function monter(panneaux: { cx: number; cy: number }[], grille = false) {
    document.body.innerHTML = '<div class="rp9-priorite"></div>';
    const container = document.createElement('div');
    document.body.appendChild(container);
    const map = carteEditeurFactice(container, { disable: () => undefined, enable: () => undefined });
    const plan = {
      pack: { origin: [-7.6, 33.5], ringENU: [[-10, -3], [10, -3], [10, 3], [-10, 3]], azimuthDeg: 0 },
      grid: { rowWidthM: 2, footprintPerPanelM2: 2, slopeLenM: 1, panels: grille ? panneaux.map((p) => ({ ...p })) : [{ cx: 0, cy: 0 }] },
      tiltDeg: 0, family: 'S', flush: false,
    } as unknown as LayoutPlan;
    const ctx = {
      layoutMode: true, closed: true, vertices: [], obstacles: [], areas: [], roofType: 'flat', pitchDeg: 0,
      facingAzimuthDeg: 0, facingManual: false, neededPanels: 0, layoutPlan: plan, layoutState: null, layoutSel: null,
      layoutOptimalCount: grille ? panneaux.length : 0, freeMode: !grille, freeState: grille ? null : { panels: panneaux.map((p) => ({ ...p })) },
    } as unknown as Ctx;
    const editor = createLayoutEditor(ctx, depsEditeur(map));
    monterAlignementRangees({
      ctx, pose: () => (grille ? pavagePoseDe(ctx, editor) : editor.freePanels()), retraitM: () => 0,
      ancre: () => document.querySelector<HTMLElement>('.rp9-priorite'),
      poser: (p) => editor.hydrateLayout(p, undefined, 'free'), photo: () => ctx.pushWorkshopHistory?.(),
    });
    const select = document.getElementById('rp9-alignement-select') as HTMLSelectElement;
    const choisir = (v: string) => { select.value = v; select.dispatchEvent(new Event('change')); };
    return { editor, select, choisir, ctx };
  }
  const cxs = (e: { freePanels: () => { cx: number }[] }) => e.freePanels().map((p) => Math.round(p.cx * 1000));

  it('Droite puis Ctrl+Z (deux fois) : les rangées d’avant, la liste suit', () => {
    const { editor, select, choisir } = monter([{ cx: 0, cy: 0 }, { cx: -2, cy: 0 }, { cx: -4, cy: 0 }]);
    const avant = cxs(editor);
    choisir('droite');
    const apres = cxs(editor);
    expect(apres).not.toEqual(avant);
    expect(editor.undo()).toBe(true);
    expect(cxs(editor)).toEqual(avant);
    expect(select.value).toBe('gauche');
    expect(editor.redo()).toBe(true);
    expect(cxs(editor)).toEqual(apres);
    expect(select.value).toBe('droite');
    expect(editor.undo()).toBe(true);
    expect(cxs(editor)).toEqual(avant);
  });

  // Lot 64 (ACAL584, rejeu) — toit fraîchement pavé : la pose est en GRILLE, l'alignement la passe en placement libre ;
  // Ctrl+Z disait « Action annulée » mais laissait la pose centrée et la liste sur « Centre ».
  it('pose en grille : Centre puis Ctrl+Z repose les modules d’avant et la liste revient à « Gauche »', () => {
    const { editor, select, choisir, ctx } = monter([{ cx: -4, cy: 0 }, { cx: -2, cy: 0 }, { cx: 0, cy: 0 }], true);
    const xs = () => pavagePoseDe(ctx, editor).map((p) => Math.round(p.cx * 1000));
    const avant = xs();
    choisir('centre');
    expect(xs()).not.toEqual(avant);
    expect(editor.undo()).toBe(true);
    expect(xs()).toEqual(avant);
    expect(select.value).toBe('gauche');
  });

  // Lot 64 (rejeu) — la note disait « rangée 1 » quand le document (numérotation, azimut 0 : la rangée la plus au nord est A)
  // nomme B la rangée du bas. Pose réelle, modules SANS étiquette : la note reprend la lettre du document.
  it('pose sans étiquette : la rangée retenue est nommée par la lettre du document (« rangée B »), jamais par son numéro', () => {
    const { choisir } = monter([{ cx: -4, cy: 2 }, { cx: -2, cy: 2 }, { cx: -4, cy: 0 }, { cx: 9.5, cy: 0 }]);
    choisir('centre');
    const note = document.getElementById('rp9-alignement-note')!.textContent ?? '';
    expect(note).toContain('rangée B : ne peut pas bouger — contour');
    expect(note).not.toMatch(/rangée \d/);
  });

  // Lot 65 (rejeu c3) — deux tronçons bloqués d'une MÊME rangée : la phrase n'est écrite qu'une fois.
  it('deux tronçons retenus de la même rangée : une seule phrase pour cette rangée', () => {
    const { choisir } = monter([{ cx: -4, cy: 2 }, { cx: -2, cy: 2 }, { cx: -9.5, cy: 0 }, { cx: 9.5, cy: 0 }]);
    choisir('centre');
    const note = document.getElementById('rp9-alignement-note')!.textContent ?? '';
    expect(note.split('rangée B : ne peut pas bouger').length - 1).toBe(1);
  });

  it('une pose centrée rouverte (hydrateLayout) : la liste montre « Centre »', () => {
    const { editor, select, choisir } = monter([{ cx: 0, cy: 0 }, { cx: -2, cy: 0 }]);
    choisir('centre');
    const centree = editor.freePanels();
    const { select: neuf } = monter([{ cx: 5, cy: 0 }]);
    expect(neuf.value).toBe('gauche');
    // Réouverture : le document rend les positions enregistrées.
    const { editor: rouvert, select: liste } = monter([{ cx: 0, cy: 0 }, { cx: -2, cy: 0 }]);
    rouvert.hydrateLayout(centree, undefined, 'free');
    expect(liste.value).toBe('centre');
    expect(select).toBeTruthy();
  });

  // D7 (R68) — « Gauche » ne faisait rien et annonçait « Rangées alignées … Ctrl+Z restaure ».
  it('D7 — Centre puis Gauche : le pavage d’origine revient, Ctrl+Z ramène le centré ; Droite ↔ Justifié ↔ Gauche réversibles', () => {
    const { editor, select, choisir } = monter([{ cx: 0, cy: 0 }, { cx: -2, cy: 0 }, { cx: -4, cy: 0 }]);
    const origine = cxs(editor);
    choisir('centre');
    const centre = cxs(editor);
    expect(centre).not.toEqual(origine);
    choisir('gauche');
    expect(cxs(editor)).toEqual(origine);
    expect(document.getElementById('rp9-alignement-note')!.textContent).toBe('Pavage d’origine reposé — 3 modules, compte inchangé. Ctrl+Z restaure l’alignement précédent.');
    expect(editor.undo()).toBe(true);
    expect(cxs(editor)).toEqual(centre);
    expect(select.value).toBe('centre');
    choisir('droite');
    choisir('justifie');
    expect(cxs(editor)).not.toEqual(origine);
    choisir('gauche');
    expect(cxs(editor)).toEqual(origine);
  });

  // D8 (R68 j7) — pose rouverte déjà centrée : « Centre » la bougeait de quelques micromètres et
  // poussait un pas d'historique ; Ctrl+Z disait « Action annulée » sans effet visible.
  it('D8 — Centre sur une pose déjà centrée : aucun pas d’historique, Ctrl+Z défait le vrai geste d’avant', () => {
    const { editor, choisir } = monter([{ cx: 0, cy: 0 }, { cx: -2, cy: 0 }, { cx: -4, cy: 0 }]);
    const origine = cxs(editor);
    choisir('centre');
    const centre = cxs(editor);
    choisir('centre'); // même choix redit (rouverte, la liste dit déjà « Centre »)
    expect(cxs(editor)).toEqual(centre);
    expect(document.getElementById('rp9-alignement-note')!.textContent).toBe('Rangées déjà alignées (Centre) : rien n’a bougé.');
    expect(editor.undo()).toBe(true);
    expect(cxs(editor)).toEqual(origine);
    expect(editor.undo()).toBe(false);
  });

  // D9 (R68 j7) — après un alignement, la note de la disposition disait « Placement libre du dossier
  // rechargé — N panneaux reposés à l'identique » : le geste de l'utilisateur n'était pas nommé.
  it('D9 — après Centre, la note de la disposition dit l’alignement ; venu de la grille, elle dit le passage en placement libre', () => {
    const { ctx, choisir } = monter([{ cx: 0, cy: 0 }, { cx: -2, cy: 0 }, { cx: -4, cy: 0 }]);
    const noteDispo = () => document.getElementById('rp9-layout-note')!.textContent;
    choisir('centre');
    expect(noteDispo()).toBe('Rangées alignées (Centre) — 3 modules, compte inchangé. Ctrl+Z restaure.');
    ctx.freeMode = false; // pose en grille : l'alignement la fait passer en placement libre
    choisir('droite');
    expect(noteDispo()).toBe('Rangées alignées (Droite) — 3 modules, compte inchangé. Ctrl+Z restaure. La pose passe en placement libre.');
    expect(noteDispo()).not.toContain('dossier rechargé');
  });

  it('D7 — Gauche après un module déplacé à la main : rien ne bouge, la note le dit', () => {
    const { editor, select, choisir } = monter([{ cx: 0, cy: 0 }, { cx: -2, cy: 0 }]);
    choisir('centre');
    const centre = editor.freePanels().map((p) => ({ cx: p.cx, cy: p.cy }));
    editor.hydrateLayout([{ ...centre[0], cy: 1.5 }, centre[1]], undefined, 'free'); // geste à la main
    const avant = cxs(editor);
    select.value = 'gauche';
    select.dispatchEvent(new Event('change'));
    expect(cxs(editor)).toEqual(avant);
    expect(document.getElementById('rp9-alignement-note')!.textContent).toBe(
      'Le pavage d’origine n’est plus repris : des modules ont été posés ou déplacés depuis l’alignement. Rien n’a bougé ; Ctrl+Z revient en arrière geste par geste.',
    );
  });

  // Reprise R68 (b60a00672) — le pavage d'origine relevé sur un pan suivait l'utilisateur sur le pan
  // suivant : ouvrir un pan n'émet aucune relecture de pose (branche « grille » de l'éditeur).
  const ouvrirPan = (ctx: Ctx, id: string, panneaux: { cx: number; cy: number }[]) => {
    (ctx as unknown as { activeAreaId: string }).activeAreaId = id;
    ctx.freeState = { panels: panneaux.map((p) => ({ ...p })) } as Ctx['freeState']; // aucun événement émis
  };
  const noteAlignement = () => document.getElementById('rp9-alignement-note')!.textContent;

  it('Centre sur le pan A, puis Gauche sur le pan B (rien n’y a bougé) : aucun faux motif ; revenu sur A, Gauche repose le pavage de A', () => {
    const { editor, ctx, choisir } = monter([{ cx: 0, cy: 0 }, { cx: -2, cy: 0 }, { cx: -4, cy: 0 }]);
    ouvrirPan(ctx, 'A', editor.freePanels());
    const origineA = cxs(editor);
    choisir('centre');
    const centreA = editor.freePanels();
    ouvrirPan(ctx, 'B', [{ cx: 3, cy: 0 }, { cx: 5, cy: 0 }]);
    const poseB = cxs(editor);
    choisir('gauche');
    expect(cxs(editor)).toEqual(poseB);
    expect(noteAlignement()).toBe('Gauche : c’est déjà le pavage d’origine — rien n’a bougé.');
    expect(noteAlignement()).not.toContain('déplacés depuis l’alignement');
    ouvrirPan(ctx, 'A', centreA);
    choisir('gauche');
    expect(cxs(editor)).toEqual(origineA);
    expect(noteAlignement()).toBe('Pavage d’origine reposé — 3 modules, compte inchangé. Ctrl+Z restaure l’alignement précédent.');
  });

  it('le pavage d’origine du pan A n’est jamais reposé sur le pan B, même au même nombre de modules', () => {
    const { editor, ctx, choisir } = monter([{ cx: 0, cy: 0 }, { cx: -2, cy: 0 }, { cx: -4, cy: 0 }]);
    ouvrirPan(ctx, 'A', editor.freePanels());
    choisir('centre');
    const centreA = editor.freePanels();
    ouvrirPan(ctx, 'B', centreA); // pan B déjà centré à son ouverture, même géométrie de pose
    const poseB = cxs(editor);
    choisir('gauche');
    expect(cxs(editor)).toEqual(poseB);
    expect(noteAlignement()).toBe(MOTIF_ORIGINE_INCONNUE);
  });

  it('la liste redit le mode du pan ouvert quand on y revient (focus), sans garder celui du pan précédent', () => {
    const { editor, ctx, select, choisir } = monter([{ cx: 0, cy: 0 }, { cx: -2, cy: 0 }, { cx: -4, cy: 0 }]);
    ouvrirPan(ctx, 'A', editor.freePanels());
    choisir('centre');
    const centreA = editor.freePanels();
    ouvrirPan(ctx, 'B', [{ cx: 3, cy: 0 }, { cx: 5, cy: 0 }]);
    select.dispatchEvent(new Event('focus'));
    expect(select.value).toBe('gauche');
    expect(noteAlignement()).toBe('');
    ouvrirPan(ctx, 'A', centreA);
    select.dispatchEvent(new Event('focus'));
    expect(select.value).toBe('centre');
  });
});

// Le sélecteur d'alignement suit le mode Expert après le montage (il ne le lisait qu'une fois).
describe('alignement des rangées — suit le mode Expert', () => {
  it('caché hors Expert, montré quand on passe en Expert après coup, recaché au retour', async () => {
    document.body.innerHTML = '<div class="rp9-priorite"></div>';
    delete document.body.dataset.modeExpert;
    monterAlignementRangees({
      ctx: { layoutPlan: null, obstacles: [] } as never, pose: () => [], retraitM: () => 0,
      ancre: () => document.querySelector<HTMLElement>('.rp9-priorite'), poser: () => true, photo: () => undefined,
    });
    const wrap = document.getElementById('rp9-alignement-rangees') as HTMLElement;
    expect(wrap.hidden).toBe(true);
    document.body.dataset.modeExpert = '1';
    await new Promise((r) => setTimeout(r, 0));
    expect(wrap.hidden).toBe(false);
    delete document.body.dataset.modeExpert;
    await new Promise((r) => setTimeout(r, 0));
    expect(wrap.hidden).toBe(true);
  });
});

// R93 / ACAL584 (lot 25) — « Pleine rive » : rangées plaquées à gauche, place libre à droite, et Centre / Droite /
// Justifié ne bougeaient rien en annonçant « Rangées déjà alignées » : le sélecteur retranchait le retrait latéral
// GARDÉ (marge conservée) même quand la marge était retirée, puis taisait le refus de place.
describe('R93 — alignement en « Pleine rive » : la note dit la vérité', () => {
  /** Anneau de 20 m (x de -10 à 10) ; 9 modules de 2 m jointifs à gauche (18 m) ⇒ 2 m libres à droite. */
  function montePleineRive(retrait: () => number, posees?: { cx: number; cy: number }[], obstacles: unknown[] = []) {
    document.body.innerHTML = '<div class="rp9-priorite"></div>';
    const container = document.createElement('div');
    document.body.appendChild(container);
    const map = carteEditeurFactice(container, { disable: () => undefined, enable: () => undefined });
    const plan = {
      pack: { origin: [-7.6, 33.5], ringENU: [[-10, -3], [10, -3], [10, 3], [-10, 3]], azimuthDeg: 0 },
      grid: { rowWidthM: 2, footprintPerPanelM2: 2, slopeLenM: 1, panels: [{ cx: 0, cy: 0 }] },
      tiltDeg: 0, family: 'S', flush: false,
    } as unknown as LayoutPlan;
    const panneaux = posees ?? Array.from({ length: 9 }, (_, k) => ({ cx: -9 + 2 * k, cy: 0 }));
    const ctx = {
      layoutMode: true, closed: true, vertices: [], obstacles, areas: [], roofType: 'flat', pitchDeg: 0,
      facingAzimuthDeg: 0, facingManual: false, neededPanels: 0, layoutPlan: plan, layoutState: null, layoutSel: null,
      layoutOptimalCount: 0, freeMode: true, freeState: { panels: panneaux.map((p) => ({ ...p })) },
    } as unknown as Ctx;
    const editor = createLayoutEditor(ctx, depsEditeur(map));
    monterAlignementRangees({
      ctx, pose: () => editor.freePanels(), retraitM: retrait,
      ancre: () => document.querySelector<HTMLElement>('.rp9-priorite'),
      poser: (p) => editor.hydrateLayout(p, undefined, 'free'), photo: () => ctx.pushWorkshopHistory?.(),
    });
    const select = document.getElementById('rp9-alignement-select') as HTMLSelectElement;
    const choisir = (v: string) => { select.value = v; select.dispatchEvent(new Event('change')); };
    const note = () => document.getElementById('rp9-alignement-note')!.textContent ?? '';
    return { editor, choisir, note };
  }
  const gauchesM = (e: { freePanels: () => { cx: number }[] }) => e.freePanels().map((p) => p.cx);

  it('retrait latéral gardé de 1,2 m malgré la pleine rive : rien ne bouge, la note NE dit PAS « déjà alignées » et nomme le retrait', () => {
    const { editor, choisir, note } = montePleineRive(() => 1.2); // l'ancien câblage : le retrait gardé, marge retirée ou non
    const avant = gauchesM(editor);
    choisir('centre');
    expect(gauchesM(editor)).toEqual(avant);
    expect(note()).not.toContain('déjà alignées');
    expect(note()).toContain('rangée A');
    expect(note()).toContain('retrait latéral');
  });

  it('retrait effectif nul (pleine rive) : Centre, Droite et Justifié bougent vraiment les rangées', () => {
    expect(retraitAlignementM('remove', 1.2)).toBe(0);
    expect(retraitAlignementM('keep', 1.2)).toBe(1.2);
    const { editor, choisir, note } = montePleineRive(() => retraitAlignementM('remove', 1.2));
    const avant = gauchesM(editor);
    choisir('centre');
    const centre = gauchesM(editor);
    expect(centre[0] - avant[0]).toBeCloseTo(1, 1); // 2 m libres à droite ⇒ 1 m de chaque côté
    expect(note()).toBe('Rangées alignées (Centre) — 9 modules, compte inchangé. Ctrl+Z restaure.');
    choisir('droite'); // « droite » est le sens u du pan (ici vers l'ouest) : la rangée revient plaquée de l'autre bord
    expect(Math.abs(gauchesM(editor)[0] - avant[0])).toBeLessThan(0.01);
    expect(gauchesM(editor)[0] - 1 - -10).toBeGreaterThanOrEqual(-1e-9); // jamais en dehors du contour : coin gauche >= -10 m
    expect(note()).toBe('Rangées alignées (Droite) — 9 modules, compte inchangé. Ctrl+Z restaure.');
    choisir('justifie');
    expect(note()).toBe('Rangées alignées (Justifié) — 9 modules, compte inchangé. Ctrl+Z restaure.'); // plus de « (Justifié (jeux égaux)) »
  });

  it('une rangée qui a vraiment tout de suite sa place (déjà centrée) dit encore « déjà alignées »', () => {
    const { choisir, note } = montePleineRive(() => 0);
    choisir('centre');
    choisir('centre');
    expect(note()).toBe('Rangées déjà alignées (Centre) : rien n’a bougé.');
  });

  // ACAL2072 — deux rangées décalées, marge retirée, de la place libre : chaque mode les bouge et la note ne dit jamais « déjà alignées ».
  it('ACAL2072 — Pleine rive, deux rangées décalées avec de la place libre : Centre, Droite et Justifié les alignent', () => {
    const decalees = [...Array.from({ length: 7 }, (_, k) => ({ cx: -9 + 2 * k, cy: -1.2 })), ...Array.from({ length: 6 }, (_, k) => ({ cx: -8 + 1.4 + 2 * k, cy: 1.2 }))];
    for (const mode of ['centre', 'droite', 'justifie']) {
      const { editor, choisir, note } = montePleineRive(() => retraitAlignementM('remove', 1.2), decalees.map((p) => ({ ...p })));
      const avant = gauchesM(editor);
      choisir(mode);
      expect(gauchesM(editor), mode).not.toEqual(avant);
      expect(note(), mode).not.toContain('déjà alignées');
      expect(note(), mode).toContain('Rangées alignées');
    }
  });

  // ACAL2072 (relecture lot 26, D1) — un obstacle dans un trou plus étroit qu'un module, entre un bloc de 4 et un bloc de 3
  // de la même rangée (2 mm de jeu de chaque côté), 1,398 m libres à gauche et 3,398 m à droite : Centre et Droite ne
  // bougeaient le tronçon que de 1,5 à 3 mm et la note disait « Rangées déjà alignées » ; c'est l'obstacle qui la retient.
  it('ACAL2072 — Pleine rive, obstacle entre deux blocs d’une rangée : Centre et Droite nomment l’obstacle, jamais « déjà alignées »', () => {
    const obstacle = { id: 'o1', centerLng: -7.6, centerLat: 33.5, lengthM: 0.6, widthM: 0.6, type: 'other', degagementM: 0.3 };
    const bord = 0.6 + 0.002; // demi-largeur de l'obstacle + dégagement, et 2 mm de jeu
    const posees = [
      ...Array.from({ length: 4 }, (_, k) => ({ cx: -bord - 1 - 2 * k, cy: 0 })),
      ...Array.from({ length: 3 }, (_, k) => ({ cx: bord + 1 + 2 * k, cy: 0 })),
    ];
    for (const mode of ['centre', 'droite']) {
      const { choisir, note } = montePleineRive(() => retraitAlignementM('remove', 1.2), posees.map((p) => ({ ...p })), [obstacle]);
      choisir(mode);
      expect(note(), mode).not.toContain('déjà alignées');
      expect(note(), mode).toContain('rangée A');
      expect(note(), mode).toContain('obstacle');
    }
  });

  // ACAL2072 (relecture lot 26, R1) — la garde contre la FAUSSE alerte : rangée déjà centrée, un obstacle entre deux
  // blocs de 4 (2 mm de jeu de chaque côté), 1,398 m libres de chaque bord. La place visée (lue au-delà des modules de
  // bout) est la place actuelle : Centre ne dit rien d'autre que « déjà alignées » et ne pousse aucun pas d'historique.
  it('ACAL2072 — rangée déjà centrée, obstacle entre ses blocs : Centre ⇒ « déjà alignées », aucun pas d’historique, aucun « ne peut pas atteindre sa place »', () => {
    const obstacle = { id: 'o1', centerLng: -7.6, centerLat: 33.5, lengthM: 0.6, widthM: 0.6, type: 'other', degagementM: 0.3 };
    const bord = 0.6 + 0.002;
    const posees = [-1, 1].flatMap((s) => Array.from({ length: 4 }, (_, k) => ({ cx: s * (bord + 1 + 2 * k), cy: 0 })));
    const { editor, choisir, note } = montePleineRive(() => retraitAlignementM('remove', 1.2), posees.map((p) => ({ ...p })), [obstacle]);
    const avant = gauchesM(editor);
    choisir('centre');
    expect(note()).not.toContain('ne peut pas atteindre sa place');
    expect(note()).toBe('Rangées déjà alignées (Centre) : rien n’a bougé.');
    expect(gauchesM(editor)).toEqual(avant);
    expect(editor.undo()).toBe(false);
  });

  it('alignerRangees : un tronçon trop court pour ses modules entre les retraits nomme son motif (jamais muet)', () => {
    const r = alignerRangees(geom(), rangee(9), 'centre', 0.5); // 9 × 1,13 = 10,17 m dans 10,30 − 1,00 m
    expect(r.panels).toEqual(rangee(9));
    expect(r.immobiles).toHaveLength(1);
    expect(r.immobiles[0].motif).toContain('rangée 1 : ne peut pas bouger');
    expect(r.immobiles[0].motif).toContain('retrait latéral');
  });

  it('Pleine rive, 9 × 1,13 m dans 10,30 m, rangée posée pile sur le contour (0,5 mm en dehors) : Centre donne 0,065 m de chaque côté à 1 cm, rien n’est refusé « contour »', () => {
    const r = alignerRangees(geom(), rangee(9, W / 2 - 0.0005), 'centre', retraitAlignementM('remove', 0.5));
    expect(r.immobiles).toEqual([]);
    const b = bords(r.panels);
    expect(Math.abs(b.g - 0.065)).toBeLessThan(0.01);
    expect(Math.abs(b.d - 0.065)).toBeLessThan(0.01);
  });
  // R93 (critique outil-toit-4) — la tolérance de 1 mm valait pour la pose ACTUELLE et pour l'axe u seulement : une rangée
  // posée pile sur l'arête HAUTE ou BASSE du pan (pleine rive) ne bougeait pas en Centre alors que 0,13 m sont libres.
  it('rangée pile sur l’arête HAUTE (y = 2,5, coin à y = 3), Centre ⇒ 0,065 m de chaque côté, aucune rangée immobile', () => {
    const r = alignerRangees(geom(), rangee(9, W / 2, 2.5), 'centre', 0);
    expect(r.immobiles).toEqual([]);
    const b = bords(r.panels);
    expect(Math.abs(b.g - 0.065)).toBeLessThan(0.01);
    expect(Math.abs(b.d - 0.065)).toBeLessThan(0.01);
    expect(r.panels.every((q) => q.cy === 2.5)).toBe(true); // translation en u seule
  });
  it('rangée pile sur l’arête BASSE (y = -2,5), Centre ⇒ 0,065 m de chaque côté', () => {
    const r = alignerRangees(geom(), rangee(9, W / 2, -2.5), 'centre', 0);
    expect(r.immobiles).toEqual([]);
    const b = bords(r.panels);
    expect(Math.abs(b.g - 0.065)).toBeLessThan(0.01);
    expect(Math.abs(b.d - 0.065)).toBeLessThan(0.01);
  });
  it('0,5 mm au-dessus de l’arête haute (dans la tolérance) : Centre bouge ; à 2 mm (au-delà) : reste refusé « contour »', () => {
    const proche = alignerRangees(geom(), rangee(9, W / 2, 2.5005), 'centre', 0);
    expect(proche.immobiles).toEqual([]);
    expect(Math.abs(bords(proche.panels).g - 0.065)).toBeLessThan(0.01);
    expect(alignerRangees(geom(), rangee(9, W / 2, 2.502), 'centre', 0).immobiles[0]?.motif).toContain('contour');
    const bas = alignerRangees(geom(), rangee(9, W / 2, -2.5005), 'centre', 0); // 0,5 mm sous l’arête basse
    expect(bas.immobiles).toEqual([]);
    expect(Math.abs(bords(bas.panels).g - 0.065)).toBeLessThan(0.01);
    expect(alignerRangees(geom(), rangee(9, W / 2, -2.502), 'centre', 0).immobiles[0]?.motif).toContain('contour');
  });
  it('la tolérance ne vaut pas pour l’axe u : la rangée ne dépasse jamais le bout du tronçon', () => {
    const r = alignerRangees(geom(), rangee(9, W / 2, 2.5), 'droite', 0);
    expect(r.panels[8].cx + W / 2).toBeLessThanOrEqual(10.3 + 1e-9);
  });
  // ACAL2072 (relecture lot 43, R1 O2/O3) — toit 9 × 7 m, retrait latéral GARDÉ de 1,2 m : la place libre vaut 6,60 m.
  // Un centrage ne laisse JAMAIS deux retraits inégaux sur une rangée qui tient (le retrait gardé vaut des deux côtés) ;
  // une rangée qui ne tient pas reste en place et la note le dit : aucun « aligné » faux.
  const geom9x7 = (pas: number): FreeGeom => ({ u: [1, 0], s: [0, 1], widthM: pas, depthM: 1, ringENU: [[-4.5, -3.5], [4.5, -3.5], [4.5, 3.5], [-4.5, 3.5]], obstacles: [] });
  const ligne = (n: number, x0: number, y: number, pas: number) => Array.from({ length: n }, (_, k) => ({ cx: x0 + k * pas, cy: y }));
  const retraits = (p: { cx: number }[], pas: number) => ({ g: p[0].cx - pas / 2 + 4.5, d: 4.5 - (p[p.length - 1].cx + pas / 2) });

  it('rangée qui tient entre les retraits gardés (4 modules de 1,323 m, 5,29 m dans 6,60 m) : Centre ⇒ retraits égaux des deux côtés, ≥ 1,2 m', () => {
    const pas = 1.323;
    const r = alignerRangees(geom9x7(pas), ligne(4, -4.5 + pas / 2 + 1.2, 0, pas), 'centre', 1.2);
    expect(r.immobiles).toEqual([]);
    const b = retraits(r.panels, pas);
    expect(Math.abs(b.g - b.d)).toBeLessThan(0.01);
    expect(b.g).toBeGreaterThanOrEqual(1.2 - 1e-6);
  });
  it('pose de 6 + 5 modules (pas 1,323 m) avec 1,2 m gardé : aucune des deux rangées ne tient, Centre ne dit jamais « aligné » et nomme le retrait', () => {
    const pas = 1.323;
    const pose = [...ligne(6, -3.829, 2.376, pas), ...ligne(5, -3.829, -0.973, pas)];
    const r = alignerRangees(geom9x7(pas), pose, 'centre', 1.2);
    expect(r.panels).toEqual(pose);
    expect(r.immobiles.map((i) => i.rangee)).toEqual([1, 2]);
    for (const i of r.immobiles) expect(i.motif).toContain('retrait latéral de 1,20 m de chaque côté compris');
    expect(r.immobiles[1].motif).toContain('6 modules (7,94 m) ne tiennent pas dans la place libre de 6,60 m');
    expect(r.immobiles[0].motif).toContain('5 modules (6,62 m) ne tiennent pas dans la place libre de 6,60 m');
  });
  it('pose re-pavée 3 × 2,383 m (7,15 m, retrait 1,22 m à gauche, 0,59 m à droite) : Centre refuse (0,92 m de chaque côté violerait le 1,2 m gardé), la pose reste telle que pavée', () => {
    const pas = 2.404;
    const pose = ligne(3, -2.089, 0, pas).map((p) => ({ ...p }));
    const g = { ...geom9x7(2.383), widthM: 2.383 };
    const r = alignerRangees(g, pose, 'centre', 1.2);
    expect(r.panels).toEqual(pose);
    expect(r.immobiles[0].motif).toContain('3 modules (7,15 m) ne tiennent pas dans la place libre de 6,60 m');
    const b = retraits(pose, 2.383);
    expect(b.g).toBeCloseTo(1.22, 2);
    expect(b.d).toBeCloseTo(0.59, 2);
  });
  it('à 2 mm en dehors du contour (au-delà de la tolérance de 1 mm), la pose actuelle reste refusée « contour »', () => {
    const r = alignerRangees(geom(), rangee(9, W / 2 - 0.002), 'centre', 0);
    expect(r.immobiles[0]?.motif).toContain('contour');
  });
  it('câblage : l’entrée passe le retrait effectif de la marge (pleine rive ⇒ 0), pas le retrait gardé', () => {
    const src = readFileSync(resolve(process.cwd(), 'src/scripts/roof-tool-pro11.ts'), 'utf-8');
    expect(src).toMatch(/retraitM: \(\) => retraitAlignementM\(sel\.margin, setbacks\.lateralM\)/);
  });
});

describe('ACAL584 — revalidation de la position cible', () => {
  it('ACAL584 — une cible qui tombe sur un obstacle ⇒ rangée en place, note « ne peut pas bouger — obstacle »', () => {
    const obs = [{ ring: [[2.4, -0.5], [3.2, -0.5], [3.2, 0.5], [2.4, 0.5]] as [number, number][], clearanceM: 0 }];
    const p = [{ cx: 0.565, cy: 0 }, { cx: 1.695, cy: 0 }, { cx: 3.945, cy: 0 }];
    const r = alignerRangees(geom(obs), p, 'justifie');
    expect(r.immobiles).toEqual([{ rangee: 1, motif: 'rangée 1 : ne peut pas bouger — obstacle' }]);
    expect(r.panels).toEqual(p);
  });
});

// ACAL890 — à 2 000 modules la relecture de la pose (trois alignements) gelait l'atelier : chaque pas de chaque rangée était
// comparé à TOUS les autres modules. Une rangée ne bouge qu'en u : seuls les modules dont la bande v croise la sienne comptent.
describe('ACAL890 — alignerRangees ne compare une rangée qu’aux modules de sa bande', () => {
  const grand: FreeGeom = { u: [1, 0], s: [0, 1], widthM: W, depthM: 1, ringENU: [[0, -1], [30, -1], [30, 40], [0, 40]], obstacles: [] };
  it('20 rangées de 20 modules : aucun contrôle ne voit les 380 modules des autres rangées, et chaque rangée est centrée', () => {
    const p = Array.from({ length: 20 }, (_, r) => rangee(20, W / 2 + 1, 2 * r)).flat();
    comparaisons.autres.length = 0;
    const r = alignerRangees(grand, p, 'centre');
    expect(comparaisons.autres.length).toBeGreaterThan(0);
    expect(Math.max(...comparaisons.autres)).toBe(0);
    for (let k = 0; k < 20; k++) {
      const ligne = r.panels.slice(20 * k, 20 * k + 20);
      expect(ligne[0].cx - W / 2).toBeCloseTo(30 - (ligne[19].cx + W / 2), 2);
    }
  });
  it('un module d’une AUTRE rangée dont la bande croise la sienne arrête encore la rangée (Droite)', () => {
    const p = [...rangee(3, W / 2 + 1, 0), { cx: 20, cy: 0.6 }];
    const r = alignerRangees(grand, p, 'droite');
    expect(r.panels[2].cx + W / 2).toBeLessThanOrEqual(20 - W / 2 + 0.01);
    expect(r.panels[2].cx + W / 2).toBeGreaterThan(20 - W / 2 - 0.06);
  });
});

// ACAL2072 — l'ÉCRAN monté : l'outil réel passe au sélecteur le retrait effectif de la marge choisie (Pleine rive ⇒ 0),
// puis la pose alignée survit à la relecture (sérialiser puis recharger le plan).
describe('ACAL2072 — outil monté : « Pleine rive » aligne les rangées, la pose alignée est relue à l’identique', () => {
  beforeEach(() => {
    fakeMaps.length = 0; pris.ctx = null;
    setupDom();
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network'))));
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

  async function monterOutil() {
    const init = await loadTool();
    init({ maptilerKey: 'test', reducedMotion: true, roofType: createRoofTypeSelect(document) });
    const ctx = pris.ctx!;
    const plan = {
      pack: { origin: [-7.6, 33.5], ringENU: [[-10, -3], [10, -3], [10, 3], [-10, 3]], azimuthDeg: 0 },
      grid: { rowWidthM: 2, footprintPerPanelM2: 2, slopeLenM: 1, panels: [{ cx: 0, cy: 0 }] },
      tiltDeg: 0, family: 'S', flush: false,
    } as unknown as LayoutPlan;
    Object.assign(ctx, {
      layoutMode: true, closed: true, roofType: 'flat', pitchDeg: 0, layoutPlan: plan, freeMode: true,
      freeState: { panels: Array.from({ length: 9 }, (_, k) => ({ cx: -9 + 2 * k, cy: 0 })) },
    });
    return ctx;
  }
  const choisir = (v: string) => {
    const select = document.getElementById('rp9-alignement-select') as HTMLSelectElement;
    select.value = v; select.dispatchEvent(new Event('change'));
  };
  const note = () => document.getElementById('rp9-alignement-note')!.textContent ?? '';
  const xs = (ctx: Ctx) => (ctx.freeState!.panels as { cx: number }[]).map((p) => p.cx);

  it('ACAL2072 — marge conservée : les rangées ne bougent pas et la note nomme le retrait ; Pleine rive : Centre aligne, la pose relue est identique', async () => {
    const ctx = await monterOutil();
    const plan = ctx.layoutPlan;
    const lateral = document.getElementById('rp9-setback-lateral') as HTMLInputElement; // retrait latéral gardé : 1,2 m
    lateral.value = '1.2'; lateral.dispatchEvent(new Event('change'));
    Object.assign(ctx, { layoutPlan: ctx.layoutPlan, freeState: { panels: Array.from({ length: 9 }, (_, k) => ({ cx: -9 + 2 * k, cy: 0 })) } });
    const depart = xs(ctx);
    choisir('centre');
    expect(xs(ctx)).toEqual(depart);
    expect(note()).not.toContain('déjà alignées');
    expect(note()).toContain('retrait latéral');
    // Le geste de l'utilisateur : la puce « Pleine rive » du groupe marge.
    vi.stubGlobal('confirm', () => true); // PV28 : changer la marge d'une pose posée demande confirmation
    (document.querySelector('[data-margin="remove"]') as HTMLButtonElement).click();
    Object.assign(ctx, { layoutPlan: plan, freeMode: true, freeState: { panels: depart.map((cx) => ({ cx, cy: 0 })) } }); // pose reprise à gauche, marge retirée
    choisir('centre');
    const alignee = xs(ctx);
    expect(alignee[0] - depart[0]).toBeCloseTo(1, 1); // 2 m libres à droite ⇒ 1 m de chaque côté
    expect(note()).toContain('Rangées alignées (Centre)');
    // Relecture de la pose (réouverture, Ctrl+Z) : la liste redit la pose RÉELLE, lue avec le même retrait effectif.
    document.dispatchEvent(new Event(EVT_POSE_RELUE));
    expect((document.getElementById('rp9-alignement-select') as HTMLSelectElement).value).toBe('centre');
    expect(note()).toContain('Pose relue');
    expect(xs(ctx)).toEqual(alignee);
  });

  it('ACAL2062 (rejeu 20) — un retrait négatif : la phrase nomme lequel des quatre retraits est refusé, la frappe reste', async () => {
    await monterOutil();
    const refus = (id: string) => {
      const el = document.getElementById(id) as HTMLInputElement;
      el.value = '-2'; el.dispatchEvent(new Event('change'));
      expect(el.value).toBe('-2');
      return document.getElementById('rp9-setback-note')!.textContent;
    };
    expect(refus('rp9-setback-extremity')).toBe('Retrait d’extrémité : Un retrait négatif n’existe pas : 0 m (pleine rive) est appliqué.');
    expect(refus('rp9-setback-parapet')).toMatch(/^Retrait d’acrotère : /);
  });

  it('Virgule — « 0,6 » dans un retrait et dans le débord est lu 0,6 m ; « abc » garde la valeur précédente et le dit', async () => {
    const ctx = await monterOutil();
    const lateral = document.getElementById('rp9-setback-lateral') as HTMLInputElement;
    expect(lateral.type).toBe('text'); // un champ nombre efface la virgule dans Chromium
    lateral.value = '0,6'; lateral.dispatchEvent(new Event('change'));
    expect(lateral.value).toBe('0,6');
    expect(document.getElementById('rp9-setback-note')!.textContent).not.toMatch(/vide|illisible/);
    const debord = document.getElementById('rp9-overhang-input') as HTMLInputElement;
    debord.value = '0,6'; debord.dispatchEvent(new Event('input'));
    expect(ctx.overhangM).toBe(0.6);
    debord.value = '0.4'; debord.dispatchEvent(new Event('input')); // le point reste lu comme avant
    expect(ctx.overhangM).toBe(0.4);
    debord.value = 'abc'; debord.dispatchEvent(new Event('input'));
    expect(ctx.overhangM).toBe(0.4); // jamais 0 en silence
    expect(document.getElementById('rp9-status')!.textContent).toBe('Débord : Valeur illisible — le débord précédent est conservé.');
    debord.value = '3,5'; debord.dispatchEvent(new Event('input'));
    expect(ctx.overhangM).toBe(3.5);
    expect(document.getElementById('rp9-status')!.textContent).toBe('Débord inhabituel (3.5 m) — appliqué tel quel, vérifiez la valeur.');
  });

  // ACAL2072 (persistance) — la pose alignée est celle que le document enregistre, et celle qu'il rend au rechargement.
  it('ACAL2072 — Pleine rive puis Centre : le document écrit les abscisses alignées en pose libre, relues telles quelles', async () => {
    const ctx = await monterOutil();
    const plan = ctx.layoutPlan;
    vi.stubGlobal('confirm', () => true);
    (document.querySelector('[data-margin="remove"]') as HTMLButtonElement).click();
    Object.assign(ctx, { layoutPlan: plan, freeMode: true, freeState: { panels: Array.from({ length: 9 }, (_, k) => ({ cx: -9 + 2 * k, cy: 0 })) } });
    choisir('centre');
    const alignee = xs(ctx);
    expect(alignee[0]).toBeCloseTo(-8, 1);
    const actif = ctx.areas.find((a) => a.id === ctx.activeAreaId)!;
    actif.renderPlan = { ...(plan as object), count: 1, grid: { ...(plan as unknown as { grid: object }).grid, kwc: 0.5 } } as never;
    const doc = serializeLayout(ctx, 0);
    const geo = doc.zones.find((z) => z.geometry)?.geometry as { panels: { cx: number }[]; mode?: string };
    expect(geo.mode).toBe('free');
    expect(geo.panels.map((p) => p.cx)).toEqual(alignee);
    const relue = deserializeLayout(doc).find((p) => p.geometrieEnregistree)?.geometrieEnregistree;
    expect(relue?.mode).toBe('free');
    expect(relue?.panels.map((p) => p.cx)).toEqual(alignee);
  });
});

describe('Toit terrasse (Guidé) — les reculs appliqués sont publiés sur le bloc des retraits', () => {
  it('marge gardée : les valeurs saisies ; pleine rive : 0', () => {
    document.body.innerHTML = '<div class="rp9-setbacks"></div>';
    const d = () => document.querySelector<HTMLElement>('.rp9-setbacks')!.dataset;
    peindreMargeAppliquee(document, 'keep', { lateralM: 0.6, extremityM: 0.7, parapetM: 0.8 });
    expect([d().reculLateralM, d().reculExtremiteM, d().reculAcrotereM]).toEqual(['0.6', '0.7', '0.8']);
    peindreMargeAppliquee(document, 'remove', { lateralM: 0.6 });
    expect([d().reculLateralM, d().reculExtremiteM, d().reculAcrotereM]).toEqual(['0', '0', '0']);
    document.body.innerHTML = '';
  });
});

// Lot 69 — ORACLE : l'alignement d'avant le lot 69, recopié tel quel (chaque tronçon comparé à tous les modules de sa bande,
// chaque pas de 5 cm essayé). L'index et les pas sautés ne doivent RIEN changer au résultat.
interface Pose { cx: number; cy: number; angleDeg?: number; rangee?: string }
const MOTIF: Record<FreeViolation, string> = {
  outline: 'contour', overlap: 'autre panneau', obstacle: 'obstacle', pan: 'autre pan', setback: 'retrait', gap: 'écart',
};
const PAS_M = 0.05;

/** Nom court d'un mode pour une phrase (« Justifié », pas « Justifié (jeux égaux) » : pas de parenthèse dans la parenthèse). */
const nomCourt = (mode: ModeAlignement): string =>
  (MODES_ALIGNEMENT.find((m) => m.id === mode)?.label ?? mode).replace(/\s*\(.*\)\s*$/, '');
const mm = (m: number): string => `${(Math.round(m * 100) / 100).toFixed(2).replace('.', ',')} m`;

/** R93 — les contraintes DURES, avec la tolérance « pile sur la rive » (1 mm, `FREE_EDGE_EPS_M`) que le pavage et la pose libre
 *  accordent déjà : une rangée plaquée au bord (pleine rive) a un coin EXACTEMENT sur l'arête, que `panelOutsideOutline` (strict)
 *  tranche au hasard de l'arrondi — d'où le faux « ne peut pas bouger — contour » sur une rangée qui ne dépasse pas. */
function violationsDures(
  g: FreeGeom, ringUV: readonly Vec2[], c: readonly Vec2[], autres: readonly (readonly Vec2[])[], extra: readonly (readonly Vec2[])[],
  tolerant: boolean | 'v',
): FreeViolation[] {
  const v = hardViolationsFor(g, ringUV, c, autres, extra);
  if (!tolerant || !v.includes('outline')) return v;
  const gx = c.reduce((a, p) => a + p[0], 0) / c.length;
  const gy = c.reduce((a, p) => a + p[1], 0) / c.length;
  // 'v' : la rangée qu'on DÉPLACE le long de u garde sa tolérance de 1 mm sur l'axe v seulement (arête haute/basse du pan,
  // qu'elle longe sans la quitter) ; en u, la course reste stricte : jamais un module au-delà du bout du tronçon.
  const serre = tolerant === 'v'
    ? c.map(([x, y]): Vec2 => [x, y + Math.sign(gy - y) * FREE_EDGE_EPS_M])
    : c.map(([x, y]): Vec2 => {
      const d = Math.hypot(x - gx, y - gy) || 1;
      return [x + ((gx - x) / d) * FREE_EDGE_EPS_M, y + ((gy - y) / d) * FREE_EDGE_EPS_M];
    });
  return panelOutsideOutline(serre, ringUV) ? v : v.filter((x) => x !== 'outline');
}

/** Rangées (v voisins à une demi-profondeur près), coupées en tronçons au premier vide d'un module. */
function troncons(g: FreeGeom, uv: readonly Vec2[]): { rangee: number; idx: number[] }[] {
  const ordre = uv.map((_, i) => i).sort((a, b) => uv[a][1] - uv[b][1] || uv[a][0] - uv[b][0]);
  const rangees: number[][] = [];
  for (const i of ordre) {
    const cur = rangees[rangees.length - 1];
    if (cur && uv[i][1] - uv[cur[0]][1] <= g.depthM / 2) cur.push(i);
    else rangees.push([i]);
  }
  const out: { rangee: number; idx: number[] }[] = [];
  rangees.forEach((r, k) => {
    const tri = [...r].sort((a, b) => uv[a][0] - uv[b][0]);
    let cur: number[] = [];
    for (const i of tri) {
      if (cur.length && uv[i][0] - uv[cur[cur.length - 1]][0] > 2 * g.widthM) {
        out.push({ rangee: k + 1, idx: cur });
        cur = [];
      }
      cur.push(i);
    }
    out.push({ rangee: k + 1, idx: cur });
  });
  return out;
}

/** Aligne les rangées de `panels` ; rend les nouvelles poses (même ordre, même compte) et
 *  les rangées restées en place avec leur motif. `retraitM` = retrait latéral gardé aux deux bouts.
 *  `azimutDeg` (azimut du pan) : un module sans étiquette prend la lettre que la numérotation du document lui donne. */
function ancienAligner<T extends Pose>(
  g: FreeGeom,
  panels: readonly T[],
  mode: ModeAlignement,
  retraitM = 0,
  azimutDeg?: number,
): { panels: T[]; immobiles: { rangee: number; motif: string }[] } {
  const sortie = panels.map((p) => ({ ...p }));
  const immobiles: { rangee: number; motif: string }[] = [];
  if (mode === 'gauche' || !panels.length) return { panels: sortie, immobiles };
  const ringUV = g.ringENU.map(([x, y]) => toUV(g, x, y));
  const portee = Math.max(...ringUV.map(([u]) => u)) - Math.min(...ringUV.map(([u]) => u));
  const uv = panels.map((p) => toUV(g, p.cx, p.cy));
  // ACAL890 — un tronçon ne glisse qu'en u : seuls les modules dont la bande v croise la sienne peuvent le gêner (deux
  // emprises disjointes en v sont séparées par l'axe v, test exact). Sans ce tri, 2 000 modules gelaient l'atelier (n² × pas).
  const bandeV = (c: readonly Vec2[]) => [Math.min(...c.map((q) => q[1])), Math.max(...c.map((q) => q[1]))];
  const bandes = panels.map((p) => bandeV(panelCornersFor(g, p)));
  // La lettre de rangée ÉCRITE au document (`rangeesDeModules`, celle de la numérotation), pour une pose sans étiquette.
  const lettres = new Map<T, string>();
  if (typeof azimutDeg === 'number') for (const r of rangeesDeModules(panels, azimutDeg)) for (const m of r.modules) lettres.set(m, r.nom);
  for (const { rangee, idx } of troncons(g, uv)) {
    const dans = new Set(idx);
    // Le document nomme les rangées par leur étiquette : la note fait de même, le numéro d'ordre seulement à défaut.
    const nom = idx.map((i) => panels[i].rangee || lettres.get(panels[i])).find((e): e is string => typeof e === 'string' && e !== '') ?? String(rangee);
    const bas = Math.min(...idx.map((i) => bandes[i][0])) - 1e-3, haut = Math.max(...idx.map((i) => bandes[i][1])) + 1e-3;
    const autres = sortie.map((p, i) => (dans.has(i) || bandes[i][1] < bas || bandes[i][0] > haut ? null : panelCornersFor(g, p))).filter((c): c is Vec2[] => !!c);
    const pose = (du: number, sous: readonly number[] = idx): FreeViolation[] => {
      for (const i of sous) {
        const c = panelCornersUV(g, uv[i][0] + du, uv[i][1], panels[i].angleDeg ?? 0);
        const v = violationsDures(g, ringUV, c, autres, [], du === 0 ? true : 'v'); // la pose ACTUELLE est tolérée à 1 mm ; un déplacement aussi, sur l'axe v seulement (arête haute/basse) — jamais hors du contour en u
        if (v.length) return v;
      }
      return [];
    };
    const refus = pose(0);
    if (refus.length) {
      immobiles.push({ rangee, motif: `rangée ${nom} : ne peut pas bouger — ${MOTIF[refus[0]]}` });
      continue;
    }
    // Course maximale d'un bloc dans un sens : pas grossier jusqu'au premier refus, puis dichotomie.
    const course = (sens: 1 | -1, sous: readonly number[] = idx): number => {
      let ok = 0;
      while (ok + PAS_M <= portee && !pose(sens * (ok + PAS_M), sous).length) ok += PAS_M;
      let ko = ok + PAS_M;
      for (let k = 0; k < 10; k++) {
        const m = (ok + ko) / 2;
        if (pose(sens * m, sous).length) ko = m;
        else ok = m;
      }
      return ok;
    };
    const gauche = Math.min(...idx.map((i) => uv[i][0])) - g.widthM / 2;
    const droite = Math.max(...idx.map((i) => uv[i][0])) + g.widthM / 2;
    const tri = [...idx].sort((a, b) => uv[a][0] - uv[b][0]);
    const coursePleine = { [-1]: course(-1), [1]: course(1) } as Record<1 | -1, number>;
    const L = gauche - coursePleine[-1] + retraitM;
    const R = droite + coursePleine[1] - retraitM;
    const n = idx.length;
    let cible: number[] | null = null; // centres u visés, dans l'ordre croissant de u
    // ACAL2072 — la place libre AU-DELÀ du module de bout, lui seul : quand le tronçon entier va moins loin, c'est un
    // obstacle (ou le contour) ENTRE ses modules qui le retient ; la cible d'alignement se lit sur cette place-là.
    const retenue = ([-1, 1] as const).map((sens) => {
      const libre = course(sens, [tri[sens > 0 ? tri.length - 1 : 0]]);
      return libre - coursePleine[sens] > 0.005 ? { sens, libre, v: pose(sens * (coursePleine[sens] + 0.001))[0] } : null;
    });
    if (R - L < n * g.widthM) {
      // Rangée qui remplit déjà tout le tronçon (à 5 mm près) : elle est alignée, rien à dire.
      if (n * g.widthM - (R - L) <= 0.005) continue;
      // Jamais muet : sans motif la note disait « déjà alignées » alors que rien ne pouvait bouger.
      immobiles.push({
        rangee,
        motif: `rangée ${nom} : ne peut pas bouger — ${n} module${n > 1 ? 's' : ''} (${mm(n * g.widthM)}) ne tiennent pas dans la place libre de ${mm(Math.max(0, R - L))}, retrait latéral de ${mm(retraitM)} de chaque côté compris`,
      });
      continue;
    }
    const cibleEntre = (l: number, r: number): number[] | null => {
      if (mode === 'centre') return tri.map((i) => uv[i][0] + (l + (r - l - (droite - gauche)) / 2 - gauche));
      if (mode === 'droite') return tri.map((i) => uv[i][0] + (r - droite));
      if (n < 2) return null;
      const jeu = (r - l - n * g.widthM) / (n - 1);
      return tri.map((_, k) => l + g.widthM / 2 + k * (g.widthM + jeu));
    };
    cible = cibleEntre(L, R);
    if (!cible) {
      immobiles.push({ rangee, motif: `rangée ${nom} : un seul module, rien à justifier` });
      continue;
    }
    const poses = tri.map((i, k) => ({ i, u: cible![k] }));
    const ctrl: Vec2[][] = [];
    let motif: FreeViolation | null = null;
    for (const { i, u } of poses) {
      const c = panelCornersUV(g, u, uv[i][1], panels[i].angleDeg ?? 0);
      const v = violationsDures(g, ringUV, c, autres, ctrl, true);
      if (v.length) {
        motif = v[0];
        break;
      }
      ctrl.push(c);
    }
    if (motif) {
      immobiles.push({ rangee, motif: `rangée ${nom} : ne peut pas bouger — ${MOTIF[motif]}` });
      continue;
    }
    // ACAL2072 — la cible atteignable n'est pas la cible d'alignement (à 5 mm près) : la rangée est retenue, et le dit,
    // même si elle a bougé de quelques millimètres ; sinon la note concluait « déjà alignées ».
    const [rg, rd] = retenue;
    const ideale = rg || rd ? cibleEntre(rg ? gauche - rg.libre + retraitM : L, rd ? droite + rd.libre - retraitM : R) : null;
    if (ideale && ideale.some((u, k) => Math.abs(u - cible![k]) >= 0.005)) {
      const raisons = [...new Set((mode === 'droite' ? [rd] : retenue).filter((r) => !!r).map((r) => (r!.v ? MOTIF[r!.v] : 'contrainte de pose')))];
      immobiles.push({ rangee, motif: `rangée ${nom} : ne peut pas atteindre sa place — ${raisons.join(', ')} entre ses modules` });
    }
    for (const { i, u } of poses) {
      const [cx, cy] = toENU(g, u, uv[i][1]);
      sortie[i].cx = cx;
      sortie[i].cy = cy;
    }
  }
  return { panels: sortie, immobiles };
}

describe('Lot 69 — alignerRangees rapide rend la même pose que l’ancien, au millimètre', () => {
  /** Hasard à graine fixe (mulberry32). */
  const hasard = (graine: number) => () => {
    graine = (graine + 0x6d2b79f5) | 0;
    let t = Math.imul(graine ^ (graine >>> 15), 1 | graine);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  /** Toit tiré au sort : repère tourné, contour parfois en biais, obstacles, rangées jointives ou décalées, trous. */
  function toit(graine: number) {
    const r = hasard(graine);
    const a = r() < 0.5 ? 0 : r() * Math.PI;
    const u: Vec2 = [Math.cos(a), Math.sin(a)], sAxe: Vec2 = [-Math.sin(a), Math.cos(a)];
    const enu = (x: number, y: number): Vec2 => [x * u[0] + y * sAxe[0], x * u[1] + y * sAxe[1]];
    const L = 8 + 14 * r(), H = 5 + 9 * r(), biais = r() < 0.4 ? 3 * r() : 0;
    const obstacles = Array.from({ length: Math.floor(4 * r()) }, () => {
      const x = r() * L, y = r() * H, w = 0.2 + r(), h = 0.2 + r();
      return { ring: [enu(x, y), enu(x + w, y), enu(x + w, y + h), enu(x, y + h)], clearanceM: r() < 0.5 ? 0 : 0.3 * r() };
    });
    const g: FreeGeom = { u, s: sAxe, widthM: W, depthM: 1.7, ringENU: [enu(0, 0), enu(L, 0), enu(L - biais, H), enu(0, H)], obstacles };
    const panels: Pose[] = [];
    const jointives = r() < 0.5;
    for (let y = 0.85 + (r() < 0.5 ? 0 : r()); y + 0.85 <= H + 1e-9; y += jointives ? 1.7 : 1.7 + r()) {
      let x = W / 2 + (r() < 0.5 ? 0 : 2 * r());
      while (x + W / 2 <= L - biais) {
        const [cx, cy] = enu(x, y + (r() < 0.1 ? 0.3 * r() : 0));
        if (r() > 0.12) panels.push(r() < 0.05 ? { cx, cy, angleDeg: 10 * r() } : { cx, cy });
        x += W + (r() < 0.7 ? 0 : 3 * r());
      }
    }
    return { g, panels, retrait: r() < 0.6 ? 0 : 0.6 * r() };
  }

  it('60 toits tirés au hasard, trois modes : mêmes places (1 mm) et mêmes motifs', () => {
    let bougees = 0, restees = 0;
    for (let graine = 1; graine <= 60; graine++) {
      const { g, panels, retrait } = toit(graine);
      for (const mode of ['centre', 'droite', 'justifie'] as const) {
        const avant = ancienAligner(g, panels, mode, retrait), apres = alignerRangees(g, panels, mode, retrait);
        expect(apres.immobiles, `graine ${graine} ${mode}`).toEqual(avant.immobiles);
        apres.panels.forEach((p, i) => {
          expect(Math.hypot(p.cx - avant.panels[i].cx, p.cy - avant.panels[i].cy), `graine ${graine} ${mode} module ${i}`).toBeLessThan(0.001);
          if (Math.hypot(p.cx - panels[i].cx, p.cy - panels[i].cy) >= 0.005) bougees++;
        });
        restees += avant.immobiles.length;
      }
    }
    comparaisons.autres.length = 0;
    expect(bougees).toBeGreaterThan(300); // le tirage exerce bien les glissements…
    expect(restees).toBeGreaterThan(15); // … et les refus
  }, 120_000);
});
