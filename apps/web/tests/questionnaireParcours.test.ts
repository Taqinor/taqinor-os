// L5 questionnaire (08/12/2026) — comportement du PARCOURS (lib/questionnaireParcours.ts) :
// une question par écran pour le particulier, seuls les écrans servis, « n sur N » juste,
// reprise sur le premier écran vide, chaque écran n'envoie que ses colonnes.
// Nouveau fichier car : nouveau module (aucun test existant de questionnaireParcours.ts).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { EQUIPEMENT_KEYS, buildQuestionnairePostBody, buildSectionReponses, eteDifferentePrefill, type QuestionnaireSectionId } from '../src/lib/questionnaire';
import {
  type EcranParcours,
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
import { OPTIONS, RECAP, SOUS_QUESTIONS, TEXTES } from '../src/lib/questionnaireTextes';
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

describe('parcours du particulier — six écrans (décisions de Reda du 08/12/2026)', () => {
  const ecrans = ecransResidentiels(RES, CHAMPS);

  // Toutes les sections du particulier servies, toutes leurs colonnes demandées (même les colonnes
  // retirées de la page) : 6 écrans de questions, aucun écran conditionnel.
  it('ordre exact : accueil → facture → presence → compteur → toit → position → photos → récapitulatif', () => {
    expect(ids(ecrans)).toEqual(['accueil', 'facture', 'presence', 'compteur', 'toit', 'position', 'photos', 'recap']);
    expect(ecrans.filter((e) => e.genre === 'question')).toHaveLength(6);
    expect(ecrans.some((e) => e.si || e.quand || e.facultatif)).toBe(false);
  });

  it('colonnes retirées JAMAIS posées, même servies : surface, âge du toit, statut, précisions d’équipements', () => {
    expect([...COLONNES_NON_POSEES_PARTICULIER]).toEqual([
      'surface_toiture_m2', 'roof_age', 'ownership',
      'equip_clim_pieces', 'equip_chauffe_eau_creneau', 'equip_piscine_pompe_kw', 'equip_ve_km_semaine',
    ]);
    const toutes = ecrans.flatMap((e) => e.parts.flatMap((p) => p.champs ?? []));
    for (const c of COLONNES_NON_POSEES_PARTICULIER) expect(toutes, c).not.toContain(c);
    const definies = ECRANS_RESIDENTIELS.flatMap((d) => d.parts.flatMap((p) => p.champs));
    for (const c of COLONNES_NON_POSEES_PARTICULIER) expect(definies, c).not.toContain(c);
  });

  it('facture : le montant, puis l’été, et la photo de facture (même écran)', () => {
    const f = ecrans.find((e) => e.id === 'facture')!;
    expect(f.parts.map((p) => p.section)).toEqual(['energie', 'photo_facture']);
    expect(f.parts[0].champs).toEqual(['facture_hiver', 'conso_mensuelle_kwh', 'ete_differente', 'facture_ete']);
  });

  it('presence : la présence en journée puis les cases (deux sections, un POST chacune), la voiture « déjà là / prévue » comprise', () => {
    const p = ecrans.find((e) => e.id === 'presence')!;
    expect(p.parts).toEqual([
      { section: 'occupation', champs: ['occupation_jour'] },
      { section: 'equipements', champs: [...EQUIPEMENT_KEYS, 'equip_ve_statut'] },
    ]);
  });

  it('compteur : le compteur puis la batterie (une seule section, un POST)', () => {
    expect(ecrans.find((e) => e.id === 'compteur')!.parts).toEqual([{ section: 'energie', champs: ['raccordement', 'batterie_souhaitee'] }]);
  });

  it('seuls les blocs SERVIS sont dessinés : batterie non servie ⇒ compteur seul ; contact sans e-mail ⇒ récapitulatif sans part', () => {
    const champs = { ...CHAMPS, energie: ['facture_hiver', 'ete_differente', 'facture_ete', 'raccordement'], contact: ['ville'] };
    const e = ecransResidentiels(RES, champs);
    expect(e.find((x) => x.id === 'compteur')!.parts).toEqual([{ section: 'energie', champs: ['raccordement'] }]);
    expect(e.find((x) => x.id === 'position')!.parts).toEqual([
      { section: 'gps', champs: ['gps_lat', 'gps_lng'] },
      { section: 'contact', champs: ['ville'] },
    ]);
    expect(e.at(-1)).toEqual({ id: 'recap', genre: 'recap', parts: [] });
    // Ni compteur ni batterie servis : l'écran disparaît.
    const sans = ecransResidentiels(RES, { ...CHAMPS, energie: ['facture_hiver'] });
    expect(ids(sans)).not.toContain('compteur');
  });

  it('présence déjà connue (non servie) : l’écran garde les cases ; voiture « déjà là / prévue » non servie ⇒ les cases seules', () => {
    const e = ecransResidentiels(RES.filter((s) => s !== 'occupation'), { ...CHAMPS, equipements: [...EQUIPEMENT_KEYS] });
    expect(e.find((x) => x.id === 'presence')!.parts).toEqual([{ section: 'equipements', champs: [...EQUIPEMENT_KEYS] }]);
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

  it('chaque question d’un écran regroupé a son libellé FR/EN/AR ; l’aide des cases dit à quoi elles servent', () => {
    for (const cle of ['ete', 'presence', 'equipements', 'voiture', 'compteur', 'batterie']) {
      const t = SOUS_QUESTIONS[cle].titre;
      expect(t.fr && t.en && t.ar, cle).toBeTruthy();
    }
    expect(SOUS_QUESTIONS.equipements.aide).toEqual({
      fr: 'Cela nous dit à quelles heures vous consommez.',
      en: 'It tells us at what times you use electricity.',
      ar: 'هذا يخبرنا في أي ساعات تستهلكون الكهرباء.',
    });
    expect(TEXTES.presence.titre.fr).toBe('Quand consommez-vous ?');
  });

  it('valeurs des cartes = choix du contrat (crm/models.py) ; cartes retirées absentes', () => {
    expect(OPTIONS.ve_statut.map((o) => o.valeur)).toEqual(['possede', 'prevu']);
    expect(OPTIONS.ve_statut.every((o) => o.avance === false)).toBe(true); // jamais d'avance seule sous les cases
    expect(OPTIONS.batterie.map((o) => o.valeur).sort()).toEqual(['avec', 'les_deux', 'sans']);
    expect(OPTIONS.compteur.map((o) => o.valeur).filter(Boolean)).toEqual(['monophase', 'triphase', 'inconnu']);
    expect(OPTIONS.ete.map((o) => o.valeur)).toEqual(['pareil', 'plus', 'moins']);
    expect(OPTIONS.statut).toBeUndefined();
    expect(OPTIONS.chauffe_eau).toBeUndefined();
    for (const id of ['clim', 'chauffe_eau', 'piscine', 've_statut', 've_km', 'statut', 'ete', 'equipements', 'batterie']) {
      expect(TEXTES[id], id).toBeUndefined();
    }
  });
});

describe('navigation et « n sur N »', () => {
  const ecrans = ecransResidentiels(RES, CHAMPS);
  const k = (id: string) => ecrans.findIndex((e) => e.id === id);

  const TOUS = new Set(['equip_clim', 'equip_chauffe_eau_electrique', 'equip_piscine', 'equip_voiture_electrique']);

  it('aucun écran conditionnel : cocher des équipements ne fait apparaître aucun écran', () => {
    expect(indexSuivant(ecrans, k('facture'), AUCUN)).toBe(k('presence'));
    expect(indexSuivant(ecrans, k('presence'), TOUS)).toBe(k('compteur'));
    expect(indexPrecedent(ecrans, k('compteur'), TOUS)).toBe(k('presence'));
    expect(ecransVisibles(ecrans, TOUS)).toEqual(ecransVisibles(ecrans, AUCUN));
    expect(indexSuivant(ecrans, k('recap'), AUCUN)).toBe(-1);
    expect(indexPrecedent(ecrans, 0, AUCUN)).toBe(-1);
  });

  it('l’aperçu interne traverse les mêmes écrans', () => {
    expect(indexSuivant(ecrans, k('presence'), AUCUN, true)).toBe(k('compteur'));
  });

  // R0-7 : l'accueil annonce le même nombre que la barre ; six questions, cases cochées ou non.
  it('« n sur N » : 6 questions (ni accueil, ni récapitulatif), les cases cochées ne rallongent rien', () => {
    expect(compteEtape(ecrans, 0, AUCUN)).toEqual({ n: 0, total: 6 });
    expect(compteEtape(ecrans, k('facture'), AUCUN)).toEqual({ n: 1, total: 6 });
    expect(compteEtape(ecrans, k('presence'), AUCUN)).toEqual({ n: 2, total: 6 });
    expect(compteEtape(ecrans, k('compteur'), TOUS)).toEqual({ n: 3, total: 6 });
    expect(compteEtape(ecrans, k('photos'), TOUS)).toEqual({ n: 6, total: 6 });
    expect(compteEtape(ecrans, k('recap'), AUCUN).n).toBe(0);
  });

  it('l’accueil annonce le même nombre que la barre, cases cochées ou non', () => {
    expect(compteEtape(ecrans, -1, TOUS).total).toBe(compteEtape(ecrans, -1, AUCUN).total);
    expect(compteEtape(ecrans, -1, AUCUN).total).toBe(ecrans.filter((e) => e.genre === 'question').length);
  });

  // T1A-1 / T1B-8 — corriger une ligne du récapitulatif ne fait plus retraverser tout le questionnaire.
  it('ouvert depuis le récapitulatif : retour AU récapitulatif, en passant seulement par les écrans neufs encore vides', () => {
    const rien = () => false;
    // « En journée » corrigé : le récapitulatif tout de suite.
    const vus = ecransVisibles(ecrans, AUCUN);
    expect(indexApresModification(ecrans, k('presence'), AUCUN, vus, rien)).toBe(k('recap'));
    expect(indexApresModification(ecrans, k('compteur'), AUCUN, vus, rien)).toBe(k('recap'));
    // Une case cochée n'ouvre plus aucun écran neuf (08/12/2026 soir) : retour direct au récapitulatif.
    expect(indexApresModification(ecrans, k('presence'), TOUS, vus, rien)).toBe(k('recap'));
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

  // T1A-6 — mécanique générique des écrans de précision (`si` d'un équipement), gardée : le particulier
  // n'en a plus depuis le 08/12/2026 soir (comptePrecision vaut null sur chacun de ses écrans).
  it('écran de précision : « 2 sur 10 · précision k sur N visibles », le total principal ne bouge pas', () => {
    for (let i = 0; i < ecrans.length; i++) expect(comptePrecision(ecrans, i, TOUS)).toBeNull();
    const q = (id: string, si?: EcranParcours['si']): EcranParcours => ({ id, genre: 'question', parts: [{ section: 'equipements', champs: [] }], ...(si ? { si } : {}) });
    const synth: EcranParcours[] = [
      { id: 'accueil', genre: 'accueil', parts: [] }, q('cases'), q('p1', 'equip_clim'), q('p2', 'equip_piscine'), q('p3', 'equip_voiture_electrique'), q('suite'),
    ];
    expect(['p1', 'p2', 'p3'].map((id) => comptePrecision(synth, synth.findIndex((e) => e.id === id), TOUS)))
      .toEqual([1, 2, 3].map((n) => ({ n, total: 3 })));
    const deux = new Set(['equip_piscine', 'equip_clim']);
    expect(comptePrecision(synth, 2, deux)).toEqual({ n: 1, total: 2 });
    expect(comptePrecision(synth, 3, deux)).toEqual({ n: 2, total: 2 });
    expect(comptePrecision(synth, 5, TOUS)).toBeNull();
    expect(comptePrecision(synth, 2, AUCUN)).toBeNull();
    expect(compteEtape(synth, 3, deux)).toEqual({ n: 1, total: 2 });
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

  it('un écran de précision (mécanique générique) envoie aussi son équipement parent ; une part sans liste n’est pas restreinte', () => {
    const e: EcranParcours = { id: 'p', genre: 'question', si: 'equip_chauffe_eau_electrique', parts: [{ section: 'equipements', champs: ['equip_chauffe_eau_creneau'] }] };
    expect(champsEnvoyes(e, e.parts[0])).toEqual(['equip_chauffe_eau_electrique', 'equip_chauffe_eau_creneau']);
    const g = { id: 'g', genre: 'question' as const, parts: [{ section: 'reseau' as const }] };
    expect(champsEnvoyes(g, g.parts[0])).toBeUndefined();
  });

  it('écran « compteur » : le corps ne porte que raccordement et batterie (le serveur n’écrase rien d’autre)', () => {
    const e = ecran('compteur');
    const champs = champsEnvoyes(e, e.parts[0]);
    const raw = restreindre({ facture_hiver: 900, raccordement: 'triphase', batterie_souhaitee: 'avec' }, champs);
    const prefill = { facture_hiver: 900, raccordement: null, batterie_souhaitee: null };
    const body = limiterVu(buildQuestionnairePostBody('energie', raw, null, null, prefill), champs);
    expect(body.reponses).toEqual({ raccordement: 'triphase', batterie_souhaitee: 'avec' });
    expect(body.prefill_vu).toEqual({ raccordement: null, batterie_souhaitee: null });
  });

  it('écran « presence », part équipements : les cases et la voiture « prévue » ; jamais km, pièces, créneau ni pompe de piscine', () => {
    const e = ecran('presence');
    const part = e.parts.find((p) => p.section === 'equipements')!;
    const champs = champsEnvoyes(e, part);
    expect(champs).toEqual([...EQUIPEMENT_KEYS, 'equip_ve_statut']);
    const raw = restreindre({
      equip_clim: 'oui', equip_piscine: 'non', equip_voiture_electrique: 'oui', equip_chauffe_eau_electrique: 'oui', equip_ve_statut: 'prevu',
      equip_ve_km_semaine: 300, equip_clim_pieces: 3, equip_chauffe_eau_creneau: 'nuit', equip_piscine_pompe_kw: 1.1,
    }, champs);
    expect(buildQuestionnairePostBody('equipements', raw).reponses).toEqual({
      equip_clim: true, equip_piscine: false, equip_voiture_electrique: true, equip_chauffe_eau_electrique: true, equip_ve_statut: 'prevu',
    });
    // Une précision déjà connue du lead n'est jamais « vue » ni réécrite par la page (le serveur la garde).
    const vu = limiterVu({ prefill_vu: { equip_clim: false, equip_clim_pieces: 2, equip_ve_km_semaine: 150 } }, champs);
    expect(vu.prefill_vu).toEqual({ equip_clim: false });
  });

  it('écran « toit » : type de toiture seul — le statut propriétaire / locataire n’est jamais envoyé', () => {
    const e = ecran('toit');
    const champs = champsEnvoyes(e, e.parts[0]);
    expect(champs).toEqual(['type_toiture']);
    const raw = restreindre({ type_toiture: 'tuiles', ownership: 'locataire', roof_age: 8 }, champs);
    expect(buildQuestionnairePostBody('toiture', raw).reponses).toEqual({ type_toiture: 'tuiles' });
  });

  it('la page ne lit plus les colonnes retirées (toiture, équipements)', () => {
    const page = readFileSync(fileURLToPath(new URL('../src/scripts/questionnaire/page.ts', import.meta.url)), 'utf-8');
    const bloc = (cas: string) => {
      const d = page.indexOf(`case '${cas}':`);
      return page.slice(d, Math.min(...[page.indexOf('case ', d + 8), page.indexOf('default:', d)].filter((f) => f > d)));
    };
    expect(bloc('toiture')).toContain("type_toiture: choixCarte('type_toiture')");
    for (const c of ['ownership', 'surface_toiture_m2', 'roof_age']) expect(bloc('toiture'), c).not.toContain(c);
    expect(bloc('equipements')).toContain("out.equip_ve_statut = choixCarte('equip_ve_statut')");
    for (const c of ['equip_clim_pieces', 'equip_chauffe_eau_creneau', 'equip_piscine_pompe_kw', 'equip_ve_km_semaine']) {
      expect(bloc('equipements'), c).not.toContain(c);
    }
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

  it('facture connue ⇒ « presence » ; facture + présence connues ⇒ « compteur »', () => {
    expect(indexReprise(ecrans, { facture_hiver: 900 }, {}, AUCUN)).toBe(k('presence'));
    const prefill = { facture_hiver: 900, occupation_jour: 'present', equip_clim: false, equip_piscine: false };
    expect(indexReprise(ecrans, prefill, {}, equipementsCoches(prefill))).toBe(k('compteur'));
  });

  it('un équipement coché n’ouvre plus aucun écran de précision : la reprise passe à la suite', () => {
    const prefill = { facture_hiver: 900, occupation_jour: 'present', equip_clim: true, equip_voiture_electrique: true };
    expect(equipementsCoches(prefill)).toEqual(new Set(['equip_clim', 'equip_voiture_electrique']));
    expect(indexReprise(ecrans, prefill, {}, equipementsCoches(prefill))).toBe(k('compteur'));
  });

  it('`ete_differente: false` seul (défaut serveur) ne prouve aucune réponse', () => {
    const e = ecrans[k('facture')];
    expect(ecranRepondu(e, { ete_differente: false }, {})).toBe(false);
    expect(ecranRepondu(e, { ete_differente: false, facture_ete: 900 }, {})).toBe(true);
    expect(ecranRepondu(e, { ete_differente: true }, {})).toBe(true);
  });

  // R0-6 : le serveur sert `ete_differente: false` par défaut, que « Pareille » soit répondu ou non.
  // Règle : une section énergie déjà répondue ET la facture connue ⇒ l'écran « été » a été traversé.
  it('« Pareille » est retenu à la reprise : énergie répondue + facture connue ⇒ « Pareille » coché', () => {
    const e = ecrans[k('facture')];
    const pareil = { ete_differente: false, facture_hiver: 900, facture_ete: null };
    expect(ecranRepondu(e, pareil, { energie: true })).toBe(true);
    expect(ecranRepondu(e, { ete_differente: false, facture_hiver: null }, { energie: true })).toBe(false); // facture inconnue
    expect(eteDifferentePrefill(pareil, { energie: true })).toBe('non'); // « Pareille » est enfoncé
    expect(eteDifferentePrefill(pareil)).toBe(''); // sans `repondu` : règle historique (CQSTW19)
  });

  it('reprise : l’été vit sur l’écran « facture » — facture connue ⇒ la suite, « Pareille » répondu ou non', () => {
    const prefill = {
      occupation_jour: 'present', equip_clim: false, equip_piscine: false, equip_voiture_electrique: false, equip_chauffe_eau_electrique: false,
      facture_hiver: 900, ete_differente: false, facture_ete: null, raccordement: null,
    };
    expect(indexReprise(ecrans, prefill, { energie: true }, equipementsCoches(prefill))).toBe(k('compteur'));
    expect(indexReprise(ecrans, prefill, {}, equipementsCoches(prefill))).toBe(k('compteur'));
  });

  it('un écran photo est répondu quand sa section a été envoyée', () => {
    const p = ecrans[k('photos')];
    expect(ecranRepondu(p, {}, {})).toBe(false);
    expect(ecranRepondu(p, {}, { photo_tableau: true })).toBe(true);
  });

  it('tout répondu ⇒ le récapitulatif', () => {
    const prefill = {
      occupation_jour: 'absent', equip_clim: false, equip_piscine: false, equip_voiture_electrique: false, equip_chauffe_eau_electrique: false,
      facture_hiver: 900, ete_differente: true, raccordement: 'monophase', type_toiture: 'terrasse_beton', gps_lat: 33.5, batterie_souhaitee: 'sans',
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
