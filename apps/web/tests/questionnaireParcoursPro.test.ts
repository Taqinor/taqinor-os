// L5 questionnaire (08/12/2026, lane W2-PRO ; tour 1, lane PRO : ~13 écrans au lieu de 33 ; raccourci
// du 08/12 soir : 10 écrans pour un hôtel, 9 pour un commerce, un de plus si le toit est incliné) —
// parcours du lead commercial / industriel. Comportement des fonctions PURES (lib/questionnaireParcoursPro.ts)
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
  COLONNES_VISITE,
  ECRANS_PRO,
  HEURES_PROPRES_CATEGORIE,
  QUESTIONS_CATEGORIE_PAR_ECRAN,
  clesCategorie,
  clesEcranCategorie,
  conditionsPro,
  conditionsProPrefill,
  ecartRegistres,
  ecransPro,
  estParcoursPro,
  groupesCategorie,
  idEcranCategorie,
  indexReprisePro,
  lignesReleveVisibles,
  lireIdCategorie,
  moisReleve,
  montantPose,
  tensionDuContrat,
} from '../src/lib/questionnaireParcoursPro';
import { ECART_REGISTRES, OPTIONS_PRO, PHOTO_CARTES_PRO, QUESTIONS_PRO, RECAP_PRO, REGISTRES_RESUME, RELEVE_RESUME, SANS_CONSO, TEXTES_PRO, UNITES, avecUnite, recapPro } from '../src/lib/questionnaireTextesPro';
import { COQUE } from '../src/lib/questionnaireTextes';

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf-8');
const contrat = JSON.parse(read('../../../backend/django_core/apps/crm/contract_samples/questionnaire_lead.json')) as {
  exemple_pro: { sections: QuestionnaireSectionId[]; champs: Partial<Record<QuestionnaireSectionId, string[]>>; prefill: Record<string, unknown> };
};
const leadPro = JSON.parse(read('../../../backend/django_core/apps/crm/contract_samples/lead_pro.json')) as {
  colonnes_pro: Array<{ nom: string; choix?: string[] }>;
};
const { sections, champs, prefill } = contrat.exemple_pro;
const page = read('../src/scripts/questionnaire/page.ts');
const accueil = read('../src/components/questionnaire/QAccueil.astro');
const ecrans = ecransPro(sections, champs);
const ids = ecrans.map((e) => e.id);
const valeurs = (o: { valeur: string }[]) => o.map((x) => x.valeur).filter((v) => v !== '');

/** Colonnes servies comme le serveur les sert (crm/questionnaire.py `_colonnes_du_lead`, CIQ412) :
 *  un lead industriel n'a pas l'activité commerciale ; un commercial n'a ni l'usine ni le cos φ. */
function servi(industriel: boolean): Partial<Record<QuestionnaireSectionId, string[]>> {
  const ch: Partial<Record<QuestionnaireSectionId, string[]>> = {};
  for (const s of sections) ch[s] = [...(champs[s] ?? [])];
  const sauf = (s: QuestionnaireSectionId, cols: string[]) => { ch[s] = (ch[s] ?? []).filter((x) => !cols.includes(x)); };
  if (industriel) sauf('activite', ['categorie_commerciale', 'reponses_categorie']);
  else { sauf('activite', ['secteur_industriel', 'export_ue_declare']); sauf('reseau', ['cos_phi']); }
  ch.contact = ['email', 'adresse', 'ville'];
  return ch;
}
// Raccourci du 08/12 soir : production, export et équipes sur UN écran « Votre usine ».
const USINE = ['usine'];

describe('parcours pro — écrans (tour 1 : 13 au lieu de 33 ; raccourci du 08/12 soir : 10 pour un hôtel)', () => {
  it('un lien pro est reconnu ; un lien agricole ou particulier ne l’est pas', () => {
    expect(estParcoursPro(sections)).toBe(true);
    expect(estParcoursPro(['pompage', 'reseau'])).toBe(false);
    expect(estParcoursPro(['occupation', 'energie', 'contact'])).toBe(false);
  });

  it('accueil, puis les questions, l’écran facultatif en dernier, puis le récapitulatif avec l’e-mail', () => {
    expect(ecrans[0].genre).toBe('accueil');
    expect(ecrans.at(-1)?.genre).toBe('recap');
    expect(ecrans.at(-1)?.parts).toEqual([{ section: 'contact', champs: ['email'] }]);
    expect(ecrans.at(-2)?.id).toBe('visite');
    expect(ecrans.filter((e) => e.facultatif).map((e) => e.id)).toEqual(['visite']);
    // Raccourci du 08/12 soir : au plus 4 questions par écran (« de … à … » = une question : début et
    // fin d'une journée) ; seules les horaires en ont 4 (jours, heures, fermeture, hors horaires).
    for (const e of ecrans.filter((x) => x.genre === 'question' && !x.facultatif)) {
      const cols = e.parts.flatMap((p) => p.champs ?? []);
      const questions = cols.length - (cols.includes('heure_debut') && cols.includes('heure_fin') ? 1 : 0);
      expect(questions, e.id).toBeLessThanOrEqual(e.id === 'ouverture' ? 4 : 3);
    }
    for (const cat of Object.keys(REPONSES_CATEGORIE_QUESTIONS)) {
      for (const g of groupesCategorie(cat)) expect(g.length, cat).toBeLessThanOrEqual(QUESTIONS_CATEGORIE_PAR_ECRAN);
    }
  });

  it('nombre d’écrans mesuré (raccourci du 08/12 soir) : hôtel BT 10 (11 toit incliné), usine MT 9, commerce 9 ; l’écran facultatif ne compte pas', () => {
    const commercial = ecransPro(sections, servi(false));
    const industriel = ecransPro(sections, servi(true));
    const cond = (v: Parameters<typeof conditionsPro>[0]) => conditionsPro(v);
    const total = (e: typeof ecrans, v: Parameters<typeof conditionsPro>[0]) => compteEtape(e, -1, cond(v)).total;
    const liste = (e: typeof ecrans, v: Parameters<typeof conditionsPro>[0]) =>
      e.filter((x) => x.genre === 'question' && !x.facultatif && ecranVisible(x, cond(v))).map((x) => x.id);
    const vHotel = { tension: 'bt', categorie: 'hotel', typeSurface: 'toiture', typeToiture: 'terrasse_beton' };
    const vUsine = { tension: 'mt', tensionInitiale: 'mt', typeSurface: 'toiture', typeToiture: 'bac_acier' };
    const vCommerce = { tension: 'bt', categorie: 'commerce', typeSurface: 'toiture', typeToiture: 'terrasse_beton' };
    // Les listes elles-mêmes (preuve du rapport) : ids, dans l'ordre.
    expect(liste(commercial, vHotel)).toEqual(['conso', 'contrat', 'kva', 'categorie', 'cat.hotel.chambres', 'cat.hotel.heures_piscine', 'ouverture', 'pose', 'position', 'societe']);
    expect(liste(industriel, vUsine)).toEqual(['conso', 'contrat', 'kva', 'usine', 'ouverture', 'pose', 'pente', 'position', 'societe']);
    expect(liste(commercial, vCommerce)).toEqual(['conso', 'contrat', 'kva', 'categorie', 'cat.commerce.surface_vente_m2', 'ouverture', 'pose', 'position', 'societe']);
    const hotel = total(commercial, vHotel);
    const hotelIncline = total(commercial, { ...vHotel, typeToiture: 'tuiles' });
    const usine = total(industriel, vUsine);
    const usineInconnue = total(industriel, { typeSurface: 'toiture', typeToiture: 'bac_acier' });
    const commerce = total(commercial, vCommerce);
    expect([hotel, hotelIncline, usine, usineInconnue, commerce]).toEqual([10, 11, 9, 9, 9]);
    // Aucune activité, même la plus longue, ne dépasse 11 écrans en basse tension.
    for (const cat of Object.keys(REPONSES_CATEGORIE_QUESTIONS)) {
      expect(total(commercial, { categorie: cat, reponsesCategorie: { piscine: true, garde_nuit: true, fermeture_estivale: true } }), cat).toBeLessThanOrEqual(11);
    }
  });

  it('aucune question d’usine pour un hôtel ou un commerce ; une usine les a ; « Autre activité » aussi', () => {
    const commercial = ecransPro(sections, servi(false));
    const visibles = (e: typeof ecrans, v: Parameters<typeof conditionsPro>[0]) => e.filter((x) => ecranVisible(x, conditionsPro(v))).map((x) => x.id);
    for (const cat of ['hotel', 'commerce', 'restaurant']) for (const id of USINE) expect(visibles(commercial, { categorie: cat }), cat).not.toContain(id);
    for (const id of USINE) expect(visibles(ecransPro(sections, servi(true)), {})).toContain(id);
    // « Autre activité » : seulement quand le lien sert aussi les colonnes d'usine (exemple du contrat).
    for (const id of USINE) expect(visibles(ecrans, { categorie: 'autre' })).toContain(id);
    expect(ecrans.find((e) => e.id === 'usine')?.parts).toEqual([{ section: 'activite', champs: ['secteur_industriel', 'export_ue_declare', 'regime_equipes'] }]);
    // Le contrat n'a aucune catégorie « usine » : la liste n'en invente pas.
    expect(CATEGORIE_COMMERCIALE_VALUES.some((v) => /usine|industrie/.test(v))).toBe(false);
  });

  it('moyenne tension : ni montant, ni phases ; le contrat porte la tension (plus d’écran « tension »)', () => {
    const mt = conditionsPro({ tension: 'mt' });
    // Moyenne tension connue à l'ouverture : l'écran de la consommation ne rend pas le montant.
    expect(montantPose({ tension_raccordement: 'mt' })).toBe(false);
    expect(montantPose({ contrat_electricite: 'mt_general' })).toBe(false);
    expect(montantPose({ tension_raccordement: 'bt' })).toBe(true);
    expect(montantPose({})).toBe(true);
    expect(mt.has('tension:pas_mt')).toBe(false); // jeton de la question des phases (écran des kVA)
    expect(conditionsPro({ tension: 'bt' }).has('tension:pas_mt')).toBe(true);
    expect(ids).not.toContain('tension');
    expect(ecrans.find((e) => e.id === 'contrat')?.parts[0].champs).toEqual(['contrat_electricite', 'tension_raccordement', 'option_tarifaire_bt']);
    expect(tensionDuContrat('mt_general')).toBe('mt');
    expect(tensionDuContrat('bt_force_motrice')).toBe('bt');
    expect(tensionDuContrat('ne_sait_pas')).toBeUndefined();
    expect(conditionsProPrefill({ tension_raccordement: 'bt', contrat_electricite: 'mt_general' }).has('tension:mt')).toBe(true);
  });

  it('UN écran « Votre consommation » : le montant, dessous les kWh d’un mois, l’année derrière un bouton ; plus d’écran « un seul mois »', () => {
    expect(ids[1]).toBe('conso');
    expect(ids).not.toContain('facture_pro');
    expect(ids).not.toContain('releve');
    expect(ecrans.find((e) => e.id === 'conso')?.parts[0].champs).toEqual(['facture_hiver', 'conso_mensuelle_kwh', 'releve_conso']);
    expect(ids).not.toContain('conso_un_mois');
    // Toujours posé : en moyenne tension il pose les kWh (le montant n'est pas rendu, `montantPose`).
    expect(ecrans.find((e) => e.id === 'conso')?.si).toBeUndefined();
    // La photo de la facture : sous le montant ET sous les kVA (la phrase des kVA la promet).
    expect(ecrans.filter((e) => e.parts.some((p) => p.section === 'photo_factures')).map((e) => e.id)).toEqual(['conso', 'kva']);
    // UNE ligne au récapitulatif (montant, kWh ou relevé : la même réponse) — jamais « Pas encore
    // répondu » sous un montant donné ; avec un relevé, le montant reste dit devant (pro.ts).
    const bloc = read('../src/components/questionnaire/ParcoursPro.astro');
    const conso = bloc.slice(bloc.indexOf("{e.id === 'conso' && ("), bloc.indexOf("{e.id === 'contrat' && ("));
    expect([...conso.matchAll(/data-recap-ligne="([a-z_]+)"/g)].map((m) => m[1])).toEqual(['conso']);
    expect(RECAP_PRO.conso.fr).toBe('Consommation');
    expect(read('../src/scripts/questionnaire/pro.ts')).toContain('return `${lisible(dh, l)} ${UNITE_DH[l] ?? UNITE_DH.fr} (${periode}) · ${annee}`;');
    expect(conso).toContain('{QUESTIONS_PRO.kwh_ou.titre.fr}');
    expect(conso).toContain('<ProReleve mode="kwh"');
    expect(conso.indexOf('id="q-facture-reseau"')).toBeLessThan(conso.indexOf('id="q-conso-kwh-reseau"'));
    expect(QUESTIONS_PRO.kwh_ou.titre.fr).toBe("Ou en kWh, si vous l'avez");
  });

  it('point 5 : un restaurant donne ses heures d’ouverture avec son service — l’écran des horaires ne les redemande pas', () => {
    expect(HEURES_PROPRES_CATEGORIE).toEqual({ restaurant: 'heures' });
    expect(clesEcranCategorie('restaurant', 'chambres_froides')).toEqual(['chambres_froides', 'horaires', 'heures']);
    expect(conditionsPro({ categorie: 'restaurant' }).has('heures:horaires')).toBe(false);
    // La boulangerie (cuisson de nuit) et la clinique (garde) ajoutent une plage : les heures d'ouverture restent posées.
    for (const cat of ['hotel', 'boulangerie', 'sante', 'commerce']) expect(conditionsPro({ categorie: cat }).has('heures:horaires'), cat).toBe(true);
    expect(conditionsPro({}).has('heures:horaires')).toBe(true);
    const bloc = read('../src/components/questionnaire/ParcoursPro.astro');
    expect(bloc).toContain('<div class="q-pro-q" data-recap-ligne="heures" data-pro-si="heures:horaires">');
    // La page envoie la plage du restaurant dans heure_debut / heure_fin (les deux colonnes restent écrites).
    expect(page).toContain('heure_debut: p.heureDebut(),');
    expect(page).toContain('heure_fin: p.heureFin(),');
    const proTs = read('../src/scripts/questionnaire/pro.ts');
    expect(proTs).toContain("heureDebut: () => heureDeLActivite(0) ?? nombre('q-heure-debut'),");
    expect(proTs).toContain("if (!clePlage || conditions.has('heures:horaires')) return undefined;");
  });

  it('société, fonction et TVA sur un écran ; ICE, second contact, groupe, panneaux, cos φ, registres et photo du compteur sur le dernier, facultatif', () => {
    expect(ecrans.find((e) => e.id === 'societe')?.parts).toEqual([{ section: 'societe', champs: ['societe', 'fonction_contact', 'tva_recuperable'] }]);
    const visite = ecrans.find((e) => e.id === 'visite')!;
    expect(visite.facultatif).toBe('visite');
    const cols = visite.parts.flatMap((p) => p.champs ?? []);
    for (const c of ['ice', 'rc', 'if_fiscal', 'adresse_siege', 'contact_secondaire_nom', 'contact_secondaire_email', 'groupe_electrogene', 'groupe_kva', 'pv_existant_kwc', 'cos_phi', 'releve_conso']) {
      expect(cols, c).toContain(c);
    }
    expect(visite.parts.map((p) => p.section)).toContain('photo_poste');
  });

  it('une colonne servie n’est posée que par UN écran (le relevé : kWh à l’écran 2, registres MT à l’écran facultatif)', () => {
    const vu = new Map<string, string>();
    for (const e of ecrans.filter((x) => x.genre === 'question')) {
      for (const p of e.parts) for (const c of p.champs ?? []) {
        const cle = `${p.section}.${c}`;
        if (cle === 'reseau.releve_conso' || cle === 'activite.reponses_categorie') continue; // une colonne JSON, posée par morceaux
        expect(vu.get(cle), `${cle} : ${vu.get(cle)} et ${e.id}`).toBeUndefined();
        vu.set(cle, e.id);
      }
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
      // Un id d'écran ne masque jamais le libellé d'une question d'activité (« horaires » = le service du restaurant).
      for (const cat of Object.keys(REPONSES_CATEGORIE_QUESTIONS)) expect(clesCategorie(cat), `${e.id} / ${cat}`).not.toContain(e.id);
    }
    expect(recapPro('horaires')?.fr).toBe('Service');
  });

  it('une colonne non servie retire son écran ; un écran à plusieurs saisies garde les seules servies', () => {
    const reseau = (sauf: string[]) => ecransPro(sections, { ...champs, reseau: (champs.reseau ?? []).filter((c) => !sauf.includes(c)) });
    expect(reseau(['compteur_puissance_kva']).find((e) => e.id === 'kva')?.parts[0].champs).toEqual(['raccordement']);
    expect(reseau(['compteur_puissance_kva', 'raccordement']).map((e) => e.id)).not.toContain('kva');
    const sansIce = ecransPro(sections, { ...champs, societe: (champs.societe ?? []).filter((c) => c !== 'ice') });
    expect(sansIce.find((e) => e.id === 'visite')?.parts[0].champs).not.toContain('ice');
  });

  it('le POST d’un écran porte ses colonnes et le parent qui les conditionne, jamais une autre', () => {
    const contratEcran = ecrans.find((e) => e.id === 'contrat')!;
    expect(champsEnvoyes(contratEcran, contratEcran.parts[0])).toEqual(['contrat_electricite', 'tension_raccordement', 'option_tarifaire_bt']);
    const raw = { contrat_electricite: 'bt_force_motrice', tension_raccordement: 'bt', option_tarifaire_bt: 'bi_horaire', raccordement: 'triphase' };
    expect(buildSectionReponses('reseau', restreindre(raw, champsEnvoyes(contratEcran, contratEcran.parts[0])))).toEqual({
      contrat_electricite: 'bt_force_motrice', tension_raccordement: 'bt', option_tarifaire_bt: 'bi_horaire',
    });
    const visite = ecrans.find((e) => e.id === 'visite')!;
    const partReseau = visite.parts.find((p) => p.section === 'reseau')!;
    const releve = { tension_raccordement: 'mt', releve_conso: [{ mois: '2026-11', kwh: '1200', kwh_pointe: '200' }], compteur_puissance_kva: 60 };
    expect(buildSectionReponses('reseau', restreindre(releve, champsEnvoyes(visite, partReseau)))).toMatchObject({
      releve_conso: { mois: [{ mois: '2026-11', kwh: 1200, kwh_pointe: 200 }] },
    });
    expect(restreindre(releve, champsEnvoyes(visite, partReseau))).not.toHaveProperty('compteur_puissance_kva');
  });
});

describe('parcours pro — conditions (écrans et questions dans un écran)', () => {
  const visibles = (c: Set<string>) => ecrans.filter((e) => ecranVisible(e, c)).map((e) => e.id);

  it('registres MT seulement en moyenne tension avec des mois saisis', () => {
    expect(conditionsPro({ tension: 'bt', releveRempli: true }).has('releve:mt')).toBe(false);
    expect(conditionsPro({ tension: 'mt' }).has('releve:mt')).toBe(false);
    expect(conditionsPro({ tension: 'mt', releveRempli: true }).has('releve:mt')).toBe(true);
  });

  it('option tarifaire seulement en force motrice ; détail du groupe seulement s’il y en a un', () => {
    expect(conditionsPro({ contrat: 'bt_patente' }).has('contrat:force_motrice')).toBe(false);
    expect(conditionsPro({ contrat: 'bt_force_motrice' }).has('contrat:force_motrice')).toBe(true);
    expect(conditionsPro({ groupe: 'non' }).has('groupe:oui')).toBe(false);
    expect(conditionsPro({ groupe: 'oui' }).has('groupe:oui')).toBe(true);
  });

  it('pente et orientation seulement si les panneaux suivent le toit ; jamais sur une terrasse béton, une ombrière ou un terrain', () => {
    for (const s of ['ombriere', 'terrain']) {
      const c = conditionsPro({ typeSurface: s, typeToiture: 'bac_acier' });
      expect(c.has('site:toit')).toBe(false);
      expect(visibles(c)).not.toContain('pente');
      expect(visibles(c)).toContain('pose'); // la surface est sur l'écran de la pose
      expect(c.has('site:toit')).toBe(false); // la toiture, conditionnelle dans l'écran, se cache
    }
    expect(conditionsPro({}).has('site:toit')).toBe(true); // inconnu = un toit
    expect(visibles(conditionsPro({ typeToiture: 'terrasse_beton' }))).not.toContain('pente');
    expect(visibles(conditionsPro({}))).not.toContain('pente');
    for (const t of ['bac_acier', 'tole_metal', 'fibrociment', 'tuiles']) expect(visibles(conditionsPro({ typeToiture: t })), t).toContain('pente');
  });

  it('les questions d’une catégorie ne s’ouvrent que pour elle, trois par écran (hôtel : 3 + 3)', () => {
    const hotel = visibles(conditionsPro({ categorie: 'hotel' })).filter((id) => id.startsWith('cat.'));
    expect(hotel).toEqual(['cat.hotel.chambres', 'cat.hotel.heures_piscine']);
    expect(clesEcranCategorie('hotel', 'chambres')).toEqual(['chambres', 'occupation_pct', 'piscine']);
    expect(clesEcranCategorie('hotel', 'heures_piscine')).toEqual(['heures_piscine', 'blanchisserie', 'reception_24h']);
    // Les heures de piscine : posées dans l'écran seulement avec une piscine.
    expect(conditionsPro({ categorie: 'hotel' }).has('cat:hotel:heures_piscine')).toBe(false);
    expect(conditionsPro({ categorie: 'hotel', reponsesCategorie: { piscine: 'oui' } }).has('cat:hotel:heures_piscine')).toBe(true);
    expect(conditionsPro({ categorie: 'hotel', reponsesCategorie: { piscine: true } }).has('cat:hotel:heures_piscine')).toBe(true);
    expect(visibles(conditionsPro({ categorie: 'cafe' })).some((id) => id.startsWith('cat.'))).toBe(false);
    expect(visibles(conditionsPro({})).some((id) => id.startsWith('cat.'))).toBe(false);
  });

  it('heures de l’activité (CQSTW6) : la condition du contrat ouvre la question', () => {
    const boul = (rc: Record<string, unknown>) => conditionsPro({ categorie: 'boulangerie', reponsesCategorie: rc });
    expect(boul({ four: 'electrique', cuisson_nocturne: 'oui' }).has('cat:boulangerie:heures_cuisson')).toBe(true);
    expect(boul({ four: 'gaz', cuisson_nocturne: 'oui' }).has('cat:boulangerie:heures_cuisson')).toBe(false);
    expect(visibles(boul({}))).toContain('cat.boulangerie.four');
    expect(clesEcranCategorie('restaurant', 'chambres_froides')).toContain('heures');
  });

  it('école : « du … au … » sur UN écran, ouvert par la fermeture d’été', () => {
    expect(clesEcranCategorie('ecole', 'fermeture_du')).toEqual(['fermeture_du', 'fermeture_au']);
    expect(ECRANS_PRO.some((e) => e.id === idEcranCategorie('ecole', 'fermeture_au'))).toBe(false);
    expect(visibles(conditionsPro({ categorie: 'ecole' }))).not.toContain('cat.ecole.fermeture_du');
    expect(visibles(conditionsPro({ categorie: 'ecole', reponsesCategorie: { fermeture_estivale: 'oui' } }))).toContain('cat.ecole.fermeture_du');
  });

  it('chaque clé fermée d’une catégorie a un écran (contrat `reponses_categorie_par_categorie`)', () => {
    for (const cat of Object.keys(REPONSES_CATEGORIE_QUESTIONS)) {
      for (const cle of clesCategorie(cat)) {
        const mere = ECRANS_PRO.find((e) => lireIdCategorie(e.id)?.cat === cat && clesEcranCategorie(cat, lireIdCategorie(e.id)!.cle).includes(cle));
        expect(mere, `${cat}.${cle}`).toBeDefined();
      }
    }
  });

  it('C-10 : le compteur atteint son total à la dernière question, ne le dépasse jamais ; l’écran facultatif n’a pas de numéro', () => {
    const cond = conditionsPro({ tension: 'bt', categorie: 'hotel', typeToiture: 'terrasse_beton' });
    const questions = ecrans.map((e, k) => ({ e, k })).filter(({ e }) => e.genre === 'question' && ecranVisible(e, cond));
    const comptes = questions.map(({ k }) => compteEtape(ecrans, k, cond));
    for (const x of comptes) expect(x.n).toBeLessThanOrEqual(x.total);
    const dernierPrincipal = questions.filter(({ e }) => !e.facultatif).at(-1)!;
    expect(compteEtape(ecrans, dernierPrincipal.k, cond)).toEqual({ n: 10, total: 10 });
    expect(questions.at(-1)?.e.facultatif).toBe('visite');
    expect(page).toContain('e?.facultatif ? COQUE.recapFacultatif[currentLang] : libelleCompte(n, total, currentLang);');
  });

  it('C-10 : la moyenne tension choisie AU CONTRAT ne retire pas l’écran du montant déjà passé (total stable)', () => {
    const avant = compteEtape(ecrans, -1, conditionsPro({ tensionInitiale: '' })).total;
    const apres = compteEtape(ecrans, -1, conditionsPro({ tension: 'mt', tensionInitiale: '' })).total;
    expect(apres).toBe(avant);
    // Connue en moyenne tension dès l'ouverture : le montant n'est jamais posé.
    expect(ecrans.filter((e) => ecranVisible(e, conditionsPro({ tension: 'mt', tensionInitiale: 'mt' }))).map((e) => e.id)).not.toContain('facture_pro');
    expect(conditionsProPrefill({ contrat_electricite: 'mt_general' }).has('facture:posee')).toBe(false);
  });

  it('C-1 : l’accueil pro annonce une durée en minutes (plus « 13 étapes ») — 3 minutes depuis le raccourci du 08/12 soir', () => {
    expect(COQUE.dureePro).toEqual({ fr: 'Environ 3 minutes', en: 'About 3 minutes', ar: 'حوالي 3 دقائق' });
    expect(accueil).toContain('{COQUE.dureePro.fr}');
    expect(accueil).not.toContain('étapes</span>');
  });

  it('le « n sur N » suit les conditions', () => {
    const avant = compteEtape(ecrans, -1, conditionsPro({ categorie: 'cafe' })).total;
    const apres = compteEtape(ecrans, -1, conditionsPro({ categorie: 'hotel' })).total;
    expect(apres - avant).toBe(2);
  });

  it('conditions lues dans le pré-remplissage de l’exemple (BT, hôtel)', () => {
    const c = conditionsProPrefill(prefill);
    expect(c.has('cat:hotel')).toBe(true);
    expect(c.has('tension:mt')).toBe(false);
  });
});

describe('parcours pro — reprise et « Passer »', () => {
  const c = conditionsPro({ categorie: 'hotel' });

  it('rien de répondu → l’accueil ; sinon le premier écran visible sans réponse', () => {
    expect(indexReprisePro(ecrans, {}, {}, c)).toBe(0);
    const k = indexReprisePro(ecrans, { facture_hiver: 4500, releve_conso: { mois: [{ mois: '2026-11', kwh: 1 }] } }, { reseau: true }, conditionsPro({ releveRempli: true, categorie: 'hotel' }));
    expect(ecrans[k].id).toBe('contrat');
  });

  it('C-1 : première visite = l’accueil, même quand le conseiller a déjà tout pré-rempli (exemple du contrat, jeton `pro-vide`)', () => {
    // Le pré-remplissage (ce que l'appel a appris) ne saute pas l'accueil ; seule une réponse
    // donnée PAR CE LIEN (`repondu`) le fait.
    expect(indexReprisePro(ecrans, prefill, {}, conditionsProPrefill(prefill))).toBe(0);
    expect(indexReprisePro(ecrans, prefill, { reseau: true }, conditionsProPrefill(prefill))).toBeGreaterThan(0);
    const vide = ecransPro(sections, servi(false));
    expect(indexReprisePro(vide, {}, {}, conditionsProPrefill({}))).toBe(0);
  });

  it('une question de catégorie est répondue quand une clé de SON écran est connue', () => {
    const p = { releve_conso: { mois: [{ mois: '2026-11', kwh: 1 }] }, facture_hiver: 1, tension_raccordement: 'bt', contrat_electricite: 'bt_patente',
      raccordement: 'triphase', compteur_puissance_kva: 60, categorie_commerciale: 'hotel', reponses_categorie: { chambres: 20 } };
    const k = indexReprisePro(ecrans, p, { reseau: true, activite: true }, conditionsPro({ categorie: 'hotel', releveRempli: true }));
    expect(ecrans[k].id).toBe('cat.hotel.heures_piscine');
  });

  it('l’écran facultatif n’arrête pas la reprise', () => {
    const tout: Record<string, unknown> = {};
    for (const e of ecrans) for (const p of e.parts) for (const col of p.champs ?? []) tout[col] = 'x';
    tout.reponses_categorie = { chambres: 1, occupation_pct: 1, piscine: false, blanchisserie: true, reception_24h: true };
    for (const cols of Object.values(COLONNES_VISITE)) for (const col of cols) if (col !== 'releve_conso') delete tout[col];
    const k = indexReprisePro(ecrans, tout, { photo_factures: true }, c);
    expect(ecrans[k].genre).toBe('recap');
  });

  it('C-17 : un seul « Passer » — le bouton du pied (« Passer cette question ») mène de l’écran facultatif au récapitulatif', () => {
    const visite = ids.indexOf('visite');
    expect(ecrans[indexSuivant(ecrans, visite, c)].genre).toBe('recap');
    expect(read('../src/components/questionnaire/ParcoursPro.astro')).not.toContain('data-passer');
    expect(read('../src/scripts/questionnaire/pro.ts')).not.toContain('data-passer');
  });
});

describe('parcours pro — récapitulatif et saisies (C-8, C-9, C-13, C-14)', () => {
  const proTs = read('../src/scripts/questionnaire/pro.ts');
  const styles = read('../src/components/questionnaire/QStyles.astro');
  const balisage = read('../src/components/questionnaire/ParcoursPro.astro');

  it('C-8 : « Pas encore répondu » / « Facultatif » ont leur style ; une ligne dit l’absence de consommation, sans bloquer', () => {
    expect(page).toContain("className: vide ? 'q-rv q-rv-vide' : 'q-rv'");
    expect(styles).toMatch(/\.q-recap \.q-rv-vide \{ font-weight: 400; font-style: italic; color: var\(--q-ink-faint\); \}/);
    expect(page).toContain('const alerte = pro?.alerteConso(currentLang, repondu.photo_factures === true);');
    expect(SANS_CONSO.fr).toContain('Vous pouvez envoyer quand même');
    for (const l of ['fr', 'en', 'ar'] as const) expect(SANS_CONSO[l].length, l).toBeGreaterThan(40);
    // Montant, kWh, relevé, photo ou valeur connue : l'un d'eux suffit à taire l'alerte.
    expect(proTs).toContain("if (tape || releve || photoGardee || connu(p.facture_hiver) || connu(p.conso_mensuelle_kwh)) return undefined;");
  });

  it('C-8 : un écran à plusieurs questions donne une ligne par question visible au récapitulatif', () => {
    expect(page).toContain("Array.from(el.querySelectorAll<HTMLElement>('[data-recap-ligne]')).filter((w) => !replie(w, el))");
    expect(page).toContain("const questions = el?.hasAttribute('data-multi')");
    // Chaque ligne a son libellé FR/EN/AR.
    const cles = [...balisage.matchAll(/data-recap-ligne="([a-z_0-9]+)"/g)].map((m) => m[1]);
    expect(cles.length).toBeGreaterThan(15);
    for (const cle of cles) expect(recapPro(cle), cle).toBeDefined();
  });

  it('C-9 : le relevé se résume « 12 mois · … kWh sur l’année », jamais comme un mois', () => {
    expect(RELEVE_RESUME.annee.fr).toBe("sur l'année");
    expect(proTs).toContain('const sur = lignes.length === 12 ? RELEVE_RESUME.annee : RELEVE_RESUME.total;');
    expect(RECAP_PRO.releve.fr).toBe('Consommation');
    // Sous-lignes de l'écran facultatif : registres en nombre de mois, cos φ sans unité répétée.
    // Tour 2 (relecteur E) : accord « 1 mois détaillé », « 3 mois détaillés ».
    expect(proTs).toContain("return n > 0 ? `${RESUME_MOIS[l](n)} ${n === 1 && l === 'fr' ? reg.replace('détaillés', 'détaillé') : reg}` : undefined;");
    expect(proTs).toContain("if (id === 'cos_phi') return $('q-cos-phi')?.value.trim() || undefined;");
    expect(REGISTRES_RESUME.fr).toBe('détaillés par registre');
  });

  it('C-13 : registres ≠ total du mois → une note douce, jamais un blocage', () => {
    expect(ecartRegistres(29400, [20000, 10000, 10000])).toEqual({ somme: 40000, total: 29400 });
    expect(ecartRegistres(30000, [10000, 10000, 10000])).toBeNull();
    expect(ecartRegistres(30000, [10000, 10000, 10100])).toBeNull(); // arrondi (≤ 1 %)
    expect(ecartRegistres(30000, [10000, 10000, null])).toBeNull(); // pas encore tout tapé
    expect(ecartRegistres(null, [1, 2, 3])).toBeNull();
    expect(ECART_REGISTRES.fr).toContain('{somme}');
    expect(read('../src/components/questionnaire/ProReleve.astro')).toContain('<p class="q-petit q-pro-ecart hidden" data-mt-ecart={m} role="status"></p>');
    // « Je ne les ai pas » sur l'écran facultatif replie le bloc sans sauter photo du compteur & co.
    expect(proTs).toContain("if (repli && b.closest('[data-multi]')) repli.open = false;");
  });

  it('C-14 : les exemples gris du pro ont le traitement du particulier ; aucun ICE plausible', () => {
    expect(styles).toContain('.q-montant input::placeholder, .q-pro-saisie input::placeholder, .q-pro-ligne input::placeholder, .q-pro-mt input::placeholder {');
    expect(balisage).not.toMatch(/exemple="\d{15}"/);
    expect(balisage).not.toContain('001234567000089');
  });
});

describe('parcours pro — finitions (C-18 à C-22)', () => {
  const balisage = read('../src/components/questionnaire/ParcoursPro.astro');

  it('C-18 : l’espace avant « ? : ; ! » devient insécable dans tout texte FR traduit (titres, questions, cartes)', () => {
    expect(page).toContain("n.textContent = (n.textContent ?? '').replace(/ (?=[:;?!])/g, '\\u00a0');");
    expect(page).toMatch(/frSpan\.innerHTML = el\.innerHTML;\s+insecablesFr\(frSpan\);/);
    // La règle elle-même : « facture ? » → « facture\u00a0? ».
    const fin = (s: string) => s.replace(/ (?=[:;?!])/g, '\u00a0');
    expect(fin(TEXTES_PRO.conso_mt.titre.fr)).toBe('Combien de kWh sur votre dernière facture\u00a0?');
    expect(fin(TEXTES_PRO.conso_mt.titre.fr)).not.toMatch(/ \?/);
  });

  it('C-19 : en basse tension, jamais « poste de livraison » — la photo dit « le compteur »', () => {
    for (const l of [PHOTO_CARTES_PRO.photo_poste.titre, QUESTIONS_PRO.photo_poste.titre, RECAP_PRO.photo_poste]) {
      expect(l.fr.toLowerCase()).not.toContain('poste');
      expect(l.fr.toLowerCase()).toContain('compteur');
    }
  });

  it('C-20 : le groupe électrogène garde ses unités au récapitulatif (kVA, L, DH)', () => {
    expect(balisage).toContain('unite={UNITES.kva} />');
    expect(balisage).toContain('unite={UNITES.litres} />');
    expect(balisage).toContain('unite={UNITES.dh} />');
    expect(page).toContain('morceaux.push(unite ? avecUnite(inp.value, unite, currentLang) : inp.value);');
  });

  it('C-21 : arabe — kVA comme sur la facture, « 40 غرفة », un seul séparateur de milliers', () => {
    expect(UNITES.kva.ar).toBe('kVA');
    expect(avecUnite('40', 'غرف')).toBe('40 غرفة');
    expect(avecUnite('5', 'غرف')).toBe('5 غرف');
    expect(avecUnite('2', 'غرف')).toBe('غرفتان');
    expect(avecUnite('1', 'غرف')).toBe('1 غرفة');
    expect(avecUnite('103', 'أسرّة')).toBe('103 أسرّة');
    expect(avecUnite('12', 'أشخاص')).toBe('12 شخص');
    expect(avecUnite('1', 'chambres')).toBe('1 chambre');
    expect(avecUnite('40', 'chambres')).toBe('40 chambres');
    expect(avecUnite('0,5', 'h')).toBe('0,5 h');
    // Les nombres du récapitulatif groupés par milliers, comme le relevé (« 501 900 »), jamais « 22000 DH ».
    const espace = new Intl.NumberFormat('fr-FR').format(1000).charAt(1);
    expect(avecUnite('22000', 'DH')).toBe(`22${espace}000 DH`);
    expect(avecUnite('22000', 'MAD', 'en')).toBe('22,000 MAD');
    expect(avecUnite('22000', 'درهم', 'ar')).toBe(`22${espace}000 درهم`);
    expect(avecUnite('1200', 'chambres')).toBe(`1${espace}200 chambres`);
    expect(avecUnite('15/07', 'h')).toBe('15/07 h'); // pas un nombre : rendu tel quel
    // Les milliers en arabe : la même espace que le français (jamais « ٬ » à côté d'une espace).
    expect(read('../src/scripts/questionnaire/pro.ts')).toContain("new Intl.NumberFormat(l === 'en' ? 'en-GB' : 'fr-FR')");
  });

  it('C-22 : un fichier choisi à nouveau n’est listé (ni envoyé) qu’une fois', () => {
    expect(page).toContain('if ((photoDataUrls[section] ?? []).includes(url)) continue;');
    expect(page).toContain('if (Array.from(list.children).some((li) => li.textContent === file.name)) return;');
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
