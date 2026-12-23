/**
 * Calques de la carte du constructeur, sortis de `obstaclesUi.ts` et `layoutEditor.ts` (fichiers au mur des
 * 2 000 lignes) : marqueurs d’environnement et cadre de sélection. Aucun état ici.
 */
import type * as maplibregl from 'maplibre-gl';

/** CALX105 — source et couches des objets d’environnement, créées défensivement ; `false` si la carte n’est pas prête. */
export function poserCalquesEnvironnement(map: maplibregl.Map, empty: unknown): boolean {
  if (typeof map.getSource !== 'function' || typeof map.addSource !== 'function') return false;
  try {
    // R72 D9 — la ligne d'une haie / d'un mur, sous les marqueurs (qui restent saisissables).
    if (!map.getSource('rp9-env-lignes')) map.addSource('rp9-env-lignes', { type: 'geojson', data: empty } as never);
    if (!map.getLayer?.('rp9-env-lignes')) {
      map.addLayer({
        id: 'rp9-env-lignes',
        type: 'line',
        source: 'rp9-env-lignes',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#84cc16', 'line-width': 5, 'line-opacity': 0.9 },
      } as never);
    }
    if (!map.getSource('rp9-env')) map.addSource('rp9-env', { type: 'geojson', data: empty } as never);
    if (!map.getLayer?.('rp9-env')) {
      map.addLayer({
        id: 'rp9-env',
        type: 'circle',
        source: 'rp9-env',
        paint: {
          'circle-radius': 7,
          // Vert pour un arbre, gris pour un bâtiment : deux objets qu'on ne doit pas
          // confondre à l'œil, et deux couleurs distinctes de celles des obstacles/zones.
          'circle-color': ['case', ['==', ['get', 'kind'], 'arbre'], '#22c55e', '#94a3b8'],
          'circle-stroke-width': 2,
          'circle-stroke-color': '#0f172a',
        },
      } as never);
    }
    return true;
  } catch {
    return false; // style pas prêt : le prochain appel retrouvera la carte
  }
}

/** PV31 — le <div> du rectangle de sélection (pixels écran), pas encore posé dans la page. */
export function creerCalqueCadre(): HTMLDivElement {
  const el = document.createElement('div');
  el.id = 'rp9-marquee';
  el.setAttribute('aria-hidden', 'true'); // pur retour visuel : le compte est annoncé en texte
  el.style.cssText = [
    'position:absolute',
    'pointer-events:none', // ne vole jamais un événement à la carte
    'z-index:6',
    'display:none',
    'border:2px dashed #e0b25c',
    'background:rgba(224,178,92,0.18)',
    'box-shadow:0 0 0 1px rgba(0,0,0,0.55)', // lisible aussi sur une photo satellite claire
  ].join(';');
  return el;
}

/** CALX116 — l’habillage du polygone du lasso. */
export function styliserLasso(poly: SVGPolygonElement): void {
  poly.setAttribute('fill', 'rgba(224,178,92,0.18)');
  poly.setAttribute('stroke', '#e0b25c');
  poly.setAttribute('stroke-width', '2');
  poly.setAttribute('stroke-dasharray', '4 3');
}
