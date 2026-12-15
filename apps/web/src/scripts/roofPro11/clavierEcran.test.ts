// @vitest-environment jsdom
//
// Lot 25 — D5 + ACAL1528 : les touches de l'atelier sur le CHEMIN RÉEL DE L'ÉCRAN.
//
// Les tests voisins appellent `draw.clavier.frappe(...)` ou `editor.collerSelection()` en direct : ils
// ne passent PAS par l'écouteur `document` que `createMapDraw` et `createLayoutEditor` branchent
// réellement, ni par le gestionnaire `window` de l'écran React (`RaccourcisAtelier.jsx` : Suppr →
// `raccourcis.supprimer` → `removeCells(selection)`, Ctrl+V → `raccourcis.coller`). Ici : un vrai
// `KeyboardEvent` posé sur `document.body`, les DEUX écouteurs de production construits sur le MÊME
// `ctx`, et un écouteur `window` qui rejoue ce que fait l'écran. Une touche, un seul propriétaire.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMapDraw } from './mapDraw';
import { createLayoutEditor } from './layoutEditor';
import { viderCollage } from './collage';
import { carteEditeurFactice, ctxTraceVide, depsEditeur, methodesCarteInertes } from './harnaisAtelier';
import { type Ctx } from './context';
import { type LayoutPlan } from './types';
import { type FreePanel } from '../../lib/freeLayout';
import { readFileSync } from 'node:fs';
import { gestesObstacle } from './obstaclesUi';

const NOTE_TRACE = 'Contour déjà fermé';

function plan(halfWidthM: number): LayoutPlan {
  return {
    pack: { origin: [-7.6, 33.5], ringENU: [[-halfWidthM, -halfWidthM], [halfWidthM, -halfWidthM], [halfWidthM, halfWidthM], [-halfWidthM, halfWidthM]], azimuthDeg: 0 },
    grid: { rowWidthM: 2, footprintPerPanelM2: 2, slopeLenM: 1, panels: [{ cx: 0, cy: 0 }] },
    tiltDeg: 0,
    family: 'S',
    flush: false,
  } as unknown as LayoutPlan;
}

// Chaque `createMapDraw` / `createLayoutEditor` ajoute un écouteur `document` jamais retiré : on les
// enregistre pour que les ateliers d'un test précédent ne répondent pas à la frappe du suivant.
const posees: Array<[string, EventListenerOrEventListenerObject, unknown]> = [];
const ajoutOrigine = document.addEventListener.bind(document);
beforeEach(() => {
  document.addEventListener = ((type: string, fn: EventListenerOrEventListenerObject, opts?: unknown) => {
    posees.push([type, fn, opts]);
    ajoutOrigine(type, fn, opts as never);
  }) as typeof document.addEventListener;
  viderCollage();
});
afterEach(() => {
  for (const [type, fn, opts] of posees.splice(0)) document.removeEventListener(type, fn, opts as never);
  document.addEventListener = ajoutOrigine;
  document.body.innerHTML = '';
});

/** L'atelier tel que l'écran le monte : tracé + éditeur de pose sur le même `ctx`, contour fermé. */
function atelierPose(panels: FreePanel[], halfWidthM = 40) {
  document.body.innerHTML = '<div id="rp9-barre"><button type="button" id="rp9-finish"></button></div>';
  const conteneur = document.createElement('div');
  document.body.appendChild(conteneur);
  const carte = {
    ...carteEditeurFactice(conteneur),
    ...methodesCarteInertes(),
    getSource: () => undefined,
    addSource: vi.fn(),
    removeSource: vi.fn(),
    getZoom: () => 19,
    getCenter: () => ({ lng: -7.62, lat: 33.58 }),
    getCanvas: () => ({ clientWidth: 800, clientHeight: 600, style: {} }),
  };
  const ctx = {
    ...ctxTraceVide(),
    closed: true,
    layoutMode: true,
    layoutState: { cells: [], occupied: new Set<number>() },
    layoutPlan: plan(halfWidthM),
    layoutSel: null,
    freeMode: true,
    freeState: { panels },
    roofType: 'flat',
    pitchDeg: 0,
    facingAzimuthDeg: 0,
    facingManual: false,
    neededPanels: 0,
    layoutOptimalCount: 0,
  } as unknown as Ctx;
  const setStatus = vi.fn();
  // Même ordre que l'écran (roof-tool-pro11.ts l.1358 puis l.1545) : l'éditeur de pose écoute `document` AVANT le tracé.
  const editor = createLayoutEditor(ctx, depsEditeur(carte as never));
  const draw = createMapDraw(ctx, { map: carte as never, setStatus, updateAreaReadout: vi.fn() });
  // Le gestionnaire de l'écran React (RaccourcisAtelier.jsx l.44-66) : Suppr → `raccourcis.supprimer`.
  // Mêmes gardes que l'écran : jamais dans un champ de saisie, jamais sous un dialogue ouvert (`estSaisieEnCours`,
  // `dialogueParDessus`) ; un obstacle sélectionné prend la frappe (`obstaclesUi.deleteSelected`).
  const ecranSuppr = vi.fn(() => {
    if (ctx.selectedObsId) { suppressionObstacle(); return; }
    editor.removeCells(editor.selection());
  });
  const suppressionObstacle = vi.fn();
  const ecranColle = vi.fn();
  const ecran = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null;
    if (t && (/^(input|textarea|select)$/i.test(t.tagName) || t.isContentEditable)) return;
    if (document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]')) return;
    if (e.key === 'Delete') ecranSuppr();
    if (e.key.toLowerCase() === 'v' && (e.ctrlKey || e.metaKey)) { ecranColle(); editor.collerSelection(); }
  };
  window.addEventListener('keydown', ecran);
  posees.push(['window', ecran as never, undefined]);
  const retirerEcran = () => window.removeEventListener('keydown', ecran);
  return { ctx, draw, editor, setStatus, ecranSuppr, suppressionObstacle, ecranColle, retirerEcran };
}

function frappe(key: string, mods: KeyboardEventInit = {}) {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...mods });
  document.body.dispatchEvent(e);
  return e;
}
const noteLayout = () => document.getElementById('rp9-layout-note')?.textContent ?? '';
const annonce = () => document.getElementById('rp9-annonces')?.textContent ?? '';

describe('D5 — Suppr en placement libre : un seul propriétaire, une seule note vraie', () => {
  it('2 panneaux sélectionnés + Suppr : −2 panneaux, la note « Supprimé — 2 panneaux », jamais la note du tracé', () => {
    const { editor, setStatus, ecranSuppr } = atelierPose([0, 6, 12, 18].map((u) => ({ cx: -u, cy: 0 })));
    editor.setSelection([0, 1]);
    const e = frappe('Delete');
    expect(editor.freePanels()).toHaveLength(2);
    expect(noteLayout()).toContain('Supprimé — 2 panneaux');
    expect(annonce()).not.toContain(NOTE_TRACE);
    expect(noteLayout()).not.toContain(NOTE_TRACE);
    expect(setStatus).not.toHaveBeenCalledWith(expect.stringContaining(NOTE_TRACE));
    expect(e.defaultPrevented).toBe(true);
    expect(ecranSuppr).not.toHaveBeenCalled(); // la frappe traitée par l'atelier ne remonte pas à l'écran
  });

  it('sans sélection : une note qui le dit, rien n’est supprimé, jamais la note du tracé', () => {
    const { editor } = atelierPose([0, 6].map((u) => ({ cx: -u, cy: 0 })));
    editor.setSelection([]);
    frappe('Delete');
    expect(editor.freePanels()).toHaveLength(2);
    expect(noteLayout().toLowerCase()).toContain('aucun panneau sélectionné');
    expect(annonce()).not.toContain(NOTE_TRACE);
  });

  it('un pan garde au moins un panneau : la note dit pourquoi rien n’est supprimé', () => {
    const { editor } = atelierPose([{ cx: 0, cy: 0 }]);
    editor.setSelection([0]);
    frappe('Delete');
    expect(editor.freePanels()).toHaveLength(1);
    expect(noteLayout()).toMatch(/au moins un panneau/);
    expect(annonce()).not.toContain(NOTE_TRACE);
  });

  it('dans un champ de saisie, Suppr reste au champ : rien n’est supprimé ni annoncé', () => {
    const { editor } = atelierPose([0, 6].map((u) => ({ cx: -u, cy: 0 })));
    editor.setSelection([0]);
    const champ = document.createElement('input');
    document.body.appendChild(champ);
    const e = new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true });
    champ.dispatchEvent(e);
    expect(editor.freePanels()).toHaveLength(2);
    expect(e.defaultPrevented).toBe(false);
  });

  it('un dialogue ouvert garde la frappe : Suppr ne supprime pas derrière', () => {
    const { editor } = atelierPose([0, 6, 12].map((u) => ({ cx: -u, cy: 0 })));
    editor.setSelection([0]);
    const dlg = document.createElement('div');
    dlg.setAttribute('role', 'dialog');
    dlg.setAttribute('data-state', 'open');
    document.body.appendChild(dlg);
    frappe('Delete');
    expect(editor.freePanels()).toHaveLength(3);
  });

  it('le TRACÉ en cours garde Suppr : « Annuler le dernier point » retire le dernier coin', () => {
    document.body.innerHTML = '';
    const carte = { ...methodesCarteInertes(), getSource: () => undefined, addSource: vi.fn(), removeSource: vi.fn(), getZoom: () => 19, getCenter: () => ({ lng: -7.62, lat: 33.58 }), getCanvas: () => ({ clientWidth: 800, clientHeight: 600 }) };
    const ctx = ctxTraceVide();
    const draw = createMapDraw(ctx, { map: carte as never, setStatus: vi.fn(), updateAreaReadout: vi.fn() });
    frappe('Enter');
    frappe('ArrowRight', { shiftKey: true });
    frappe('Enter');
    expect(ctx.vertices).toHaveLength(2);
    const e = frappe('Delete');
    expect(ctx.vertices).toHaveLength(1);
    expect(e.defaultPrevented).toBe(true);
    expect(draw.modeClavier()).toBe('trace');
  });

  it('un obstacle sélectionné garde Suppr : l’écran le supprime, l’atelier ne dit rien d’étranger', () => {
    const { ctx, editor, ecranSuppr, suppressionObstacle } = atelierPose([0, 6].map((u) => ({ cx: -u, cy: 0 })));
    (ctx as unknown as Record<string, unknown>).selectedObsId = 'o1';
    editor.setSelection([0]);
    frappe('Delete');
    expect(ecranSuppr).toHaveBeenCalledTimes(1);
    expect(suppressionObstacle).toHaveBeenCalledTimes(1);
    expect(editor.freePanels()).toHaveLength(2);
    expect(annonce()).not.toContain(NOTE_TRACE);
    expect(noteLayout()).toBe('');
  });
});

describe('ACAL1528 — Ctrl+V sur le chemin de l’écran (touche → écouteur → collage)', () => {
  it('même pan : une seule note « Collé — 2 panneaux (4 posés). », jamais « refusé »', () => {
    const { editor, ctx, ecranColle } = atelierPose([0, 6].map((u) => ({ cx: -u, cy: 0 })));
    editor.setSelection([0, 1]);
    expect(frappe('c', { ctrlKey: true }).defaultPrevented).toBe(true);
    const e = frappe('v', { ctrlKey: true });
    expect(editor.freePanels()).toHaveLength(4);
    expect(ctx.freeState && (ctx.freeState as { panels: unknown[] }).panels).toHaveLength(4);
    expect(noteLayout()).toBe('Collé — 2 panneaux (4 posés).');
    expect(annonce()).not.toContain('refus');
    expect(e.defaultPrevented).toBe(true);
    expect(ecranColle).not.toHaveBeenCalled(); // un seul chemin : l'écran ne rejoue pas le collage
  });

  it('un AUTRE pan : la mémoire de collage suit l’écran, le lot se pose dans le pan actif', () => {
    const A = atelierPose([0, 6].map((u) => ({ cx: -u, cy: 0 })));
    A.editor.setSelection([0, 1]);
    frappe('c', { ctrlKey: true });
    // Le pan B : même écran, autre pan (Lot 22 — la pose libre appartient à son pan), en pose libre vide + 1 panneau.
    const ctx = A.ctx as unknown as Record<string, unknown>;
    Object.assign(ctx, { activeAreaId: 'B', layoutPlan: plan(40), layoutState: null });
    expect(A.editor.hydrateLayout([{ cx: -30, cy: 20 }], [-7.6, 33.5], 'free')).toBe(true);
    expect(A.editor.freePanels()).toHaveLength(1);
    const e = frappe('v', { ctrlKey: true });
    expect(A.editor.freePanels()).toHaveLength(3);
    expect(noteLayout()).toBe('Collé — 2 panneaux (3 posés).');
    expect(e.defaultPrevented).toBe(true);
  });

  it('un collage refusé : la cause est dite UNE fois, l’écran ne rejoue pas le geste', () => {
    const src = atelierPose([0, 6, 12].map((u) => ({ cx: -u, cy: 0 })), 40);
    src.editor.setSelection([0, 1, 2]);
    frappe('c', { ctrlKey: true });
    // Pan trop étroit pour le lot (12 m de large dans 10 m).
    const ctx = src.ctx as unknown as Record<string, unknown>;
    Object.assign(ctx, { activeAreaId: 'C', layoutPlan: plan(5), layoutState: null });
    expect(src.editor.hydrateLayout([{ cx: 0, cy: 0 }], [-7.6, 33.5], 'free')).toBe(true);
    const e = frappe('v', { ctrlKey: true });
    expect(src.editor.freePanels()).toHaveLength(1);
    const note = noteLayout();
    expect(note).toContain('Collage refusé');
    expect(note.match(/Collage refusé/g)).toHaveLength(1);
    expect(note).toContain('rien n’a été collé');
    expect(e.defaultPrevented).toBe(true);
  });

  it('rien en mémoire : la touche reste au navigateur, mais l’atelier le dit', () => {
    const { editor } = atelierPose([{ cx: 0, cy: 0 }]);
    editor.setSelection([]);
    const e = frappe('v', { ctrlKey: true });
    expect(editor.freePanels()).toHaveLength(1);
    expect(noteLayout().toLowerCase()).toContain('rien à coller');
    expect(e.defaultPrevented).toBe(false);
  });
});

describe('F1 — Échap en pose : abandonne d’abord « Caler le fond » s’il est en cours, sinon garde son sens', () => {
  function calageOuvert() {
    const a = atelierPose([0, 6].map((u) => ({ cx: -u, cy: 0 })));
    (a.ctx as unknown as Record<string, unknown>).underlay = { kind: 'plan', attachmentId: 512, opacite: 0.6 };
    expect(a.draw.demarrerCalageFond()).toBe(true);
    expect(a.draw.modeCalageFond()).toBe(true);
    return a;
  }

  it('calage en cours + pose ouverte + Échap : le calage est abandonné, et la phrase le dit', () => {
    const { draw, editor } = calageOuvert();
    editor.setSelection([0]);
    const e = frappe('Escape');
    expect(draw.modeCalageFond()).toBe(false);
    expect(annonce()).toContain('Calage du fond abandonné');
    expect(e.defaultPrevented).toBe(true);
    // Une frappe, un propriétaire : la sélection de la pose n’est pas effacée du même coup.
    expect(editor.selection()).toEqual([0]);
    expect(noteLayout()).not.toContain('Sélection effacée');
  });

  it('sans calage : Échap garde son sens en pose (la sélection est effacée) et le tracé ne dit rien', () => {
    const { draw, editor } = atelierPose([0, 6].map((u) => ({ cx: -u, cy: 0 })));
    editor.setSelection([0]);
    const e = frappe('Escape');
    expect(draw.modeCalageFond()).toBe(false);
    expect(editor.selection()).toEqual([]);
    expect(noteLayout()).toContain('Sélection effacée');
    expect(annonce()).not.toContain('Curseur de pose relâché');
    expect(annonce()).not.toContain('Calage');
    expect(e.defaultPrevented).toBe(true);
  });
});

describe('F2 — l’aide de la pose (« ? ») annonce ce qui marche vraiment', () => {
  it('la touche « ? » en pose annonce Suppr, Ctrl+Z/Y, Ctrl+C/V, les flèches et Échap', () => {
    atelierPose([0, 6].map((u) => ({ cx: -u, cy: 0 })));
    frappe('?');
    const texte = annonce();
    for (const t of ['Suppr', 'Ctrl + Z', 'Ctrl + Y', 'Ctrl + C', 'Ctrl + V', 'Échap', '←']) expect(texte).toContain(t);
    expect(texte).not.toContain('Retour arrière');
  });
});

describe('Suppr dans les outils obstacle, zone et mesure : la phrase « pas disponible » est rendue', () => {
  for (const [mode, libelle] of [['obstacle', 'Obstacles'], ['zone', 'Zones'], ['mesure', 'Mesure']] as const) {
    it(`outil ${mode} : Suppr dit « n’est pas disponible en mode ${libelle} »`, () => {
      const { draw, ctx } = atelierPose([{ cx: 0, cy: 0 }]);
      (ctx as unknown as Record<string, unknown>).layoutMode = false; // l'écran ferme la pose avant d'ouvrir l'outil
      draw.setModeClavier(mode);
      const e = frappe('Delete');
      expect(annonce()).toContain(`n’est pas disponible en mode ${libelle}`);
      expect(annonce()).toContain('Suppr');
      expect(e.defaultPrevented).toBe(true);
    });
  }

  it('en pose ou contour fermé, Suppr reste muette côté tracé : l’éditeur de pose la traite', () => {
    const { editor } = atelierPose([0, 6].map((u) => ({ cx: -u, cy: 0 })));
    editor.setSelection([0]);
    frappe('Delete');
    expect(annonce()).not.toContain('pas disponible');
    expect(editor.freePanels()).toHaveLength(1);
  });
});

// Critique lot 25 (k) C1 — en outil obstacle (ou zone), l'écran React supprime l'obstacle sélectionné
// (`RaccourcisAtelier.jsx` → `raccourcis.supprimer` → `obstaclesUi.deleteSelected`) : le plan clavier ne dit plus
// « n'est pas disponible » à côté. Les gestes sont enregistrés COMME en production (`roof-tool-pro11.ts`,
// `gestesObstacle(obstaclesUi, ecranSupprime)` sur un hôte qui monte l'écran).
describe('critique k C1 — Suppr en outil obstacle : une suppression, aucune phrase contraire', () => {
  for (const [mode, libelle] of [['obstacle', 'Obstacles'], ['zone', 'Zones']] as const) {
    const outil = (ecranMonte = true) => {
      const a = atelierPose([{ cx: 0, cy: 0 }]);
      (a.ctx as unknown as Record<string, unknown>).layoutMode = false; // l'écran ferme la pose avant d'ouvrir l'outil
      if (!ecranMonte) a.retirerEcran(); // hôte ERP sans `RaccourcisAtelier` (mode lead de ToitureDesign)
      const quitterOutil = vi.fn(() => ({ ok: true as const, texte: 'Outil quitté.' }));
      // Le retrait de la carte (`roof-tool-pro11.ts::supprimerSelection`) : obstacle sélectionné, sinon sélection de pose.
      const retirer = vi.fn(() => {
        if (a.ctx.selectedObsId) { a.suppressionObstacle(); return; }
        a.editor.removeCells(a.editor.selection());
      });
      a.draw.enregistrerGestesClavier(mode, gestesObstacle({ quitterOutil }, {
        ecranMonte: () => ecranMonte,
        aRetirer: () => Boolean(a.ctx.selectedObsId) || a.editor.selection().length > 0,
        retirer,
      }));
      a.draw.setModeClavier(mode);
      return { ...a, retirer };
    };

    it(`critique L (L4) — outil ${mode}, obstacle sélectionné, AUCUN écran monté : la carte le retire elle-même, UNE fois`, () => {
      const { ctx, ecranSuppr, suppressionObstacle, retirer } = outil(false);
      (ctx as unknown as Record<string, unknown>).selectedObsId = 'o1';
      const e = frappe('Delete');
      expect(ecranSuppr).not.toHaveBeenCalled();
      expect(retirer).toHaveBeenCalledTimes(1);
      expect(suppressionObstacle).toHaveBeenCalledTimes(1);
      expect(annonce()).not.toContain('pas disponible');
      expect(e.defaultPrevented).toBe(true);
    });

    it(`critique L (L4) — outil ${mode}, écran monté : la carte cède, elle ne retire rien elle-même`, () => {
      const { ctx, suppressionObstacle, retirer } = outil(true);
      (ctx as unknown as Record<string, unknown>).selectedObsId = 'o1';
      frappe('Delete');
      expect(retirer).not.toHaveBeenCalled();
      expect(suppressionObstacle).toHaveBeenCalledTimes(1); // par l'écran
    });

    it(`outil ${mode}, obstacle sélectionné : l’écran le supprime UNE fois, le plan ne dit pas « pas disponible »`, () => {
      const { ctx, ecranSuppr, suppressionObstacle } = outil();
      (ctx as unknown as Record<string, unknown>).selectedObsId = 'o1';
      frappe('Delete');
      expect(ecranSuppr).toHaveBeenCalledTimes(1);
      expect(suppressionObstacle).toHaveBeenCalledTimes(1);
      expect(annonce()).not.toContain('pas disponible');
      expect(annonce()).not.toContain(`mode ${libelle}`);
    });

    it(`outil ${mode}, rien de sélectionné : rien n’est supprimé et l’atelier dit quoi faire, sans « pas disponible »`, () => {
      const { ecranSuppr, suppressionObstacle } = outil();
      const e = frappe('Delete');
      expect(suppressionObstacle).not.toHaveBeenCalled();
      expect(ecranSuppr).toHaveBeenCalledTimes(1); // l'écran reçoit la frappe et n'a rien à retirer
      expect(annonce()).toContain('aucun obstacle sélectionné');
      expect(annonce()).not.toContain('pas disponible');
      expect(e.defaultPrevented).toBe(true);
    });

    it(`outil ${mode}, champ de saisie actif : Suppr reste au champ, rien n’est supprimé ni annoncé`, () => {
      const { ctx, suppressionObstacle } = outil();
      (ctx as unknown as Record<string, unknown>).selectedObsId = 'o1';
      const champ = document.createElement('input');
      document.body.appendChild(champ);
      const e = new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true });
      champ.dispatchEvent(e);
      expect(suppressionObstacle).not.toHaveBeenCalled();
      expect(annonce()).toBe('');
      expect(e.defaultPrevented).toBe(false);
    });
  }

  it('sans écran qui supprime (page publique) : le plan garde « n’est pas disponible en mode Obstacles »', () => {
    const { draw, ctx } = atelierPose([{ cx: 0, cy: 0 }]);
    (ctx as unknown as Record<string, unknown>).layoutMode = false;
    draw.enregistrerGestesClavier('obstacle', gestesObstacle({ quitterOutil: () => ({ ok: true as const, texte: '' }) }));
    draw.setModeClavier('obstacle');
    frappe('Delete');
    expect(annonce()).toContain('n’est pas disponible en mode Obstacles');
  });
});

// Critique L (L4) — le CÂBLAGE de production (`roof-tool-pro11.ts`) : la carte ne cède Suppr qu'à un écran qui l'a DIT
// (`api.ecranDesRaccourcis`), jamais sur la seule présence de `onApiReady` ; le retrait sans écran est celui de
// `raccourcis.supprimer`. Défaire le câblage (revenir à `gestesObstacle(obstaclesUi)`, ou armer sur `onApiReady`) rougit.
describe('critique L (L4) — câblage de Suppr dans roof-tool-pro11.ts', () => {
  const source = readFileSync(`${globalThis.process.cwd()}/src/scripts/roof-tool-pro11.ts`, 'utf8') // jsdom : `import.meta.url` n'est pas un fichier;
  const debut = source.indexOf('let ecransDesRaccourcis = 0;');
  const bloc = source.slice(debut, source.indexOf("mapDraw.enregistrerGestesClavier('mesure'", debut));

  it('les gestes obstacle/zone reçoivent le Suppr de l’hôte ; la cession suit le signal de l’écran', () => {
    expect(debut).toBeGreaterThan(0);
    expect(bloc).toMatch(/gestesObstacle\(obstaclesUi, supprClavier\)/);
    expect(bloc).toMatch(/ecranMonte: \(\) => ecransDesRaccourcis > 0/);
    expect(bloc).toMatch(/retirer: supprimerSelection/);
  });

  it('l’API expose le signal, et `raccourcis.supprimer` est le même retrait que celui de la carte', () => {
    const api = source.slice(source.indexOf('opts.onApiReady?.({'));
    expect(api).toMatch(/ecranDesRaccourcis: \(monte: boolean\) =>/);
    expect(source).toMatch(/supprimer: supprimerSelection/);
  });
});
