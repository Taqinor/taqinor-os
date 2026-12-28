// F6 — cadrage de la caméra sur tous les pans (module neuf, sans test voisin).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { apiCamera, cadrageTourne, cadrerToit, sceneDessinee, sceneReprise, type CarteCadrable } from './cadrageToit';
import { DELAI_RESTAURATION_GL_MS, apresTaille, garderSurface, noterSceneDessinee, proteger, sonderMaison, veillerSurLaMaison, type VuePixels } from './repriseContexteGl';
import { NOM_DALLE, pointsDuToit } from './obstacle3d';
import { zoomToFitRing, type LngLat } from '../../lib/roof';
import { PITCH_VIEW } from './constants';
import * as THREE from 'three';
import { creerPoignees3d } from './poigneesSommets3d';
import { poserPresentation } from './presentationCarte';
import { avantToit, chapeauCheminee, creteDuSolPx, cretesDuSolPx, degradeDuToit, hauteurMurClient, jupePorteOmbre, marquerPoseEnPente, montrerPosesVues, nuanceDesMurs, ombreAuPied, retraitOmbreMurs, voisinDansLeDecor } from './jeuPresentation';
import { cibleFermetureToit, PART_FERMETURE_ATELIER, ZOOM_MAX_CARTE_ATELIER } from './vueFermetureToit'; // ACAL1422
import { margesCarte } from './zoneLibre'; // ACAL551 (reprise)

const R = 6378137;
const DEG2M = (Math.PI / 180) * R;
function rect(lng0: number, lat0: number, wEW: number, hNS: number): LngLat[] {
  const dLat = hNS / DEG2M;
  const dLng = wEW / (DEG2M * Math.cos((lat0 * Math.PI) / 180));
  return [[lng0, lat0], [lng0 + dLng, lat0], [lng0 + dLng, lat0 + dLat], [lng0, lat0 + dLat]];
}

function carte({ moving = false, W = 970, H = 790 } = {}) {
  const handlers: Record<string, Array<(e: { originalEvent?: unknown }) => void>> = {};
  const once: Record<string, Array<() => void>> = {};
  const map = {
    resize: vi.fn(),
    jumpTo: vi.fn(),
    easeTo: vi.fn(),
    isMoving: vi.fn(() => moving),
    once: vi.fn((t: string, fn: () => void) => { (once[t] ||= []).push(fn); }),
    on: vi.fn((t: string, fn: (e: { originalEvent?: unknown }) => void) => { (handlers[t] ||= []).push(fn); }),
    off: vi.fn(),
    getContainer: () => ({ clientWidth: W, clientHeight: H }),
  };
  const fire = (t: string, e: { originalEvent?: unknown } = {}) => {
    (handlers[t] || []).forEach((f) => f(e));
    const l = once[t] || [];
    once[t] = [];
    l.forEach((f) => f());
  };
  return { map: map as unknown as CarteCadrable & typeof map, fire };
}

const creerCarte = carte; // ACAL1422 — `carte` est masqué plus bas par la doublure de lecture de cibleFermetureToit
const toit = rect(-7.62, 33.59, 9, 6);
const sources = (anneaux: LngLat[][] = [toit], trace = false) => ({ anneaux: () => anneaux, azimut: () => 180, trace: () => trace });

// ACAL1839 — vue inclinée : la maison de 6 m ENTIÈRE (murs compris) tient dans la zone libre, avec de l'air — jamais un mur
// qui remplit l'écran ni une maison sous la carte de chiffres. Carte simulée : projection inclinée (pente, cap 45°).
function carteInclinee(W: number, H: number, pitch = 58) {
  const cam = { center: [-7.62, 33.59] as LngLat, zoom: 19, pitch, bearing: 45 };
  const s = () => (512 * 2 ** cam.zoom) / (2 * Math.PI * R * cos()); // px par mètre
  const b = (cam.bearing * Math.PI) / 180;
  const [cp, sp] = [Math.cos((pitch * Math.PI) / 180), Math.sin((pitch * Math.PI) / 180)];
  const cos = () => Math.cos((cam.center[1] * Math.PI) / 180);
  const D = 1.5 * H; // lot 90 (B59) — la perspective de MapLibre : l'œil à 1,5 × la hauteur de l'écran
  const voir = ([lng, lat]: LngLat, z: number) => {
    const dx = (lng - cam.center[0]) * DEG2M * cos();
    const dy = (lat - cam.center[1]) * DEG2M;
    const u = (dx * Math.cos(b) - dy * Math.sin(b)) * s();
    const v = (dx * Math.sin(b) + dy * Math.cos(b)) * s();
    const g = D / (D + v * sp - z * s() * cp);
    return { x: W / 2 + u * g, y: H / 2 - (v * cp + z * s() * sp) * g };
  };
  const map = {
    resize: vi.fn(), easeTo: vi.fn(), isMoving: () => false, once: vi.fn(), on: vi.fn(), off: vi.fn(),
    getContainer: () => ({ clientWidth: W, clientHeight: H }),
    getPitch: () => cam.pitch, getZoom: () => cam.zoom, getBearing: () => cam.bearing,
    jumpTo: vi.fn((o: { center?: LngLat; zoom?: number }) => { if (o.center) cam.center = o.center; if (o.zoom != null) cam.zoom = o.zoom; }),
    project: (ll: LngLat) => voir(ll, 0),
    unproject: ([x, y]: [number, number]) => {
      const k = (H / 2 - y) / D;
      const v = (k * D) / (cp - k * sp);
      const u = ((x - W / 2) * (D + v * sp)) / D;
      const dx = (u * Math.cos(b) + v * Math.sin(b)) / s();
      const dy = (-u * Math.sin(b) + v * Math.cos(b)) / s();
      return { lng: cam.center[0] + dx / (DEG2M * cos()), lat: cam.center[1] + dy / DEG2M };
    },
  };
  // Le volume projeté : sommets au sol et à la hauteur `h`, vus par la même caméra.
  const boite = (anneau: LngLat[], h: number) => {
    const pts = anneau.flatMap((p) => [voir(p, 0), voir(p, h)]);
    const xs = pts.map((p) => p.x); const ys = pts.map((p) => p.y);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  };
  return { map: map as unknown as CarteCadrable & typeof map, boite };
}

describe('ACAL1839 — cadrage du VOLUME en vue inclinée (vue client, atelier)', () => {
  const maison = rect(-7.62, 33.59, 12.4, 8.6);
  const avecHauteur = (h: number) => ({ ...sources([maison]), volume: () => maison.map(([lng, lat]) => [lng, lat, h] as const) });
  it('grand écran : la maison entière dans la zone libre (carte de chiffres à droite, barre en bas), centrée, avec de l’air', () => {
    const { map, boite } = carteInclinee(1440, 900);
    const marges = { haut: 94, gauche: 0, droite: 400, bas: 104 };
    expect(cadrerToit(map, avecHauteur(9.4), { zoomMax: 22, part: 0.62, cielPx: 190, margesPx: marges })).toBe(true);
    const v = boite(maison, 9.4);
    const libre = { x0: 0, x1: 1040, y0: 190, y1: 796 };
    expect(v.x0).toBeGreaterThan(libre.x0); expect(v.x1).toBeLessThan(libre.x1);
    expect(v.y0).toBeGreaterThan(libre.y0); expect(v.y1).toBeLessThan(libre.y1);
    const part = Math.max((v.x1 - v.x0) / (libre.x1 - libre.x0), (v.y1 - v.y0) / (libre.y1 - libre.y0));
    expect(part).toBeCloseTo(0.62, 1); // ni un mur qui remplit l'écran, ni une maison minuscule
    expect((v.x0 + v.x1) / 2).toBeCloseTo((libre.x0 + libre.x1) / 2, -1);
    expect((v.y0 + v.y1) / 2).toBeCloseTo((libre.y0 + libre.y1) / 2, -1);
  });
  it('téléphone : la maison tient au-dessus du corps (haut ~45 % de l’écran)', () => {
    const { map, boite } = carteInclinee(390, 844);
    cadrerToit(map, avecHauteur(9.4), { zoomMax: 22, part: 0.62, cielPx: 0, margesPx: { haut: 76, gauche: 0, droite: 0, bas: 459 } });
    const v = boite(maison, 9.4);
    expect(v.y0).toBeGreaterThan(76); expect(v.y1).toBeLessThan(385);
    expect(v.x0).toBeGreaterThan(0); expect(v.x1).toBeLessThan(390);
  });
  it('lot 69 — téléphone en portrait (390 × 844, part demandée 0,8) : la maison remplit la bande libre (au moins 45 % de la largeur), entière', () => {
    const { map, boite } = carteInclinee(390, 844);
    cadrerToit(map, avecHauteur(9.4), { zoomMax: 22, part: 0.8, cielPx: 0, margesPx: { haut: 76, gauche: 0, droite: 0, bas: 459 } });
    const v = boite(maison, 9.4);
    expect(v.y0).toBeGreaterThan(76); expect(v.y1).toBeLessThan(385);
    expect(v.x0).toBeGreaterThan(0); expect(v.x1).toBeLessThan(390);
    expect((v.x1 - v.x0) / 390).toBeGreaterThanOrEqual(0.45);
    expect(v.y1 - v.y0).toBeGreaterThan(0.8 * (385 - 76)); // plus que la part 0,8 d'avant sur écran étroit
  });
  it('ACAL1314 — ce qui limite la largeur à 390 px : la HAUTEUR de la zone libre (calcul), et 45 % est atteint avec les marges mesurées sur la capture', () => {
    // Marges de la capture : sous la pastille + l'indice (haut 112), sur les cartes soleil et chiffres (bas 496) : zone libre de 236 px.
    const marges = { haut: 112, gauche: 0, droite: 0, bas: 496 };
    const H = 844 - marges.haut - marges.bas;
    expect(H).toBe(236);
    const cas = [
      { nom: 'maison étroite et haute (12,4 × 8,6, murs 9,4 m)', anneau: maison, h: 9.4 },
      { nom: 'maison basse (12,4 × 8,6, murs 5,5 m)', anneau: maison, h: 5.5 },
      { nom: 'maison carrée (8 × 8, murs 6 m)', anneau: rect(-7.62, 33.59, 8, 8), h: 6 },
    ];
    for (const c of cas) {
      const { map, boite } = carteInclinee(390, 844);
      const src = { ...sources([c.anneau]), volume: () => c.anneau.map(([lng, lat]) => [lng, lat, c.h] as const) };
      cadrerToit(map, src, { zoomMax: 22, part: 0.8, cielPx: 0, margesPx: marges });
      const v = boite(c.anneau, c.h);
      const largeur = (v.x1 - v.x0) / 390;
      const hauteur = (v.y1 - v.y0) / H;
      // Dans la zone libre, jamais sous les cartes ni sous la pastille, jamais hors de l'écran.
      expect(v.y0, c.nom).toBeGreaterThanOrEqual(marges.haut - 1); expect(v.y1, c.nom).toBeLessThanOrEqual(844 - marges.bas + 1);
      expect(v.x0, c.nom).toBeGreaterThanOrEqual(0); expect(v.x1, c.nom).toBeLessThanOrEqual(390);
      // C'est la hauteur de la zone qui borne : la maison en occupe 92 % (part téléphone), pas la largeur de l'écran.
      expect(hauteur, c.nom).toBeCloseTo(0.92, 1);
      // Largeur = 0,92 · H / (r · 390), r = hauteur / largeur projetées de la maison : 45 % exige r ≤ 0,92 · H / (0,45 · 390).
      const r = (v.y1 - v.y0) / (v.x1 - v.x0);
      expect(largeur, c.nom).toBeCloseTo((0.92 * H) / (r * 390), 1);
      expect(largeur, c.nom).toBeGreaterThanOrEqual(0.45);
    }
    // Limite géométrique : avec 236 px de zone libre, une maison projetée plus haute que 1,24 × sa largeur ne PEUT pas atteindre 45 %.
    expect((0.92 * H) / (0.45 * 390)).toBeCloseTo(1.24, 2);
  });
  // Lot 90 (B59) — les formes rejouées à l'écran : petite maison (débordait des deux côtés), toit à deux pans, bâtiment long,
  // toit à 8 km du repère du lead avec un obstacle resté à l'ancienne adresse (zoom 10,7 : plus aucune maison visible).
  const M = 1 / DEG2M;
  const obstacleAilleurs = [-7.62, 33.59 - 8000 * M, 7] as const;
  it.each<[string, LngLat[][], number, (readonly [number, number, number])[]]>([
    ['petite maison basse', [rect(-7.62, 33.59, 7, 6)], 3.5, []],
    ['maison haute', [rect(-7.62, 33.59, 12.4, 8.6)], 9.4, []],
    ['toit à deux pans, deux corps', [rect(-7.62, 33.59, 10, 8), rect(-7.62 + 14 * M / 0.833, 33.59, 10, 8)], 6, []],
    ['maison carrée tournée de 45°, murs hauts', [[[0, 0], [7, 7], [0, 14], [-7, 7]].map(([x, y]) => [-7.62 + (x * M) / 0.833, 33.59 + y * M] as LngLat)], 9.4, []],
    ['bâtiment long', [rect(-7.62, 33.59, 40, 9)], 6, []],
    ['toit loin du repère, obstacle resté ailleurs', [rect(-7.62, 33.59, 12, 9)], 6, [obstacleAilleurs]],
  ])('B23 / B59 — vue client au téléphone (`largeurMin`), %s : 80 à 95 %% de la largeur, jamais de débordement', (_nom, pans, h, ailleurs) => {
    // La carte plein écran ; celle qui s'arrête à la feuille ; puis (B76, dossier simulé : la feuille monte à 361 px) plus basse que large.
    for (const [H, bas] of [[844, 496], [450, 26], [387, 26]]) {
    const { map, boite } = carteInclinee(390, H);
    const src = { ...sources(pans), volume: () => [...pans.flat().map(([lng, lat]) => [lng, lat, h] as const), ...ailleurs] };
    cadrerToit(map, src, { zoomMax: 22, part: 0.8, cielPx: 0, largeurMin: 0.82, largeurMax: 0.84, margesPx: { haut: 112, gauche: 0, droite: 0, bas } });
    const v = boite(pans.flat(), h);
    expect((v.x1 - v.x0) / 390).toBeGreaterThanOrEqual(0.8);
    expect((v.x1 - v.x0) / 390).toBeLessThanOrEqual(0.95);
    expect(v.x0).toBeGreaterThan(0); expect(v.x1).toBeLessThan(390);
    expect(v.y0).toBeGreaterThanOrEqual(112); // le faîtage n'est pas sous la pastille
    }
  });
  it('L93 (ACAL1314) — au téléphone, une maison à murs hauts garde son pied au-dessus de la feuille : la largeur cède de 84 à 82 %', () => {
    const pieds = [0.84, 0.82].map((largeurMin) => {
      const { map, boite } = carteInclinee(390, 450);
      const pan = rect(-7.62, 33.59, 12.4, 8.6);
      cadrerToit(map, { ...sources([pan]), volume: () => pan.map(([lng, lat]) => [lng, lat, 7] as const) },
        { zoomMax: 22, part: 0.8, cielPx: 0, largeurMin, largeurMax: 0.84, margesPx: { haut: 112, gauche: 0, droite: 0, bas: 26 } });
      const v = boite(pan, 7);
      expect((v.x1 - v.x0) / 390).toBeGreaterThanOrEqual(0.8);
      return v.y1;
    });
    expect(pieds[1]).toBeLessThan(pieds[0]);
  });
  it('L94 (ACAL1314) — tournée au doigt, la maison se montre ENTIÈRE : son pied ne passe plus sous la feuille', () => {
    const pan = rect(-7.62, 33.59, 10, 8.6);
    const src = { ...sources([pan]), volume: () => pan.map(([lng, lat]) => [lng, lat, 7] as const) };
    const pied = (largeurMin: number) => {
      const { map, boite } = carteInclinee(390, 450);
      cadrerToit(map, src, { zoomMax: 22, part: 0.8, cielPx: 0, largeurMin, largeurMax: 0.84, margesPx: { haut: 112, gauche: 0, droite: 0, bas: 60 } });
      return boite(pan, 7).y1;
    };
    expect(pied(0.82)).toBeGreaterThan(390); // la largeur tenue à l'ouverture
    expect(cadrageTourne({ largeurMin: 0.82, largeurMax: 0.84 })).toMatchObject({ largeurMin: 0, largeurMax: 0.84 });
    expect(pied(0)).toBeLessThanOrEqual(390);
  });
  it.each([[1440, 900, 400, 0.66], [390, 450, 0, 0.84]])('L93 (ACAL1838) — `largeurMax` : un bâtiment long à %i × %i ne dépasse pas sa part de la largeur libre', (l, h, droite, max) => {
    const { map, boite } = carteInclinee(l, h);
    const pan = rect(-7.62, 33.59, 40, 9);
    cadrerToit(map, { ...sources([pan]), volume: () => pan.map(([lng, lat]) => [lng, lat, 6] as const) },
      { zoomMax: 22, part: 0.9, cielPx: droite ? 110 : 0, largeurMax: max, margesPx: { haut: 100, gauche: 0, droite, bas: 104 } });
    const v = boite(pan, 6);
    expect((v.x1 - v.x0) / (l - droite)).toBeLessThanOrEqual(max + 0.005);
    expect((v.x1 - v.x0) / (l - droite)).toBeGreaterThanOrEqual(max - 0.05);
  });
  it('lot 69 — bureau inchangé : la part reste plafonnée à 0,8', () => {
    const { map, boite } = carteInclinee(1440, 900);
    cadrerToit(map, avecHauteur(9.4), { zoomMax: 22, part: 0.95, cielPx: 0, margesPx: { haut: 0, gauche: 0, droite: 0, bas: 0 } });
    const v = boite(maison, 9.4);
    expect(Math.max((v.x1 - v.x0) / 1440, (v.y1 - v.y0) / 900)).toBeLessThanOrEqual(0.801);
  });
  it('changer de vue (Plan → 3D) recadre avec le dernier cadrage de l’hôte ; sans cadrage demandé, la vue seule', () => {
    const { map } = carte();
    const api = apiCamera(map, sources(), true);
    api.appliquerVue('trois-quarts');
    expect(map.jumpTo).toHaveBeenCalledTimes(1); // la vue seule (site public : aucun cadrage demandé)
    api.cadrerToit({ zoomMax: 22 });
    api.appliquerVue('trois-quarts');
    expect(map.jumpTo).toHaveBeenCalledTimes(4); // cadrage, vue, puis le même cadrage
    expect(map.jumpTo.mock.calls[3][0].zoom).toBeCloseTo(map.jumpTo.mock.calls[1][0].zoom, 9);
  });
  // Rejeu 52 (390 × 664, retour de « Montrer au client ») — « Invalid LngLat object: (NaN, NaN) ».
  const fini = (o: { center?: LngLat; zoom?: number }) => (o.center == null || o.center.every(Number.isFinite)) && (o.zoom == null || Number.isFinite(o.zoom));
  it('rejeu 52 — marges mesurées sur une carte plus haute (zone libre négative une fois bornées) : jamais un zoom ni un centre non fini', () => {
    const { map } = carteInclinee(390, 400);
    // 250 et 280 px, bornées chacune à 60 % de 400 (240) : la zone libre irait de 240 à 160 px.
    expect(cadrerToit(map, avecHauteur(6), { zoomMax: 22, margesPx: { haut: 250, gauche: 0, droite: 0, bas: 280 } })).toBe(true);
    expect(map.jumpTo.mock.calls.length).toBeGreaterThan(1); // la pose du contour, puis le volume
    for (const [o] of map.jumpTo.mock.calls) expect(fini(o)).toBe(true);
  });
  it('rejeu 52 — un sommet non fini : le cadrage du contour est gardé, rien de non fini n’est posé', () => {
    const { map } = carteInclinee(390, 844);
    const src = { ...sources([maison]), volume: () => maison.map(([lng, lat]) => [lng, lat, NaN] as const) };
    expect(cadrerToit(map, src, { zoomMax: 22, margesPx: { haut: 76, gauche: 0, droite: 0, bas: 459 } })).toBe(true);
    for (const [o] of map.jumpTo.mock.calls) expect(fini(o)).toBe(true);
    const appels = map.jumpTo.mock.calls;
    expect(appels[appels.length - 1][0].center).toEqual(appels[0][0].center); // la dernière pose est celle du contour
  });
  it('sans hauteur de scène (site public) ou vue de dessus : le cadrage du contour d’avant', () => {
    const { map } = carteInclinee(1440, 900);
    cadrerToit(map, sources([maison]), { zoomMax: 22 });
    expect(map.jumpTo).toHaveBeenCalledTimes(1);
    const dessus = carteInclinee(1440, 900, 0);
    cadrerToit(dessus.map, avecHauteur(9.4), { zoomMax: 22 });
    expect(dessus.map.jumpTo).toHaveBeenCalledTimes(1);
  });
});

describe('cadrerToit — le toit remplit la carte (F6)', () => {
  it('pose centre + zoom SANS animation, pente et cap non fournis (vue courante gardée)', () => {
    const { map } = carte();
    expect(cadrerToit(map, sources(), { zoomMax: 22 })).toBe(true);
    expect(map.easeTo).not.toHaveBeenCalled();
    const cible = map.jumpTo.mock.calls[0][0];
    expect(Object.keys(cible).sort()).toEqual(['center', 'zoom']);
    // 9 m occupent 42 % de 790 px ≈ 332 px : zoom ≈ 21,2 (bien au-delà du plafond 19 du site public).
    expect(cible.zoom).toBeGreaterThan(20.9);
    expect(cible.zoom).toBeLessThan(21.5);
  });
  it('sans zoomMax : le plafond d’aujourd’hui (19) est gardé', () => {
    const { map } = carte();
    cadrerToit(map, sources());
    expect(map.jumpTo.mock.calls[0][0].zoom).toBe(19);
  });
  it('tous les pans : la boîte englobe les deux toits', () => {
    const { map } = carte();
    const autre = rect(-7.6195, 33.59, 9, 6);
    cadrerToit(map, sources([toit, autre]), { zoomMax: 22 });
    const seul = carte();
    cadrerToit(seul.map, sources(), { zoomMax: 22 });
    expect(map.jumpTo.mock.calls[0][0].zoom).toBeLessThan(seul.map.jumpTo.mock.calls[0][0].zoom);
  });
  it('rien pendant un tracé, rien sans pan', () => {
    const a = carte();
    expect(cadrerToit(a.map, sources([toit], true))).toBe(false);
    expect(cadrerToit(a.map, sources([[], [[0, 0]]]))).toBe(false);
    expect(a.map.jumpTo).not.toHaveBeenCalled();
  });
  it('caméra en mouvement (atterrissage du boot) : attend la fin, puis cadre', () => {
    const { map, fire } = carte({ moving: true });
    cadrerToit(map, sources(), { zoomMax: 22 });
    expect(map.jumpTo).not.toHaveBeenCalled();
    fire('moveend');
    expect(map.jumpTo).toHaveBeenCalledTimes(1);
  });
  it('re-posé au prochain idle, SAUF si l’utilisateur a touché la carte', () => {
    const a = carte();
    cadrerToit(a.map, sources(), { zoomMax: 22 });
    a.fire('idle');
    expect(a.map.jumpTo).toHaveBeenCalledTimes(2);
    const b = carte();
    cadrerToit(b.map, sources(), { zoomMax: 22 });
    b.fire('movestart', { originalEvent: {} });
    b.fire('idle');
    expect(b.map.jumpTo).toHaveBeenCalledTimes(1);
  });
  it('H1 — basPx (tiroir de la tablette) : cadré dans la partie VISIBLE, centre de carte plus au sud, zoom sur la hauteur visible', () => {
    const plein = carte();
    cadrerToit(plein.map, sources(), { zoomMax: 22 });
    const tiroir = carte();
    cadrerToit(tiroir.map, sources(), { zoomMax: 22, basPx: 280 });
    const a = plein.map.jumpTo.mock.calls[0][0];
    const b = tiroir.map.jumpTo.mock.calls[0][0];
    expect(b.zoom).toBeLessThan(a.zoom); // 510 px visibles au lieu de 790
    expect(b.center[0]).toBeCloseTo(a.center[0], 9);
    // 140 px (la moitié du tiroir) à ce zoom, en mètres, vers le sud.
    const mpp = (2 * Math.PI * R * Math.cos((b.center[1] * Math.PI) / 180)) / (512 * 2 ** b.zoom);
    expect((a.center[1] - b.center[1]) * DEG2M).toBeCloseTo(140 * mpp, 1);
  });
  it('margesPx (coque v2 : rail 108, inspecteur 416, barre 88) : toit au centre de la zone LIBRE ; sans marges, inchangé', () => {
    const plein = carte();
    cadrerToit(plein.map, sources(), { zoomMax: 22 });
    const libre = carte();
    cadrerToit(libre.map, sources(), { zoomMax: 22, basPx: 0, margesPx: { haut: 88, gauche: 108, droite: 416, bas: 0 } });
    const a = plein.map.jumpTo.mock.calls[0][0];
    const b = libre.map.jumpTo.mock.calls[0][0];
    // Zoom sur la zone libre : 446 × 702 px (plus petite dimension 446 au lieu de 790) ⇒ log2(790 / 446) cran de moins ;
    // ACAL2068 — avec des marges (atelier) la part est celle de l'atelier (0,72) au lieu de 0,42 ⇒ log2(0,72 / 0,42) de plus.
    expect(a.zoom - b.zoom).toBeCloseTo(Math.log2(790 / 446) - Math.log2(0.72 / 0.42), 6);
    const mpp = (2 * Math.PI * R * Math.cos((toit[0][1] * Math.PI) / 180)) / (512 * 2 ** b.zoom);
    // Le centre de la zone libre est 154 px à GAUCHE et 44 px plus BAS que celui de la carte : la caméra se pose 154 px à
    // l'est et 44 px au nord du toit, pour que le toit tombe au milieu de la zone libre.
    expect((b.center[0] - a.center[0]) * DEG2M * Math.cos((toit[0][1] * Math.PI) / 180)).toBeCloseTo(154 * mpp, 1);
    expect((b.center[1] - a.center[1]) * DEG2M).toBeCloseTo(44 * mpp, 1);
  });
  // ACAL2068 (rejeu du lot 41, capture C3 « ouverture », 1 440 × 900, vue PLAN) — à l'ouverture l'atelier cadre par
  // `cadrageZoneLibre.js::cadrerDansZoneLibre` : marges mesurées (bandeau 72, rail 92, panneau 400, barre 84), zoomMax 24,
  // AUCUNE `part`. La vue est de dessus (pente 0) : `cadrerVolume` n'est pas appelé, c'est `cadrageAnneaux` qui pose le
  // zoom, avec sa part par défaut (0,42, celle du site public) × la plus petite dimension de la zone libre (900 − 72 − 84
  // = 744 px) : 0,42 × 744 = 312,5 px pour les 9 m, soit les 313 px mesurés à l'écran, 30 % des 1 040 px à gauche du panneau.
  it('ACAL2068 — ouverture en vue Plan, panneau d’étape ouvert : un toit de 9 × 7 m remplit au moins 40 % de la largeur à gauche du panneau, entier dans la zone libre', () => {
    const [W, H] = [1440, 900];
    const marges = { haut: 72, gauche: 92, droite: 400, bas: 84 };
    for (const lat of [33.59, 31.63, 45]) {
      const toit97 = rect(-7.62, lat, 9, 7);
      const { map } = carte({ W, H });
      cadrerToit(map, sources([toit97]), { zoomMax: ZOOM_MAX_CARTE_ATELIER, basPx: marges.bas, margesPx: marges });
      const { center, zoom } = map.jumpTo.mock.calls[0][0];
      const cos = Math.cos((center[1] * Math.PI) / 180);
      const mpp = (2 * Math.PI * R * cos) / (512 * 2 ** zoom);
      const [largeur, hauteur] = [9 / mpp, 7 / mpp];
      const x = W / 2 + (((toit97[0][0] + toit97[1][0]) / 2 - center[0]) * DEG2M * cos) / mpp;
      const y = H / 2 - (((toit97[0][1] + toit97[2][1]) / 2 - center[1]) * DEG2M) / mpp;
      const gaucheDuPanneau = W - marges.droite; // 1 040 px
      expect(largeur / gaucheDuPanneau, `fraction de largeur à ${lat}° N : ${(largeur / gaucheDuPanneau).toFixed(3)}`).toBeGreaterThanOrEqual(0.4);
      expect(x - largeur / 2).toBeGreaterThanOrEqual(marges.gauche);
      expect(x + largeur / 2).toBeLessThanOrEqual(gaucheDuPanneau); // jamais sous le panneau
      expect(y - hauteur / 2).toBeGreaterThanOrEqual(marges.haut);
      expect(y + hauteur / 2).toBeLessThanOrEqual(H - marges.bas);
    }
  });
  it('apiCamera expose appliquerVue (inchangée) et cadrerToit', () => {
    const { map } = carte();
    const api = apiCamera(map, sources(), true);
    api.appliquerVue('dessus');
    expect(map.jumpTo).toHaveBeenCalledWith({ pitch: 0, bearing: 0 });
    expect(api.cadrerToit({ zoomMax: 22 })).toBe(true);
  });
});

// H6 — mode présentation (vue client) : tout marqueur d'édition se tait, un doigt fait tourner la maison.
function cartePresentable() {
  const vis: Record<string, string | undefined> = { 'rp9-pts': undefined, 'rp9-line': undefined, 'rp9-ref-contour-line': 'none', 'rp9-obs': undefined, satellite: undefined };
  const ev: Record<string, Array<() => void>> = {};
  const dom: Record<string, (e: Partial<PointerEvent>) => void> = {};
  let cap = 10;
  const map = {
    ...carte().map,
    getLayer: (id: string) => (id in vis ? {} : undefined),
    getLayoutProperty: (id: string) => vis[id],
    setLayoutProperty: vi.fn((id: string, _n: string, v: string) => { vis[id] = v; }),
    triggerRepaint: vi.fn(),
    on: vi.fn((t: string, f: () => void) => { (ev[t] ||= []).push(f); }),
    off: vi.fn((t: string, f: () => void) => { ev[t] = (ev[t] || []).filter((g) => g !== f); }),
    getBearing: () => cap,
    setBearing: (c: number) => { cap = c; },
    dragPan: { enable: vi.fn(), disable: vi.fn() },
    getCanvasContainer: () => ({
      addEventListener: (t: string, f: (e: Partial<PointerEvent>) => void) => { dom[t] = f; },
      removeEventListener: (t: string) => { delete dom[t]; },
    }),
  };
  return { map: map as unknown as CarteCadrable & typeof map, vis, ev, dom, cap: () => cap };
}

describe('cibleFermetureToit — la caméra après « Terminer le tracé » (ACAL1422)', () => {
  const anneau = rect(-7.62, 33.59, 9, 7);
  const carte = { getZoom: () => 21, getPitch: () => 0, getContainer: () => ({ clientWidth: 970, clientHeight: 790 }) };
  const entree = { anneau, centre: [-7.6199, 33.5900] as LngLat, carte };

  it('option ERP : le zoom cible dépasse 19 pour un toit de 9 × 7 m et la vue reste Plan', () => {
    const cible = cibleFermetureToit({ ...entree, erp: true });
    expect(cible.zoom).toBeGreaterThan(20.5); // 9 m ≈ 42 % de 790 px
    expect(cible.zoom).toBeLessThanOrEqual(ZOOM_MAX_CARTE_ATELIER);
    expect(cible.pitch).toBe(0); // Plan reste Plan
  });

  it('option ERP + zones couvertes : le panneau de droite et le rail sont retranchés, le toit est cadré et centré dans la zone libre', () => {
    const marges = { haut: 88, gauche: 108, droite: 416, bas: 0 };
    const pleine = cibleFermetureToit({ ...entree, erp: true });
    const libre = cibleFermetureToit({ ...entree, erp: true, margesPx: marges });
    // La zone libre (446 × 702 px) est plus étroite que la carte (970 × 790) : le toit se cadre à un zoom plus faible…
    expect(libre.zoom).toBeLessThan(pleine.zoom - 0.5);
    // … et tient dans la zone libre : 9 m = PART_FERMETURE_ATELIER de ses 446 px (cote la plus courte), jamais sous le panneau.
    const [minLng, minLat, maxLng, maxLat] = [Math.min(...anneau.map((p) => p[0])), Math.min(...anneau.map((p) => p[1])), Math.max(...anneau.map((p) => p[0])), Math.max(...anneau.map((p) => p[1]))];
    const mParPx = (2 * Math.PI * 6378137 * Math.cos((libre.center[1] * Math.PI) / 180)) / (512 * 2 ** libre.zoom);
    const largeurPx = ((maxLng - minLng) * (Math.PI / 180) * 6378137 * Math.cos((libre.center[1] * Math.PI) / 180)) / mParPx;
    expect(largeurPx).toBeLessThanOrEqual(PART_FERMETURE_ATELIER * 446 + 1);
    expect(largeurPx).toBeGreaterThan((PART_FERMETURE_ATELIER - 0.02) * 446);
    // Le centre de la zone libre est 154 px à gauche de celui de la carte : la caméra se pose à l'EST du toit.
    expect(libre.center[0]).toBeGreaterThan((minLng + maxLng) / 2);
    expect(libre.center[1]).toBeGreaterThan((minLat + maxLat) / 2 - 1e-9); // 88 px couverts en haut : la caméra vise un peu au nord
    expect(libre.pitch).toBe(0);
  });

  it('option ERP sans zone couverte (ou marges nulles) : cadrage de toute la carte, comme avant', () => {
    const avant = cibleFermetureToit({ ...entree, erp: true });
    expect(cibleFermetureToit({ ...entree, erp: true, margesPx: { haut: 0, gauche: 0, droite: 0, bas: 0 } })).toEqual(avant);
  });

  // ACAL1422 (R73) — le double-clic sur le contour et « Terminer le tracé » ne partagent qu'UN chemin de fin de tracé ; la
  // caméra ne dépend pas d'une animation que le geste suivant peut couper : elle est POSÉE (jumpTo) dans la zone libre.
  describe('cadrerALaFermeture — le même recadrage pour le double-clic et le bouton', () => {
    const marges = { haut: 88, gauche: 108, droite: 416, bas: 0 };

    it('reprend les marges du dernier cadrage de l’hôte : le toit au centre de la zone LIBRE, hors du panneau de droite, plus grand qu’à l’étape', () => {
      const { map } = creerCarte();
      const api = apiCamera(map as never, sources(), true);
      api.cadrerToit({ zoomMax: 22, basPx: 0, margesPx: marges });
      const hote = map.jumpTo.mock.calls[0][0];
      map.jumpTo.mockClear();
      expect(api.margesZoneLibre()).toEqual(marges); // le repli de la fermeture et la bulle du glissé lisent ces marges
      expect(margesCarte(map)).toEqual(marges); // ACAL551 (reprise) — retenues pour la carte : la bulle du glissé les lit
      expect(api.cadrerALaFermeture()).toBe(true);
      expect(map.jumpTo).toHaveBeenCalledTimes(1);
      const pose = map.jumpTo.mock.calls[0][0];
      expect(pose.zoom).toBeGreaterThan(hote.zoom); // PART_FERMETURE_ATELIER de la zone libre au lieu de 42 %
      // Le centre de la zone libre est 154 px à gauche de celui de la carte : la caméra se pose à l'EST du toit.
      const centreToit = toit.reduce((s, p) => s + p[0], 0) / toit.length;
      expect(pose.center[0]).toBeGreaterThan(centreToit);
    });

    // ACAL1422 (reprise 2) — le chemin RÉEL de l'écran à l'étape Toit, 1440 × 900 : l'hôte (`cadrageZoneLibre.js::
    // cadrerDansZoneLibre`) cadre l'étape avec les marges qu'il MESURE, puis `go3DView` appelle `cadrerALaFermeture`.
    // Marges lues dans le CSS de la coque (bureau ≥ 1 280 px, `56-coque-responsive.css:25-32`) : bandeau 88 (16 + 56 + 16),
    // rail 108 (16 + 76 + 16), panneau 416 (16 + 384 + 16), et la barre d'outils posée SUR la carte, comptée dans `bas` par
    // `cadrageZoneLibre.js:28` : 56 de haut à `bottom: 28px` (`56-coque-responsive.css:107`, qui l'emporte sur les 20 px de
    // `51-etape-toit.css:361`) = 84. Zone libre : 916 × 728 px.
    const [W, H] = [1440, 900];
    const reelles = { haut: 88, gauche: 108, droite: 416, bas: 84 };
    /** Le toit (boîte écran) après `cadrerALaFermeture`, pour une carte W × H et les marges `m` déjà cadrées par l'hôte. */
    const apresFermeture = (anneau: LngLat[], m: typeof reelles) => {
      const { map } = creerCarte({ W, H });
      const api = apiCamera(map as never, sources([anneau]), true);
      api.cadrerToit({ zoomMax: 22, basPx: m.bas, margesPx: m });
      map.jumpTo.mockClear();
      expect(api.cadrerALaFermeture()).toBe(true);
      const pose = map.jumpTo.mock.calls[0][0] as { center: LngLat; zoom: number };
      const cos = Math.cos((pose.center[1] * Math.PI) / 180);
      const mParPx = (2 * Math.PI * R * cos) / (512 * 2 ** pose.zoom);
      const pts = anneau.map(([lng, lat]) => [W / 2 + ((lng - pose.center[0]) * DEG2M * cos) / mParPx, H / 2 - ((lat - pose.center[1]) * DEG2M) / mParPx]);
      const [x0, x1] = [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0]))];
      const [y0, y1] = [Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))];
      return { zoom: pose.zoom, x0, x1, y0, y1, libre: { x0: m.gauche, y0: m.haut, x1: W - m.droite, y1: H - m.bas } };
    };

    it('écran 1440 × 900, marges réelles de l’étape Toit (88 / 108 / 416 / 84) : un toit de 9 × 7 m occupe ≥ 40 % de la carte, entier et centré dans la zone libre', () => {
      const t = apresFermeture(rect(-7.62, 33.59, 9, 7), reelles);
      expect((t.x1 - t.x0) / W).toBeGreaterThanOrEqual(0.4); // 579 px des 576 requis (plafond de zoom 22 de MapLibre)
      expect(t.x0).toBeGreaterThanOrEqual(t.libre.x0);
      expect(t.x1).toBeLessThanOrEqual(t.libre.x1);
      expect(t.y0).toBeGreaterThanOrEqual(t.libre.y0);
      expect(t.y1).toBeLessThanOrEqual(t.libre.y1);
      expect((t.x0 + t.x1) / 2).toBeCloseTo((t.libre.x0 + t.libre.x1) / 2, 0);
      expect((t.y0 + t.y1) / 2).toBeCloseTo((t.libre.y0 + t.libre.y1) / 2, 0);
    });

    // Les boîtes que l'hôte mesure n'incluent pas l'écart de 16 px des variables CSS : bandeau 72, rail 92, panneau 400 ; et la
    // barre d'outils lue à 76 (20 + 56, `51-etape-toit.css:361`) si la règle de 28 px ne s'appliquait pas.
    it('marges mesurées sans l’écart de 16 px (72 / 92 / 400 / 84 ou 76) : le seuil de 40 % tient aussi, toit dans la zone libre', () => {
      for (const bas of [84, 76]) {
        const t = apresFermeture(rect(-7.62, 33.59, 9, 7), { haut: 72, gauche: 92, droite: 400, bas });
        expect((t.x1 - t.x0) / W, `bas ${bas}`).toBeGreaterThanOrEqual(0.4);
        expect(t.x0).toBeGreaterThanOrEqual(t.libre.x0);
        expect(t.x1).toBeLessThanOrEqual(t.libre.x1);
        expect(t.y0).toBeGreaterThanOrEqual(t.libre.y0);
        expect(t.y1).toBeLessThanOrEqual(t.libre.y1);
      }
    });

    it('le toit reste ENTIÈREMENT dans la zone libre, marges comprises : grand toit 20 × 12 m, toits très allongés, toit étroit', () => {
      const jeux = [reelles, { haut: 72, gauche: 92, droite: 400, bas: 84 }];
      const cas: Array<[string, number, number]> = [['20 × 12', 20, 12], ['40 × 4 (allongé en largeur)', 40, 4], ['4 × 40 (allongé en hauteur)', 4, 40], ['60 × 8', 60, 8], ['9 × 7', 9, 7]];
      for (const [nom, w, h] of cas) {
        for (const m of jeux) {
          const t = apresFermeture(rect(-7.62, 33.59, w, h), m);
          const ctx = `toit ${nom} m, marges ${m.haut}/${m.gauche}/${m.droite}/${m.bas}`;
          expect(t.x0, ctx).toBeGreaterThanOrEqual(t.libre.x0 - 0.5);
          expect(t.x1, ctx).toBeLessThanOrEqual(t.libre.x1 + 0.5);
          expect(t.y0, ctx).toBeGreaterThanOrEqual(t.libre.y0 - 0.5);
          expect(t.y1, ctx).toBeLessThanOrEqual(t.libre.y1 + 0.5);
          // ACAL2068 — chaque axe du toit prend au plus PART_FERMETURE_ATELIER de SON axe de la zone libre, pas davantage.
          expect(t.x1 - t.x0, ctx).toBeLessThanOrEqual(PART_FERMETURE_ATELIER * (W - m.gauche - m.droite) + 1);
          expect(t.y1 - t.y0, ctx).toBeLessThanOrEqual(PART_FERMETURE_ATELIER * (H - m.haut - m.bas) + 1);
        }
      }
    });

    // ACAL1422 — le plafond de zoom 22 n'est que la valeur par défaut de MapLibre : l'atelier relève celui de la carte
    // (`ZOOM_MAX_CARTE_ATELIER`), donc la clause « ≥ 40 % de la largeur de la carte » tient à toute latitude marocaine, pour un
    // toit de 9 m comme pour un toit de 5 m. L'hôte (`cadrageZoneLibre.js`) passe encore `zoomMax: 22` à `cadrerToit` : la
    // fermeture ne doit pas en hériter (le test le rejoue, `apresFermeture` appelle `cadrerToit({ zoomMax: 22 })`).
    it('≥ 40 % de la carte à Tanger, Casablanca, Marrakech, Agadir et Dakhla, toit de 9 m comme toit de 5 m, entier dans la zone libre', () => {
      const villes: Array<[string, number, number]> = [['Tanger', -5.81, 35.77], ['Casablanca', -7.62, 33.59], ['Marrakech', -8.0, 31.63], ['Agadir', -9.6, 30.42], ['Dakhla', -15.93, 23.68], ['30° N', -8.0, 30.0], ['34° N', -6.8, 34.0]];
      for (const [ville, lng, lat] of villes) {
        for (const [w, h] of [[9, 7], [5, 4]]) {
          const t = apresFermeture(rect(lng, lat, w, h), reelles);
          const ctx = `${ville}, toit ${w} × ${h} m`;
          expect((t.x1 - t.x0) / W, ctx).toBeGreaterThanOrEqual(0.4);
          expect(t.zoom, ctx).toBeLessThanOrEqual(ZOOM_MAX_CARTE_ATELIER);
          expect(t.x0, ctx).toBeGreaterThanOrEqual(t.libre.x0 - 0.5);
          expect(t.x1, ctx).toBeLessThanOrEqual(t.libre.x1 + 0.5);
          expect(t.y0, ctx).toBeGreaterThanOrEqual(t.libre.y0 - 0.5);
          expect(t.y1, ctx).toBeLessThanOrEqual(t.libre.y1 + 0.5);
        }
      }
    });

    it('le zoom de la fermeture dépasse 22 quand la taille du toit l’exige (Marrakech 9 m), sans jamais dépasser le plafond de la carte', () => {
      const t = apresFermeture(rect(-8.0, 31.63, 9, 7), reelles);
      expect(t.zoom).toBeGreaterThan(22);
      expect(t.zoom).toBeLessThanOrEqual(ZOOM_MAX_CARTE_ATELIER);
    });

    // ACAL2068 (R1, 1 440 × 900, Marrakech 31,63° N, rejeu ERP) — ÉCHEC mesuré : 541,5 px sur 1 440 = 37,6 %, zoom 21,935 sous le
    // plafond 24. Deux causes : (1) la fermeture cadrait avec les marges du DERNIER cadrage de l'hôte (bandeau 72 + barre 84,
    // prises à l'ouverture, avant la bande « Surface du toit » et la pastille d'état) : zone libre de 677 px de haut au lieu de
    // 489 ; (2) la part (0,8) s'appliquait à la plus PETITE dimension de la zone seule, donc un toit de 9 × 7 m dans une zone
    // de 948 × 677 px était borné par la hauteur sur ses 9 m. Corrigé : l'hôte fournit sa mesure du jour (`fournirMesureMarges`),
    // lue au moment de poser, et la fermeture cadre chaque axe à sa part (`parAxe`).
    describe('ACAL2068 — pièces posées sur la carte à la fermeture (1 440 × 900, Marrakech)', () => {
      const vieilles = { haut: 72, gauche: 92, droite: 400, bas: 84 }; // mesurées à l'ouverture, bande et pastille absentes
      const du_jour = { haut: 257, gauche: 92, droite: 400, bas: 154 }; // bulle (bas 249 + 8), rail, panneau, pastille d'état (754 + 8 de jeu)
      const posee = (mesure: boolean) => {
        const { map } = creerCarte({ W, H });
        const api = apiCamera(map as never, sources([rect(-8.0, 31.63, 9, 7)]), true);
        api.cadrerToit({ zoomMax: 22, basPx: vieilles.bas, margesPx: vieilles });
        if (mesure) api.fournirMesureMarges(() => du_jour);
        map.jumpTo.mockClear();
        expect(api.cadrerALaFermeture()).toBe(true);
        const pose = map.jumpTo.mock.calls[0][0] as { center: LngLat; zoom: number };
        const anneau = rect(-8.0, 31.63, 9, 7);
        const cos = Math.cos((pose.center[1] * Math.PI) / 180);
        const mParPx = (2 * Math.PI * R * cos) / (512 * 2 ** pose.zoom);
        const pts = anneau.map(([lng, lat]) => [W / 2 + ((lng - pose.center[0]) * DEG2M * cos) / mParPx, H / 2 - ((lat - pose.center[1]) * DEG2M) / mParPx]);
        const xs = pts.map((p) => p[0]);
        const ys = pts.map((p) => p[1]);
        return { zoom: pose.zoom, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
      };
      it('la mesure du jour de l’hôte remplace les marges de l’ouverture : toit ≥ 40 % de la carte, entier dans la zone libre réelle (hors bulle et pastille)', () => {
        const t = posee(true);
        expect((t.x1 - t.x0) / W).toBeGreaterThanOrEqual(0.4);
        expect(t.zoom).toBeLessThanOrEqual(ZOOM_MAX_CARTE_ATELIER);
        expect(t.x0).toBeGreaterThanOrEqual(du_jour.gauche);
        expect(t.x1).toBeLessThanOrEqual(W - du_jour.droite);
        expect(t.y0).toBeGreaterThanOrEqual(du_jour.haut);
        expect(t.y1).toBeLessThanOrEqual(H - du_jour.bas);
      });
      it('sans mesure du jour, les marges de l’ouverture restent celles du cadrage (repli inchangé)', () => {
        const t = posee(false);
        expect(t.y0).toBeGreaterThanOrEqual(vieilles.haut);
        expect(t.y1).toBeLessThanOrEqual(H - vieilles.bas);
      });
    });

    it('sans cadrage préalable de l’hôte : toute la carte, au plafond de la carte de l’atelier (le toit remplit, il ne reste pas à ~8 %)', () => {
      const { map } = creerCarte();
      const api = apiCamera(map as never, sources(), true);
      expect(api.cadrerALaFermeture()).toBe(true);
      const { zoom } = map.jumpTo.mock.calls[0][0];
      expect(zoom).toBeGreaterThan(20.5);
      expect(zoom).toBeLessThanOrEqual(ZOOM_MAX_CARTE_ATELIER);
    });

    it('re-posé au prochain idle (animation coupée par le geste) ; rien pendant un tracé', () => {
      const a = creerCarte();
      const api = apiCamera(a.map as never, sources(), true);
      api.cadrerALaFermeture();
      a.fire('idle');
      expect(a.map.jumpTo).toHaveBeenCalledTimes(2);
      const b = creerCarte();
      expect(apiCamera(b.map as never, sources([toit], true), true).cadrerALaFermeture()).toBe(false);
      expect(b.map.jumpTo).not.toHaveBeenCalled();
    });

    // L'entrée est une page à effets de bord, non importable : on lit son SOURCE (comme mapDraw.test.ts).
    const source = readFileSync(fileURLToPath(new URL('../roof-tool-pro11.ts', import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
    it('double-clic, double-tap et bouton passent tous par terminerLeTrace(), et le bouton ne passe plus l’évènement comme « plan rejoué »', () => {
      expect(source).toContain('function terminerLeTrace() {');
      expect(source).toContain("map.on('dblclick', (e) => {");
      const dbl = source.slice(source.indexOf("map.on('dblclick', (e) => {"));
      expect(dbl.slice(0, dbl.indexOf('});'))).toContain('terminerLeTrace();');
      const tap = source.slice(source.indexOf('isDoubleTap && vertices.length >= 3'));
      expect(tap.slice(0, 400)).toContain('terminerLeTrace();');
      expect(source).toContain("finishBtn?.addEventListener('click', () => terminerLeTrace());");
      expect(source).not.toContain("finishBtn?.addEventListener('click', close);");
    });
    it('la carte de l’atelier reçoit `maxZoom: ZOOM_MAX_CARTE_ATELIER` (24), et le site public garde le défaut (aucun maxZoom)', () => {
      const i = source.indexOf('new maplibregl.Map(');
      const construction = source.slice(i, source.indexOf('attributionControl', i));
      expect(construction).toContain('...(opts.chiffrage !== undefined ? { maxZoom: ZOOM_MAX_CARTE_ATELIER } : {}),');
      expect(source).toMatch(/import \{[^}]*ZOOM_MAX_CARTE_ATELIER[^}]*\} from '\.\/roofPro11\/vueFermetureToit'/);
      expect(ZOOM_MAX_CARTE_ATELIER).toBe(24);
    });
    it('l’atelier ERP cadre la fermeture par la caméra de l’hôte (cadrerALaFermeture), l’ancien chemin restant le repli', () => {
      const i = source.indexOf('function go3DView() {');
      const corps = source.slice(i, source.indexOf('function clearEditorState', i));
      expect(corps).toContain('camera?.cadrerALaFermeture()');
      expect(corps).toContain('cibleFermetureToit(');
      expect(corps.indexOf('camera?.cadrerALaFermeture()')).toBeLessThan(corps.indexOf('cibleFermetureToit('));
      expect(corps).toContain('margesPx: camera?.margesZoneLibre()'); // le repli reçoit aussi les marges mesurées
    });
  });

  it('site public : plafond 19 et vue inclinée, comme avant ; la carte n’est pas lue', () => {
    const illisible = { getZoom: () => 21, getPitch: () => { throw new Error('lue'); }, getContainer: () => { throw new Error('lue'); } };
    const cible = cibleFermetureToit({ ...entree, carte: illisible, erp: false });
    expect(cible.zoom).toBeLessThanOrEqual(19);
    expect(cible.pitch).toBeGreaterThan(0);
    // ACAL1422 (reprise) — inchangé au pixel près, même si des marges arrivent : le centre du tracé, `zoomToFitRing`, `PITCH_VIEW`.
    const avecMarges = cibleFermetureToit({ ...entree, carte: illisible, erp: false, margesPx: { haut: 88, gauche: 108, droite: 416, bas: 0 } });
    expect(avecMarges).toEqual({ center: entree.centre, zoom: zoomToFitRing([...anneau]), pitch: PITCH_VIEW });
    expect(cible).toEqual(avecMarges);
  });
});


describe('modePresentation — vue client sans marqueur d\'édition (H6)', () => {
  it('masque les calques d\'édition présents, garde les autres, et rend chacun tel quel à la sortie', () => {
    const c = cartePresentable();
    const api = apiCamera(c.map, sources(), true);
    expect(api.modePresentation(true)).toBe(true);
    expect(c.vis['rp9-pts']).toBe('none');
    expect(c.vis['rp9-line']).toBe('none');
    expect(c.vis['rp9-obs']).toBe('none'); // ACAL1839 — l'empreinte à plat se tait, l'obstacle reste la boîte 3D
    expect(c.vis.satellite).toBeUndefined(); // un calque hors édition n'est pas touché
    c.vis['rp9-pts'] = 'visible'; // un module le ré-affiche (bascule de pente)…
    c.ev.idle.forEach((f) => f()); // …il est re-masqué au prochain repos de la carte
    expect(c.vis['rp9-pts']).toBe('none');
    expect(api.modePresentation(false)).toBe(false);
    expect(c.vis['rp9-pts']).toBe('visible');
    expect(c.vis['rp9-obs']).not.toBe('none');
    expect(c.vis['rp9-ref-contour-line']).toBe('none'); // masqué avant : reste masqué
    expect(c.ev.idle).toEqual([]);
    expect(c.map.triggerRepaint).toHaveBeenCalledTimes(2);
  });
  it('un doigt fait tourner (cap), deux doigts ne tournent pas ; déplacer la carte est rendu à la sortie', () => {
    const c = cartePresentable();
    const api = apiCamera(c.map, sources(), true);
    api.modePresentation(true);
    expect(c.map.dragPan.disable).toHaveBeenCalled();
    c.dom.pointerdown({ pointerId: 1, button: 0, clientX: 100 });
    c.dom.pointermove({ pointerId: 1, clientX: 150 });
    expect(c.cap()).toBeCloseTo(10 - 50 * 0.4, 6);
    c.dom.pointerdown({ pointerId: 2, button: 0, clientX: 300 });
    c.dom.pointermove({ pointerId: 1, clientX: 250 });
    expect(c.cap()).toBeCloseTo(-10, 6); // pincement : la carte garde la main
    c.dom.pointerup({ pointerId: 1 });
    c.dom.pointerup({ pointerId: 2 });
    api.modePresentation(false);
    expect(c.map.dragPan.enable).toHaveBeenCalled();
    expect(c.dom.pointermove).toBeUndefined();
  });
  it('les poignées 3D des coins (vue inclinée) se taisent en présentation : invisibles et insaisissables', () => {
    const c = cartePresentable();
    const carte3d = Object.assign(c.map, { getPitch: () => 60, getCanvas: () => ({ clientWidth: 390, clientHeight: 464 }) });
    const p = creerPoignees3d(carte3d as never);
    const scene = new THREE.Scene();
    p.poser(scene, toit, toit[0], 6);
    p.suivre(new THREE.Matrix4().makePerspective(-1, 1, 1, -1, 1, 1000).elements);
    const groupe = scene.children.at(-1)!;
    expect(groupe.visible).toBe(true);
    poserPresentation(carte3d as never, true);
    expect(groupe.visible).toBe(false);
    expect(c.vis['rp9-pts']).toBe('none');
    expect(p.ecran()).toEqual([]);
    p.masquer()(); // la capture d'image rend l'état « présentation », pas l'état d'avant
    expect(groupe.visible).toBe(false);
    poserPresentation(carte3d as never, false);
    expect(groupe.visible).toBe(true);
    expect(c.vis['rp9-pts']).toBe('none'); // vue inclinée : le cercle du sol reste caché (ACAL1185)
  });
});

describe('P97-03 — une image d’étude ne porte pas le nom interne des zones réservées', () => {
  it('le calque des noms se tait pendant la capture, puis retrouve son état d’avant', () => {
    for (const avant of ['visible', 'none']) {
      const vis: Record<string, string> = { 'rp9-zones-label': avant };
      const p = creerPoignees3d({
        getLayer: (id: string) => (id in vis ? {} : undefined),
        getLayoutProperty: (id: string) => vis[id],
        setLayoutProperty: (id: string, _n: string, v: string) => { vis[id] = v; },
      } as never);
      const rendre = p.masquer();
      expect(vis['rp9-zones-label']).toBe('none');
      rendre();
      expect(vis['rp9-zones-label']).toBe(avant);
    }
  });
});

describe('ACAL1838/1839 — le fond neutre opaque ne cache pas le ciel de la vue client', () => {
  it('le calque de fond se tait en présentation (ciel et soleil derrière la carte visibles) et revient à la sortie', () => {
    const vis: Record<string, string> = { 'fond-sans-imagerie': 'visible' };
    const carte = {
      getLayer: (id: string) => (id in vis ? {} : undefined),
      getLayoutProperty: (id: string) => vis[id],
      setLayoutProperty: (id: string, _n: string, v: string) => { vis[id] = v; },
    };
    poserPresentation(carte as never, true);
    expect(vis['fond-sans-imagerie']).toBe('none');
    poserPresentation(carte as never, false);
    expect(vis['fond-sans-imagerie']).toBe('visible');
  });

  it('Lot 90 — sans aucun repos de la carte (`idle`), un calque posé ou rallumé après l’entrée se tait quand même, sans réécrire', () => {
    const vis: Record<string, string> = {};
    const ev: Record<string, (() => void)[]> = {};
    let ecritures = 0;
    const emettre = () => (ev.styledata ?? []).forEach((f) => f());
    const carte = {
      getLayer: (id: string) => (id in vis ? {} : undefined),
      getLayoutProperty: (id: string) => vis[id],
      setLayoutProperty: (id: string, _n: string, v: string) => { vis[id] = v; ecritures += 1; if (ecritures < 50) emettre(); },
      on: (t: string, f: () => void) => { (ev[t] ??= []).push(f); },
      off: (t: string, f: () => void) => { ev[t] = (ev[t] ?? []).filter((g) => g !== f); },
    };
    poserPresentation(carte as never, true); // la vue client s'ouvre avant le style : aucun calque encore
    Object.assign(vis, { 'fond-sans-imagerie': 'visible', 'rp9-zones': 'visible', 'rp9-zones-label': 'visible' });
    emettre();
    expect(vis).toEqual({ 'fond-sans-imagerie': 'none', 'rp9-zones': 'none', 'rp9-zones-label': 'none' });
    expect(ecritures).toBe(3);
    vis['rp9-zones-label'] = 'visible'; // le panneau des calques le rallume
    emettre();
    expect(vis['rp9-zones-label']).toBe('none');
    poserPresentation(carte as never, false);
    expect(vis['rp9-zones-label']).toBe('visible');
    expect(ev.styledata).toEqual([]);
  });
});

// J1 (tour 4) — la vue client TENUE de trois quarts : posée à l'entrée, reposée après tout mouvement qui n'est pas un
// geste de l'utilisateur (atterrissage de l'hydratation, recalage), jusqu'au premier geste.
function carteCamera() {
  const ev: Record<string, Array<() => void>> = {};
  const dom: Record<string, (e: Partial<PointerEvent>) => void> = {};
  const cam = { lng: -7.6, lat: 33.6, zoom: 5, pitch: 0, bearing: 0 };
  const attrs: Record<string, string> = { 'aria-label': 'Map', role: 'region', tabindex: '0' };
  const fire = (t: string) => (ev[t] || []).slice().forEach((f) => f());
  const bouger = (o: Partial<typeof cam> & { center?: LngLat }) => {
    if (o.center) { cam.lng = o.center[0]; cam.lat = o.center[1]; }
    for (const k of ['zoom', 'pitch', 'bearing'] as const) if (o[k] !== undefined) cam[k] = o[k]!;
  };
  const map = {
    resize: vi.fn(),
    jumpTo: vi.fn((o: Partial<typeof cam> & { center?: LngLat }) => { bouger(o); fire('moveend'); }),
    easeTo: vi.fn((o: Partial<typeof cam>) => { bouger(o); fire('moveend'); }),
    isMoving: () => false,
    once: vi.fn((t: string, fn: () => void) => { const g = () => { ev[t] = ev[t].filter((h) => h !== g); fn(); }; (ev[t] ||= []).push(g); }),
    on: vi.fn((t: string, f: () => void) => { (ev[t] ||= []).push(f); }),
    off: vi.fn((t: string, f: () => void) => { ev[t] = (ev[t] || []).filter((g) => g !== f); }),
    getContainer: () => ({ clientWidth: 390, clientHeight: 464 }),
    getCenter: () => ({ lng: cam.lng, lat: cam.lat }),
    getZoom: () => cam.zoom,
    getPitch: () => cam.pitch,
    getBearing: () => cam.bearing,
    setBearing: (c: number) => { cam.bearing = c; },
    setPadding: vi.fn(),
    getCanvas: () => ({
      getAttribute: (n: string) => attrs[n] ?? null,
      setAttribute: (n: string, v: string) => { attrs[n] = v; },
      removeAttribute: (n: string) => { delete attrs[n]; },
    }),
    getCanvasContainer: () => ({
      addEventListener: (t: string, f: (e: Partial<PointerEvent>) => void) => { dom[t] = f; },
      removeEventListener: (t: string) => { delete dom[t]; },
    }),
    dragPan: { enable: vi.fn(), disable: vi.fn() },
  };
  return { map: map as unknown as CarteCadrable & typeof map, cam, attrs, dom, fire };
}

describe('modePresentation — vue client tenue de trois quarts (J1)', () => {
  it('pose 3/4 + cadrage à l\'entrée ; un atterrissage du constructeur (pente 58°, cap 0) est corrigé au repos', () => {
    vi.useFakeTimers();
    try {
      const c = carteCamera();
      let anneaux: LngLat[][] = []; // avant l'hydratation : aucun pan
      const api = apiCamera(c.map, { anneaux: () => anneaux, azimut: () => 180, trace: () => false }, true);
      const prete = vi.fn();
      api.modePresentation(true, { vue: 'trois-quarts', cadrage: { zoomMax: 22, cielPx: 180 }, surPrete: prete });
      vi.runAllTimers();
      expect([c.cam.pitch, c.cam.bearing]).toEqual([58, 45]);
      expect(prete).not.toHaveBeenCalled(); // rien n'est cadré : la 3D n'est pas « prête »
      // L'hydratation : les pans arrivent et la caméra atterrit (W120 / go3DView : pente gardée, cap 0).
      anneaux = [toit];
      c.map.jumpTo({ center: [-7.62, 33.59], zoom: 19, pitch: 58, bearing: 0 } as never);
      vi.runAllTimers();
      expect([c.cam.pitch, c.cam.bearing]).toEqual([58, 45]);
      expect(c.cam.zoom).toBeGreaterThan(20);
      expect(c.map.jumpTo.mock.calls.at(-1)![0]).toMatchObject({ padding: { top: 180, bottom: 0, left: 0, right: 0 } });
      expect(prete).toHaveBeenCalledTimes(1);
      // Une étape qui reposerait « Plan » (pente 0) hors geste : la vue client est reposée.
      c.map.easeTo({ pitch: 0, bearing: 0 } as never);
      vi.runAllTimers();
      expect([c.cam.pitch, c.cam.bearing]).toEqual([58, 45]);
      // Le client tourne la maison : la vue n'est plus jamais reposée.
      c.dom.pointerdown({ pointerId: 1, button: 0, clientX: 100 });
      c.dom.pointermove({ pointerId: 1, clientX: 200 });
      c.dom.pointerup({ pointerId: 1 });
      c.fire('idle');
      vi.runAllTimers();
      expect(c.cam.bearing).toBeCloseTo(5, 6);
      api.modePresentation(false);
      expect(c.map.setPadding).toHaveBeenCalledWith({ top: 0, bottom: 0, left: 0, right: 0 });
    } finally {
      vi.useRealTimers();
    }
  });
  it('T4-V1-010 — le glisser tourne la maison sur ELLE-MÊME : son centre ne bouge pas à l’écran, elle reste hors de la carte de droite', () => {
    vi.useFakeTimers();
    try {
      // Caméra simulée qui PROJETTE (centre, zoom, cap, pente lus à chaque appel) : la maison est cadrée dans la zone
      // libre à GAUCHE (la carte « Votre toit produirait… » couvre 600 px à droite), donc loin du centre de la caméra.
      const c = carteCamera();
      const [W, H] = [1440, 900];
      const pxParM = () => 2 ** (c.cam.zoom - 17) * 3;
      const project = ([lng, lat]: LngLat) => {
        const cos = Math.cos((c.cam.lat * Math.PI) / 180);
        const [dx, dy] = [(lng - c.cam.lng) * DEG2M * cos, (lat - c.cam.lat) * DEG2M];
        const b = (c.cam.bearing * Math.PI) / 180;
        const [u, v] = [dx * Math.cos(b) - dy * Math.sin(b), dx * Math.sin(b) + dy * Math.cos(b)];
        return { x: W / 2 + u * pxParM(), y: H / 2 - v * pxParM() * Math.cos((c.cam.pitch * Math.PI) / 180) };
      };
      const unproject = ([x, y]: [number, number]) => {
        const cos = Math.cos((c.cam.lat * Math.PI) / 180);
        const b = (c.cam.bearing * Math.PI) / 180;
        const [u, v] = [(x - W / 2) / pxParM(), -(y - H / 2) / (pxParM() * Math.cos((c.cam.pitch * Math.PI) / 180))];
        const [dx, dy] = [u * Math.cos(b) + v * Math.sin(b), -u * Math.sin(b) + v * Math.cos(b)];
        return { lng: c.cam.lng + dx / (DEG2M * cos), lat: c.cam.lat + dy / DEG2M };
      };
      Object.assign(c.map, { project, unproject, getContainer: () => ({ clientWidth: W, clientHeight: H }) });
      const api = apiCamera(c.map, sources(), true);
      api.modePresentation(true, { vue: 'trois-quarts', cadrage: { zoomMax: 21, margesPx: { haut: 0, gauche: 0, droite: 600, bas: 0 } } });
      vi.runAllTimers();
      const centreMaison: LngLat = [(toit[0][0] + toit[1][0]) / 2, (toit[0][1] + toit[2][1]) / 2];
      const avant = project(centreMaison);
      expect(avant.x).toBeLessThan(W - 600); // dans la zone libre, pas au centre de la caméra
      expect(Math.abs(avant.x - W / 2)).toBeGreaterThan(100);
      c.dom.pointerdown({ pointerId: 1, button: 0, clientX: 700 });
      c.dom.pointermove({ pointerId: 1, clientX: 450 }); // 250 px vers la gauche, comme le relecteur
      c.dom.pointerup({ pointerId: 1 });
      expect(c.cam.bearing).toBeCloseTo(45 + 250 * 0.4, 6); // la maison a bien tourné
      const apres = project(centreMaison);
      expect(apres.x).toBeCloseTo(avant.x, 3);
      expect(apres.y).toBeCloseTo(avant.y, 3);
      api.modePresentation(false);
    } finally {
      vi.useRealTimers();
    }
  });
  it('L92L-2 — sur un téléphone, un glissé d’un bord à l’autre fait au moins un demi-tour, la maison est recadrée au lever, et le navigateur ne prend pas le geste', () => {
    vi.useFakeTimers();
    try {
      const c = carteCamera();
      const style = { touchAction: 'pan-x pan-y' };
      Object.assign(c.map, { project: () => ({ x: 0, y: 0 }) });
      const conteneur = Object.assign(c.map.getCanvasContainer(), { clientWidth: 390, style });
      Object.assign(c.map, { getCanvasContainer: () => conteneur });
      const volume = () => toit.flatMap(([lng, lat]): [number, number, number][] => [[lng, lat, 3]]);
      const api = apiCamera(c.map, { ...sources(), volume }, true);
      const caps: number[] = [];
      api.modePresentation(true, { vue: 'trois-quarts', cadrage: { zoomMax: 22 }, surCap: (cap) => caps.push(cap) });
      vi.runAllTimers();
      expect(style.touchAction).toBe('none');
      expect(caps).toEqual([45]); // le cap de l’ouverture
      const centre = [c.cam.lng, c.cam.lat, c.cam.zoom];
      for (let tour = 1; tour <= 3; tour++) {
        const avant = c.cam.bearing;
        const poses = c.map.jumpTo.mock.calls.length;
        c.dom.pointerdown({ pointerId: 1, button: 0, clientX: 370 });
        for (let x = 360; x >= 20; x -= 10) c.dom.pointermove({ pointerId: 1, clientX: x });
        const glisse = c.map.jumpTo.mock.calls.length;
        c.dom.pointerup({ pointerId: 1 });
        expect(c.cam.bearing - avant).toBeGreaterThanOrEqual(180);
        expect(glisse - poses).toBe(35);
        expect(c.map.jumpTo.mock.calls.length).toBeGreaterThan(glisse); // recadrée
        expect([c.cam.lng, c.cam.lat].every((v, i) => Math.abs(v - centre[i]) < 3e-5)).toBe(true); // ≈ 3 m : elle n’est jamais partie
      }
      expect(caps.at(-1)).toBeCloseTo(c.cam.bearing, 6);
      // Le client a zoomé lui-même (molette) : son zoom est gardé, plus aucun recadrage.
      c.dom.wheel({});
      c.dom.pointerdown({ pointerId: 1, button: 0, clientX: 100 });
      c.dom.pointermove({ pointerId: 1, clientX: 120 });
      const n = c.map.jumpTo.mock.calls.length;
      c.dom.pointerup({ pointerId: 1 });
      expect(c.map.jumpTo.mock.calls.length).toBe(n);
      api.modePresentation(false);
      expect(style.touchAction).toBe('pan-x pan-y');
    } finally {
      vi.useRealTimers();
    }
  });
  it('la toile est nommée en français et sort de l\'ordre de tabulation ; ses attributs sont rendus à la sortie', () => {
    const c = carteCamera();
    const api = apiCamera(c.map, sources(), true);
    api.modePresentation(true);
    expect(c.attrs).toMatchObject({ 'aria-label': 'Vue 3D de la maison', role: 'img', tabindex: '-1' });
    api.modePresentation(false);
    expect(c.attrs).toMatchObject({ 'aria-label': 'Map', role: 'region', tabindex: '0' });
  });
});

describe('ACAL1314 — la silhouette de la maison montrée au client', () => {
  it('hauteur de DESSIN : un seul niveau au client ; une hauteur saisie, un voisin dessiné ou l’atelier la gardent', () => {
    expect(hauteurMurClient({ hauteurM: 6, origine: 'dessin' }, 'presentation', false)).toBe(3);
    expect(hauteurMurClient({ hauteurM: 6.4, origine: 'saisie' }, 'presentation', false)).toBe(6.4);
    expect(hauteurMurClient({ hauteurM: 6, origine: 'dessin' }, 'presentation', true)).toBe(6);
    expect(hauteurMurClient({ hauteurM: 6, origine: 'dessin' }, 'atelier', false)).toBe(6);
    // L92M, L94 (ACAL1838) — l’ombre au pied : la vue client seule ; UNE tache pour toute la maison (deux pans accolés), posée au sol, étalée à
    // gauche et devant vue de l’arrivée (cap 0 : on regarde le nord, donc vers le sud-ouest), pleine au milieu, nulle au bord.
    const carre = [[0, 0], [10, 0], [10, 8], [0, 8]] as const;
    expect(ombreAuPied('atelier', [carre])).toEqual([]);
    expect(ombreAuPied('presentation', [carre, [[0, 8], [10, 8], [10, 16], [0, 16]], [[40, 0], [50, 0], [50, 8], [40, 8]]])).toHaveLength(2);
    const [ombre] = ombreAuPied('presentation', [carre], 0);
    ombre.geometry.computeBoundingBox();
    const b = ombre.geometry.boundingBox!;
    expect([b.min.x, b.max.x, b.min.y, b.max.y, b.max.z].map((v) => Math.round(v * 100) / 100)).toEqual([-3.72, 11.6, -3.72, 9.6, 0.02]);
    const teinte = ombre.geometry.getAttribute('color');
    expect([teinte.getW(0), teinte.getW(teinte.count - 1)].map((v) => Math.round(v * 100) / 100)).toEqual([0.34, 0]);
    expect(ombre.castShadow || ombre.receiveShadow).toBe(false);
    // ACAL1837 — l'ombre s'arrête à la crête du sol dessiné (20/160 de son cadre) ; sans décor, aucune borne.
    const toile = { bottom: 430, height: 430 };
    expect(creteDuSolPx(toile, { top: 285, height: 160 }, 860)).toBe(250);
    expect(creteDuSolPx(toile, null, 860)).toBe(1e6);
    const s = { uniforms: {} as Record<string, unknown>, fragmentShader: 'void main() {\n#include <dithering_fragment>\n}' };
    (ombre.material as { onBeforeCompile(p: unknown, r: unknown): void }).onBeforeCompile(s, null);
    expect([Object.keys(s.uniforms), s.fragmentShader.includes('smoothstep(cretier * 0.95, cretier, gl_FragCoord.y)')]).toEqual([['uCrete', 'uLargeur'], true]);
    // L94 (T2, dossier 853) — la crête suit la colline : sous la bosse de gauche l'ombre va jusqu'au pied du mur, au lieu de s'arrêter à la plus basse.
    const cretes = cretesDuSolPx({ left: 0, width: 400, bottom: 430, height: 430 }, [{ x: 0, y: 320 }, { x: 100, y: 280 }, { x: 200, y: 280 }, { x: 400, y: 330 }], 860, 250);
    expect([cretes[0], cretes[4], cretes[8], cretes[12], cretes[16]]).toEqual([220, 300, 300, 250, 200]);
    expect(cretesDuSolPx({ left: 0, width: 400, bottom: 430, height: 430 }, [], 860, 250)[7]).toBe(250);
  });
  it('ACAL1839 — le volume qui porte l’ombre des murs passe sous l’avant-toit (14 cm) au client ; l’atelier garde ses 10 cm', () => {
    const porte = (opts: { productionAtelier?: unknown; presentationClient?: boolean }, jeu: 'atelier' | 'presentation') => jupePorteOmbre(opts, jeu);
    // le porteur des pignons s'ombrait lui-même : absent de la vue client de l'ERP, gardé dans l'atelier et sur le lien de confiance (sol)
    expect([porte({ productionAtelier: true }, 'presentation'), porte({ productionAtelier: true }, 'atelier'), porte({ presentationClient: true }, 'presentation')]).toEqual([false, true, true]);
    expect([retraitOmbreMurs('atelier'), retraitOmbreMurs('presentation') > 0.14 + 0.1]).toEqual([0.1, true]);
  });
  it('ACAL1838 — toit en dégradé, pignon distinct de la façade, chapeau de cheminée dans la hauteur saisie', () => {
    const pan = [[0, 0], [10, 0], [10, 6], [0, 6]] as const; // égout au sud
    const toit = degradeDuToit(pan, 180, { dalle: 0xc0c0c0, dalleBas: 0x606060 });
    expect(toit(0, 6).r).toBeCloseTo(1, 6); // au faîtage, à gauche vu d’en bas : la teinte claire
    expect(toit(10, 0).r).toBeLessThan(toit(5, 3).r); // à l’égout, à droite : la plus sombre
    const mur = nuanceDesMurs(180, { mur: 0xc0c0c0, pignon: 0x606060 });
    expect([mur(0, 0, [0, -1]).r, mur(0, 0, [1, 0]).r < 0.5]).toEqual([1, true]); // façade à l’égout, pignon à l’est
    expect([mur(0, 0, [0, -1], 1).r, mur(0, 0, [0, -1], 0).r < 0.95]).toEqual([1, true]); // L94 (T2) — plus sombre au pied
    const chapeau = chapeauCheminee({ type: 'cheminee', widthM: 0.8, lengthM: 0.6 }, 1.2)!;
    const { width, depth } = (chapeau.geometry as THREE.BoxGeometry).parameters;
    expect([width > 0.8, chapeau.position.z + depth / 2 < 0.61]).toEqual([true, true]);
    expect(chapeauCheminee({ type: 'lanterneau', widthM: 1, lengthM: 1 }, 1)).toBeNull();
  });
  it('ACAL1838 — les panneaux d’un pan en pente se cachent quand l’œil passe dessous (petits traits noirs au faîtage)', () => {
    const scene = new THREE.Group();
    const pose = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 1);
    const mur = new THREE.Mesh();
    scene.add(pose, mur);
    marquerPoseEnPente(scene.children, { point: new THREE.Vector3(0, 6, 5), azimutDeg: 0, penteDeg: 22 }); // pan tourné vers le nord
    montrerPosesVues(scene, new THREE.Vector3(0, -30, 12)); // vu du sud
    expect([pose.visible, mur.visible]).toEqual([false, true]);
    montrerPosesVues(scene, new THREE.Vector3(0, -30, 5 + 36 * Math.tan((24 * Math.PI) / 180))); // L94 (T2) — 2° au-dessus du pan : par la tranche
    expect(pose.visible).toBe(false);
    montrerPosesVues(scene, new THREE.Vector3(0, 40, 12)); // vu du nord
    expect(pose.visible).toBe(true);
  });
  it('L94 (Q2) — un arbre voisin ne flotte plus dans le ciel de la vue client de l’ERP : son ombre seule reste ; atelier et lien de confiance inchangés', () => {
    const vu = (opts: object, jeu: 'atelier' | 'presentation') => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 6, 12), new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.55 }));
      m.castShadow = true;
      voisinDansLeDecor(m, opts as never, jeu);
      return [(m.material as THREE.Material).colorWrite, m.visible && m.castShadow];
    };
    expect(vu({}, 'presentation')).toEqual([false, true]);
    expect(vu({}, 'atelier')).toEqual([true, true]);
    expect(vu({ presentationClient: true }, 'presentation')).toEqual([true, true]);
  });
  it('l’avant-toit dépasse à l’égout et aux rampants, jamais au faîtage ni sur une arête partagée ; rien dans l’atelier', () => {
    const pan: [number, number][] = [[0, 0], [10, 0], [10, 6], [0, 6]]; // égout au sud, faîtage au nord
    const plan = { azimutDeg: 180, penteDeg: 20, dessus: (_x: number, y: number) => 3 + y * Math.tan(Math.PI / 9) };
    const boite = (voisins: [number, number][][]) => {
      const m = avantToit(pan, plan, voisins, { dalle: 0xb8714f, dalleBas: 0xa9694a })!;
      m.geometry.computeBoundingBox();
      const b = m.geometry.boundingBox!;
      return [b.min.x, b.min.y, b.max.x, b.max.y].map((v) => Math.round(v * 100) / 100 + 0);
    };
    expect(boite([])).toEqual([-0.4, -0.4, 10.4, 5.94]);
    expect(boite([[[10, 0], [20, 0], [20, 6], [10, 6]]])).toEqual([-0.4, -0.4, 10, 5.94]); // un pan accolé à l’est
    expect(avantToit(pan, plan, [], null)).toBeNull();
    // ACAL1839 — aucun décalage selon la pente vue : il tirait le pan arrière devant le faîtage, en tirets sombres.
    expect(avantToit(pan, plan, [], { dalle: 0xb8714f, dalleBas: 0xa9694a })!.material).toMatchObject({ polygonOffsetFactor: 0, polygonOffsetUnits: -8 });
  });
});

describe('L92M (M1) — le contexte graphique perdu puis rendu : la maison revient, ou l’échec est dit', () => {
  // Comme MapLibre : la perte détruit le style ; au retour il revient SANS la couche personnalisée.
  function atelierPerdable() {
    const c = carteCamera();
    const couches = new Set<string>();
    const map = Object.assign(c.map as unknown as Record<string, unknown>, {
      _maxCanvasSize: [4096, 4096], getLayer: (id: string) => couches.has(id) || undefined, isStyleLoaded: () => true, triggerRepaint: vi.fn(),
      addLayer: vi.fn((k: { id: string; onAdd: () => void }) => { couches.add(k.id); k.onAdd(); }),
    });
    const renderScene = vi.fn();
    const scene = sceneReprise(map as never, { customLayer: { id: 'rp9-3d', onAdd: vi.fn() }, renderScene });
    (map.addLayer as (k: unknown) => void)(scene.customLayer);
    const api = apiCamera(c.map, { anneaux: () => [rect(-7.6, 33.6, 12, 8)], azimut: () => 180, trace: () => false, dessinee: () => sceneDessinee(map) }, true);
    const etats: string[] = [];
    const prete = vi.fn();
    api.modePresentation(true, { vue: 'client', cadrage: {}, surPrete: prete, surScene: (e) => etats.push(e) } as never);
    const perdre = () => { couches.clear(); c.fire('webglcontextlost'); };
    return { ...c, map, perdreCouche: () => couches.clear(), scene, renderScene, etats, prete, perdre, peindre: () => noterSceneDessinee(map, true) };
  }
  it('la vue n’est « prête » qu’une fois la maison peinte ; après une perte, la couche est reposée et le dernier rendu rejoué', () => {
    vi.useFakeTimers();
    try {
      const a = atelierPerdable();
      (a.scene.renderScene as (...x: unknown[]) => void)('doc', 12);
      vi.advanceTimersByTime(1500);
      expect(a.prete).not.toHaveBeenCalled(); // cadrée, mais rien de peint : jamais un pré vide montré comme prêt
      a.peindre();
      a.fire('idle'); // MapLibre : la carte au repos après l'image peinte
      vi.advanceTimersByTime(1);
      expect(a.prete).toHaveBeenCalledTimes(1);
      a.perdre();
      expect(a.etats).toEqual(['perdue']);
      a.fire('webglcontextrestored');
      expect((a.map.addLayer as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(2);
      expect(a.renderScene.mock.calls).toEqual([['doc', 12], ['doc', 12]]);
      a.peindre();
      vi.advanceTimersByTime(3 * DELAI_RESTAURATION_GL_MS);
      expect(a.etats).toEqual(['perdue', 'rendue']);
    } finally { vi.useRealTimers(); }
  });
  it('L94 (Q1) — un cadrage à taille égale ne vide plus la toile ; une vraie taille, un autre ratio ou une réparation la réalloue', () => {
    const toile = { width: 1170, height: 1356, style: { width: '390px' } } as unknown as HTMLCanvasElement;
    const _resizeCanvas = vi.fn();
    const map = { _resizeCanvas, getCanvas: () => toile };
    let force = false;
    garderSurface(map, () => force);
    map._resizeCanvas(390, 452, 3);
    expect(_resizeCanvas).not.toHaveBeenCalled();
    map._resizeCanvas(390, 451, 3);
    map._resizeCanvas(585, 678, 2); // mêmes pixels, autre boîte CSS
    force = true;
    map._resizeCanvas(390, 452, 3);
    expect(_resizeCanvas.mock.calls).toEqual([[390, 451, 3], [585, 678, 2], [390, 452, 3]]);
  });
  it('L94 (X1) — WebKit : après une rotation, le contexte est refait UNE fois ; jamais ailleurs, ni dans l’atelier, ni avant le premier dessin', () => {
    vi.useFakeTimers();
    try {
      const jouer = (webkit: boolean, client: boolean, peinte: boolean) => {
        const gestes: string[] = [];
        const perte = { loseContext: () => gestes.push('perdu'), restoreContext: () => gestes.push('rendu') };
        const map = { getCanvas: () => ({ getContext: () => ({ getExtension: () => perte }) }), triggerRepaint: () => {} };
        const fin = client ? veillerSurLaMaison(map) : () => {};
        if (peinte) noterSceneDessinee(map, true);
        apresTaille(map, webkit);
        vi.advanceTimersByTime(300);
        apresTaille(map, webkit);
        vi.advanceTimersByTime(2_000);
        fin();
        return gestes;
      };
      expect(jouer(true, true, true)).toEqual(['perdu', 'rendu']);
      expect([jouer(false, true, true), jouer(true, false, true), jouer(true, true, false)]).toEqual([[], [], []]);
    } finally { vi.useRealTimers(); }
  });
  it('L94 (Q1) — style pas encore revenu : la couche attend le fond ; revenu sans `style.load`, elle est reposée ; jamais revenu, l’échec est dit', () => {
    vi.useFakeTimers();
    try {
      const poses = (a: ReturnType<typeof atelierPerdable>) => (a.map.addLayer as ReturnType<typeof vi.fn>).mock.calls.length;
      const partir = () => {
        const a = atelierPerdable();
        (a.scene.renderScene as (...x: unknown[]) => void)('doc');
        Object.assign(a.map, { isStyleLoaded: () => false, getStyle: () => undefined });
        a.perdre();
        a.fire('webglcontextrestored');
        vi.advanceTimersByTime(1_000);
        expect(poses(a)).toBe(1); // MapLibre accepterait la couche sur un style vide : la maison sur du vide
        return a;
      };
      const revient = partir();
      Object.assign(revient.map, { getStyle: () => ({ layers: [{ id: 'fond' }] }) }); // des tuiles chargent encore
      vi.advanceTimersByTime(300);
      expect(poses(revient)).toBe(2);
      const jamais = partir();
      vi.advanceTimersByTime(DELAI_RESTAURATION_GL_MS);
      expect(jamais.etats).toEqual(['perdue', 'echec']);
    } finally { vi.useRealTimers(); }
  });
  it('un contexte jamais rendu, ou rendu sans que rien ne se peigne : l’échec est dit', () => {
    vi.useFakeTimers();
    try {
      const jamais = atelierPerdable();
      jamais.perdre();
      vi.advanceTimersByTime(DELAI_RESTAURATION_GL_MS);
      expect(jamais.etats).toEqual(['perdue', 'echec']);
      const muet = atelierPerdable();
      muet.perdre();
      muet.fire('webglcontextrestored');
      vi.advanceTimersByTime(2 * DELAI_RESTAURATION_GL_MS);
      expect(muet.etats).toEqual(['perdue', 'echec']);
    } finally { vi.useRealTimers(); }
  });
  // L94 (Q1) — la CAUSE, reproduite avec la file d'images de MapLibre 6.4.1 (celle de l'ERP) : une seule erreur d'écouteur pendant un
  // mouvement, et plus aucune image n'était peinte, sans contexte perdu ni message.
  it('Q1 — une erreur levée pendant un mouvement de caméra ne fige plus la carte : les images suivantes viennent', () => {
    const file = {
      _queue: [] as { callback: (t: number) => void }[], enCours: false,
      run(t = 0) {
        if (this.enCours) throw new Error('Attempting to run(), but is already running.');
        this.enCours = true;
        const q = this._queue;
        this._queue = [];
        for (const tache of q) tache.callback(t);
        this.enCours = false;
      },
    };
    const ecouteurs: Record<string, () => void> = { move: () => { throw new Error('Style is not done loading.'); }, load: () => { throw new Error('ouverture'); } };
    const map = { _renderTaskQueue: file, fire(ev: { type: string }) { ecouteurs[ev.type]?.(); return this; } };
    const dites = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const erreurs: unknown[] = [];
    proteger(map, (e) => erreurs.push(String(e)));
    let images = 0;
    for (let i = 0; i < 3; i++) {
      file._queue.push({ callback: () => { map.fire({ type: 'move' }); images += 1; } }, { callback: () => { throw new Error('tâche'); } });
      file.run(i);
    }
    expect(images).toBe(3); // sans le correctif : la 1re image lève, les suivantes « already running »
    expect(erreurs).toHaveLength(6);
    expect(() => map.fire({ type: 'load' })).toThrow('ouverture'); // l'échec d'ouverture reste levé
    dites.mockRestore();
  });
  // L94 (Q1, ACAL1839) — au téléphone (WebKit), la scène était « rendue » et l’écran restait un pré vide, sans message : 8 ouvertures sur 16.
  const veiller = (lues: (n: number) => VuePixels, peinte = true) => {
    const a = atelierPerdable();
    Object.assign(a.map, { removeLayer: vi.fn(() => a.perdreCouche()) });
    let n = 0;
    if (peinte) a.map.triggerRepaint = vi.fn(() => { noterSceneDessinee(a.map, true, undefined, lues(n++)); a.fire('idle'); });
    (a.scene.renderScene as (...x: unknown[]) => void)('doc');
    return a;
  };
  it('Q1 — une maison rendue mais jamais PEINTE n’est pas prête : surface rétablie, couche reposée, puis l’échec est dit', () => {
    vi.useFakeTimers();
    try {
      const a = veiller(() => 'absente');
      vi.advanceTimersByTime(4_500);
      expect(a.prete).not.toHaveBeenCalled(); // jamais un pré vide montré comme prêt
      expect(a.map.resize).toHaveBeenCalled(); // 1er geste : la surface
      vi.advanceTimersByTime(4_000);
      expect((a.map.addLayer as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(2); // 2e : une couche neuve
      vi.advanceTimersByTime(5_000);
      expect(a.etats).toEqual(['perdue', 'echec']); // et jamais « rendue »
    } finally { vi.useRealTimers(); }
  });
  it('Q1 — absente puis repeinte par la réparation : la maison revient sans message ; une maison sortie de l’écran au doigt n’alarme pas', () => {
    vi.useFakeTimers();
    try {
      const a = veiller((n) => (n < 6 ? 'absente' : 'vue'));
      vi.advanceTimersByTime(12_000);
      expect(a.prete).toHaveBeenCalledTimes(1);
      expect(a.etats).not.toContain('echec');
      const b = veiller((n) => (n < 1 ? 'vue' : 'hors-champ'));
      vi.advanceTimersByTime(40_000);
      expect([b.prete.mock.calls.length, b.etats]).toEqual([1, []]);
    } finally { vi.useRealTimers(); }
  });
  it('Q1 — la sonde compare les pixels du toit avant et après le rendu ; hors de la vue client elle ne lit rien', () => {
    const dalle = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([[0, 0], [0.6, 0], [0.6, 0.6]].map(([x, y]) => new THREE.Vector2(x, y)))));
    dalle.name = NOM_DALLE;
    const racine = new THREE.Group().add(dalle, new THREE.Mesh());
    expect(pointsDuToit(racine)).toHaveLength(1);
    let couleur = 0;
    const gl = { drawingBufferWidth: 100, drawingBufferHeight: 100, readPixels: vi.fn((..._a: unknown[]) => { (_a[6] as Uint8Array).fill(couleur); }) };
    const m = new THREE.Matrix4().elements;
    const a = atelierPerdable();
    const lire = sonderMaison(a.map, gl as never, m, () => pointsDuToit(racine))!;
    expect(lire()).toBe('absente');
    couleur = 200;
    expect(lire()).toBe('vue');
    expect(gl.readPixels.mock.calls[0].slice(0, 2)).toEqual([70, 60]); // le centre du toit, à l’écran
    expect(sonderMaison(a.map, gl as never, m, () => [[9, 9, 0]])!()).toBe('hors-champ');
    expect(sonderMaison({}, gl as never, m, () => pointsDuToit(racine))).toBeNull();
  });
  it('une surface revenue à 1 px (limite lue à 0 pendant la perte) ne compte pas comme une image : limite et taille rendues', () => {
    vi.useFakeTimers();
    try {
      const a = atelierPerdable();
      a.map._maxCanvasSize = [0, 0];
      a.map.resize.mockClear();
      const gl = { canvas: { clientWidth: 390 }, drawingBufferWidth: 1, isContextLost: () => false };
      noterSceneDessinee(a.map, true, gl as never);
      expect(sceneDessinee(a.map)).toBe(false);
      vi.advanceTimersByTime(1);
      expect(a.map._maxCanvasSize).toEqual([4096, 4096]);
      expect(a.map.resize).toHaveBeenCalled();
      noterSceneDessinee(a.map, true, { ...gl, drawingBufferWidth: 390 } as never);
      expect(sceneDessinee(a.map)).toBe(true);
    } finally { vi.useRealTimers(); }
  });
});
