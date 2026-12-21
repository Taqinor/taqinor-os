/* ============================================================================
   ACAL345 — HARNAIS PARTAGÉ « OUVRIR → ENREGISTRER » DE L'ATELIER (tests seulement).
   ----------------------------------------------------------------------------
   `allerRetourDocument.test.ts` (ACAL31) et `prefill.pinSource.test.ts` (ACAL193)
   recopiaient le même atelier neuf, la même hydratation par la SEULE fonction
   d'application (`appliquerHydratationAuCtx`) et le même appel du sérialiseur câblé
   du wrapper. Une seule copie ici : un écart entre les deux ne pourrait que masquer
   une perte de clé d'un côté.
   ========================================================================== */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hydrateFromDevis } from './prefill';
import { appliquerHydratationAuCtx, serialiserDocumentAtelier } from './hydratation';
import { creerCoucheElectrique } from './electrique3d';
import { uniformSetbacks } from '../../lib/roofPro2';
import { emptyCurve } from '../../lib/applianceConsumption';
import { type Ctx } from './context';
import { racineDepot } from './harnaisAtelier';

type Hydratation = ReturnType<typeof hydrateFromDevis>;

/** Un degré par mètre de l'exemple : le contour 10 × 6 devient un toit d'environ 100 × 60 m, loin de la borne des 10 hectares. */
const DEGRE_PAR_METRE_EXEMPLE = 1e-5;

/**
 * L'`exemple` du contrat décrit les pans en mètres locaux (`[[0, 0], [10, 0], …]`), alors que le contrat dit
 * `[[lng, lat], …]`. Lu tel quel, il est exactement le tracé que le sérialiseur écarte (ACAL2167 : « des mètres lus
 * comme des degrés », plus de 10 hectares) : le pan disparaîtrait du document rouvert. Le harnais pose donc le même
 * dessin à l'échelle d'un toit, autour du repère de l'exemple (`outline`), pans, obstacles et zones interdites ensemble
 * pour que leurs positions relatives ne changent pas. Le fichier du contrat, lui, n'est pas modifié.
 */
function exempleAEchelleDeToit(exemple: Record<string, unknown>): Record<string, unknown> {
  const outline = exemple.outline as Array<[number, number]> | undefined;
  const [lat0, lng0] = outline?.[0] ?? [0, 0];
  const arrondi = (v: number): number => Math.round(v * 1e7) / 1e7;
  const lngDe = (x: number): number => arrondi(lng0 + x * DEGRE_PAR_METRE_EXEMPLE);
  const latDe = (y: number): number => arrondi(lat0 + y * DEGRE_PAR_METRE_EXEMPLE);
  const anneau = (a: unknown): unknown => (Array.isArray(a) ? a.map(([x, y]: [number, number]) => [lngDe(x), latDe(y)]) : a);
  for (const z of (exemple.zones as Array<Record<string, unknown>> | undefined) ?? []) {
    z.vertices = anneau(z.vertices);
    for (const o of (z.obstacles as Array<Record<string, number>> | undefined) ?? []) {
      o.centerLng = lngDe(o.centerLng);
      o.centerLat = latDe(o.centerLat);
    }
  }
  for (const x of (exemple.exclusionZones as Array<Record<string, unknown>> | undefined) ?? []) x.vertices = anneau(x.vertices);
  return exemple;
}

/** L'`exemple` COMPLET du contrat `roof_layout_v2.schema.json`, lu dans le dépôt, pans à l'échelle d'un toit. */
export function exempleRoofLayoutV2(): Record<string, unknown> {
  return exempleAEchelleDeToit((JSON.parse(readFileSync(join(
    racineDepot(), 'backend', 'django_core', 'apps', 'calepinage', 'contract_samples', 'roof_layout_v2.schema.json',
  ), 'utf8')) as { exemple: Record<string, unknown> }).exemple);
}

/** L'état vivant d'un atelier qui vient de démarrer (défauts de roof-tool-pro11.ts). */
export function ctxAtelierNeuf(): Record<string, unknown> {
  return {
    areas: [], activeAreaId: '', vertices: [], obstacles: [], roofType: 'flat', pitchDeg: 22,
    facingAzimuthDeg: 180, facingManual: false, neededPanels: 0, neededAuto: true, layoutPlan: null,
    layoutOptimalCount: 0, shadeObstructions: [], environment: [], exclusionZones: [], measurements: [],
    setbacks: uniformSetbacks(), shadeFactors: null, shadeAnnualFactor: 1, prodPerKwc: null,
    sunDay: 355, sunHour: 12, consCurve: emptyCurve(), consHandEdited: false, consAppliances: [],
    consDailyTarget: 0, consSeasonal: false, consSummerFactor: 1.3, consWinterFactor: 0.9,
    sel: { family: 'south', tilt: 'reco', orient: 'auto', azimuth: 'south', margin: 'keep' },
    pinned: new Set(), useRecommended: true, rec: null,
  };
}

/** Boot (le payload de la page) → hydratation : la scène prête, rien n'est encore enregistré. */
export function ouvrirAtelier(payload: Parameters<typeof hydrateFromDevis>[0]): { c: Ctx; h: Hydratation } {
  const h = hydrateFromDevis(payload);
  const ctx = ctxAtelierNeuf();
  const zones = h.zones!;
  const actif = zones.find((z) => z.id === h.activeAreaId) ?? zones[0];
  Object.assign(ctx, {
    areas: zones, activeAreaId: actif.id, vertices: actif.vertices, obstacles: actif.obstacles,
    roofType: actif.roofType, pitchDeg: actif.pitchDeg, facingAzimuthDeg: actif.facingAzimuthDeg,
    facingManual: actif.facingManual ?? false, neededPanels: actif.neededPanels, neededAuto: actif.neededAuto,
  });
  const c = ctx as unknown as Ctx;
  appliquerHydratationAuCtx(c, h);
  return { c, h };
}

/** « Enregistrer » : le sérialiseur câblé du wrapper (origine devis fournie par l'appelant). */
export function enregistrerAtelier(
  c: Ctx,
  devisOrigin: Parameters<typeof serialiserDocumentAtelier>[2]['devisOrigin'] = null,
) {
  return serialiserDocumentAtelier(c, null, {
    devisOrigin,
    solarAccess: null,
    setbacks: c.setbacks!,
    horizonProfile: c.horizonProfile as never,
    modules: null,
    coucheElectrique: creerCoucheElectrique(c),
  }, { engagerNumeros: true }); // suite ACAL1720 — « Enregistrer » engage les numéros, comme la page hôte
}
