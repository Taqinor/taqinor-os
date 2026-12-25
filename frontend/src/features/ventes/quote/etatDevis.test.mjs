// QJR658 — l'aller-retour Édition complète EXÉCUTÉ : pour un devis par marché,
// `etatVersEcritures(devisVersEtat(devis))` reproduit exactement les lignes
// stockées, chaque clé d'ENTRÉE d'`etude_params`, le prix cible et
// l'échéancier. Remplace `DevisGeneratorRoundTripEtude.test.mjs` (regex sur la
// source), qui avait laissé passer recommended_choice / recommended_option.
// Exécuté en CI : node --test src/features/ventes/quote/etatDevis.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { choixDeEtat, devisVersEtat, etatVersEcritures, facturesHiverEte, entreesDeEtat, etudeDeCreation, serieMixte, erreursBloquantes, consommationImposeeDeEtat } from './etatDevis.js'
import { consoAnnuelleDepuisFactures } from '../calc/tarifs.js'
import { documentContrat } from '../../../test/fixtures/contractSamples.js'

const ICI = dirname(fileURLToPath(import.meta.url))
// Les clés DÉCLARÉES au schéma serveur (`domain/etude_schema.py`) : toute clé
// que l'écran écrit doit y figurer, sinon la fusion la refuse en 400.
const SCHEMA_PY = readFileSync(join(ICI, '..', '..', '..', '..', '..',
  'backend', 'django_core', 'apps', 'ventes', 'domain', 'etude_schema.py'), 'utf8')
const CLES_SCHEMA = new Set(
  [...SCHEMA_PY.matchAll(/^ {4}'([a-z0-9_]+)': _cle\(/gm)].map(m => m[1]))

const ligne = (id, produit, designation, quantite, pu, taux, extra = {}) => ({
  id, produit, designation, quantite, prix_unitaire: pu, taux_tva: taux,
  remise: '0.00', ordre: id, type_ligne: 'produit', optionnelle: false,
  variante: '', prix_manuel: false, quantite_manuelle: false,
  groupe_index: null, groupe_label: '', role_devis: '', ...extra,
})

const FACTURES = [900, 850, 800, 700, 650, 900, 1200, 1300, 1000, 750, 700, 850]
const ECHEANCIER = [
  { libelle: 'Acompte', type: 'acompte', unite: 'montant', pct_or_montant: 20000 },
  { libelle: 'Livraison du matériel', type: 'materiel', unite: 'pct', pct_or_montant: 60 },
  { libelle: 'Solde', type: 'solde', unite: 'pct', pct_or_montant: 10 },
]

const base = (id, mode, etude, lignes, extra = {}) => ({
  id, reference: `DEV-202609-0${id}`, statut: 'envoye', lead: 77, client: 9,
  mode_installation: mode, taux_tva: '20.00', remise_globale: '5.00',
  date_validite: '2026-10-30', note: 'Pose sous quinze jours.',
  prix_cible_kwc: null, echeancier: [], etude_params: etude, lignes, ...extra,
})

// CIQ126 — les ENTRÉES C&I v2 complètes (forme normalisée du corps).
const entreesCi = (mode, { tension, puissance_souscrite_kva = null, consommation, rythme = {}, contraintes = {} }) => ({
  mode,
  site: { ville: 'Casablanca', lat: null, lon: null },
  tension, phases: 'tri', puissance_souscrite_kva, consommation,
  rythme: {
    jours_ouverts: [true, true, true, true, true, true, false],
    plages: { ouvre: [[7, 19]] }, equipes: null, debut_equipe_h: null,
    fermetures: [{ du: '2026-08-01', au: '2026-08-15', motif: 'congés' }],
    ramadan: null, talon: { kw: 8, part_pct: null, inconnu: false },
    categorie_commerciale: null, reponses_categorie: null, ...rythme,
  },
  courbe_mesuree: null,
  toit: {
    type_pose: 'bac_acier', surface_utile_m2: 800, surface_type: 'declaree', pente_deg: null,
    azimut_deg: null, couverture: 'tôle', charge_admissible_kg_m2: null, charge_admissible_source: null,
  },
  contraintes: {
    revente_choisie: false, nb_points_raccordement: null, longueur_dc_m: null,
    longueur_ac_m: null, besoin_cellule_mt: null, mise_a_la_terre_necessaire: null, ...contraintes,
  },
  options: { batterie_souhaitee: null, om: null },
  taille_explicite_kwc: null,
})

const FIXTURES = {
  'résidentiel « Les deux », reco « Sans batterie »': base(1, 'residentiel', {
    scenario: 'Les deux (Sans + Avec)',
    recommended_option: 'Sans batterie',
    factures_mensuelles_reelles: FACTURES,
    conso_annuelle: consoAnnuelleDepuisFactures(FACTURES, 'onee'),
    distributeur: 'onee',
  }, [
    ligne(1, 12, 'Panneau Canadien Solar 550W', '10.00', '1090.91', '10.00'),
    ligne(2, 13, 'Onduleur réseau Huawei 5kW', '1.00', '12500.00', '20.00', { variante: 'sans' }),
    ligne(3, 14, 'Onduleur hybride Deye 5kW', '1.00', '14166.67', '20.00', { variante: 'avec' }),
    ligne(4, 15, 'Batterie Dyness 5 kWh', '1.00', '15000.00', '20.00', { variante: 'avec', prix_manuel: true }),
    { id: 5, ordre: 5, type_ligne: 'note', designation: 'Accès toiture par l’échelle', produit: null },
  ], { prix_cible_kwc: '6500.00', echeancier: ECHEANCIER }),

  // CIQ126 — C&I : les ENTRÉES v2 seules (contrat `etude_ci_preview.json`,
  // `cles_etude_params_ci_v2.entrees`) ; plus aucune clé écran v1.
  'industriel MT': base(2, 'industriel', {
    scenario: 'Sans batterie',
    recommended_option: 'Sans batterie',
    ...entreesCi('industriel', {
      tension: 'mt', puissance_souscrite_kva: 250,
      consommation: { kwh_mensuels: null, kwh_annuel: 120000, factures_mad: [], registres_mt: null },
      contraintes: { revente_choisie: true },
    }),
  }, [
    ligne(1, 21, 'Panneau Jinko 580W', '60.00', '1000.00', '10.00'),
    ligne(2, 22, 'Onduleur réseau Huawei 30kW Triphasé', '1.00', '45000.00', '20.00', { quantite_manuelle: true }),
  ]),

  'commercial hôtel': base(3, 'commercial', {
    scenario: 'Sans batterie',
    categorie_commerciale: 'hotel',
    // CIQ129 — les réponses vivent dans `rythme.reponses_categorie` seulement.
    ...entreesCi('commercial', {
      tension: 'bt',
      consommation: { kwh_mensuels: [7000, 7100, 7200, 7300, 7400, 7500, 7600, 7700, 7800, 7900, 8000, 8100],
        kwh_annuel: null, factures_mad: [], registres_mt: null },
      rythme: { categorie_commerciale: 'hotel', reponses_categorie: { chambres: 40, occupation_pct: 70, piscine: true } },
    }),
  }, [
    ligne(1, 31, 'Panneau Jinko 580W', '40.00', '1000.00', '10.00', { remise: '5.00' }),
    ligne(2, 32, 'Onduleur réseau Huawei 20kW Triphasé', '1.00', '30000.00', '20.00'),
  ]),

  'agricole, pompe à courbe': base(4, 'agricole', {
    scenario: 'Sans batterie',
    // AGR130 — ENTRÉES v2 seules (forme du corps de l'aperçu, contrat
    // `etude_pompage_preview.json`) : jamais une dérivée (pompe_cv, m3_jour…).
    mode_pompe: 'neuve',
    plaque: null,
    besoin: {
      mode: 'volume_declare', volume_m3_jour: 135, debit_souhaite_m3h: 12,
      mois_pointe: 7, debit_actuel_m3h: null, heures_actuelles_jour: null,
      cultures: [{ crop: 'agrumes', surface_ha: 3, irrigation: 'goutte' }],
      region: 'souss-massa',
    },
    source: {
      debit_exploitation_m3h: 36, debit_exploitation_origine: 'foreur',
      debit_exploitation_date: '2026-09-15', debit_autorise_m3h: null,
      volume_annuel_autorise_m3: null, compteur: true, niveau_dynamique_m: null,
      diametre_tubage_mm: 150, profondeur_calage_m: 60, volume_reservoir_m3: null,
      niveau_statique_m: 40, rabattement_m: 8, profondeur_forage_m: 45,
    },
    hmt_entrees: {
      saisie_m: null, denivele_m: 4,
      conduite: { c_hazen_williams: null, materiau: 'pehd', diametre_interieur_mm: 100, longueur_m: 350 },
      pertes_singulieres_m: 0.8, pression_service_bar: 1,
    },
    type_pompe: 'immergee',
    alim: 'tri',
    localisation: { ville: 'Taroudant', lat: 30.47, lon: -8.88 },
    distance_champ_m: 30,
    options_cochees: ['afficheur_variateur', 'protection_dc'],
    taille: 'superieure',
    // AGR212 — l'énergie DÉCLARÉE vit dans saisies_economie_pompage.
    saisies_economie_pompage: {
      energie_actuelle: { valeur: 'diesel', provenance: { origine: 'saisie', detail: null, date: '2026-09-12' } },
      consommation: { quantite: 30, unite: 'litre', periode: 'semaine', jours_irrigation_par_semaine: null, saisi_le: '2026-09-12' },
      depense_unitaire_payee: { valeur: 11.5, saisi_le: '2026-09-12' },
      facture_reseau: null,
      mois_irrigation: { mois: [5, 6, 7], provenance: { origine: 'calculee', detail: 'calendrier_culture', date: '2026-09-12' } },
      entretien_paye_mad_an: null,
      coherence_confirmee: false,
      taux_actualisation: null,
      pret: null,
    },
  }, [
    ligne(1, 41, 'Pompe OSP 30-8 5.5kW', '1.00', '18000.00', '20.00'),
    ligne(2, 42, 'Panneau Jinko 580W', '14.00', '1000.00', '10.00'),
    ligne(3, 43, 'Variateur VEICHI SI23 7.5kW', '1.00', '9000.00', '20.00'),
  ]),

  'villas (groupes) + ×N': base(5, 'residentiel', {
    scenario: 'Sans batterie',
    recommended_option: 'Sans batterie',
    nombre_proprietes: 3,
  }, [
    ligne(1, 51, 'Panneau Canadien Solar 550W', '8.00', '1090.91', '10.00', { groupe_index: 1, groupe_label: 'Villa A' }),
    ligne(2, 52, 'Onduleur réseau Huawei 5kW', '1.00', '12500.00', '20.00', { groupe_index: 2, groupe_label: 'Villa B' }),
    ligne(3, 53, 'Coffret AC', '1.00', '900.00', '20.00', { groupe_index: 0 }),
  ]),
}

// Normalisation de forme (pas de valeur) : '8.00' et '8' disent la même chose.
const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v))
const projeterLigne = (l) => (l.type_ligne && l.type_ligne !== 'produit'
  ? { type_ligne: l.type_ligne, designation: l.designation }
  : {
      produit: num(l.produit), designation: l.designation, quantite: num(l.quantite),
      prix_unitaire: num(l.prix_unitaire), remise: num(l.remise), taux_tva: num(l.taux_tva),
      optionnelle: !!l.optionnelle, variante: l.variante || '',
      prix_manuel: !!l.prix_manuel, quantite_manuelle: !!l.quantite_manuelle,
      role_devis: l.role_devis || '',
    })

for (const [nom, devis] of Object.entries(FIXTURES)) {
  test(`aller-retour exact — ${nom}`, () => {
    const etat = devisVersEtat(devis)
    const { lignes, entete, etude } = etatVersEcritures(etat)

    // Les lignes stockées, dans leur ordre.
    assert.deepEqual(lignes.map(projeterLigne), devis.lignes.map(projeterLigne))
    // Les groupes villa reviennent quand le devis en porte.
    if (devis.lignes.some(l => l.groupe_index != null)) {
      assert.equal(etat.multiMode, 'villas')
      assert.deepEqual(lignes.map(l => l.groupe_index ?? null),
        devis.lignes.map(l => l.groupe_index ?? null))
    }

    // Chaque clé d'ENTRÉE d'etude_params.
    for (const [cle, valeur] of Object.entries(devis.etude_params)) {
      if (cle === 'nombre_proprietes' && etat.multiMode === 'villas') continue
      assert.deepEqual(etude?.[cle], valeur, `etude_params.${cle}`)
    }

    // En-tête : prix cible, échéancier, remise, note, date.
    assert.equal(num(entete.prix_cible_kwc), num(devis.prix_cible_kwc))
    assert.equal(num(entete.remise_globale), num(devis.remise_globale))
    assert.equal(entete.note, devis.note)
    assert.equal(entete.date_validite, devis.date_validite)
    assert.equal(entete.mode_installation, devis.mode_installation)
    assert.equal('statut' in entete, false, 'jamais de statut dans l’en-tête')
    if (devis.echeancier.length) assert.deepEqual(entete.echeancier, devis.echeancier)
    else assert.equal('echeancier' in entete, false)
  })
}

test('l’option recommandée stockée revient telle quelle (jamais « Auto »)', () => {
  const etat = devisVersEtat(FIXTURES['résidentiel « Les deux », reco « Sans batterie »'])
  assert.equal(etat.recommendedChoice, 'Sans batterie')
  assert.equal(etat.scenario, 'Les deux (Sans + Avec)')
  assert.equal(etat.reouverture.panelW, '550')
})

test('MAJEUR1e — une recommandation rangée par le serveur se rouvre sur « Auto » et repart sans valeur ; un choix reste', () => {
  const etude = (extra) => ({ scenario: 'Les deux (Sans + Avec)', ...extra })
  const relu = (extra) => devisVersEtat(base(9, 'residentiel', etude(extra), []))
  const suivie = relu({ recommended_option: 'Sans batterie', recommended_option_auto: true })
  assert.equal(suivie.recommendedChoice, 'Auto')
  assert.equal(choixDeEtat(suivie, { recommended: 'Sans batterie' }).recommended_option, null)
  const choisie = relu({ recommended_option: 'Sans batterie' })
  assert.equal(choixDeEtat(choisie, { recommended: 'Sans batterie' }).recommended_option, 'Sans batterie')
  // Un devis parti : jamais effacée ; ramenée d'un choix à « Auto », la valeur affichée part comme avant.
  const parti = (option_choisie) => choixDeEtat(suivie, { recommended: 'Sans batterie',
    devisServi: { statut: 'envoye', option_choisie } })
  assert.equal('recommended_option' in parti(false), false)
  assert.equal(parti(true).recommended_option, 'Sans batterie')
})

test('la clé legacy recommended_choice est relue en repli', () => {
  const devis = base(9, 'residentiel', { recommended_choice: 'Avec batterie' }, [])
  assert.equal(devisVersEtat(devis).recommendedChoice, 'Avec batterie')
})

test('CIQ126 — un devis C&I v1 rouvert : aucune clé v1 relue ni réécrite', () => {
  const devis = base(11, 'industriel', {
    scenario: 'Sans batterie', part_diurne_pct: 65, injection_dh_an: 1200,
    tension_raccordement: 'mt', repartition_mt: { pointe: 20, pleines: 50, creuses: 30 },
    taux_autoconso: 80, payback: 4.2, etude_kwc_base: 30,
  }, [])
  const etat = devisVersEtat(devis)
  for (const k of ['partDiurne', 'injectionEnabled', 'repartitionMt', 'tension']) {
    assert.equal(etat[k], undefined, k)
  }
  const { etude } = etatVersEcritures(etat)
  for (const k of ['part_diurne_pct', 'injection_dh_an', 'tension_raccordement', 'repartition_mt',
    'taux_autoconso', 'payback', 'etude_kwc_base', 'injection_kwh_an', 'taux_couverture']) {
    assert.equal(k in etude, false, k)
  }
})

test('devisVersEtat marque `compose` les lignes produit relues sans verrou ni option', () => {
  const devis = base(10, 'residentiel', {}, [
    ligne(1, 5, 'Panneau', '10', '1000', '20'),
    ligne(2, 6, 'Onduleur', '1', '7500', '20', { prix_manuel: true }),
    ligne(3, 7, 'Borne', '1', '5000', '20', { optionnelle: true }),
  ])
  const { lignes } = devisVersEtat(devis)
  assert.deepEqual(lignes.map(l => l.compose), [true, false, false])
})

test('toute clé écrite par l’écran est DÉCLARÉE au schéma serveur', () => {
  assert.ok(CLES_SCHEMA.size >= 50, `schéma trop petit : ${CLES_SCHEMA.size}`)
  for (const devis of Object.values(FIXTURES)) {
    const { etude } = etatVersEcritures(devisVersEtat(devis), {
      etude: { conso_annuelle: 1, taux_autoconso: 1, taux_couverture: 1,
        payback: 1, injection_kwh_an: 1, injection_dh_an: 1, kwc: 1 },
    })
    for (const cle of Object.keys(etude || {})) {
      assert.ok(CLES_SCHEMA.has(cle), `clé « ${cle} » écrite mais absente du schéma`)
    }
  }
})

// ── AGR218 — enregistrer → rouvrir → enregistrer sans toucher : identique ──
test('AGR218 — ligne à 0 % + base légale + attestation : aller-retour exact et stable', () => {
  const corps = documentContrat('ventes', 'devis_replace_lines_entete').corps_agricole
  const devis = base(6, 'agricole', { ...corps.etude_params },
    corps.lignes.map((l, i) => ({ id: i + 1, ...l })))
  const premier = etatVersEcritures(devisVersEtat(devis))
  assert.deepEqual(premier.lignes.map(l => l.tva_base_legale),
    corps.lignes.map(l => l.tva_base_legale))
  assert.deepEqual(premier.etude.attestation_usage_agricole,
    corps.etude_params.attestation_usage_agricole)
  // Rouvrir ce qui vient d'être enregistré, ré-enregistrer sans toucher.
  const relu = {
    ...devis, etude_params: premier.etude,
    lignes: premier.lignes.map((l, i) => ({ id: i + 1, ...l })),
  }
  const second = etatVersEcritures(devisVersEtat(relu))
  assert.deepEqual(second.lignes, premier.lignes)
  assert.deepEqual(second.etude, premier.etude)
})

// ── AGR130 — rien de dérivé ne part du navigateur ; mode « existante » ────
const DERIVEES = ['pompe_cv', 'pompe_kw', 'hmt_m', 'debit_hmt_m3h', 'm3_jour',
  'champ_kwc', 'heures_pompage', 'production', 'kit', 'conception', 'champ',
  'besoin_mensuel', 'alertes_pompage', 'provenance_pompage', 'pvgis_fige']

test('AGR130 — un devis agricole relu avec des dérivées serveur : aucune ne repart', () => {
  const devis = { ...FIXTURES['agricole, pompe à courbe'] }
  devis.etude_params = {
    ...devis.etude_params,
    pompe_cv: 10, pompe_kw: 7.5, hmt_m: 61.2, debit_hmt_m3h: 14, m3_jour: 98,
    champ_kwc: 9.94, heures_pompage: 7, production: { m3_jour_mois: [1] },
    kit: { inclus: [], options: [] }, conception: {}, champ: {},
    besoin_mensuel: [], alertes_pompage: [], provenance_pompage: {}, pvgis_fige: {},
  }
  const { etude } = etatVersEcritures(devisVersEtat(devis))
  for (const cle of DERIVEES) assert.equal(cle in etude, false, cle)
  assert.deepEqual(etude.besoin, FIXTURES['agricole, pompe à courbe'].etude_params.besoin)
})

test('AGR130 — pompe existante : plaque, HMT saisie, taille ; enregistrer → rouvrir → enregistrer', () => {
  const devis = base(7, 'agricole', {
    mode_pompe: 'existante',
    plaque: { kw: 5.5, tension_v: 380, phases: 'tri', cv: 7.5, courant_a: null },
    besoin: {
      mode: 'pompe_actuelle', volume_m3_jour: null, debit_souhaite_m3h: null,
      mois_pointe: null, debit_actuel_m3h: 10, heures_actuelles_jour: 6,
      cultures: [], region: null,
    },
    source: {
      debit_exploitation_m3h: null, debit_exploitation_origine: null,
      debit_exploitation_date: null, debit_autorise_m3h: null,
      volume_annuel_autorise_m3: null, compteur: false, niveau_dynamique_m: 50,
      diametre_tubage_mm: null, profondeur_calage_m: null, volume_reservoir_m3: null,
      niveau_statique_m: null, rabattement_m: null, profondeur_forage_m: null,
    },
    hmt_entrees: { saisie_m: 60, denivele_m: null, conduite: null,
      pertes_singulieres_m: null, pression_service_bar: null },
    type_pompe: 'immergee', alim: 'tri',
    localisation: { ville: null, lat: null, lon: null },
    distance_champ_m: null, options_cochees: [], taille: 'recommandee',
  }, [ligne(1, 41, 'Variateur VEICHI SI23 4kW', '1.00', '9000.00', '20.00')])
  const premier = etatVersEcritures(devisVersEtat(devis))
  assert.deepEqual(premier.etude.plaque, devis.etude_params.plaque)
  for (const [cle, valeur] of Object.entries(devis.etude_params)) {
    assert.deepEqual(premier.etude[cle], valeur, cle)
  }
  const relu = { ...devis, etude_params: premier.etude,
    lignes: premier.lignes.map((l, i) => ({ id: i + 1, ...l })) }
  const second = etatVersEcritures(devisVersEtat(relu))
  assert.deepEqual(second.etude, premier.etude)
  assert.deepEqual(second.lignes, premier.lignes)
})

// AGNR34 (D-AGNR-1 option (a)) — deux factures relues : hiver / été reposés,
// grille en marches « estimé », et la même clé `factures_hiver_ete` repart
// (jamais une série dérivée sous `factures_mensuelles_reelles`).
test('AGNR34 — factures_hiver_ete : aller-retour sans série fabriquée', () => {
  const corps = documentContrat('ventes', 'factures_client')
  const deux = corps.corps_deux_factures.factures_hiver_ete
  assert.deepEqual(facturesHiverEte('500', '1200'), deux)
  assert.deepEqual(facturesHiverEte('500', ''), corps.corps_deux_factures_identiques.factures_hiver_ete)
  assert.equal(facturesHiverEte('', '1200'), null)
  const etat = devisVersEtat({ id: 1, mode_installation: 'residentiel', lignes: [],
    etude_params: { factures_hiver_ete: deux } })
  assert.equal(etat.fHiver, '500')
  assert.equal(etat.fEte, '1200')
  assert.deepEqual(etat.moisEstimes, [500, 500, 500, 500, 1200, 1200, 1200, 1200, 1200, 1200, 500, 500])
  const entrees = entreesDeEtat(etat)
  assert.deepEqual(entrees.factures_hiver_ete, deux)
  assert.equal('factures_mensuelles_reelles' in entrees, false)
  assert.equal('conso_annuelle' in entrees, false)
})

// ERR-AGNR-CI-ETUDE-AJOUTEE-AU-REENREGISTREMENT — la CRÉATION atomique d'un
// devis C&I porte déjà les entrées de son étude (le serveur calcule alors
// `etude_ci` / `production_figee` dès la création) ; les autres marchés
// gardent les seuls choix d'écran.
test('ERR-AGNR-CI-ETUDE — création C&I : choix + entrées de l’étude dans le corps atomique', () => {
  const choix = { scenario: 'Sans batterie', recommended_option: 'Sans batterie', nombre_proprietes: null }
  const etat = devisVersEtat(FIXTURES['industriel MT'])
  const { etude } = etatVersEcritures(etat)
  const corps = etudeDeCreation('industriel', choix, etude)
  for (const cle of ['mode', 'site', 'tension', 'consommation', 'rythme']) {
    assert.deepEqual(corps[cle], etude[cle], cle)
  }
  assert.equal(corps.scenario, 'Sans batterie')
  for (const cle of Object.keys(corps)) assert.ok(CLES_SCHEMA.has(cle), `${cle} hors schéma`)
  assert.deepEqual(etudeDeCreation('commercial', choix, { mode: 'commercial' }), { ...choix, mode: 'commercial' })
  assert.deepEqual(etudeDeCreation('residentiel', choix, { distributeur: 'onee' }), choix)
  assert.deepEqual(etudeDeCreation('agricole', choix, { mode_pompe: 'neuve' }), choix)
  assert.deepEqual(etudeDeCreation('industriel', choix, null), choix)
})
// AGNR55 — la conso annuelle stockée se relit EXACTE (kWh/mois au centième).
test('conso_stockee_relue_exacte', () => {
  for (const conso of [1282, 10057, 1284]) {
    const etat = devisVersEtat({ id: 1, mode_installation: 'residentiel', lignes: [],
      etude_params: { conso_annuelle: conso, distributeur: 'onee' } }, { bareme: null })
    assert.equal(Math.round(parseFloat(etat.realBillKwh) * 12), conso)
  }
  const etat = devisVersEtat({ id: 1, mode_installation: 'residentiel', lignes: [],
    etude_params: { conso_annuelle: 1282, distributeur: 'onee' } }, { bareme: null })
  assert.equal(etat.realBillKwh, '106.83')
})

// AGNR57 — l'étude ENVOYÉE sort de `entreesDeEtat` (état d'écran du hook),
// plus d'un second constructeur local.
test('etude_envoyee_par_entreesDeEtat', () => {
  const ecran = (extra) => ({
    mode: 'residentiel', lignes: [], distributeur: 'onee', distributeurChoisi: false,
    monthly: Array(12).fill(0), provenanceMois: Array(12).fill('exemple'),
    facturesSaisies: false, fHiver: '', fEte: '', realBillSaisi: false, realBillMode: 'kwh',
    consoAnnuelleReelle: null, consoStockee: null, bareme: null, ...extra,
  })
  const tapes = [300, 300, 280, 260, 250, 400, 500, 500, 400, 300, 280, 300]
  const cas = [
    ['12 mois tapés', ecran({ monthly: tapes, provenanceMois: Array(12).fill('tapee'), facturesSaisies: true }),
      { factures_mensuelles_reelles: tapes,
        conso_annuelle: consoAnnuelleDepuisFactures(tapes, 'onee'), distributeur: 'onee' }],
    ['hiver / été', ecran({ facturesSaisies: true, fHiver: '500', fEte: '1200' }),
      { factures_hiver_ete: { hiver_mad: 500, ete_mad: 1200, ete_differente: true } }],
    ['conso stockée saisie', ecran({ consoStockee: { valeur: 1282, descendDesFactures: false, factures: null } }),
      { conso_annuelle: 1282 }],
    ['facture réelle MAD', ecran({ realBillSaisi: true, realBillMode: 'mad', consoAnnuelleReelle: 1282 }),
      { conso_annuelle: 1282, distributeur: 'onee' }],
  ]
  for (const [nom, etat, attendu] of cas) {
    assert.deepEqual(entreesDeEtat(etat), attendu, nom)
    // le corps envoyé (`etude`) = les choix + exactement ces entrées
    assert.deepEqual(etatVersEcritures(etat, { recommended: null }).etude,
      { nombre_proprietes: null, ...attendu }, nom)
  }
  // aucune seconde construction dans le hook
  const hook = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'hooks/usePersistanceDevis.js'), 'utf-8')
  assert.equal(/const entreesReellesEcran\b/.test(hook), false)
})

// E7d / B2 (revue lot 4) — la consommation IMPOSÉE à l'aperçu du moteur sort du
// MÊME sélecteur que l'enregistrement (`entreesDeEtat`) : pour chaque cas, son
// `kwh_annuel` égale la `conso_annuelle` enregistrée ; rien de tapé ⇒ rien.
test('consommation_imposee_de_l_apercu_egale_celle_enregistree', () => {
  const ecran = (extra) => ({
    mode: 'residentiel', lignes: [], distributeur: 'onee', distributeurChoisi: false,
    monthly: Array(12).fill(0), provenanceMois: Array(12).fill('exemple'),
    facturesSaisies: false, fHiver: '', fEte: '', realBillSaisi: false, realBillMode: 'mad',
    consoAnnuelleReelle: null, consoStockee: null, bareme: null, ...extra,
  })
  const cas = [
    ['12 × 800 MAD', ecran({ monthly: Array(12).fill(800), provenanceMois: Array(12).fill('tapee'),
      facturesSaisies: true }), 'factures'],
    ['facture réelle MAD', ecran({ realBillSaisi: true, realBillMode: 'mad',
      consoAnnuelleReelle: consoAnnuelleDepuisFactures(Array(12).fill(900), 'onee') }), 'facture_reelle'],
    ['kWh par mois', ecran({ realBillSaisi: true, realBillMode: 'kwh', consoAnnuelleReelle: 4800 }), 'saisie'],
    ['conso stockée saisie', ecran({ consoStockee: { valeur: 1282, descendDesFactures: false, factures: null } }),
      'saisie'],
  ]
  for (const [nom, etat, source] of cas) {
    const imposee = consommationImposeeDeEtat(etat)
    assert.deepEqual(imposee, { kwh_annuel: entreesDeEtat(etat).conso_annuelle, source }, nom)
  }
  assert.equal(consommationImposeeDeEtat(cas[0][1]).kwh_annuel, 5880)
  // Rien de tapé (valeurs d'exemple, ou facture réelle préremplie par le lead) : le
  // moteur lit les valeurs du lead, aucune consommation n'est imposée.
  assert.equal(consommationImposeeDeEtat(ecran({})), null)
  assert.equal(consommationImposeeDeEtat(ecran({ realBillMode: 'kwh', consoAnnuelleReelle: 3600 })), null)
})

test('serie_mixte_nommee', () => {
  // AGNR67 — hiver 500 / été 1 200 dérivés, puis Mars tapé (ou vidé) : la
  // série n'est ni dérivée ni tapée ; entreesDeEtat n'enverrait que hiver /
  // été (Mars perdu) : la règle exportée nomme le mois, validate bloque.
  const derivee = Array(12).fill('derivee')
  const marsTape = derivee.map((p, i) => (i === 2 ? 'tapee' : p))
  const marsVide = derivee.map((p, i) => (i === 2 ? 'exemple' : p))
  assert.deepEqual(serieMixte(marsTape), [{ mois: 'Mars', vide: false }])
  assert.deepEqual(serieMixte(marsVide), [{ mois: 'Mars', vide: true }])
  assert.deepEqual(serieMixte(derivee), [])
  assert.deepEqual(serieMixte(Array(12).fill('tapee')), [])
  assert.deepEqual(serieMixte(Array(12).fill('exemple')), [])
  const etat = { mode: 'residentiel', lignes: [], distributeur: 'onee', monthly: Array(12).fill(500),
    provenanceMois: marsTape, facturesSaisies: true, fHiver: '500', fEte: '1200', consoStockee: null }
  assert.equal(entreesDeEtat(etat).factures_mensuelles_reelles, undefined)
  const hook = readFileSync(join(ICI, 'hooks/usePersistanceDevis.js'), 'utf-8')
  assert.match(hook, /serieMixte\(provenanceMois\)/)
  assert.match(hook, /tapez les 12 mois ou effacez la correction/)
})

test('ete_sans_hiver_refuse', () => {
  // AGNR68 — été 1 200 seul : facturesHiverEte rend null (rien ne part) ;
  // validate le refuse au lieu d'une estimation montrée puis non envoyée.
  assert.equal(facturesHiverEte('', '1200'), null)
  assert.deepEqual(facturesHiverEte('500', '1200'),
    { hiver_mad: 500, ete_mad: 1200, ete_differente: true })
  const etat = { mode: 'residentiel', lignes: [], distributeur: 'onee', monthly: Array(12).fill(0),
    provenanceMois: Array(12).fill('derivee'), facturesSaisies: true, fHiver: '', fEte: '1200',
    consoStockee: null }
  assert.equal(entreesDeEtat(etat).factures_hiver_ete, undefined)
  const hook = readFileSync(join(ICI, 'hooks/usePersistanceDevis.js'), 'utf-8')
  assert.match(hook, /parseFloat\(fEte\) > 0 && !facturesHiverEte\(fHiver, fEte\)/)
  assert.match(hook, /Facture d\\'hiver manquante/)
})

test('erreurs_bloquantes_toutes_a_la_fois', () => {
  // AGNR76 — lignes ET factures en erreur : la carte les liste ensemble.
  assert.deepEqual(erreursBloquantes({}), [])
  assert.deepEqual(erreursBloquantes({ factures: 'F' }), ['F'])
  assert.deepEqual(
    erreursBloquantes({ factures: 'F', lines: 'L', client: 'C', submit: 'S', autre: 'X' }),
    ['S', 'L', 'C', 'F'])
  assert.deepEqual(erreursBloquantes({ lines: 'M', submit: 'M' }), ['M'])
  const carte = readFileSync(join(ICI, '../../../pages/ventes/generator/CarteCreation.jsx'), 'utf-8')
  assert.match(carte, /erreursBloquantes\(errors\)/)
})

test('T4-U2-004 — devis automatique : la catégorie rangée dans rythme est celle de l’édition complète', () => {
  // Le devis AUTOMATIQUE range la catégorie dans `rythme.categorie_commerciale` (entrées v2), jamais à plat : l'écran
  // d'édition disait « Non précisée » quand la tête du PDF disait « Boulangerie » (même lecture que
  // quote_engine/ci/categories.py : à plat, puis le rythme, puis l'étude résolue).
  const devis = base(41, 'commercial', {
    ...entreesCi('commercial', {
      tension: 'bt',
      consommation: { kwh_mensuels: Array(12).fill(3000), kwh_annuel: null, factures_mad: [], registres_mt: null },
      rythme: { categorie_commerciale: 'boulangerie', reponses_categorie: { fours: 2 } },
    }),
  }, [])
  assert.equal(devisVersEtat(devis).categorieCommerciale, 'boulangerie')
  const resolue = base(42, 'commercial', {
    etude_ci: { entrees_resolues: { categorie_commerciale: { valeur: 'supermarche', source: 'lead' } } },
  }, [])
  assert.equal(devisVersEtat(resolue).categorieCommerciale, 'supermarche')
})
