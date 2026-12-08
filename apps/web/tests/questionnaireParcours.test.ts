// L5 questionnaire (08/12/2026) — comportement du PARCOURS (lib/questionnaireParcours.ts) :
// une question par écran pour le particulier, seuls les écrans servis, « n sur N » juste,
// reprise sur le premier écran vide, chaque écran n'envoie que ses colonnes.
// Nouveau fichier car : nouveau module (aucun test existant de questionnaireParcours.ts).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { EQUIPEMENT_KEYS, buildQuestionnairePostBody, buildSectionReponses, eteDifferentePrefill, type QuestionnaireSectionId } from '../src/lib/questionnaire';
import {
  COLONNES_NON_POSEES_PARTICULIER,
  ECRANS_RESIDENTIELS,
  carteToitPourPrefill,
  champsEnvoyes,
  compteEtape,
  comptePrecision,
  ecranFacultatif,
  ecranRepondu,
  ecransResidentiels,
  ecransVisibles,
  equipementsCoches,
  factureMensuelle,
  indexApresModification,
  indexPrecedent,
  indexReprise,
  indexSuivant,
  libelleBouton,
  libelleCompte,
  libellePrecision,
  limiterVu,
  lireMontant,
  montantsFacture,
  restreindre,
} from '../src/lib/questionnaireParcours';
import { OPTIONS, RECAP, TEXTES } from '../src/lib/questionnaireTextes';
import { ecransAgricoles, etatAgricole } from '../src/lib/questionnaireParcoursAgricole';

const RES: QuestionnaireSectionId[] = ['occupation', 'equipements', 'energie', 'toiture', 'gps', 'photo_facture', 'photo_compteur', 'photo_tableau', 'contact'];
const CHAMPS = {
  occupation: ['occupation_jour'],
  equipements: [...EQUIPEMENT_KEYS, 'equip_piscine_pompe_kw', 'equip_ve_km_semaine', 'equip_clim_pieces', 'equip_chauffe_eau_creneau', 'equip_ve_statut'],
  energie: ['facture_hiver', 'facture_ete', 'ete_differente', 'conso_mensuelle_kwh', 'raccordement', 'batterie_souhaitee'],
  toiture: ['type_toiture', 'surface_toiture_m2', 'roof_age', 'ownership'],
  gps: ['gps_lat', 'gps_lng'],
  contact: ['email', 'ville', 'adresse'],
};
const ids = (e: Array<{ id: string }>) => e.map((x) => x.id);
const AUCUN = new Set<string>();

describe('parcours du particulier — conception.md § 4', () => {
  const ecrans = ecransResidentiels(RES, CHAMPS);

  it('ordre exact : accueil → présence → équipements → précisions → facture → été → compteur → toit → statut → position → batterie → photos → récapitulatif', () => {
    expect(ids(ecrans)).toEqual([
      'accueil', 'presence', 'equipements', 'clim', 'chauffe_eau', 'piscine', 've_statut', 've_km',
      'facture', 'ete', 'compteur', 'toit', 'statut', 'position', 'batterie', 'photos', 'recap',
    ]);
  });

  it('surface et âge du toit ne sont JAMAIS posés, même servis (décision de Reda du 08/12/2026)', () => {
    const toutes = ecrans.flatMap((e) => e.parts.flatMap((p) => p.champs ?? []));
    for (const c of COLONNES_NON_POSEES_PARTICULIER) expect(toutes).not.toContain(c);
    expect(ECRANS_RESIDENTIELS.flatMap((d) => d.parts.flatMap((p) => p.champs))).not.toContain('roof_age');
  });

  it('facture : le montant d’abord, la photo de facture en second (même écran)', () => {
    const f = ecrans.find((e) => e.id === 'facture')!;
    expect(f.parts.map((p) => p.section)).toEqual(['energie', 'photo_facture']);
    expect(f.parts[0].champs).toEqual(['facture_hiver', 'conso_mensuelle_kwh']);
  });

  it('seuls les écrans SERVIS sont dessinés : batterie absente si non servie, contact sans e-mail ⇒ récapitulatif sans part', () => {
    const champs = { ...CHAMPS, energie: ['facture_hiver', 'ete_differente', 'facture_ete', 'raccordement'], contact: ['ville'] };
    const e = ecransResidentiels(RES, champs);
    expect(ids(e)).not.toContain('batterie');
    expect(e.find((x) => x.id === 'position')!.parts).toEqual([
      { section: 'gps', champs: ['gps_lat', 'gps_lng'] },
      { section: 'contact', champs: ['ville'] },
    ]);
    expect(e.at(-1)).toEqual({ id: 'recap', genre: 'recap', parts: [] });
  });

  it('une précision disparaît quand son équipement n’est pas servi (déjà connu du lead)', () => {
    const champs = { ...CHAMPS, equipements: ['equip_clim', 'equip_clim_pieces', 'equip_chauffe_eau_creneau'] };
    const e = ecransResidentiels(RES, champs);
    expect(ids(e)).toContain('clim');
    expect(ids(e)).not.toContain('chauffe_eau');
    expect(e.find((x) => x.id === 'equipements')!.parts[0].champs).toEqual(['equip_clim']);
  });

  it('section absente du `champs` servi = non restreinte (même règle que champDemande)', () => {
    expect(ids(ecransResidentiels(RES, {}))).toEqual(ids(ecrans));
  });

  it('chaque écran a ses textes FR/EN/AR et son libellé de récapitulatif', () => {
    for (const e of ecrans) {
      if (e.genre === 'accueil') continue;
      const t = TEXTES[e.id];
      for (const cle of ['surtitre', 'titre', 'pourquoi'] as const) expect(t[cle].fr && t[cle].en && t[cle].ar, `${e.id}.${cle}`).toBeTruthy();
      if (e.genre === 'question') expect(RECAP[e.id]?.ar, e.id).toBeTruthy();
    }
  });

  it('valeurs des cartes = choix du contrat (crm/models.py)', () => {
    expect(OPTIONS.chauffe_eau.map((o) => o.valeur).filter(Boolean)).toEqual(['journee', 'nuit']);
    expect(OPTIONS.ve_statut.map((o) => o.valeur)).toEqual(['possede', 'prevu']);
    expect(OPTIONS.batterie.map((o) => o.valeur).sort()).toEqual(['avec', 'les_deux', 'sans']);
    expect(OPTIONS.compteur.map((o) => o.valeur).filter(Boolean)).toEqual(['monophase', 'triphase', 'inconnu']);
    expect(OPTIONS.statut.map((o) => o.valeur)).toEqual(['proprietaire', 'locataire']);
  });
});

describe('navigation et « n sur N »', () => {
  const ecrans = ecransResidentiels(RES, CHAMPS);
  const k = (id: string) => ecrans.findIndex((e) => e.id === id);

  it('les précisions ne sont traversées que si l’équipement est coché', () => {
    expect(indexSuivant(ecrans, k('equipements'), AUCUN)).toBe(k('facture'));
    expect(indexSuivant(ecrans, k('equipements'), new Set(['equip_voiture_electrique']))).toBe(k('ve_statut'));
    expect(indexSuivant(ecrans, k('ve_statut'), new Set(['equip_voiture_electrique']))).toBe(k('ve_km'));
    expect(indexPrecedent(ecrans, k('facture'), AUCUN)).toBe(k('equipements'));
    expect(indexSuivant(ecrans, k('recap'), AUCUN)).toBe(-1);
    expect(indexPrecedent(ecrans, 0, AUCUN)).toBe(-1);
  });

  it('l’aperçu interne traverse tout', () => {
    expect(indexSuivant(ecrans, k('equipements'), AUCUN, true)).toBe(k('clim'));
  });

  // R0-7 : l'accueil annonçait un nombre, la barre en comptait jusqu'à 15 une fois les équipements cochés.
  // On ne compte que les questions PRINCIPALES ; l'écran de précision d'un équipement garde le numéro de
  // l'écran « équipements » dont il découle (« 2 sur 10 »), et la barre ne grandit jamais.
  it('« n sur N » compte les questions PRINCIPALES (ni accueil, ni récapitulatif, ni précisions)', () => {
    const tous = new Set(['equip_clim', 'equip_chauffe_eau_electrique', 'equip_piscine', 'equip_voiture_electrique']);
    expect(compteEtape(ecrans, 0, AUCUN)).toEqual({ n: 0, total: 10 });
    expect(compteEtape(ecrans, k('presence'), AUCUN)).toEqual({ n: 1, total: 10 });
    expect(compteEtape(ecrans, k('facture'), AUCUN)).toEqual({ n: 3, total: 10 });
    expect(compteEtape(ecrans, k('facture'), tous)).toEqual({ n: 3, total: 10 }); // les cases cochées ne rallongent pas
    expect(compteEtape(ecrans, k('recap'), AUCUN).n).toBe(0);
    for (const id of ['clim', 'chauffe_eau', 'piscine', 've_statut', 've_km']) {
      expect(compteEtape(ecrans, k(id), tous), id).toEqual({ n: 2, total: 10 });
    }
  });

  it('l’accueil annonce le même nombre que la barre, cases cochées ou non', () => {
    const tous = new Set(['equip_clim', 'equip_voiture_electrique']);
    expect(compteEtape(ecrans, -1, tous).total).toBe(compteEtape(ecrans, -1, AUCUN).total);
    expect(compteEtape(ecrans, -1, AUCUN).total).toBe(ecrans.filter((e) => e.genre === 'question' && !e.si).length);
  });

  // T1A-1 / T1B-8 — corriger une ligne du récapitulatif ne fait plus retraverser tout le questionnaire.
  it('ouvert depuis le récapitulatif : retour AU récapitulatif, en passant seulement par les écrans neufs encore vides', () => {
    const rien = () => false;
    // « En journée » corrigé : 9 écrans à repasser avant, maintenant le récapitulatif tout de suite.
    const vus = ecransVisibles(ecrans, AUCUN);
    expect(indexApresModification(ecrans, k('presence'), AUCUN, vus, rien)).toBe(k('recap'));
    expect(indexApresModification(ecrans, k('batterie'), AUCUN, vus, rien)).toBe(k('recap'));
    // Équipements : la clim cochée fait apparaître « pièces climatisées » (neuf, vide) → d'abord lui.
    const clim = new Set(['equip_clim']);
    expect(indexApresModification(ecrans, k('equipements'), clim, vus, rien)).toBe(k('clim'));
    // …puis, depuis cet écran neuf, le récapitulatif (les écrans déjà vus ne repassent pas).
    expect(indexApresModification(ecrans, k('clim'), clim, vus, rien)).toBe(k('recap'));
    // Un écran neuf déjà rempli (réponse connue) ne repasse pas.
    expect(indexApresModification(ecrans, k('equipements'), clim, vus, (e) => e.id === 'clim')).toBe(k('recap'));
    // Un écran déjà visible au récapitulatif ne repasse pas, même vide.
    expect(indexApresModification(ecrans, k('equipements'), clim, ecransVisibles(ecrans, clim), rien)).toBe(k('recap'));
  });

  it('pompe gardée corrigée depuis le récapitulatif (agricole) : la plaque s’ouvre SOUS le mode de pompe, puis les photos, puis le récapitulatif', () => {
    // Raccourci du 08/12 : la plaque n'est plus un écran, c'est un bloc de l'écran « pompe neuve ou gardée » ;
    // le seul écran neuf que la réponse fait apparaître est celui des photos (la photo de la plaque y prend sens).
    const agri = ecransAgricoles(['pompage', 'gps', 'photo_compteur', 'photo_pompe', 'photo_forage', 'contact'], {
      pompage: ['pompe_alim_actuelle', 'mode_pompe', 'pompe_actuelle_kw', 'pompe_actuelle_tension_v', 'pompe_actuelle_phases', 'source_eau', 'besoin_eau_m3j'],
    });
    const ka = (id: string) => agri.findIndex((e) => e.id === id);
    const etat = (v: Record<string, unknown>) => new Set(etatAgricole((c) => v[c]));
    const avant = etat({ pompe_alim_actuelle: 'diesel', mode_pompe: 'neuve', source_eau: 'riviere' });
    const apres = etat({ pompe_alim_actuelle: 'diesel', mode_pompe: 'existante', source_eau: 'riviere' });
    const vus = ecransVisibles(agri, avant);
    expect(ka('agri_plaque')).toBe(-1);
    expect(agri[ka('agri_mode')].parts[0].champs).toEqual(['mode_pompe', 'pompe_actuelle_kw', 'pompe_actuelle_tension_v', 'pompe_actuelle_phases']);
    expect(vus.has(ka('agri_photos'))).toBe(false);
    expect(indexApresModification(agri, ka('agri_mode'), apres, vus, () => false)).toBe(ka('agri_photos'));
    expect(indexApresModification(agri, ka('agri_photos'), apres, vus, () => false)).toBe(ka('recap'));
  });

  // T1A-6 — le compteur restait figé « 2 sur 10 » pendant 5 écrans de précision.
  it('écran de précision : « 2 sur 10 · précision k sur N visibles », le total principal ne bouge pas', () => {
    const tous = new Set(['equip_clim', 'equip_chauffe_eau_electrique', 'equip_piscine', 'equip_voiture_electrique']);
    expect(['clim', 'chauffe_eau', 'piscine', 've_statut', 've_km'].map((id) => comptePrecision(ecrans, k(id), tous)))
      .toEqual([1, 2, 3, 4, 5].map((n) => ({ n, total: 5 })));
    const deux = new Set(['equip_piscine', 'equip_clim']);
    expect(comptePrecision(ecrans, k('clim'), deux)).toEqual({ n: 1, total: 2 });
    expect(comptePrecision(ecrans, k('piscine'), deux)).toEqual({ n: 2, total: 2 });
    expect(comptePrecision(ecrans, k('facture'), tous)).toBeNull();
    expect(comptePrecision(ecrans, k('clim'), AUCUN)).toBeNull();
    expect(compteEtape(ecrans, k('piscine'), deux)).toEqual({ n: 2, total: 10 });
    expect(libelleCompte(2, 10, 'fr', { n: 1, total: 4 })).toBe('2 sur 10 · précision 1 sur 4');
    expect(libelleCompte(2, 10, 'en', { n: 1, total: 4 })).toBe('2 of 10 · detail 1 of 4');
    expect(libelleCompte(2, 10, 'ar', { n: 1, total: 4 })).toBe('2 من 10 · تفصيل 1 من 4');
    expect(libelleCompte(2, 10, 'fr', null)).toBe('2 sur 10');
    // Reste du tour 1 : l'en-tête montre la précision sur sa propre ligne, sous la barre.
    expect(libellePrecision({ n: 1, total: 4 }, 'fr')).toBe('précision 1 sur 4');
    expect(libellePrecision({ n: 1, total: 4 }, 'ar')).toBe('تفصيل 1 من 4');
    expect(libellePrecision(null, 'fr')).toBe('');
  });

  // T1B-12 — « Photos — Pas encore répondu » pour un écran facultatif volontairement passé.
  it('écran facultatif : photos seules (particulier, agricole) ou groupe « Passer » du pro', () => {
    expect(ecranFacultatif(ecrans[k('photos')])).toBe(true);
    expect(ecranFacultatif(ecrans[k('facture')])).toBe(false); // le montant n'est pas facultatif
    expect(ecranFacultatif(ecrans[k('presence')])).toBe(false);
    expect(ecranFacultatif(ecrans[k('recap')])).toBe(false);
    const agri = ecransAgricoles(['pompage', 'gps', 'photo_compteur', 'photo_pompe', 'photo_forage', 'contact'], { pompage: ['source_eau'] });
    const photosAgri = agri.find((e) => e.id === 'agri_photos');
    expect(photosAgri && ecranFacultatif(photosAgri)).toBe(true);
    expect(ecranFacultatif({ id: 'x', genre: 'question', parts: [{ section: 'activite', champs: ['groupe_kva'] }], facultatif: 'affiner' })).toBe(true);
  });

  it('libellés en trois langues', () => {
    expect(libelleCompte(3, 10, 'fr')).toBe('3 sur 10');
    expect(libelleCompte(3, 10, 'en')).toBe('3 of 10');
    expect(libelleCompte(3, 10, 'ar')).toBe('3 من 10');
    expect(libelleCompte(0, 10, 'fr')).toBe('');
    expect(libelleBouton('accueil', false, 'fr')).toBe('Commencer');
    expect(libelleBouton('recap', true, 'ar')).toBe('إرسال أجوبتي');
    expect(libelleBouton('question', true, 'en')).toBe('Finish');
    expect(libelleBouton('question', false, 'fr')).toBe('Continuer');
  });
});

describe('chaque écran poste sa section avec ses SEULES colonnes', () => {
  const ecrans = ecransResidentiels(RES, CHAMPS);
  const ecran = (id: string) => ecrans.find((e) => e.id === id)!;

  it('une précision envoie aussi son équipement parent (sinon buildSectionReponses l’écarte)', () => {
    const e = ecran('chauffe_eau');
    expect(champsEnvoyes(e, e.parts[0])).toEqual(['equip_chauffe_eau_electrique', 'equip_chauffe_eau_creneau']);
    // Une part sans `champs` (toute la section) n'est pas restreinte.
    const g = { id: 'g', genre: 'question' as const, parts: [{ section: 'reseau' as const }] };
    expect(champsEnvoyes(g, g.parts[0])).toBeUndefined();
  });

  it('écran « compteur » : le corps ne porte que raccordement (le serveur n’écrase rien d’autre)', () => {
    const e = ecran('compteur');
    const champs = champsEnvoyes(e, e.parts[0]);
    const raw = restreindre({ facture_hiver: 900, raccordement: 'triphase', batterie_souhaitee: 'avec' }, champs);
    const prefill = { facture_hiver: 900, raccordement: null, batterie_souhaitee: null };
    const body = limiterVu(buildQuestionnairePostBody('energie', raw, null, null, prefill), champs);
    expect(body.reponses).toEqual({ raccordement: 'triphase' });
    expect(body.prefill_vu).toEqual({ raccordement: null });
  });

  it('écran de précision : parent + précision, rien d’autre', () => {
    const e = ecran('ve_statut');
    const champs = champsEnvoyes(e, e.parts[0]);
    const raw = restreindre({ equip_clim: 'oui', equip_voiture_electrique: 'oui', equip_ve_statut: 'prevu', equip_ve_km_semaine: 300 }, champs);
    expect(buildQuestionnairePostBody('equipements', raw).reponses).toEqual({ equip_voiture_electrique: true, equip_ve_statut: 'prevu' });
  });

  it('restreindre / limiterVu sans liste = tout (écran regroupé pro/agricole)', () => {
    expect(restreindre({ a: 1 })).toEqual({ a: 1 });
    expect(limiterVu({ prefill_vu: { a: 1 } })).toEqual({ prefill_vu: { a: 1 } });
    expect(limiterVu({ prefill_vu: { a: 1 } }, ['b'])).toEqual({});
  });
});

describe('saisie des montants (jamais type=number, jamais corrigée sous les yeux du client)', () => {
  it('lireMontant : espaces de milliers, virgule, apostrophe, chiffres arabes', () => {
    expect(lireMontant('1 700')).toBe(1700);
    expect(lireMontant('1 700')).toBe(1700);
    expect(lireMontant("1'200")).toBe(1200);
    expect(lireMontant('1,5')).toBe(1.5);
    expect(lireMontant('١٢٠٠')).toBe(1200);
    expect(lireMontant('۸۵۰')).toBe(850);
    expect(lireMontant(42)).toBe(42);
  });
  it('lireMontant : rien de lisible ⇒ null', () => {
    for (const v of ['', 'abc', '12a', '1.2.3', null, undefined, Number.NaN]) expect(lireMontant(v), String(v)).toBeNull();
  });
  it('factureMensuelle : 2 mois ⇒ la moitié (décision de Reda du 08/12/2026)', () => {
    expect(factureMensuelle(1700, 2)).toBe(850);
    expect(factureMensuelle(1701, 2)).toBe(850.5);
    expect(factureMensuelle(850, 1)).toBe(850);
    expect(factureMensuelle(850, 3)).toBe(850);
    expect(factureMensuelle(null, 2)).toBeNull();
  });
  // R0-5 : le montant était divisé par deux, pas les kWh tapés à côté (même facture de 2 mois).
  it('montantsFacture : facture de 2 mois ⇒ montant ET kWh ramenés au mois, dans le corps POST', () => {
    const deux = montantsFacture('1 700', '640', 2);
    expect(deux).toEqual({ facture_hiver: 850, conso_mensuelle_kwh: 320 });
    expect(buildQuestionnairePostBody('energie', deux).reponses).toEqual({ facture_hiver: 850, conso_mensuelle_kwh: 320 });
    expect(montantsFacture('850', '320', 1)).toEqual({ facture_hiver: 850, conso_mensuelle_kwh: 320 });
    expect(montantsFacture('1700', '', 2)).toEqual({ facture_hiver: 850 });
    expect(montantsFacture('', '641', 2)).toEqual({ conso_mensuelle_kwh: 320.5 });
    expect(montantsFacture('abc', '', 2)).toEqual({});
  });
  it('la page lit les deux champs par montantsFacture, et l’étiquette dit « kWh de cette facture »', () => {
    const page = readFileSync(fileURLToPath(new URL('../src/scripts/questionnaire/page.ts', import.meta.url)), 'utf-8');
    expect(page).toContain("...montantsFacture(fieldVal('q-facture-hiver'), fieldVal('q-conso-kwh')");
    expect(page).not.toContain("conso_mensuelle_kwh: montant('q-conso-kwh')");
    const res = readFileSync(fileURLToPath(new URL('../src/components/questionnaire/ParcoursResidentiel.astro', import.meta.url)), 'utf-8');
    expect(res).toContain("L('kWh de cette facture'");
  });
});

describe('reprise : le premier écran encore vide dans le pré-remplissage', () => {
  const ecrans = ecransResidentiels(RES, CHAMPS);
  const k = (id: string) => ecrans.findIndex((e) => e.id === id);

  it('rien de répondu ⇒ l’accueil', () => {
    expect(indexReprise(ecrans, {}, {}, AUCUN)).toBe(0);
  });

  it('présence + équipements + facture connus ⇒ l’écran « été »', () => {
    const prefill = { occupation_jour: 'present', equip_clim: false, equip_piscine: false, facture_hiver: 900 };
    expect(indexReprise(ecrans, prefill, {}, equipementsCoches(prefill))).toBe(k('ete'));
  });

  it('un équipement coché sans sa précision ⇒ l’écran de précision', () => {
    const prefill = { occupation_jour: 'present', equip_clim: true };
    expect(equipementsCoches(prefill)).toEqual(new Set(['equip_clim']));
    expect(indexReprise(ecrans, prefill, {}, equipementsCoches(prefill))).toBe(k('clim'));
  });

  it('`ete_differente: false` seul (défaut serveur) ne prouve aucune réponse', () => {
    const e = ecrans[k('ete')];
    expect(ecranRepondu(e, { ete_differente: false }, {})).toBe(false);
    expect(ecranRepondu(e, { ete_differente: false, facture_ete: 900 }, {})).toBe(true);
    expect(ecranRepondu(e, { ete_differente: true }, {})).toBe(true);
  });

  // R0-6 : le serveur sert `ete_differente: false` par défaut, que « Pareille » soit répondu ou non.
  // Règle : une section énergie déjà répondue ET la facture connue ⇒ l'écran « été » a été traversé.
  it('« Pareille » est retenu à la reprise : énergie répondue + facture connue ⇒ écran « été » répondu', () => {
    const e = ecrans[k('ete')];
    const pareil = { ete_differente: false, facture_hiver: 900, facture_ete: null };
    expect(ecranRepondu(e, pareil, { energie: true })).toBe(true);
    expect(ecranRepondu(e, pareil, {})).toBe(false); // énergie jamais envoyée
    expect(ecranRepondu(e, { ete_differente: false, facture_hiver: null }, { energie: true })).toBe(false); // facture inconnue
    expect(ecranRepondu(e, { ete_differente: null, facture_hiver: 900 }, { energie: true })).toBe(false);
    expect(eteDifferentePrefill(pareil, { energie: true })).toBe('non'); // la carte « Pareille » est cochée
    expect(eteDifferentePrefill(pareil)).toBe(''); // sans `repondu` : règle historique (CQSTW19)
  });

  it('reprise après « Pareille » : on rouvre l’écran suivant, pas « été »', () => {
    const prefill = {
      occupation_jour: 'present', equip_clim: false, equip_piscine: false, equip_voiture_electrique: false, equip_chauffe_eau_electrique: false,
      facture_hiver: 900, ete_differente: false, facture_ete: null, raccordement: null,
    };
    expect(indexReprise(ecrans, prefill, { energie: true }, equipementsCoches(prefill))).toBe(k('compteur'));
    expect(indexReprise(ecrans, prefill, {}, equipementsCoches(prefill))).toBe(k('ete'));
  });

  it('un écran photo est répondu quand sa section a été envoyée', () => {
    const p = ecrans[k('photos')];
    expect(ecranRepondu(p, {}, {})).toBe(false);
    expect(ecranRepondu(p, {}, { photo_tableau: true })).toBe(true);
  });

  it('tout répondu ⇒ le récapitulatif', () => {
    const prefill = {
      occupation_jour: 'absent', equip_clim: false, equip_piscine: false, equip_voiture_electrique: false, equip_chauffe_eau_electrique: false,
      facture_hiver: 900, ete_differente: true, raccordement: 'monophase', type_toiture: 'terrasse_beton', ownership: 'locataire', gps_lat: 33.5, batterie_souhaitee: 'sans',
    };
    expect(indexReprise(ecrans, prefill, { photo_compteur: true }, AUCUN)).toBe(k('recap'));
  });
});

// R0-1 (recette contre le vrai serveur, 08/12/2026) : la page envoyait « mono/tri » et
// « villa/hangar/toit_plat », que le serveur ignore en silence (200, `enregistrees: []`).
// Les cartes du particulier parlent désormais le vocabulaire des choix de crm.Lead.
describe('R0-1 — les cartes du particulier envoient le vocabulaire du serveur', () => {
  const lp = JSON.parse(readFileSync(fileURLToPath(new URL('../../../backend/django_core/apps/crm/contract_samples/lead_pro.json', import.meta.url)), 'utf-8')) as {
    colonnes_pro: Array<{ nom: string; choix?: string[] }>;
  };
  const choix = (nom: string) => lp.colonnes_pro.find((c) => c.nom === nom)?.choix ?? [];
  const valeurs = (cle: string) => OPTIONS[cle].map((o) => o.valeur).filter(Boolean);

  it('PARITÉ : toute valeur de carte (compteur, toit) est un choix du modèle servi par le contrat', () => {
    expect(choix('raccordement').length).toBeGreaterThan(0);
    expect(choix('type_toiture').length).toBeGreaterThan(0);
    for (const v of valeurs('compteur')) expect(choix('raccordement'), `compteur: ${v}`).toContain(v);
    for (const v of valeurs('toit')) expect(choix('type_toiture'), `toit: ${v}`).toContain(v);
  });

  it('compteur : monophasé / triphasé / « je ne sais pas » = inconnu', () => {
    expect(OPTIONS.compteur.map((o) => o.valeur)).toEqual(['monophase', 'triphase', 'inconnu']);
  });

  it('toit : terrasse béton, tuiles, tôle / bac acier, autre', () => {
    expect(OPTIONS.toit.map((o) => o.valeur)).toEqual(['terrasse_beton', 'tuiles', 'tole_metal', 'autre']);
  });

  it('pré-remplissage : le lead porte six couvertures, les cartes en montrent quatre', () => {
    expect(carteToitPourPrefill('terrasse_beton')).toBe('terrasse_beton');
    expect(carteToitPourPrefill('bac_acier')).toBe('tole_metal');
    expect(carteToitPourPrefill('fibrociment')).toBe('autre');
    expect(carteToitPourPrefill('villa')).toBe('');
    expect(carteToitPourPrefill('')).toBe('');
  });

  it('le corps POST garde ces valeurs (elles ne sont plus écartées par le nettoyage client)', () => {
    for (const v of ['monophase', 'triphase', 'inconnu']) expect(buildSectionReponses('energie', { raccordement: v })).toEqual({ raccordement: v });
    for (const v of ['terrasse_beton', 'tuiles', 'tole_metal', 'autre']) expect(buildSectionReponses('toiture', { type_toiture: v })).toEqual({ type_toiture: v });
    // l'ancien vocabulaire de la page n'est plus jamais envoyé
    expect(buildSectionReponses('energie', { raccordement: 'mono' })).toEqual({});
    expect(buildSectionReponses('toiture', { type_toiture: 'villa' })).toEqual({});
  });
});
