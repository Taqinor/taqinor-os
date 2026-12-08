// L5 questionnaire (08/12/2026, lane W2-PRO) — parcours du lead commercial / industriel :
// une question par écran. Comportement des fonctions PURES (lib/questionnaireParcoursPro.ts)
// et parité avec les contrats (questionnaire_lead.json, lead_pro.json).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  CATEGORIE_COMMERCIALE_VALUES,
  CONTRAT_ELECTRICITE_VALUES,
  EQUIPEMENTS_HORS_HORAIRES_VALUES,
  OPTION_TARIFAIRE_BT_VALUES,
  ORIENTATION_VALUES,
  PHASE_PRO_VALUES,
  REGIME_EQUIPES_VALUES,
  REPONSES_CATEGORIE_QUESTIONS,
  TENSION_VALUES,
  TVA_RECUPERABLE_VALUES,
  TYPE_SURFACE_VALUES,
  TYPE_TOITURE_PRO_VALUES,
  buildSectionReponses,
  type QuestionnaireSectionId,
} from '../src/lib/questionnaire';
import { champsEnvoyes, compteEtape, ecranVisible, indexSuivant, restreindre } from '../src/lib/questionnaireParcours';
import {
  ECRANS_PRO,
  clesCategorie,
  clesEcranCategorie,
  conditionsPro,
  conditionsProPrefill,
  ecransPro,
  estParcoursPro,
  idEcranCategorie,
  indexApresFacultatifs,
  indexReprisePro,
  lignesReleveVisibles,
  lireIdCategorie,
  moisReleve,
} from '../src/lib/questionnaireParcoursPro';
import { OPTIONS_PRO, RECAP_PRO, TEXTES_PRO, recapPro } from '../src/lib/questionnaireTextesPro';

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf-8');
const contrat = JSON.parse(read('../../../backend/django_core/apps/crm/contract_samples/questionnaire_lead.json')) as {
  exemple_pro: { sections: QuestionnaireSectionId[]; champs: Partial<Record<QuestionnaireSectionId, string[]>>; prefill: Record<string, unknown> };
};
const leadPro = JSON.parse(read('../../../backend/django_core/apps/crm/contract_samples/lead_pro.json')) as {
  colonnes_pro: Array<{ nom: string; choix?: string[] }>;
};
const { sections, champs, prefill } = contrat.exemple_pro;
const ecrans = ecransPro(sections, champs);
const ids = ecrans.map((e) => e.id);
const valeurs = (o: { valeur: string }[]) => o.map((x) => x.valeur).filter((v) => v !== '');

describe('parcours pro — écrans', () => {
  it('un lien pro est reconnu ; un lien agricole ou particulier ne l’est pas', () => {
    expect(estParcoursPro(sections)).toBe(true);
    expect(estParcoursPro(['pompage', 'reseau'])).toBe(false);
    expect(estParcoursPro(['occupation', 'energie', 'contact'])).toBe(false);
  });

  it('accueil, puis une question par écran, puis le récapitulatif avec l’e-mail', () => {
    expect(ecrans[0].genre).toBe('accueil');
    expect(ecrans.at(-1)?.genre).toBe('recap');
    expect(ecrans.at(-1)?.parts).toEqual([{ section: 'contact', champs: ['email'] }]);
    // Au plus 3 saisies liées par écran (hors questions de catégorie : une seule colonne JSON).
    for (const e of ecrans.filter((x) => x.genre === 'question')) {
      expect(e.parts.reduce((n, p) => n + (p.champs?.length ?? 0), 0), e.id).toBeLessThanOrEqual(3);
    }
  });

  it('chaque écran a son texte FR/EN/AR et son libellé de récapitulatif', () => {
    for (const e of ECRANS_PRO) {
      if (lireIdCategorie(e.id)) {
        expect(recapPro(e.id), e.id).toBeDefined();
        continue;
      }
      expect(TEXTES_PRO[e.id], e.id).toBeDefined();
      expect(RECAP_PRO[e.id], e.id).toBeDefined();
    }
  });

  it('l’identité de la société tient sur trois écrans, le second contact sur deux (facultatifs)', () => {
    const societe = ecrans.filter((e) => e.parts.some((p) => p.section === 'societe')).map((e) => e.id);
    expect(societe).toEqual(['societe', 'identifiants', 'tva', 'contact2', 'contact2_coord']);
    expect(ecrans.find((e) => e.id === 'contact2')?.facultatif).toBe('contact2');
  });

  it('une colonne non servie retire son écran ; un écran à plusieurs saisies garde les seules servies', () => {
    const sansKva = ecransPro(sections, { ...champs, reseau: (champs.reseau ?? []).filter((c) => c !== 'compteur_puissance_kva') });
    expect(sansKva.map((e) => e.id)).not.toContain('kva');
    const sansIce = ecransPro(sections, { ...champs, societe: (champs.societe ?? []).filter((c) => c !== 'ice') });
    expect(sansIce.find((e) => e.id === 'identifiants')?.parts[0].champs).toEqual(['rc', 'if_fiscal']);
  });

  it('le POST d’un écran porte ses colonnes et le parent qui les conditionne, jamais une autre', () => {
    const optionBt = ecrans.find((e) => e.id === 'option_bt')!;
    expect(champsEnvoyes(optionBt, optionBt.parts[0])).toEqual(['contrat_electricite', 'option_tarifaire_bt']);
    const raw = { contrat_electricite: 'bt_force_motrice', option_tarifaire_bt: 'bi_horaire', raccordement: 'triphase' };
    expect(buildSectionReponses('reseau', restreindre(raw, champsEnvoyes(optionBt, optionBt.parts[0])))).toEqual({
      contrat_electricite: 'bt_force_motrice', option_tarifaire_bt: 'bi_horaire',
    });
    const mt = ecrans.find((e) => e.id === 'releve_mt')!;
    const releve = { tension_raccordement: 'mt', releve_conso: [{ mois: '2026-11', kwh: '1200', kwh_pointe: '200' }] };
    expect(buildSectionReponses('reseau', restreindre(releve, champsEnvoyes(mt, mt.parts[0])))).toMatchObject({
      releve_conso: { mois: [{ mois: '2026-11', kwh: 1200, kwh_pointe: 200 }] },
    });
  });
});

describe('parcours pro — écrans conditionnels', () => {
  const visibles = (c: Set<string>) => ecrans.filter((e) => ecranVisible(e, c)).map((e) => e.id);

  it('registres MT seulement en moyenne tension avec des mois saisis ; un seul mois seulement sans relevé', () => {
    expect(visibles(conditionsPro({ tension: 'bt' }))).not.toContain('releve_mt');
    expect(visibles(conditionsPro({ tension: 'mt' }))).not.toContain('releve_mt');
    expect(visibles(conditionsPro({ tension: 'mt', releveRempli: true }))).toContain('releve_mt');
    expect(visibles(conditionsPro({}))).toContain('conso_un_mois');
    expect(visibles(conditionsPro({ releveRempli: true }))).not.toContain('conso_un_mois');
  });

  it('option tarifaire seulement en force motrice ; détail du groupe seulement s’il y en a un', () => {
    expect(visibles(conditionsPro({ contrat: 'bt_patente' }))).not.toContain('option_bt');
    expect(visibles(conditionsPro({ contrat: 'bt_force_motrice' }))).toContain('option_bt');
    expect(visibles(conditionsPro({ groupe: 'non' }))).not.toContain('groupe_detail');
    expect(visibles(conditionsPro({ groupe: 'oui' }))).toContain('groupe_detail');
  });

  it('ombrière ou terrain : ni couverture, ni pente, ni orientation ; inconnu = un toit', () => {
    for (const s of ['ombriere', 'terrain']) {
      const v = visibles(conditionsPro({ typeSurface: s }));
      for (const id of ['toiture_pro', 'pente', 'orientation']) expect(v).not.toContain(id);
      expect(v).toContain('surface_m2');
    }
    expect(visibles(conditionsPro({}))).toContain('toiture_pro');
  });

  it('les questions d’une catégorie ne s’ouvrent que pour elle, une par écran', () => {
    const hotel = visibles(conditionsPro({ categorie: 'hotel' })).filter((id) => id.startsWith('cat.'));
    expect(hotel).toEqual(['cat.hotel.chambres', 'cat.hotel.occupation_pct', 'cat.hotel.piscine', 'cat.hotel.blanchisserie', 'cat.hotel.reception_24h']);
    expect(visibles(conditionsPro({ categorie: 'hotel', reponsesCategorie: { piscine: 'oui' } }))).toContain('cat.hotel.heures_piscine');
    expect(visibles(conditionsPro({ categorie: 'hotel', reponsesCategorie: { piscine: true } }))).toContain('cat.hotel.heures_piscine');
    expect(visibles(conditionsPro({ categorie: 'cafe' })).some((id) => id.startsWith('cat.'))).toBe(false);
    expect(visibles(conditionsPro({})).some((id) => id.startsWith('cat.'))).toBe(false);
  });

  it('heures de l’activité (CQSTW6) : la condition du contrat ouvre l’écran', () => {
    const boul = (rc: Record<string, unknown>) => visibles(conditionsPro({ categorie: 'boulangerie', reponsesCategorie: rc }));
    expect(boul({ four: 'electrique', cuisson_nocturne: 'oui' })).toContain('cat.boulangerie.heures_cuisson');
    expect(boul({ four: 'gaz', cuisson_nocturne: 'oui' })).not.toContain('cat.boulangerie.heures_cuisson');
    expect(visibles(conditionsPro({ categorie: 'restaurant' }))).toContain('cat.restaurant.heures');
  });

  it('école : « du … au … » sur UN écran', () => {
    expect(clesEcranCategorie('ecole', 'fermeture_du')).toEqual(['fermeture_du', 'fermeture_au']);
    expect(ECRANS_PRO.some((e) => e.id === idEcranCategorie('ecole', 'fermeture_au'))).toBe(false);
    expect(visibles(conditionsPro({ categorie: 'ecole', reponsesCategorie: { fermeture_estivale: 'oui' } }))).toContain('cat.ecole.fermeture_du');
  });

  it('chaque clé fermée d’une catégorie a un écran (contrat `reponses_categorie_par_categorie`)', () => {
    for (const cat of Object.keys(REPONSES_CATEGORIE_QUESTIONS)) {
      for (const cle of clesCategorie(cat)) {
        const ecran = ECRANS_PRO.find((e) => e.id === idEcranCategorie(cat, cle));
        const mere = ECRANS_PRO.find((e) => lireIdCategorie(e.id)?.cat === cat && clesEcranCategorie(cat, lireIdCategorie(e.id)!.cle).includes(cle));
        expect(ecran ?? mere, `${cat}.${cle}`).toBeDefined();
      }
    }
  });

  it('le « n sur N » suit les conditions', () => {
    const avant = compteEtape(ecrans, -1, conditionsPro({ categorie: 'cafe' })).total;
    const apres = compteEtape(ecrans, -1, conditionsPro({ categorie: 'hotel' })).total;
    expect(apres - avant).toBe(5);
  });

  it('conditions lues dans le pré-remplissage de l’exemple (BT, hôtel)', () => {
    const c = conditionsProPrefill(prefill);
    expect(c.has('cat:hotel')).toBe(true);
    expect(c.has('tension:mt')).toBe(false);
    expect(c.has('releve:vide')).toBe(true);
  });
});

describe('parcours pro — reprise et « Passer »', () => {
  const c = conditionsPro({ categorie: 'hotel' });

  it('rien de répondu → l’accueil ; sinon le premier écran visible sans réponse', () => {
    expect(indexReprisePro(ecrans, {}, {}, c)).toBe(0);
    const k = indexReprisePro(ecrans, { facture_hiver: 4500, releve_conso: { mois: [{ mois: '2026-11', kwh: 1 }] } }, {}, conditionsPro({ releveRempli: true, categorie: 'hotel' }));
    expect(ecrans[k].id).toBe('tension');
  });

  it('une question de catégorie est répondue quand SA clé est connue', () => {
    const p = { releve_conso: { mois: [{ mois: '2026-11', kwh: 1 }] }, facture_hiver: 1, tension_raccordement: 'bt', contrat_electricite: 'bt_patente',
      raccordement: 'triphase', compteur_puissance_kva: 60, categorie_commerciale: 'hotel', reponses_categorie: { chambres: 20 } };
    const k = indexReprisePro(ecrans, p, {}, conditionsPro({ categorie: 'hotel', releveRempli: true }));
    expect(ecrans[k].id).toBe('cat.hotel.occupation_pct');
  });

  it('les écrans facultatifs n’arrêtent pas la reprise', () => {
    const tout: Record<string, unknown> = {};
    for (const e of ecrans) for (const p of e.parts) for (const col of p.champs ?? []) tout[col] = 'x';
    tout.reponses_categorie = { chambres: 1, occupation_pct: 1, piscine: false, blanchisserie: true, reception_24h: true };
    for (const col of ['contact_secondaire_nom', 'contact_secondaire_fonction', 'contact_secondaire_telephone', 'contact_secondaire_email', 'groupe_electrogene', 'pv_existant_kwc', 'cos_phi', 'groupe_kva', 'groupe_litres_mois', 'groupe_depense_mad_mois']) delete tout[col];
    const k = indexReprisePro(ecrans, tout, { photo_factures: true, photo_poste: true }, c);
    expect(ecrans[k].genre).toBe('recap');
  });

  it('« Passer » saute tout le groupe facultatif (le détail du groupe électrogène compris)', () => {
    const groupe = ids.indexOf('groupe');
    expect(ecrans[indexApresFacultatifs(ecrans, groupe, conditionsPro({ groupe: 'oui' }))].genre).toBe('recap');
    const contact2 = ids.indexOf('contact2');
    expect(ecrans[indexApresFacultatifs(ecrans, contact2, conditionsPro({ contact2Nom: true }))].id).toBe('groupe');
    // Sans « Passer », le détail suit le « oui ».
    expect(ecrans[indexSuivant(ecrans, groupe, conditionsPro({ groupe: 'oui' }))].id).toBe('groupe_detail');
  });
});

describe('parcours pro — relevé mois par mois', () => {
  it('12 mois, du plus récent au plus ancien, en partant du mois précédent', () => {
    const m = moisReleve(new Date(2026, 11, 8));
    expect(m).toHaveLength(12);
    expect(m[0]).toBe('2026-11');
    expect(m[11]).toBe('2025-12');
  });
  it('les mois déjà connus gardent leur place, jamais en double', () => {
    const m = moisReleve(new Date(2026, 0, 15), ['2025-06', '2025-06', 'n’importe quoi']);
    expect(m).toHaveLength(12);
    expect(m.filter((x) => x === '2025-06')).toHaveLength(1);
    expect(m[0]).toBe('2025-12');
  });
  it('trois lignes au départ, ou jusqu’au dernier mois connu', () => {
    const m = moisReleve(new Date(2026, 11, 8));
    expect(lignesReleveVisibles(m, [])).toBe(3);
    expect(lignesReleveVisibles(m, ['2026-06'])).toBe(6);
  });
});

describe('parcours pro — choix fermés = contrat lead_pro.json', () => {
  const choix = (nom: string) => leadPro.colonnes_pro.find((c) => c.nom === nom)?.choix;
  it('chaque carte porte une valeur du contrat (« je ne sais pas » vide = rien envoyé)', () => {
    const paires: Array<[string, readonly string[], { valeur: string }[]]> = [
      ['tension_raccordement', TENSION_VALUES, OPTIONS_PRO.tension],
      ['contrat_electricite', CONTRAT_ELECTRICITE_VALUES, OPTIONS_PRO.contrat],
      ['option_tarifaire_bt', OPTION_TARIFAIRE_BT_VALUES, OPTIONS_PRO.option_bt],
      ['raccordement', PHASE_PRO_VALUES, OPTIONS_PRO.phase],
      ['regime_equipes', REGIME_EQUIPES_VALUES, OPTIONS_PRO.equipes],
      ['equipements_hors_horaires', EQUIPEMENTS_HORS_HORAIRES_VALUES, OPTIONS_PRO.hors_horaires],
      ['type_surface', TYPE_SURFACE_VALUES, OPTIONS_PRO.surface],
      ['type_toiture', TYPE_TOITURE_PRO_VALUES, OPTIONS_PRO.toiture_pro],
      ['orientation', ORIENTATION_VALUES, OPTIONS_PRO.orientation],
      ['tva_recuperable', TVA_RECUPERABLE_VALUES, OPTIONS_PRO.tva],
    ];
    for (const [nom, lib, cartes] of paires) {
      expect(new Set(valeurs(cartes)), nom).toEqual(new Set(lib));
      if (choix(nom)) expect(choix(nom)!.filter((v) => v !== ''), nom).toEqual(expect.arrayContaining(valeurs(cartes)));
    }
    expect(valeurs(OPTIONS_PRO.export_ue)).toEqual(['oui', 'non']);
    expect(valeurs(OPTIONS_PRO.groupe)).toEqual(['oui', 'non']);
  });
  it('les 23 activités sont toutes proposées', async () => {
    const { CATEGORIES } = await import('../src/lib/questionnaireTextesPro');
    expect(CATEGORIES).toEqual([...CATEGORIE_COMMERCIALE_VALUES]);
  });
});
