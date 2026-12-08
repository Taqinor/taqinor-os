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
  CV_EN_KW, ECRANS_AGRICOLES, ecransAgricoles, estParcoursAgricole, etatAgricole, puissanceEnKw,
} from '../src/lib/questionnaireParcoursAgricole';
import { OPTIONS_AGRICOLES, RECAP_AGRICOLE, SAISIES_AGRICOLES, TEXTES_AGRICOLES, texteEcranAgricole } from '../src/lib/questionnaireTextesAgricole';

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
const etat = (alim = '', mode = '') => new Set(etatAgricole((c) => (c === 'pompe_alim_actuelle' ? alim : mode)));
const visibles = (alim = '', mode = '') => parcours.filter((e) => e.genre === 'question' && ecranVisible(e, etat(alim, mode))).map((e) => e.id);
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
      'accueil', 'agri_culture', 'agri_methode', 'agri_mois', 'agri_jours', 'agri_alim', 'agri_heures', 'agri_butane',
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
  it('butane : bouteilles par jour ET prix / dépense', () => {
    expect(visibles('butane', 'neuve')).toEqual([...COMMUNS, 'agri_heures', 'agri_butane', 'agri_carburant', 'agri_mode', ...TECHNIQUE, 'agri_debit_pompe', ...FIN]);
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
    expect(visibles('')).toEqual(expect.arrayContaining(['agri_heures', 'agri_butane', 'agri_carburant', 'agri_mode', 'agri_debit_pompe']));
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
    expect(etatAgricole(() => undefined)).toEqual(['pompe_alim_actuelle=', 'mode_pompe=']);
    expect(etatAgricole((c) => (c === 'mode_pompe' ? 'existante' : 'diesel'))).toEqual(['pompe_alim_actuelle=diesel', 'mode_pompe=existante']);
    expect(etatAgricole(() => 4)).toEqual(['pompe_alim_actuelle=', 'mode_pompe=']);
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
    expect(reponsesEcran('agri_butane', 'butane', '')).toEqual({ pompe_alim_actuelle: 'butane', butane_bouteilles_jour: 2 });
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
