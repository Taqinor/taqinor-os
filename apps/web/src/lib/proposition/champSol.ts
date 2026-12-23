/**
 * P97-01 — le champ AU SOL d'un devis, prêt pour la vue 3D simplifiée de la page client.
 *
 * Les modules d'un champ au sol ne vivent pas dans `zones[]` mais dans `poseSurfaces[].engine.tables`,
 * les tables que le moteur a posées. Sans lecture de ces tables, la vue simplifiée pavait la toiture
 * vide à la place : le client voyait 6 panneaux de toit pour 28 modules au sol.
 *
 * Aucun module n'est inventé : une surface n'est dessinée que si ses tables redonnent EXACTEMENT le
 * nombre de modules publié par le moteur (`engine.modules`). Sinon elle est omise.
 */
import type { RoofLayout, ViewerModel, ViewerPanel, ViewerZone } from '../proposition';
import { DEG2M_GEO, meanVertex } from '../geo';

type Point = [number, number];

interface TableLue { x0: number; x1: number; y0: number; y1: number }

interface SurfaceLue {
  kind: string;
  modules: number;
  tables: TableLue[];
  contour: Point[];
  vertices: Point[];
  tiltDeg: number;
  /** Azimut des rangées ; 180 quand les tables sont restées dans le repère du contour. */
  azimuthDeg: number;
  longM: number;
  courtM: number;
}

const DEG2RAD = Math.PI / 180;
/** Écart admis entre la cote d'une table et un nombre entier de modules (jeux de pose compris). */
const TOLERANCE_COTE = 0.08;

const nombre = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);
const objet = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

function points(v: unknown): Point[] {
  if (!Array.isArray(v)) return [];
  const out = v.map((p): Point => [nombre(p?.[0]), nombre(p?.[1])]);
  return out.length >= 3 && out.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)) ? out : [];
}

/** Les surfaces du document qui portent des modules posés par le moteur. */
function surfacesPosees(layout: RoofLayout | null): SurfaceLue[] {
  const out: SurfaceLue[] = [];
  for (const brut of layout?.poseSurfaces ?? []) {
    const s = objet(brut);
    const moteur = objet(s.engine);
    const modules = nombre(moteur.modules);
    if (!(modules > 0)) continue;
    const tournee = moteur.repereTables === 'rangees' && Number.isFinite(nombre(s.rowAzimuthDeg));
    out.push({
      kind: String(s.kind ?? ''),
      modules,
      tables: (Array.isArray(moteur.tables) ? moteur.tables : []).map((t) => {
        const o = objet(t);
        return { x0: nombre(o.x0), x1: nombre(o.x1), y0: nombre(o.y0), y1: nombre(o.y1) };
      }),
      contour: points(s.contourM),
      vertices: points(s.vertices),
      tiltDeg: nombre(s.tiltDeg),
      azimuthDeg: tournee ? nombre(s.rowAzimuthDeg) : 180,
      longM: nombre(s.moduleLongM),
      courtM: nombre(s.moduleCourtM),
    });
  }
  return out;
}

/** Nombre total de modules posés hors toiture (sol, ombrière, façade), 0 sans surface de pose. */
export function modulesHorsToiture(layout: RoofLayout | null): number {
  return surfacesPosees(layout).reduce((n, s) => n + s.modules, 0);
}

/** Combien de modules de cote `module` tiennent EXACTEMENT dans `cote` ; 0 quand rien ne tombe juste. */
function entier(cote: number, module: number): number {
  const n = Math.round(cote / module);
  return n > 0 && Math.abs(cote - n * module) <= TOLERANCE_COTE * n * module ? n : 0;
}

/** Les modules d'une surface au sol, table par table ; `null` si leur compte n'est pas celui du moteur. */
function zoneSol(s: SurfaceLue, origine: Point): ViewerZone | null {
  if (s.kind !== 'sol' || !s.contour.length || !(s.longM > 0) || !(s.courtM > 0) || !(s.tiltDeg >= 0 && s.tiltDeg < 90)) return null;
  const cos = Math.cos(s.tiltDeg * DEG2RAD);
  const sin = Math.sin(s.tiltDeg * DEG2RAD);
  // Du repère des rangées vers la carte : l'inverse de `versRepereRangees` (roofPro11/numerotation.ts, dont
  // l'import tirerait three dans la page) ; identité plein sud. Le test compare les deux.
  const angle = Math.atan2(Math.sin(s.azimuthDeg * DEG2RAD), -Math.cos(s.azimuthDeg * DEG2RAD));
  const versCarte = ([x, y]: Point): Point => [
    x * Math.cos(angle) - y * Math.sin(angle),
    x * Math.sin(angle) + y * Math.cos(angle),
  ];
  for (const pose of ['portrait', 'landscape'] as const) {
    const alongM = pose === 'portrait' ? s.courtM : s.longM;
    const slopeM = pose === 'portrait' ? s.longM : s.courtM;
    const panels: ViewerPanel[] = [];
    for (const t of s.tables) {
      const colonnes = entier(t.x1 - t.x0, alongM);
      const rangs = entier(t.y1 - t.y0, slopeM * cos);
      for (let i = 0; i < colonnes; i++) {
        for (let j = 0; j < rangs; j++) {
          const [x, y] = versCarte([
            t.x0 + ((i + 0.5) * (t.x1 - t.x0)) / colonnes,
            t.y0 + ((j + 0.5) * (t.y1 - t.y0)) / rangs,
          ]);
          panels.push({ x: x + origine[0], y: y + origine[1], z: j * slopeM * sin });
        }
      }
    }
    if (panels.length !== s.modules) continue;
    return {
      ringENU: s.contour.map(([x, y]): Point => [x + origine[0], y + origine[1]]),
      obstaclesENU: [],
      roofType: 'flat',
      tiltDeg: s.tiltDeg,
      azimuthDeg: s.azimuthDeg,
      panels,
      panelAlongM: alongM,
      panelDepthM: slopeM * cos,
      panelSlopeM: slopeM,
      panelPose: pose,
      family: 'south',
      flush: false,
      auSol: true,
    };
  }
  return null;
}

/** Les champs au sol TRACÉS sur la carte, placés dans le repère de la toiture (origine lng/lat commune). */
export function zonesSolSituees(layout: RoofLayout | null, versENU: (pt: Point) => Point): ViewerZone[] {
  const out: ViewerZone[] = [];
  for (const s of surfacesPosees(layout)) {
    const centre = s.vertices.length ? meanVertex([s.vertices]) : null;
    const zone = centre ? zoneSol(s, versENU([centre[0], centre[1]])) : null;
    if (zone) out.push(zone);
  }
  return out;
}

/**
 * La vue d'un devis dont TOUS les modules sont posés hors toiture.
 *  - `undefined` : le devis n'est pas dans ce cas, la vue de toiture s'applique ;
 *  - `null` : modules hors toiture que la vue simplifiée ne sait pas dessiner, aucune 3D ;
 *  - sinon les champs au sol, sans la toiture vide.
 */
export function modeleChampSol(layout: RoofLayout): ViewerModel | null | undefined {
  const surfaces = surfacesPosees(layout);
  if (!surfaces.length || layout.zones.some((z) => z.geometry?.panels.length || z.neededPanels > 0)) return undefined;
  const origine = surfaces[0].vertices.length ? meanVertex([surfaces[0].vertices]) : null;
  const zones: ViewerZone[] = [];
  for (const s of surfaces) {
    const centre = s.vertices.length ? meanVertex([s.vertices]) : null;
    // Plusieurs surfaces sans tracé sur la carte : leur position relative est inconnue, on ne la devine pas.
    if (surfaces.length > 1 && (!origine || !centre)) return null;
    const cosLat = Math.cos((origine?.[1] ?? 0) * DEG2RAD);
    const milieu = meanVertex([s.contour]) ?? [0, 0];
    const decalage: Point = origine && centre
      ? [(centre[0] - origine[0]) * DEG2M_GEO * cosLat, (centre[1] - origine[1]) * DEG2M_GEO]
      : [-milieu[0], -milieu[1]];
    const zone = zoneSol(s, decalage);
    if (!zone) return null;
    zones.push(zone);
  }
  const radiusM = Math.max(6, ...zones.flatMap((z) => z.ringENU.map(([x, y]) => Math.hypot(x, y))));
  return { zones, radiusM, totalPanels: zones.reduce((n, z) => n + z.panels.length, 0), simplifie: false };
}

/** P97-17 — la couleur des obstacles, dans la vue 3D ET dans sa légende : un ton brique, distinct du gris du toit. */
export const TEINTE_OBSTACLE = '#b5653c';

interface Trilingue { fr: string; en: string; ar: string }

/** Les textes de la vue 3D : un devis tout au sol ne parle jamais du toit du client. */
export function libellesVue3d(modele: ViewerModel | null): { titre: Trilingue; bouton: Trilingue; note: Trilingue; support: Trilingue; teinteSupport: string } {
  return modele && modele.zones.every((z) => z.auSol)
    ? {
        titre: { fr: 'Vos panneaux en 3D', en: 'Your panels in 3D', ar: 'ألواحكم بتقنية ثلاثية الأبعاد' },
        bouton: { fr: 'Explorer vos panneaux en 3D', en: 'Explore your panels in 3D', ar: 'استكشفوا ألواحكم بتقنية ثلاثية الأبعاد' },
        note: { fr: 'Tournez, zoomez : ce sont vos panneaux au sol, tels qu’étudiés.', en: 'Rotate, zoom: these are your ground-mounted panels, exactly as studied.', ar: 'دوّروا، قرّبوا: هذه ألواحكم المثبتة على الأرض، كما تمت دراستها.' },
        support: { fr: 'Votre terrain', en: 'Your land', ar: 'أرضكم' },
        teinteSupport: '#7d9a72',
      }
    : {
        titre: { fr: 'Votre toit en 3D', en: 'Your roof in 3D', ar: 'سطحكم بتقنية ثلاثية الأبعاد' },
        bouton: { fr: 'Explorer votre toit en 3D', en: 'Explore your roof in 3D', ar: 'استكشفوا سطحكم بتقنية ثلاثية الأبعاد' },
        note: { fr: 'Tournez, zoomez : ce sont votre toit et vos panneaux, tels qu’étudiés.', en: 'Rotate, zoom: this is your roof and your panels, exactly as studied.', ar: 'دوّروا، قرّبوا: هذا سطحكم وألواحكم، كما تمت دراستهما.' },
        support: { fr: 'Votre toiture', en: 'Your roof', ar: 'سطحكم' },
        teinteSupport: '#b9bfca',
      };
}
