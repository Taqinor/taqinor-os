// L92M (M1) — le contexte WebGL PERDU puis rendu (iPhone : mémoire de l'onglet, retour au premier plan). MapLibre détruit alors son
// style et, à la restauration, n'en remet qu'un SANS la couche personnalisée : le fond revient, la maison jamais, et rien ne le
// disait (« Montrer au client » : un pré vide). Le W89 de scene3d ne refait que le renderer Three. Une seule reprise, partagée par
// la visionneuse publique et par l'atelier de l'ERP : la couche reposée, le dernier rendu rejoué ; sinon l'échec est DIT.

/** Au-delà, un contexte (ou un style) qui ne revient pas est un échec. */
export const DELAI_RESTAURATION_GL_MS = 5_000;

/** `perdue` : plus rien à l'écran, la reprise est attendue ; `rendue` : la scène est de nouveau DESSINÉE ; `echec` : elle ne revient pas. */
export type EtatScene = 'perdue' | 'rendue' | 'echec';

interface CarteGl {
  on(type: string, fn: () => void): unknown;
  off(type: string, fn: () => void): unknown;
  once(type: string, fn: () => void): unknown;
  getLayer(id: string): unknown;
  addLayer(couche: never): unknown;
  isStyleLoaded(): unknown;
  getStyle?(): { layers?: unknown[] } | undefined;
  triggerRepaint(): void;
}
type Minuterie = ReturnType<typeof setTimeout>;

/** Repose la couche 3D si elle n'est plus là et rejoue son dernier rendu ; lève si la carte la refuse. */
function reposerCouche(map: CarteGl, couche: { id: string }, rejouer: () => void): void {
  if (!map.getLayer(couche.id)) map.addLayer(couche as never);
  if (!map.getLayer(couche.id)) throw new Error('couche 3D non reposée après la restauration du contexte');
  rejouer();
  map.triggerRepaint();
}

/** Surveille le contexte de la carte. `prete` : la couche a déjà été posée une fois (avant, c'est le `load` de l'hôte qui la pose). */
export function surveillerContexteGl(map: CarteGl, h: {
  couche: { id: string };
  prete: () => boolean;
  rejouer: () => void;
  echec: (raison: unknown) => void;
  perdue?: () => void;
}): () => void {
  let garde: Minuterie | null = null;
  let fini = false;
  const lever = () => { if (garde !== null) clearTimeout(garde); garde = null; };
  const armer = (raison: string) => { lever(); garde = setTimeout(() => { garde = null; h.echec(raison); }, DELAI_RESTAURATION_GL_MS); };
  const surPerte = () => {
    if (garde === null) armer('contexte WebGL jamais restauré');
    h.perdue?.();
  };
  const reprendre = () => {
    lever();
    if (fini) return;
    try {
      reposerCouche(map, h.couche, h.rejouer);
    } catch (e) {
      h.echec(e);
    }
  };
  // L94 (Q1) — `style.load` peut être passé avant qu'on l'attende (perte pendant l'ouverture) : le style est relu jusqu'à ce qu'il
  // soit là. `isStyleLoaded()` reste faux tant que des tuiles chargent ; `getStyle()` ne rend le fond qu'une fois le style relu.
  // `addLayer` seul ne prouve rien : sans style, MapLibre en crée un VIDE et l'accepte (la maison sur du vide, sans repli).
  const insister = () => {
    if (fini || garde === null) return;
    if (map.isStyleLoaded()) { reprendre(); return; }
    try {
      if (!map.getStyle?.()?.layers?.length) throw new Error('style pas encore revenu');
      reposerCouche(map, h.couche, h.rejouer);
      lever();
    } catch { setTimeout(insister, 250); }
  };
  const surRetour = () => {
    lever();
    if (fini || !h.prete()) return;
    armer('style non revenu après la restauration du contexte');
    if (map.isStyleLoaded()) { reprendre(); return; }
    map.once('style.load', () => { if (garde !== null) reprendre(); });
    setTimeout(insister, 250);
  };
  map.on('webglcontextlost', surPerte);
  map.on('webglcontextrestored', surRetour);
  return () => {
    fini = true;
    lever();
    map.off('webglcontextlost', surPerte);
    map.off('webglcontextrestored', surRetour);
  };
}

/** L94 (Q1) — UNE erreur levée pendant un mouvement de caméra figeait la carte POUR TOUJOURS : la file d'images de MapLibre (6.4) n'est
 *  pas rouverte après une exception (« Attempting to run(), but is already running »), plus aucune image n'est peinte, sans perte de
 *  contexte ni message. Il suffit qu'un écouteur règle un calque pendant que le style est remplacé (repli d'imagerie à l'ouverture).
 *  Chaque écouteur de mouvement et chaque tâche de la file est isolé : l'erreur est dite en console, l'image suivante vient. */
export function proteger(map: object, noterErreur: (e: unknown) => void = () => {}): void {
  const m = map as { fire?: (ev: unknown, ...r: unknown[]) => unknown; _renderTaskQueue?: { _queue?: { callback: (t: number) => void }[]; run?: (t?: number) => void } };
  const isoler = (geste: () => void) => {
    try { geste(); } catch (e) {
      console.warn('[atelier-toit] erreur pendant un mouvement de la carte :', e);
      noterErreur(e);
    }
  };
  const { fire } = m;
  if (fire) {
    m.fire = (ev, ...r) => {
      const type = typeof ev === 'string' ? ev : (ev as { type?: string })?.type ?? '';
      if (!/^(move|pitch|rotate|zoom|drag)(start|end)?$/.test(type)) return fire.call(map, ev, ...r);
      isoler(() => { fire.call(map, ev, ...r); });
      return map;
    };
  }
  const file = m._renderTaskQueue;
  if (!file?.run) return;
  const { run } = file;
  file.run = (t) => {
    for (const tache of file._queue ?? []) { const { callback } = tache; tache.callback = (x) => isoler(() => callback(x)); }
    run.call(file, t);
  };
}

interface Suivi {
  dessinee: boolean; etat: EtatScene | null; ecouteurs: Set<(etat: EtatScene) => void>; retablis: number; toileMax: [number, number] | null;
  /** L94 (Q1) — la veille des pixels : `null` hors de la vue client. */
  veille: { vueLe: number; absenteDepuis: number | null; palier: number; rendus: number } | null;
  reposer: (() => void) | null;
  reallouer: boolean;
  neuf: Minuterie | null;
  journal: JournalScene;
}
/** Ce que la scène a vécu, pour établir une cause (`window.__calSceneGl` en vue client) : [ms, fait, détail]. */
type JournalScene = [number, string, unknown?][];
const JOURNAL_MAX = 60;
const suivis = new WeakMap<object, Suivi>();
const suiviDe = (map: object): Suivi => {
  let s = suivis.get(map);
  if (!s) { s = { dessinee: false, etat: null, ecouteurs: new Set(), retablis: 0, toileMax: null, veille: null, reposer: null, reallouer: false, neuf: null, journal: [] }; suivis.set(map, s); }
  return s;
};
const instant = () => Math.round(typeof performance === 'undefined' ? Date.now() : performance.now());
const noter = (s: Suivi, fait: string, detail?: unknown) => { if (s.journal.length < JOURNAL_MAX) s.journal.push(detail === undefined ? [instant(), fait] : [instant(), fait, detail]); };
const dire = (s: Suivi, etat: EtatScene) => {
  if (s.etat === etat) return;
  s.etat = etat;
  noter(s, `état ${etat}`);
  s.ecouteurs.forEach((fn) => fn(etat));
};

/** Reprises de la surface de dessin au plus : un navigateur qui la refuse sans fin ne fait jamais boucler la carte. */
const RETABLIS_MAX = 5;

/** MapLibre redimensionné pendant une perte de contexte lit une surface de 0 px et la garde comme TAILLE MAXIMALE de la toile
 *  (`_maxCanvasSize`) : au retour la carte se dessine sur 1 px, étiré sur tout l'écran (un aplat, jamais la maison). Sa limite
 *  d'origine est rendue, puis la carte reprend sa taille. */
function retablirSurface(map: object, s: Suivi): void {
  const m = map as { _maxCanvasSize?: [number, number]; resize?: () => void; triggerRepaint?: () => void };
  if (s.toileMax) m._maxCanvasSize = [...s.toileMax];
  s.reallouer = true; // ici, une surface neuve est voulue
  try { m.resize?.(); } finally { s.reallouer = false; }
  m.triggerRepaint?.();
}

/** L94 (Q1, L93G-26) — chaque cadrage appelle `map.resize()`, et MapLibre réaffecte alors `canvas.width/height` MÊME à taille égale : la
 *  toile est vidée et sa surface recréée (13 fois à l'ouverture de la vue client, dont 9 après la première image de la maison). À taille
 *  égale la surface est gardée ; le reste de `resize` (caméra, évènements) est inchangé. */
export function garderSurface(map: object, forcer: () => boolean = () => suiviDe(map).reallouer): void {
  const m = map as { _resizeCanvas?: (l: number, h: number, r: number) => void; getCanvas?: () => HTMLCanvasElement };
  const { _resizeCanvas: reallouer } = m;
  if (!reallouer) return;
  m._resizeCanvas = (l, h, r) => {
    const c = m.getCanvas?.();
    const pareil = c && c.width === Math.round(l * r) && c.height === Math.round(h * r) && Math.abs(parseFloat(c.style.width) - c.width / r) < 0.01;
    if (pareil && !forcer()) return;
    reallouer.call(map, l, h, r);
    if (!pareil) apresTaille(map);
  };
}

/** Le moteur de rendu de Safari (et de tout navigateur d'iPhone) : Chrome, Edge et Chromium disent « Chrom… » en plus. */
const estWebKit = () => typeof navigator !== 'undefined' && /AppleWebKit/.test(navigator.userAgent) && !/Chrom|jsdom/.test(navigator.userAgent);
/** Une rotation produit plusieurs tailles d'affilée : une seule reconstruction, une fois la dernière posée. */
const ATTENTE_TAILLE_MS = 600;

/** L94 (X1, L93G-26) — WebKit n'AFFICHE plus une toile WebGL dont la taille interne a changé après son premier dessin (26 ouvertures sur 26,
 *  et une page nue) ; relancer le rendu n'y change rien, et la lecture des pixels ne le voit pas : la surface, elle, est peinte. En vue client,
 *  après un changement inévitable (rotation), le contexte est rendu à neuf UNE fois : `surveillerContexteGl` repose la scène. */
export function apresTaille(map: object, webkit = estWebKit()): void {
  const s = suiviDe(map);
  if (!webkit || !s.veille || !s.dessinee) return;
  if (s.neuf !== null) clearTimeout(s.neuf);
  s.neuf = setTimeout(() => {
    s.neuf = null;
    if (!s.veille || !s.dessinee) return;
    const toile = (map as { getCanvas?: () => HTMLCanvasElement }).getCanvas?.();
    const perte = (toile?.getContext('webgl2') ?? toile?.getContext('webgl'))?.getExtension('WEBGL_lose_context');
    if (!perte) return;
    noter(s, 'contexte refait après un changement de taille');
    perte.loseContext();
    setTimeout(() => perte.restoreContext(), 50); // jamais dans le même tour : la perte doit d'abord être dite
  }, ATTENTE_TAILLE_MS);
}

/** La couche 3D vient de peindre une image (appelée par `scene3d` à chaque rendu) ; `porteLaMaison` : un toit fermé est dans la scène.
 *  Une image peinte sur une surface écrasée ne compte pas : la surface est rétablie, l'image suivante comptera. */
export function noterSceneDessinee(map: object, porteLaMaison: boolean, gl?: WebGLRenderingContext | WebGL2RenderingContext, vue?: VuePixels): void {
  const s = suiviDe(map);
  if (s.veille) s.veille.rendus += 1;
  const largeur = (gl?.canvas as HTMLCanvasElement | undefined)?.clientWidth ?? 0;
  if (gl && largeur > 0 && gl.drawingBufferWidth * 4 < largeur) {
    if (gl.isContextLost() || s.retablis >= RETABLIS_MAX) return;
    s.retablis += 1;
    setTimeout(() => retablirSurface(map, s), 0);
    return;
  }
  s.retablis = 0;
  if (!porteLaMaison) return;
  if (s.veille && vue) {
    // Une fois vue, la maison peut sortir de l'écran par le doigt du client (zoom, déplacement) : ce n'est pas une panne.
    if (vue === 'absente' || (vue === 'hors-champ' && !s.veille.vueLe)) { if (s.veille.absenteDepuis === null) { s.veille.absenteDepuis = instant(); noter(s, `maison ${vue}`, etatSurface(gl)); } return; }
    if (s.veille.absenteDepuis !== null || !s.veille.vueLe) noter(s, 'maison vue');
    Object.assign(s.veille, { vueLe: instant(), absenteDepuis: null, palier: 0 });
  }
  s.dessinee = true;
  if (s.etat !== null) dire(s, 'rendue');
}

/** Ce que la sonde a lu : la maison a changé les pixels où elle doit être (`vue`), n'y a rien changé (`absente`), ou est hors de l'écran. */
export type VuePixels = 'vue' | 'absente' | 'hors-champ';
const etatSurface = (gl?: WebGLRenderingContext | WebGL2RenderingContext) => (gl ? { surface: [gl.drawingBufferWidth, gl.drawingBufferHeight], toile: [gl.canvas?.width, gl.canvas?.height], perdu: gl.isContextLost(), erreur: gl.getError() } : null);

/** L94 (Q1) — la SONDE : en vue client, lit les pixels où tombent `points` (repère de la scène) avant le rendu ; la fonction rendue les
 *  relit après et dit si la maison y est PEINTE. Ce n'est PAS une preuve d'affichage (X2) :
 *  elle lit la surface de dessin ; une toile peinte que le navigateur ne montre pas (WebKit, voir `apresTaille`) lui échappe. `null` : rien à vérifier (hors vue client, ou vue il y a moins d'une seconde). */
export function sonderMaison(map: object, gl: WebGLRenderingContext | WebGL2RenderingContext, m: ArrayLike<number>, points: () => readonly (readonly [number, number, number])[]): (() => VuePixels) | null {
  const v = suiviDe(map).veille;
  if (!v || (v.absenteDepuis === null && v.vueLe && instant() - v.vueLe < 1000)) return null;
  const [l, h] = [gl.drawingBufferWidth, gl.drawingBufferHeight];
  const ici = points().flatMap(([x, y, z]) => {
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    const [px, py] = [((m[0] * x + m[4] * y + m[8] * z + m[12]) / w + 1) * 0.5 * l, ((m[1] * x + m[5] * y + m[9] * z + m[13]) / w + 1) * 0.5 * h];
    return w > 0 && px >= 0 && px < l && py >= 0 && py < h ? [[Math.floor(px), Math.floor(py)] as const] : [];
  });
  if (!ici.length) return () => 'hors-champ';
  const lire = () => ici.map(([x, y]) => { const p = new Uint8Array(4); gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); return p.join(); });
  const avant = lire();
  return () => (lire().some((p, i) => p !== avant[i]) ? 'vue' : 'absente');
}

/** Rythme de la veille, et temps laissé à chaque réparation avant la suivante. */
const PAS_VEILLE_MS = 1_000;
const PATIENCE_MS = 3_000;

/** L94 (Q1) — la veille de la vue client : la maison doit être PEINTE (sonde), pas seulement « rendue ». Absente, la surface est rétablie,
 *  puis la couche reposée à neuf ; toujours absente, l'échec est dit (« Réessayer »). Rend de quoi l'arrêter. */
export function veillerSurLaMaison(map: object): () => void {
  const s = suiviDe(map);
  const v = { vueLe: 0, absenteDepuis: null as number | null, palier: 0, rendus: 0 };
  s.veille = v;
  if (typeof window !== 'undefined') (window as { __calSceneGl?: unknown }).__calSceneGl = { journal: s.journal, veille: v };
  let [debut, vus] = [instant(), 0];
  const tour = setInterval(() => {
    if (typeof document !== 'undefined' && document.hidden) { debut = instant(); return; }
    if (s.etat === 'echec') return;
    // Une image par seconde pendant l'ouverture et tant que la maison manque ; ensuite toutes les cinq secondes.
    const calme = v.vueLe && v.absenteDepuis === null;
    if (!calme || instant() - v.vueLe > 5 * PAS_VEILLE_MS) (map as { triggerRepaint?: () => void }).triggerRepaint?.();
    const muette = v.vueLe > 0 && v.rendus === vus && instant() - v.vueLe > 5 * PAS_VEILLE_MS + PATIENCE_MS; // plus aucune image
    vus = v.rendus;
    const depuis = v.absenteDepuis ?? (muette ? v.vueLe : null);
    if (depuis === null || instant() - Math.max(depuis, debut) < PATIENCE_MS) return;
    debut = instant();
    v.palier += 1;
    noter(s, `réparation ${v.palier}`, { muette, rendus: v.rendus });
    if (v.palier === 1) { retablirSurface(map, s); return; }
    s.dessinee = false;
    if (v.palier === 2 && s.reposer) {
      dire(s, 'perdue');
      try { s.reposer(); } catch (e) { noter(s, 'couche refusée', String(e)); }
      return;
    }
    dire(s, 'echec');
  }, PAS_VEILLE_MS);
  return () => { clearInterval(tour); s.veille = null; };
}

/** Vrai quand la maison a été peinte au moins une fois sur le contexte courant. */
export const sceneDessinee = (map: object): boolean => suivis.get(map)?.dessinee === true;

/** Suit la perte et le retour de la scène ; rend de quoi se désabonner. Une perte en cours est dite tout de suite. */
export function surEtatScene(map: object, fn: (etat: EtatScene) => void): () => void {
  const s = suiviDe(map);
  s.ecouteurs.add(fn);
  if (s.etat === 'perdue' || s.etat === 'echec') fn(s.etat);
  return () => { s.ecouteurs.delete(fn); };
}

/** L'atelier de l'ERP : la même scène, dont le DERNIER rendu est retenu puis rejoué quand le contexte revient. */
export function sceneReprise<S extends { customLayer: { id: string; onAdd?: (...a: never[]) => void }; renderScene: (...a: never[]) => void }>(map: CarteGl, scene: S): S {
  if (!scene.customLayer) return scene; // une scène sans couche à reposer (page sans rendu)
  let dernier: (() => void) | null = null;
  const dessiner = scene.renderScene;
  scene.renderScene = ((...a: never[]) => { dernier = () => dessiner(...a); dessiner(...a); }) as S['renderScene'];
  const s = suiviDe(map);
  proteger(map, (e) => noter(s, 'erreur', String(e)));
  garderSurface(map);
  const max = (map as { _maxCanvasSize?: [number, number] })._maxCanvasSize;
  if (Array.isArray(max)) s.toileMax = [Math.max(max[0], 4096), Math.max(max[1], 4096)]; // la limite par défaut de MapLibre : jamais moins
  const { onAdd } = scene.customLayer;
  let posee = false;
  scene.customLayer.onAdd = (...a: never[]) => { posee = true; onAdd?.apply(scene.customLayer, a); };
  const fin = surveillerContexteGl(map, {
    couche: scene.customLayer,
    prete: () => posee,
    rejouer: () => dernier?.(),
    perdue: () => {
      s.dessinee = false;
      dire(s, 'perdue');
      // Le contexte est revenu, mais rien ne se peint : dit aussi, jamais une attente sans fin.
      setTimeout(() => { if (!s.dessinee) dire(s, 'echec'); }, 2 * DELAI_RESTAURATION_GL_MS);
    },
    echec: (raison) => { console.warn('[atelier-toit] vue 3D non revenue :', raison); dire(s, 'echec'); },
  });
  s.reposer = () => {
    const { id } = scene.customLayer;
    if (map.getLayer(id)) (map as unknown as { removeLayer(id: string): void }).removeLayer(id); // un moteur de rendu neuf
    reposerCouche(map, scene.customLayer, () => dernier?.());
  };
  for (const t of ['webglcontextlost', 'webglcontextrestored', 'resize']) map.on(t, () => { if (s.veille) { noter(s, t); s.veille.vueLe = Math.min(s.veille.vueLe, instant() - 1000); } });
  map.on('remove', fin); // une carte n'est retirée qu'une fois
  return scene;
}
