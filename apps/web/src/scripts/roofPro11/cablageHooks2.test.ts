// @vitest-environment jsdom
// CÂBLAGES du lot 2 (Groupe CALX), seconde passe — MÊME contrat que `cablageLot2.test.ts` :
// chaque fonction prouvée ici existait déjà et n'avait AUCUN appelant ; il manquait la
// ligne qui l'appelle. Ce fichier ne prouve que ces lignes-là, jamais une fonctionnalité
// neuve. Les assertions sur un SOURCE ne portent jamais sur plusieurs lignes à la fois
// (CRLF local).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeMaps, loadTool, setupDom } from '../../../tests/estimatorRuntimePro11.harnais'; // ACAL1641 — l'entrée réelle
import { createRoofTypeSelect } from '../../lib/roofTypeSelect';
import { DEG2M, DEG2RAD } from './constants';
import { type LayoutPlan, type RoofToolApi } from './types';
import { anneauObstacle, anneauxObstruction, type ObstacleEtendu } from './types';
import { TEINTE_ALLEE, poserSourceCellulesSurAllees, teinterAllees, type BufferTeinte } from './teinteAllees';
import {
  ecrireOptimisationDansDocument,
  lireOptimisationDuDocument,
  semerOptimisationDepuisDocument,
} from './optimisationDocument';
import { choixOptimisationCourant, poserChoixOptimisation, poserCibleOptimisation } from './optimizer';
import { LIBELLE_MODE, motifGesteIndisponible, resoudreRaccourci } from './clavier';
import { ID_INFO_BULLE_OMBRAGE, creerInfoBulleOmbrage } from './infoBulleOmbrage';
import { fondDuDocument, motifFondRefuse, semerFondDepuisDocument } from './fondDocument';
import { type Ctx } from './context';
import { createShadingUi, matriceOmbrageDesSources } from './shadingUi'; // ACAL1641, ACAL1532
import * as shadingEngine from '../../lib/shadingEngine'; // ACAL2051 — l'accès par module rendu illisible
import { hydrateFromDevis, serializeLayout } from './prefill'; // ACAL1532
import { appliquerHydratationAuCtx } from './hydratation'; // ACAL1532
import { createOptimizer } from './optimizer'; import { montagePlat } from './montageOptimiseur.testutil'; import { ptM, rectRing } from './harnaisAtelier'; // rejeu 18, rejeu 23
import { remettreSurLePlan } from './panExistant'; import { createLayoutState } from '../../lib/layoutVariability'; // rejeu 18
import { buildAffectationColoring } from './scene3d'; // ACAL1641
import { brancherSurvolModules, poserAffectationChaines } from './survolModules'; // ACAL1641 — survol joué
import { afficherCauseGlisse } from './silhouetteGlisse'; // E110-13
import { numeroterDocument, poserEtiquettesNumeros, registreAtelier } from './numerotation'; // ACAL1641 — pose à obstacle relue

// ACAL1641 — le contexte de la VRAIE entrée (`initRoofToolPro8`) : sans WebGL en jsdom, on relève le `ctx` passé à la scène.
const entree: { ctx: Ctx | null } = { ctx: null };
vi.mock('./scene3d', async (orig) => {
  const reel = await orig<typeof import('./scene3d')>();
  return { ...reel, createScene3d: (ctx: Ctx, ...r: unknown[]) => { entree.ctx = ctx; return (reel.createScene3d as (...x: unknown[]) => unknown)(ctx, ...r); } };
});

/** Les SOURCES câblés ici (pages à effets de bord, non importables en test). Chemins
 *  depuis le dossier de travail (`apps/web`), comme `cablageLot2.test.ts`. */
function source(chemin: string): string {
  return readFileSync(resolve(process.cwd(), chemin), 'utf8');
}
const SOURCE_ENTREE = source('src/scripts/roof-tool-pro11.ts');
const SOURCE_SCENE = source('src/scripts/roofPro11/scene3d.ts');
const SOURCE_PREFILL_FOND = source('src/scripts/roofPro11/prefill.ts');

describe('CALX103/CALX104 câblage — le pavage évite la FORME réelle, plus la boîte', () => {
  const cercle: ObstacleEtendu = {
    id: 'obs-1',
    centerLng: -7.6,
    centerLat: 33.59,
    lengthM: 4,
    widthM: 4,
    forme: 'cercle',
    rayonM: 2,
  };
  const rectangle: ObstacleEtendu = {
    id: 'obs-2',
    centerLng: -7.601,
    centerLat: 33.591,
    lengthM: 2,
    widthM: 1,
  };

  it('un disque rend son anneau dessiné, un rectangle son anneau historique', () => {
    const anneaux = anneauxObstruction([cercle, rectangle]);
    expect(anneaux).toHaveLength(2);
    // Le disque n'est PLUS un quadrilatère : c'est là tout l'intérêt du câblage.
    expect(anneaux[0].length).toBeGreaterThan(4);
    expect(anneaux[0]).toEqual(anneauObstacle(cercle));
    // ÉQUIVALENCE : sans forme saisie, exactement l'anneau d'avant.
    expect(anneaux[1]).toEqual(anneauObstacle(rectangle));
    expect(anneaux[1]).toHaveLength(4);
  });

  it('l’entrée passe les obstacles par `anneauxObstruction` (et plus par `obstacleRing`)', () => {
    expect(SOURCE_ENTREE).toContain('...anneauxObstruction(obstaclesSurLeToit(obstaclesDuPan(ctx), pansDuToit(ctx))), // CALX103/104 câblage'); // ACAL2143 — hors du toit : ne retire rien
    expect(SOURCE_ENTREE).not.toContain('...obstacles.map(obstacleRing),');
  });
});

describe('CALX403 câblage — les modules en travers d’une allée sont nommés puis teintés', () => {
  /** Un buffer `instanceColor` minimal : on note qui a été peint et avec quoi. */
  function buffer(): BufferTeinte & { peints: Map<number, [number, number, number]> } {
    const peints = new Map<number, [number, number, number]>();
    return {
      peints,
      needsUpdate: false,
      setXYZ(i: number, x: number, y: number, z: number) {
        peints.set(i, [x, y, z]);
      },
    };
  }

  function ctxNu(): Ctx {
    return {} as unknown as Ctx;
  }

  it('sans source déposée, la scène n’est PAS touchée (comportement d’aujourd’hui)', () => {
    const buf = buffer();
    expect(teinterAllees(ctxNu(), { instanceColor: buf }, [0, 1, 2])).toBe(0);
    expect(buf.peints.size).toBe(0);
    expect(buf.needsUpdate).toBe(false);
  });

  it('seules les instances dont la CELLULE est sur une allée prennent la teinte', () => {
    const ctx = ctxNu();
    poserSourceCellulesSurAllees(ctx, () => [7, 9]);
    const buf = buffer();
    // instance 0 → cellule 7 (sur allée), 1 → 8, 2 → 9 (sur allée), 3 → 10
    expect(teinterAllees(ctx, { instanceColor: buf }, [7, 8, 9, 10])).toBe(2);
    expect([...buf.peints.keys()].sort()).toEqual([0, 2]);
    expect(buf.peints.get(0)).toEqual([TEINTE_ALLEE.r, TEINTE_ALLEE.g, TEINTE_ALLEE.b]);
    // Les autres instances ne sont pas remises à blanc : ce module n’efface le
    // surlignage de personne.
    expect(buf.peints.has(1)).toBe(false);
    expect(buf.needsUpdate).toBe(true);
  });

  it('une source qui jette, ou une allée vide, ne teinte RIEN (jamais un module au hasard)', () => {
    const ctx = ctxNu();
    poserSourceCellulesSurAllees(ctx, () => {
      throw new Error('source cassée');
    });
    expect(teinterAllees(ctx, { instanceColor: buffer() }, [0, 1])).toBe(0);
    poserSourceCellulesSurAllees(ctx, () => []);
    expect(teinterAllees(ctx, { instanceColor: buffer() }, [0, 1])).toBe(0);
    poserSourceCellulesSurAllees(ctx, null);
    expect(teinterAllees(ctx, { instanceColor: buffer() }, [0, 1])).toBe(0);
  });

  it('sans mesh (ou sans instance), la fonction ne fait rien plutôt que de jeter', () => {
    const ctx = ctxNu();
    poserSourceCellulesSurAllees(ctx, () => [0]);
    expect(teinterAllees(ctx, null, [0])).toBe(0);
    expect(teinterAllees(ctx, { instanceColor: null }, [0])).toBe(0);
    expect(teinterAllees(ctx, { instanceColor: buffer() }, [])).toBe(0);
  });

  it('l’entrée donne ses modules posés à `obstaclesUi` et sa source de teinte à la scène', () => {
    expect(SOURCE_ENTREE).toContain('modulesPoses: () => modulesPosesPourAllees(), // CALX403 câblage');
    expect(SOURCE_ENTREE).toContain('poserSourceCellulesSurAllees(ctx, () => cellulesSurAlleesCourantes()); // CALX403 câblage');
    // Le repère d'un module posé est CELUI DU DOCUMENT (CALX111), pas un index maison.
    expect(SOURCE_ENTREE).toContain('etiquette(modulesAffiches(registreAtelier.modules(panId), registreAtelier.convention(panId), numerosGardes(panId))[rang]');
  });

  it('la scène appelle la teinte sur le buffer d’instances de la zone ACTIVE', () => {
    expect(SOURCE_SCENE).toContain('teinterAllees(ctx, panelIM, panelCellIndices); // CALX403 câblage');
  });
});

describe('CALX114 câblage — l’objectif d’optimisation survit au rechargement', () => {
  // État de MODULE partagé (`optimizer.ts`) : on le remet à neuf après chaque cas, sans
  // quoi l'objectif d'un test déborderait sur le suivant.
  afterEach(() => poserChoixOptimisation(null));

  const SOURCE_PREFILL = source('src/scripts/roofPro11/prefill.ts');

  it('aucun objectif saisi ⇒ AUCUNE clé (document d’hier, octet pour octet)', () => {
    poserChoixOptimisation(null);
    const doc: Record<string, unknown> = { version: 2, zones: [] };
    expect(ecrireOptimisationDansDocument(doc)).toBe(false);
    expect('optimisation' in doc).toBe(false);
  });

  it('l’objectif choisi à l’écran est ÉCRIT, puis relu à l’ouverture suivante', () => {
    poserChoixOptimisation({ priorite: 'faitage' });
    poserCibleOptimisation('compte');
    const doc: Record<string, unknown> = { version: 2, zones: [] };
    expect(ecrireOptimisationDansDocument(doc)).toBe(true);
    expect(doc.optimisation).toEqual({ priorite: 'faitage', cible: 'compte' });

    // Rechargement : l'optimiseur repart de zéro, le document le re-sème.
    poserChoixOptimisation(null);
    expect(choixOptimisationCourant()).toBeNull();
    expect(semerOptimisationDepuisDocument(doc)).toEqual({ priorite: 'faitage', cible: 'compte' });
    expect(choixOptimisationCourant()).toEqual({ priorite: 'faitage', cible: 'compte' });
  });

  it('le document écrit est une COPIE : le modifier ne touche pas l’optimiseur', () => {
    poserCibleOptimisation('kwc');
    const doc: Record<string, unknown> = {};
    ecrireOptimisationDansDocument(doc);
    (doc.optimisation as Record<string, unknown>).cible = 'energie';
    expect(choixOptimisationCourant()).toEqual({ cible: 'kwc' });
  });

  it('rouvrir un document SANS objectif efface celui du dossier précédent', () => {
    poserCibleOptimisation('ombrage');
    expect(semerOptimisationDepuisDocument({ version: 2, zones: [] })).toBeNull();
    expect(choixOptimisationCourant()).toBeNull();
  });

  it('un fragment qui n’est pas un objet est IGNORÉ (jamais traduit en objectif)', () => {
    for (const brut of [null, undefined, 'energie', 42, ['energie']]) {
      expect(lireOptimisationDuDocument({ optimisation: brut })).toBeNull();
    }
    // Une cible HORS contrat est déposée telle quelle : c'est `resoudreCibleOptimisation`
    // qui la refuse en la nommant, pas ce module qui la remplace.
    expect(semerOptimisationDepuisDocument({ optimisation: { cible: 'zzz' } })).toEqual({ cible: 'zzz' });
  });

  it('`prefill.ts` porte les DEUX lignes d’appel (lecture et écriture)', () => {
    expect(SOURCE_PREFILL).toContain('semerOptimisationDepuisDocument(json); // CALX114 câblage');
    expect(SOURCE_PREFILL).toContain('ecrireOptimisationDansDocument(layout, ctx.documentRelu); // CALX114 câblage'); // ACAL1970 — + le document relu
  });
});

describe('CALX128 câblage — le plan clavier suit l’outil réellement actif', () => {
  it('les gestes de MESURE sont enregistrés auprès de `mapDraw`', () => {
    expect(SOURCE_ENTREE).toContain(
      "mapDraw.enregistrerGestesClavier('mesure', gestesMesure(mesureUi, mapDraw.curseurClavier)); // CALX128 câblage",
    );
  });

  it('le mode est DÉDUIT de l’état de l’atelier, jamais mémorisé à part', () => {
    expect(SOURCE_ENTREE).toContain("if (mesureUi.isActive()) return 'mesure';");
    expect(SOURCE_ENTREE).toContain("if (ctx.obstacleMode) return ctx.pendingZoneNature ? 'zone' : 'obstacle';");
    expect(SOURCE_ENTREE).toContain('mapDraw.setModeClavier(modeClavierCourant()); // CALX128 câblage');
  });

  it('la synchronisation passe en CAPTURE (avant le dispatcher de `mapDraw`)', () => {
    expect(SOURCE_ENTREE).toContain("document.addEventListener('keydown', syncModeClavier, true);");
  });

  it('changer de mode change RÉELLEMENT ce qu’une frappe résout', () => {
    // La même flèche est du plan dans les deux modes, mais l'aide (et donc le refus)
    // NOMME le mode : c'est bien `setModeClavier` qui décide, pas un hasard.
    const flecheEnMesure = resoudreRaccourci({ key: 'ArrowUp' }, 'mesure');
    const flecheEnObstacle = resoudreRaccourci({ key: 'ArrowUp' }, 'obstacle');
    expect(flecheEnMesure).not.toBeNull();
    // Obstacles et zones n'ont pas de jeu de gestes de PLAN (flèches, cardinaux…) : pour ces
    // gestes `mapDraw` annonce l'indisponibilité — jamais un geste inventé ici, jamais un
    // silence. Seul Échap fait quelque chose dans ces modes (il quitte l'outil, table
    // `raccourcisAtelier`, testé dans `obstaclesUi.test.ts`) : il ne passe pas par ce plan.
    if (flecheEnObstacle) {
      expect(motifGesteIndisponible(flecheEnObstacle, 'obstacle')).toContain(LIBELLE_MODE.obstacle);
      expect(motifGesteIndisponible(flecheEnObstacle, 'mesure')).toContain(LIBELLE_MODE.mesure);
    }
  });
});

describe('CALX99 câblage — un azimut pris sur une arête RE-POSE le pavage', () => {
  it('`redraw` appelle la même re-résolution qu’un bouton cardinal', () => {
    expect(SOURCE_ENTREE).toContain("if (roofType === 'pitched' && closed) { pitchedRecompute();");
  });
});

describe('CALX122 câblage — l’ombrage d’un module s’affiche au survol', () => {
  afterEach(() => {
    document.getElementById(ID_INFO_BULLE_OMBRAGE)?.remove();
  });

  it('crée son propre `div` (la page hôte n’en fournit aucun)', () => {
    const bulle = creerInfoBulleOmbrage();
    const el = bulle.element();
    expect(el).not.toBeNull();
    expect(el?.id).toBe(ID_INFO_BULLE_OMBRAGE);
    expect(el?.getAttribute('role')).toBe('status');
    // Rien n'est survolé au départ : elle est cachée, pas vide-et-visible.
    expect(el?.hidden).toBe(true);
    expect(bulle.texte()).toBe('');
  });

  it('ACAL729 : la bulle a un fond, un texte contrasté et un filet, en clair comme en sombre (lisible sur panneau noir)', () => {
    const classes = (creerInfoBulleOmbrage().element()?.className ?? '').split(/\s+/);
    // Clair : fond blanc dense + texte `#0c1335` ; sombre (`.dark`) : fond `#0c1335` 0,82 + texte `#f3f5fb`.
    expect(classes).toContain('bg-[rgba(255,255,255,0.92)]');
    expect(classes).toContain('text-[#0c1335]');
    expect(classes).toContain('[.dark_&]:bg-[rgba(12,19,53,0.82)]');
    expect(classes).toContain('[.dark_&]:text-[#f3f5fb]');
    // Filet, ombre, rayon : la pièce se détache du panneau qu'elle recouvre.
    for (const c of ['border', 'shadow-lg', 'rounded-xl', 'border-[rgba(12,19,53,0.14)]', '[.dark_&]:border-[rgba(255,255,255,0.16)]']) {
      expect(classes).toContain(c);
    }
    // Pas de fond transparent, texte de 12 px (`text-xs`) au moins.
    expect(classes).not.toContain('bg-transparent');
    expect(classes).toContain('text-xs');
  });

  it('un seul `div` pour tout l’atelier (deux créations le réutilisent)', () => {
    const a = creerInfoBulleOmbrage();
    const b = creerInfoBulleOmbrage();
    expect(b.element()).toBe(a.element());
    expect(document.querySelectorAll(`#${ID_INFO_BULLE_OMBRAGE}`)).toHaveLength(1);
  });

  it('affiche EXACTEMENT le texte donné — y compris « non renseigné »', () => {
    const bulle = creerInfoBulleOmbrage();
    // C'est `moduleShadeTooltip` qui produit cette phrase quand aucune obstruction n'est
    // saisie : l'info-bulle la DIT au lieu d'afficher un chiffre.
    const absente = 'Ombrage : non renseigné — aucune obstruction n’a été saisie.';
    expect(bulle.montrer(absente, 100, 200)).toBe(true);
    expect(bulle.texte()).toBe(absente);
    expect(bulle.element()?.hidden).toBe(false);
  });

  it('un module hors plan (texte null) la CACHE, il n’affiche pas « 0 »', () => {
    const bulle = creerInfoBulleOmbrage();
    bulle.montrer('Ombrage : aucune heure masquée pour ce module.', 10, 10);
    expect(bulle.montrer(null, 10, 10)).toBe(false);
    expect(bulle.texte()).toBe('');
    expect(bulle.element()?.hidden).toBe(true);
    // Une chaîne blanche vaut une absence, pas une bulle vide.
    expect(bulle.montrer('   ', 10, 10)).toBe(false);
  });

  it('l’entrée l’alimente avec la cellule SURVOLÉE et le texte de `shadingUi`', () => {
    // ACAL1641 — la fermeture vit dans `survolModules.ts` (jouée par le test ACAL1641 plus bas) ; l'entrée la branche.
    expect(SOURCE_ENTREE).toContain('brancherSurvolModules(map, ctx, (p) => layoutEditor.layoutPanelAt(p as maplibregl.Point), shadingUi.moduleShadeTooltip, infoBulleOmbrage);');
    const survol = source('src/scripts/roofPro11/survolModules.ts');
    expect(survol).toContain('const c = cellule(e.point);');
    expect(survol).toContain("map.on('mouseout', () => bulle.cacher());");
    // Le hit-test est exposé par l'éditeur (interface, append-only).
    const editeur = source('src/scripts/roofPro11/layoutEditor.ts');
    expect(editeur).toContain('layoutPanelAt, // CALX122 câblage');
  });
});

describe('CALX111 câblage — la vue 2D lit les numéros du pan actif', () => {
  it('l’entrée publie le pan ACTIF sur son API', () => {
    expect(SOURCE_ENTREE).toContain("panActifId: () => ctx.activeAreaId ?? '', // CALX111 câblage");
  });
});

describe('CALX107 câblage — un dossier rouvert retrouve son calque de fond', () => {
  afterEach(() => semerFondDepuisDocument(null));

  it('un document SANS `underlay` ne demande aucun fond (comportement d’aujourd’hui)', () => {
    expect(semerFondDepuisDocument({ version: 2, zones: [] })).toBeNull();
    expect(fondDuDocument()).toBeNull();
    expect(motifFondRefuse()).toBeNull();
  });

  it('une photo de site calée est RETENUE telle que le document la désigne', () => {
    const lu = semerFondDepuisDocument({ underlay: { kind: 'photo', photoSiteId: 7, opacite: 0.4 } });
    expect(lu).toEqual({ kind: 'photo', photoSiteId: 7, opacite: 0.4 });
    expect(fondDuDocument()).toEqual(lu);
    expect(motifFondRefuse()).toBeNull();
  });

  it('un `underlay` ILLISIBLE ne disparaît pas en silence : le motif NOMME son champ', () => {
    expect(semerFondDepuisDocument({ underlay: { kind: 'photo' } })).toBeNull();
    expect(fondDuDocument()).toBeNull();
    expect(motifFondRefuse()).toContain('photoSiteId');
  });

  it('rouvrir un document sans fond EFFACE celui du dossier précédent', () => {
    semerFondDepuisDocument({ underlay: { kind: 'photo', photoSiteId: 7 } });
    expect(fondDuDocument()).not.toBeNull();
    semerFondDepuisDocument({ version: 2, zones: [] });
    expect(fondDuDocument()).toBeNull();
  });

  it('`prefill.ts` sème le fond, et l’entrée expose les trois portes', () => {
    expect(SOURCE_PREFILL_FOND).toContain('semerFondDepuisDocument(json); // CALX107 câblage');
    expect(SOURCE_ENTREE).toContain('fondDuDocument: () => fondDuDocument(), // CALX107 câblage');
    expect(SOURCE_ENTREE).toContain('motifFondRefuse: () => motifFondRefuse(), // CALX107 câblage');
    // CALX108 câblage — `poserFond` mémorise en plus la RESSOURCE (URL servie + taille
    // naturelle) pour la vignette de calage : la pose reste le MÊME appel à `setFond`.
    expect(SOURCE_ENTREE).toContain('return mapDraw.setFond(fond, ressource); // CALX107 câblage');
  });
});

// ACAL1641 — le survol d'un module dit sa chaîne (affectation SERVIE) ou « non raccordé » ; chemin réel :
// createShadingUi.moduleShadeTooltip → creerInfoBulleOmbrage.montrer, sur un pan à obstacle et deux modules posés.
describe('ACAL1641 — l’info-bulle d’un module dit sa chaîne ou « non raccordé »', () => {
  afterEach(() => {
    document.getElementById(ID_INFO_BULLE_OMBRAGE)?.remove();
  });

  function atelier(rows: { module: string; chaine: number | null; mppt: number | null }[] | null, panneaux = [{ cx: 0, cy: 0 }, { cx: 2, cy: 0 }]) {
    document.body.innerHTML = '';
    const zone = { id: 'z1', label: 'Zone 1', vertices: [], obstacles: [], buildingId: null };
    const ctx = {
      // ACAL2143 — le pan porte l'obstacle (« pan À OBSTACLE ») ; hors du pan il ombrerait aussi (lane 50-i), sans rien retirer.
      areas: [zone], activeAreaId: 'z1', vertices: [[-7.60012, 33.5], [-7.5999, 33.5], [-7.5999, 33.50012], [-7.60012, 33.50012]], closed: true,
      obstacles: [{ id: 'o1', centerLng: -7.6001, centerLat: 33.5001, lengthM: 3, widthM: 3, heightM: 8 }],
      batiments: [], shadeObstructions: [], environment: [], activeArea: () => zone, pushWorkshopHistory: () => {},
      centroid: [-7.6, 33.5], centroidLat: 33.5, prodPerKwc: null, shadeFactors: null,
      layoutPlan: { grid: { panels: panneaux, kwc: 1 } }, activePanelCellIndex: panneaux.map((_, k) => k),
      ...(rows ? { affectationColoration: buildAffectationColoring(rows, 'chaine') } : {}),
    } as unknown as Ctx;
    const map = new Proxy({}, { get: () => () => undefined }) as never;
    return Object.assign(createShadingUi(ctx, { map, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {} }), { ctx });
  }

  it('affectation servie : le module raccordé dit « · chaîne 1 », le module hors chaîne « · non raccordé »', () => {
    const ui = atelier([{ module: 'z1#1', chaine: 1, mppt: 1 }, { module: 'z1#2', chaine: null, mppt: null }]);
    const bulle = creerInfoBulleOmbrage();
    bulle.montrer(ui.moduleShadeTooltip(0), 10, 10);
    expect(bulle.texte()).toContain('Chaîne 1 · ');
    bulle.montrer(ui.moduleShadeTooltip(1), 10, 10);
    expect(bulle.texte()).toContain('Non raccordé · ');
    expect(bulle.texte()).not.toMatch(/chaîne/i);
  });

  // Rejeu 16 : pan À OBSTACLE, ombrage mesuré (« Accès solaire … Ombrage : … ») ; la chaîne se dit EN PREMIER, jamais tue.
  it('ACAL1641 — avec données d’ombrage : la chaîne (ou « non raccordé ») ouvre la bulle, avant l’accès solaire et l’ombrage', () => {
    const ui = atelier([{ module: 'z1#1', chaine: 1, mppt: 1 }, { module: 'z1#2', chaine: null, mppt: null }]);
    for (const [k, mot] of [[0, 'Chaîne 1'], [1, 'Non raccordé']] as const) {
      const t = ui.moduleShadeTooltip(k) ?? '';
      expect(t).toContain('Accès solaire');
      expect(t).toContain('Ombrage :');
      expect(t.startsWith(`${mot} · Accès solaire`)).toBe(true);
    }
  });

  it('ACAL1641 — affectation périmée (modules absents de la table servie) : la bulle dit « câblage à refaire », jamais le silence', () => {
    const ui = atelier([{ module: 'z1#8', chaine: 1, mppt: 1 }, { module: 'z1#9', chaine: 1, mppt: 1 }]);
    for (const k of [0, 1]) {
      const t = ui.moduleShadeTooltip(k) ?? '';
      expect(t.startsWith('Câblage à refaire · Accès solaire')).toBe(true);
      expect(t).not.toMatch(/chaîne \d|non raccordé/i);
    }
  });

  it('aucune affectation servie : l’info-bulle ne dit NI chaîne NI « non raccordé » (rien d’inventé)', () => {
    const ui = atelier(null);
    expect(ui.moduleShadeTooltip(0)).not.toMatch(/chaîne|raccordé/i);
  });

  // Clause « When on survole un module en Déplacer les panneaux » JOUÉE : l'affectation passe par `poserAffectationChaines`
  // (le corps de `setAffectationChaines`), le survol par `brancherSurvolModules` (la fermeture `mousemove` de l'entrée),
  // avec le texte de `moduleShadeTooltip` et la vraie bulle ; l'entrée est vérifiée sur sa source.
  it('ACAL1641 — survol joué en « Déplacer les panneaux » : « · chaîne 1 », « · non raccordé », bulle cachée ailleurs', () => {
    const ui = atelier(null);
    const ctx = ui.ctx as Ctx;
    Object.assign(ctx, { layoutMode: true, obstacleMode: false, layoutState: {} });
    const ecouteurs = new Map<string, (e?: unknown) => void>();
    const carte = { on: (type: string, f: (e?: unknown) => void) => void ecouteurs.set(type, f) };
    const bulle = creerInfoBulleOmbrage();
    brancherSurvolModules(carte as never, ctx, (p) => p as number | null, ui.moduleShadeTooltip, bulle);
    const survoler = (cellule: number | null) => ecouteurs.get('mousemove')!({ point: cellule, originalEvent: { clientX: 40, clientY: 30 } });
    poserAffectationChaines(ctx, [{ module: 'z1#1', chaine: 1, mppt: 1 }, { module: 'z1#2', chaine: null, mppt: null }]);
    survoler(0);
    expect(bulle.texte()).toContain('Chaîne 1 · ');
    survoler(1);
    expect(bulle.texte()).toContain('Non raccordé · ');
    expect(bulle.texte()).not.toMatch(/chaîne/i);
    survoler(null); // hors module : rien
    expect(bulle.texte()).toBe('');
    survoler(0);
    ecouteurs.get('mouseout')!();
    expect(bulle.texte()).toBe('');
    ctx.layoutMode = false; // hors « Déplacer les panneaux » et sans affectation servie : rien
    poserAffectationChaines(ctx, null);
    survoler(0);
    expect(bulle.texte()).toBe('');
    // ACAL1641 — étape Électrique (pas de « Déplacer les panneaux ») : l'affectation SERVIE suffit, la bulle dit la chaîne.
    poserAffectationChaines(ctx, [{ module: 'z1#1', chaine: 1, mppt: 1 }, { module: 'z1#2', chaine: null, mppt: null }]);
    survoler(0);
    expect(bulle.texte()).toContain('Chaîne 1 · ');
    survoler(1);
    expect(bulle.texte()).toContain('Non raccordé · ');
    ctx.obstacleMode = true; // mode obstacle : toujours rien
    survoler(0);
    expect(bulle.texte()).toBe('');
    ctx.obstacleMode = false;
    ctx.layoutMode = true;
    poserAffectationChaines(ctx, []); // ACAL1641 (rejeu 8) — table SERVIE vide : aucun module raccordé, la bulle le dit
    survoler(0);
    expect(bulle.texte()).toContain('Non raccordé · ');
    expect(bulle.texte()).not.toMatch(/chaîne/i);
    poserAffectationChaines(ctx, null); // résultat absent ou illisible : ni chaîne ni « non raccordé » (rien d'inventé)
    survoler(0);
    expect(bulle.texte()).not.toMatch(/chaîne|raccordé/i);
    expect(bulle.texte()).not.toBe('');
    expect(SOURCE_ENTREE).toContain('brancherSurvolModules(map, ctx, (p) => layoutEditor.layoutPanelAt(p as maplibregl.Point), shadingUi.moduleShadeTooltip, infoBulleOmbrage); brancherPoseDuPanActif(() => poseDessineeDuPanActif(ctx)); // ACAL1641');
    expect(SOURCE_ENTREE).toContain('poserAffectationChaines(ctx, rows, mode); // ACAL1641');
  });

  // E110-13 — la bulle de module (fixe, au curseur) se posait sur la bulle qui dit la cause du refus d'un glissé.
  it('E110-13 — pendant un glissé ou un refus affiché : aucune bulle de survol ; elle revient après', () => {
    const hote = document.body.appendChild(document.createElement('div'));
    const ecouteurs = new Map<string, (e?: unknown) => void>();
    const carte = { on: (type: string, f: (e?: unknown) => void) => void ecouteurs.set(type, f), getContainer: () => hote };
    const bulle = creerInfoBulleOmbrage();
    brancherSurvolModules(carte as never, { layoutMode: true, obstacleMode: false, layoutState: {} } as never, (p) => p as number, () => 'Module 1', bulle);
    const survoler = (buttons: number) => ecouteurs.get('mousemove')!({ point: 0, originalEvent: { clientX: 40, clientY: 30, buttons } });
    const cause = () => hote.querySelector<HTMLElement>('#rp9-glisse-cause')!;
    survoler(0);
    expect(bulle.texte()).toBe('Module 1');
    survoler(1); // bouton tenu : un glissé
    expect(bulle.texte()).toBe('');
    survoler(0);
    afficherCauseGlisse(carte, 'Ici : il chevaucherait un autre panneau.', { x: 40, y: 30 }); // le refus arrive : la bulle de survol s'efface
    expect(bulle.texte()).toBe('');
    survoler(0); // et ne revient pas tant qu'il est affiché
    expect(bulle.texte()).toBe('');
    expect(cause().hidden).toBe(false);
    afficherCauseGlisse(carte, null);
    survoler(0);
    expect(bulle.texte()).toBe('Module 1');
    hote.remove();
  });

  // Le branchement DANS L'ENTRÉE (`roof-tool-pro11.ts`) : l'outil réel est monté, l'affectation passe par la méthode
  // `setAffectationChaines` de son API, le survol par l'écouteur `mousemove` qu'il pose sur la carte, le module par le vrai
  // hit-test `layoutPanelAt` (point d'écran → mètres du plan). Retirer l'une des deux lignes « ACAL1641 » de l'entrée ⇒ rouge.
  it('ACAL1641 — entrée réelle : setAffectationChaines puis mousemove sur la carte ⇒ « · chaîne 1 », « · non raccordé », rien hors module', async () => {
    fakeMaps.length = 0; entree.ctx = null;
    setupDom();
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network'))));
    try {
      const init = await loadTool();
      let api: RoofToolApi | null = null;
      init({ maptilerKey: 'test', reducedMotion: true, roofType: createRoofTypeSelect(document), onApiReady: (a: RoofToolApi) => { api = a; } } as never);
      fakeMaps[0].fire('load', {});
      const ctx = entree.ctx!;
      const origine: [number, number] = [-7.6, 33.5];
      const cellules = [{ index: 0, cx: 0, cy: 0 }, { index: 1, cx: 2, cy: 0 }];
      const plan = {
        pack: { origin: origine, ringENU: [[-10, -3], [10, -3], [10, 3], [-10, 3]], azimuthDeg: 0 },
        grid: { rowWidthM: 2, footprintPerPanelM2: 2, slopeLenM: 1, panels: cellules.map(({ cx, cy }) => ({ cx, cy })), kwc: 1 },
        tiltDeg: 0, family: 'S', flush: false,
      } as unknown as LayoutPlan;
      Object.assign(ctx, {
        closed: true, vertices: [[-7.6001, 33.4999], [-7.5999, 33.4999], [-7.5999, 33.5001], [-7.6001, 33.5001]],
        layoutMode: true, layoutPlan: plan, activePanelCellIndex: [0, 1], layoutState: { cells: cellules, occupied: new Set([0, 1]) },
      });
      // Le point d'écran EST la position en mètres du plan (x vers l'est, y vers le nord) : `unproject` la rend en degrés.
      const cos = Math.cos(origine[1] * DEG2RAD);
      Object.assign(fakeMaps[0], { unproject: (pt: { x: number; y: number }) => ({ lng: origine[0] + pt.x / (DEG2M * cos), lat: origine[1] + pt.y / DEG2M }) });
      const survoler = (x: number, y: number) => fakeMaps[0].fire('mousemove', { point: { x, y }, lngLat: fakeMaps[0].unproject({ x, y } as never), originalEvent: { clientX: 40, clientY: 30 } });
      const bulle = () => { const el = document.getElementById(ID_INFO_BULLE_OMBRAGE); return el && !el.hidden ? el.textContent ?? '' : ''; };
      const pan = ctx.activeAreaId;
      survoler(0, 0); // aucune affectation servie : la bulle parle, sans chaîne
      expect(bulle()).not.toBe('');
      expect(bulle()).not.toMatch(/chaîne|raccordé/i);
      api!.setAffectationChaines!([{ module: `${pan}#1`, chaine: 1, mppt: 1 }, { module: `${pan}#2`, chaine: null, mppt: null }] as never);
      survoler(0, 0); // pan sans obstacle : pas de tête « Accès solaire », la chaîne ouvre la bulle
      expect(bulle()).toContain('Chaîne 1 · ');
      survoler(2, 0);
      expect(bulle()).toContain('Non raccordé · ');
      expect(bulle()).not.toMatch(/chaîne/i);
      survoler(40, 40); // hors de tout module : la bulle se cache
      expect(bulle()).toBe('');
    } finally {
      vi.unstubAllGlobals(); vi.resetModules();
    }
  });

  // Rejeu écran : pose À OBSTACLE (2 × 6 modules, les places sous la cheminée vides, `n` du document 1..16 troués), rouverte
  // sur la lattice repavée (re-snap de quelques cm, ACAL1299) ; le sondage de lecture la voit « pavée dans la session » et lui
  // donne des numéros PROVISOIRES. La bulle doit nommer le module par la clé SERVIE (`z1#<n du document>`), jamais par eux.
  it('ACAL1641 — pose à obstacle rouverte et relue : « chaîne 1 » / « chaîne 2 » servies, module non câblé « non raccordé »', () => {
    const places = [-1.5, 1.5].flatMap((y) => [0, 1, 2, 5, 6, 7].map((i) => ({ cx: -5.25 + 1.5 * i, cy: y })));
    const numeros = [1, 2, 3, 6, 7, 8, 9, 10, 11, 14, 15, 16];
    const rendus = places.map((p) => ({ cx: p.cx + 0.03, cy: p.cy + 0.02 }));
    const racine = { children: [] as unknown[], remove: () => {} };
    try {
      registreAtelier.oublier();
      registreAtelier.absorberDocument({ zones: [{ id: 'z1', geometry: { azimuthDeg: 180, panels: places.map((p, k) => ({ ...p, n: numeros[k] })) } }] });
      poserEtiquettesNumeros({ three: {} as never, racine: racine as never, panId: 'z1', modules: rendus, matrices: [], zoom: null });
      numeroterDocument({ zones: [{ id: 'z1', geometry: { azimuthDeg: 180, panels: rendus.map((p) => ({ ...p })) } }] }, undefined, undefined, { pansPaves: new Set(['z1']) });
      const servies = (chaine: (k: number) => number | null) => numeros.map((n, k) => ({ module: `z1#${n}`, chaine: chaine(k), mppt: chaine(k) }));
      const deuxChaines = atelier(servies((k) => (k < 6 ? 1 : 2)), rendus);
      for (let k = 0; k < 12; k++) expect(deuxChaines.moduleShadeTooltip(k)).toContain(`Chaîne ${k < 6 ? 1 : 2} · `);
      const partielle = atelier(servies((k) => (k < 6 ? 1 : null)), rendus);
      for (let k = 6; k < 12; k++) {
        expect(partielle.moduleShadeTooltip(k)).toContain('Non raccordé · ');
        expect(partielle.moduleShadeTooltip(k)).not.toMatch(/chaîne/i);
      }
      expect(partielle.moduleShadeTooltip(0)).toContain('Chaîne 1 · ');
    } finally {
      registreAtelier.oublier();
      poserEtiquettesNumeros({ three: {} as never, racine: racine as never, panId: '', modules: [], matrices: [], zoom: null });
    }
  });

  // Lot 53 (e2e ACAL1641 rouge en CI) — un document écrit dans SON repère (`geometry.origin` au coin du toit, pas au
  // centroïde du pavage) : `hydrateLayout` repose la pose translatée, les modules rendus sont les stockés décalés de
  // (−6,2 ; −4,3) m à quelques cm près. Comparés sans changer de repère, aucun ne se retrouvait : « câblage à refaire » partout.
  it('ACAL1641 — pose relue dans un autre repère : la bulle nomme la chaîne servie, « non raccordé » au module décâblé', () => {
    const places = [1.6, 4.6].flatMap((y) => [1, 2, 3, 4, 5, 6].map((i) => ({ cx: 1.2 * i, cy: y })));
    const rendus = places.map((p, k) => ({ cx: p.cx - 6.2 + (k % 2 ? 0.02 : -0.01), cy: p.cy - 4.3 + 0.01 }));
    const lignes = places.map((_, k) => ({ module: `z1#${k + 1}`, chaine: k === 6 ? null : k < 6 ? 1 : 2, mppt: k === 6 ? null : 1 }));
    const racine = { children: [] as unknown[], remove: () => {} };
    const rendre = (modules: { cx: number; cy: number }[]) => poserEtiquettesNumeros({ three: {} as never, racine: racine as never, panId: 'z1', modules, matrices: [], zoom: null });
    try {
      registreAtelier.oublier();
      registreAtelier.absorberDocument({ zones: [{ id: 'z1', geometry: { azimuthDeg: 180, origin: [-7.6, 33.5], panels: places.map((p, k) => ({ ...p, n: k + 1 })) } }] });
      rendre(rendus);
      const ui = atelier(lignes, rendus);
      for (let k = 0; k < 12; k++) {
        const t = ui.moduleShadeTooltip(k) ?? '';
        if (k === 6) {
          expect(t).toContain('Non raccordé · ');
          expect(t).not.toMatch(/chaîne/i);
        } else expect(t).toContain(`Chaîne ${k < 6 ? 1 : 2} · `);
      }
      // Garde : un module DÉPLACÉ (la pose n'est plus celle du document) ⇒ aucune chaîne nommée au hasard.
      const deplace = rendus.map((p, k) => (k === 3 ? { cx: p.cx + 0.6, cy: p.cy + 1.5 } : p));
      rendre(deplace);
      const garde = atelier(lignes, deplace);
      for (let k = 0; k < 12; k++) expect(garde.moduleShadeTooltip(k)).not.toMatch(/chaîne \d|non raccordé/i);
    } finally {
      registreAtelier.oublier();
      poserEtiquettesNumeros({ three: {} as never, racine: racine as never, panId: '', modules: [], matrices: [], zoom: null });
    }
  });

  it('ACAL729 — chaque module dit SON accès annuel (pas celui du premier), et un module hors plan ne dit rien', () => {
    // Le 2ᵉ module est à l'ombre de l'obstacle (≈ 34 %), le 1ᵉʳ en plein soleil (100 %).
    const panneaux = [{ cx: 0, cy: 0 }, { cx: -9, cy: 10 }];
    const ui = atelier(null, panneaux);
    const acces = ui.solarAccessAnnuel(panneaux.map((p) => ({ x: p.cx, y: p.cy })))?.perModule ?? [];
    expect(acces).toHaveLength(2);
    expect(Math.round(acces[0] * 100)).not.toBe(Math.round(acces[1] * 100)); // sinon le test ne distingue rien
    for (const k of [0, 1]) {
      expect(ui.moduleShadeTooltip(k)).toContain(`Accès solaire ${Math.round(acces[k] * 100)} % (année entière)`);
    }
    expect(ui.moduleShadeTooltip(99)).toBeNull();
  });
});

// ACAL2051 — chemin réel : createShadingUi.recomputeShading → renderSolarAccess → publierOmbrePourEcran publie sur
// `#rp9-solar-access` la perte DU RETRAIT (`data-ombre-retrait`), la saison et l'heure où l'ombre pèse le plus, lues
// dans la matrice `hourlyShadeFactors` des modules visés. Pose : 8 modules dégagés + 2 au nord-ouest d'un obstacle bas
// (1,15 m) qui ne les masque que soleil bas, le matin en hiver ; seuil réglé 95 %.
describe('ACAL2051 — l’avis d’ombrage publie la perte du retrait, sa saison et son heure', () => {
  const LAT = 33.5;
  const CENTRE: [number, number] = [-7.6, LAT];
  const M_PAR_DEG = (Math.PI / 180) * 6378137;
  const COS = Math.cos((LAT * Math.PI) / 180);
  const ll = (x: number, y: number): [number, number] => [CENTRE[0] + x / (M_PAR_DEG * COS), CENTRE[1] + y / M_PAR_DEG];
  const RING = [ll(-6, -4), ll(6, -4), ll(6, 4), ll(-6, 4)];
  const POSES = [...[-5, -4, -3, -2, -1, 0, 1, 2].map((x) => ({ cx: x, cy: -3.5 })), { cx: -4, cy: 2.5 }, { cx: -5, cy: 2.5 }];
  afterEach(() => { poserChoixOptimisation(null); document.body.innerHTML = ''; });

  // Lot 69 (garder-cle) — `dx` (m, vers l'est) déplace TOUTE la scène (toit, obstacle, modules) : mêmes rangs, mêmes libellés,
  // autres places ; `pan` change l'identifiant du pan. Par défaut, la scène d'origine.
  function hiverLeMatin(dx = 0, pan = 'z1'): Ctx {
    const [lng, lat] = ll(-3 + dx, 0.77);
    const ring = dx ? [ll(-6 + dx, -4), ll(6 + dx, -4), ll(6 + dx, 4), ll(-6 + dx, 4)] : RING;
    const poses = POSES.map((p) => ({ cx: p.cx + dx, cy: p.cy }));
    const obstacle = { id: 'ch-1', centerLng: lng, centerLat: lat, lengthM: 2, widthM: 2, heightM: 1.15, type: 'cheminee' };
    const zone = { id: pan, label: 'Pan', vertices: ring, obstacles: [obstacle], buildingId: null };
    return {
      areas: [zone], activeAreaId: pan, vertices: ring, closed: true, obstacles: [obstacle], batiments: [],
      roofType: 'flat', pitchDeg: 10, facingAzimuthDeg: 180, facingManual: false, neededPanels: 0, neededAuto: true,
      layoutPlan: { grid: { panels: poses, kwc: 4 } }, layoutOptimalCount: poses.length, shadeObstructions: [], environment: [],
      shadeFactors: null, shadeAnnualFactor: 1, prodPerKwc: null, sunDay: Number.NaN, sunHour: Number.NaN,
      centroid: CENTRE, centroidLat: LAT, activeArea: () => zone, pushWorkshopHistory: () => {},
    } as unknown as Ctx;
  }
  function ouvrir(ctx: Ctx) {
    document.body.innerHTML = '<div id="parent"><div id="rp9-solar-access"></div></div>';
    const ui = createShadingUi(ctx, {
      map: new Proxy({}, { get: () => () => undefined }) as never, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {},
      removePanels: () => 0,
    });
    ui.recomputeShading();
    return { ui, bloc: document.getElementById('rp9-solar-access')! };
  }

  it('ACAL2051 — 2 modules sur 10 sous le seuil, ombrés le matin en hiver : % = Σ accès retirés ÷ Σ accès des 10, « hiver », une heure du matin', () => {
    poserChoixOptimisation({ seuilAccesSolaire: 0.95 });
    const { ui, bloc } = ouvrir(hiverLeMatin());
    const parModule = ui.solarAccess()!.perModule;
    expect(parModule).toHaveLength(10);
    expect(parModule.filter((v) => v < 0.95)).toHaveLength(2); // les deux modules au nord-ouest de l'obstacle
    expect(bloc.textContent).toContain('retirer les 2 module');
    const total = parModule.reduce((a, b) => a + b, 0);
    const retire = parModule.filter((v) => v < 0.95).reduce((a, b) => a + b, 0);
    expect(bloc.dataset.ombreRetrait).toBe(String(Math.round((retire / total) * 100)));
    expect(bloc.dataset.ombreSaison).toBe('hiver'); // le mois le plus masqué, par la table unique mois → saison
    const heure = Number(bloc.dataset.ombreHeure);
    expect(Number.isInteger(heure) && heure >= 6 && heure < 12).toBe(true); // le matin, à l'horloge
  });

  // Lot 73 (d) — deux pans : la cheminée est sur le pan 1, le pan 2 actif n'a aucune obstruction. L'écran disait « aucune
  // obstruction n'a été saisie » ; il dit qu'il y en a sur le reste du toit et qu'elles n'entrent pas dans le calcul de ce pan.
  it('Lot 73 (d) — obstruction sur un autre pan : la phrase la compte et ne prétend pas qu’aucune n’a été saisie', () => {
    const lire = (ctx: Ctx) => {
      const { ui, bloc } = ouvrir(ctx);
      return [bloc.textContent, document.getElementById('rp9-shade-hours')?.textContent, ui.moduleShadeTooltip(0) ?? ''];
    };
    const ctx = hiverLeMatin();
    const pan2 = { id: 'z2', label: 'Pan 2', vertices: ctx.vertices, obstacles: [], buildingId: null };
    Object.assign(ctx, { areas: [...ctx.areas, pan2], activeAreaId: 'z2', obstacles: [], activeArea: () => pan2, layoutPlan: null });
    for (const texte of lire(ctx)) {
      expect(texte).toContain('aucune obstruction sur ce pan ; 1 sur le reste du toit');
      expect(texte).not.toContain('aucune obstruction n’a été saisie');
    }
    const vide = hiverLeMatin(); // aucune obstruction nulle part : la phrase d'origine reste
    Object.assign(vide, { areas: [{ ...vide.areas[0], obstacles: [] }], obstacles: [], layoutPlan: null });
    for (const texte of lire(vide)) expect(texte).toContain('aucune obstruction n’a été saisie');
  });

  it('ACAL2051 — persistance : rouvrir rend les mêmes clés ; le seuil retiré, le rendu suivant les efface (recalculées, jamais gardées)', () => {
    poserChoixOptimisation({ seuilAccesSolaire: 0.95 });
    const ctx = hiverLeMatin();
    const lire = (b: HTMLElement) => ({ retrait: b.dataset.ombreRetrait, saison: b.dataset.ombreSaison, heure: b.dataset.ombreHeure });
    const premiere = ouvrir(ctx);
    const avant = lire(premiere.bloc);
    expect(avant.retrait).toBeDefined();
    expect(lire(ouvrir(ctx).bloc)).toEqual(avant); // rouvert : la même pose donne les mêmes chiffres
    expect(ctx.layoutPlan!.grid.panels).toHaveLength(10); // rien n'est retiré ni écrit par la lecture
    poserChoixOptimisation(null);
    const { ui, bloc } = ouvrir(ctx);
    bloc.dataset.ombreRetrait = '42'; bloc.dataset.ombreSaison = 'été'; bloc.dataset.ombreHeure = '15'; // reliquat d'un rendu précédent
    ui.recomputeShading();
    expect(lire(bloc)).toEqual({ retrait: undefined, saison: undefined, heure: undefined });
  });

  // ACAL2051 — clause « accès par module manquant » : si le moteur rend un accès illisible pour un module (NaN), la somme
  // des accès est illisible ; la part perdue n'est alors PAS estimée : aucune des trois clés n'est publiée, aucun « NaN »
  // ni chiffre de remplacement dans l'avis. L'accès d'un module est rendu illisible en lieu et place du moteur (la
  // position non finie est déjà assainie par lui), le reste du chemin réel (recomputeShading → publication) est inchangé.
  it('ACAL2051 — accès par module manquant : ni perte, ni saison, ni heure publiées, et aucun « NaN » à l’écran', () => {
    poserChoixOptimisation({ seuilAccesSolaire: 0.95 });
    const vrai = shadingEngine.solarAccessSummary;
    const espion = vi.spyOn(shadingEngine, 'solarAccessSummary').mockImplementation((...args) => {
      const r = vrai(...args);
      return { ...r, perModule: r.perModule.map((v, i) => (i === 4 ? Number.NaN : v)) };
    });
    try {
      const { ui, bloc } = ouvrir(hiverLeMatin());
      const parModule = ui.solarAccess()!.perModule;
      expect(parModule).toHaveLength(10);
      expect(parModule.some((v) => !Number.isFinite(v))).toBe(true); // sinon le test ne distingue rien du cas lisible
      expect(bloc.dataset.ombreRetrait).toBeUndefined();
      expect(bloc.dataset.ombreSaison).toBeUndefined();
      expect(bloc.dataset.ombreHeure).toBeUndefined();
      expect(bloc.textContent).not.toMatch(/Infinity/);
    } finally { espion.mockRestore(); }
  });

  // Lot 69 (garder-cle) — la clé de « Garder » (`data-ombre-cle`) : pan + modules posés + centres visés (au décimètre, triés).
  // Les libellés (`data-ombre-modules`) restent le texte montré ; ce sont eux qui se répètent d'un pan ou d'une pose à l'autre.
  it('garder-cle — même scène rouverte : même clé ; autre pan ou autres places aux mêmes libellés : clé différente', () => {
    poserChoixOptimisation({ seuilAccesSolaire: 0.95 });
    const lire = (ctx: Ctx) => { const { bloc } = ouvrir(ctx); return { modules: bloc.dataset.ombreModules, cle: bloc.dataset.ombreCle }; };
    const a = lire(hiverLeMatin());
    expect(a.modules).toBeTruthy();
    expect(a.cle).toBe('z1|10|-40,25;-50,25'); // les 2 modules au nord-ouest de l'obstacle, centres en décimètres, triés
    expect(lire(hiverLeMatin())).toEqual(a); // ensemble inchangé : « Garder » tient
    const panB = lire(hiverLeMatin(0, 'z2'));
    expect(panB.modules).toBe(a.modules); // mêmes libellés sur le pan B…
    expect(panB.cle).not.toBe(a.cle); // …mais pas le même ensemble
    const ailleurs = lire(hiverLeMatin(3)); // re-pose ailleurs, numérotée de nouveau à partir de nº1
    expect(ailleurs.modules).toBe(a.modules);
    expect(ailleurs.cle).toBe('z1|10|-10,25;-20,25');
  });

  it('garder-cle — sans seuil (aucune proposition) : aucune clé, même reliquat d’un rendu précédent', () => {
    poserChoixOptimisation(null);
    const ctx = hiverLeMatin();
    const { ui, bloc } = ouvrir(ctx);
    bloc.dataset.ombreCle = 'z1|10|-40,25;-50,25';
    ui.recomputeShading();
    expect(bloc.dataset.ombreCle).toBeUndefined();
  });
});

// ACAL726 — « la carte déjà allumée reste allumée » sur la vraie interface : le bouton de la carte de chaleur est cliqué,
// puis la capture est prise ; après elle, la carte est toujours allumée (et teinte toujours la même chose).
describe('ACAL726 — avecCarteDAcces sur la vraie interface : la carte déjà allumée reste allumée', () => {
  function atelierAvecBouton() {
    document.body.innerHTML = '<button id="rp9-heatmap-toggle" aria-pressed="false">Carte</button>';
    const zone = { id: 'z1', label: 'Zone 1', vertices: [], obstacles: [], buildingId: null };
    const ctx = {
      // ACAL2143 — le pan porte l'obstacle (« pan À OBSTACLE ») ; hors du pan il ombrerait aussi (lane 50-i), sans rien retirer.
      areas: [zone], activeAreaId: 'z1', vertices: [[-7.60012, 33.5], [-7.5999, 33.5], [-7.5999, 33.50012], [-7.60012, 33.50012]], closed: true,
      obstacles: [{ id: 'o1', centerLng: -7.6001, centerLat: 33.5001, lengthM: 3, widthM: 3, heightM: 8 }],
      batiments: [], shadeObstructions: [], environment: [], activeArea: () => zone, pushWorkshopHistory: () => {},
      centroid: [-7.6, 33.5], centroidLat: 33.5, prodPerKwc: null, shadeFactors: null,
      layoutPlan: { grid: { panels: [{ cx: 0, cy: 0 }, { cx: 2, cy: 0 }], kwc: 1 } }, activePanelCellIndex: [0, 1],
    } as unknown as Ctx;
    const map = new Proxy({}, { get: () => () => undefined }) as never;
    const teintes: unknown[] = [];
    const ui = createShadingUi(ctx, { map, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: (f) => teintes.push(f) });
    return { ui, teintes, bouton: document.getElementById('rp9-heatmap-toggle') as HTMLButtonElement };
  }

  it('carte allumée par le bouton : après la capture elle reste allumée (dernière teinte = une fonction, bouton pressé)', async () => {
    const { ui, teintes, bouton } = atelierAvecBouton();
    bouton.click();
    expect(typeof teintes.at(-1)).toBe('function');
    expect(bouton.getAttribute('aria-pressed')).toBe('true');
    expect(await ui.avecCarteDAcces(async () => 'png')).toBe('png');
    expect(typeof teintes.at(-1)).toBe('function');
    expect(bouton.getAttribute('aria-pressed')).toBe('true');
  });

  it('carte éteinte : la capture l’allume puis la remet éteinte (dernière teinte null, bouton non pressé)', async () => {
    const { ui, teintes, bouton } = atelierAvecBouton();
    expect(await ui.avecCarteDAcces(async () => 'png')).toBe('png');
    expect(teintes.some((t) => typeof t === 'function')).toBe(true);
    expect(teintes.at(-1)).toBeNull();
    expect(bouton.getAttribute('aria-pressed')).toBe('false');
  });

  // L62A-G1-01 (ACAL726 c2b) — UNE échelle par page du rapport d'ombrage : l'image jointe (et sa légende, `ajouterLegendeAuPng`
  // lit la palette active) est teintée rouge → jaune → vert (`solarAccessColorRGB`) ; l'écran de l'atelier garde bleu nuit → or.
  type Teinte = (i: number) => { r: number; g: number; b: number } | null;
  const duRapport = (c: { r: number; g: number; b: number } | null) => c !== null && c.b === 0 && (c.r === 1 || c.g === 1);
  it.each([['allumée', true], ['éteinte', false]])('atelier bleu → or, carte %s : la capture est en palette du rapport, l’écran reprend la sienne après', async (_n, allumee) => {
    shadingEngine.choisirPaletteAcces('atelier');
    try {
      const { ui, teintes, bouton } = atelierAvecBouton();
      if (allumee) { bouton.click(); expect(duRapport((teintes.at(-1) as Teinte)(0))).toBe(false); }
      const avant = teintes.length; // la scène écrit la teinte à l'application : elle doit être RÉAPPLIQUÉE pour la capture
      const pendant = await ui.avecCarteDAcces(async () => ({
        reappliquee: teintes.length > avant,
        cellules: [0, 1].map((i) => (teintes.at(-1) as Teinte)(i)),
        legende: [0, 0.5, 1].map((a) => shadingEngine.couleurAccesActive(a)),
      }));
      expect(pendant?.reappliquee).toBe(true);
      expect(pendant?.cellules.every(duRapport)).toBe(true);
      expect(pendant?.legende).toEqual([0, 0.5, 1].map((a) => shadingEngine.solarAccessColorRGB(a)));
      expect(shadingEngine.couleurAccesActive(0)).toEqual(shadingEngine.couleurAccesActive(0, 'atelier'));
      if (allumee) expect((teintes.at(-1) as Teinte)(0)?.b).toBeGreaterThan(0); else expect(teintes.at(-1)).toBeNull();
    } finally { shadingEngine.choisirPaletteAcces('site'); }
  });
});

// ACAL1532 (persistance) — « relire / rouvrir ⇒ identique » : un dossier ENREGISTRÉ (cheminée, matrice, seuil du dossier)
// est rouvert deux fois par le chemin réel du boot (hydratation, pan relu, pose rejouée, `refreshHeatmap`, sans geste) :
// les deux ouvertures publient la même alerte ; elle est recalculée du document, qui n'est jamais réécrit.
describe('ACAL1532 — rouvrir deux fois un dossier enregistré : la même alerte d’ombre, le document intact', () => {
  const LAT = 33.5;
  const CENTRE: [number, number] = [-7.6, LAT];
  const M_PAR_DEG = (Math.PI / 180) * 6378137;
  const COS = Math.cos((LAT * Math.PI) / 180);
  const ll = (x: number, y: number): [number, number] => [CENTRE[0] + x / (M_PAR_DEG * COS), CENTRE[1] + y / M_PAR_DEG];
  const RING = [ll(-5, -3.5), ll(5, -3.5), ll(5, 3.5), ll(-5, 3.5)];
  const [chLng, chLat] = ll(0, 0.5);
  const CHEMINEE = { id: 'ch-1', centerLng: chLng, centerLat: chLat, lengthM: 3, widthM: 3, heightM: 8, type: 'cheminee' };
  const rangee = (y: number) => [-3, -1.5, 0, 1.5, 3].map((x) => ({ x, y }));
  const POSES = [...rangee(-3).slice(0, 2), ...rangee(1.5).slice(1, 4)]; // 2 au sud (dégagés), 3 au nord (à l'ombre)
  afterEach(() => { poserChoixOptimisation(null); document.body.innerHTML = ''; });

  // Toit plat 10 × 7 m orienté sud, sans pose ni matrice : le dossier les apporte.
  const TOIT_PLAT = {
    roofType: 'flat', pitchDeg: 10, facingAzimuthDeg: 180, facingManual: false, neededPanels: 0, neededAuto: true, batiments: [],
    layoutPlan: null, layoutOptimalCount: 0, shadeObstructions: [], environment: [], shadeFactors: null, shadeAnnualFactor: 1,
    prodPerKwc: null, sunDay: Number.NaN, sunHour: Number.NaN, centroid: CENTRE, centroidLat: LAT, closed: true, vertices: RING,
  };
  function ctxPan(): Ctx {
    const zone = { id: 'z1', label: 'Pan', vertices: RING, obstacles: [{ ...CHEMINEE }], buildingId: null };
    return { ...TOIT_PLAT, areas: [zone], activeAreaId: 'z1', obstacles: [{ ...CHEMINEE }], activeArea: () => zone, pushWorkshopHistory: () => {} } as unknown as Ctx;
  }
  function enregistrer(seuil: number | null) {
    const avant = ctxPan();
    avant.shadeFactors = matriceOmbrageDesSources(avant, 6, POSES).factors;
    poserChoixOptimisation(seuil == null ? null : { seuilAccesSolaire: seuil }); // le seuil est enregistré dans le dossier
    const doc = serializeLayout(avant);
    poserChoixOptimisation(null);
    return doc;
  }
  function rouvrir(doc: ReturnType<typeof serializeLayout>, chiffrage?: unknown) {
    poserChoixOptimisation(null); // l'atelier rouvert ne tient le seuil que de la relecture
    document.body.innerHTML = '<div id="parent"><div id="rp9-solar-access"></div></div>';
    const ctx = ctxPan();
    if (chiffrage !== undefined) Object.assign(ctx, { opts: { chiffrage } }); // ACAL2034 — le bloc que la page hôte relaie
    ctx.obstacles.length = 0; // le pan n'est pas encore relu
    const ui = createShadingUi(ctx, {
      map: new Proxy({}, { get: () => () => undefined }) as never, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {},
      removePanels: () => 0,
    });
    appliquerHydratationAuCtx(ctx, hydrateFromDevis({ id: 9, geometrie: { roof_layout: doc }, cibleVendue: false }));
    ctx.obstacles.push({ ...CHEMINEE });
    Object.assign(ctx, { layoutPlan: { grid: { panels: POSES.map((p) => ({ cx: p.x, cy: p.y })), kwc: 2.5 } }, layoutOptimalCount: 5 });
    ui.refreshHeatmap();
    const bloc = document.getElementById('rp9-solar-access')!;
    const n = /retirer les (\d+) module/.exec(bloc.textContent ?? '')?.[1] ?? null; // le motif lu par constructeur.js::lireOmbre
    return {
      n, de: bloc.dataset.ombreDe, perte: bloc.dataset.ombrePerte, bouton: !!bloc.querySelector('#rp9-solar-access-apply'),
      poses: ctx.layoutPlan!.grid.panels.length, source: bloc.dataset.ombreSource, texte: bloc.textContent ?? '',
    };
  }

  it('seuil 95 % enregistré : les deux ouvertures disent « retirer les N modules » « de la cheminée », identiques ; le document n’est pas réécrit', () => {
    const doc = enregistrer(0.95);
    const figé = JSON.stringify(doc);
    const premiere = rouvrir(doc);
    expect(Number(premiere.n)).toBeGreaterThan(0);
    expect(premiere.de).toBe('de la cheminée');
    expect(premiere.bouton).toBe(true);
    expect(rouvrir(doc)).toEqual(premiere);
    expect(premiere.poses).toBe(POSES.length); // l'ouverture ne retire rien
    expect(JSON.stringify(doc)).toBe(figé);
  });

  it('aucun seuil enregistré : les deux ouvertures disent la même perte annuelle, sans bouton ni compte ; le document n’est pas réécrit', () => {
    const doc = enregistrer(null);
    const figé = JSON.stringify(doc);
    const premiere = rouvrir(doc);
    expect(Number(premiere.perte)).toBeGreaterThanOrEqual(1);
    expect(premiere).toMatchObject({ n: null, de: 'de la cheminée', bouton: false });
    expect(rouvrir(doc)).toEqual(premiere);
    expect(JSON.stringify(doc)).toBe(figé);
  });

  // ACAL2034 (rejeu 24) — Résultats « Ombres proches : 4,7 % », Avancé et Panneaux « ≈ 6 % » : simulation À JOUR de la pose
  // du pan ⇒ le taux servi partout ; pose d'une autre puissance (changée) ou jamais simulée ⇒ l'estimation, dite.
  it('ACAL2034 — simulation à jour : Panneaux et Avancé disent le taux servi ; pose changée ou jamais simulée : l’estimation, dite', () => {
    const doc = enregistrer(null);
    document.body.dataset.modeExpert = '1'; // la feuille « Avancé » porte le verdict
    try {
      const sim = (kwc: number) => ({ simulation: { p50_kwh: 3900, a_jour: true, kwc, ombres_proches_pct: 4.7 } });
      const servie = rouvrir(doc, sim(2.5));
      expect(servie).toMatchObject({ perte: '4.7', source: 'simulation' });
      expect(servie.texte).toContain('perte : 4,7 % de la production annuelle (simulation)');
      for (const autre of [rouvrir(doc, sim(3)), rouvrir(doc, null), rouvrir(doc)]) {
        expect(autre.source).toBeUndefined();
        expect(Number(autre.perte)).toBeGreaterThanOrEqual(1);
        expect(autre.texte).toContain('(estimation de l’atelier)');
        expect(autre.texte).not.toContain('4,7');
      }
    } finally { delete document.body.dataset.modeExpert; }
  });
});

// Rejeu 18 (lot 50, voie g) — une cheminée 2 × 2 × 8 m sur une pose ENREGISTRÉE, seuil d'accès solaire 95 % : le seuil ne
// retire plus d'office les panneaux de la pose (11 → 3 sans alerte, même après rechargement). Chemin réel : l'optimiseur
// (`liveResolveFlat` = close() au boot) pave le plan, la pose enregistrée y est re-snappée (`remettreSurLePlan`, le re-snap
// de `hydrateLayout`), l'avis d'ombrage (`createShadingUi`) propose « retirer les K modules » et publie le seuil.
describe('Rejeu 18 — le seuil d’accès solaire ne retire jamais en silence une pose enregistrée', () => {
  const ERP = { chiffrage: null, rendementPvgis: null };
  const ll = (x: number, y: number): [number, number] => [-7.6 + x / (111320 * Math.cos((33.5 * Math.PI) / 180)), 33.5 + y / 111320];
  const [chLng, chLat] = ll(0, -1.5);
  const CHEMINEE = { id: 'ch-1', centerLng: chLng, centerLat: chLat, lengthM: 2, widthM: 2, heightM: 8, type: 'cheminee' };
  afterEach(() => { poserChoixOptimisation(null); document.body.innerHTML = ''; });

  /** Le pan 12 × 8 m, sa cheminée ; `enregistree` = la pose du dossier (son pan la porte, comme `prefill` à l'hydratation). */
  function ouvrir(seuil: number | null, enregistree: readonly { cx: number; cy: number }[] | null) {
    document.body.innerHTML = '<div id="rp9-solar-access"></div><input id="rp9-seuil-acces" /><p id="rp9-need-note"></p>';
    const { ctx, pan, deps } = montagePlat(rectRing(12, 8), ERP, 999);
    ctx.obstacles.push({ ...CHEMINEE } as never);
    if (enregistree) (pan as { geometrieEnregistree?: unknown }).geometrieEnregistree = { panels: enregistree.map((p) => ({ ...p })) };
    poserChoixOptimisation(seuil == null ? null : { seuilAccesSolaire: seuil });
    const opt = createOptimizer(ctx, deps);
    opt.liveResolveFlat(); // close() au boot
    if (enregistree) ctx.layoutState = remettreSurLePlan(createLayoutState([...enregistree], enregistree.length), ctx.layoutPlan!.grid.panels); // hydrateLayout
    const ui = createShadingUi(ctx, {
      map: new Proxy({}, { get: () => () => undefined }) as never, setStatus: () => {}, applyHeatmap: () => {},
      recalcDisplays: () => opt.renderSelection(), renderPoseTenue: () => {},
      removePanels: (rangs) => { rangs.forEach((r) => ctx.layoutState!.occupied.delete(r)); return rangs.length; },
    });
    ui.recomputeShading();
    const bloc = document.getElementById('rp9-solar-access')!;
    const poses = () => ctx.layoutState?.occupied.size ?? ctx.layoutOptimalCount;
    const k = () => Number(/retirer les (\d+) module/.exec(bloc.textContent ?? '')?.[1] ?? 0); // le motif de constructeur.js::lireOmbre
    return { ctx, opt, ui, bloc, poses, k };
  }
  /** La pose enregistrée SANS seuil : toutes les cellules du pavage. */
  const poseDuDossier = () => { const { ctx } = ouvrir(null, null); return ctx.layoutPlan!.grid.panels.map((p) => ({ cx: p.cx, cy: p.cy })); };

  it('pose enregistrée + seuil 95 % : aucun panneau retiré, l’alerte donne le compte et le seuil', () => {
    const pose = poseDuDossier();
    const { poses, k, bloc } = ouvrir(0.95, pose);
    expect(poses()).toBe(pose.length);
    expect(k()).toBeGreaterThan(0);
    expect(k()).toBeLessThan(pose.length);
    expect(bloc.dataset.ombreSeuil).toBe('95');
    expect(bloc.querySelector('#rp9-solar-access-apply')).not.toBeNull();
  });

  it('« Retirer » retire les K panneaux sous le seuil ; « Garder » (aucun clic) les garde, rechargement compris', () => {
    const pose = poseDuDossier();
    const a = ouvrir(0.95, pose);
    const k = a.k();
    (a.bloc.querySelector('#rp9-solar-access-apply') as HTMLElement).click();
    expect(a.poses()).toBe(pose.length - k);
    const gardee = ouvrir(0.95, pose); // Garder : rien n'est cliqué, le dossier est enregistré tel quel puis rouvert
    expect(gardee.poses()).toBe(pose.length);
    const rouverte = ouvrir(0.95, gardee.ctx.layoutState!.cells.filter((_, i) => gardee.ctx.layoutState!.occupied.has(i)));
    expect(rouverte.poses()).toBe(pose.length);
    expect(rouverte.k()).toBe(k);
  });

  it('seuil saisi APRÈS la pose enregistrée : la pose est tenue, l’alerte propose', () => {
    const pose = poseDuDossier();
    const { poses, k, bloc } = ouvrir(null, pose);
    const champ = document.getElementById('rp9-seuil-acces') as HTMLInputElement;
    champ.value = '95';
    champ.dispatchEvent(new Event('change'));
    expect(poses()).toBe(pose.length);
    expect(k()).toBeGreaterThan(0);
    expect(bloc.dataset.ombreSeuil).toBe('95');
  });

  it('sans seuil : inchangé (pose entière, aucune proposition, aucun seuil publié)', () => {
    const pose = poseDuDossier();
    const { poses, k, bloc } = ouvrir(null, pose);
    expect(poses()).toBe(pose.length);
    expect(k()).toBe(0);
    expect(bloc.dataset.ombreSeuil).toBeUndefined();
  });

  it('nouveau pavage (aucune pose enregistrée) : le seuil s’applique d’office, comme avant', () => {
    const pose = poseDuDossier();
    const { ctx } = ouvrir(0.95, null);
    expect(ctx.layoutPlan!.grid.panels.length).toBeLessThan(pose.length);
  });

  // Rejeu 19 (lane 50-j) — les cartes de l'étape Panneaux se chiffrent sur `data-tiennent` (constructeur.js::lireBesoin) :
  // « Le plus de panneaux » = ce compte, « Couvrir la facture » = min(cible, ce compte) (EtapePanneaux.jsx::ligneTaille).
  // Le compte annoncé suivait le seuil (3) alors que le clic pose la pose gardée sans le seuil (4) : le même filtre, toujours.
  it('rejeu 19 — cheminée 2 × 2 × 8 m, seuil 95 %, pose enregistrée : chaque carte annonce ce que son clic pose', () => {
    const pose = poseDuDossier();
    const a = ouvrir(0.95, pose);
    const tiennent = () => Number(document.getElementById('rp9-need-note')!.dataset.tiennent);
    const cliquer = (besoin: number) => { a.ctx.layoutState = null; a.ctx.neededPanels = besoin; a.opt.liveResolveFlat(); return a.poses(); };
    const cible = pose.length; // la facture demande toute la pose enregistrée (constat : 4 cible)
    const annonces = { facture: Math.min(cible, tiennent()), max: tiennent() };
    expect(annonces.max).toBeGreaterThanOrEqual(annonces.facture); // « Le plus » n'est jamais en dessous d'une autre carte
    expect(cliquer(cible)).toBe(annonces.facture); // « Couvrir la facture » : le clic pose ce que la carte annonçait
    expect(Math.min(cible, tiennent())).toBe(a.poses()); // la carte choisie relit la pose posée (jamais « 1 de moins que la cible » faux)
    expect(cliquer(400)).toBe(annonces.max); // « Le plus de panneaux » : le plafond du besoin pose ce que la carte annonçait
    expect(tiennent()).toBe(a.poses());
    expect(annonces.max).toBe(pose.length); // la pose gardée face au seuil : tout ce qui tient, comme le clic
  });

  it('rejeu 19 — pavage neuf sous le seuil puis « Enregistrer » : « Le plus de panneaux » se relit au filtre du prochain clic', () => {
    const a = ouvrir(0.95, null);
    const tiennent = () => Number(document.getElementById('rp9-need-note')!.dataset.tiennent);
    expect(tiennent()).toBe(a.poses()); // pavage neuf : le seuil s'applique à l'annonce comme à la pose
    (a.ctx.activeArea() as { geometrieEnregistree?: unknown }).geometrieEnregistree = { panels: a.ctx.layoutPlan!.grid.panels.slice(0, a.poses()) };
    (a.opt as unknown as { majChiffrage: (c: null) => void }).majChiffrage(null); // après « Enregistrer » : la note relue avec le même pavage
    const annonce = tiennent();
    a.ctx.neededPanels = 400; a.opt.liveResolveFlat();
    expect(a.poses()).toBe(annonce);
  });
});

// Lane 50-i — « Accès solaire : non calculé (aucun module posé sur ce pan) » s'affichait alors que des modules étaient posés :
// `solarAccess()` rend `null` aussi quand AUCUNE obstruction n'est retenue pour le calcul (un arbre plus bas que le toit…),
// et la phrase prenait cette absence pour « aucun module ». Elle dit maintenant la vraie raison ; sans module, l'ancienne.
describe('Lane 50-i — Accès solaire non calculé : la vraie raison, jamais « aucun module posé » quand des modules le sont', () => {
  function atelier(poses: number) {
    document.body.innerHTML = '<div id="parent"><div id="rp9-solar-access"></div></div>';
    const zone = { id: 'z1', label: 'Zone 1', vertices: [], obstacles: [], buildingId: null };
    const ctx = {
      areas: [zone], activeAreaId: 'z1', vertices: [[-7.60012, 33.5], [-7.5999, 33.5], [-7.5999, 33.50012], [-7.60012, 33.50012]], closed: true,
      obstacles: [], shadeObstructions: [], batiments: [], activeArea: () => zone, pushWorkshopHistory: () => {},
      // Un arbre SAISI (2 m) plus bas que le toit (hauteur par défaut) : une source, mais aucune ombre retenue.
      environment: [{ id: 'e1', kind: 'arbre', centerLng: -7.6, centerLat: 33.4999, heightM: 2, crownDiameterM: 3 }],
      centroid: [-7.6, 33.5], centroidLat: 33.5, prodPerKwc: null, shadeFactors: null,
      layoutPlan: { grid: { panels: [{ cx: 0, cy: 0 }, { cx: 2, cy: 0 }], kwc: 1 } }, layoutOptimalCount: poses,
    } as unknown as Ctx;
    const ui = createShadingUi(ctx, { map: new Proxy({}, { get: () => () => undefined }) as never, setStatus: () => {}, recalcDisplays: () => {}, applyHeatmap: () => {} });
    ui.refreshHeatmap();
    return document.getElementById('rp9-solar-access')!.textContent ?? '';
  }
  it('deux modules posés, aucune obstruction retenue : la phrase le dit, sans prétendre qu’aucun module n’est posé', () => {
    const t = atelier(2);
    expect(t).toContain('Accès solaire : non calculé');
    expect(t).not.toContain('aucun module posé');
    expect(t).toContain('aucune obstruction saisie n’est retenue pour ce pan');
  });
  it('aucun module posé : la phrase d’avant, inchangée', () => {
    expect(atelier(0)).toBe('Accès solaire : non calculé (aucun module posé sur ce pan).');
  });
});

// Rejeu 23 (lane 54-k) — « Le plus de panneaux » annonçait 8 panneaux et en posait 9 une fois choisie. Cause : l'annonce
// (`data-tiennent`, `maxSensCarte`) prenait le compte du SOLVEUR (`w.placedCount`, pavé sans l'écart entre modules ni
// l'écart de rangées réglés) quand le clic pose le RE-PAVAGE du gagnant (`paveDuGagnant`, écarts compris). L'annonce lit
// maintenant la pose du clic : `poseSousSeuil` sur ce re-pavage, au besoin plafond. Chaque carte : annonce = pose.
describe('Rejeu 23 — chaque carte de l’étape Panneaux annonce ce que son clic pose', () => {
  const ERP = { chiffrage: null, rendementPvgis: null };
  afterEach(() => { document.body.innerHTML = ''; });
  function toit(ring: number[][], reglages: Record<string, unknown>, cible: number, cheminee = false) {
    document.body.innerHTML = '<input id="rp9-need-input" /><p id="rp9-need-note"></p>';
    const { ctx, deps } = montagePlat(ring, ERP, cible);
    Object.assign(ctx, reglages);
    if (cheminee) (deps as { obstructionRings: () => unknown[] }).obstructionRings = () => [[ptM(2, 1), ptM(3, 1), ptM(3, 2), ptM(2, 2)]];
    const opt = createOptimizer(ctx, deps);
    opt.liveResolveFlat(); // l'ouverture : les cartes se chiffrent
    const tiennent = Number(document.getElementById('rp9-need-note')!.dataset.tiennent);
    const cliquer = (besoin: number) => { ctx.neededPanels = besoin; opt.liveResolveFlat(); return ctx.layoutOptimalCount; };
    // EtapePanneaux.jsx : « Le plus » = `tiennent` ; « Couvrir la facture » = min(cible, tiennent) (`ligneTaille`).
    return { annonces: { max: tiennent, facture: Math.min(cible, tiennent) }, cliquer };
  }
  const L = [ptM(0, 0), ptM(12, 0), ptM(12, 4), ptM(5, 4), ptM(5, 10), ptM(0, 10)];
  const toits = [
    { nom: 'rectangle 6,6 × 5 m, modules jointifs', ring: rectRing(6.6, 5), reglages: { colGapM: 0 }, cible: 9, cheminee: false },
    { nom: 'forme en L, écart entre modules 10 cm', ring: L, reglages: { colGapM: 0.1 }, cible: 19, cheminee: false },
    { nom: 'rectangle 8 × 6 m avec une cheminée, rangées écartées de 30 cm', ring: [ptM(-1, -1), ptM(7, -1), ptM(7, 5), ptM(-1, 5)], reglages: { rowGapExtraM: 0.3 }, cible: 11, cheminee: true },
  ];
  for (const t of toits) {
    it(`${t.nom} : « Le plus de panneaux » et « Couvrir la facture » posent leur annonce`, () => {
      const { annonces, cliquer } = toit(t.ring, t.reglages, t.cible, t.cheminee);
      expect(annonces.max).toBeGreaterThan(0);
      expect(cliquer(t.cible)).toBe(annonces.facture);
      expect(cliquer(400)).toBe(annonces.max);
    });
  }
  // O106-3 — une famille de L voisins : le gagnant résolu pour la cible posait jusqu'à 3 panneaux de moins que l'annonce, soit
  // parce que le solveur ignorait l'écart entre modules, soit (écart d'usine) parce qu'il préférait un panneau de moins, mieux orienté.
  for (const { l, h, ecart, cibles } of [
    { l: 11.8, h: 10, ecart: 0.1, cibles: [14, 17] }, { l: 12, h: 10, ecart: 0.1, cibles: [14, 17, 19] },
    { l: 12.2, h: 10.2, ecart: 0.1, cibles: [14, 17] }, { l: 12, h: 10, ecart: undefined, cibles: [14, 17] },
    { l: 12.4, h: 9.8, ecart: 0, cibles: [17] },
  ]) {
    it(`toit en L de ${l} × ${h} m, écart entre modules ${ecart ?? 'd’usine'} : chaque cible pose son annonce`, () => {
      for (const cible of cibles) {
        const { annonces, cliquer } = toit([ptM(0, 0), ptM(l, 0), ptM(l, 4), ptM(5, 4), ptM(5, h), ptM(0, h)], { colGapM: ecart }, cible);
        expect(annonces.max).toBeGreaterThan(0);
        expect([cible, cliquer(cible)]).toEqual([cible, annonces.facture]);
        expect([cible, cliquer(400)]).toEqual([cible, annonces.max]);
      }
    });
  }
  it('la cheminée retire bien des emplacements (le troisième toit porte un obstacle réel)', () => {
    const t = toits[2];
    expect(toit(t.ring, {}, t.cible, true).annonces.max).toBeLessThan(toit(t.ring, {}, t.cible, false).annonces.max);
  });
});
