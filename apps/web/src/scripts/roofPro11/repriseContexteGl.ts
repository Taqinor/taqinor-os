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
  triggerRepaint(): void;
}
type Minuterie = ReturnType<typeof setTimeout>;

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
      const { id } = h.couche;
      if (!map.getLayer(id)) map.addLayer(h.couche as never);
      if (!map.getLayer(id)) throw new Error('couche 3D non reposée après la restauration du contexte');
      h.rejouer();
      map.triggerRepaint();
    } catch (e) {
      h.echec(e);
    }
  };
  const surRetour = () => {
    lever();
    if (fini || !h.prete()) return;
    armer('style non revenu après la restauration du contexte');
    if (map.isStyleLoaded()) reprendre();
    else map.once('style.load', reprendre);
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

interface Suivi { dessinee: boolean; etat: EtatScene | null; ecouteurs: Set<(etat: EtatScene) => void>; retablis: number; toileMax: [number, number] | null }
const suivis = new WeakMap<object, Suivi>();
const suiviDe = (map: object): Suivi => {
  let s = suivis.get(map);
  if (!s) { s = { dessinee: false, etat: null, ecouteurs: new Set(), retablis: 0, toileMax: null }; suivis.set(map, s); }
  return s;
};
const dire = (s: Suivi, etat: EtatScene) => {
  if (s.etat === etat) return;
  s.etat = etat;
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
  m.resize?.();
  m.triggerRepaint?.();
}

/** La couche 3D vient de peindre une image (appelée par `scene3d` à chaque rendu) ; `porteLaMaison` : un toit fermé est dans la scène.
 *  Une image peinte sur une surface écrasée ne compte pas : la surface est rétablie, l'image suivante comptera. */
export function noterSceneDessinee(map: object, porteLaMaison: boolean, gl?: WebGLRenderingContext | WebGL2RenderingContext): void {
  const s = suiviDe(map);
  const largeur = (gl?.canvas as HTMLCanvasElement | undefined)?.clientWidth ?? 0;
  if (gl && largeur > 0 && gl.drawingBufferWidth * 4 < largeur) {
    if (gl.isContextLost() || s.retablis >= RETABLIS_MAX) return;
    s.retablis += 1;
    setTimeout(() => retablirSurface(map, s), 0);
    return;
  }
  s.retablis = 0;
  if (!porteLaMaison) return;
  s.dessinee = true;
  if (s.etat !== null) dire(s, 'rendue');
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
  const max = (map as { _maxCanvasSize?: [number, number] })._maxCanvasSize;
  if (Array.isArray(max)) s.toileMax = [...max];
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
  map.on('remove', fin); // une carte n'est retirée qu'une fois
  return scene;
}
