// PV80 — Refonte de /proposition/<token> : logique PURE du graphique fusionné
// « Votre production » (vue année ↔ journée, onglets de profil, CALQUE batterie)
// et extraction du token depuis la route catch-all (slug décoratif optionnel).
//
// L'invariant central de la refonte est vérifié ici : le bloc production ne
// montre JAMAIS deux dessins à la fois (c'est exactement ce que la page faisait
// avant — trois graphes empilés du même sujet).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  parseConceptionElectrique,
  conceptionPourLigne,
  repartirOrganes,
  indexHoteDesCables,
  resyncApresEnvoi,
  chaineLabel,
  protectionLabel,
  cableLabel,
  type ProposalResponse,
} from '../src/lib/proposition';
import { modificationApresAcceptation } from '../src/lib/modificationAcceptee';
import {
  type ProductionAvailability,
  availableViews,
  hasProductionBlock,
  initialProductionState,
  setProductionView,
  setCurveVariant,
  setBatteryLayer,
  productionLayers,
  proposalPathSegments,
  tokenFromSegments,
  decorativeSlug,
  classifyEquipment,
  groupEquipment,
  equipmentLineCount,
  equipmentDelta,
} from '../src/lib/propositionPage';
import { lirePageProposition } from './astroBlocsHelper';

/** Devis résidentiel complet : les deux vues, les 3 profils, le calque batterie. */
const FULL: ProductionAvailability = {
  monthly: true,
  daily: true,
  variants: ['normal', 'ete', 'ramadan'],
  battery: true,
};

describe('PV80 — graphique fusionné : vues disponibles', () => {
  it('propose année puis journée quand les deux sont rendues', () => {
    // Fondateur 2026-08-15 : la journée d'abord (défaut), l'année ensuite.
    expect(availableViews(FULL)).toEqual(['journee', 'annee']);
    expect(hasProductionBlock(FULL)).toBe(true);
  });

  it('ne propose que la vue rendue quand une seule série existe', () => {
    expect(availableViews({ monthly: true, daily: false, variants: [], battery: false })).toEqual(['annee']);
    expect(availableViews({ monthly: false, daily: true, variants: ['normal'], battery: false })).toEqual(['journee']);
  });

  it('omet tout le bloc quand le backend ne fournit aucune série', () => {
    expect(hasProductionBlock({ monthly: false, daily: false, variants: [], battery: false })).toBe(false);
    expect(hasProductionBlock(null)).toBe(false);
    expect(hasProductionBlock(undefined)).toBe(false);
  });

  it('ignore un calque batterie annoncé sans courbe journalière (impossible à superposer)', () => {
    const layers = productionLayers(
      { view: 'journee', variant: 'normal', battery: true },
      { monthly: true, daily: false, variants: [], battery: true },
    );
    expect(layers.battery).toBe(false);
    expect(layers.showBatteryToggle).toBe(false);
    // Repli sur la seule vue réellement rendue.
    expect(layers.monthly).toBe(true);
  });
});

describe('PV80 — graphique fusionné : état initial', () => {
  it('démarre sur l’année, profil standard, batterie décochée', () => {
    // CJ1 — l'état porte en plus la saison et l'occupation ; sans bloc backend
    // servi (le cas de FULL), ce sont les replis documentés : mi-saison et
    // « présence partielle », le milieu honnête des trois silhouettes.
    expect(initialProductionState(FULL)).toEqual({
      view: 'journee',
      variant: 'normal',
      battery: false,
      season: 'mi_saison',
      occupancy: 'presence_partielle',
    });
  });

  it('démarre sur la journée quand les barres mensuelles manquent', () => {
    const s = initialProductionState({ monthly: false, daily: true, variants: ['normal'], battery: true });
    expect(s.view).toBe('journee');
    expect(s.battery).toBe(false);
  });
});

describe('PV80 — graphique fusionné : un seul dessin visible à la fois', () => {
  const onlyOne = (l: { monthly: boolean; daily: boolean; battery: boolean }) =>
    [l.monthly, l.daily, l.battery].filter(Boolean).length;

  it('vue année : barres seules', () => {
    const l = productionLayers({ view: 'annee', variant: 'normal', battery: false }, FULL);
    expect(l.monthly).toBe(true);
    expect(onlyOne(l)).toBe(1);
    expect(l.showVariantTabs).toBe(false);
    expect(l.showBatteryToggle).toBe(false);
  });

  it('vue journée : courbe seule, onglets de profil et case batterie offerts', () => {
    const l = productionLayers({ view: 'journee', variant: 'normal', battery: false }, FULL);
    expect(l.daily).toBe(true);
    expect(onlyOne(l)).toBe(1);
    expect(l.showVariantTabs).toBe(true);
    expect(l.showBatteryToggle).toBe(true);
    expect(l.showViewTabs).toBe(true);
  });

  // ORDRE FONDATEUR (24/08/2026) — le calque batterie ne REMPLACE plus la
  // courbe : elle reste visible et porte la couche « couvert par la batterie »
  // (c'est CE graphe que le client regarde). Seule l'exclusion année ↔ journée
  // reste un invariant.
  it('calque batterie : la courbe journalière RESTE visible (elle porte la couche)', () => {
    const l = productionLayers({ view: 'journee', variant: 'normal', battery: true }, FULL);
    expect(l.battery).toBe(true);
    expect(l.daily).toBe(true);
    expect(l.monthly).toBe(false);
  });

  it('le calque batterie reste invisible tant qu’on est sur la vue année', () => {
    const l = productionLayers({ view: 'annee', variant: 'normal', battery: true }, FULL);
    expect(l.battery).toBe(false);
    expect(l.monthly).toBe(true);
    expect(onlyOne(l)).toBe(1);
  });

  it('masque le sélecteur de vue quand une seule vue existe', () => {
    const l = productionLayers(
      { view: 'journee', variant: 'normal', battery: false },
      { monthly: false, daily: true, variants: ['normal'], battery: false },
    );
    expect(l.showViewTabs).toBe(false);
    expect(l.showVariantTabs).toBe(false);
  });
});

describe('PV80 — graphique fusionné : transitions', () => {
  it('bascule de vue et retour', () => {
    const s0 = initialProductionState(FULL);
    const s1 = setProductionView(s0, 'journee', FULL);
    expect(s1.view).toBe('journee');
    expect(setProductionView(s1, 'annee', FULL).view).toBe('annee');
  });

  it('ignore une vue non rendue', () => {
    const avail = { monthly: false, daily: true, variants: ['normal' as const], battery: false };
    const s = initialProductionState(avail);
    expect(setProductionView(s, 'annee', avail)).toEqual(s);
  });

  it('les onglets Standard/Été/Ramadan changent la silhouette rendue', () => {
    let s = setProductionView(initialProductionState(FULL), 'journee', FULL);
    s = setCurveVariant(s, 'ete', FULL);
    expect(productionLayers(s, FULL).variant).toBe('ete');
    s = setCurveVariant(s, 'ramadan', FULL);
    expect(productionLayers(s, FULL).variant).toBe('ramadan');
  });

  it('ignore une variante non pré-rendue (industriel/agricole : profil unique)', () => {
    const avail = { monthly: true, daily: true, variants: ['normal' as const], battery: false };
    const s = setProductionView(initialProductionState(avail), 'journee', avail);
    expect(setCurveVariant(s, 'ete', avail)).toEqual(s);
    expect(productionLayers(s, avail).showVariantTabs).toBe(false);
  });

  it('cocher « Avec batterie » depuis l’année amène sur la vue journée', () => {
    const s = setBatteryLayer(initialProductionState(FULL), true, FULL);
    expect(s.view).toBe('journee');
    expect(s.battery).toBe(true);
    expect(productionLayers(s, FULL).battery).toBe(true);
  });

  it('décocher rend la courbe nue', () => {
    let s = setBatteryLayer(initialProductionState(FULL), true, FULL);
    s = setBatteryLayer(s, false, FULL);
    expect(s.battery).toBe(false);
    expect(productionLayers(s, FULL).daily).toBe(true);
  });

  it('la coche est mémorisée quand on repasse par l’année', () => {
    let s = setBatteryLayer(initialProductionState(FULL), true, FULL);
    s = setProductionView(s, 'annee', FULL);
    expect(s.battery).toBe(true);
    expect(productionLayers(s, FULL).battery).toBe(false);
    s = setProductionView(s, 'journee', FULL);
    expect(productionLayers(s, FULL).battery).toBe(true);
  });

  it('sans calque batterie rendu, la coche reste toujours fausse', () => {
    const avail = { monthly: true, daily: true, variants: ['normal' as const], battery: false };
    const s = setBatteryLayer(initialProductionState(avail), true, avail);
    expect(s.battery).toBe(false);
  });

  it('une variante devenue indisponible retombe sur la première rendue', () => {
    const avail = { monthly: true, daily: true, variants: ['normal' as const], battery: false };
    expect(productionLayers({ view: 'journee', variant: 'ramadan', battery: false }, avail).variant).toBe('normal');
  });

  // PACT-battery (2026-08-15) — fondateur : « quand on active le bouton avec
  // batterie on peut encore voir l'effet le ramadan et l'été ». Les onglets de
  // profil restent visibles et actifs, et changer d'onglet change la variante
  // retenue par productionLayers — c'est ce que le script client relit pour
  // recalculer le simulateur batterie.
  // ORDRE FONDATEUR (24/08/2026) — le calque batterie ne remplace plus la
  // courbe : les deux calques journée coexistent (la courbe porte la couche).
  it('les onglets Standard/Été/Ramadan restent actifs ET changent la silhouette quand la batterie est cochée', () => {
    let s = setBatteryLayer(initialProductionState(FULL), true, FULL);
    expect(s.battery).toBe(true);
    let l = productionLayers(s, FULL);
    // La courbe journalière RESTE affichée (elle porte la couche batterie) ;
    // la vue année, elle, reste exclue.
    expect(l.battery).toBe(true);
    expect(l.daily).toBe(true);
    expect(l.monthly).toBe(false);
    // Les onglets restent proposés ET utilisables pendant que la batterie est active.
    expect(l.showVariantTabs).toBe(true);
    expect(l.variant).toBe('normal');

    s = setCurveVariant(s, 'ete', FULL);
    l = productionLayers(s, FULL);
    expect(l.battery).toBe(true);
    expect(l.variant).toBe('ete');
    expect(l.monthly).toBe(false);

    s = setCurveVariant(s, 'ramadan', FULL);
    l = productionLayers(s, FULL);
    expect(l.battery).toBe(true);
    expect(l.variant).toBe('ramadan');
    expect(l.monthly).toBe(false);
  });

  it('changer de variante ne touche jamais à l’état de la case batterie', () => {
    const s0 = setBatteryLayer(initialProductionState(FULL), true, FULL);
    const s1 = setCurveVariant(s0, 'ete', FULL);
    expect(s1.battery).toBe(true);
    expect(s1.view).toBe('journee');
  });
});

describe('PV80 — chapitre « Votre installation » : équipement structuré', () => {
  const ITEMS = [
    { designation: 'Panneau solaire 550 W', quantite: 12, marque: 'Longi' },
    { designation: 'Onduleur hybride 6 kW', quantite: 1, marque: 'Deye' },
    { designation: 'Batterie lithium LFP 5 kWh', quantite: 2, marque: 'Dyness' },
    { designation: 'Coffret de protection DC', quantite: 1 },
    { designation: 'Structure aluminium toiture', quantite: 1 },
    { designation: 'Câble solaire 6 mm²', quantite: 60 },
    { designation: 'Frais de dossier ONEE', quantite: 1 },
  ];

  it('classe chaque poste dans sa famille', () => {
    expect(classifyEquipment('Panneau solaire 550 W')).toBe('production');
    expect(classifyEquipment('Onduleur hybride 6 kW')).toBe('production');
    expect(classifyEquipment('Batterie lithium LFP 5 kWh')).toBe('stockage');
    expect(classifyEquipment('Coffret de protection DC')).toBe('protection');
    expect(classifyEquipment('Structure aluminium toiture')).toBe('structure');
    expect(classifyEquipment('Frais de dossier ONEE')).toBe('autres');
  });

  it('le poste le plus SPÉCIFIQUE gagne (un câble batterie reste du stockage)', () => {
    expect(classifyEquipment('Câble batterie 25 mm²')).toBe('stockage');
    expect(classifyEquipment('Coffret DC onduleur')).toBe('protection');
  });

  it('regroupe dans l’ordre canonique, groupes vides omis', () => {
    const groups = groupEquipment(ITEMS);
    expect(groups.map((g) => g.id)).toEqual(['production', 'stockage', 'protection', 'structure', 'autres']);
    expect(groups[0].lines.map((l) => l.quantite)).toEqual([12, 1]);
    expect(groups[1].lines[0].designation).toContain('Batterie');
    expect(equipmentLineCount(ITEMS)).toBe(7);
  });

  it('ne perd JAMAIS une ligne du devis (libellé inconnu → « autres »)', () => {
    const exotic = [{ designation: 'Prestation XYZ non catalogée', quantite: 1 }];
    const groups = groupEquipment(exotic);
    expect(groups).toHaveLength(1);
    expect(groups[0].id).toBe('autres');
    expect(equipmentLineCount(exotic)).toBe(1);
  });

  it('ignore les lignes vides ou à quantité nulle/invalide', () => {
    expect(equipmentLineCount([
      { designation: '  ', quantite: 3 },
      { designation: 'Panneau', quantite: 0 },
      { designation: 'Panneau', quantite: Number.NaN },
    ])).toBe(0);
    expect(groupEquipment(null)).toEqual([]);
    expect(groupEquipment(undefined)).toEqual([]);
  });

  it('le delta dit ce que la seconde option AJOUTE (jamais un second tableau)', () => {
    const sans = [
      { designation: 'Panneau solaire 550 W', quantite: 12 },
      { designation: 'Onduleur hybride 6 kW', quantite: 1 },
    ];
    const avec = [
      { designation: 'Panneau solaire 550 W', quantite: 12 },
      { designation: 'Onduleur hybride 6 kW', quantite: 1 },
      { designation: 'Batterie lithium LFP 5 kWh', quantite: 2 },
    ];
    expect(equipmentDelta(sans, avec)).toEqual([
      { designation: 'Batterie lithium LFP 5 kWh', quantite: 2 },
    ]);
    expect(equipmentDelta(avec, sans)).toEqual([]);
  });

  it('un delta de QUANTITÉ ne compte que la différence', () => {
    const d = equipmentDelta(
      [{ designation: 'Panneau', quantite: 10 }],
      [{ designation: 'panneau', quantite: 14 }],
    );
    expect(d).toEqual([{ designation: 'panneau', quantite: 4 }]);
  });
});

describe('PV80 — token depuis la route catch-all (le token est le DERNIER segment)', () => {
  it('cas 1 — /proposition/<token>', () => {
    expect(tokenFromSegments('a1b2c3')).toBe('a1b2c3');
    expect(decorativeSlug('a1b2c3')).toBe('');
  });

  it('cas 2 — /proposition/<slug>/<token> : le slug est purement décoratif', () => {
    expect(tokenFromSegments('ahmed-benali/a1b2c3')).toBe('a1b2c3');
    expect(decorativeSlug('ahmed-benali/a1b2c3')).toBe('ahmed-benali');
    // Astro peut fournir les segments déjà découpés.
    expect(tokenFromSegments(['ahmed-benali', 'a1b2c3'])).toBe('a1b2c3');
  });

  it('cas 3 — chemin vide / absent → aucun token (la page 404)', () => {
    expect(tokenFromSegments('')).toBe('');
    expect(tokenFromSegments('   ')).toBe('');
    expect(tokenFromSegments(undefined)).toBe('');
    expect(tokenFromSegments(null)).toBe('');
    expect(tokenFromSegments('/')).toBe('');
  });

  it('ignore la ponctuation collée au lien par le téléphone (« … : {lien}. »)', () => {
    const tok = '_b_hld_oEKExmEFR5lafq5xJiG5cYcVvMAL1dRGxHnY';
    expect(tokenFromSegments(`${tok}.`)).toBe(tok);
    expect(tokenFromSegments(`${tok}).`)).toBe(tok);
    expect(tokenFromSegments(`${tok},`)).toBe(tok);
    expect(tokenFromSegments(`client/${tok}…`)).toBe(tok);
    // Les caractères du token (tiret, souligné) ne sont jamais rognés.
    expect(tokenFromSegments('abc-_')).toBe('abc-_');
    expect(tokenFromSegments('.')).toBe('');
  });

  it('tolère les slashs superflus sans jamais changer le token', () => {
    expect(tokenFromSegments('/villa-anfa//a1b2c3/')).toBe('a1b2c3');
    expect(proposalPathSegments('/villa-anfa//a1b2c3/')).toEqual(['villa-anfa', 'a1b2c3']);
    expect(decorativeSlug('societe/agence-nord/a1b2c3')).toBe('societe/agence-nord');
  });
});

// ════════════════════════════════════════════════════════════════════════════
// (fondateur 2026-08-18) « DANS VOTRE INSTALLATION » — le DÉTAIL ÉLECTRIQUE du
// devis, exposé au lien client SANS PRIX.
//
// Le backend (`public_views._conception_electrique_publique`) n'envoie que trois
// listes, sur liste blanche STRICTE : chaînes, protections nominatives, câbles.
// Tout le reste de l'étude (nomenclature d'achat, paramètres de calcul, ratios,
// tensions de chaîne, chute de tension) reste côté vendeur.
//
// Ici on verrouille la moitié WEB : lecture défensive, règle dure « valeur
// absente = OMISE », et aiguillage vers la BONNE ligne d'équipement.
// ════════════════════════════════════════════════════════════════════════════

/** Un bloc backend réaliste (mêmes clés que la whitelist serveur). */
const ORGANE_DC1 = { repere: 'QDC1', designation: 'Sectionneur DC', calibre: '16 A', quantite: 2 };
const ORGANE_DC2 = { repere: 'PDC1', designation: 'Parafoudre DC type 2', calibre: '1000 V', quantite: 1 };
const ORGANE_AC1 = { repere: 'QAC1', designation: 'Disjoncteur AC général', calibre: '32 A', quantite: 1 };
const ORGANE_COMMUN = { repere: 'ARM1', designation: 'Coffret de protection AC/DC', calibre: 'IP65', quantite: 1 };

// L-1V (24/08/2026) — LE BACKEND SERT LES GROUPES DÉJÀ ROUTÉS. Le fixture les
// porte donc : `protections` (tous, ordre du moteur) + les trois groupes que
// `public_views._conception_electrique_publique` calcule depuis le `cote` que
// le MOTEUR a posé sur chaque organe.
const CONCEPTION = {
  chaines: [
    { pan: 1, mppt: 1, nb_modules: 16 },
    { pan: 2, mppt: 2, nb_modules: 14 },
  ],
  protections: [ORGANE_DC1, ORGANE_DC2, ORGANE_AC1, ORGANE_COMMUN],
  protections_dc: [ORGANE_DC1, ORGANE_DC2],
  protections_ac: [ORGANE_AC1],
  protections_communes: [ORGANE_COMMUN],
  cables: [
    { liaison: 'Chaîne 1 → coffret DC', longueur_m: 18.5, section_mm2: 6 },
    { liaison: 'Onduleur → tableau AC', longueur_m: 12, section_mm2: 10 },
  ],
};

const AVEC = { conception_electrique: CONCEPTION } as unknown as ProposalResponse;

describe('détail électrique — lecture défensive du bloc backend', () => {
  it('un bloc complet est lu tel quel', () => {
    const c = parseConceptionElectrique(AVEC)!;
    expect(c.chaines).toHaveLength(2);
    expect(c.protections).toHaveLength(4);
    expect(c.cables).toHaveLength(2);
    expect(c.chaines[0]).toEqual({ pan: 1, mppt: 1, nb_modules: 16 });
    // Les groupes SERVEUR sont lus TELS QUELS — la page n'en recalcule aucun.
    expect(c.groupes.dc.map((o) => o.repere)).toEqual(['QDC1', 'PDC1']);
    expect(c.groupes.ac.map((o) => o.repere)).toEqual(['QAC1']);
    expect(c.groupes.communs.map((o) => o.repere)).toEqual(['ARM1']);
  });

  it('absent, null ou vide → null (aucun dépliant, la page ne bouge pas d’un pixel)', () => {
    expect(parseConceptionElectrique({} as unknown as ProposalResponse)).toBeNull();
    expect(parseConceptionElectrique(
      { conception_electrique: null } as unknown as ProposalResponse,
    )).toBeNull();
    expect(parseConceptionElectrique(
      { conception_electrique: { chaines: [], protections: [], cables: [] } } as unknown as ProposalResponse,
    )).toBeNull();
  });

  it('type inattendu → null, jamais un throw', () => {
    for (const brut of [42, 'oui', true, []]) {
      expect(parseConceptionElectrique(
        { conception_electrique: brut } as unknown as ProposalResponse,
      )).toBeNull();
    }
  });

  it('RÈGLE DURE — une valeur absente est OMISE, jamais remplacée par 0', () => {
    const c = parseConceptionElectrique({
      conception_electrique: {
        chaines: [{ nb_modules: 12 }],
        protections: [{ designation: 'Sectionneur DC' }],
        cables: [{ liaison: 'Chaîne 2 → coffret DC', section_mm2: 4 }],
      },
    } as unknown as ProposalResponse)!;
    expect(c.chaines[0]).toEqual({ nb_modules: 12 });
    expect('mppt' in c.chaines[0]).toBe(false);
    expect(c.protections[0]).toEqual({ designation: 'Sectionneur DC' });
    expect('quantite' in c.protections[0]).toBe(false);
    expect('longueur_m' in c.cables[0]).toBe(false);
  });

  it('une entrée sans rien de dicible est écartée (pas de ligne fantôme)', () => {
    const c = parseConceptionElectrique({
      conception_electrique: {
        chaines: [{ mppt: 1 }, { nb_modules: 8 }],
        protections: [{ repere: 'Q9' }, { designation: 'Coffret AC' }],
        cables: [{ liaison: 'Sans mesure' }, { section_mm2: 6 }],
      },
    } as unknown as ProposalResponse)!;
    expect(c.chaines).toHaveLength(1);
    expect(c.protections).toHaveLength(1);
    expect(c.cables).toHaveLength(1);
  });
});

describe('détail électrique — chaque ligne d’équipement reçoit SA part', () => {
  const c = parseConceptionElectrique(AVEC);
  /** Ce que la page fait vraiment : répartir UNE fois, puis servir. */
  const bloc2 = (slugs: string[], i: number, opts: Record<string, unknown> = {}) =>
    conceptionPourLigne(c, slugs[i], { organes: repartirOrganes(c, slugs)[i], ...opts });

  it('protection DC → les organes que le SERVEUR a routés vers elle', () => {
    const slugs = ['protection-dc', 'protection-ac'];
    const bloc = bloc2(slugs, 0)!;
    // Le côté continu + les organes COMMUNS (le coffret AC/DC, la terre) :
    // ils n'appartiennent exclusivement à aucun côté et se posent sur la
    // première ligne de protection — jamais en double.
    expect(bloc.protections.map((o) => o.repere)).toEqual(['QDC1', 'PDC1', 'ARM1']);
    expect(bloc.cables).toHaveLength(0);
    expect(bloc.chaines).toHaveLength(0);
  });

  it('protection AC → ses organes du côté alternatif, et eux seuls', () => {
    const slugs = ['protection-dc', 'protection-ac'];
    expect(bloc2(slugs, 1)!.protections.map((o) => o.repere)).toEqual(['QAC1']);
  });

  it('câblage → les sections et longueurs de liaison', () => {
    const bloc = conceptionPourLigne(c, 'cablage')!;
    expect(bloc.cables).toHaveLength(2);
    expect(bloc.protections).toHaveLength(0);
  });

  it('panneaux et onduleur → le chaînage (modules par MPPT)', () => {
    for (const slug of ['canadian-solar-710', 'jinko-710', 'onduleur-deye-hybride', 'onduleur-huawei-reseau']) {
      expect(conceptionPourLigne(c, slug)!.chaines, slug).toHaveLength(2);
    }
  });

  it('les familles sans détail électrique n’ouvrent AUCUN dépliant', () => {
    for (const slug of [
      'batterie-dyness', 'structure-fixation', 'socles-lestage', 'accessoires-pose',
      'smart-meter-huawei', 'wifi-dongle-huawei', 'poste-mt-raccordement',
    ]) {
      expect(conceptionPourLigne(c, slug), slug).toBeNull();
    }
    expect(conceptionPourLigne(c, null)).toBeNull();
    expect(conceptionPourLigne(null, 'protection-dc')).toBeNull();
  });

  it('famille concernée mais étude muette pour elle → null (jamais un volet vide)', () => {
    const sansCable = parseConceptionElectrique({
      conception_electrique: {
        chaines: [], protections: CONCEPTION.protections,
        protections_ac: CONCEPTION.protections_ac, cables: [],
      },
    } as unknown as ProposalResponse);
    expect(conceptionPourLigne(sansCable, 'cablage')).toBeNull();
    expect(conceptionPourLigne(sansCable, 'protection-ac', {
      organes: repartirOrganes(sansCable, ['protection-ac'])[0],
    })).not.toBeNull();
  });
});

// ════════════════════════════════════════════════════════════════════════════
// L-1V (24/08/2026) — LA FICHE CONSOMME LES GROUPES SERVEUR, TELS QUELS.
//
// Ce bloc REMPLACE les tests de routage par le texte (`MARQUEURS_DC`,
// `estOrganeDc`, `estProtectionAcDc`), supprimés avec l'heuristique qu'ils
// épinglaient. Cette heuristique cherchait « dc » dans la DÉSIGNATION d'un
// organe ; depuis que l'anticopie fusionne les lignes du kit en un seul « Kit
// de fixation, câblage et protection complet » (qui tombe sur la fiche
// `protection-ac`), elle envoyait le dossier entier du côté alternatif et TOUS
// les organes continus disparaissaient de la page — pendant que le schéma
// unifilaire de la même page continuait de les dessiner.
//
// Le côté est désormais une décision du MOTEUR, servie pré-routée. La page ne
// fait plus qu'une chose : distribuer les groupes sur les lignes rendues, sans
// jamais lire un libellé.
// ════════════════════════════════════════════════════════════════════════════
describe('détail électrique — les groupes viennent du serveur (jamais du libellé)', () => {
  const c = parseConceptionElectrique(AVEC)!;
  const tous = ['QDC1', 'PDC1', 'QAC1', 'ARM1'];

  it('AUCUN organe n’est perdu, quel que soit le découpage des lignes', () => {
    for (const slugs of [
      ['protection-ac'],                                   // la ligne KIT de l'anticopie
      ['protection-dc'],
      ['protection-dc', 'protection-ac'],
      ['canadian-solar-710', 'protection-ac', 'accessoires-pose'],
      ['protection-ac', 'protection-dc', 'protection-ac'],  // doublon de famille
    ]) {
      const vus = repartirOrganes(c, slugs).flat().map((o) => o.repere);
      expect(new Set(vus), slugs.join('+')).toEqual(new Set(tous));
      // …et une PARTITION : jamais deux fois le même organe.
      expect(vus.length, slugs.join('+')).toBe(tous.length);
    }
  });

  it('la ligne KIT unique (anticopie) montre TOUT le dossier, DC compris', () => {
    // C'est LE cas qui a cassé : « Kit de fixation, câblage et protection
    // complet » → fiche `protection-ac`, et l'ancienne heuristique n'y mettait
    // que le côté alternatif.
    const slugs = ['canadian-solar-710', 'protection-ac'];
    const organes = repartirOrganes(c, slugs)[1];
    expect(organes.map((o) => o.repere)).toEqual(['QAC1', 'QDC1', 'PDC1', 'ARM1']);
    const bloc = conceptionPourLigne(c, 'protection-ac', { organes })!;
    expect(bloc.protections.map((o) => o.repere)).toEqual(['QAC1', 'QDC1', 'PDC1', 'ARM1']);
  });

  it('aucune ligne de protection ⇒ rien n’est accroché (la page n’invente pas une ligne)', () => {
    expect(repartirOrganes(c, ['canadian-solar-710', 'cablage']).flat()).toHaveLength(0);
    expect(repartirOrganes(null, ['protection-dc']).flat()).toHaveLength(0);
    expect(repartirOrganes(c, [])).toEqual([]);
  });

  it('la ligne HÔTE des câbles : la 1ʳᵉ protection, et seulement faute de ligne câblage', () => {
    // Le devis résidentiel réel : protection générique, accessoires, socles, structures.
    expect(indexHoteDesCables(['canadian-solar-710', 'protection-dc', 'accessoires-pose'])).toBe(1);
    // Un devis QUI porte une ligne câblage garde le comportement d'origine.
    expect(indexHoteDesCables(['protection-dc', 'cablage'])).toBe(-1);
    // Deux protections : une SEULE les porte (jamais les liaisons en double).
    expect(indexHoteDesCables(['protection-ac', 'protection-dc'])).toBe(0);
    // Aucune protection : rien à accrocher.
    expect(indexHoteDesCables(['canadian-solar-710', null, undefined])).toBe(-1);
    expect(indexHoteDesCables([])).toBe(-1);
  });

  it('rattachés, les câbles arrivent sous la protection et se disent rattachés', () => {
    const slugs = ['protection-ac'];
    const bloc = conceptionPourLigne(c, 'protection-ac', {
      organes: repartirOrganes(c, slugs)[0],
      rattacherCables: true,
    })!;
    expect(bloc.cables).toHaveLength(2);
    expect(bloc.cablesRattaches).toBe(true);
    expect(bloc.protections).toHaveLength(4);
  });

  it('sous une VRAIE ligne câblage, rien n’est « rattaché » (aucun intertitre)', () => {
    expect(conceptionPourLigne(c, 'cablage')!.cablesRattaches).toBe(false);
    expect(conceptionPourLigne(c, 'protection-dc', {
      organes: repartirOrganes(c, ['protection-dc'])[0],
    })!.cablesRattaches).toBe(false);
  });

  it('le rattachement ne FABRIQUE rien : sans liaison à l’étude, aucun câble', () => {
    const sansCable = parseConceptionElectrique({
      conception_electrique: {
        chaines: [], protections: CONCEPTION.protections,
        protections_dc: CONCEPTION.protections_dc,
        protections_ac: CONCEPTION.protections_ac,
        protections_communes: CONCEPTION.protections_communes,
        cables: [],
      },
    } as unknown as ProposalResponse);
    const bloc = conceptionPourLigne(sansCable, 'protection-dc', {
      organes: repartirOrganes(sansCable, ['protection-dc'])[0],
      rattacherCables: true,
    })!;
    expect(bloc.cables).toHaveLength(0);
    expect(bloc.cablesRattaches).toBe(false);
    // …et une ligne qui n'est PAS une protection ne reçoit jamais les câbles.
    expect(conceptionPourLigne(c, 'canadian-solar-710', { rattacherCables: true })!.cables).toHaveLength(0);
  });
});

describe('détail électrique — libellés affichés', () => {
  it('la chaîne est le SEUL libellé traduit (un calibre ne se traduit pas)', () => {
    expect(chaineLabel({ nb_modules: 16, mppt: 1, pan: 2 }, 'fr')).toBe('16 panneaux · entrée onduleur 1 · zone 2');
    expect(chaineLabel({ nb_modules: 16, mppt: 1, pan: 2 }, 'en')).toBe('16 panels · inverter input 1 · area 2');
    expect(chaineLabel({ nb_modules: 16, mppt: 1, pan: 2 }, 'ar')).not.toContain('MPPT');
  });

  it('un morceau absent disparaît du libellé (jamais « entrée onduleur — »)', () => {
    expect(chaineLabel({ nb_modules: 12 }, 'fr')).toBe('12 panneaux');
    expect(protectionLabel({ designation: 'Coffret AC' })).toBe('Coffret AC');
    expect(cableLabel({ section_mm2: 6 })).toBe('6 mm²');
    expect(cableLabel({})).toBe('');
  });

  it('l’organe porte son repère, sa désignation et son calibre — jamais sa quantité', () => {
    const o = { repere: 'Q1', designation: 'Disjoncteur DC chaîne 1', calibre: '16 A', quantite: 2 };
    expect(protectionLabel(o)).toBe('Disjoncteur DC chaîne 1 · 16 A · Q1');
  });

  it('la liaison porte ce qu’elle relie, sa section et sa longueur (virgule décimale)', () => {
    expect(cableLabel({ liaison: 'Chaîne 1 → coffret DC', section_mm2: 6, longueur_m: 18.5 }))
      .toBe('Chaîne 1 → coffret DC · 6 mm² · 18,5 m');
  });
});

describe('détail électrique — rendu dans le tableau d’équipement', () => {
  const PAGE = lirePageProposition();

  it('la page lit le bloc backend par la fonction pure, une seule fois', () => {
    expect(PAGE).toContain('parseConceptionElectrique(data!)');
    expect(PAGE).toContain('conceptionPourLigne(conception, ficheSlug, {');
    // L-1V — les organes viennent PRÉ-ROUTÉS du serveur, répartis UNE fois sur
    // les lignes rendues. La page ne lit plus aucune désignation pour décider
    // d'un côté : `designation: it.designation` a disparu avec l'heuristique.
    expect(PAGE).toContain('repartirOrganes(conception, equipmentSlugs)');
    expect(PAGE).toContain('organes: organesDeLaLigne.get(it)');
    expect(PAGE).not.toContain('designation: it.designation');
    expect(PAGE).toContain('indexHoteDesCables(equipmentSlugs)');
    expect(PAGE).toContain('rattacherCables: it === cableHostLine');
  });

  it('les câbles RATTACHÉS s’annoncent par un intertitre « Câblage » trilingue', () => {
    expect(PAGE).toContain('{it.detail.cablesRattaches ? (');
    expect(PAGE).toContain('data-fr="Câblage" data-en="Cabling" data-ar="الكابلات"');
  });

  it('le dépliant est STRICTEMENT conditionnel (pas de détail → rien du tout)', () => {
    expect(PAGE).toContain('{it.detail ? (');
    expect(PAGE).toContain('<details class="conception-fold');
  });

  it('le dépliant vit DANS le tableau d’équipement, jamais ailleurs', () => {
    const debut = PAGE.indexOf('id="equipement"');
    const fin = PAGE.indexOf('id="mode-agricole"');
    const idx = PAGE.indexOf('conception-fold');
    expect(debut).toBeGreaterThan(0);
    expect(idx).toBeGreaterThan(debut);
    expect(idx).toBeLessThan(fin);
  });

  it('le libellé du dépliant porte ses trois langues', () => {
    expect(PAGE).toContain('data-fr="Dans votre installation" data-en="In your installation" data-ar="في تركيبكم"');
  });

  it('la quantité d’un organe n’est rendue que si elle existe', () => {
    expect(PAGE).toContain('{o.quantite !== undefined ? (');
  });

  it('AUCUN prix ne s’invite dans le dépliant', () => {
    const debut = PAGE.indexOf('<details class="conception-fold');
    const fin = PAGE.indexOf('</details>', debut);
    const bloc = PAGE.slice(debut, fin);
    expect(debut).toBeGreaterThan(0);
    for (const interdit of ['formatMAD', 'prix_unit', 'prix_achat', 'remise', 'MAD', 'ttc']) {
      expect(bloc, `« ${interdit} » dans le dépliant`).not.toContain(interdit);
    }
  });
});

// ── COUTURE « resync après envoi » ───────────────────────────────────────────
// Un devis ENVOYÉ (PDF en pièce jointe, lien /proposition entre les mains du
// client) peut être resynchronisé ensuite si un prix catalogue change : la page
// re-rend les lignes en direct et affiche alors un total qui ne correspond plus
// au PDF reçu. Le backend pose la date dans `resync_apres_envoi` ; la page le
// dit en une ligne discrète. Clé absente = cas normal = page inchangée.
describe('resync après envoi — une ligne discrète, jamais une date inventée', () => {
  const avec = (v: unknown) => resyncApresEnvoi({ resync_apres_envoi: v } as unknown as ProposalResponse);

  it('date ISO → libellé FR près du total', () => {
    expect(avec({ date: '2026-08-18' })).toBe('18 août 2026');
    // …y compris quand le backend envoie un horodatage complet.
    expect(avec({ date: '2026-08-18T14:32:05Z' })).toBe('18 août 2026');
  });

  it('clé absente ou nulle → rien du tout (le cas normal)', () => {
    expect(resyncApresEnvoi({} as unknown as ProposalResponse)).toBeNull();
    expect(avec(null)).toBeNull();
    expect(avec(undefined)).toBeNull();
  });

  it('donnée illisible → rien, jamais une date fabriquée', () => {
    for (const v of [{}, { date: '' }, { date: 'bientôt' }, { date: 42 }, { date: null }, 'oui', 7, []]) {
      expect(avec(v), JSON.stringify(v)).toBeNull();
    }
  });
});

describe('resync après envoi — rendu de la page', () => {
  const PAGE = lirePageProposition();

  it('la page lit la clé par la fonction pure et n’affiche la ligne que si elle existe', () => {
    expect(PAGE).toContain('resyncApresEnvoi(data!)');
    expect(PAGE).toContain('{resyncDate && (');
  });

  it('la ligne est trilingue et vit dans le chapitre du prix, près du total', () => {
    expect(PAGE).toContain('data-fr={`Document mis à jour le ${resyncDate}`}');
    expect(PAGE).toContain('data-en={`Document updated on ${resyncDate}`}');
    expect(PAGE).toContain('data-ar={`تم تحديث الوثيقة بتاريخ ${resyncDate}`}');
    // Le chapitre du prix garde son ancre historique id="options".
    const prix = PAGE.indexOf('<section id="options"');
    const gammes = PAGE.indexOf('<section id="gammes"');
    const ligne = PAGE.indexOf('{resyncDate && (');
    expect(prix).toBeGreaterThan(0);
    expect(ligne).toBeGreaterThan(prix);
    expect(ligne).toBeLessThan(gammes);
  });
});

// APOD76 (D-APOD-3) — un devis ACCEPTÉ modifié par passe-outre le dit au client.
describe('modifié après acceptation', () => {
  const avec = (v: unknown) =>
    modificationApresAcceptation({ modifie_apres_acceptation: v } as unknown as ProposalResponse);

  it('dit la modification et sa date, avec les mots du PDF, en fr/en/ar', () => {
    expect(avec({ date: '2026-12-05T10:00:00+01:00' })).toEqual({
      fr: 'Modifié le 5 décembre 2026 après acceptation',
      en: 'Modified on 5 December 2026 after acceptance',
      ar: 'تم التعديل في 5 دجنبر 2026 بعد القبول',
    });
  });

  it('le jour dit est celui du Maroc, comme sur le PDF, pas le jour UTC', () => {
    expect(avec({ date: '2026-12-05T23:30:00+00:00' })?.fr)
      .toBe('Modifié le 6 décembre 2026 après acceptation');
  });

  it('clé absente, nulle ou date illisible → rien', () => {
    expect(modificationApresAcceptation({} as unknown as ProposalResponse)).toBeNull();
    for (const v of [null, {}, { date: null }, { date: '' }, { date: 'bientôt' }, { date: 42 }, 'oui', []]) {
      expect(avec(v), JSON.stringify(v)).toBeNull();
    }
  });

  it('la page rend la ligne dans le chapitre du prix, à la place de « mis à jour »', () => {
    const PAGE = lirePageProposition();
    expect(PAGE).toContain('modificationApresAcceptation(data!)');
    expect(PAGE).toContain('ok && !modifApres ? resyncApresEnvoi(data!) : null');
    expect(PAGE).toContain('data-fr={modifApres.fr} data-en={modifApres.en} data-ar={modifApres.ar}');
    const ligne = PAGE.indexOf('{modifApres && (');
    expect(ligne).toBeGreaterThan(PAGE.indexOf('<section id="options"'));
    expect(ligne).toBeLessThan(PAGE.indexOf('<section id="gammes"'));
  });
});

// ── GAMMES (fondateur 2026-08-18) — bloc de choix de gamme sur la page.
// Garde de SOURCE : le bloc n'existe QUE sous la condition `gammes` (mode
// d'envoi « les_deux »), il porte les deux cartes + le badge « Recommandé » +
// l'écart en MAD, et chaque carte ouvre le lien de SA gamme (un PDF = une
// gamme). En mode « seule », le backend n'envoie pas la clé → rien ne rend.
describe('GAMMES — choix de gamme sur la page proposition', () => {
  const PAGE = lirePageProposition();

  it('la page lit le bloc par les fonctions PURES, une seule fois', () => {
    expect(PAGE).toContain('proposalGammes(data!)');
    expect(PAGE).toContain('gammeEcartLabel(gammes.soeur.ecart_ttc)');
    expect(PAGE).toContain('gammeComparatif(gammes)');
  });

  it('le bloc est STRICTEMENT conditionnel (mode « seule » → rien du tout)', () => {
    expect(PAGE).toContain('{gammes && (');
    expect(PAGE).toContain('<section id="gammes"');
  });

  it('deux cartes de gamme, badge « Recommandé » et écart en MAD absolus', () => {
    const debut = PAGE.indexOf('<section id="gammes"');
    const fin = PAGE.indexOf('</section>', PAGE.indexOf('data-gamme-comparatif'));
    const bloc = PAGE.slice(debut, fin);
    expect(debut).toBeGreaterThan(0);
    expect(bloc).toContain('data-gamme-carte="courante"');
    expect(bloc).toContain('data-gamme-carte="soeur"');
    // PREVIEW v2 — RECALIBRÉ (Reda, 2026-09-16) : un SEUL « Recommandé » sur
    // toute la page. La gamme courante dit le FAIT (« Votre devis ») ; la sœur
    // n'a plus de badge — elle garde nom, TTC, écart en MAD et son lien.
    expect(bloc).toContain('data-fr="Votre devis" data-en="Your quote" data-ar="عرضكم"');
    expect(bloc).not.toContain('data-fr="Recommandé" data-en="Recommended" data-ar="موصى به"');
    expect(bloc).toContain('data-gamme-ecart');
    expect(bloc).toContain('gammes.courante.nom');
    expect(bloc).toContain('gammes.soeur.nom');
  });

  it('la carte de la sœur ouvre le lien de SA gamme (un PDF = une gamme)', () => {
    expect(PAGE).toContain('href={gammes.soeur.proposition_path}');
    expect(PAGE).toContain('data-gamme-choisir');
  });

  it('une valeur absente du comparatif est OMISE (jamais un 0 inventé)', () => {
    expect(PAGE).toContain("{typeof r.quantite === 'number' ? formatNumber(r.quantite, 2) : '—'}");
    expect(PAGE).toContain(
      "{typeof r.quantite_soeur === 'number' ? formatNumber(r.quantite_soeur, 2) : '—'}");
  });

  it('un total de gamme absent n’affiche aucun prix', () => {
    expect(PAGE).toContain("{typeof gammes.courante.total_ttc === 'number' && (");
    expect(PAGE).toContain("{typeof gammes.soeur.total_ttc === 'number' && (");
  });

  it('la gamme signée est NOMMÉE dans le bloc signature, avant le stylo', () => {
    const idxGamme = PAGE.indexOf('data-gamme-signature');
    const idxSigner = PAGE.indexOf('id="signer"');
    // L'axe « avec / sans batterie » (choix d'option) vit APRÈS : les deux
    // choix sont distincts et ne se mélangent jamais.
    const idxChoixOption = PAGE.indexOf('data-fr="Votre choix"');
    expect(idxGamme).toBeGreaterThan(idxSigner);
    expect(idxGamme).toBeLessThan(idxChoixOption);
    expect(PAGE).toContain('data-fr="Vous signez la gamme"');
    expect(PAGE).toContain('data-gamme-basculer');
  });

  it('le bloc porte ses trois langues (FR/EN/AR)', () => {
    expect(PAGE).toContain(
      'data-fr="Vos deux gammes" data-en="Your two ranges" data-ar="نطاقاكم"');
    expect(PAGE).toContain(
      'data-fr="Ce qui change entre les deux" data-en="What differs between the two"');
  });

  // (26/08) La bande a été RETITRÉE « Autres versions de ce devis » : son ancien
  // nom, « Autres tailles proposées », était devenu quasi-homonyme de la section
  // « Explorer d'autres tailles » alors qu'il désigne les autres DEVIS du
  // client. L'INTENTION de ce test est inchangée — la bande reste un bloc
  // DISTINCT, placé après les gammes ; seul le libellé cherché a suivi.
  it('la bande des autres VERSIONS reste distincte du bloc gammes', () => {
    const idxGammes = PAGE.indexOf('<section id="gammes"');
    const idxVersions = PAGE.indexOf('data-fr="Autres versions de ce devis"');
    expect(idxGammes).toBeGreaterThan(0);
    expect(idxVersions).toBeGreaterThan(idxGammes);
    // …et elle ne reprend plus le vocabulaire des tailles, qui appartient
    // désormais à la section d'exploration.
    expect(PAGE).not.toContain('data-fr="Autres tailles proposées"');
  });
});
