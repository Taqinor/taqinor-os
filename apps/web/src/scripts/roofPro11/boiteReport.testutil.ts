// Montage partagé des tests de la boîte « Appliquer ces réglages à… » : un DOM, les zones, la boîte ouverte sur le premier pan.
import { JSDOM } from 'jsdom';
import { vi } from 'vitest';
import { type Ctx } from './context';
import { ctxDeBase } from './harnaisAtelier';
import { type AreaRecord } from './types';
import { createZones } from './zones';

type Fenetre = JSDOM['window'];

/** Ouvre la boîte sur `areas[0]`. `preparer` agit sur la fenêtre avant le montage ;
 *  `enPlus` complète le contexte de l'atelier ; `fermer` rend le `document` global d'avant. */
export function ouvrirBoiteReport(areas: AreaRecord[], preparer?: (fen: Fenetre) => void, enPlus: object = {}) {
  const fen = new JSDOM('<!doctype html><body><ul id="l"></ul><div id="w"></div></body>').window;
  const g = globalThis as unknown as { document?: Document };
  const avant = g.document;
  g.document = fen.document;
  const fermer = () => { g.document = avant; };
  try {
    preparer?.(fen);
    const dom = { areasListEl: fen.document.getElementById('l'), areasWindowEl: fen.document.getElementById('w') };
    const ctx = { ...ctxDeBase(areas), activeArea: () => areas[0], closed: true, dom, ...enPlus } as unknown as Ctx;
    createZones(ctx, { redrawTrace: vi.fn(), redrawObstacles: vi.fn(), recalc: vi.fn(), setStatus: vi.fn(), selectArea: vi.fn() });
    const bouton = fen.document.createElement('button');
    bouton.dataset.areaReport = areas[0].id;
    dom.areasListEl!.appendChild(bouton);
    bouton.dispatchEvent(new fen.MouseEvent('click', { bubbles: true }));
  } catch (erreur) {
    fermer();
    throw erreur;
  }
  return { fen, boite: fen.document.getElementById('rp9-pan-report'), fermer };
}
