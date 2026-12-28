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
import type { EtatScene } from './repriseContexteGl';
export { sceneDessinee, sceneReprise } from './repriseContexteGl';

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
   *  inclinée, quelle que soit sa forme (B59) : ce qui dépasse en hauteur passe derrière la feuille du bas. */
  largeurMin?: number;
  /** L93 (ACAL1838) — vue client : part MAXIMALE de la largeur libre, en vue inclinée (une maison à deux pans, large et basse,
   *  touchait les deux bords). Absent : `part` seule. */
  largeurMax?: number;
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
  getBearing?(): number;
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
  /** L92M (M1) — vrai quand la maison a été PEINTE : la vue client ne se dit pas prête sur un pré vide. Absent : non demandé. */
  dessinee?: () => boolean;
}

/** ACAL1839 — la part de la zone libre (largeur ET hauteur) que le volume occupe au plus : l'air autour de la maison ; sans
 *  `part` demandée (atelier), un peu moins, ses cartes flottantes n'étant pas toutes comptées dans ses marges. */
const PART_VOLUME_MAX = 0.8;
/** ACAL1314 — la vue client au bureau (maquette Presentation : 682 px de maison à 1 440) : un peu moins d'air, sur demande. */
const PART_VOLUME_CLIENT_MAX = 0.9;
/** Lot 69 — écran étroit (téléphone, ≈ 390 px) : la zone libre y est déjà réduite à une bande au-dessus du corps ;
 *  le volume y prend jusqu'à cette part (au lieu de 0,80), toujours ENTIER dans la zone libre. Le bureau ne change pas. */
const PART_VOLUME_MAX_TELEPHONE = 0.92;
const LARGEUR_TELEPHONE_MAX = 500;
export const PART_VOLUME_ATELIER = 0.72; // l'air autour du volume à l'entrée d'une étape (inchangé) ; à la fermeture, `cadrerALaFermeture` passe `part` (0,80, plafonné ici à PART_VOLUME_MAX)
const M_PAR_DEG = (Math.PI / 180) * WGS84_RADIUS;

/** Lot 90 (B59) — l'ouverture verticale de la carte (0,6435 rad, le défaut de MapLibre, jamais changé ici) : l'œil est à
 *  1,5 × la hauteur de la carte du centre. */
const OEIL = 0.5 / Math.tan(0.6435011087932844 / 2);

/** Lot 90 (B59) — un point du volume hors des pans tracés (obstacle resté à une autre adresse) n'est pas de la maison : gardé,
 *  il dézoomait jusqu'à ne plus la voir. 2 m d'air autour de la boîte de tous les pans. */
function volumeDesPans(volume: readonly (readonly [number, number, number])[], anneaux: readonly LngLat[][]) {
  const pts = anneaux.filter((a) => Array.isArray(a) && a.length >= 3).flat();
  if (pts.length === 0) return volume;
  const [lngs, lats, air] = [pts.map((p) => p[0]), pts.map((p) => p[1]), 2 / M_PAR_DEG];
  return volume.filter(([lng, lat]) => lng >= Math.min(...lngs) - air && lng <= Math.max(...lngs) + air
    && lat >= Math.min(...lats) - air && lat <= Math.max(...lats) + air);
}

/**
 * ACAL1839 — en vue INCLINÉE, le cadrage du contour au sol coupait les murs (maison de 6 m : un mur qui remplit l'écran).
 * Le volume entier — chaque sommet au sol et à sa hauteur — tient dans la zone libre, centré, à au plus `part` de sa largeur
 * et de sa hauteur. Caméra seule ; faux si la carte ne sait pas projeter.
 *
 * Lot 90 (B59) — par la VRAIE perspective : un sommet haut est plus proche de l'œil, donc plus grand (de près, le toit d'une
 * petite maison débordait des deux côtés). Et par recherche du zoom, jamais par corrections successives de la carte, qui
 * divergeaient quand elle est basse (390 × 450 au téléphone). Repère de l'œil : `u` à droite, `v` devant (mètres depuis le
 * centre, tournés du cap), pente θ ; profondeur `D + s·(v·sin θ − z·cos θ)`, `s` = pixels par mètre au centre.
 */
function cadrerVolume(map: CarteCadrable, sommets: readonly (readonly [number, number, number])[], libre: { x0: number; y0: number; x1: number; y1: number }, part: number, zoomMax: number, largeurMin = 0, largeurMax = 1): boolean {
  if (!map.getPitch || sommets.length === 0) return false;
  const { clientWidth: w, clientHeight: h } = map.getContainer();
  const [cap, pente] = [((map.getBearing?.() ?? 0) * Math.PI) / 180, (map.getPitch() * Math.PI) / 180];
  const [lng0, lat0] = [sommets.reduce((t, p) => t + p[0], 0) / sommets.length, sommets.reduce((t, p) => t + p[1], 0) / sommets.length];
  const cos = Math.cos((lat0 * Math.PI) / 180);
  const D = OEIL * h;
  const points = sommets.flatMap(([lng, lat, z]) => {
    const [est, nord] = [(lng - lng0) * M_PAR_DEG * cos, (lat - lat0) * M_PAR_DEG];
    const [u, v] = [est * Math.cos(cap) - nord * Math.sin(cap), est * Math.sin(cap) + nord * Math.cos(cap)];
    return [{ u, v, z: 0 }, { u, v, z }];
  });
  // Rejeu 52 (390 × 664) — des marges bornées chacune à 60 % d'une carte raccourcie donnaient une zone libre NÉGATIVE : elle
  // compte au moins 1 px, et rien de non fini n'est donné à la carte (faux : l'appelant pose le cadrage du contour).
  const [wLibre, hLibre] = [Math.max(1, libre.x1 - libre.x0), Math.max(1, libre.y1 - libre.y0)];
  // À un zoom donné : le centre qui pose la maison à sa place, et sa boîte à l'écran. `null` : trop près de l'œil.
  const poseA = (zoom: number) => {
    const s = (512 * 2 ** zoom) / (2 * Math.PI * WGS84_RADIUS * cos);
    let [cu, cv] = [0, 0];
    for (let i = 0; i < 40; i++) {
      const vus = points.map((p) => {
        const profondeur = D + s * ((p.v - cv) * Math.sin(pente) - p.z * Math.cos(pente));
        const g = D / profondeur;
        return { x: w / 2 + (p.u - cu) * s * g, y: h / 2 - s * ((p.v - cv) * Math.cos(pente) + p.z * Math.sin(pente)) * g, profondeur };
      });
      if (vus.some((p) => !(p.profondeur > 0.2 * D))) return null;
      const [x0, x1] = [Math.min(...vus.map((p) => p.x)), Math.max(...vus.map((p) => p.x))];
      const [y0, y1] = [Math.min(...vus.map((p) => p.y)), Math.max(...vus.map((p) => p.y))];
      // Une maison plus haute que la zone se cale sur le haut (l'air de `part` au-dessus du toit) ; sinon elle est centrée.
      const deborde = y1 - y0 > hLibre;
      const dx = (x0 + x1) / 2 - (libre.x0 + libre.x1) / 2;
      const dy = deborde ? y0 - (libre.y0 + ((1 - part) / 2) * hLibre) : (y0 + y1) / 2 - (libre.y0 + libre.y1) / 2;
      if (Math.abs(dx) < 0.25 && Math.abs(dy) < 0.25) return { cu, cv, largeur: x1 - x0, hauteur: y1 - y0 };
      cu += (0.7 * dx) / s;
      cv -= (0.7 * dy) / (s * Math.max(0.2, Math.cos(pente)));
    }
    return null;
  };
  // `largeurMin` (B23) — la largeur demandée est tenue quelle que soit la forme : ce qui dépasse en hauteur descend derrière la
  // feuille du bas, par les murs d'abord. Sinon le volume entier tient à `part` près.
  const tient = (p: ReturnType<typeof poseA>) => p !== null
    && (p.largeur <= largeurMin * wLibre || (p.largeur <= Math.min(part, largeurMax) * wLibre && p.hauteur <= part * hLibre));
  let [bas, haut] = [2, zoomMax];
  if (!(Number.isFinite(haut) && h > 0 && tient(poseA(bas)))) return false;
  if (tient(poseA(haut))) bas = haut;
  for (let i = 0; i < 24 && haut - bas > 0.002; i++) {
    const milieu = (bas + haut) / 2;
    if (tient(poseA(milieu))) bas = milieu; else haut = milieu;
  }
  const pose = poseA(bas);
  if (!pose) return false;
  const [est, nord] = [pose.cu * Math.cos(cap) + pose.cv * Math.sin(cap), -pose.cu * Math.sin(cap) + pose.cv * Math.cos(cap)];
  const centre: LngLat = [lng0 + est / (M_PAR_DEG * cos), lat0 + nord / M_PAR_DEG];
  if (!centre.every(Number.isFinite)) return false;
  map.jumpTo({ center: centre, zoom: bas });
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
    const volume = volumeDesPans(sources.volume?.() ?? [], sources.anneaux());
    if (volume.length >= 3 && (map.getPitch?.() ?? 0) > 1 && map.project) { // ACAL1839 — vue inclinée : le volume entier, avec de l'air
      map.jumpTo({ ...pose, padding: { top: 0, bottom: 0, left: 0, right: 0 } });
      const libre = { x0: gauche, y0: Math.max(haut, ciel), x1: clientWidth - droite, y1: clientHeight - bas };
      // B76 — par la LARGEUR seule : une feuille haute laisse au téléphone une carte plus basse que large (390 × 387), qui perdait `largeurMin`.
      const telephone = clientWidth <= LARGEUR_TELEPHONE_MAX;
      const partVolume = telephone ? PART_VOLUME_MAX_TELEPHONE : Math.min((options.cielPx ?? 0) > 0 ? PART_VOLUME_CLIENT_MAX : PART_VOLUME_MAX, options.part ?? PART_VOLUME_ATELIER);
      if (cadrerVolume(map, volume, libre, partVolume, options.zoomMax ?? 19, telephone ? options.largeurMin : 0, options.largeurMax)) return true;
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
export interface VueClient { vue: NomVue; cadrage?: OptionsCadrage; surPrete?: () => void; surCap?: (cap: number) => void; surScene?: (etat: EtatScene) => void }

/** T4-V1-010 — le centre (boîte englobante) de tous les pans tracés, ou `null` sans pan : le pivot de la vue client. */
function centreDesPans(anneaux: readonly LngLat[][]): LngLat | null {
  const pts = anneaux.filter((a) => Array.isArray(a) && a.length >= 3).flat();
  if (pts.length === 0) return null;
  const lngs = pts.map((p) => p[0]);
  const lats = pts.map((p) => p[1]);
  return [(Math.min(...lngs) + Math.max(...lngs)) / 2, (Math.min(...lats) + Math.max(...lats)) / 2];
}

const ecartAngle = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);

/** L94 (ACAL1314) — tournée au doigt, la maison se montre ENTIÈRE : la largeur tenue à l'ouverture (`largeurMin`) cachait son pied
 *  sous la feuille dès que son petit côté faisait face. Les marges sont relues à cet instant. */
export function cadrageTourne(cadrage: OptionsCadrage = {}): OptionsCadrage {
  return { ...cadrage, margesPx: cadrage.margesPx, largeurMin: 0 };
}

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
    surCap: v.surCap, // L92L-1
    dessinee: sources.dessinee, // L92M (M1)
    surScene: v.surScene,
    // L92L-2 — par le VOLUME seulement : le cadrage du contour ignore le cap et déplacerait la maison sous une carte.
    recadrer: () => { if ((sources.volume?.() ?? []).length >= 3) cadrerToit(map, sources, cadrageTourne(v.cadrage)); },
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
