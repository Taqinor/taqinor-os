// F6 (maquettes 22/11) — « le toit remplit la carte » : l'écran hôte (atelier ERP) demande UN
// cadrage de la caméra sur TOUS les pans (ouverture d'un calepinage enregistré, retour de la
// carte après une étape pleine). La caméra seule bouge : aucune géométrie, aucun calcul, aucun
// brouillon — la scène n'est jamais marquée modifiée (la caméra n'est pas sérialisée).
// Le site public ne l'appelle pas ; sans `zoomMax`, le plafond reste celui d'aujourd'hui (19).
import { WGS84_RADIUS } from '../../lib/geo';
import { type LngLat, type OptionsCadrage as OptionsCadrageToit } from '../../lib/roof';
import { appliquerVue, cibleVue, type NomVue } from './vuesCamera';
import { PART_FERMETURE_ATELIER, ZOOM_MAX_FERMETURE_ATELIER } from './vueFermetureToit';
import { borneMarge, cadrageZoneLibre, retenirMargesCarte } from './zoneLibre';
import { poserEtapeAtelier, poserPresentation, type CartePresentable, type EtapeAtelier } from './presentationCarte';

/** H1 (tour 3) — `basPx` : hauteur du bas de la carte COUVERTE (tiroir de la tablette) ; le toit est cadré au centre
 *  de la partie VISIBLE, au-dessus. Absent ou 0 : la carte entière, comportement d'avant. */
export interface OptionsCadrage extends OptionsCadrageToit {
  basPx?: number;
  /** J1 (tour 4) — vue client : pixels du HAUT de la carte laissés au ciel (marge haute de la caméra) ; la maison se
   *  pose plus bas, comme sur la maquette, en vue inclinée aussi. Absent : aucune marge (comportement d'avant). */
  cielPx?: number;
  /** Demande croisée (coque v2) — pixels de la carte COUVERTS par les pièces flottantes (barre du projet en haut, rail à
   *  gauche, inspecteur à droite, outils en bas) : le toit est cadré et centré dans la zone LIBRE ; `bas` remplace alors
   *  `basPx`. Absent (site public) : comportement d'avant. */
  margesPx?: { haut: number; gauche: number; droite: number; bas: number };
  /** ACAL2068 — la mesure DU JOUR des pièces posées sur la carte, lue au moment de poser (et de re-poser à `idle`) : à la
   *  fermeture du contour la bande « Surface du toit » et la pastille d'état sont là, pas à l'ouverture. Absent : `margesPx`. */
  mesurerMarges?: () => { haut: number; gauche: number; droite: number; bas: number } | undefined;
  /** Lot 90 (B23, ACAL1314) — vue client au téléphone : part MINIMALE de la largeur libre prise par la maison, en vue
   *  inclinée. Si la hauteur libre l'empêche, le bas des murs passe derrière la feuille du bas ; le toit reste entier. */
  largeurMin?: number;
}

export { appliquerVue };

export interface CarteCadrable {
  resize(): unknown;
  jumpTo(o: { center?: LngLat; zoom?: number; pitch?: number; bearing?: number;
    padding?: { top: number; bottom: number; left: number; right: number } }): unknown;
  easeTo(o: { pitch: number; bearing: number; duration: number; essential?: boolean }): unknown;
  isMoving(): boolean;
  once(type: string, fn: () => void): unknown;
  on(type: string, fn: (e: { originalEvent?: unknown }) => void): unknown;
  off(type: string, fn: (e: { originalEvent?: unknown }) => void): unknown;
  getContainer(): { clientWidth: number; clientHeight: number };
  /** ACAL1839 — lecture de la caméra posée, pour cadrer le VOLUME (murs compris) en vue inclinée. */
  project?(ll: LngLat): { x: number; y: number };
  unproject?(p: [number, number]): { lng: number; lat: number };
  getPitch?(): number;
  getZoom?(): number;
}

/** Ce que le constructeur lit au moment de l'appel (état vivant de la scène). */
export interface SourcesCamera {
  anneaux: () => readonly LngLat[][];
  azimut: () => number;
  /** Vrai pendant un tracé : jamais de cadrage sous la main de l'utilisateur. */
  trace: () => boolean;
  /** ACAL1839 — sommets du VOLUME de la maison `[lng, lat, hauteur m]` (dalle de chaque sommet de pan, haut des
   *  obstacles) ; absent ou vide : le contour seul (d'avant). */
  volume?: () => readonly (readonly [number, number, number])[];
}

/** ACAL1839 — la part de la zone libre (largeur ET hauteur) que le volume occupe au plus : l'air autour de la maison ; sans
 *  `part` demandée (atelier), un peu moins, ses cartes flottantes n'étant pas toutes comptées dans ses marges. */
const PART_VOLUME_MAX = 0.8;
/** Lot 69 — écran étroit en portrait (téléphone, ≈ 390 px) : la zone libre y est déjà réduite à une bande au-dessus du corps ;
 *  le volume y prend jusqu'à cette part (au lieu de 0,80), toujours ENTIER dans la zone libre. Le bureau ne change pas. */
const PART_VOLUME_MAX_TELEPHONE = 0.92;
const LARGEUR_TELEPHONE_MAX = 500;
export const PART_VOLUME_ATELIER = 0.72; // l'air autour du volume à l'entrée d'une étape (inchangé) ; à la fermeture, `cadrerALaFermeture` passe `part` (0,80, plafonné ici à PART_VOLUME_MAX)
const M_PAR_DEG = (Math.PI / 180) * WGS84_RADIUS;

/**
 * ACAL1839 — en vue INCLINÉE, le cadrage du contour au sol coupait les murs (maison de 6 m : un mur qui remplit l'écran).
 * Le volume entier — chaque sommet au sol et à sa hauteur — est projeté par la caméra posée, puis zoom et centre
 * sont corrigés (4 passes, la perspective change avec le zoom) pour qu'il tienne dans la zone libre, centré, à au plus
 * `part` de sa largeur et de sa hauteur. Caméra seule ; faux si la carte ne sait pas projeter.
 */
function cadrerVolume(map: CarteCadrable, sommets: readonly (readonly [number, number, number])[], libre: { x0: number; y0: number; x1: number; y1: number }, part: number, zoomMax: number, largeurMin = 0): boolean {
  const { project, unproject, getZoom, getPitch } = map;
  if (!project || !unproject || !getZoom || !getPitch || sommets.length === 0) return false;
  const cos = Math.cos((sommets[0][1] * Math.PI) / 180);
  for (let passe = 0; passe < 4; passe++) {
    // En CHAQUE sommet (la perspective grossit ce qui est près de l'œil, et l'angle du rayon y diffère de la pente) : le sol
    // s'y projette par une application linéaire M (1 m est, 1 m nord) de valeurs singulières s (en travers du rayon) et
    // s·cos θ (le long) ; 1 m vertical y monte de s·sin θ = (‖M‖² ² − 4·det²)^¼.
    const pts = sommets.flatMap(([lng, lat, z]) => {
      const p = project.call(map, [lng, lat]);
      const e = project.call(map, [lng + 1 / (M_PAR_DEG * cos), lat]);
      const n = project.call(map, [lng, lat + 1 / M_PAR_DEG]);
      const [ex, ey, nx, ny] = [e.x - p.x, e.y - p.y, n.x - p.x, n.y - p.y];
      const f2 = ex * ex + ey * ey + nx * nx + ny * ny;
      const det = ex * ny - ey * nx;
      return [p, { x: p.x, y: p.y - z * Math.pow(Math.max(0, f2 * f2 - 4 * det * det), 0.25) }];
    });
    const [x0, x1] = [Math.min(...pts.map((p) => p.x)), Math.max(...pts.map((p) => p.x))];
    const [y0, y1] = [Math.min(...pts.map((p) => p.y)), Math.max(...pts.map((p) => p.y))];
    // Rejeu 52 (390 × 664, retour de « Montrer au client ») — des marges bornées chacune à 60 % d'une carte raccourcie donnaient
    // une zone libre NÉGATIVE : log2(f < 0) = NaN, puis « Invalid LngLat object: (NaN, NaN) ». La zone libre compte au moins 1 px,
    // et rien de non fini n'est donné à la carte : faux, et l'appelant pose le cadrage du contour (déjà fini).
    const f = Math.min((part * Math.max(1, libre.x1 - libre.x0)) / Math.max(1, x1 - x0), (part * Math.max(1, libre.y1 - libre.y0)) / Math.max(1, y1 - y0));
    // B23 — la largeur demandée, tant que le TOIT (sommets à leur hauteur, un point sur deux) tient seul dans la zone libre.
    const yToit = pts.filter((_, i) => i % 2 === 1).map((p) => p.y);
    const hLibre = Math.max(1, libre.y1 - libre.y0);
    const fLarge = Math.min((largeurMin * Math.max(1, libre.x1 - libre.x0)) / Math.max(1, x1 - x0), (part * hLibre) / Math.max(1, Math.max(...yToit) - y0));
    const k = Math.max(f, fLarge);
    const zoom = Math.min(zoomMax, getZoom.call(map) + Math.log2(k));
    if (!(Number.isFinite(k) && k > 0 && Number.isFinite(zoom))) return false;
    // Une maison plus haute que la zone se cale sur le haut (l'air de `part` au-dessus du toit) ; sinon elle est centrée.
    const deborde = (y1 - y0) * k > hLibre;
    const yMaison = deborde ? y0 : (y0 + y1) / 2;
    const yLibre = deborde ? libre.y0 + ((1 - part) / 2) * hLibre : (libre.y0 + libre.y1) / 2;
    const { clientWidth: w, clientHeight: h } = map.getContainer();
    const c = unproject.call(map, [w / 2 + (x0 + x1) / 2 - (libre.x0 + libre.x1) / 2, h / 2 + yMaison - yLibre]);
    if (!(Number.isFinite(c?.lng) && Number.isFinite(c?.lat))) return false;
    map.jumpTo({ center: [c.lng, c.lat], zoom });
  }
  return true;
}

/**
 * Pose la caméra (centre + zoom, pente et cap GARDÉS : Plan reste Plan, 3D reste 3D) sur tous
 * les pans, sans animation. Si la caméra bouge encore (atterrissage du boot), le cadrage attend
 * la fin du mouvement ; il est re-posé une fois au prochain `idle` (redimensionnement tardif),
 * sauf si l'utilisateur a touché la carte entre-temps. Faux = rien à cadrer (aucun pan, tracé).
 */
export function cadrerToit(map: CarteCadrable, sources: SourcesCamera, options: OptionsCadrage = {}): boolean {
  if (sources.trace()) return false;
  let touche = false;
  const geste = (e: { originalEvent?: unknown }) => { if (e?.originalEvent) touche = true; };
  const poser = (): boolean => {
    if (touche || sources.trace()) return false;
    map.resize();
    const { clientWidth, clientHeight } = map.getContainer();
    const m = options.mesurerMarges?.() ?? options.margesPx;
    const [haut, gauche, droite] = m ? [borneMarge(m.haut, clientHeight), borneMarge(m.gauche, clientWidth), borneMarge(m.droite, clientWidth)] : [0, 0, 0];
    const bas = borneMarge(m ? m.bas : options.basPx, clientHeight);
    // ACAL2068 — l'atelier (marges mesurées) ne passe aucune `part` à l'entrée d'une étape : en vue de DESSUS le contour était
    // cadré à la part par défaut de `cadrageAnneaux` (0,42, celle du site public), soit 0,42 × 744 px = 313 px pour un toit de
    // 9 m à 1 440 × 900 (30 % des 1 040 px à gauche du panneau). La vue de dessus prend la même part que la vue inclinée
    // (PART_VOLUME_ATELIER) ; comme cette part s'applique à la plus petite dimension de la zone libre, le toit y reste entier.
    const part = options.part ?? (m ? PART_VOLUME_ATELIER : undefined);
    const pose = cadrageZoneLibre(sources.anneaux(), clientWidth, clientHeight, { haut, gauche, droite, bas }, { ...options, part });
    if (!pose) return false;
    const ciel = Math.max(0, Math.min(options.cielPx ?? 0, clientHeight * 0.6));
    const volume = sources.volume?.() ?? [];
    if (volume.length >= 3 && (map.getPitch?.() ?? 0) > 1 && map.project) { // ACAL1839 — vue inclinée : le volume entier, avec de l'air
      map.jumpTo({ ...pose, padding: { top: 0, bottom: 0, left: 0, right: 0 } });
      const libre = { x0: gauche, y0: Math.max(haut, ciel), x1: clientWidth - droite, y1: clientHeight - bas };
      const telephone = clientWidth <= LARGEUR_TELEPHONE_MAX && clientHeight > clientWidth;
      const partVolume = telephone ? PART_VOLUME_MAX_TELEPHONE : Math.min(PART_VOLUME_MAX, options.part ?? PART_VOLUME_ATELIER);
      if (cadrerVolume(map, volume, libre, partVolume, options.zoomMax ?? 19, telephone ? options.largeurMin : 0)) return true;
    }
    map.jumpTo(ciel > 0 ? { ...pose, padding: { top: ciel, bottom: 0, left: 0, right: 0 } } : pose);
    return true;
  };
  const anneauxValides = sources.anneaux().some((a) => Array.isArray(a) && a.length >= 3);
  if (!anneauxValides) return false;
  map.on('movestart', geste);
  map.once('idle', () => { poser(); map.off('movestart', geste); });
  if (map.isMoving()) map.once('moveend', () => { poser(); });
  else poser();
  return true;
}

/** J1 — la vue que la présentation TIENT (`modePresentation(true, { vue, cadrage, surPrete })`). */
export interface VueClient { vue: NomVue; cadrage?: OptionsCadrage; surPrete?: () => void }

/** T4-V1-010 — le centre (boîte englobante) de tous les pans tracés, ou `null` sans pan : le pivot de la vue client. */
function centreDesPans(anneaux: readonly LngLat[][]): LngLat | null {
  const pts = anneaux.filter((a) => Array.isArray(a) && a.length >= 3).flat();
  if (pts.length === 0) return null;
  const lngs = pts.map((p) => p[0]);
  const lats = pts.map((p) => p[1]);
  return [(Math.min(...lngs) + Math.max(...lngs)) / 2, (Math.min(...lats) + Math.max(...lats)) / 2];
}

const ecartAngle = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);

/** Les commandes de caméra de l'API du constructeur (ACAL435 + F6) ; H6 — `modePresentation` (vue client) ; J1 — la vue
 *  client TENUE : posée à l'entrée, reposée après tout mouvement qui n'est pas un geste de l'utilisateur. */
export function apiCamera(map: CarteCadrable & CartePresentable, sources: SourcesCamera, reducedMotion: boolean) {
  const tenue = (v: VueClient) => ({
    poser: () => { appliquerVue(map, v.vue, sources.azimut(), reducedMotion); return cadrerToit(map, sources, v.cadrage); },
    cadrer: () => cadrerToit(map, sources, v.cadrage),
    atteinte: () => {
      if (!map.getPitch || !map.getBearing) return true;
      const cible = cibleVue(v.vue, sources.azimut());
      return Math.abs(map.getPitch() - cible.pitch) <= 0.5 && ecartAngle(map.getBearing(), cible.bearing) <= 0.5;
    },
    surPrete: v.surPrete,
    pivot: () => centreDesPans(sources.anneaux()), // T4-V1-010 — la maison tourne sur elle-même
  });
  // ACAL1839 — changer de vue (Plan ↔ 3D) recadre le VOLUME avec le dernier cadrage demandé par l'hôte : en 3D la maison
  // entière (murs compris) reste visible, jamais coupée sous les pièces flottantes de l'atelier.
  let dernier: OptionsCadrage | null = null;
  let mesure: OptionsCadrage['mesurerMarges']; // ACAL2068 — la mesure du jour fournie par l'hôte (cadrageZoneLibre.js)
  return {
    appliquerVue: (nom: NomVue) => { appliquerVue(map, nom, sources.azimut(), reducedMotion); if (dernier) cadrerToit(map, sources, dernier); },
    cadrerToit: (options?: OptionsCadrage) => {
      dernier = options ?? {};
      retenirMargesCarte(map, dernier.margesPx); // ACAL551 (reprise) — la bulle du glissé se borne à la même zone libre
      return cadrerToit(map, sources, dernier);
    },
    /** ACAL1422 — la caméra à la FERMETURE du contour (double-clic, double-tap, « Terminer le tracé » : un seul chemin). Le
     *  toit est posé (jumpTo, re-posé à `idle`) au centre de la zone LIBRE avec les marges que l'hôte a demandées en dernier
     *  (rail, panneau de droite…), au plafond de la carte de l'atelier (le `zoomMax` du dernier cadrage d'étape, 22, n'y est PAS repris : il plafonnait la fermeture sous 40 % au sud de 33° N) sinon : une animation que le geste suivant coupe laissait le toit à ~8 %. */
    cadrerALaFermeture: () => cadrerToit(map, sources, { ...dernier, ...(mesure ? { mesurerMarges: mesure } : {}), zoomMax: ZOOM_MAX_FERMETURE_ATELIER, part: PART_FERMETURE_ATELIER, parAxe: true }),
    /** ACAL2068 — l'hôte fournit comment mesurer, À CET INSTANT, les pixels couverts : `cadrerALaFermeture` s'en sert. */
    fournirMesureMarges: (f: OptionsCadrage['mesurerMarges']) => { mesure = f; },
    /** ACAL1422 (reprise) — les pixels couverts que l'hôte a MESURÉS en dernier (`cadrageZoneLibre.js::margesCouvertes`) :
     *  le repli de la fermeture (`cibleFermetureToit`) et la bulle de cause du glissé se bornent à la même zone libre. */
    margesZoneLibre: () => dernier?.margesPx,
    modePresentation: (actif: boolean, vue?: VueClient) => poserPresentation(map, actif, vue ? tenue(vue) : undefined),
    /** Suites v2 — l'étape guidée montrée par la coque (`null` : Expert, vue client) : chaque repère à l'étape de sa maquette. */
    etapeAtelier: (etape: EtapeAtelier | null) => poserEtapeAtelier(map, etape),
  };
}
