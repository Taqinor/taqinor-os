// L5 questionnaire (08/12/2026, lane W2-AGRI ; raccourci le 08/12 au soir) — parcours AGRICOLE : huit écrans de
// pompage au plus, les questions voisines regroupées. Logique pure (lib/questionnaireParcoursAgricole.ts) : liste
// des écrans selon l'alimentation actuelle, le mode de pompe et la source, corps POST de chaque écran (ses seules
// colonnes, moins celles d'un bloc replié, plus la condition que buildSectionReponses exige), reprise, aperçu
// interne. Puis la parité contrat ↔ contrôles : chaque colonne de pompage écrite par le questionnaire a
// exactement un écran et un contrôle.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildQuestionnairePostBody } from '../src/lib/questionnaire';
import { CHAMPS_POMPAGE_CQST } from '../src/lib/questionnaireChamps';
import { type EcranParcours, champsEnvoyes, compteEtape, ecranVisible, indexReprise, restreindre } from '../src/lib/questionnaireParcours';
import {
  BLOC_BUTANE, BLOC_ELECTRIQUE, BLOC_GASOIL, BLOC_PLAQUE, BLOC_POINT_EAU, CV_EN_KW, ECRANS_AGRICOLES, attrSi, blocAgricole, champsPosesAgricoles,
  ecranAgricoleRegroupe, ecransAgricoles, estParcoursAgricole, etatAgricole, photosAgricoles, puissanceEnKw,
} from '../src/lib/questionnaireParcoursAgricole';
import {
  LIBELLES_AGRICOLES, OPTIONS_AGRICOLES, RECAP_AGRICOLE, SAISIES_AGRICOLES, TEXTES_AGRICOLES, VARIANTES_LIBELLES, VARIANTES_PRIX,
  texteEcranAgricole, textePlaque, varianteEntete,
} from '../src/lib/questionnaireTextesAgricole';

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf-8');
const contrat = JSON.parse(read('../../../backend/django_core/apps/crm/contract_samples/questionnaire_lead.json')) as {
  colonnes_ecrites: Record<string, string[]>;
};
const lp = JSON.parse(read('../../../backend/django_core/apps/crm/contract_samples/lead_pompage.json')) as {
  colonnes: Array<{ nom: string; choix?: string[] }>;
};
const choixContrat = (nom: string) => lp.colonnes.find((c) => c.nom === nom)?.choix;
const COLONNES = contrat.colonnes_ecrites.pompage;
const SECTIONS = ['pompage', 'gps', 'contact', 'photo_compteur', 'photo_pompe', 'photo_forage'] as const;
const parcours = ecransAgricoles([...SECTIONS], {});
const reponses = (alim: string, mode: string, source: string) => (c: string) => ({ pompe_alim_actuelle: alim, mode_pompe: mode, source_eau: source } as Record<string, string>)[c];
const etat = (alim = '', mode = '', source = '') => new Set(etatAgricole(reponses(alim, mode, source)));
const visibles = (alim = '', mode = '', source = '', p = parcours) => p.filter((e) => e.genre === 'question' && ecranVisible(e, etat(alim, mode, source))).map((e) => e.id);
const ecran = (id: string) => parcours.find((e) => e.id === id) as EcranParcours;
const astro = read('../src/components/questionnaire/ParcoursAgricole.astro');
const page = read('../src/scripts/questionnaire/page.ts');
type Var = { c: string; v: Record<string, Record<string, string[]>> };

/** Toutes les colonnes de pompage remplies, comme si le client avait tout répondu. */
const TOUT: Record<string, unknown> = {
  source_eau: 'forage', niveau_statique_m: 40, besoin_eau_m3j: 60, surface_irriguee_ha: 5, culture: 'agrumes',
  irrigation_methode: 'goutte', butane_bouteilles_jour: 2, carburant_prix_unitaire_mad: 12,
  depense_carburant_mad_mois: 1500, mois_irrigation: [4, 5, 6], jours_irrigation_semaine: '5', compteur_eau: 'oui',
  pompe_hmt_m: 60, pompe_actuelle_debit_m3h: 8, pompage_heures_jour: 6, pompe_actuelle_kw: 5.5,
  pompe_actuelle_tension_v: '380', pompe_actuelle_phases: 'tri', profondeur_forage_m: 120, debit_forage_m3h: 10,
  depense_electricite_pompe_mad_mois: 900,
};
/** Colonnes qu'un écran envoie pour les réponses courantes, exactement comme page.ts (champsDeLaPart). */
function posees(id: string, alim: string, mode: string, source = 'forage'): readonly string[] {
  const e = ecran(id);
  const part = e.parts.find((p) => p.section === 'pompage')!;
  return champsPosesAgricoles(e.id, champsEnvoyes(e, part), reponses(alim, mode, source)) ?? [];
}
/** Corps POST `reponses` d'un écran (part pompage), exactement comme page.ts le construit. */
function reponsesEcran(id: string, alim: string, mode: string, source = 'forage'): Record<string, unknown> {
  const raw = restreindre({ ...TOUT, pompe_alim_actuelle: alim || undefined, mode_pompe: mode || undefined, source_eau: source || undefined }, posees(id, alim, mode, source));
  return buildQuestionnairePostBody('pompage', raw).reponses as Record<string, unknown>;
}

describe('parcours agricole — reconnaissance et écrans servis', () => {
  it('un lien agricole se reconnaît à ses sections de pompage ; jamais un particulier ni un pro', () => {
    expect(estParcoursAgricole(['pompage', 'gps'])).toBe(true);
    expect(estParcoursAgricole(['photo_forage'])).toBe(true);
    expect(estParcoursAgricole(['energie', 'toiture', 'gps'])).toBe(false);
    expect(estParcoursAgricole(['reseau', 'activite', 'site'])).toBe(false);
  });

  it('raccourci du 08/12 : l’embranchement d’abord, HUIT écrans de pompage au plus, puis position, photos, récapitulatif', () => {
    expect(parcours.map((e) => e.id)).toEqual([
      'accueil', 'agri_alim', 'agri_heures', 'agri_carburant', 'agri_electricite', 'agri_mode', 'agri_source',
      'agri_niveau', 'agri_culture', 'agri_mois', 'agri_position', 'agri_photos', 'recap',
    ]);
    expect(ECRANS_AGRICOLES).toHaveLength(9); // carburant OU électricité : jamais les deux pour un même état
    for (const id of ['agri_methode', 'agri_jours', 'agri_plaque', 'agri_plaque_tension', 'agri_compteur_eau', 'agri_besoin',
      'agri_profondeur', 'agri_debit_forage', 'agri_debit_pompe', 'agri_hmt']) expect(ecran(id), id).toBeUndefined();
  });

  it('PREUVE — trois états : la liste des écrans traversés et leur nombre', () => {
    const pompage = (v: string[]) => v.filter((id) => !['agri_position', 'agri_photos'].includes(id));
    // Pompe diesel gardée, sur un forage.
    const dieselGardee = visibles('diesel', 'existante', 'forage');
    expect(dieselGardee).toEqual(['agri_alim', 'agri_heures', 'agri_carburant', 'agri_mode', 'agri_source', 'agri_niveau', 'agri_culture', 'agri_mois', 'agri_position', 'agri_photos']);
    // Pompe électrique, remplacée par une neuve, sur un puits.
    const electriqueNeuve = visibles('electrique', 'neuve', 'puits');
    expect(electriqueNeuve).toEqual(['agri_alim', 'agri_heures', 'agri_electricite', 'agri_mode', 'agri_source', 'agri_niveau', 'agri_culture', 'agri_mois', 'agri_position', 'agri_photos']);
    // Aucune pompe aujourd'hui, une rivière : ni pompe, ni coût, ni projet de pompe gardée, ni photo utile.
    const aucuneRiviere = visibles('aucune', '', 'riviere');
    expect(aucuneRiviere).toEqual(['agri_alim', 'agri_source', 'agri_niveau', 'agri_culture', 'agri_mois', 'agri_position']);
    expect([dieselGardee.length, electriqueNeuve.length, aucuneRiviere.length]).toEqual([10, 10, 6]);
    expect([pompage(dieselGardee).length, pompage(electriqueNeuve).length, pompage(aucuneRiviere).length]).toEqual([8, 8, 5]);
    // Jamais plus de huit écrans de pompage, quel que soit l'état.
    for (const alim of ['', 'diesel', 'butane', 'electrique', 'aucune']) for (const mode of ['', 'neuve', 'existante']) {
      for (const source of ['', 'forage', 'puits', 'bassin', 'riviere']) expect(pompage(visibles(alim, mode, source)).length).toBeLessThanOrEqual(8);
    }
  });

  it('un écran n’est dessiné que si une de ses colonnes est servie (champDemande)', () => {
    const e = ecransAgricoles(['pompage'], { pompage: ['culture', 'mode_pompe'] });
    expect(e.map((x) => x.id)).toEqual(['accueil', 'agri_mode', 'agri_culture', 'recap']);
    expect(e[2].parts).toEqual([{ section: 'pompage', champs: ['culture'] }]);
    // Une seule question servie : l'écran n'est pas « regroupé » (pas de data-multi).
    expect(ecranAgricoleRegroupe(e[2])).toBe(false);
    expect(ecranAgricoleRegroupe(ecran('agri_culture'))).toBe(true);
    expect(ecranAgricoleRegroupe(ecran('agri_alim'))).toBe(false);
    expect(ecranAgricoleRegroupe(ecran('agri_carburant'))).toBe(false); // une ligne « Carburant » au récapitulatif, comme avant
  });

  it('plaque : sous le mode de pompe ; la photo de la plaque y est proposée seulement si photo_pompe est servie', () => {
    expect(ecran('agri_mode').parts.map((p) => p.section)).toEqual(['pompage', 'photo_pompe']);
    const sansPhoto = ecransAgricoles(['pompage'], {}).find((e) => e.id === 'agri_mode')!;
    expect(sansPhoto.parts.map((p) => p.section)).toEqual(['pompage']);
  });

  it('RA-1 — la phrase « une photo de la plaque » n’existe que si la carte photo est servie à l’écran', () => {
    for (const lang of ['fr', 'en', 'ar'] as const) {
      expect(textePlaque(false)[lang]).not.toMatch(/photo|صورة/i);
      expect(textePlaque()[lang]).not.toMatch(/photo|صورة/i);
      expect(textePlaque(true)[lang]).toMatch(/photo|صورة/i);
    }
    expect(texteEcranAgricole('agri_mode')).toBe(TEXTES_AGRICOLES.agri_mode);
    // La page choisit la phrase d'après la section réellement servie à CET écran.
    expect(astro).toContain("textePlaque(sert(e, 'photo_pompe')).fr");
    expect(astro).toContain("sert(e, 'photo_pompe') && (");
  });

  it('position (GPS + ville / adresse), photos à la fin, e-mail au récapitulatif', () => {
    expect(ecran('agri_position').parts).toEqual([
      { section: 'gps', champs: ['gps_lat', 'gps_lng'] }, { section: 'contact', champs: ['ville', 'adresse'] },
    ]);
    expect(ecran('agri_photos').parts.map((p) => p.section)).toEqual(['photo_pompe', 'photo_forage', 'photo_compteur']);
    expect(ecran('recap').parts).toEqual([{ section: 'contact', champs: ['email'] }]);
  });

  it('chaque écran a son texte FR/EN/AR et son libellé de récapitulatif ; chaque question d’un écran regroupé aussi', () => {
    for (const e of parcours.filter((x) => x.genre === 'question')) {
      for (const lang of ['fr', 'en', 'ar'] as const) {
        expect(TEXTES_AGRICOLES[e.id]?.titre[lang], `${e.id}.${lang}`).toBeTruthy();
        expect(RECAP_AGRICOLE[e.id]?.[lang], `${e.id}.${lang}`).toBeTruthy();
      }
    }
    // Une ligne par réponse au récapitulatif : chaque `data-recap-ligne` de la page a son libellé dans les trois langues.
    const lignes = [...astro.matchAll(/data-recap-ligne="([a-z_]+)"/g), ...astro.matchAll(/ligne: '([a-z_]+)'/g)].map((m) => m[1]);
    expect(lignes.length).toBeGreaterThanOrEqual(16);
    for (const cle of lignes.filter((l) => l !== 'electricite')) for (const lang of ['fr', 'en', 'ar'] as const) expect(RECAP_AGRICOLE[cle]?.[lang], `${cle}.${lang}`).toBeTruthy();
  });
});

describe('parcours agricole — écrans selon l’alimentation actuelle et le mode de pompe', () => {
  const FIN_EAU = ['agri_source', 'agri_niveau', 'agri_culture', 'agri_mois', 'agri_position', 'agri_photos'];

  it('« pas de pompe » (CQSTW9) : ni heures, ni dépenses, ni mode, ni plaque, ni débit de la pompe', () => {
    expect(visibles('aucune')).toEqual(['agri_alim', ...FIN_EAU]);
  });
  it('diesel / butane : heures, le MÊME écran de coût du carburant, mode — jamais deux écrans de coût', () => {
    expect(visibles('diesel', 'neuve')).toEqual(['agri_alim', 'agri_heures', 'agri_carburant', 'agri_mode', ...FIN_EAU]);
    expect(visibles('butane', 'neuve')).toEqual(['agri_alim', 'agri_heures', 'agri_carburant', 'agri_mode', ...FIN_EAU]);
    expect(ECRANS_AGRICOLES.find((d) => d.id === 'agri_carburant')!.champs).toEqual(['butane_bouteilles_jour', 'carburant_prix_unitaire_mad', 'depense_carburant_mad_mois']);
    expect(ECRANS_AGRICOLES.some((d) => d.id === 'agri_butane')).toBe(false);
  });
  it('électrique : la dépense d’électricité, jamais le carburant', () => {
    expect(visibles('electrique', 'neuve')).toEqual(['agri_alim', 'agri_heures', 'agri_electricite', 'agri_mode', ...FIN_EAU]);
  });
  it('UNE seule question de débit avec la pompe : heures + ce que la pompe sort par heure ; jamais le débit du forage', () => {
    expect(ecran('agri_heures').parts[0].champs).toEqual(['pompage_heures_jour', 'pompe_actuelle_debit_m3h']);
    expect(SAISIES_AGRICOLES.pompe_actuelle_debit_m3h.libelle.fr).toBe("Combien d'eau votre pompe sort-elle par heure ?");
    // Le débit du forage : posé UNE fois, sur l'écran des profondeurs, pour tous les états (petite ligne facultative).
    expect(ECRANS_AGRICOLES.filter((d) => d.champs.includes('debit_forage_m3h')).map((d) => d.id)).toEqual(['agri_niveau']);
    expect(SAISIES_AGRICOLES.debit_forage_m3h.facultatif).toBe(true);
    expect(SAISIES_AGRICOLES.debit_forage_m3h.libelle.fr).toMatch(/^Si vous avez fait un essai de pompage/);
    for (const lang of ['fr', 'en', 'ar'] as const) expect(SAISIES_AGRICOLES.debit_forage_m3h.libelle[lang]).toBeTruthy();
  });
  it('la plaque n’est posée que pour « je garde ma pompe » (pas pour neuve, ni « je ne sais pas », ni sans pompe)', () => {
    expect(posees('agri_mode', 'diesel', 'existante')).toEqual(['pompe_alim_actuelle', 'mode_pompe', 'pompe_actuelle_kw']);
    expect(posees('agri_mode', 'diesel', 'neuve')).toEqual(['pompe_alim_actuelle', 'mode_pompe']);
    expect(posees('agri_mode', 'diesel', '')).toEqual(['pompe_alim_actuelle', 'mode_pompe']);
    expect(visibles('aucune', 'existante')).not.toContain('agri_mode');
  });
  it('T1B-4 — tension et phases : seulement pour une pompe électrique gardée (un moteur diesel ou butane n’en a pas)', () => {
    expect(posees('agri_mode', 'electrique', 'existante')).toEqual(['pompe_alim_actuelle', 'mode_pompe', 'pompe_actuelle_kw', 'pompe_actuelle_tension_v', 'pompe_actuelle_phases']);
    for (const alim of ['diesel', 'butane', '']) expect(posees('agri_mode', alim, 'existante'), alim).not.toContain('pompe_actuelle_tension_v');
    expect(posees('agri_mode', 'electrique', 'neuve')).not.toContain('pompe_actuelle_phases');
    expect(posees('agri_mode', 'electrique', '')).not.toContain('pompe_actuelle_tension_v');
  });
  it('T1B-4 — la plaque porte une carte « Je ne sais pas » à côté de la puissance, en kW ou en CV, dans les blocs emboîtés', () => {
    const plaque = astro.slice(astro.indexOf("e.id === 'agri_mode' &&"), astro.indexOf("e.id === 'agri_source' &&"));
    expect(plaque).toContain('<CarteNeSaisPas pour="q-pompe-puissance-kw" />');
    expect(plaque).toContain('data-unite="kw"');
    expect(plaque).toContain('data-unite="cv"');
    // La page (page.ts) lit toujours #q-pompe-kw : un champ caché, en kW.
    expect(plaque).toContain('<input type="hidden" id="q-pompe-kw"');
    // Bloc de la plaque (pompe gardée), et dedans le bloc de la tension (pompe électrique) : la même table que l'envoi.
    expect(plaque).toContain('data-si={attrSi(BLOC_PLAQUE)}');
    expect(plaque).toContain('data-si={attrSi(BLOC_ELECTRIQUE)} data-recap-ligne="tension"');
    expect(plaque.indexOf('attrSi(BLOC_PLAQUE)')).toBeLessThan(plaque.indexOf('attrSi(BLOC_ELECTRIQUE)'));
    expect(blocAgricole('agri_mode', 'pompe_actuelle_kw')).toEqual(BLOC_PLAQUE);
    expect(blocAgricole('agri_mode', 'pompe_actuelle_tension_v')).toEqual({ ...BLOC_PLAQUE, ...BLOC_ELECTRIQUE });
    expect(blocAgricole('agri_mode', 'pompe_actuelle_phases')).toEqual({ ...BLOC_PLAQUE, ...BLOC_ELECTRIQUE });
    expect(attrSi(BLOC_PLAQUE)).toBe('mode_pompe:existante');
    expect(attrSi(BLOC_ELECTRIQUE)).toBe('pompe_alim_actuelle:electrique');
    expect(() => attrSi({ a: ['x'], b: ['y'] })).toThrow();
  });
  it('T1B-4 — la puissance tapée en CV part en kW (1 CV = 0,7355 kW, 2 décimales) ; en kW elle part telle que tapée', () => {
    expect(CV_EN_KW).toBe(0.7355);
    expect(puissanceEnKw('10', 'cv')).toBe('7.36');
    expect(puissanceEnKw('7,5', 'cv')).toBe('5.52');
    expect(puissanceEnKw('1', 'cv')).toBe('0.74');
    expect(puissanceEnKw('5,5', 'kw')).toBe('5.5');
    expect(puissanceEnKw('٧٫٥'.replace('٫', ','), 'cv')).toBe('5.52');
    expect(puissanceEnKw('', 'cv')).toBe('');
    expect(puissanceEnKw('abc', 'kw')).toBe('');
    // Ce que buildSectionReponses envoie : un nombre en kW dans la colonne inchangée.
    const raw = restreindre({ pompe_alim_actuelle: 'diesel', mode_pompe: 'existante', pompe_actuelle_kw: puissanceEnKw('10', 'cv') }, posees('agri_mode', 'diesel', 'existante'));
    expect(buildQuestionnairePostBody('pompage', raw).reponses).toEqual({ pompe_alim_actuelle: 'diesel', mode_pompe: 'existante', pompe_actuelle_kw: 7.36 });
  });
  it('alimentation pas encore connue : les écrans de la pompe restent proposés (comme avant)', () => {
    expect(visibles('')).toEqual(expect.arrayContaining(['agri_heures', 'agri_carburant', 'agri_mode']));
    expect(visibles('')).not.toContain('agri_electricite');
  });
  it('la barre d’étapes compte les écrans réellement traversés, jamais « n sur N » au-dessus de N', () => {
    for (const [alim, mode, source] of [['aucune', '', 'riviere'], ['diesel', 'existante', 'forage'], ['electrique', 'neuve', 'puits'], ['', '', '']]) {
      const c = etat(alim, mode, source);
      const total = visibles(alim, mode, source).length;
      expect(compteEtape(parcours, -1, c).total).toBe(total);
      parcours.forEach((e, k) => { if (ecranVisible(e, c)) expect(compteEtape(parcours, k, c).n).toBeLessThanOrEqual(total); });
    }
  });
  it('aperçu interne : tous les écrans visibles, quel que soit l’état', () => {
    for (const e of parcours) expect(ecranVisible(e, etat('aucune'), true), e.id).toBe(true);
  });
  it('état : un jeton « colonne=valeur » par colonne pilote, vide tant que rien n’est répondu', () => {
    // Rien de répondu : seule la photo du forage a un sens (T1B-11 : ni plaque ni compteur électrique avant les réponses).
    expect(etatAgricole(() => undefined)).toEqual(['pompe_alim_actuelle=', 'mode_pompe=', 'source_eau=', 'photos_utiles=forage']);
    expect(etatAgricole((c) => (c === 'mode_pompe' ? 'existante' : c === 'source_eau' ? 'puits' : 'diesel')))
      .toEqual(['pompe_alim_actuelle=diesel', 'mode_pompe=existante', 'source_eau=puits', 'photos_utiles=pompe+forage']);
    expect(etatAgricole(() => 4)).toEqual(['pompe_alim_actuelle=', 'mode_pompe=', 'source_eau=', 'photos_utiles=forage']);
  });
  it('T1B-6 — coût du carburant : « prix du litre de gasoil » en diesel, « prix de la bouteille » en butane, unités lisibles au récapitulatif', () => {
    const prix = JSON.parse(VARIANTES_PRIX.libelle) as Var;
    expect(prix.c).toBe('pompe_alim_actuelle');
    expect(prix.v.diesel[''][0]).toBe('Prix du litre de gasoil');
    expect(prix.v.butane[''][0]).toBe('Prix de la bouteille');
    expect(prix.v['*'][''][0]).toBe(LIBELLES_AGRICOLES.prix.fr);
    const unite = JSON.parse(VARIANTES_PRIX.unite) as Var;
    expect(unite.v.diesel['.q-unite']).toEqual(['DH le litre', 'MAD per litre', 'درهم للتر']);
    expect(unite.v.butane['.q-unite']).toEqual(['DH la bouteille', 'MAD per cylinder', 'درهم للقنينة']);
    expect(LIBELLES_AGRICOLES.bouteillesUnite.fr).toBe('bouteilles / jour');
    // L'en-tête dit aussi ce qu'on demande : gasoil / butane.
    const entete = JSON.parse(varianteEntete('agri_carburant')!) as Var;
    expect(entete.c).toBe('pompe_alim_actuelle');
    expect(entete.v.diesel['.q-h1'][0]).toMatch(/gasoil/);
    expect(entete.v.butane['.q-h1'][0]).toMatch(/butane/);
    for (const lang of [1, 2]) { expect(entete.v.diesel['.q-h1'][lang]).toBeTruthy(); expect(entete.v.butane['.q-h1'][lang]).toBeTruthy(); }
    // La page : bouteilles repliées hors butane, une carte « Je ne sais pas » qui vide tout l'écran, plus d'écran butane.
    expect(attrSi(BLOC_BUTANE)).toBe('pompe_alim_actuelle:,butane');
    expect(astro).toContain('data-si={attrSi(BLOC_BUTANE)}');
    expect(astro).toContain('<CarteNeSaisPas pour="q-carburant-prix" />');
    expect(astro).toContain('<CarteNeSaisPas pour="q-butane-bouteilles" />');
    expect(attrSi(BLOC_GASOIL)).toBe('pompe_alim_actuelle:,diesel');
    expect(astro).toContain('data-nsp-tout');
    expect(astro).not.toContain("e.id === 'agri_butane'");
  });
  it('T1B-3 — compteur, profondeur totale et débit « du forage » : forage ou puits seulement ; bassin et rivière ne les voient pas', () => {
    for (const source of ['forage', 'puits', '']) {
      expect(posees('agri_source', 'diesel', 'neuve', source), source).toContain('compteur_eau');
      expect(posees('agri_niveau', 'diesel', 'neuve', source), source).toEqual(['niveau_statique_m', 'profondeur_forage_m', 'pompe_hmt_m', 'debit_forage_m3h']);
    }
    for (const source of ['bassin', 'riviere']) {
      expect(posees('agri_source', 'diesel', 'neuve', source), source).toEqual(['source_eau', 'besoin_eau_m3j']);
      // Le niveau de l'eau, la hauteur et le besoin restent demandés (le devis les lit : `_POMPAGE_ESSENTIELS`, D-AGR-4).
      expect(posees('agri_niveau', 'aucune', '', source), source).toEqual(['niveau_statique_m', 'pompe_hmt_m']);
      expect(visibles('diesel', 'neuve', source)).toEqual(expect.arrayContaining(['agri_source', 'agri_niveau']));
    }
    expect(blocAgricole('agri_source', 'compteur_eau')).toEqual(BLOC_POINT_EAU);
    expect(blocAgricole('agri_niveau', 'profondeur_forage_m')).toEqual(BLOC_POINT_EAU);
    expect(blocAgricole('agri_niveau', 'debit_forage_m3h')).toEqual(BLOC_POINT_EAU);
    // La page replie ces blocs avec la même table (`si` → blocAgricole → attrSi).
    expect(astro).toContain("data-si={si(e.id, 'compteur_eau')}");
    expect(astro).toContain('data-si={si(e.id, b.cle)}');
  });
  it('T1B-3 — la photo du forage n’est proposée que pour un forage ou un puits ; l’écran photos suit', () => {
    const photos = (source: string) => photosAgricoles(reponses('diesel', 'neuve', source));
    expect(photos('forage')).toContain('photo_forage');
    expect(photos('puits')).toContain('photo_forage');
    expect(photos('')).toContain('photo_forage');
    expect(photos('bassin')).not.toContain('photo_forage');
    expect(photos('riviere')).not.toContain('photo_forage');
    const seulForage = ecransAgricoles(['pompage', 'photo_forage'], {});
    expect(visibles('diesel', 'neuve', 'puits', seulForage)).toContain('agri_photos');
    expect(visibles('diesel', 'neuve', 'riviere', seulForage)).not.toContain('agri_photos');
    expect(visibles('diesel', 'neuve', 'riviere')).not.toContain('agri_photos');
    expect(visibles('electrique', 'existante', 'riviere')).toContain('agri_photos');
  });
  it('écrans regroupés : data-multi, une ligne par question au récapitulatif, une carte n’avance jamais seule', () => {
    expect(astro).toContain("data-multi={multi ? 'oui' : undefined}");
    expect(astro).toContain('const multi = ecranAgricoleRegroupe(e);');
    // Les cartes d'un écran regroupé portent « avance: false » (Cartes.astro → data-avance="non") ; les jours aussi.
    expect(astro).toContain('(multi ? { ...o, avance: false } : o)');
    expect(astro).toContain("data-avance={multi ? 'non' : 'oui'}");
    // Les blocs sont de vraies boîtes (page.ts les amène à l'écran : jamais `display: contents`).
    expect(astro).not.toContain('q-agri-q');
    expect(astro).toContain('.q-agri .q-agri-bloc, .q-agri .q-agri-sous { display: grid;');
    // page.ts : une ligne par question (data-recap-ligne) et les blocs data-si mis à jour AVANT la question suivante.
    expect(page).toContain("const questions = el?.hasAttribute('data-multi')");
    expect(page).toContain('(init.pro ? recapPro(cle) : RECAP_AGRICOLE[cle])?.[currentLang] ?? cle');
    expect(page).toMatch(/document\.dispatchEvent\(new Event\('q:etat'\)\);\r?\n\s*montrerQuestionSuivante\(el\);/);
    expect(astro).toContain("document.addEventListener('q:etat', majEtat);");
    // L'envoi retire les colonnes d'un bloc replié.
    expect(page).toContain('champsPosesAgricoles(e.id, champsEnvoyes(e, part), reponseAgricole)');
    expect(RECAP_AGRICOLE.culture.fr).toBe('Culture');
    expect(RECAP_AGRICOLE.surface).toEqual({ fr: 'Surface irriguée', en: 'Irrigated area', ar: 'المساحة المسقية' });
  });
  it('RA-4 / T1B-12 — « Je ne sais pas » sur la surface ; « 1 m³ = 1 000 litres » sous le débit de la pompe et le besoin', () => {
    expect(astro).toContain('<CarteNeSaisPas pour="q-surface-irriguee" />');
    expect(astro).toContain('{!s.facultatif && <CarteNeSaisPas pour={s.id} />}');
    for (const cle of ['pompe_actuelle_debit_m3h', 'besoin_eau_m3j']) {
      const t = SAISIES_AGRICOLES[cle].note!;
      expect(t.fr, cle).toContain('1 m³ = 1 000 litres');
      expect(t.en, cle).toContain('1 m³ = 1,000 litres');
      expect(t.ar, cle).toContain('1000 لتر');
    }
    expect(SAISIES_AGRICOLES.pompe_actuelle_debit_m3h.note!.fr).toContain('Je ne sais pas');
  });
  it('T1B-11 — la hauteur ne parle de « la pompe » que si le client garde la sienne', () => {
    const base = SAISIES_AGRICOLES.pompe_hmt_m.libelle;
    expect(base.fr).not.toMatch(/pompe/i);
    expect(base.en).not.toMatch(/pump/i);
    const cfg = JSON.parse(VARIANTES_LIBELLES.hmt) as Var;
    expect(cfg.c).toBe('mode_pompe');
    expect(cfg.v['*'][''][0]).toBe(base.fr);
    expect(cfg.v.existante[''][0]).toMatch(/la pompe/);
    expect(cfg.v.existante[''][1]).toMatch(/the pump/);
    expect(cfg.v.existante[''][2]).toBeTruthy();
  });
  it('T1B-11 — plaque seulement pour une pompe gardée, compteur électrique seulement pour une alimentation électrique', () => {
    const photos = (alim: string, mode: string, source = 'forage') => photosAgricoles(reponses(alim, mode, source));
    expect(photos('diesel', 'existante')).toEqual(['photo_pompe', 'photo_forage']);
    expect(photos('electrique', 'existante')).toEqual(['photo_pompe', 'photo_forage', 'photo_compteur']);
    expect(photos('electrique', 'neuve')).toEqual(['photo_forage', 'photo_compteur']);
    expect(photos('butane', 'neuve')).toEqual(['photo_forage']);
    expect(photos('aucune', '')).toEqual(['photo_forage']);
    expect(photos('aucune', 'existante')).not.toContain('photo_pompe');
    expect(photos('', '')).toEqual(['photo_forage']);
    expect(visibles('aucune', '', 'riviere')).not.toContain('agri_photos');
    expect(visibles('aucune', '', 'forage')).toContain('agri_photos');
    expect(etat('butane', 'neuve', 'bassin').has('photos_utiles=aucune')).toBe(true);
    expect(etat('electrique', 'existante', 'forage').has('photos_utiles=pompe+forage+compteur')).toBe(true);
  });
  it('T1B-3 — le texte dit « puits » quand la source est un puits (libellés rejoués par le script de la page)', () => {
    for (const cle of ['compteur', 'profondeur', 'debitForage'] as const) {
      const cfg = JSON.parse(VARIANTES_LIBELLES[cle]) as Var;
      expect(cfg.c).toBe('source_eau');
      const base = cfg.v['*'][''];
      const puits = cfg.v.puits[''];
      expect(base[0], cle).toMatch(/forage/);
      expect(puits[0], cle).toMatch(/puits/);
      expect(puits[0], cle).not.toMatch(/forage/);
      expect(puits[1], cle).toMatch(/well/);
      expect(puits[2], cle).toBeTruthy();
    }
    expect(varianteEntete('agri_niveau')).toBeUndefined();
    // Les en-têtes de l'eau, posés pour toute source, ne parlent ni de forage ni de « la pompe ».
    for (const id of ['agri_source', 'agri_niveau']) for (const lang of ['fr', 'en'] as const) {
      expect(TEXTES_AGRICOLES[id].titre[lang], id).not.toMatch(/forage|borehole|la pompe|the pump/i);
      expect(TEXTES_AGRICOLES[id].surtitre[lang], id).not.toMatch(/forage|borehole/i);
    }
    expect(SAISIES_AGRICOLES.niveau_statique_m.libelle.fr).not.toMatch(/forage|la pompe/i);
    expect(SAISIES_AGRICOLES.niveau_statique_m.libelle.en).not.toMatch(/borehole|the pump/i);
    expect(astro).toContain('data-var={varianteEntete(e.id)}');
    expect(astro).toContain('data-var={b.variante}');
    expect(astro).toContain('data-var={VARIANTES_LIBELLES.compteur}');
    expect(astro).toContain('data-photo-carte={p.section}');
  });
});

describe('parcours agricole — corps POST de chaque écran', () => {
  it('un écran n’envoie que SES colonnes visibles (plus la condition exigée par buildSectionReponses)', () => {
    expect(reponsesEcran('agri_alim', 'butane', 'neuve')).toEqual({ pompe_alim_actuelle: 'butane' });
    expect(reponsesEcran('agri_heures', 'diesel', 'neuve')).toEqual({ pompe_alim_actuelle: 'diesel', pompage_heures_jour: 6, pompe_actuelle_debit_m3h: 8 });
    expect(reponsesEcran('agri_source', 'diesel', 'neuve')).toEqual({ source_eau: 'forage', compteur_eau: true, besoin_eau_m3j: 60 });
    expect(reponsesEcran('agri_source', 'diesel', 'neuve', 'riviere')).toEqual({ source_eau: 'riviere', besoin_eau_m3j: 60 });
    expect(reponsesEcran('agri_niveau', 'aucune', '')).toEqual({ niveau_statique_m: 40, profondeur_forage_m: 120, pompe_hmt_m: 60, debit_forage_m3h: 10 });
    expect(reponsesEcran('agri_niveau', 'aucune', '', 'bassin')).toEqual({ niveau_statique_m: 40, pompe_hmt_m: 60 });
    expect(reponsesEcran('agri_culture', 'diesel', 'neuve')).toEqual({ culture: 'agrumes', surface_irriguee_ha: 5, irrigation_methode: 'goutte' });
    expect(reponsesEcran('agri_mois', 'diesel', 'neuve')).toEqual({ mois_irrigation: [4, 5, 6], jours_irrigation_semaine: 5 });
  });
  it('dépenses : celles de l’alimentation déclarée, jamais les autres', () => {
    // Butane (fondateur 09/12/2026) : les bouteilles par jour seulement — le prix de la bouteille est réglementé.
    expect(reponsesEcran('agri_carburant', 'butane', '')).toEqual({ pompe_alim_actuelle: 'butane', butane_bouteilles_jour: 2 });
    expect(posees('agri_carburant', 'butane', '')).not.toContain('carburant_prix_unitaire_mad');
    // Gasoil : le champ « bouteilles » est replié par la page ; même rempli, il ne part jamais.
    expect(posees('agri_carburant', 'diesel', '')).not.toContain('butane_bouteilles_jour');
    expect(reponsesEcran('agri_carburant', 'diesel', '')).toEqual({ pompe_alim_actuelle: 'diesel', carburant_prix_unitaire_mad: 12, depense_carburant_mad_mois: 1500 });
    expect(reponsesEcran('agri_electricite', 'electrique', '')).toEqual({ pompe_alim_actuelle: 'electrique', depense_electricite_pompe_mad_mois: 900 });
    expect(reponsesEcran('agri_electricite', 'diesel', '')).toEqual({ pompe_alim_actuelle: 'diesel' });
  });
  it('plaque : envoyée avec le mode « existante » qui la justifie ; jamais pour une pompe neuve ; tension pour l’électrique seulement', () => {
    expect(reponsesEcran('agri_mode', 'diesel', 'existante')).toEqual({ pompe_alim_actuelle: 'diesel', mode_pompe: 'existante', pompe_actuelle_kw: 5.5 });
    expect(reponsesEcran('agri_mode', 'electrique', 'existante')).toEqual({
      pompe_alim_actuelle: 'electrique', mode_pompe: 'existante', pompe_actuelle_kw: 5.5, pompe_actuelle_tension_v: 380, pompe_actuelle_phases: 'tri',
    });
    expect(reponsesEcran('agri_mode', 'diesel', 'neuve')).toEqual({ pompe_alim_actuelle: 'diesel', mode_pompe: 'neuve' });
    expect(reponsesEcran('agri_mode', 'electrique', 'neuve')).toEqual({ pompe_alim_actuelle: 'electrique', mode_pompe: 'neuve' });
  });
  it('un écran d’un autre parcours (ou sans bloc) garde sa liste telle quelle', () => {
    expect(champsPosesAgricoles('facture', ['facture_hiver'], () => '')).toEqual(['facture_hiver']);
    expect(champsPosesAgricoles('agri_heures', ['pompage_heures_jour'], () => '')).toEqual(['pompage_heures_jour']);
    expect(champsPosesAgricoles('agri_mode', undefined, () => '')).toBeUndefined();
  });
  it('aucune valeur par défaut : un écran sans réponse n’envoie rien', () => {
    for (const d of ECRANS_AGRICOLES) {
      const e = ecran(d.id);
      const part = e.parts.find((p) => p.section === 'pompage')!;
      expect(buildQuestionnairePostBody('pompage', restreindre({}, champsEnvoyes(e, part))).reponses, d.id).toEqual({});
    }
  });
});

describe('parcours agricole — reprise', () => {
  it('rien de répondu : l’accueil ; puis le premier écran visible encore vide', () => {
    expect(indexReprise(parcours, {}, {}, etat())).toBe(0);
    const prefill = { pompe_alim_actuelle: 'diesel', pompage_heures_jour: 6 };
    expect(parcours[indexReprise(parcours, prefill, {}, etat('diesel'))].id).toBe('agri_carburant');
  });
  it('« pas de pompe » : la reprise saute les écrans de la pompe', () => {
    const prefill = { pompe_alim_actuelle: 'aucune' };
    expect(parcours[indexReprise(parcours, prefill, {}, etat('aucune'))].id).toBe('agri_source');
  });
});

describe('parcours agricole — parité contrat ↔ écrans ↔ contrôles', () => {
  const debut = page.indexOf("case 'pompage':");
  const collecte = page.slice(debut, page.indexOf('};', debut));

  it('chaque colonne pompage du contrat est sur exactement UN écran', () => {
    const toutes = ECRANS_AGRICOLES.flatMap((d) => d.champs);
    expect([...toutes].sort()).toEqual([...COLONNES].sort());
    expect(new Set(toutes).size).toBe(toutes.length);
  });

  it('pour un état donné, chaque colonne posable l’est au plus une fois ; debit_forage_m3h exactement une fois pour un forage ou un puits', () => {
    for (const alim of ['', 'diesel', 'butane', 'electrique', 'aucune']) for (const mode of ['', 'neuve', 'existante']) {
      for (const source of ['', 'forage', 'puits', 'bassin', 'riviere']) {
        const c = etat(alim, mode, source);
        const cols = parcours.filter((e) => e.genre === 'question' && ecranVisible(e, c) && e.parts.some((p) => p.section === 'pompage'))
          // Les colonnes PROPRES de l'écran (la condition `avec`, l'alimentation, est répétée exprès : elle n'est pas posée).
          .flatMap((e) => posees(e.id, alim, mode, source).filter((x) => e.parts[0].champs!.includes(x)));
        const pompage = cols.filter((x) => COLONNES.includes(x));
        expect(new Set(pompage).size, `${alim}/${mode}/${source}`).toBe(pompage.length);
        const debit = pompage.filter((x) => x === 'debit_forage_m3h').length;
        expect(debit, `${alim}/${mode}/${source}`).toBe(['', 'forage', 'puits'].includes(source) ? 1 : 0);
      }
    }
  });

  it('chaque colonne a un contrôle dessiné par ParcoursAgricole et lu par la collecte', () => {
    const idsSaisies = Object.values(SAISIES_AGRICOLES).map((s) => s.id);
    for (const col of COLONNES) {
      const ligne = collecte.split('\n').find((l) => l.trim().startsWith(`${col}:`));
      expect(ligne, col).toBeDefined();
      const m = /(montant|fieldVal|choixCarte|choixMultiples|choixSegment|reponseAgricole)\('([^']+)'\)/.exec(ligne!);
      expect(m, col).not.toBeNull();
      const [, lecteur, cle] = m!;
      if (lecteur === 'montant' || lecteur === 'fieldVal') {
        expect(idsSaisies.includes(cle) || astro.includes(`id="${cle}"`), `${col} → #${cle}`).toBe(true);
      } else if (lecteur === 'choixSegment') {
        expect(astro).toContain('data-seg={cle}');
        expect(ECRANS_AGRICOLES.find((d) => d.id === 'agri_mode')!.champs).toContain(cle);
      } else {
        expect(cle in OPTIONS_AGRICOLES || astro.includes(`data-champ="${cle}"`), `${col} → [data-champ=${cle}]`).toBe(true);
      }
    }
  });

  it('choix fermés des cartes = contrat lead_pompage.json (aucune valeur inventée)', () => {
    for (const champ of ['source_eau', 'irrigation_methode', 'pompe_alim_actuelle', 'mode_pompe']) {
      const cartes = OPTIONS_AGRICOLES[champ].map((o) => o.valeur).filter((v) => v !== '');
      expect([...cartes].sort(), champ).toEqual([...(choixContrat(champ) ?? [])].sort());
    }
    expect(OPTIONS_AGRICOLES.compteur_eau.map((o) => o.valeur)).toEqual(['oui', 'non']);
    const phases = CHAMPS_POMPAGE_CQST.find((c) => c.cle === 'pompe_actuelle_phases')!.options!.map((o) => o.value);
    expect(phases).toEqual(choixContrat('pompe_actuelle_phases'));
  });

  it('les jours d’irrigation ne sont jamais pré-remplis (AGQ34, D-AGQ-6) ; aucun m³/jour calculé', () => {
    const jours = astro.slice(astro.indexOf('data-recap-ligne="jours"'), astro.indexOf('(SAISIES_ECRAN[e.id] ?? [])'));
    expect(jours).toContain('aria-pressed="false"');
    expect(jours).not.toContain('prefill');
    // Seule la colonne DÉCLARÉE par le client (`besoin_eau_m3j`, son besoin) est nommée ; aucun volume calculé.
    expect(astro).not.toMatch(/(?<!besoin_eau_)m3j|m³ ?\/ ?jour/i);
  });
});
