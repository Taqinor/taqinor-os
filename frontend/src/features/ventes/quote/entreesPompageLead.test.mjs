// Rejeu live AGQ41 (24/10) — le débit du forage du lead alimente le générateur
// agricole (aucun test n'existait pour entreesPompageLead.js : nouveau fichier).
// Run : node --test src/features/ventes/quote/entreesPompageLead.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  entreesPompageDuLead, appliquerSaisiePompageLead, leadAvecAtelier,
} from './entreesPompageLead.js'
import {
  POMPAGE_SAISIE_VIDE, poserSaisie, construireCorpsPompage, etatPompageEcran, siteDuLead,
} from '../etudePompagePreviewPur.js'

const lead = (entrees) => ({ entrees_pompage: { entrees, manquants: [] } })
const forage = (extra = {}) => ({
  colonne: 'debit_forage_m3h', valeur: 36, provenance: 'client', date: '2026-10-20',
  cle_etude: 'source', chemin: 'source.debit_exploitation_m3h', ...extra,
})

test('debit_forage::test_debit_et_origine_du_lead_vont_au_point_d_eau', () => {
  const res = entreesPompageDuLead(lead([forage({ origine: 'client' })]))
  assert.equal(res.saisie['source.debit_exploitation_m3h'], '36')
  assert.equal(res.saisie['source.debit_exploitation_origine'], 'client')
  assert.equal(res.provenances[0].colonne, 'debit_forage_m3h')
  assert.match(res.provenances[0].libelle, /forage/)
  // Appliqué sur l'état du générateur : les champs de l'écran sont remplis.
  const poses = {}
  const suivant = appliquerSaisiePompageLead(
    res.saisie, () => true, poses, poserSaisie)(POMPAGE_SAISIE_VIDE)
  assert.equal(suivant.source.debit_exploitation_m3h, '36')
  assert.equal(suivant.source.debit_exploitation_origine, 'client')
  assert.equal(POMPAGE_SAISIE_VIDE.source.debit_exploitation_m3h, '')
})

test('debit_forage::test_les_4_origines_du_selecteur_passent_telles_quelles', () => {
  for (const origine of ['essai', 'foreur', 'client', 'mesure_visite']) {
    const res = entreesPompageDuLead(lead([forage({ origine })]))
    assert.equal(res.saisie['source.debit_exploitation_origine'], origine)
  }
})

test('debit_forage::test_origine_jamais_inventee', () => {
  // Sans `origine` servie (colonne source vide), la `provenance` de l'entrée
  // (repli « client » / « site_web ») n'est PAS une origine de débit.
  const sans = entreesPompageDuLead(lead([forage()]))
  assert.equal(sans.saisie['source.debit_exploitation_m3h'], '36')
  assert.equal('source.debit_exploitation_origine' in sans.saisie, false)
  // Une origine hors des 4 valeurs du sélecteur n'est pas recopiée.
  const inconnue = entreesPompageDuLead(lead([forage({ origine: 'voisin' })]))
  assert.equal('source.debit_exploitation_origine' in inconnue.saisie, false)
  // Colonne vide : rien n'est écrit.
  assert.equal(entreesPompageDuLead(lead([forage({ valeur: null })])), null)
})

// T4-U3-022 — site qui GARDE sa pompe : le débit et les heures de la pompe
// actuelle sont le besoin déclaré ; « Pompe actuelle » est choisi pour lui.
const entree = (colonne, valeur, extra = {}) => ({
  colonne, valeur, provenance: 'client', date: '2026-11-20', ...extra,
})

test('besoin::test_debit_et_heures_de_la_pompe_actuelle_font_le_besoin', () => {
  const res = entreesPompageDuLead(lead([
    entree('mode_pompe', 'existante'),
    entree('pompe_actuelle_debit_m3h', 12),
    entree('pompage_heures_jour', 8),
    // Le volume DÉDUIT servi à côté (12 × 8) n'est pas une déclaration.
    entree('besoin_eau_m3j', 96, { provenance: 'derive' }),
  ]))
  assert.equal(res.saisie['besoin.mode'], 'pompe_actuelle')
  assert.equal(res.saisie['besoin.debit_actuel_m3h'], '12')
  assert.equal(res.saisie['besoin.heures_actuelles_jour'], '8')
  assert.equal('besoin.volume_m3_jour' in res.saisie, false)
  const suivant = appliquerSaisiePompageLead(
    res.saisie, () => true, {}, poserSaisie)(POMPAGE_SAISIE_VIDE)
  assert.equal(suivant.besoin.mode, 'pompe_actuelle')
  assert.equal(suivant.besoin.debit_actuel_m3h, '12')
  assert.equal(suivant.besoin.heures_actuelles_jour, '8')
  assert.equal(suivant.mode_pompe, 'existante')
})

test('besoin::test_volume_declare_passe_avant_la_pompe_actuelle', () => {
  // Même ordre que le serveur (besoin_retenu) : le volume déclaré d'abord.
  const res = entreesPompageDuLead(lead([
    entree('besoin_eau_m3j', 135),
    entree('pompe_actuelle_debit_m3h', 12),
    entree('pompage_heures_jour', 8),
  ]))
  assert.equal(res.saisie['besoin.mode'], 'volume_declare')
  assert.equal(res.saisie['besoin.volume_m3_jour'], '135')
})

test('besoin::test_heures_seules_ne_choisissent_aucun_mode', () => {
  const res = entreesPompageDuLead(lead([entree('pompage_heures_jour', 8),
    entree('pompe_debit_m3h', 20)]))
  assert.equal('besoin.mode' in res.saisie, false)
  assert.equal(res.ecran.pompeDebit, '20')
})

// ACAL1261 — les VALEURS reprises s'affichent en français ; l'état d'écran
// garde la clé machine ; une valeur inconnue passe telle quelle.
test('libelles::test_valeurs_reprises_en_francais_cle_machine_dans_l_etat', () => {
  const res = entreesPompageDuLead(lead([
    entree('pompe_actuelle_type', 'immergee'), entree('pompe_alim_actuelle', 'diesel'),
    entree('mode_pompe', 'neuve'), entree('irrigation_methode', 'goutte'),
    entree('pompe_actuelle_phases', 3), entree('region_agricole', 'inconnue-x'),
  ]))
  const affiche = Object.fromEntries(res.provenances.map((p) => [p.colonne, p.valeur]))
  assert.deepEqual(affiche, {
    pompe_actuelle_type: 'Immergée', pompe_alim_actuelle: 'Gasoil', mode_pompe: 'Pompe neuve',
    irrigation_methode: 'Goutte-à-goutte', pompe_actuelle_phases: 'Triphasé',
    region_agricole: 'inconnue-x',
  })
  assert.equal(res.ecran.pompeType, 'immergee')
  assert.equal(res.eco.energie, 'diesel')
  assert.equal(res.ecran.farmIrrigation, 'goutte')
  assert.equal(res.saisie.mode_pompe, 'neuve')
  assert.equal(res.saisie['plaque.phases'], 'tri')
  // Un nombre garde sa forme (aucune table pour lui).
  assert.equal(entreesPompageDuLead(lead([entree('pompe_hmt_m', 60)])).provenances[0].valeur, '60')
})

test('besoin::test_une_saisie_du_vendeur_n_est_jamais_ecrasee', () => {
  const res = entreesPompageDuLead(lead([
    entree('pompe_actuelle_debit_m3h', 12), entree('pompage_heures_jour', 8),
  ]))
  const vendeur = poserSaisie(POMPAGE_SAISIE_VIDE, 'besoin.mode', 'volume_declare')
  const libre = (_cle, courant) => courant === '' || courant == null
  const suivant = appliquerSaisiePompageLead(res.saisie, libre, {}, poserSaisie)(vendeur)
  assert.equal(suivant.besoin.mode, 'volume_declare')
})

test('ACAL1260 — CV seuls sans kW servi : rien n\'est écrit dans le kW de plaque (aucune conversion côté écran)', () => {
  const res = entreesPompageDuLead(lead([entree('pompe_actuelle_cv', 7.5), entree('mode_pompe', 'existante')]))
  // Le kW tiré des CV est celui que SERT l'étude (`pompe.kw_derive`) : le
  // champ de plaque reste vide, aucune conversion côté écran.
  assert.equal('plaque.kw' in res.saisie, false)
  assert.equal(res.ecran.pompeCv, '7.5')
  assert.equal(res.provenances.filter((p) => p.colonne === 'pompe_actuelle_kw').length, 0)
  // Un kW relevé sur la plaque passe tel quel.
  const releve = entreesPompageDuLead(lead([entree('pompe_actuelle_cv', 7.5), entree('pompe_actuelle_kw', 5.5)]))
  assert.equal(releve.saisie['plaque.kw'], '5.5')
  assert.equal(releve.provenances.filter((p) => p.colonne === 'pompe_actuelle_kw').length, 1)
})

test('ACAL1260 (D-ACAL-293) — lead 151 (7,5 CV, 380 V, 8 h) : kW servi tiré des CV écrit dans la plaque, dit ; tri ; heures actuelles 8', () => {
  const cv = { ...entree('pompe_actuelle_cv', 7.5), kw_derive: 5.5 }
  const res = entreesPompageDuLead(lead([
    cv, entree('pompe_actuelle_tension_v', 380), entree('mode_pompe', 'existante'),
    entree('pompe_hmt_m', 60), entree('pompe_actuelle_debit_m3h', 12), entree('pompage_heures_jour', 8),
  ]))
  assert.equal(res.saisie['plaque.kw'], '5.5')
  assert.equal(res.saisie['plaque.phases'], 'tri')
  assert.equal(res.saisie['besoin.heures_actuelles_jour'], '8')
  const dit = res.provenances.filter((p) => p.colonne === 'pompe_actuelle_kw')
  assert.deepEqual(dit.map((p) => [p.libelle, p.valeur]),
    [['Plaque : puissance (kW)', '5,5 (tiré des CV du lead)']])
  const saisie = appliquerSaisiePompageLead(res.saisie, () => true, {}, poserSaisie)(POMPAGE_SAISIE_VIDE)
  const corps = construireCorpsPompage(etatPompageEcran(saisie, res.ecran))
  assert.equal(corps.plaque.kw, 5.5)
  assert.equal(corps.plaque.cv, 7.5)
  // Un kW relevé sur la plaque prime sur le kW tiré des CV.
  const releve = entreesPompageDuLead(lead([cv, entree('pompe_actuelle_kw', 5)]))
  assert.equal(releve.saisie['plaque.kw'], '5')
  assert.equal(releve.provenances.filter((p) => p.colonne === 'pompe_actuelle_kw').length, 1)
  // Une saisie du vendeur n'est jamais écrasée.
  const vendeur = poserSaisie(POMPAGE_SAISIE_VIDE, 'plaque.kw', '4')
  const libre = (_cle, courant) => courant === '' || courant == null
  assert.equal(appliquerSaisiePompageLead(res.saisie, libre, {}, poserSaisie)(vendeur).plaque.kw, '4')
})

test('ACAL1260 — tension seule : les phases de plaque suivent la règle de l\'alimentation ; ambiguë ⇒ rien ; phases relevées prioritaires', () => {
  assert.equal(entreesPompageDuLead(lead([entree('pompe_actuelle_tension_v', 380)])).saisie['plaque.phases'], 'tri')
  assert.equal(entreesPompageDuLead(lead([entree('pompe_actuelle_tension_v', 230)])).saisie['plaque.phases'], 'mono')
  assert.equal('plaque.phases' in entreesPompageDuLead(lead([entree('pompe_actuelle_tension_v', 300)])).saisie, false)
  const releve = entreesPompageDuLead(lead([
    entree('pompe_actuelle_tension_v', 380), entree('pompe_actuelle_phases', 1),
  ]))
  assert.equal(releve.saisie['plaque.phases'], 'mono')
})

test('ACAL1260 — corps envoyé (7,5 CV, 380 V, pompe existante) : CV et phases partent, aucun kW de plaque', () => {
  const res = entreesPompageDuLead(lead([
    entree('pompe_actuelle_cv', 7.5), entree('pompe_actuelle_tension_v', 380),
    entree('mode_pompe', 'existante'), entree('pompe_hmt_m', 60),
    entree('pompe_actuelle_debit_m3h', 12), entree('pompage_heures_jour', 8),
  ]))
  const saisie = appliquerSaisiePompageLead(
    res.saisie, () => true, {}, poserSaisie)(POMPAGE_SAISIE_VIDE)
  const corps = construireCorpsPompage(etatPompageEcran(saisie, res.ecran))
  assert.notEqual(corps, null)
  assert.equal(corps.plaque.kw, null)
  assert.equal(corps.plaque.cv, 7.5)
  assert.equal(corps.plaque.tension_v, 380)
  assert.equal(corps.plaque.phases, 'tri')
})

test('ACAL1260 — heures du lead : seules les heures ACTUELLES sont remplies, aucune heure de pompage solaire', () => {
  const res = entreesPompageDuLead(lead([entree('pompage_heures_jour', 8)]))
  const heures = (o) => Object.keys(o || {}).filter((k) => /heure/i.test(k))
  assert.deepEqual(heures(res.ecran), [])
  assert.deepEqual(heures(res.eco), [])
  assert.deepEqual(heures(res.saisie), ['besoin.heures_actuelles_jour'])
  assert.equal(res.saisie['besoin.heures_actuelles_jour'], '8')
})

test('phases_supposees::test_tension_380_sans_phases_declarees_dit_la_supposition_et_le_champ', () => {
  // Rejeu 20, lead 3976 : 380 V sur la plaque, aucune phase déclarée ⇒ « Triphasé »
  // n'est pas une déclaration : la phrase le dit, avec le champ de la fiche.
  const res = entreesPompageDuLead(lead([entree('pompe_actuelle_tension_v', 380)]))
  assert.equal(res.saisie['plaque.phases'], 'tri')
  const dit = res.provenances.filter((p) => p.colonne === 'pompe_actuelle_phases')
  assert.equal(dit.length, 1)
  assert.equal(dit[0].phrase,
    'Raccordement supposé triphasé (pompe en 380 V) : indiquez les phases du compteur sur la fiche du lead.')
  const mono = entreesPompageDuLead(lead([entree('pompe_actuelle_tension_v', 230)]))
  assert.match(mono.provenances.find((p) => p.colonne === 'pompe_actuelle_phases').phrase,
    /supposé monophasé \(pompe en 230 V\)/)
})

test('phases_supposees::test_phases_declarees_rien_de_dit', () => {
  const dit = (res) => res.provenances.filter((p) => p.phrase)
  // Phases relevées sur la plaque : déclarées.
  assert.equal(dit(entreesPompageDuLead(lead([
    entree('pompe_actuelle_tension_v', 380), entree('pompe_actuelle_phases', 3)]))).length, 0)
  // Raccordement ou « Électricité au forage » déclarés sur la fiche : déclarées.
  const avecFiche = (extra) => entreesPompageDuLead({
    ...lead([entree('pompe_actuelle_tension_v', 380)]), ...extra })
  assert.equal(dit(avecFiche({ raccordement: 'triphase' })).length, 0)
  assert.equal(dit(avecFiche({ electricite_sur_place: 'triphase' })).length, 0)
  // Tension ambiguë : rien n'est supposé, rien n'est dit.
  assert.equal(dit(entreesPompageDuLead(lead([entree('pompe_actuelle_tension_v', 300)]))).length, 0)
})

test('atelier::test_le_dimensionnement_de_l_atelier_prime_sur_la_fiche', () => {
  const fiche = { id: 12, ...lead([
    { colonne: 'pompe_debit_m3h', valeur: 30, provenance: 'client' },
    { colonne: 'pompe_hmt_m', valeur: 80, provenance: 'client' },
  ]) }
  const contexte = {
    calepinage: { id: 3, lead: 12 },
    pompage_saisie: { debit_souhaite_m3h: 28, hmt_saisie: 80, heures_pompage: 6, alim: 'tri' },
    geometrie: { roof_layout: { zones: [], poseSurfaces: [{ kind: 'ground', engine: { modules: 10 }, moduleWc: 700 }] } },
  }
  const res = entreesPompageDuLead(leadAvecAtelier(fiche, contexte))
  assert.equal(res.ecran.pompeDebit, '28')
  assert.equal(res.ecran.pompeHmt, '80')
  const phrases = res.provenances.map((p) => p.phrase).filter(Boolean).join(' | ')
  assert.match(phrases, /28 — saisi dans l’atelier/)
  assert.match(phrases, /Panneaux dessinés dans l’atelier : 10/) // un champ au sol suffit
  assert.match(phrases, /6 h par jour/)
  // P99-12 : le compte dessiné part à l'étude, qui compose le devis dessus.
  const corps = construireCorpsPompage(etatPompageEcran(
    poserSaisie({ ...POMPAGE_SAISIE_VIDE, mode_pompe: 'neuve' }, 'besoin.volume_m3_jour', '60'),
    { ...res.ecran, ...siteDuLead('Agadir', leadAvecAtelier(fiche, contexte)) }))
  assert.equal(corps.champ.nb_panneaux_pose, 10)
  assert.equal(siteDuLead('Agadir', fiche).panneauxPose, null)
  // Rien de dessiné ni de calculé : l'écran le dit ; la fiche du lead reste.
  const nu = entreesPompageDuLead(leadAvecAtelier(fiche, { calepinage: { id: 3, lead: 12 } }))
  assert.equal(nu.ecran.pompeDebit, '30')
  assert.match(nu.provenances.map((p) => p.phrase).join(' '), /Aucun panneau dessiné.*Aucun pompage calculé/)
  // Le calepinage d'un autre lead ne change rien.
  assert.equal(leadAvecAtelier(fiche, { ...contexte, calepinage: { id: 3, lead: 99 } }), fiche)
})
