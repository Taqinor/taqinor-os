// ACAL1808 — les consignes de tracé se lisent par pointeur : au doigt, jamais « clic » ni « double-clic ».
// Nouveau fichier car : `etatVide.ts` n'avait aucun module de test (le tracé libre de `formesToit.ts` y est couvert aussi).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { consigneFermeture, consigneTrace, creerEtatVide, ETAPE_COINS, ETAPE_COINS_TACTILE, ETAPE_LOCALISER, statutCalculPret } from './etatVide';
import { createMapDraw } from './mapDraw'; // ACAL1808 — le geste « toucher le premier coin » joué sur le vrai tracé
import { methodesCarteInertes, rectRing } from './harnaisAtelier';
import { type Ctx } from './context';
import { monterFormesToit, MOTIF_PLAT_REFUSE } from './formesToit';
import { brancherPhotoReglages } from './gesteReglage';
import { createLayoutEditor } from './layoutEditor';
import { carteEditeurFactice, ctxMinimal, depsEditeur, panDeTest } from './harnaisAtelier';

const MOT_SOURIS = /clic|clique/i;

/** Un vrai document + un `window.matchMedia` qui répond (pointer: coarse) selon le pointeur simulé. */
function monter(tactile: boolean) {
  const dom = new JSDOM('<!doctype html><body><div class="cal-coque"><div id="carte"></div><button id="ancre"></button></div></body>');
  const w = dom.window as unknown as Record<string, unknown>;
  w.matchMedia = (q: string) => ({ matches: tactile && q.includes('coarse') });
  vi.stubGlobal('window', dom.window);
  vi.stubGlobal('document', dom.window.document);
  return dom.window.document;
}

afterEach(() => vi.unstubAllGlobals());

describe('creerEtatVide — la carte d\'aide lit le pointeur (ACAL1808)', () => {
  it('au doigt : aucune consigne ne dit clic ni double-clic', () => {
    const doc = monter(true);
    const ev = creerEtatVide(doc.getElementById('carte'));
    ev.maj(0, false);
    const t0 = doc.getElementById('rp9-etat-vide')!.textContent!;
    ev.maj(2, false);
    const t2 = doc.getElementById('rp9-etat-vide')!.textContent!;
    expect(t0).not.toMatch(MOT_SOURIS);
    expect(t2).not.toMatch(MOT_SOURIS);
    expect(t2).toContain('Touchez');
  });

  it('à la souris : les consignes de clic restent', () => {
    const doc = monter(false);
    const ev = creerEtatVide(doc.getElementById('carte'));
    ev.maj(0, false);
    expect(doc.getElementById('rp9-etat-vide')!.textContent).toBe(ETAPE_LOCALISER);
    ev.maj(2, false);
    expect(doc.getElementById('rp9-etat-vide')!.textContent).toBe(ETAPE_COINS);
  });
});

describe('creerEtatVide — un champ au sol posé sans pan de toit fait disparaître « Localisez le toit »', () => {
  it('sans surface de pose la consigne reste ; avec une surface au sol elle disparaît, et revient si elle est retirée', () => {
    const doc = monter(false);
    let surfaces = 0;
    const ev = creerEtatVide(doc.getElementById('carte'), () => surfaces > 0);
    ev.maj(0, false);
    const el = () => doc.getElementById('rp9-etat-vide')!;
    expect(el().hidden).toBe(false);
    expect(el().textContent).toBe(ETAPE_LOCALISER);
    surfaces = 1; // un champ au sol de 420 modules, aucun pan de toit
    ev.maj(0, false);
    expect(el().hidden).toBe(true);
    surfaces = 0;
    ev.maj(0, false);
    expect(el().hidden).toBe(false);
  });
});

describe('creerEtatVide — un pan de toit tracé sur un projet qui porte un champ au sol garde l’aide des coins', () => {
  it('champ au sol + 2 sommets posés : « Un clic par coin » reste affichée ; contour fermé : elle disparaît', () => {
    const doc = monter(false);
    const ev = creerEtatVide(doc.getElementById('carte'), () => true);
    ev.maj(2, false);
    const el = () => doc.getElementById('rp9-etat-vide')!;
    expect(el().hidden).toBe(false);
    expect(el().textContent).toBe(ETAPE_COINS);
    ev.maj(4, true);
    expect(el().hidden).toBe(true);
  });
});

describe('ACAL2081 — « Plat » répond sur un pan fermé', () => {
  // Les VRAIES tuiles de la coque : `mettreAPlat` est `setRoofType('flat')` de roof-tool-pro11.ts (le geste « type de toit »).
  function monterPanFerme(obstacles: number, accepte: boolean) {
    const doc = monter(false);
    let type = 'pitched';
    const decoupes: unknown[] = [];
    const f = monterFormesToit({
      ancre: doc.getElementById('ancre'), contour: () => rectRing(12, 8), pente: () => 22, obstacles: () => obstacles,
      existants: () => [{ id: 'area-1', vertices: rectRing(12, 8), roofType: type }],
      appliquer: (pans) => void decoupes.push(pans), setStatus: () => {},
      mettreAPlat: () => { if (accepte) type = 'flat'; return accepte; },
      remettreEnPente: () => { if (accepte) type = 'pitched'; return accepte; },
    });
    f.rafraichir(); // contour fermé : la tuile du pan en pente rouvert est « 1 pan »
    const tuile = (forme: string) => doc.querySelector(`[data-forme="${forme}"]`) as HTMLButtonElement;
    return { f, tuile, decoupes, type: () => type };
  }

  it('un clic passe le pan à plat et allume la puce, même avec un obstacle posé, sans rien découper', () => {
    for (const obstacles of [0, 1]) {
      const m = monterPanFerme(obstacles, true);
      expect(m.tuile('shed').getAttribute('aria-pressed')).toBe('true');
      m.tuile('flat').click();
      expect(m.type()).toBe('flat');
      expect(m.tuile('flat').getAttribute('aria-pressed')).toBe('true');
      expect(m.tuile('shed').getAttribute('aria-pressed')).toBe('false');
      expect(m.decoupes).toHaveLength(0); // le pan n'est pas remplacé : contour, obstacles et pose gardés
      m.f.rafraichir(); // le rendu suivant lit la forme du pan : toujours « Plat »
      expect(m.tuile('flat').getAttribute('aria-pressed')).toBe('true');
    }
  });

  it('R45-6 / ACAL2126 — « Plat » puis « 1 pan » sur un toit d’un pan qui porte des obstacles : le type revient, rien découpé', () => {
    const m = monterPanFerme(2, true);
    m.tuile('flat').click();
    expect(m.f.cliquer('shed')).toEqual({ ok: true, pans: [] });
    expect(m.type()).toBe('pitched');
    expect(m.tuile('shed').getAttribute('aria-pressed')).toBe('true');
    expect(m.tuile('flat').getAttribute('aria-pressed')).toBe('false');
    expect(m.decoupes).toHaveLength(0); // obstacles et pose gardés
    // une VRAIE découpe (« 2 pans ») garde son refus nommé tant que des obstacles sont posés
    expect(m.f.cliquer('gable').ok).toBe(false);
    expect(m.decoupes).toHaveLength(0);
  });

  it('pan verrouillé ou existant (le geste refuse) : la puce ne s’allume pas, le pan garde son type', () => {
    const m = monterPanFerme(0, false);
    expect(m.f.cliquer('flat')).toEqual({ ok: false, motif: MOTIF_PLAT_REFUSE });
    expect(m.type()).toBe('pitched');
    expect(m.tuile('flat').getAttribute('aria-pressed')).toBe('false');
    expect(m.tuile('shed').getAttribute('aria-pressed')).toBe('true');
  });
});

// Preuve à l'écran (lot 69) — « Plat » → « 1 pan » puis Ctrl+Z répondait « Rien à annuler. » et la pose retirée était perdue :
// un changement de forme du toit entre dans l'historique, avec les panneaux qu'il retire.
describe('lot 69 — une tuile « Forme du toit » est un geste annulable', () => {
  it('« 1 pan » retire la pose : Annuler rend le type de toit, les 6 panneaux et la tuile', () => {
    const doc = monter(false);
    vi.stubGlobal('Element', (window as unknown as { Element: typeof Element }).Element);
    vi.stubGlobal('Event', (window as unknown as { Event: typeof Event }).Event);
    const pan = panDeTest('area-1', { vertices: rectRing(12, 9), roofType: 'flat' });
    const ctx = ctxMinimal([pan]);
    ctx.layoutState = { cells: new Array(6).fill({ cx: 0, cy: 0 }), occupied: new Set([0, 1, 2, 3, 4, 5]) } as unknown as Ctx['layoutState'];
    const editor = createLayoutEditor(ctx, depsEditeur(carteEditeurFactice(doc.getElementById('carte') as HTMLElement)));
    brancherPhotoReglages(ctx);
    const f = monterFormesToit({
      ancre: doc.getElementById('ancre'), contour: () => ctx.vertices, pente: () => 22, obstacles: () => 1,
      existants: () => [{ id: 'area-1', vertices: ctx.vertices, roofType: ctx.roofType }],
      appliquer: () => {}, setStatus: () => {},
      mettreAPlat: () => true,
      remettreEnPente: () => { ctx.roofType = 'pitched'; ctx.layoutState!.occupied.clear(); return true; }, // en pente : plus un panneau
    });
    f.rafraichir();
    const tuile = (forme: string) => doc.querySelector(`[data-forme="${forme}"]`) as HTMLButtonElement;
    tuile('shed').click();
    expect(ctx.layoutState!.occupied.size).toBe(0);
    expect(editor.undo(), 'le changement de forme est à annuler').toBe(true);
    expect(ctx.roofType).toBe('flat');
    expect(ctx.layoutState!.occupied.size).toBe(6);
    expect(tuile('flat').getAttribute('aria-pressed')).toBe('true');
    expect(tuile('shed').getAttribute('aria-pressed')).toBe('false');
    expect(editor.undo(), 'un seul pas pour ce geste').toBe(false);
  });
});

// ACAL2081 (R1, rejeu écran) — après « Terminer le tracé » (toit plat, 1 pan) et après un rechargement, la carte disait « Toit
// plat » mais la tuile « Plat » restait éteinte : `existants` (la liste des pans) ne porte la géométrie du pan ACTIF qu'après un
// instantané, donc la déduction de forme lisait un pan sans sommet. L'outil donne maintenant les pans VIVANTS (`pansVivants`).
describe('ACAL2081 — la tuile « Plat » est allumée par l’état vivant du pan actif', () => {
  const tuile = (doc: Document, forme: string) => doc.querySelector(`[data-forme="${forme}"]`) as HTMLButtonElement;
  const monterAvec = (existants: Array<{ id: string; vertices: ReturnType<typeof rectRing>; roofType: string }>, vivants: typeof existants | undefined, actif?: string) => {
    const doc = monter(false);
    const f = monterFormesToit({
      ancre: doc.getElementById('ancre'), contour: () => rectRing(9, 7), pente: () => 22, obstacles: () => 0,
      existants: () => existants, ...(vivants ? { pansVivants: () => vivants } : {}), ...(actif ? { panActifId: () => actif } : {}),
      appliquer: () => {}, setStatus: () => {},
    });
    f.rafraichir();
    return doc;
  };
  it('pan plat dont l’entrée de la liste est périmée (aucun sommet) : la tuile « Plat » s’allume par le pan vivant', () => {
    const doc = monterAvec([{ id: 'area-1', vertices: [], roofType: 'pitched' }], [{ id: 'area-1', vertices: rectRing(9, 7), roofType: 'flat' }]);
    expect(tuile(doc, 'flat').getAttribute('aria-pressed')).toBe('true');
  });
  it('toit à 2 pans dont le pan actif est plat (rechargé) : « Plat » allumée comme avant l’enregistrement ; pan actif en pente : éteinte', () => {
    const pans = [{ id: 'a', vertices: rectRing(9, 7), roofType: 'flat' }, { id: 'b', vertices: rectRing(9, 7), roofType: 'pitched' }];
    expect(tuile(monterAvec(pans, pans, 'a'), 'flat').getAttribute('aria-pressed')).toBe('true');
    expect(tuile(monterAvec(pans, pans, 'b'), 'flat').getAttribute('aria-pressed')).toBe('false');
  });
});

describe('monterFormesToit — la consigne du tracé libre lit le pointeur (ACAL1808)', () => {
  function cliquerTraceLibre(tactile: boolean): string {
    const doc = monter(tactile);
    const msgs: string[] = [];
    monterFormesToit({
      ancre: doc.getElementById('ancre'),
      contour: () => [],
      pente: () => 20,
      existants: () => [],
      obstacles: () => 0,
      appliquer: () => {},
      setStatus: (m) => msgs.push(m),
    });
    (doc.querySelector('[data-forme="libre"]') as HTMLButtonElement).click();
    return msgs[msgs.length - 1];
  }

  it('au doigt : « Touchez la carte », pas de « cliquez »', () => {
    const m = cliquerTraceLibre(true);
    expect(m).not.toMatch(MOT_SOURIS);
    expect(m).toContain('touchez la carte pour poser chaque coin');
  });

  it('à la souris : « cliquez sur la carte »', () => {
    expect(cliquerTraceLibre(false)).toContain('cliquez sur la carte');
  });
});

describe('consigneTrace — la pilule d’état lit le pointeur (ACAL1808 revue)', () => {
  const cas = ['adresse', 'efface', 'nouvelle-zone'] as const;
  it('au doigt : ni clic ni double-clic, et « touchez le premier coin pour fermer » (le geste qui ferme)', () => {
    for (const c of cas) {
      const t = consigneTrace(c, true, 'Pan 2');
      expect(t).not.toMatch(MOT_SOURIS);
      expect(t).toMatch(/touchez/i);
    }
    expect(consigneTrace('efface', true)).toContain('touchez le premier coin pour fermer');
  });
  it('à la souris : les mots d’aujourd’hui', () => {
    expect(consigneTrace('adresse', false)).toBe('Cherchez votre adresse, puis cliquez les coins de votre toit.');
    expect(consigneTrace('efface', false)).toBe('Cliquez les coins de votre toit. Double-cliquez pour fermer.');
    expect(consigneTrace('nouvelle-zone', false, 'Pan 2')).toContain('(double-cliquez pour fermer)');
  });
  it('l’entrée appelle l’aide aux trois endroits', () => {
    const src = readFileSync(resolve(process.cwd(), 'src/scripts/roof-tool-pro11.ts'), 'utf8');
    expect(src).toContain("consigneTrace('adresse', pointeurTactile(window))");
    expect(src).toContain("consigneTrace('efface', pointeurTactile(window))");
    expect(src).toContain("consigneTrace('nouvelle-zone', pointeurTactile(window), fresh.label)");
    expect(src).not.toMatch(/setStatus\([`'][^)]*liquez/);
  });
});

describe('consigneFermeture — après 3 coins, la consigne de fermeture lit le pointeur (ACAL1808)', () => {
  const SOURIS = 'Double-cliquez (ou « Terminer ») pour fermer le toit et lancer le calcul.';
  it('au doigt : « touchez le premier coin » et « Terminer le tracé », ni clic ni double-clic', () => {
    monter(true);
    const t = consigneFermeture(SOURIS);
    expect(t).not.toMatch(MOT_SOURIS);
    expect(t).toContain('Touchez le premier coin');
    expect(t).toContain('Terminer le tracé');
  });
  it('à la souris : le texte d’aujourd’hui, tel quel', () => {
    monter(false);
    expect(consigneFermeture(SOURIS)).toBe(SOURIS);
  });
  it('mapDraw passe par cette consigne aux trois endroits', () => {
    const src = readFileSync(resolve(process.cwd(), 'src/scripts/roofPro11/mapDraw.ts'), 'utf8');
    expect(src.match(/setStatus\(consigneFermeture\(t\.doubleClickToClose\)\)/g)).toHaveLength(3);
  });
});

/* Lot 22 (R41-1) — l'atelier parle à l'installateur ou au commercial, jamais au client : « recevez l'étude » est
   l'invitation de la page publique ; l'atelier ERP (`opts.chiffrage` posé) ne la lit pas. */
describe('statutCalculPret — la phrase du calcul prêt dit à qui elle parle (lot 22, R41-1)', () => {
  it('atelier ERP : compare et pivote, aucune invitation faite au client', () => {
    const t = statutCalculPret(true);
    expect(t).toBe('Calcul prêt. Comparez les configurations et faites pivoter la 3D.');
    expect(t).not.toMatch(/recevez|l’étude/i);
  });
  it('page publique : l’invitation à recevoir l’étude reste, telle quelle', () => {
    expect(statutCalculPret(false)).toBe('Calcul prêt. Comparez les configurations, faites pivoter la 3D, puis recevez l’étude.');
  });
  it('l’atelier passe par cette phrase, plus de littéral client en dur', () => {
    const src = readFileSync(resolve(process.cwd(), 'src/scripts/roof-tool-pro11.ts'), 'utf8');
    expect(src).toContain('setStatus(statutCalculPret(opts.chiffrage !== undefined))');
    expect(src).not.toContain("setStatus('Calcul prêt. Comparez les configurations");
  });
});

/* ACAL1808 — la consigne au doigt nomme un geste QUI FERME. Au doigt, MapLibre change un toucher sans glissé en `click`
   portant son point écran (`roof-tool-pro11.ts`, `map.on('click')` → `addVertex(v, pt)` ; `touchstart` ne saisit un
   sommet que sur un contour FERMÉ, `obstaclesUi.ts::tryBeginVertexMove`) : on joue ces touchers sur le vrai tracé. */
describe('ACAL1808 — au doigt, quatre touchers puis « toucher le premier coin » ferment le contour, et la consigne le dit', () => {
  const ZOOM = 20;
  const projeter = ([lng, lat]: [number, number]) => {
    const monde = 512 * 2 ** ZOOM;
    const phi = (lat * Math.PI) / 180;
    return { x: ((lng + 180) / 360) * monde, y: ((1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) / 2) * monde };
  };
  function tracer() {
    const doc = monter(true);
    doc.body.insertAdjacentHTML('beforeend', '<button id="rp9-finish" type="button" disabled></button>');
    const map = { getSource: () => undefined, ...methodesCarteInertes(), getZoom: () => ZOOM, getCenter: () => ({ lng: -7.6, lat: 33.5 }), getCanvas: () => ({ clientWidth: 800, clientHeight: 600 }) };
    const ctx = { opts: { maptilerKey: 'K', reducedMotion: true }, vertices: [], obstacles: [], areas: [], activeAreaId: 'a1', closed: false, centroid: [-7.6, 33.5] } as unknown as Ctx;
    const setStatus = vi.fn();
    const draw = createMapDraw(ctx, { map: map as never, setStatus, updateAreaReadout: vi.fn() });
    const fermer = vi.fn(() => { (ctx as { closed: boolean }).closed = true; });
    doc.getElementById('rp9-finish')!.addEventListener('click', fermer);
    const toucher = (ll: [number, number]) => draw.addVertex(ll, projeter(ll));
    return { ctx, setStatus, fermer, toucher };
  }

  it('la consigne de fermeture dit « touchez le premier coin », et ce toucher ferme sans sommet en double', () => {
    const { ctx, setStatus, fermer, toucher } = tracer();
    const coins: [number, number][] = [[-7.6, 33.5], [-7.5999, 33.5], [-7.5999, 33.50008], [-7.6, 33.50008]];
    coins.forEach(toucher);
    expect(ctx.vertices).toHaveLength(4);
    const consigne = setStatus.mock.calls.at(-1)![0] as string;
    expect(consigne).not.toMatch(MOT_SOURIS);
    expect(consigne).toMatch(/touchez le premier coin/i);
    expect(ETAPE_COINS_TACTILE).toContain('touchez le premier coin pour fermer');
    expect(fermer).not.toHaveBeenCalled();
    toucher([-7.6 + 0.000002, 33.5 + 0.000001]); // le doigt sur la pastille du 1er coin (≈ 0,2 m)
    expect(fermer).toHaveBeenCalledTimes(1);
    expect(ctx.vertices).toHaveLength(4);
  });
});

/* ACAL1808 (reprise B2) — la consigne d'OUVERTURE (aucun coin posé) lit le pointeur : après le choix d'une adresse
   (`flyToCenter`) et quand « Annuler le dernier point » revient à 0 coin (`undoLastPoint`). Au doigt, elle nomme le geste
   réel : un toucher pose un coin, toucher le premier coin ferme (dès 3 coins), « Terminer le tracé » reste le secours. */
describe('ACAL1808 — la consigne d’ouverture du tracé lit le pointeur (adresse choisie, retour à 0 coin)', () => {
  const SOURIS = 'Cliquez les coins de votre toit. Double-cliquez pour fermer et lancer le calcul.';
  function monterCarte(tactile: boolean, vertices: [number, number][]) {
    const doc = monter(tactile);
    doc.body.insertAdjacentHTML('beforeend',
      '<form id="rp9-search"><input id="rp9-address"><ul id="rp9-suggestions" hidden></ul></form><button id="rp9-undo-point" type="button"></button>');
    const map = {
      getSource: () => undefined, flyTo: vi.fn(), jumpTo: vi.fn(), ...methodesCarteInertes(),
      getZoom: () => 19, getCenter: () => ({ lng: -7.62, lat: 33.58 }), getCanvas: () => ({ clientWidth: 800, clientHeight: 600 }),
    };
    const ctx = { opts: { maptilerKey: 'K', imagery: { pays: 'ma' }, reducedMotion: false }, vertices, obstacles: [], areas: [], activeAreaId: 'a1', closed: false, centroid: [-7.62, 33.58] } as unknown as Ctx;
    const setStatus = vi.fn();
    const draw = createMapDraw(ctx, { map: map as never, setStatus, updateAreaReadout: vi.fn() });
    return { doc, draw, setStatus };
  }
  async function choisirUneAdresse(tactile: boolean) {
    const { doc, draw, setStatus } = monterCarte(tactile, []);
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ features: [{ place_name: 'Casablanca' }] }) })));
    await draw.geocode('33.5731, -7.5898');
    await new Promise((r) => setTimeout(r, 0));
    setStatus.mockClear();
    doc.querySelectorAll('#rp9-suggestions li')[0].dispatchEvent(new (doc.defaultView as unknown as { Event: typeof Event }).Event('mousedown', { cancelable: true }));
    return String(setStatus.mock.calls.at(-1)![0]);
  }
  function annulerJusquAZero(tactile: boolean) {
    const { draw, setStatus } = monterCarte(tactile, [[-7.62, 33.58]]);
    draw.undoLastPoint();
    return String(setStatus.mock.calls.at(-1)![0]);
  }
  const verifierDoigt = (t: string) => {
    expect(t).not.toMatch(/cliqu|double-cli/i);
    expect(t).toContain('Touchez les coins');
    expect(t).toContain('touchez le premier coin');
    expect(t).toContain('Terminer le tracé');
  };

  it('adresse choisie, au doigt : le geste réel, ni clic ni double-clic', async () => verifierDoigt(await choisirUneAdresse(true)));
  it('adresse choisie, à la souris : le texte d’aujourd’hui, tel quel', async () => expect(await choisirUneAdresse(false)).toBe(SOURIS));
  it('retour à 0 coin, au doigt : le geste réel, ni clic ni double-clic', () => verifierDoigt(annulerJusquAZero(true)));
  it('retour à 0 coin, à la souris : le texte d’aujourd’hui, tel quel', () => expect(annulerJusquAZero(false)).toBe(SOURIS));
});
