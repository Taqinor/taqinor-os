// CJ2b — fonctions pures de etudeHorairePreview.js (construction du corps de
// requête + aides d'affichage honnêtes). Run : node --test
// src/features/ventes/etudeHorairePreview.test.mjs
// Importe le module PUR (aucun import react/axios) : la chaîne du hook lit
// `import.meta.env` au chargement et ne s'importe pas hors de Vite.
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  construireCorpsPreview, etiquetteSource, lignesAffichables, batteriesDesLignes,
  verdictOptionAvec, phraseNonLivrable,
  libelleTranche, falaiseAffichable, glitchAnnuel, balayageStockageAffichable,
  estimationConsoAffichable, facturesRecaleesAffichables,
  donneesHorairesDeConception, serieEconomiesMensuelles, motivationAffichable,
} from './etudeHorairePreviewPur.js'
import { documentContrat } from '../../test/fixtures/contractSamples.js'
import { isBattery, texteClassement, appartientAuPanierAvec } from './calc/classification.js'

test('construireCorpsPreview : null hors résidentiel, même avec facture', () => {
  assert.equal(construireCorpsPreview({
    modeInstallation: 'industriel', fHiver: '1200',
  }), null)
})

test('construireCorpsPreview : null sans rien pour ancrer un calcul (ni facture, ni devis)', () => {
  assert.equal(construireCorpsPreview({
    modeInstallation: 'residentiel', editId: null, fHiver: '', kwp: 6,
  }), null)
  assert.equal(construireCorpsPreview({
    modeInstallation: 'residentiel', editId: '', fHiver: '0',
  }), null)
})

test('construireCorpsPreview : une facture hiver suffit à ancrer, dimensionner toujours demandé', () => {
  const corps = construireCorpsPreview({
    modeInstallation: 'residentiel', fHiver: '1200', kwp: 6,
  })
  assert.equal(corps.facture_hiver, 1200)
  assert.equal(corps.dimensionner, true)
  assert.equal(corps.kwc, 6)
  assert.equal('devis' in corps, false)
})

test('construireCorpsPreview : un devis existant (édition) suffit aussi, sans aucune facture tapée', () => {
  const corps = construireCorpsPreview({
    modeInstallation: 'residentiel', editId: 42,
  })
  assert.equal(corps.devis, 42)
  assert.equal('facture_hiver' in corps, false)
})

test('construireCorpsPreview : un lead seul (sans devis, sans facture) suffit à ancrer', () => {
  const corps = construireCorpsPreview({
    modeInstallation: 'residentiel', leadId: 17,
  })
  assert.equal(corps.lead, 17)
  assert.equal('facture_hiver' in corps, false)
  assert.equal('devis' in corps, false)
})

test('construireCorpsPreview : un devis existant PRIME sur le lead (même chaîne que le serveur)', () => {
  const corps = construireCorpsPreview({
    modeInstallation: 'residentiel', editId: 42, leadId: 17,
  })
  assert.equal(corps.devis, 42)
  assert.equal('lead' in corps, false)
})

test('construireCorpsPreview : leadId vide/nul n\'ancre rien tout seul', () => {
  assert.equal(construireCorpsPreview({
    modeInstallation: 'residentiel', leadId: '', fHiver: '0',
  }), null)
  assert.equal(construireCorpsPreview({
    modeInstallation: 'residentiel', leadId: null, fHiver: '0',
  }), null)
})

test('construireCorpsPreview : facture été distincte transmise seulement si réellement différente', () => {
  const avecEte = construireCorpsPreview({
    modeInstallation: 'residentiel', fHiver: '1200', fEte: '1600', eteDifferente: true,
  })
  assert.equal(avecEte.facture_ete, 1600)
  assert.equal(avecEte.ete_differente, true)

  const sansEte = construireCorpsPreview({
    modeInstallation: 'residentiel', fHiver: '1200', fEte: '', eteDifferente: false,
  })
  assert.equal('facture_ete' in sansEte, false)
  assert.equal('ete_differente' in sansEte, false)
})

test('construireCorpsPreview : batterie/ville/raccordement omis quand absents, jamais une valeur fabriquée', () => {
  const corps = construireCorpsPreview({ modeInstallation: 'residentiel', fHiver: '1200' })
  assert.equal('batterie_kwh' in corps, false)
  assert.equal('ville' in corps, false)
  assert.equal('raccordement' in corps, false)
  assert.equal('occupation' in corps, false)
  assert.equal('equipements' in corps, false)

  const complet = construireCorpsPreview({
    modeInstallation: 'residentiel', fHiver: '1200', ville: 'Casablanca',
    raccordement: 'monophase', batterieKwh: 10, occupation: 'presence_jour',
    equipements: { clim: true },
  })
  assert.equal(complet.ville, 'Casablanca')
  assert.equal(complet.raccordement, 'monophase')
  assert.equal(complet.batterie_kwh, 10)
  assert.equal(complet.occupation, 'presence_jour')
  assert.deepEqual(complet.equipements, { clim: true })
})

test('etiquetteSource : facture_hiver est une ESTIMATION (une facture répétée sur 12 mois)', () => {
  const { estimation, libelle } = etiquetteSource('facture_hiver')
  assert.equal(estimation, true)
  assert.match(libelle, /[Ee]stimation/)
})

test('etiquetteSource : facture_hiver_ete est aussi une estimation (deux factures répétées)', () => {
  assert.equal(etiquetteSource('facture_hiver_ete').estimation, true)
})

test('etiquetteSource : factures_mensuelles_reelles n\'est PAS une estimation (vraie variation réelle)', () => {
  const { estimation, libelle } = etiquetteSource('factures_mensuelles_reelles')
  assert.equal(estimation, false)
  assert.doesNotMatch(libelle, /[Ee]stimation/)
})

test('etiquetteSource : kwh_mensuels_saisis n\'est pas une estimation', () => {
  assert.equal(etiquetteSource('kwh_mensuels_saisis').estimation, false)
})

test('etiquetteSource : source inconnue/absente ne casse jamais, libellé de repli FR', () => {
  assert.equal(typeof etiquetteSource('absente').libelle, 'string')
  assert.equal(typeof etiquetteSource(undefined).libelle, 'string')
})

const LIGNE_BATTERIE_INDISPONIBLE = {
  panneaux: 8, kwc: 5.68, batterie_disponible: false,
  economie_sans_mad: 8471.2, economie_avec_mad: null,
  cout_avec_ttc: null, payback_avec_annees: null,
  couverture_avec: null, taux_autoconso_avec: null,
  verdicts_bloquants_avec: ['Isc 18,6 A > 17,0 A — panneau 710 Wc incompatible avec cet onduleur hybride.'],
}

const LIGNE_BATTERIE_DISPONIBLE = {
  panneaux: 10, kwc: 7.1, batterie_disponible: true,
  economie_sans_mad: 9000, economie_avec_mad: 13000,
  cout_avec_ttc: 90000, payback_avec_annees: 6.9,
  couverture_avec: 0.8, taux_autoconso_avec: 0.65,
  verdicts_bloquants_avec: [],
}

test('lignesAffichables : batterie_disponible=false -> batterieVendable=false, raison FR, aucun chiffre _avec', () => {
  const [ligne] = lignesAffichables({ tableau: [LIGNE_BATTERIE_INDISPONIBLE] })
  assert.equal(ligne.batterieVendable, false)
  assert.match(ligne.raisonBatterie, /Isc/)
  assert.equal(ligne.economie_avec_mad, null)
  assert.equal(ligne.cout_avec_ttc, null)
  assert.equal(ligne.payback_avec_annees, null)
  assert.equal(ligne.couverture_avec, null)
  assert.equal(ligne.taux_autoconso_avec, null)
  // Le sans-batterie, lui, reste un vrai chiffre — jamais effacé par erreur.
  assert.equal(ligne.economie_sans_mad, 8471.2)
})

test('lignesAffichables : défense en profondeur — un chiffre _avec renvoyé malgré batterie_disponible=false est quand même effacé', () => {
  const pollué = { ...LIGNE_BATTERIE_INDISPONIBLE, economie_avec_mad: 999999 }
  const [ligne] = lignesAffichables({ tableau: [pollué] })
  assert.equal(ligne.economie_avec_mad, null)
})

test('lignesAffichables : batterie_disponible=true -> batterieVendable=true, raison vide, chiffres _avec préservés', () => {
  const [ligne] = lignesAffichables({ tableau: [LIGNE_BATTERIE_DISPONIBLE] })
  assert.equal(ligne.batterieVendable, true)
  assert.equal(ligne.raisonBatterie, '')
  assert.equal(ligne.economie_avec_mad, 13000)
  assert.equal(ligne.payback_avec_annees, 6.9)
})

test('lignesAffichables : dimensionnement absent/nul -> tableau vide, jamais une exception', () => {
  assert.deepEqual(lignesAffichables(null), [])
  assert.deepEqual(lignesAffichables(undefined), [])
  assert.deepEqual(lignesAffichables({}), [])
})

// ── CJ2b — le verdict batterie DE LA TAILLE CHIFFRÉE ────────────────────────
// Les cartes de comparaison en haut de l'écran chiffrent UNE taille : c'est le
// verdict de CETTE taille qu'elles doivent appliquer, pas celui du tableau en
// général. Sans cela, l'écran promet l'économie d'une installation que le
// catalogue ne peut pas livrer (trou réel exhumé par CJ2a).

// MAJEUR1 — la fiche du lead et l'écran de devis lisent `livrabilite` SERVI, par la même fonction.
test('verdictOptionAvec : non livrable, la raison servie en mots ; la même phrase pour les deux écrans', () => {
  const v = verdictOptionAvec({ livrabilite: { option: 'sans', avec: { livrable: false, verdicts_bloquants_avec: [],
    stockage_refuse: { capacite_kwh: 4.6, remplissage: { pire_mois: { mois: 12, ratio: 0.08 } } } } } })
  assert.equal(v.vendable, false)
  assert.equal(phraseNonLivrable(v), 'Option batterie non livrable pour cette taille : Batterie de ce devis : en '
    + 'décembre, le surplus solaire d’une journée ne remplirait la batterie de 4,6 kWh qu’à 8 %.')
})

test('verdictOptionAvec : les verdicts bloquants du serveur sont dits tels quels', () => {
  const v = verdictOptionAvec({ livrabilite: { avec: { livrable: false, verdicts_bloquants_avec: ['Isc trop haut.'],
    stockage_refuse: null } } })
  assert.equal(v.raison, 'Isc trop haut.')
})

test('verdictOptionAvec : livrable, aucune phrase ; null quand le moteur ne dit rien', () => {
  const v = verdictOptionAvec({ livrabilite: { option: 'avec', avec: { livrable: true } } })
  assert.deepEqual(v, { vendable: true, raison: '' })
  assert.equal(phraseNonLivrable(v), null)
  assert.equal(verdictOptionAvec({ livrabilite: null }), null)
  assert.equal(verdictOptionAvec(null), null)
  assert.equal(phraseNonLivrable(null), null)
})

// ── L-FRONT lot 4 — falaise / résiduel / remplissage / glitch / estimation ──

test('libelleTranche : renvoie le libellé, null quand la tranche est absente', () => {
  assert.equal(libelleTranche({ libelle: '310-510 kWh/mois', rang: 5 }), '310-510 kWh/mois')
  assert.equal(libelleTranche(null), null)
  assert.equal(libelleTranche(undefined), null)
  assert.equal(libelleTranche({}), null)
})

test('falaiseAffichable : null quand dimensionnement.falaise est absent (mode non résidentiel / Z2)', () => {
  assert.equal(falaiseAffichable(null), null)
  assert.equal(falaiseAffichable({}), null)
  assert.equal(falaiseAffichable({ falaise: null }), null)
})

test('falaiseAffichable : lit cible/tranches/meilleure combinaison telles quelles, sans recalcul', () => {
  const dim = {
    falaise: {
      cible_kwh_mois: 500,
      tranche_actuelle: { libelle: '> 510 kWh/mois' },
      tranche_visee: { libelle: '310-510 kWh/mois' },
    },
    meilleure_falaise: {
      panneaux: 21, kwc: 14.91, batterie_kwh: 20,
      residuel_kwh_mois: 476.48,
      tranche_apres: { libelle: '310-510 kWh/mois' },
      economie_mad: 32240.25, payback_annees: 5.02,
      remplissage: { moyen: 1.0 },
    },
  }
  const f = falaiseAffichable(dim)
  assert.equal(f.cibleKwhMois, 500)
  assert.equal(f.trancheActuelle, '> 510 kWh/mois')
  assert.equal(f.trancheVisee, '310-510 kWh/mois')
  assert.equal(f.meilleure.panneaux, 21)
  assert.equal(f.meilleure.residuelKwhMois, 476.48)
  assert.equal(f.meilleure.trancheApres, '310-510 kWh/mois')
  assert.equal(f.meilleure.remplissageMoyen, 1.0)
})

test('falaiseAffichable : meilleure vaut null quand le moteur ne renvoie aucune combinaison passante', () => {
  const f = falaiseAffichable({ falaise: { cible_kwh_mois: 500 }, meilleure_falaise: null })
  assert.equal(f.meilleure, null)
})

test('glitchAnnuel : null quand etude.glitch est absent (aucun équipement concentrable déclaré)', () => {
  assert.equal(glitchAnnuel(null), null)
  assert.equal(glitchAnnuel({}), null)
  assert.equal(glitchAnnuel({ glitch: null, annuel: { part_glitch_sans_kwh: 10 } }), null)
})

test('glitchAnnuel : null quand annuel est absent même si glitch est présent (jamais un chiffre partiel inventé)', () => {
  assert.equal(glitchAnnuel({ glitch: { couches: ['clim'] } }), null)
})

test('glitchAnnuel : lit les kWh annuels tels quels quand les deux blocs sont présents', () => {
  const g = glitchAnnuel({
    glitch: { couches: ['clim'] },
    annuel: {
      part_glitch_sans_kwh: 245.16, part_glitch_avec_kwh: 0,
      part_glitch_batterie_kwh: 245.16, heures_impulsion: 24,
    },
  })
  assert.equal(g.sansKwh, 245.16)
  assert.equal(g.avecKwh, 0)
  assert.equal(g.batterieKwh, 245.16)
  assert.equal(g.heuresImpulsion, 24)
  assert.deepEqual(g.couches, ['clim'])
})

test('balayageStockageAffichable : tableau vide (jamais une exception) quand absent/non-tableau', () => {
  assert.deepEqual(balayageStockageAffichable(null), [])
  assert.deepEqual(balayageStockageAffichable({}), [])
  assert.deepEqual(balayageStockageAffichable({ balayage_stockage: 'x' }), [])
})

test('balayageStockageAffichable : une ligne par palier, clés renommées, sans recalcul', () => {
  const [p] = balayageStockageAffichable({
    balayage_stockage: [{
      capacite_kwh: 5, cout_ttc: 97039.9, economie_mad: 22361.57,
      economie_marginale_mad: 2665.54, payback_annees: 4.34,
      residuel_kwh_mois: 922.24, tranche_apres: { libelle: '> 510 kWh/mois' },
      couverture: 0.5546, remplissage: { moyen: 1.0 },
    }],
  })
  assert.equal(p.capaciteKwh, 5)
  assert.equal(p.economieMarginaleMad, 2665.54)
  assert.equal(p.trancheApres, '> 510 kWh/mois')
  assert.equal(p.remplissageMoyen, 1.0)
})

test('estimationConsoAffichable : null quand base_mensuelle/totale_mensuelle absents ou mal formés', () => {
  assert.equal(estimationConsoAffichable(null), null)
  assert.equal(estimationConsoAffichable({}), null)
  assert.equal(estimationConsoAffichable({ base_mensuelle: [1, 2, 3] }), null)
  assert.equal(estimationConsoAffichable({
    base_mensuelle: new Array(12).fill(100), totale_mensuelle: new Array(11).fill(100),
  }), null)
})

test('estimationConsoAffichable : ajouts absents -> tableau vide (jamais une ligne fabriquée)', () => {
  const r = estimationConsoAffichable({
    base_mensuelle: new Array(12).fill(300), totale_mensuelle: new Array(12).fill(300),
  })
  assert.equal(r.base.length, 12)
  assert.deepEqual(r.ajouts, [])
})

test('estimationConsoAffichable : ne garde que les clés d\'ajout réellement présentes (12 valeurs)', () => {
  const r = estimationConsoAffichable({
    base_mensuelle: new Array(12).fill(300),
    totale_mensuelle: new Array(12).fill(350),
    ajouts: {
      clim: new Array(12).fill(50),
      chauffe_eau: [1, 2], // mal formé -> omis
    },
  })
  assert.equal(r.ajouts.length, 1)
  assert.equal(r.ajouts[0].cle, 'clim')
  assert.equal(r.ajouts[0].libelle, 'Climatisation')
  assert.equal(r.ajouts[0].valeurs.length, 12)
})

test('RGEN7 batteries dans le corps', () => {
  // Lead 2141 : lignes « avec » = 3 × Dyness 5 kWh (produit lié).
  const produits = [{ id: 55, nom: 'Batterie Dyness 5 kWh' }]
  const lignes = [
    { designation: 'Batterie lithium Dyness 5 kWh', produit: 55, quantite: '3' },
    { designation: 'Panneau 710 Wc', produit: 12, quantite: '20' },
    { designation: 'Batterie 5 kWh', produit: null, quantite: '1' }, // aucun produit lié
    { designation: 'Batterie Dyness 5 kWh', produit: 55, quantite: '2', variante: 'sans' }, // hors « avec »
    { designation: 'Onduleur réseau 5 kW', produit: 7, quantite: '1' },
  ]
  const estBatterieAvec = l => isBattery(texteClassement(l, produits)) && appartientAuPanierAvec(l, produits)
  const batteries = batteriesDesLignes(lignes, estBatterieAvec)
  assert.deepEqual(batteries, [{ produit: 55, quantite: 3 }])
  const base = { modeInstallation: 'residentiel', leadId: 2141, fHiver: '900', kwp: 9.23, batterieKwh: 15 }
  assert.deepEqual(construireCorpsPreview({ ...base, batteries }).batteries, [{ produit: 55, quantite: 3 }])
  // Aucune ligne batterie liée ⇒ clé ABSENTE : corps identique à celui d'hier.
  const hier = construireCorpsPreview(base)
  assert.equal('batteries' in hier, false)
  assert.deepEqual(construireCorpsPreview({ ...base, batteries: [] }), hier)
  assert.deepEqual(construireCorpsPreview({ ...base, batteries: batteriesDesLignes(lignes.slice(1, 3), estBatterieAvec) }), hier)
})

// R2-07 — facture déclarée tombée dans un saut du barème : DITE, jamais recalculée
// ici. Les quatre nombres sont ceux que le serveur rend pour 900 MAD (barème 2026,
// `bareme.kwh_depuis_facture_mad(900)`, sonde du 22/11) ; l'écran ne fait que les nommer.
const SAUT_900 = {
  montant_declare_mad: 900, montant_retenu_mad: 831.61,
  montant_au_dessus_du_saut_mad: 954.77, kwh_mensuel: 510,
}

test('facturesRecaleesAffichables : une facture d\'hiver dans un saut est dite avec les deux montants et le champ', () => {
  const [phrase, ...reste] = facturesRecaleesAffichables(
    { methode: 'inversion_bareme_tranches', montants_dans_un_saut: [SAUT_900] },
    { facture_hiver: 900, facture_ete: 1300 })
  assert.equal(reste.length, 0)
  assert.match(phrase, /^Facture d'hiver déclarée 900 MAD : ce montant tombe entre deux tranches du tarif/)
  assert.match(phrase, /le calcul retient 831,61 MAD \(510 kWh\/mois\)/)
  assert.match(phrase, /entre 831,61 et 954,77 MAD/)
  assert.match(phrase, /Corrigez la facture d'hiver sur la fiche du lead \(Profil énergétique\)/)
})

test('facturesRecaleesAffichables : l\'été est nommé, un montant inconnu du corps reste générique', () => {
  const ete = { ...SAUT_900, montant_declare_mad: 1300 }
  assert.match(facturesRecaleesAffichables({ montants_dans_un_saut: [ete] },
    { facture_hiver: 900, facture_ete: 1300 })[0], /^Facture d'été déclarée 1\s?300 MAD .*Corrigez la facture d'été/)
  assert.match(facturesRecaleesAffichables({ montants_dans_un_saut: [SAUT_900] }, { lead: 3 })[0],
    /^Facture déclarée 900 MAD .*Corrigez cette facture/)
})

test('facturesRecaleesAffichables : hors saut (clé absente) rien n\'est dit', () => {
  assert.deepEqual(facturesRecaleesAffichables({ methode: 'inversion_bareme_tranches' }, { facture_hiver: 1300 }), [])
  assert.deepEqual(facturesRecaleesAffichables(undefined), [])
  assert.deepEqual(facturesRecaleesAffichables({ montants_dans_un_saut: 'x' }), [])
})

// E7d (revue lot 4, M3) — UNE source par bloc : quand la conception du moteur
// unique sert les cartes, le graphe, la falaise, le verdict batterie et le
// tableau sortent de la MÊME réponse (`blocs` de la conception). AGNR23 (son test
// `solar.agnrSerieMensuelle` est parti avec computeROI, AGEN13) : Σ des 12 mois du
// graphe = la carte « Économies » (valeur servie), mois de production = la carte.
test('E7d M3 — graphe et blocs lus sur la conception servie ; Σ des mois = la carte', () => {
  const conception = documentContrat('ventes', 'conception_lead').apercu.reponse
  const d = donneesHorairesDeConception(conception)
  assert.ok(d && d.sans && d.avec, 'réponse résidentielle complète : blocs servis')
  assert.equal(d.sans.etude, conception.blocs.etude_horaire)
  const serie = serieEconomiesMensuelles(d.sans, d.avec)
  assert.equal(serie.length, 12)
  const carte = conception.valeurs.sans
  assert.equal(serie.reduce((s, m) => s + m.ecoSans, 0), carte.economies_annuelles.valeur)
  assert.deepEqual(d.sans.etude.mois.map((m) => m.production_kwh), carte.production_mensuelle.valeur)
  // Un refus, un autre marché, ou rien de servi : aucune donnée d'une autre source.
  assert.equal(donneesHorairesDeConception(documentContrat('ventes', 'conception_lead').exemple_refus), null)
  assert.equal(donneesHorairesDeConception({ ...conception, marche: 'industriel' }), null)
  assert.equal(donneesHorairesDeConception(null), null)
  assert.deepEqual(serieEconomiesMensuelles(null, null), [])
  // La phrase du moteur sur la consommation imposée est servie telle quelle.
  const message = 'Consommation imposée par le devis (490 kWh par mois, factures saisies).'
  const avecConso = { ...conception, suppositions: [{ code: 'consommation_imposee', champ: 'conso_mensuelle_kwh',
    valeur: 490, source: 'saisie', message }] }
  assert.deepEqual(donneesHorairesDeConception(avecConso).sans.notes, [message])
})

// T4-X4-018 — la raison d'une taille sans batterie est CELLE DU SERVEUR (refus du palier
// de stockage, `stockage_refuse.motif_refus`) avant toute phrase générique ; à la taille
// d'une option que le devis vend, la ligne le dit (« taille de ce devis »).
test('T4-X4-018 — raison du refus de stockage en mots simples (valeurs servies), taille du devis marquée', () => {
  const motif = '4.6 kWh refusé : capacité utile 4.60 kWh au-dessus du plafond de remplissage 0.00 kWh (le '
    + 'surplus quotidien du mois 2, le plus faible de l\'année) — la batterie n\'y serait chargée qu\'à 0.0 %.'
  const [refusee, devis] = lignesAffichables({ tableau: [
    { panneaux: 4, kwc: 2.2, batterie_disponible: false, stockage_refuse: { motif_refus: motif, capacite_kwh: 4.6,
      remplissage: { moyen: 0.2, pire_mois: { mois: 2, ratio: 0.0012 } } } },
    { panneaux: 11, kwc: 6.05, batterie_disponible: true, economie_avec_mad: 8886, taille_du_devis: ['avec'] },
  ] })
  // UNE phrase courte, nombres français, NOM du mois ; la phrase technique reste disponible à la demande.
  assert.equal(refusee.raisonBatterie,
    'Pas de batterie à cette taille : en février, le surplus solaire d’une journée ne remplirait la '
    + 'batterie de 4,6 kWh qu’à 0 %.')
  assert.equal(refusee.raisonTechnique, motif)
  assert.doesNotMatch(refusee.raisonBatterie, /\d\.\d|mois \d/)
  assert.equal(refusee.tailleDuDevis, '')
  assert.equal(devis.tailleDuDevis, 'taille de ce devis (avec batterie)')
  assert.equal(lignesAffichables({ tableau: [{ panneaux: 3, taille_du_devis: ['sans', 'avec'] }] })[0].tailleDuDevis,
    'taille de ce devis (sans et avec batterie)')
})

// Revue de l'écran (25/11) — la ligne sous le tableau : composée des valeurs servies
// (recommandation, critère), nombres français, jamais une clé technique.
test('motivationAffichable : nombres français, critère en mots, phrase technique à part', () => {
  const brute = 'meilleur payback (6.9 ans, 2 tailles à égalité à moins de 0.25 an près) — critère « meilleur_payback »'
  const m = motivationAffichable({ critere: 'meilleur_payback', motivation: brute,
    recommandation: { panneaux: 8, kwc: 4.4, payback_sans_annees: 6.9, couverture_sans: 0.43 } })
  assert.equal(m.texte, 'Taille conseillée sans batterie : 8 panneaux (4,40 kWc), retour sur investissement '
    + '6,9 ans, couverture 43 % — critère : le retour sur investissement le plus court.')
  assert.equal(m.technique, brute)
  assert.doesNotMatch(m.texte, /meilleur_payback|\d\.\d/)
  // Sans recommandation (refus du moteur) : sa phrase, telle que servie.
  assert.deepEqual(motivationAffichable({ recommandation: null, motivation: 'aucune taille recommandable' }),
    { texte: 'aucune taille recommandable', technique: null })
  assert.equal(motivationAffichable(null), null)
})
