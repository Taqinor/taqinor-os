// L5 questionnaire (08/12/2026, lane W2-AGRI) — parcours AGRICOLE « une question par écran ».
// Logique pure (lib/questionnaireParcoursAgricole.ts) : liste des écrans selon l'alimentation
// actuelle et le mode de pompe, corps POST de chaque écran (ses seules colonnes + la condition
// que buildSectionReponses exige), reprise, aperçu interne. Puis la parité contrat ↔ contrôles :
// chaque colonne de pompage écrite par le questionnaire a exactement un écran et un contrôle.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildQuestionnairePostBody } from '../src/lib/questionnaire';
import { CHAMPS_POMPAGE_CQST } from '../src/lib/questionnaireChamps';
import { type EcranParcours, champsEnvoyes, compteEtape, ecranVisible, indexReprise, restreindre } from '../src/lib/questionnaireParcours';
import {
  CV_EN_KW, ECRANS_AGRICOLES, ecransAgricoles, estParcoursAgricole, etatAgricole, photosAgricoles, puissanceEnKw,
} from '../src/lib/questionnaireParcoursAgricole';
import { OPTIONS_AGRICOLES, RECAP_AGRICOLE, SAISIES_AGRICOLES, TEXTES_AGRICOLES, LIBELLES_AGRICOLES, VARIANTES_PRIX, texteEcranAgricole, varianteEntete } from '../src/lib/questionnaireTextesAgricole';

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

/** Toutes les colonnes de pompage remplies, comme si le client avait tout répondu. */
const TOUT: Record<string, unknown> = {
  source_eau: 'forage', niveau_statique_m: 40, besoin_eau_m3j: 60, surface_irriguee_ha: 5, culture: 'agrumes',
  irrigation_methode: 'goutte', butane_bouteilles_jour: 2, carburant_prix_unitaire_mad: 12,
  depense_carburant_mad_mois: 1500, mois_irrigation: [4, 5, 6], jours_irrigation_semaine: '5', compteur_eau: 'oui',
  pompe_hmt_m: 60, pompe_actuelle_debit_m3h: 8, pompage_heures_jour: 6, pompe_actuelle_kw: 5.5,
  pompe_actuelle_tension_v: '380', pompe_actuelle_phases: 'tri', profondeur_forage_m: 120, debit_forage_m3h: 10,
  depense_electricite_pompe_mad_mois: 900,
};
/** Corps POST `reponses` d'un écran (part pompage), exactement comme page.ts le construit. */
function reponsesEcran(id: string, alim: string, mode: string): Record<string, unknown> {
  const e = ecran(id);
  const part = e.parts.find((p) => p.section === 'pompage')!;
  const raw = restreindre({ ...TOUT, pompe_alim_actuelle: alim || undefined, mode_pompe: mode || undefined }, champsEnvoyes(e, part));
  return buildQuestionnairePostBody('pompage', raw).reponses as Record<string, unknown>;
}

describe('parcours agricole — reconnaissance et écrans servis', () => {
  it('un lien agricole se reconnaît à ses sections de pompage ; jamais un particulier ni un pro', () => {
    expect(estParcoursAgricole(['pompage', 'gps'])).toBe(true);
    expect(estParcoursAgricole(['photo_forage'])).toBe(true);
    expect(estParcoursAgricole(['energie', 'toiture', 'gps'])).toBe(false);
    expect(estParcoursAgricole(['reseau', 'activite', 'site'])).toBe(false);
  });

  it('ordre : accueil, ce que l’agriculteur sait, le technique, position, photos, récapitulatif', () => {
    expect(parcours.map((e) => e.id)).toEqual([
      'accueil', 'agri_culture', 'agri_methode', 'agri_mois', 'agri_jours', 'agri_alim', 'agri_heures',
      'agri_carburant', 'agri_electricite', 'agri_mode', 'agri_plaque', 'agri_plaque_tension', 'agri_source', 'agri_compteur_eau', 'agri_besoin',
      'agri_niveau', 'agri_profondeur', 'agri_debit_forage', 'agri_debit_pompe', 'agri_hmt', 'agri_position', 'agri_photos', 'recap',
    ]);
  });

  it('un écran n’est dessiné que si une de ses colonnes est servie (champDemande)', () => {
    const e = ecransAgricoles(['pompage'], { pompage: ['culture', 'mode_pompe'] });
    expect(e.map((x) => x.id)).toEqual(['accueil', 'agri_culture', 'agri_mode', 'recap']);
    expect(e[1].parts).toEqual([{ section: 'pompage', champs: ['culture'] }]);
  });

  it('plaque : la photo de la plaque y est proposée seulement si photo_pompe est servie', () => {
    expect(ecran('agri_plaque').parts.map((p) => p.section)).toEqual(['pompage', 'photo_pompe']);
    const sansPhoto = ecransAgricoles(['pompage'], {}).find((e) => e.id === 'agri_plaque')!;
    expect(sansPhoto.parts.map((p) => p.section)).toEqual(['pompage']);
  });

  it('RA-1 — la phrase « une photo de la plaque » n’existe que si la carte photo est servie ; sinon l’écran demande seulement ce qui est écrit', () => {
    const sansPhoto = ecransAgricoles(['pompage'], {}).find((e) => e.id === 'agri_plaque')!;
    expect(sansPhoto.parts.some((p) => p.section === 'photo_pompe')).toBe(false);
    for (const lang of ['fr', 'en', 'ar'] as const) {
      expect(texteEcranAgricole('agri_plaque', { photoPompe: false }).pourquoi[lang]).not.toMatch(/photo|صورة/i);
      expect(texteEcranAgricole('agri_plaque').pourquoi[lang]).not.toMatch(/photo|صورة/i);
      expect(texteEcranAgricole('agri_plaque', { photoPompe: true }).pourquoi[lang]).toMatch(/photo|صورة/i);
    }
    // Les autres écrans ne changent pas selon la photo.
    expect(texteEcranAgricole('agri_mode', { photoPompe: true })).toBe(TEXTES_AGRICOLES.agri_mode);
    // La page choisit le texte d'après la section réellement servie à CET écran.
    const astro = read('../src/components/questionnaire/ParcoursAgricole.astro');
    expect(astro).toContain("texteEcranAgricole(e.id, { photoPompe: sert(e, 'photo_pompe') })");
    expect(astro).toContain("sert(e, 'photo_pompe') && (");
  });

  it('position (GPS + ville / adresse), photos à la fin, e-mail au récapitulatif', () => {
    expect(ecran('agri_position').parts).toEqual([
      { section: 'gps', champs: ['gps_lat', 'gps_lng'] }, { section: 'contact', champs: ['ville', 'adresse'] },
    ]);
    expect(ecran('agri_photos').parts.map((p) => p.section)).toEqual(['photo_pompe', 'photo_forage', 'photo_compteur']);
    expect(ecran('recap').parts).toEqual([{ section: 'contact', champs: ['email'] }]);
  });

  it('chaque écran a son texte FR/EN/AR et son libellé de récapitulatif', () => {
    for (const e of parcours.filter((x) => x.genre === 'question')) {
      for (const lang of ['fr', 'en', 'ar'] as const) {
        expect(TEXTES_AGRICOLES[e.id]?.titre[lang], `${e.id}.${lang}`).toBeTruthy();
        expect(RECAP_AGRICOLE[e.id]?.[lang], `${e.id}.${lang}`).toBeTruthy();
      }
    }
  });
});

describe('parcours agricole — écrans selon l’alimentation actuelle et le mode de pompe', () => {
  const COMMUNS = ['agri_culture', 'agri_methode', 'agri_mois', 'agri_jours', 'agri_alim'];
  const TECHNIQUE = ['agri_source', 'agri_compteur_eau', 'agri_besoin', 'agri_niveau', 'agri_profondeur', 'agri_debit_forage'];
  const FIN = ['agri_hmt', 'agri_position', 'agri_photos'];

  it('« pas de pompe » (CQSTW9) : ni heures, ni dépenses, ni mode, ni plaque, ni débit de la pompe', () => {
    expect(visibles('aucune')).toEqual([...COMMUNS, ...TECHNIQUE, ...FIN]);
  });
  it('diesel : heures, carburant (sans butane), mode, débit de la pompe', () => {
    expect(visibles('diesel', 'neuve')).toEqual([...COMMUNS, 'agri_heures', 'agri_carburant', 'agri_mode', ...TECHNIQUE, 'agri_debit_pompe', ...FIN]);
  });
  it('butane : le MÊME écran de coût (bouteilles par jour, prix de la bouteille, dépense facultative) — jamais deux écrans', () => {
    expect(visibles('butane', 'neuve')).toEqual([...COMMUNS, 'agri_heures', 'agri_carburant', 'agri_mode', ...TECHNIQUE, 'agri_debit_pompe', ...FIN]);
    expect(ECRANS_AGRICOLES.find((d) => d.id === 'agri_carburant')!.champs).toEqual(['butane_bouteilles_jour', 'carburant_prix_unitaire_mad', 'depense_carburant_mad_mois']);
    expect(ECRANS_AGRICOLES.some((d) => d.id === 'agri_butane')).toBe(false);
  });
  it('électrique : la dépense d’électricité, jamais le carburant', () => {
    expect(visibles('electrique', 'neuve')).toEqual([...COMMUNS, 'agri_heures', 'agri_electricite', 'agri_mode', ...TECHNIQUE, 'agri_debit_pompe', ...FIN]);
  });
  it('la plaque n’apparaît que pour « je garde ma pompe » (pas pour neuve ni « je ne sais pas »)', () => {
    expect(visibles('diesel', 'existante')).toContain('agri_plaque');
    expect(visibles('diesel', 'neuve')).not.toContain('agri_plaque');
    expect(visibles('diesel', '')).not.toContain('agri_plaque');
    expect(visibles('aucune', 'existante')).not.toContain('agri_plaque');
  });
  it('T1B-4 — tension et phases : seulement sur la plaque d’une pompe électrique gardée (un moteur diesel ou butane n’en a pas)', () => {
    expect(visibles('electrique', 'existante')).toContain('agri_plaque_tension');
    for (const alim of ['diesel', 'butane', 'aucune', '']) expect(visibles(alim, 'existante'), alim).not.toContain('agri_plaque_tension');
    expect(visibles('electrique', 'neuve')).not.toContain('agri_plaque_tension');
    expect(visibles('electrique', '')).not.toContain('agri_plaque_tension');
    // La puissance, elle, est demandée pour toute pompe gardée.
    expect(visibles('diesel', 'existante')).toContain('agri_plaque');
  });
  it('T1B-4 — la plaque porte une carte « Je ne sais pas » à côté de la puissance, en kW ou en CV', () => {
    const astro = read('../src/components/questionnaire/ParcoursAgricole.astro');
    const plaque = astro.slice(astro.indexOf("e.id === 'agri_plaque' &&"), astro.indexOf("e.id === 'agri_plaque_tension' &&"));
    expect(plaque).toContain('<CarteNeSaisPas pour="q-pompe-puissance-kw" />');
    expect(plaque).toContain('data-unite="kw"');
    expect(plaque).toContain('data-unite="cv"');
    // La page (page.ts, inchangée) lit toujours #q-pompe-kw : un champ caché, en kW.
    expect(plaque).toContain('<input type="hidden" id="q-pompe-kw"');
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
    const e = ecran('agri_plaque');
    const part = e.parts.find((p) => p.section === 'pompage')!;
    const raw = restreindre({ pompe_alim_actuelle: 'diesel', mode_pompe: 'existante', pompe_actuelle_kw: puissanceEnKw('10', 'cv') }, champsEnvoyes(e, part));
    expect(buildQuestionnairePostBody('pompage', raw).reponses).toEqual({ pompe_alim_actuelle: 'diesel', mode_pompe: 'existante', pompe_actuelle_kw: 7.36 });
  });
  it('alimentation pas encore connue : les écrans de la pompe restent proposés (comme avant)', () => {
    expect(visibles('')).toEqual(expect.arrayContaining(['agri_heures', 'agri_carburant', 'agri_mode', 'agri_debit_pompe']));
    expect(visibles('')).not.toContain('agri_electricite');
  });
  it('la barre d’étapes compte les écrans réellement traversés', () => {
    expect(compteEtape(parcours, -1, etat('aucune')).total).toBe(visibles('aucune').length);
    expect(compteEtape(parcours, -1, etat('diesel', 'existante')).total).toBe(visibles('diesel', 'existante').length);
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
    const prix = JSON.parse(VARIANTES_PRIX.libelle) as { c: string; v: Record<string, Record<string, string[]>> };
    expect(prix.c).toBe('pompe_alim_actuelle');
    expect(prix.v.diesel[''][0]).toBe('Prix du litre de gasoil');
    expect(prix.v.butane[''][0]).toBe('Prix de la bouteille');
    expect(prix.v['*'][''][0]).toBe(LIBELLES_AGRICOLES.prix.fr);
    const unite = JSON.parse(VARIANTES_PRIX.unite) as typeof prix;
    expect(unite.v.diesel['.q-unite']).toEqual(['DH le litre', 'MAD per litre', 'درهم للتر']);
    expect(unite.v.butane['.q-unite']).toEqual(['DH la bouteille', 'MAD per cylinder', 'درهم للقنينة']);
    expect(LIBELLES_AGRICOLES.bouteillesUnite.fr).toBe('bouteilles / jour');
    // L'en-tête dit aussi ce qu'on demande : gasoil / butane.
    const entete = JSON.parse(varianteEntete('agri_carburant')!) as typeof prix;
    expect(entete.c).toBe('pompe_alim_actuelle');
    expect(entete.v.diesel['.q-h1'][0]).toMatch(/gasoil/);
    expect(entete.v.butane['.q-h1'][0]).toMatch(/butane/);
    for (const lang of [1, 2]) { expect(entete.v.diesel['.q-h1'][lang]).toBeTruthy(); expect(entete.v.butane['.q-h1'][lang]).toBeTruthy(); }
    // La page : bouteilles repliées hors butane, une carte « Je ne sais pas » qui vide tout l'écran, plus d'écran butane.
    const astro = read('../src/components/questionnaire/ParcoursAgricole.astro');
    expect(astro).toContain('data-si="pompe_alim_actuelle:,butane"');
    expect(astro).toContain('<CarteNeSaisPas pour="q-carburant-prix" />');
    expect(astro).toContain('data-nsp-tout');
    expect(astro).not.toContain("e.id === 'agri_butane'");
    expect(Object.keys(SAISIES_AGRICOLES)).not.toContain('agri_butane');
  });
  it('T1B-3 — profondeur totale, débit et compteur « du forage » : forage ou puits seulement ; bassin et rivière ne les voient pas', () => {
    const SANS = ['agri_compteur_eau', 'agri_profondeur', 'agri_debit_forage'];
    for (const source of ['forage', 'puits', '']) for (const id of SANS) expect(visibles('diesel', 'neuve', source), `${source} ${id}`).toContain(id);
    for (const source of ['bassin', 'riviere']) {
      const v = visibles('diesel', 'neuve', source);
      for (const id of SANS) expect(v, `${source} ${id}`).not.toContain(id);
      // Le niveau de l'eau et le besoin restent demandés (le devis les lit : `_POMPAGE_ESSENTIELS`, D-AGR-4).
      expect(v).toEqual(expect.arrayContaining(['agri_source', 'agri_niveau', 'agri_besoin', 'agri_hmt']));
    }
    expect(visibles('aucune', '', 'riviere')).toEqual(expect.arrayContaining(['agri_niveau', 'agri_hmt']));
  });
  it('T1B-3 — la photo du forage n’est proposée que pour un forage ou un puits ; l’écran photos suit', () => {
    const photos = (source: string) => photosAgricoles(reponses('diesel', 'neuve', source));
    expect(photos('forage')).toContain('photo_forage');
    expect(photos('puits')).toContain('photo_forage');
    expect(photos('')).toContain('photo_forage');
    expect(photos('bassin')).not.toContain('photo_forage');
    expect(photos('riviere')).not.toContain('photo_forage');
    // Un lien qui ne sert QUE la photo du forage : pour une rivière, plus aucun écran photos.
    const seulForage = ecransAgricoles(['pompage', 'photo_forage'], {});
    expect(visibles('diesel', 'neuve', 'puits', seulForage)).toContain('agri_photos');
    expect(visibles('diesel', 'neuve', 'riviere', seulForage)).not.toContain('agri_photos');
    // Toutes les photos servies, rivière, pompe neuve au diesel : plus aucune photo n'a de sens, l'écran saute.
    expect(visibles('diesel', 'neuve', 'riviere')).not.toContain('agri_photos');
    // Rivière mais pompe électrique gardée : la plaque et le compteur gardent l'écran.
    expect(visibles('electrique', 'existante', 'riviere')).toContain('agri_photos');
  });
  it('restes du tour 1 — culture + surface : le « Je ne sais pas » de la surface ne saute pas la culture, une ligne par question au récapitulatif', () => {
    const astro = read('../src/components/questionnaire/ParcoursAgricole.astro');
    const page = read('../src/scripts/questionnaire/page.ts');
    const controles = read('../src/scripts/questionnaire/controles.ts');
    // L'écran porte data-multi quand il pose les deux questions : l'avance attend un écran complet.
    expect(astro).toContain("data-multi={cultureEtSurface(e) ? 'oui' : undefined}");
    expect(astro).toContain("e.id === 'agri_culture' && sert(e, 'pompage', 'culture') && sert(e, 'pompage', 'surface_irriguee_ha')");
    expect(controles).toContain('const avance = on && (!ecranMulti || ecranComplet(ecranMulti));');
    // Une ligne par question : « Culture : Blé », « Surface irriguée : Je ne sais pas » (jamais mêlées).
    expect(astro).toContain('data-recap-ligne="culture"');
    expect(astro).toContain('<div class="q-agri-q" data-recap-ligne="surface">');
    expect(astro).toContain('.q-agri .q-contenu, .q-agri .q-agri-q { display: contents; }');
    expect(page).toContain("const questions = el?.hasAttribute('data-multi')");
    // Le libellé suit le parcours : « surface » du pro (« Pose ») ne passe jamais devant celui de l'agriculteur.
    expect(page).toContain('(init.pro ? recapPro(cle) : RECAP_AGRICOLE[cle])?.[currentLang] ?? cle');
    expect(RECAP_AGRICOLE.culture.fr).toBe('Culture');
    expect(RECAP_AGRICOLE.surface).toEqual({ fr: 'Surface irriguée', en: 'Irrigated area', ar: 'المساحة المسقية' });
  });
  it('RA-4 / T1B-12 — « Je ne sais pas » sur la surface ; « 1 m³ = 1 000 litres » sur les deux écrans de débit', () => {
    const astro = read('../src/components/questionnaire/ParcoursAgricole.astro');
    expect(astro).toContain('<CarteNeSaisPas pour="q-surface-irriguee" />');
    for (const id of ['agri_debit_forage', 'agri_debit_pompe', 'agri_besoin']) {
      const t = TEXTES_AGRICOLES[id].pourquoi;
      expect(t.fr, id).toContain('1 m³ = 1 000 litres');
      expect(t.en, id).toContain('1 m³ = 1,000 litres');
      expect(t.ar, id).toContain('1000 لتر');
    }
    // La variante « puits » du débit garde l'équivalence dans les trois langues.
    const puits = (JSON.parse(varianteEntete('agri_debit_forage')!) as { v: Record<string, Record<string, string[]>> }).v.puits['.q-why'];
    expect(puits[0]).toContain('1 m³ = 1 000 litres');
    expect(puits[1]).toContain('1 m³ = 1,000 litres');
    expect(puits[2]).toContain('1000 لتر');
    expect(TEXTES_AGRICOLES.agri_debit_pompe.pourquoi.fr).toContain('Je ne sais pas');
  });
  it('T1B-11 — la question de hauteur ne parle de « la pompe » que si le client garde la sienne', () => {
    const base = TEXTES_AGRICOLES.agri_hmt;
    for (const t of [base.titre.fr, base.titre.en, base.titre.ar]) expect(t).toBeTruthy();
    expect(base.titre.fr).toBe("De quelle profondeur l'eau doit-elle monter, plus la hauteur jusqu'au bassin ?");
    expect(base.titre.fr).not.toMatch(/pompe/i);
    expect(base.titre.en).not.toMatch(/pump/i);
    const cfg = JSON.parse(varianteEntete('agri_hmt')!) as { c: string; v: Record<string, Record<string, string[]>> };
    expect(cfg.c).toBe('mode_pompe');
    expect(cfg.v['*']['.q-h1'][0]).toBe(base.titre.fr);
    expect(cfg.v.existante['.q-h1'][0]).toMatch(/la pompe/);
    expect(cfg.v.existante['.q-h1'][1]).toMatch(/the pump/);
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
    // Sans pompe, avec une rivière : aucun écran photos.
    expect(visibles('aucune', '', 'riviere')).not.toContain('agri_photos');
    expect(visibles('aucune', '', 'forage')).toContain('agri_photos');
    // Le jeton d'état suit la liste (écran sauté quand « aucune »).
    expect(etat('butane', 'neuve', 'bassin').has('photos_utiles=aucune')).toBe(true);
    expect(etat('electrique', 'existante', 'forage').has('photos_utiles=pompe+forage+compteur')).toBe(true);
  });
  it('T1B-3 — le texte dit « puits » quand la source est un puits (en-tête rejoué par le script de la page)', () => {
    for (const id of ['agri_compteur_eau', 'agri_profondeur', 'agri_debit_forage']) {
      const cfg = JSON.parse(varianteEntete(id)!) as { c: string; v: Record<string, Record<string, string[]>> };
      expect(cfg.c).toBe('source_eau');
      const base = cfg.v['*']['.q-h1'];
      const puits = cfg.v.puits['.q-h1'];
      expect(base[0], id).toMatch(/forage/);
      expect(puits[0], id).toMatch(/puits/);
      expect(puits[0], id).not.toMatch(/forage/);
      expect(puits[1], id).toMatch(/well/);
      expect(puits[2], id).toBeTruthy();
      if (id !== 'agri_compteur_eau') expect(cfg.v.puits['.q-eyebrow'][0]).toBe('Votre puits');
    }
    expect(varianteEntete('agri_niveau')).toBeUndefined();
    // Le niveau de l'eau, demandé pour toute source, ne parle ni de forage ni de « la pompe ».
    for (const lang of ['fr', 'en'] as const) {
      expect(TEXTES_AGRICOLES.agri_niveau.titre[lang]).not.toMatch(/forage|borehole|la pompe|the pump/i);
      expect(TEXTES_AGRICOLES.agri_niveau.surtitre[lang]).not.toMatch(/forage|borehole/i);
    }
    const astro = read('../src/components/questionnaire/ParcoursAgricole.astro');
    expect(astro).toContain('data-var={varianteEntete(e.id)}');
    expect(astro).toContain('data-photo-carte={p.section}');
  });
});

describe('parcours agricole — corps POST de chaque écran', () => {
  it('un écran n’envoie que SES colonnes (plus la condition exigée par buildSectionReponses)', () => {
    expect(reponsesEcran('agri_culture', 'diesel', 'neuve')).toEqual({ culture: 'agrumes', surface_irriguee_ha: 5 });
    expect(reponsesEcran('agri_mois', 'diesel', 'neuve')).toEqual({ mois_irrigation: [4, 5, 6] });
    expect(reponsesEcran('agri_jours', 'diesel', 'neuve')).toEqual({ jours_irrigation_semaine: 5 });
    expect(reponsesEcran('agri_alim', 'butane', 'neuve')).toEqual({ pompe_alim_actuelle: 'butane' });
    expect(reponsesEcran('agri_heures', 'diesel', 'neuve')).toEqual({ pompe_alim_actuelle: 'diesel', pompage_heures_jour: 6 });
    expect(reponsesEcran('agri_compteur_eau', 'diesel', 'neuve')).toEqual({ compteur_eau: true });
    expect(reponsesEcran('agri_hmt', 'aucune', '')).toEqual({ pompe_hmt_m: 60 });
  });
  it('dépenses : celles de l’alimentation déclarée, jamais les autres', () => {
    expect(reponsesEcran('agri_carburant', 'butane', '')).toEqual({
      pompe_alim_actuelle: 'butane', butane_bouteilles_jour: 2, carburant_prix_unitaire_mad: 12, depense_carburant_mad_mois: 1500,
    });
    // Gasoil : le champ « bouteilles » est replié par la page ; même rempli, il ne part jamais.
    expect(reponsesEcran('agri_carburant', 'diesel', '')).toEqual({ pompe_alim_actuelle: 'diesel', carburant_prix_unitaire_mad: 12, depense_carburant_mad_mois: 1500 });
    expect(reponsesEcran('agri_electricite', 'electrique', '')).toEqual({ pompe_alim_actuelle: 'electrique', depense_electricite_pompe_mad_mois: 900 });
    expect(reponsesEcran('agri_electricite', 'diesel', '')).toEqual({ pompe_alim_actuelle: 'diesel' });
  });
  it('plaque : envoyée avec le mode « existante » qui la justifie ; jamais pour une pompe neuve', () => {
    expect(reponsesEcran('agri_plaque', 'diesel', 'existante')).toEqual({
      pompe_alim_actuelle: 'diesel', mode_pompe: 'existante', pompe_actuelle_kw: 5.5,
    });
    expect(reponsesEcran('agri_plaque_tension', 'electrique', 'existante')).toEqual({
      pompe_alim_actuelle: 'electrique', mode_pompe: 'existante', pompe_actuelle_tension_v: 380, pompe_actuelle_phases: 'tri',
    });
    expect(reponsesEcran('agri_plaque', 'diesel', 'neuve')).toEqual({ pompe_alim_actuelle: 'diesel', mode_pompe: 'neuve' });
    expect(reponsesEcran('agri_plaque_tension', 'electrique', 'neuve')).toEqual({ pompe_alim_actuelle: 'electrique', mode_pompe: 'neuve' });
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
    const prefill = { culture: 'agrumes', irrigation_methode: 'goutte', mois_irrigation: [5] };
    expect(parcours[indexReprise(parcours, prefill, {}, etat())].id).toBe('agri_jours');
  });
  it('« pas de pompe » : la reprise saute les écrans de la pompe', () => {
    const prefill = { culture: 'blé', irrigation_methode: 'goutte', mois_irrigation: [5], jours_irrigation_semaine: 3, pompe_alim_actuelle: 'aucune' };
    expect(parcours[indexReprise(parcours, prefill, {}, etat('aucune'))].id).toBe('agri_source');
  });
});

describe('parcours agricole — parité contrat ↔ écrans ↔ contrôles', () => {
  const agri = read('../src/components/questionnaire/ParcoursAgricole.astro');
  const page = read('../src/scripts/questionnaire/page.ts');
  const debut = page.indexOf("case 'pompage':");
  const collecte = page.slice(debut, page.indexOf('};', debut));

  it('chaque colonne pompage du contrat est sur exactement UN écran', () => {
    const toutes = ECRANS_AGRICOLES.flatMap((d) => d.champs);
    expect([...toutes].sort()).toEqual([...COLONNES].sort());
    expect(new Set(toutes).size).toBe(toutes.length);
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
        expect(idsSaisies.includes(cle) || agri.includes(`id="${cle}"`), `${col} → #${cle}`).toBe(true);
      } else if (lecteur === 'choixSegment') {
        expect(agri).toContain('data-seg={cle}');
        expect(ECRANS_AGRICOLES.find((d) => d.id === 'agri_plaque_tension')!.champs).toContain(cle);
      } else {
        expect(cle in OPTIONS_AGRICOLES || agri.includes(`data-champ="${cle}"`), `${col} → [data-champ=${cle}]`).toBe(true);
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
    const jours = agri.slice(agri.indexOf("e.id === 'agri_jours'"), agri.indexOf("SAISIES_AGRICOLES[e.id] &&"));
    expect(jours).toContain('aria-pressed="false"');
    expect(jours).not.toContain('prefill');
    expect(agri).not.toMatch(/m3j|m³ ?\/ ?jour/i);
  });
});
