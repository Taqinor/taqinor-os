// OBS-DEGAGEMENT — le dégagement autour d'un obstacle : réglable dans sa fiche (le champ écrit le
// dégagement PROPRE, CALX104, qui prime sur celui du type) et dessiné en pointillé sur le plan.
import type { Obstacle } from '../../lib/obstacles';
import type { LngLat } from '../../lib/roof';
import { DEG2M, DEG2RAD } from './constants';
import { direSousChamp, lireSaisie, refusDeCote } from './obstacleSaisie';
import {
  anneauObstacle, degagementObstacle, formeObstacle, motifDegagementType, motifRayonObstacle, type ObstacleEtendu,
} from './types';

/** La marque d'une valeur tapée dans la fiche (les autres sources viennent d'un gabarit de société). */
export const SOURCE_SAISIE = 'saisi ici';
/** Plus grand dégagement saisissable (m). Aucune borne n'existait dans le code. */
export const DEGAGEMENT_MAX_M = 5;

const nombre = (v: number): string => v.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

/** D'où vient la valeur appliquée. */
export function sourceDegagement(o: ObstacleEtendu): string {
  if (o.degagementM != null) return o.sourceDegagement === SOURCE_SAISIE ? SOURCE_SAISIE : 'réglage de votre société';
  const motif = motifDegagementType(o.type); // null pour les types historiques (la société ne les règle pas)
  if (!motif) return 'valeur du type';
  return motif.startsWith('réglage') ? 'réglage de votre société' : 'recul de base';
}

/** La ligne de dimensions : la mesure, et sa note d'origine entre parenthèses (ACAL1441). */
export function phraseDegagement(obs: Obstacle): { mesure: string; note: string | null } {
  const o = obs as ObstacleEtendu;
  const mesure = `Dégagement autour : ${nombre(degagementObstacle(o))} m`;
  if (o.degagementM != null) {
    if (o.sourceDegagement === SOURCE_SAISIE) return { mesure, note: `(${SOURCE_SAISIE})` };
    return { mesure, note: `(gabarit de votre société — ${o.sourceDegagement ?? 'source non renseignée'})` };
  }
  const motif = motifDegagementType(o.type); // ACAL499 — type neuf : société ou recul de base.
  return { mesure, note: motif ? `(${motif})` : null };
}

/** L'obstacle après saisie : la valeur devient la sienne, un champ vidé rend celle du type. */
export function poserDegagement(o: Obstacle, v: number | null): Obstacle {
  const { degagementM: _d, sourceDegagement: _s, ...reste } = o as ObstacleEtendu;
  return (v == null ? reste : { ...reste, degagementM: v, sourceDegagement: SOURCE_SAISIE }) as Obstacle;
}

/** Le champ, créé sous la ligne des dimensions (aucune page à modifier). */
export function monterChampDegagement(panneau: HTMLElement | null, dims: HTMLElement | null): HTMLInputElement | null {
  if (!panneau || !dims) return null;
  const doc = panneau.ownerDocument;
  const existant = doc.getElementById('rp9-obs-degagement') as HTMLInputElement | null;
  if (existant) return existant;
  const libelle = doc.createElement('label');
  libelle.className = 'mt-3 block text-sm';
  libelle.textContent = 'Dégagement (m)';
  const champ = doc.createElement('input');
  champ.id = 'rp9-obs-degagement';
  champ.type = 'text';
  champ.inputMode = 'decimal';
  champ.className = 'rp9-input fig mt-1 h-11 w-full text-center';
  const source = doc.createElement('span');
  source.id = 'rp9-obs-degagement-source';
  source.className = 'mt-1 block text-xs';
  libelle.append(champ, source);
  (dims.parentElement === panneau ? dims : dims.parentElement ?? dims).after(libelle);
  return champ;
}

/** La saisie : appliquée (le calepinage se repave) ou refusée sous le champ ; vide = valeur du type. */
export function brancherDegagement(
  champ: HTMLInputElement | null,
  choisi: () => Obstacle | null,
  appliquer: (transforme: (o: Obstacle) => Obstacle) => void,
): void {
  champ?.addEventListener('change', () => {
    const o = choisi();
    if (!o) return;
    const vide = !champ.value.trim();
    const refus = vide ? null : refusDeCote(champ.value, 'Le dégagement', 0, DEGAGEMENT_MAX_M);
    direSousChamp(champ, refus && `${refus} La valeur précédente est gardée.`, o.id);
    if (refus) {
      champ.value = nombre(degagementObstacle(o as ObstacleEtendu));
      return;
    }
    const v = vide ? null : lireSaisie(champ.value);
    appliquer((courant) => poserDegagement(courant, v));
  });
}

/** Le champ reflète la valeur appliquée et dit d'où elle vient. */
export function peindreChampDegagement(champ: HTMLInputElement | null, obs: Obstacle): void {
  if (!champ) return;
  const o = obs as ObstacleEtendu;
  // Après une validation le champ a encore le focus : il dit quand même la valeur appliquée.
  champ.value = nombre(degagementObstacle(o));
  const source = champ.ownerDocument.getElementById('rp9-obs-degagement-source');
  if (source) source.textContent = sourceDegagement(o);
}

/** Le contour à `d` mètres de la forme réelle : coins arrondis (un panneau est refusé à moins de `d` du bord). */
export function contourDegagement(o: Obstacle): LngLat[] | null {
  const e = o as ObstacleEtendu;
  const d = degagementObstacle(e);
  if (!(d > 0)) return null;
  const kx = DEG2M * Math.max(1e-6, Math.cos(o.centerLat * DEG2RAD));
  const geo = ([x, y]: number[]): LngLat => [o.centerLng + x / kx, o.centerLat + y / DEG2M];
  const arc = (cx: number, cy: number, r: number, a0: number, balayage: number): number[][] => {
    const pas = Math.max(1, Math.ceil(Math.abs(balayage) / (Math.PI / 18)));
    return Array.from({ length: pas + 1 }, (_, i) => {
      const a = a0 + (balayage * i) / pas;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    });
  };
  if (formeObstacle(e) === 'cercle' && !motifRayonObstacle(e.rayonM)) {
    return arc(0, 0, (e.rayonM as number) + d, 0, 2 * Math.PI).map(geo);
  }
  let p = anneauObstacle(e).map(([lng, lat]) => [(lng - o.centerLng) * kx, (lat - o.centerLat) * DEG2M]);
  p = p.filter((a, i) => Math.hypot(a[0] - p[(i + 1) % p.length][0], a[1] - p[(i + 1) % p.length][1]) > 1e-6);
  if (p.length < 3) return null;
  const aire = p.reduce((s, a, i) => s + a[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * a[1], 0);
  if (aire < 0) p.reverse(); // sens direct : la normale extérieure est à droite de l'arête
  // Angle de la normale extérieure de chaque arête.
  const normales = p.map((a, i) => {
    const b = p[(i + 1) % p.length];
    return Math.atan2(a[0] - b[0], b[1] - a[1]);
  });
  const sortie: number[][] = [];
  p.forEach(([x, y], i) => {
    const avant = normales[(i + p.length - 1) % p.length];
    let tour = normales[i] - avant;
    while (tour <= -Math.PI) tour += 2 * Math.PI;
    while (tour > Math.PI) tour -= 2 * Math.PI;
    if (tour >= 0) sortie.push(...arc(x, y, d, avant, tour));
    else { // coin rentrant : les deux bords décalés se coupent
      const r = d / Math.cos(tour / 2);
      sortie.push([x + r * Math.cos(avant + tour / 2), y + r * Math.sin(avant + tour / 2)]);
    }
  });
  sortie.push(sortie[0]);
  return sortie.map(geo);
}

interface CarteDegagement {
  getSource(id: string): unknown;
  getLayer?(id: string): unknown;
  addSource?(id: string, source: unknown): void;
  addLayer?(couche: unknown, avant?: string): void;
  getLayoutProperty?(couche: string, nom: string): unknown;
}

export const COUCHE_DEGAGEMENT = 'rp9-obs-degagement';

/** Le pointillé de chaque obstacle. La couche est créée au premier dessin, une fois celles des obstacles là. */
export function peindreDegagements(map: CarteDegagement, obstacles: readonly Obstacle[]): void {
  if (!map.getSource(COUCHE_DEGAGEMENT)) {
    if (!map.addSource || !map.addLayer || !map.getSource('rp9-obs')) return;
    map.addSource(COUCHE_DEGAGEMENT, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    const visibilite = map.getLayer?.('rp9-obs-outline')
      ? map.getLayoutProperty?.('rp9-obs-outline', 'visibility') : undefined;
    map.addLayer({
      id: COUCHE_DEGAGEMENT,
      type: 'line',
      source: COUCHE_DEGAGEMENT,
      layout: visibilite ? { visibility: visibilite } : {},
      paint: { 'line-color': '#ff6b6b', 'line-width': 1.5, 'line-dasharray': [2, 2] },
    }, map.getLayer?.('rp9-obs-label') ? 'rp9-obs-label' : undefined);
  }
  (map.getSource(COUCHE_DEGAGEMENT) as { setData(d: unknown): void } | undefined)?.setData({
    type: 'FeatureCollection',
    features: obstacles.flatMap((o) => {
      const contour = contourDegagement(o);
      return contour ? [{ type: 'Feature', geometry: { type: 'LineString', coordinates: contour }, properties: { id: o.id } }] : [];
    }),
  });
}
