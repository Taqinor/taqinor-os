// CAL48 — REGISTRE DE FOURNISSEURS D'IMAGERIE. Prouve trois choses : (1) le registre
// déclare les fournisseurs avec leur attribution OBLIGATOIRE et leur résolution ANNONCÉE
// (jamais estimée) ; (2) le style d'un fournisseur porte cette attribution, que la carte
// affiche ; (3) SANS section `imagerie`, `buildSatelliteStyle` produit exactement le
// style d'avant CAL48 — non-régression stricte.
import { describe, expect, it, vi } from 'vitest';
import {
  buildSatelliteStyle,
  maptilerHybridStyleUrl,
  mapboxSatelliteTileUrl,
  imageryProviders,
  getImageryProvider,
  registerImageryProvider,
  availableImageryProviders,
  resolveImageryProvider,
  imageryAttribution,
  buildProviderStyle,
  IGN_BD_ORTHO_ID,
  ignBdOrthoTileUrl,
  CADASTRE_FR_ID,
  cadastreFrTileUrl,
  optionalLayers,
  getOptionalLayer,
  availableOptionalLayers,
  optionalLayerSourceSpec,
  type ImageryProvider,
  imageryDisclosure,
  resolutionSourceRefus,
  styleSansImagerie,
  brancherRepliImagerie,
  STATUT_IMAGERIE_INDISPONIBLE,
  DUREE_REFUS_IMAGERIE_MS,
  imagerieDejaRefusee,
  styleDeDepart,
  themeSombreActif,
  FOND_SANS_IMAGERIE_CLAIR,
  FOND_SANS_IMAGERIE_SOMBRE,
} from './roofConfig';

const KEYS = { maptilerKey: 'KEY', mapboxToken: 'TOK' };

describe('CAL48 — le registre déclare les fournisseurs existants, aucun de plus', () => {
  it('maptiler et mapbox sont déclarés, chacun avec une attribution NON vide', () => {
    const ids = imageryProviders().map((p) => p.id);
    expect(ids).toContain('maptiler');
    expect(ids).toContain('mapbox');
    for (const p of imageryProviders()) {
      expect(p.attribution.trim().length).toBeGreaterThan(0);
    }
  });

  it('la résolution est ANNONCÉE ou null — jamais un chiffre estimé', () => {
    for (const p of imageryProviders()) {
      expect(p.resolutionM === null || p.resolutionM > 0).toBe(true);
    }
    expect(getImageryProvider('maptiler')?.resolutionM).toBeNull();
    expect(getImageryProvider('mapbox')?.resolutionM).toBeNull();
  });

  it('un identifiant inconnu ne renvoie rien (aucun fournisseur inventé)', () => {
    expect(getImageryProvider('inconnu')).toBeNull();
    expect(getImageryProvider(null)).toBeNull();
  });
});

describe('CAL48 — sélection du fournisseur actif depuis les réglages société', () => {
  it('sans clé Mapbox, mapbox n’est pas proposable', () => {
    const list = availableImageryProviders({ fournisseurs_autorises: ['mapbox', 'maptiler'] }, { maptilerKey: 'K' });
    expect(list.map((p) => p.id)).toEqual(['maptiler']);
  });

  it('le fournisseur NOMMÉ par la société gagne quand il est proposable', () => {
    const p = resolveImageryProvider({ fournisseur_imagerie: 'maptiler', fournisseurs_autorises: ['mapbox', 'maptiler'] }, KEYS);
    expect(p?.id).toBe('maptiler');
  });

  it('fournisseur nommé non proposable → premier de la liste autorisée', () => {
    const p = resolveImageryProvider({ fournisseur_imagerie: 'inexistant', fournisseurs_autorises: ['mapbox', 'maptiler'] }, KEYS);
    expect(p?.id).toBe('mapbox');
  });

  it('un fournisseur restreint à un pays est écarté ailleurs', () => {
    const fake: ImageryProvider = {
      id: 'test_fr_only',
      label: 'Test FR',
      attribution: '© Test',
      resolutionM: 0.2,
      countries: ['fr'],
      tiles: () => ['https://example.invalid/{z}/{x}/{y}.png'],
    };
    registerImageryProvider(fake);
    expect(availableImageryProviders({ pays: 'fr' }, KEYS).map((p) => p.id)).toContain('test_fr_only');
    expect(availableImageryProviders({ pays: 'ma' }, KEYS).map((p) => p.id)).not.toContain('test_fr_only');
    expect(availableImageryProviders({}, KEYS).map((p) => p.id)).not.toContain('test_fr_only');
  });
});

describe('CAL48 — l’attribution du fournisseur actif est portée par le style', () => {
  it('un fournisseur à tuiles produit une source raster portant son attribution', () => {
    const p = getImageryProvider('mapbox')!;
    const style = buildProviderStyle(p, KEYS) as { sources: Record<string, { attribution: string }> };
    expect(style.sources.mapbox.attribution).toContain('Mapbox');
    expect(style.sources.mapbox.attribution).toContain('Maxar');
  });

  it('la mention SAISIE par la société complète celle du fournisseur, sans la remplacer', () => {
    const p = getImageryProvider('mapbox')!;
    const attr = imageryAttribution(p, { attribution: '© IGN — BD ORTHO®' });
    expect(attr).toContain('Mapbox');
    expect(attr).toContain('© IGN — BD ORTHO®');
  });

  it('un fournisseur à style URL renvoie son URL', () => {
    const p = getImageryProvider('maptiler')!;
    expect(buildProviderStyle(p, { maptilerKey: 'K' })).toBe(maptilerHybridStyleUrl('K'));
    expect(buildProviderStyle(p, {})).toBeNull();
  });
});

describe('CAL48 — sans contexte d’imagerie, le style est celui d’avant (non-régression)', () => {
  it('aucun token Mapbox → URL MapTiler hybride, inchangée', () => {
    expect(buildSatelliteStyle({ maptilerKey: 'K' })).toBe(maptilerHybridStyleUrl('K'));
  });

  it('token Mapbox → style raster Mapbox, identique à l’historique', () => {
    const style = buildSatelliteStyle({ maptilerKey: 'K', mapboxToken: 'T' }) as {
      version: number;
      sources: Record<string, { tiles: string[]; tileSize: number; attribution: string }>;
      layers: Array<{ id: string; type: string; source: string }>;
    };
    expect(style.version).toBe(8);
    expect(style.sources['mapbox-satellite'].tiles).toEqual([mapboxSatelliteTileUrl('T')]);
    expect(style.sources['mapbox-satellite'].tileSize).toBe(256);
    expect(style.layers).toEqual([{ id: 'mapbox-satellite', type: 'raster', source: 'mapbox-satellite' }]);
  });

  it('section `imagerie` VIDE = société qui n’a rien réglé ⇒ comportement identique', () => {
    expect(buildSatelliteStyle({ maptilerKey: 'K', imagery: {} })).toBe(maptilerHybridStyleUrl('K'));
    expect(buildSatelliteStyle({ maptilerKey: 'K', imagery: null })).toBe(maptilerHybridStyleUrl('K'));
  });

  it('section renseignée ⇒ c’est le registre qui décide', () => {
    const style = buildSatelliteStyle({
      maptilerKey: 'K',
      mapboxToken: 'T',
      imagery: { fournisseur_imagerie: 'maptiler', fournisseurs_autorises: ['maptiler', 'mapbox'] },
    });
    expect(style).toBe(maptilerHybridStyleUrl('K'));
  });
});

describe('CAL50 — IGN BD ORTHO® : fournisseur France optionnel, attribution obligatoire', () => {
  it('avec pays=fr le fournisseur apparaît dans la liste proposable', () => {
    const ids = availableImageryProviders({ pays: 'fr' }, KEYS).map((p) => p.id);
    expect(ids).toContain(IGN_BD_ORTHO_ID);
  });

  it('avec pays=ma il est ABSENT de la liste', () => {
    const ids = availableImageryProviders({ pays: 'ma' }, KEYS).map((p) => p.id);
    expect(ids).not.toContain(IGN_BD_ORTHO_ID);
  });

  it('sans pays réglé il est ABSENT (jamais actif par défaut hors France)', () => {
    expect(availableImageryProviders({}, KEYS).map((p) => p.id)).not.toContain(IGN_BD_ORTHO_ID);
    expect(availableImageryProviders(null, KEYS).map((p) => p.id)).not.toContain(IGN_BD_ORTHO_ID);
  });

  it('il n’est pas actif d’office en France : il faut le nommer ou l’autoriser en tête', () => {
    // Liste autorisée classique, IGN non mentionné → ce n’est pas lui qui gagne.
    const p1 = resolveImageryProvider({ pays: 'fr', fournisseurs_autorises: ['mapbox', 'maptiler'] }, KEYS);
    expect(p1?.id).toBe('mapbox');
    // Nommé explicitement → il gagne.
    const p2 = resolveImageryProvider(
      { pays: 'fr', fournisseur_imagerie: IGN_BD_ORTHO_ID, fournisseurs_autorises: [IGN_BD_ORTHO_ID, 'maptiler'] },
      KEYS,
    );
    expect(p2?.id).toBe(IGN_BD_ORTHO_ID);
  });

  it('l’attribution IGN est obligatoire et portée par le style (donc affichée)', () => {
    const p = getImageryProvider(IGN_BD_ORTHO_ID)!;
    expect(p.attribution).toContain('IGN');
    expect(p.attribution).toContain('BD ORTHO');
    const style = buildProviderStyle(p, KEYS) as { sources: Record<string, { attribution: string; tiles: string[] }> };
    expect(style.sources[IGN_BD_ORTHO_ID].attribution).toContain('BD ORTHO');
    expect(style.sources[IGN_BD_ORTHO_ID].tiles).toEqual([ignBdOrthoTileUrl()]);
  });

  it('aucune clé ni jeton n’est requis : il est servable sans clés du tout', () => {
    expect(availableImageryProviders({ pays: 'fr', fournisseurs_autorises: [IGN_BD_ORTHO_ID] }, {}).map((p) => p.id)).toEqual([
      IGN_BD_ORTHO_ID,
    ]);
    expect(ignBdOrthoTileUrl()).not.toContain('key=');
    expect(ignBdOrthoTileUrl()).not.toContain('access_token');
  });

  it('les quotas/conditions sont documentés et la résolution n’est pas inventée', () => {
    const p = getImageryProvider(IGN_BD_ORTHO_ID)!;
    expect(p.quotas && p.quotas.length > 0).toBe(true);
    expect(p.resolutionM).toBeNull();
  });
});

describe('CAL54 — parcellaire cadastral : calque optionnel France, purement visuel', () => {
  it('activé par la société ET pays=fr → proposable', () => {
    const ids = availableOptionalLayers({ pays: 'fr', calques_optionnels: [CADASTRE_FR_ID] }).map((l) => l.id);
    expect(ids).toEqual([CADASTRE_FR_ID]);
  });

  it('activé mais pays=ma → non proposable (le parcellaire français n’existe pas là-bas)', () => {
    expect(availableOptionalLayers({ pays: 'ma', calques_optionnels: [CADASTRE_FR_ID] })).toEqual([]);
  });

  it('société muette → AUCUN calque optionnel (comportement d’aujourd’hui)', () => {
    expect(availableOptionalLayers({})).toEqual([]);
    expect(availableOptionalLayers(null)).toEqual([]);
    expect(availableOptionalLayers({ pays: 'fr' })).toEqual([]);
  });

  it('un identifiant de calque inconnu est ignoré, jamais inventé', () => {
    expect(availableOptionalLayers({ pays: 'fr', calques_optionnels: ['inconnu'] })).toEqual([]);
    expect(getOptionalLayer('inconnu')).toBeNull();
  });

  it('attribution obligatoire, aucune clé payante, quotas documentés', () => {
    const l = getOptionalLayer(CADASTRE_FR_ID)!;
    expect(l.attribution).toContain('IGN');
    expect(l.quotas && l.quotas.length > 0).toBe(true);
    expect(cadastreFrTileUrl()).not.toContain('key=');
    expect(cadastreFrTileUrl()).not.toContain('access_token');
    const src = optionalLayerSourceSpec(l) as { type: string; attribution: string; tiles: string[] };
    expect(src.type).toBe('raster');
    expect(src.attribution).toContain('IGN');
    expect(src.tiles).toEqual([cadastreFrTileUrl()]);
  });

  it('PUREMENT VISUEL : le calque ne change ni le fond, ni le fournisseur, ni aucune entrée de calcul', () => {
    const sans = { pays: 'fr', fournisseurs_autorises: ['maptiler'] };
    const avec = { ...sans, calques_optionnels: [CADASTRE_FR_ID] };
    // Même style de fond, à l’octet près.
    expect(buildSatelliteStyle({ maptilerKey: 'K', mapboxToken: 'T', imagery: avec })).toEqual(
      buildSatelliteStyle({ maptilerKey: 'K', mapboxToken: 'T', imagery: sans }),
    );
    // Même fournisseur actif.
    expect(resolveImageryProvider(avec, KEYS)?.id).toBe(resolveImageryProvider(sans, KEYS)?.id);
    // Un calque optionnel n’est JAMAIS un fournisseur d’imagerie : il ne peut donc pas
    // devenir le fond, ni porter la moindre donnée de calcul.
    expect(imageryProviders().map((p) => p.id)).not.toContain(CADASTRE_FR_ID);
    expect(optionalLayers().every((l) => l.visualOnly === true)).toBe(true);
  });
});

describe('ACAL508 — d’où vient l’image', () => {
  const base: ImageryProvider = {
    id: 'essai', label: 'Essai Satellite', attribution: 'x', resolutionM: null, countries: null,
  };
  it('sans résolution annoncée : la phrase « non annoncées », jamais un nombre', () => {
    expect(imageryDisclosure(getImageryProvider('mapbox'))).toBe(
      'Image : Mapbox Satellite (Maxar Vivid) — date et résolution non annoncées par le fournisseur',
    );
    expect(imageryDisclosure(base)).not.toMatch(/\d/);
  });
  it('avec résolution ET source : la valeur et l’URL', () => {
    const p = { ...base, resolutionM: 0.3, resolutionSource: 'https://fournisseur.example/resolution' };
    expect(imageryDisclosure(p)).toBe(
      'Image : Essai Satellite — résolution annoncée : 0,3 m par pixel (source : https://fournisseur.example/resolution)',
    );
    expect(resolutionSourceRefus(p)).toBeNull();
  });
  it('une résolution sans source est refusée en nommant le fournisseur et n’est jamais affichée', () => {
    const p = { ...base, resolutionM: 0.3 };
    expect(resolutionSourceRefus(p)).toContain('« essai »');
    expect(imageryDisclosure(p)).not.toContain('0,3');
  });
  it('les trois fournisseurs déclarés respectent la règle', () => {
    for (const id of ['maptiler', 'mapbox', 'ign_bd_ortho']) expect(resolutionSourceRefus(getImageryProvider(id)!)).toBeNull();
  });
  // ACAL508 (lot 34) — le registre TEL QU'IL EST LIVRÉ (module relu à neuf : les fournisseurs fabriqués par ce fichier
  // n'y sont pas) : tout fournisseur déclaré, même un quatrième ajouté demain, respecte la règle de la source et rend
  // sa ligne « Image : <label> — … ». Mutant : un `registerImageryProvider` avec `resolutionM` sans source ⇒ rouge.
  it('chaque fournisseur du registre livré rend sa ligne ; aucune résolution sans source', async () => {
    vi.resetModules();
    const livre = await import('./roofConfig');
    const tous = livre.imageryProviders();
    expect(tous.length).toBeGreaterThanOrEqual(3);
    for (const p of tous) {
      expect(livre.resolutionSourceRefus(p)).toBeNull();
      const attendu = p.resolutionM == null
        ? `Image : ${p.label} — date et résolution non annoncées par le fournisseur`
        : `Image : ${p.label} — résolution annoncée : ${String(p.resolutionM).replace('.', ',')} m par pixel (source : ${p.resolutionSource})`;
      expect(livre.imageryDisclosure(p)).toBe(attendu);
    }
  });
  it('aucun fournisseur ⇒ aucune ligne', () => {
    expect(imageryDisclosure(null)).toBe('');
  });
});

describe('ACAL2004 — le fond neutre de la carte suit le thème', () => {
  const fond = (s: object) => (s as { layers: { paint: Record<string, string> }[] }).layers[0].paint['background-color'];
  it('clair : le papier chaud d’avant ; sombre : le fond de scène nuit', () => {
    expect(fond(styleSansImagerie())).toBe(FOND_SANS_IMAGERIE_CLAIR);
    expect(fond(styleSansImagerie(false))).toBe('#e7e5df');
    expect(fond(styleSansImagerie(true))).toBe(FOND_SANS_IMAGERIE_SOMBRE);
    expect(FOND_SANS_IMAGERIE_SOMBRE).toBe('#0a0f2a');
  });
  it('la bascule de repli lit le thème au moment où le style est refusé', () => {
    const poses: object[] = [];
    let erreur: (e: unknown) => void = () => undefined;
    brancherRepliImagerie<object>({
      on: (_ev, h) => { erreur = h; },
      once: () => undefined,
      isStyleLoaded: () => false,
      setStyle: (s: object) => { poses.push(s); },
    }, () => undefined, 'K');
    // Environnement node : un <html> minimal porte la classe `.dark` comme l'ERP le pose.
    vi.stubGlobal('document', { documentElement: { classList: { contains: (c: string) => c === 'dark' } } });
    try {
      expect(themeSombreActif()).toBe(true);
      erreur({ error: { message: 'refusé' } });
    } finally { vi.unstubAllGlobals(); }
    expect(poses).toHaveLength(1);
    expect(fond(poses[0])).toBe(FOND_SANS_IMAGERIE_SOMBRE);
    expect(themeSombreActif()).toBe(false);
  });

  // T4-B4-008 — le fond neutre était lu UNE fois, au refus du style : passer en thème sombre APRÈS (bascule du thème de
  // l'ERP, ou `.dark` posé après le refus) laissait le papier clair sous la coque nuit, en vue Plan. Il suit le thème.
  it('le fond neutre suit le thème après la bascule (clair → sombre → clair), sans recharger le style', () => {
    let erreur: (e: unknown) => void = () => undefined;
    const peints: [string, string, unknown][] = [];
    let observe: (() => void) | null = null;
    let sombre = false;
    vi.stubGlobal('document', { documentElement: { classList: { contains: (c: string) => c === 'dark' && sombre } } });
    vi.stubGlobal('MutationObserver', class { constructor(cb: () => void) { observe = cb; } observe() { /* doublure */ } disconnect() { /* doublure */ } });
    try {
      brancherRepliImagerie<object>({
        on: (_ev, h) => { erreur = h; },
        once: () => undefined,
        isStyleLoaded: () => false,
        setStyle: () => undefined,
        getLayer: (id: string) => (id === 'fond-sans-imagerie' ? {} : undefined),
        setPaintProperty: (id: string, prop: string, v: unknown) => { peints.push([id, prop, v]); },
      }, () => undefined, 'K');
      erreur({ error: { message: 'refusé' } }); // repli posé en clair
      expect(observe).not.toBeNull();
      sombre = true;
      observe!();
      expect(peints.at(-1)).toEqual(['fond-sans-imagerie', 'background-color', FOND_SANS_IMAGERIE_SOMBRE]);
      sombre = false;
      observe!();
      expect(peints.at(-1)).toEqual(['fond-sans-imagerie', 'background-color', FOND_SANS_IMAGERIE_CLAIR]);
    } finally { vi.unstubAllGlobals(); }
  });
  // L92K-5 (V4) — « une réponse 403 en console à chaque ouverture de l'atelier ».
  describe('V4 — un refus de clé est retenu une heure', () => {
    const ouvrir = (status?: number) => {
      const j = { depart: styleDeDepart({ maptilerKey: 'SECRET' }), statuts: [] as string[], poses: 0 };
      brancherRepliImagerie<object>({
        on: (_ev, h) => { if (status && !j.depart.refusee) h({ error: { status, message: `Forbidden (${status}): https://api.maptiler.com/maps/hybrid/style.json?key=SECRET` } }); },
        once: (_ev, h) => h(), isStyleLoaded: () => false, setStyle: () => { j.poses += 1; },
      }, (m) => { j.statuts.push(m); }, 'SECRET', j.depart.refusee);
      return j;
    };
    const monter = () => {
      const range = new Map<string, string>();
      vi.stubGlobal('localStorage', { getItem: (k: string) => range.get(k) ?? null, setItem: (k: string, v: string) => { range.set(k, v); } });
      return { range, warn: vi.spyOn(console, 'warn').mockImplementation(() => undefined) };
    };
    it('403 : la 1re ouverture demande le style, la 2e part du fond neutre et le dit ; ni polices distantes ni clé écrite', () => {
      const { range, warn } = monter();
      try {
        expect(ouvrir(403).depart).toEqual({ style: maptilerHybridStyleUrl('SECRET'), refusee: false });
        const seconde = ouvrir();
        expect(seconde.depart).toEqual({ style: styleSansImagerie(), refusee: true });
        expect(new Set(seconde.statuts)).toEqual(new Set([STATUT_IMAGERIE_INDISPONIBLE]));
        expect(JSON.stringify(seconde.depart.style)).not.toMatch(/https?:/);
        expect(JSON.stringify([...range, warn.mock.calls])).not.toContain('SECRET');
        // Une autre clé, ou une heure plus tard : l'imagerie est redemandée.
        expect(imagerieDejaRefusee('AUTRE')).toBe(false);
        expect(imagerieDejaRefusee('SECRET', Date.now() + DUREE_REFUS_IMAGERIE_MS + 1)).toBe(false);
      } finally { warn.mockRestore(); vi.unstubAllGlobals(); }
    });
    it('une panne (500) n’est pas un refus : rien n’est retenu', () => {
      const { warn } = monter();
      try { ouvrir(500); expect(imagerieDejaRefusee('SECRET')).toBe(false); } finally { warn.mockRestore(); vi.unstubAllGlobals(); }
    });
  });
  // ACAL2107 — clé de tuiles refusée (401 / 403) : la source est retirée au PREMIER refus (plus aucune tuile redemandée
  // aux vues suivantes), le fond neutre la remplace sans `setStyle` (le tracé reste), l'état est dit une seule fois.
  describe('ACAL2107 — une source de tuiles refusée est retirée une fois', () => {
    const carte = () => {
      let erreur: (e: unknown) => void = () => undefined;
      const j = { retraits: [] as string[], sources: [] as string[], ajouts: [] as [object, string | undefined][], styles: 0, statuts: [] as string[] };
      brancherRepliImagerie<object>({
        on: (_ev, h) => { erreur = h; },
        once: () => undefined,
        isStyleLoaded: () => true,
        setStyle: () => { j.styles += 1; },
        getLayer: (id: string) => (j.ajouts.some(([c]) => (c as { id: string }).id === id) ? {} : undefined),
        getStyle: () => ({ layers: [{ id: 'sat', source: 'mapbox' }, { id: 'trace', source: 'toit' }] }),
        removeLayer: (id: string) => { j.retraits.push(id); },
        removeSource: (id: string) => { j.sources.push(id); },
        addLayer: (c: object, avant?: string) => { j.ajouts.push([c, avant]); },
      }, (m) => { j.statuts.push(m); }, 'K');
      return { j, erreur: (e: unknown) => erreur(e) };
    };
    it('trois tuiles en 403 ⇒ un seul retrait, un seul message, le tracé intact, le jeton jamais écrit', () => {
      const { j, erreur } = carte();
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      try {
        for (let i = 0; i < 3; i += 1) erreur({ sourceId: 'mapbox', error: { status: 403, message: 'Forbidden (403): https://x/1.jpg?access_token=SECRET' } });
        expect(j.sources).toEqual(['mapbox']);
        expect(j.retraits).toEqual(['sat']);
        expect(j.statuts).toEqual([STATUT_IMAGERIE_INDISPONIBLE]);
        expect(j.styles).toBe(0);
        expect(j.ajouts).toHaveLength(1);
        expect((j.ajouts[0][0] as { id: string }).id).toBe('fond-sans-imagerie');
        expect(j.ajouts[0][1]).toBe('trace');
        expect(warn).toHaveBeenCalledTimes(1);
        expect(JSON.stringify(warn.mock.calls)).not.toContain('SECRET');
      } finally { warn.mockRestore(); }
    });
    it('une tuile en 404 ou en 500 ne retire rien et ne dit rien', () => {
      const { j, erreur } = carte();
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      try {
        erreur({ sourceId: 'mapbox', error: { status: 404, message: 'x' } });
        erreur({ sourceId: 'mapbox', error: { status: 500, message: 'x' } });
      } finally { warn.mockRestore(); }
      expect(j.sources).toEqual([]);
      expect(j.statuts).toEqual([]);
    });
  });
});
