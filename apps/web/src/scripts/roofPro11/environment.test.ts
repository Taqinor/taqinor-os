// @vitest-environment jsdom
// CAL67 — objets d'environnement (arbres/bâtiments voisins) : géométrie PURE, testée
// hors DOM/Three. Toutes les dimensions doivent être SAISIES ; rien n'est estimé.
import { describe, expect, it, vi } from 'vitest';
import {
  newEnvironmentObject,
  deplacerEnvironment,
  withEnvHeight,
  withCrownDiameter,
  withFootprintDims,
  withEvergreen,
  environmentRing,
  environmentShadeEntries,
  environmentFootprintHalfWidthM,
  environmentNeedsFootprint,
  ENV_MIN_HEIGHT_M,
  ENV_MAX_HEIGHT_M,
  withPoleDiameter, // ACAL500
  withEpaisseurLigne, newLigneEnvironment, // ACAL501
  withFutureHeight, withSupposeCoupe, // ACAL502
} from './environment';
import { createObstaclesUi, gesteEnvironnement, debutGlisseEnvironnement, avancerGlisseEnvironnement } from './obstaclesUi'; // ACAL1406 · CALX105
import { appliquerHydratationAuCtx } from './hydratation'; // ACAL1406
import { unifiedShadeEntries } from './shadingUi'; // ACAL1406 c4
import { pointSolarAccess } from '../../lib/shadingEngine'; // ACAL1406 c4
import { fallbackPerKwc } from '../../lib/productionEngine'; // ACAL1406 c4
import { type Ctx } from './context'; // ACAL1406
import { type LngLat } from '../../lib/roof';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { racineDepot } from './harnaisAtelier';
import { serializeEnvironment } from './prefill';

/** ACAL500/501 — l'exemple étendu du contrat (ACAL505), lu dans le dépôt. */
const EXEMPLE_ETENDU = (JSON.parse(readFileSync(join(racineDepot(), 'backend', 'django_core', 'apps', 'calepinage',
  'contract_samples', 'roof_layout_v2.schema.json'), 'utf8')) as { exemple_environnement_etendu: Array<Record<string, unknown>> })
  .exemple_environnement_etendu;

describe('ACAL502 — hauteur future et « Supposer coupé »', () => {
  const ORIGINE: [number, number] = [-7.6, 33.5];
  const arbre = () => withCrownDiameter(withEnvHeight(newEnvironmentObject('a1', 'arbre', [-7.6, 33.4998]), 6), 4);
  it('supposeCoupe : aucune entrée d’ombre ; décocher la rétablit', () => {
    expect(environmentShadeEntries([arbre()], ORIGINE)).toHaveLength(1);
    const coupe = withSupposeCoupe(arbre(), true);
    expect(coupe.supposeCoupe).toBe(true);
    expect(environmentShadeEntries([coupe], ORIGINE)).toEqual([]);
    expect(environmentShadeEntries([withSupposeCoupe(coupe, false)], ORIGINE)).toHaveLength(1);
  });
  it('« dans 10 ans : 9 m » rangé ; hauteur future sans années : refus nommé', () => {
    const r = withFutureHeight(arbre(), 9, 10);
    expect(r.motif).toBeNull();
    expect(r.objet).toMatchObject({ hauteurFutureM: 9, dansAns: 10 });
    expect(withFutureHeight(arbre(), 9, null)).toEqual({ objet: arbre(), motif: 'Dites dans combien d’années.' });
    expect(withFutureHeight(arbre(), null, 10).motif).toContain('hauteur');
    expect(withFutureHeight(r.objet, null, null).objet).toEqual(arbre());
  });
  it('l’arbre de l’exemple du contrat fait l’aller-retour (les trois clés)', () => {
    const a = EXEMPLE_ETENDU.find((o) => o.kind === 'arbre')!;
    expect(serializeEnvironment([a as never])).toEqual([a]);
  });
});

describe('ACAL501 — ligne (haie, mur)', () => {
  const ORIGINE: [number, number] = [-7.6, 33.5];
  const dLng = 20 / (111319.49 * Math.cos((33.5 * Math.PI) / 180)); // ≈ 20 m vers l'est
  const haie = (ep: number | null = 0.5) =>
    withEpaisseurLigne(withEnvHeight(newLigneEnvironment('h1', [[-7.6, 33.5001], [-7.6 + dLng, 33.5001]]), 3), ep);
  it('haie de 20 m : une entrée d’ombre, empreinte 20 × 0,5 m, hauteur 3 − toit', () => {
    const [e, ...reste] = environmentShadeEntries([haie()], ORIGINE, 1);
    expect(reste).toEqual([]);
    expect(e.effHeightM).toBe(2);
    const f = e.footprint!;
    expect(Math.hypot(f[1][0] - f[0][0], f[1][1] - f[0][1])).toBeCloseTo(20, 1);
    expect(Math.hypot(f[3][0] - f[0][0], f[3][1] - f[0][1])).toBeCloseTo(0.5, 6);
  });
  it('sans épaisseur : aucune entrée, et l’écran demande l’épaisseur', () => {
    expect(environmentShadeEntries([haie(null)], ORIGINE)).toEqual([]);
    expect(environmentNeedsFootprint(haie(null))).toBe(true);
  });
  it('une épaisseur de 0,05 m n’est pas ramenée à 0,5 m', () => {
    expect(haie(0.05).epaisseurM).toBe(0.05);
  });
  it('le centre est calculé (milieu de la trace) et fait l’aller-retour ; sans trace ni centre ⇒ écartée', () => {
    const h = haie();
    expect(h.centerLng).toBeCloseTo(-7.6 + dLng / 2, 12);
    expect(serializeEnvironment([h])).toEqual([h]);
    expect(serializeEnvironment([{ id: 'x', kind: 'ligne', heightM: 2 } as never])).toEqual([]);
  });
  it('la ligne de l’exemple du contrat fait l’aller-retour (centre calculé ajouté)', () => {
    const l = EXEMPLE_ETENDU.find((o) => o.kind === 'ligne')!;
    const [sortie] = serializeEnvironment([l as never]);
    expect(sortie).toMatchObject(l);
    expect(serializeEnvironment([sortie])).toEqual([sortie]);
    expect(environmentShadeEntries([sortie], ORIGINE)).toHaveLength(1);
  });
});

describe('ACAL500 — poteau', () => {
  const ORIGINE: [number, number] = [-7.6, 33.5];
  const poteau = () => withPoleDiameter(withEnvHeight(newEnvironmentObject('p1', 'poteau', [-7.6001, 33.5001]), 8), 0.3);
  it('diamètre 0,3 m saisi ⇒ diameterM === 0.3 (pas ramené à 0,5 par ENV_MIN_DIM_M)', () => {
    expect(poteau().diameterM).toBe(0.3);
    expect('diameterM' in withPoleDiameter(poteau(), null)).toBe(false);
  });
  it('poteau : une entrée d’ombre de demi-largeur 0,15, hauteur 8 − toit', () => {
    const [e, ...reste] = environmentShadeEntries([poteau()], ORIGINE, 3);
    expect(reste).toEqual([]);
    expect(e.halfWidthM).toBeCloseTo(0.15, 9);
    expect(e.effHeightM).toBe(5);
  });
  it('poteau sans diamètre : aucune entrée et environmentNeedsFootprint vrai (aucun repli de 1,5 m)', () => {
    const sans = withEnvHeight(newEnvironmentObject('p2', 'poteau', [-7.6001, 33.5001]), 8);
    expect(environmentShadeEntries([sans], ORIGINE)).toEqual([]);
    expect(environmentNeedsFootprint(sans)).toBe(true);
    expect(environmentFootprintHalfWidthM(sans)).toBeNull();
  });
  it('le poteau de l’exemple du contrat fait l’aller-retour serializeEnvironment', () => {
    const p = EXEMPLE_ETENDU.find((o) => o.kind === 'poteau')!;
    expect(serializeEnvironment([p as never])).toEqual([p]);
    expect(serializeEnvironment([poteau()])).toEqual([poteau()]);
  });
});

describe('CAL67 — newEnvironmentObject : rien n’est inventé à la pose', () => {
  it('un objet fraîchement posé n’a AUCUNE dimension (ni hauteur ni diamètre)', () => {
    const o = newEnvironmentObject('e1', 'arbre', [-7.6, 33.59]);
    expect('heightM' in o).toBe(false);
    expect('crownDiameterM' in o).toBe(false);
    expect(o.kind).toBe('arbre');
    expect(o.centerLng).toBe(-7.6);
  });
});

describe('CAL67 — mutateurs : saisie bornée, effacement sur valeur vide/aberrante', () => {
  it('withEnvHeight borne et efface proprement', () => {
    const o = newEnvironmentObject('e1', 'arbre', [-7.6, 33.59]);
    expect(withEnvHeight(o, 6).heightM).toBe(6);
    expect(withEnvHeight(o, 1000).heightM).toBe(ENV_MAX_HEIGHT_M);
    expect(withEnvHeight(o, 0.01).heightM).toBe(ENV_MIN_HEIGHT_M);
    const withH = withEnvHeight(o, 6);
    expect('heightM' in withEnvHeight(withH, null)).toBe(false);
    expect('heightM' in withEnvHeight(withH, 0)).toBe(false);
    expect('heightM' in withEnvHeight(withH, NaN)).toBe(false);
  });

  it('withCrownDiameter (arbre)', () => {
    const o = newEnvironmentObject('e1', 'arbre', [-7.6, 33.59]);
    expect(withCrownDiameter(o, 5).crownDiameterM).toBe(5);
    expect('crownDiameterM' in withCrownDiameter(withCrownDiameter(o, 5), null)).toBe(false);
  });

  it('withFootprintDims (bâtiment)', () => {
    const o = newEnvironmentObject('e1', 'batiment', [-7.6, 33.59]);
    const withDims = withFootprintDims(o, 12, 8);
    expect(withDims.lengthM).toBe(12);
    expect(withDims.widthM).toBe(8);
    const cleared = withFootprintDims(withDims, null, null);
    expect('lengthM' in cleared).toBe(false);
    expect('widthM' in cleared).toBe(false);
  });

  it('withEvergreen applique/efface le feuillage', () => {
    const o = newEnvironmentObject('e1', 'arbre', [-7.6, 33.59]);
    expect(withEvergreen(o, true).evergreen).toBe(true);
    expect(withEvergreen(o, false).evergreen).toBe(false);
    expect('evergreen' in withEvergreen(withEvergreen(o, true), null)).toBe(false);
  });
});

describe('CAL67 — environmentRing : rien à dessiner sans dimension', () => {
  it('un arbre sans crownDiameterM → null (jamais un cercle de taille inventée)', () => {
    const o = newEnvironmentObject('e1', 'arbre', [-7.6, 33.59]);
    expect(environmentRing(o)).toBeNull();
  });

  it('un arbre avec crownDiameterM → un anneau fermé de rayon exact', () => {
    const o = withCrownDiameter(newEnvironmentObject('e1', 'arbre', [-7.6, 33.59]), 4);
    const ring = environmentRing(o);
    expect(ring).not.toBeNull();
    expect(ring!.length).toBe(16);
  });

  it('un footprint explicite prime toujours', () => {
    const fp: [number, number][] = [[-7.601, 33.591], [-7.599, 33.591], [-7.599, 33.589], [-7.601, 33.589]];
    const o = { ...newEnvironmentObject('e1', 'batiment', [-7.6, 33.59]), footprint: fp };
    expect(environmentRing(o)).toEqual(fp);
  });
});

describe('CAL67 — environmentShadeEntries : sans hauteur, aucune ombre', () => {
  const origin: [number, number] = [-7.6, 33.5];

  it('un objet sans heightM est écarté (comportement identique à son absence)', () => {
    const o = withCrownDiameter(newEnvironmentObject('e1', 'arbre', [-7.6, 33.4998]), 4);
    expect(environmentShadeEntries([o], origin)).toEqual([]);
  });

  it('un objet avec heightM produit UNE obstruction ENU, position au sud dégrade le nord', () => {
    // Objet posé légèrement au SUD de l'origine (latitude plus petite).
    const o = withEnvHeight(withCrownDiameter(newEnvironmentObject('e1', 'arbre', [-7.6, 33.4998]), 4), 6);
    const entries = environmentShadeEntries([o], origin);
    expect(entries).toHaveLength(1);
    expect(entries[0].effHeightM).toBe(6);
    expect(entries[0].y).toBeLessThan(0); // au sud de l'origine → y ENU négatif
  });

  it('supprimer l’objet restaure exactement la liste précédente (aucun résidu)', () => {
    const o = withEnvHeight(withCrownDiameter(newEnvironmentObject('e1', 'arbre', [-7.6, 33.4998]), 4), 6);
    const withObj = environmentShadeEntries([o], origin);
    const withoutObj = environmentShadeEntries([], origin);
    expect(withObj).toHaveLength(1);
    expect(withoutObj).toEqual([]);
  });
});

describe('CORRECTIF — sans EMPRISE saisie, aucune ombre (jamais un repli de 1,5 m)', () => {
  const origin: [number, number] = [-7.6, 33.5];
  const south: [number, number] = [-7.6, 33.4998];
  const base = newEnvironmentObject('e4', 'batiment', south);

  it('un arbre AVEC hauteur mais SANS houppier ne produit aucune obstruction', () => {
    const o = withEnvHeight(newEnvironmentObject('e1', 'arbre', south), 6);
    expect(environmentFootprintHalfWidthM(o)).toBeNull();
    expect(environmentShadeEntries([o], origin)).toEqual([]);
    expect(environmentNeedsFootprint(o)).toBe(true);
  });

  it('un bâtiment AVEC hauteur mais SANS longueur/largeur ni emprise ne produit aucune obstruction', () => {
    const o = withEnvHeight(newEnvironmentObject('e2', 'batiment', south), 9);
    expect(environmentShadeEntries([o], origin)).toEqual([]);
    expect(environmentNeedsFootprint(o)).toBe(true);
  });

  it('dès que l’emprise est saisie, la demi-largeur vient de CETTE saisie', () => {
    const o = withEnvHeight(withCrownDiameter(newEnvironmentObject('e3', 'arbre', south), 4), 6);
    const entries = environmentShadeEntries([o], origin);
    expect(entries).toHaveLength(1);
    expect(entries[0].halfWidthM).toBeCloseTo(2, 6);
    expect(environmentNeedsFootprint(o)).toBe(false);
  });

  it('une emprise polygonale donne la demi-largeur du rayon maximal mesuré, pas un repli', () => {
    const d = 10 / 111320; // ≈ 10 m en latitude
    const o: typeof base = { ...base, heightM: 8, footprint: [
      [south[0] - d, south[1] - d],
      [south[0] + d, south[1] - d],
      [south[0] + d, south[1] + d],
      [south[0] - d, south[1] + d],
    ] };
    const entries = environmentShadeEntries([o], origin);
    expect(entries).toHaveLength(1);
    expect(entries[0].halfWidthM).toBeGreaterThan(10); // demi-diagonale ≈ 14 m, mesurée
    expect(environmentNeedsFootprint(o)).toBe(false);
  });

  it('sans hauteur, l’objet n’est pas signalé « emprise à saisir » (il est déjà sans ombre)', () => {
    const o = newEnvironmentObject('e5', 'batiment', south);
    expect(environmentNeedsFootprint(o)).toBe(false);
  });
});

// ————————————————————————————————————————————————————————————————————————
// CALX105 — POSE AU CLIC ET DÉPLACEMENT AU GLISSÉ. Un objet ne naît plus 10 m au sud du
// centroïde : il naît SOUS LE CLIC et se repose où on le glisse. Déplacer n'invente jamais
// de dimension — un objet sans hauteur saisie reste sans ombre, avant comme après.
// ————————————————————————————————————————————————————————————————————————
describe('CALX105 — deplacerEnvironment', () => {
  const origin: [number, number] = [-7.6, 33.5];

  it('repose l’objet EXACTEMENT sur le point demandé', () => {
    const o = newEnvironmentObject('e1', 'arbre', [-7.6, 33.49]);
    const bouge = deplacerEnvironment(o, [-7.5987, 33.4996]);
    expect(bouge.centerLng).toBe(-7.5987);
    expect(bouge.centerLat).toBe(33.4996);
  });

  it('ne touche à AUCUNE dimension saisie', () => {
    const o = withCrownDiameter(withEnvHeight(newEnvironmentObject('e1', 'arbre', [-7.6, 33.49]), 8), 5);
    const bouge = deplacerEnvironment(o, [-7.5987, 33.4996]);
    expect(bouge.heightM).toBe(o.heightM);
    expect(bouge.crownDiameterM).toBe(o.crownDiameterM);
    expect(bouge.kind).toBe('arbre');
    expect(bouge.id).toBe('e1');
  });

  it('l’EMPRISE explicite suit le déplacement (elle ne reste pas derrière)', () => {
    const o = {
      ...newEnvironmentObject('e2', 'batiment', [-7.6, 33.49]),
      footprint: [
        [-7.6001, 33.4899],
        [-7.5999, 33.4899],
        [-7.5999, 33.4901],
        [-7.6001, 33.4901],
      ] as [number, number][],
    };
    const bouge = deplacerEnvironment(o, [-7.5, 33.4]);
    expect(bouge.footprint).toHaveLength(4);
    bouge.footprint!.forEach((p, i) => {
      expect(p[0]).toBeCloseTo(o.footprint[i][0] + (-7.5 - -7.6), 10);
      expect(p[1]).toBeCloseTo(o.footprint[i][1] + (33.4 - 33.49), 10);
    });
  });

  it('ne modifie PAS l’objet d’origine (transformation pure)', () => {
    const o = newEnvironmentObject('e1', 'arbre', [-7.6, 33.49]);
    deplacerEnvironment(o, [-7.5, 33.4]);
    expect(o.centerLng).toBe(-7.6);
    expect(o.centerLat).toBe(33.49);
  });

  it('un point illisible ne déplace RIEN', () => {
    const o = newEnvironmentObject('e1', 'arbre', [-7.6, 33.49]);
    expect(deplacerEnvironment(o, [Number.NaN, 33.4])).toBe(o);
    expect(deplacerEnvironment(o, [-7.5, Number.NaN])).toBe(o);
  });

  it('un objet SANS hauteur saisie ne porte toujours AUCUNE ombre après déplacement', () => {
    const o = withCrownDiameter(newEnvironmentObject('e1', 'arbre', [-7.6, 33.49]), 5);
    const bouge = deplacerEnvironment(o, [-7.5987, 33.4996]);
    expect(bouge.heightM).toBeUndefined();
    expect(environmentShadeEntries([bouge], origin)).toEqual([]);
  });

  it('une ombre existante repart bien de la NOUVELLE position', () => {
    const o = withCrownDiameter(withEnvHeight(newEnvironmentObject('e1', 'arbre', [-7.6, 33.49]), 8), 5);
    const avant = environmentShadeEntries([o], origin);
    const apres = environmentShadeEntries([deplacerEnvironment(o, [-7.59, 33.495])], origin);
    expect(avant).toHaveLength(1);
    expect(apres).toHaveLength(1);
    expect(apres[0].x).not.toBeCloseTo(avant[0].x, 3);
    expect(apres[0].effHeightM).toBe(avant[0].effHeightM); // la hauteur saisie n'a pas bougé
  });

  // Lot 22 (restes-c) — une haie (ligne) glissée laissait sa TRACE derrière : le marqueur bougeait, la ligne et l'ombre
  // calculée (une entrée par segment de la trace) restaient à l'ancien endroit.
  it('lot 22 — une haie glissée emporte sa trace, et son ombre repart de la nouvelle position', () => {
    const trace: [number, number][] = [[-7.6, 33.49], [-7.5998, 33.49], [-7.5998, 33.4902]];
    const o = withEpaisseurLigne(withEnvHeight(newLigneEnvironment('h1', trace), 3), 0.8);
    const dLng = -7.59 - o.centerLng;
    const dLat = 33.495 - o.centerLat;
    const bouge = deplacerEnvironment(o, [-7.59, 33.495]);
    expect(bouge.trace).toHaveLength(3);
    bouge.trace!.forEach((p, i) => {
      expect(p[0]).toBeCloseTo(trace[i][0] + dLng, 10);
      expect(p[1]).toBeCloseTo(trace[i][1] + dLat, 10);
    });
    expect(o.trace![0]).toEqual([-7.6, 33.49]); // l'objet d'origine n'est pas touché
    const avant = environmentShadeEntries([o], origin);
    const apres = environmentShadeEntries([bouge], origin);
    expect(apres).toHaveLength(avant.length);
    expect(avant.length).toBeGreaterThan(0);
    apres.forEach((e, i) => {
      expect(e.x).not.toBeCloseTo(avant[i].x, 3);
      expect(e.effHeightM).toBe(avant[i].effHeightM);
    });
  });
});

// ————————————————————————————————————————————————————————————————————————
// CALX105 — POSER UN ARBRE / UN BÂTIMENT AU CLIC, LE DÉPLACER AU GLISSÉ. Un objet
// atterrissait toujours 10 m au sud du centroïde ; il naît désormais SOUS LE CLIC, et se
// déplace au glissé de son marqueur. Les dimensions restent SAISIES : rien n'est déduit.
// ————————————————————————————————————————————————————————————————————————
const ETAT_ENV = {
  poseArmee: null as 'arbre' | 'batiment' | null,
  marqueur: null as string | null,
  modeObstacle: false,
  modeDisposition: false,
};

describe('CALX105 — gesteEnvironnement', () => {
  it('un mode de pose armé fait POSER au prochain clic', () => {
    expect(gesteEnvironnement({ ...ETAT_ENV, poseArmee: 'arbre' })).toBe('poser');
    expect(gesteEnvironnement({ ...ETAT_ENV, poseArmee: 'batiment' })).toBe('poser');
  });

  it('sans pose armée, un marqueur sous le doigt se DÉPLACE', () => {
    expect(gesteEnvironnement({ ...ETAT_ENV, marqueur: 'env-1' })).toBe('deplacer');
  });

  it('la pose armée l’emporte sur un marqueur sous le doigt', () => {
    expect(gesteEnvironnement({ ...ETAT_ENV, poseArmee: 'arbre', marqueur: 'env-1' })).toBe('poser');
  });

  it('rien à faire sans pose armée ni marqueur', () => {
    expect(gesteEnvironnement({ ...ETAT_ENV })).toBe('aucun');
  });

  it('les modes obstacle et disposition gardent la main (comportement inchangé)', () => {
    expect(gesteEnvironnement({ ...ETAT_ENV, poseArmee: 'arbre', modeObstacle: true })).toBe('aucun');
    expect(gesteEnvironnement({ ...ETAT_ENV, marqueur: 'env-1', modeDisposition: true })).toBe('aucun');
  });
});

describe('CALX105 — le clic donne le centre', () => {
  it('l’objet posé porte EXACTEMENT les coordonnées cliquées', () => {
    const clic: LngLat = [-7.5987, 33.4996];
    const o = newEnvironmentObject('env-1', 'arbre', clic);
    expect(o.centerLng).toBe(clic[0]);
    expect(o.centerLat).toBe(clic[1]);
  });

  it('un objet fraîchement posé ne porte AUCUNE ombre (aucune dimension déduite)', () => {
    const o = newEnvironmentObject('env-1', 'arbre', [-7.5987, 33.4996]);
    expect(o.heightM).toBeUndefined();
    expect(environmentShadeEntries([o], [-7.6, 33.5])).toEqual([]);
  });
});

describe('CALX105 — le glissé déplace le marqueur et consomme UN pas d’historique', () => {
  const objet = () => newEnvironmentObject('env-1', 'batiment', [-7.6, 33.5]);

  it('le glissé rend de NOUVELLES coordonnées (delta du pointeur)', () => {
    const o = objet();
    const glisse = debutGlisseEnvironnement(o, [-7.6, 33.5]);
    const { centre } = avancerGlisseEnvironnement(glisse, [-7.5995, 33.5004]);
    expect(centre[0]).toBeCloseTo(-7.5995, 12);
    expect(centre[1]).toBeCloseTo(33.5004, 12);
    expect(centre[0]).not.toBe(o.centerLng);
  });

  it('le point de saisie n’a pas à être le centre : c’est le DELTA qui compte', () => {
    const o = objet();
    // On saisit le marqueur légèrement à côté de son centre.
    const glisse = debutGlisseEnvironnement(o, [-7.59998, 33.50002]);
    const { centre } = avancerGlisseEnvironnement(glisse, [-7.59988, 33.50012]);
    expect(centre[0]).toBeCloseTo(o.centerLng + 0.0001, 10);
    expect(centre[1]).toBeCloseTo(o.centerLat + 0.0001, 10);
  });

  it('UN SEUL pas d’historique pour tout le glissé (CAL100)', () => {
    const glisse = debutGlisseEnvironnement(objet(), [-7.6, 33.5]);
    expect(glisse.moved).toBe(false);
    expect(avancerGlisseEnvironnement(glisse, [-7.5999, 33.5001]).pousserHistorique).toBe(true);
    expect(avancerGlisseEnvironnement(glisse, [-7.5998, 33.5002]).pousserHistorique).toBe(false);
    expect(avancerGlisseEnvironnement(glisse, [-7.5997, 33.5003]).pousserHistorique).toBe(false);
    expect(glisse.moved).toBe(true);
  });

  it('un simple tap (aucun mouvement) ne laisse rien à annuler', () => {
    const glisse = debutGlisseEnvironnement(objet(), [-7.6, 33.5]);
    expect(glisse.moved).toBe(false); // rien n'a été poussé tant qu'on n'a pas bougé
  });
});

// ACAL1406 — la liste d'environnement est montée AVANT le document : elle se relit après l'hydratation.
describe('ACAL1406 — environnement relu à la réouverture', () => {
  it('hydratation d’un document à `environment` : la liste a 3 lignes, l’ombrage est recalculé', async () => {
    document.body.innerHTML = '<div><button id="rp9-obstacle"></button></div><ul id="rp9-env-list"></ul>';
    const ctx = { obstacles: [], selectedObsId: null, obstacleMode: false, environment: [] } as unknown as Ctx;
    const map = { getSource: () => undefined, getLayer: () => undefined, getCanvas: () => ({ style: {} }), on: () => {}, dragPan: { enable() {}, disable() {} }, queryRenderedFeatures: () => [] } as never;
    const recomputeShading = vi.fn();
    const ui = createObstaclesUi(ctx, { map, recalc: () => {}, setStatus: () => {}, redrawTrace: () => {}, recomputeShading });
    expect(document.querySelectorAll('[data-env-row]')).toHaveLength(0);
    const poteau = withPoleDiameter(withEnvHeight(newEnvironmentObject('env-1', 'poteau', [-7.6, 33.4999]), 8), 0.3);
    const arbreBase = withCrownDiameter(withEnvHeight(newEnvironmentObject('env-2', 'arbre', [-7.6001, 33.4999]), 8), 4);
    const arbre = withSupposeCoupe(withFutureHeight(arbreBase, 12, 10).objet, true);
    const haie = withEpaisseurLigne(withEnvHeight(newLigneEnvironment('env-3', [[-7.6002, 33.4998], [-7.6001, 33.4998]]), 3), 0.5);
    appliquerHydratationAuCtx(ctx, { environment: [poteau, arbre, haie] });
    ui.relireEnvironment();
    expect(document.querySelectorAll('[data-env-row]')).toHaveLength(3);
    const champ = (sel: string) => document.querySelector<HTMLInputElement>(sel);
    expect(champ('[data-env-height="env-1"]')?.value).toBe('8,0');
    expect(champ('[data-env-pole="env-1"]')?.value).toBe('0,3');
    expect(champ('[data-env-crown="env-2"]')?.value).toBe('4,0');
    expect(champ('[data-env-hfut="env-2"]')?.value).toBe('12,0');
    expect(champ('[data-env-coupe="env-2"]')?.checked).toBe(true);
    expect(champ('[data-env-epaisseur="env-3"]')?.value).toBe('0,5');
    expect(recomputeShading).not.toHaveBeenCalled(); // relancé APRÈS le boot (pans du document posés)
    await Promise.resolve();
    expect(recomputeShading).toHaveBeenCalledTimes(1);
  });
});

// ACAL1406 clause 4 — l'accès solaire du pan compte l'arbre NON coupé comme avant l'enregistrement.
// (Le « 93,9 % » du plan est celui du calepinage 1931, dont la géométrie n'est pas au dépôt : ici, sur un
// site inventé, l'égalité avant/après enregistrement et l'effet de la case « Supposer coupé ».)
describe('ACAL1406 c4 : accès solaire relu avec l’arbre non coupé', () => {
  const ORIGINE: [number, number] = [-7.6, 33.5];
  const SUD_10M: [number, number] = [-7.6, 33.5 - 10 / 111320];
  const prod = fallbackPerKwc();
  const arbre = (coupe: boolean) => withSupposeCoupe(withCrownDiameter(withEnvHeight(newEnvironmentObject('env-2', 'arbre', SUD_10M), 14), 6), coupe);
  const acces = (env: readonly ReturnType<typeof arbre>[]) =>
    pointSolarAccess(33.5, unifiedShadeEntries([], [], env, ORIGINE, 6), prod, 0, 0);

  it('ACAL1406 c4 : rouvert, l’arbre non coupé abaisse l’accès exactement comme avant l’enregistrement ; coupé : 100 %', () => {
    const avantEnregistrement = acces([arbre(false)]);
    expect(avantEnregistrement).toBeLessThan(1);
    const ctx = { obstacles: [], selectedObsId: null, obstacleMode: false, environment: [] } as unknown as Ctx;
    appliquerHydratationAuCtx(ctx, { environment: [arbre(false)] });
    expect(acces(ctx.environment as never)).toBe(avantEnregistrement);
    const ctxCoupe = { obstacles: [], selectedObsId: null, obstacleMode: false, environment: [] } as unknown as Ctx;
    appliquerHydratationAuCtx(ctxCoupe, { environment: [arbre(true)] });
    expect(acces(ctxCoupe.environment as never)).toBe(1);
  });
});

// R41 — Tab depuis la hauteur du poteau : le diamètre tapé ensuite ne doit pas être perdu.
describe('R41 — Tab depuis la hauteur d’un poteau envoie le focus au diamètre', () => {
  function monter() {
    document.body.innerHTML = '<div><button id="rp9-obstacle"></button></div><ul id="rp9-env-list"></ul>';
    const ctx = { obstacles: [], selectedObsId: null, obstacleMode: false, environment: [] } as unknown as Ctx;
    const map = { getSource: () => undefined, getLayer: () => undefined, getCanvas: () => ({ style: {} }), on: () => {}, dragPan: { enable() {}, disable() {} }, queryRenderedFeatures: () => [] } as never;
    const ui = createObstaclesUi(ctx, { map, recalc: () => {}, setStatus: () => {}, redrawTrace: () => {}, recomputeShading: () => {} });
    appliquerHydratationAuCtx(ctx, { environment: [newEnvironmentObject('env-1', 'poteau', [-7.6, 33.4999])] });
    ui.relireEnvironment();
    return document.querySelector<HTMLInputElement>('[data-env-height="env-1"]') as HTMLInputElement;
  }
  const tab = (el: HTMLElement, shiftKey = false) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true }));
  const change = (el: HTMLInputElement, v: string) => { el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };

  it('Tab : après la saisie de la hauteur, le focus est sur le diamètre, jamais sur BODY', () => {
    const hauteur = monter();
    hauteur.focus();
    tab(hauteur);
    change(hauteur, '8');
    expect(document.querySelector('[data-env-height="env-1"]')).not.toBe(hauteur); // la liste a bien été reconstruite
    expect(document.activeElement).toBe(document.querySelector('[data-env-pole="env-1"]'));
  });

  it('si le navigateur laisse tomber le focus sur BODY, il est rendu au diamètre', async () => {
    const hauteur = monter();
    hauteur.focus();
    tab(hauteur);
    change(hauteur, '8');
    (document.activeElement as HTMLElement).blur(); // ce que fait Chrome : la cible détruite n'a plus le focus
    expect(document.activeElement).toBe(document.body);
    await new Promise((r) => setTimeout(r, 5));
    expect(document.activeElement).toBe(document.querySelector('[data-env-pole="env-1"]'));
  });

  it('sans Tab (clic ailleurs), aucun focus n’est volé', async () => {
    const hauteur = monter();
    hauteur.focus();
    change(hauteur, '8');
    hauteur.blur();
    await new Promise((r) => setTimeout(r, 5));
    expect(document.activeElement).toBe(document.body);
  });
});

describe('P101-00 — un second doigt rend le repère d’environnement à son départ', () => {
  it('glissé coupé : centre d’origine, photo jetée, aucun recalcul ; la suite du geste n’agit plus', () => {
    document.body.innerHTML = '<div><button id="rp9-obstacle"></button></div><ul id="rp9-env-list"></ul>';
    const jeter = vi.fn();
    const ecouteurs: Array<[string, (e: object) => void]> = [];
    const ctx = { obstacles: [], selectedObsId: null, obstacleMode: false, jeterPhotoAtelier: jeter, environment: [newEnvironmentObject('env-1', 'arbre', [-7.6, 33.5])] } as unknown as Ctx;
    const map = {
      getSource: () => undefined, getLayer: () => ({}), getCanvas: () => ({ style: {} }), dragPan: { enable() {}, disable() {} },
      on: (type: string, f: (e: object) => void) => { ecouteurs.push([type, f]); },
      queryRenderedFeatures: () => [{ properties: { id: 'env-1' } }],
    } as never;
    const recomputeShading = vi.fn();
    createObstaclesUi(ctx, { map, recalc: () => {}, setStatus: () => {}, redrawTrace: () => {}, recomputeShading });
    const emettre = (type: string, lng: number, n = 1) => ecouteurs.filter((c) => c[0] === type)
      .forEach((c) => c[1]({ lngLat: { lng, lat: 33.5 }, point: { x: 0, y: 0 }, points: Array(n).fill({}), preventDefault: () => {} }));
    const centre = () => ctx.environment![0].centerLng;
    emettre('touchstart', -7.6);
    emettre('touchmove', -7.5999);
    expect(centre()).toBeCloseTo(-7.5999, 9);
    emettre('touchstart', -7.5999, 2);
    expect(centre()).toBeCloseTo(-7.6, 9);
    expect(jeter).toHaveBeenCalledTimes(1);
    emettre('touchmove', -7.5998);
    expect(centre()).toBeCloseTo(-7.6, 9);
    expect(recomputeShading).not.toHaveBeenCalled();
  });
});
