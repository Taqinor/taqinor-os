// LW9 — Tests du moteur d'état PUR (blueprint D2). Exécutés en CI :
//   node --test src/features/crm/workspace/draftCore.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'

import {
  reducer,
  initState,
  canonEq,
  applyFlushSuccess,
  getField,
  isDirty,
  dirtyKeys,
  isSuggested,
  toPayload,
  currentFields,
  buildCreateDefaults,
  chargeCreation,
  TRACKED_KEYS,
  SECTION_FIELDS,
  CHAMPS_SITE,
  usersAvecResponsable,
  CHAMPS_ENSEMBLE,
  groupeDe,
  champsMisEnCause,
  clesAEnvoyer, conflitsAMontrer,
  REPRISES_MS,
  delaiAvantEnvoi,
  etatEnregistrement,
} from './draftCore.js'
import { NEW_STAGE } from '../stages.js'

// Un état d'édition minimal, avec de l'état satellite non trivial à purger.
function editState(overrides = {}) {
  const s = initState({ lead: { id: 7, nom: 'Karim', montant_estime: 30, telephone: '212612345678' }, mode: 'edit' })
  return { ...s, ...overrides }
}

test('canonEq — vide : "" ≡ null ≡ undefined', () => {
  assert.equal(canonEq('', null), true)
  assert.equal(canonEq(null, undefined), true)
  assert.equal(canonEq('', ''), true)
})

test('canonEq — numérique : "30" ≡ 30, "30" ≠ 31', () => {
  assert.equal(canonEq('30', 30), true)
  assert.equal(canonEq('30', 31), false)
  assert.equal(canonEq('30.0', 30), true)
})

test('canonEq — une vraie valeur n\'est jamais vide (0 ≠ "")', () => {
  assert.equal(canonEq(0, ''), false)
  assert.equal(canonEq('abc', 'abc'), true)
  assert.equal(canonEq('abc', 'abd'), false)
})

test('canonEq — booléens et objets (custom_data) par contenu', () => {
  assert.equal(canonEq(true, true), true)
  assert.equal(canonEq({ a: 1, b: 2 }, { b: 2, a: 1 }), true)
  assert.equal(canonEq({ a: 1 }, { a: 2 }), false)
})

test('LOAD_LEAD purge TOUT l\'état satellite (wa/note, tri, champs de côté, panne)', () => {
  const dirty = editState({
    draft: { nom: 'X' },
    wa: { selected: [1, 2], langue: 'darija', preview: { message: 'hi' } },
    composer: { note: 'brouillon note', file: {} },
    base: { nom: 'Karim' },
    envoye: { nom: ['X'] },
    conflits: { nom: { actuelle: 'Z' } },
    ecartes: { nom: 'X' },
    erreurEcartee: 'refus',
    refused: '[]',
    panne: { echecs: 3, depuis: 1 },
    saveState: 'error',
    saveError: 'refus',
  })
  const next = reducer(dirty, { type: 'LOAD_LEAD', payload: { lead: { id: 9, nom: 'Y' }, mode: 'edit' } })
  assert.deepEqual(next.wa.selected, [])
  assert.equal(next.wa.preview, null)
  assert.equal(next.composer.note, '')
  assert.equal(next.composer.file, null)
  for (const tranche of ['base', 'envoye', 'conflits', 'ecartes', 'messagesEcartes']) assert.deepEqual(next[tranche], {}, tranche)
  for (const tranche of ['refused', 'panne', 'saveError']) assert.equal(next[tranche], null, tranche)
  assert.equal(next.saveState, 'idle')
  assert.deepEqual(next.draft, {})
  assert.equal(next.leadId, 9)
})

test('SET_FIELD — prune l\'égalité canonique ("" ≡ null et "30" ≡ 30)', () => {
  // server.montant_estime === 30 ; retaper "30" ne salit rien.
  let s = editState()
  s = reducer(s, { type: 'SET_FIELD', key: 'montant_estime', value: '30' })
  assert.equal(dirtyKeys(s).includes('montant_estime'), false)
  assert.equal(isDirty(s), false)
  // server.prenom === undefined (≡ vide) ; taper "" ne salit rien.
  s = reducer(s, { type: 'SET_FIELD', key: 'prenom', value: '' })
  assert.equal(dirtyKeys(s).includes('prenom'), false)
  // une vraie modification, elle, entre bien dans le draft.
  s = reducer(s, { type: 'SET_FIELD', key: 'nom', value: 'Karim B.' })
  assert.equal(getField(s, 'nom'), 'Karim B.')
  assert.equal(isDirty(s), true)
})

test('SET_FIELD — `stage` n\'entre JAMAIS dans le draft', () => {
  let s = editState()
  s = reducer(s, { type: 'SET_FIELD', key: 'stage', value: 'SIGNED' })
  assert.equal(dirtyKeys(s).includes('stage'), false)
  assert.equal(isDirty(s), false)
})

test('FLUSH success — ne « blanchit » PAS une frappe en vol', () => {
  let s = editState({ draft: { nom: 'A' } })
  s = reducer(s, { type: 'FLUSH_START', keys: ['nom'] })
  assert.equal(s.saveState, 'saving')
  assert.equal(s.inflight.nom, 'A')
  // frappe pendant que le PATCH {nom:'A'} est en vol
  s = reducer(s, { type: 'SET_FIELD', key: 'nom', value: 'AB' })
  // la réponse du PATCH précédent arrive
  s = reducer(s, { type: 'FLUSH_SUCCESS', res: { id: 7, nom: 'A' } })
  assert.equal(getField(s, 'nom'), 'AB') // frappe préservée
  assert.equal(dirtyKeys(s).includes('nom'), true)
  assert.equal(s.saveState, 'saved')
})

test('FLUSH success — sans frappe en vol, la clé est nettoyée (lit le serveur)', () => {
  let s = editState({ draft: { nom: 'A' } })
  s = reducer(s, { type: 'FLUSH_START', keys: ['nom'] })
  s = reducer(s, { type: 'FLUSH_SUCCESS', res: { id: 7, nom: 'A-canon' } })
  assert.equal(dirtyKeys(s).includes('nom'), false)
  assert.equal(getField(s, 'nom'), 'A-canon') // écho serveur
  assert.equal(isDirty(s), false)
})

test('FLUSH error — conserve le draft (rien n\'est jamais perdu)', () => {
  let s = editState({ draft: { nom: 'A' } })
  s = reducer(s, { type: 'FLUSH_START', keys: ['nom'] })
  s = reducer(s, { type: 'FLUSH_ERROR', error: 'réseau' })
  assert.equal(getField(s, 'nom'), 'A')
  assert.equal(s.saveState, 'error')
  assert.equal(s.saveError, 'réseau')
  assert.equal(s.inflight, null)
})

test('FLUSH success — réponse d\'un AUTRE leadId est ignorée (garde navigation)', () => {
  const s = editState({ leadId: 7, inflight: { nom: 'A' } })
  const next = applyFlushSuccess(s, { id: 2, nom: 'lead voisin' })
  assert.equal(next, s) // état inchangé (réponse jetée)
  assert.equal(next.server.nom, 'Karim')
})

test('SET_SERVER — écriture ponctuelle préserve le draft (étape/facture)', () => {
  let s = editState({ draft: { nom: 'edit-non-sauvé' } })
  s = reducer(s, { type: 'SET_SERVER', res: { id: 7, nom: 'Karim', stage: 'CONTACTED' } })
  assert.equal(s.server.stage, 'CONTACTED')
  assert.equal(getField(s, 'nom'), 'edit-non-sauvé') // édition préservée
  // une réponse d'un autre lead est ignorée aussi
  const s2 = reducer(s, { type: 'SET_SERVER', res: { id: 99, stage: 'COLD' } })
  assert.equal(s2.server.stage, 'CONTACTED')
})

test('toPayload — nullable + couplage été/hiver', () => {
  assert.deepEqual(toPayload({ nom: '', montant_estime: '30' }), { nom: null, montant_estime: '30' })
  const p = toPayload({ ete_differente: false, facture_ete: '420' })
  assert.equal(p.facture_ete, null) // l'été suit l'hiver quand ete_differente est faux
  assert.equal(toPayload({ perdu: true }).perdu, true) // booléens intacts
})

test('création — défauts VX93 + suggestion dérivée de l\'état', () => {
  const s = initState({ mode: 'create', currentUserId: 5, lastVille: 'Casablanca' })
  assert.equal(s.mode, 'create')
  assert.equal(getField(s, 'owner'), '5')
  assert.equal(getField(s, 'ville'), 'Casablanca')
  assert.equal(getField(s, 'canal'), '')   // L5F-183 — jamais « Visite » d'office
  assert.equal(isSuggested(s, 'owner'), true)
  // éditer la ville la retire du « suggéré »
  const s2 = reducer(s, { type: 'SET_FIELD', key: 'ville', value: 'Rabat' })
  assert.equal(isSuggested(s2, 'ville'), false)
  // payload de création complet
  const payload = toPayload(currentFields(s))
  assert.equal(payload.stage, 'NEW')
  assert.deepEqual(payload.custom_data, {})
})

test('QJR593 — la structure choisie à la création part dans le payload', () => {
  let s = initState({ mode: 'create', currentUserId: 5 })
  s = reducer(s, { type: 'SET_FIELD', key: 'structure_produit', value: 7 })
  assert.equal(toPayload(currentFields(s)).structure_produit, 7)
  assert.ok(TRACKED_KEYS.includes('structure_produit'))
  assert.ok(SECTION_FIELDS.toiture.includes('structure_produit'))
})

test('currentFields / buildCreateDefaults — inventaire de champs cohérent', () => {
  const d = buildCreateDefaults({ currentUserId: 1 })
  assert.equal(d.owner, '1')
  assert.equal(d.priorite, 'normale')
  const s = initState({ lead: { id: 3, nom: 'Z', ville: 'Fès' }, mode: 'edit' })
  assert.equal(currentFields(s).ville, 'Fès')
})

// CAD174 — les huit champs de la vague 1 (CAD149) sont SAISISSABLES
// (TRACKED_KEYS) et rattachés à UNE section du registre (SECTION_FIELDS) —
// sinon ils n'apparaissent dans aucune section (le bug que CAD174 corrige).
test('CAD174 — les huit champs CAD149 sont dans TRACKED_KEYS et dans une SECTION_FIELDS', () => {
  const champsCad149 = [
    'type_bien', 'objectif_projet', 'decideur', 'devis_concurrents',
    'equip_ve_statut', 'pompage_heures_jour', 'pompe_alim_actuelle',
    'carburant_litres_mois',
  ]
  for (const champ of champsCad149) {
    assert.ok(TRACKED_KEYS.includes(champ), `${champ} absent de TRACKED_KEYS`)
    const sections = Object.entries(SECTION_FIELDS)
      .filter(([, champs]) => champs.includes(champ))
      .map(([id]) => id)
    assert.equal(sections.length, 1, `${champ} doit être dans EXACTEMENT une section (trouvé : ${sections})`)
  }
})

test('CADV26 — frein_principal et declencheur sont suivis, dans la section pipeline, et vides ⇒ null', () => {
  for (const champ of ['frein_principal', 'declencheur']) {
    assert.ok(TRACKED_KEYS.includes(champ))
    assert.ok(SECTION_FIELDS.pipeline.includes(champ))
  }
  assert.deepEqual(toPayload({ frein_principal: 'prix', declencheur: '' }), { frein_principal: 'prix', declencheur: null })
})

// QJR657 — le « Type de toiture (site) » fabriqué du tunnel n'est plus un champ
// de la fiche : `type_toiture` est la seule source.
test('QJR657 — roof_type absent de TRACKED_KEYS, des sections et de CHAMPS_SITE', () => {
  assert.ok(!TRACKED_KEYS.includes('roof_type'))
  for (const [id, champs] of Object.entries(SECTION_FIELDS)) {
    assert.ok(!champs.includes('roof_type'), `roof_type dans la section ${id}`)
  }
  assert.ok(!CHAMPS_SITE.includes('roof_type'))
  assert.ok(TRACKED_KEYS.includes('type_toiture'))
})

// ERR-QAH-CRM-HISTORIQUE-VIDE-RELANCE — la réponse du PATCH (sérialiseur
// d'écriture) n'embarque pas `chatter_recent` : il ne doit PAS être effacé.
test('applyFlushSuccess — chatter_recent/devis absents de la réponse PATCH sont conservés', () => {
  const s = editState({
    server: { id: 7, nom: 'Karim', chatter_recent: [{ id: 1 }], devis: [{ id: 3 }] },
    inflight: { relance_date: '2026-10-15T09:00' },
    draft: { relance_date: '2026-10-15T09:00' },
  })
  const next = applyFlushSuccess(s, { id: 7, nom: 'Karim', relance_date: '2026-10-15T09:00:00Z' })
  assert.deepEqual(next.server.chatter_recent, [{ id: 1 }])
  assert.deepEqual(next.server.devis, [{ id: 3 }])
  assert.equal(next.server.relance_date, '2026-10-15T09:00:00Z')
})

test('SET_SERVER — une clé embarquée PRÉSENTE dans la réponse fait foi (même vide)', () => {
  const s = editState({ server: { id: 7, chatter_recent: [{ id: 1 }] } })
  assert.deepEqual(reducer(s, { type: 'SET_SERVER', res: { id: 7, chatter_recent: [] } }).server.chatter_recent, [])
  assert.deepEqual(reducer(s, { type: 'SET_SERVER', res: { id: 7, stage: 'CONTACTED' } }).server.chatter_recent, [{ id: 1 }])
})

// T4-V1-001 — le Commercial ne charge pas la liste des utilisateurs assignables
// (403 évité) : la fiche disait « Non assigné » alors que le serveur sert le
// responsable (`owner` + `owner_nom`). Le nom servi complète la liste, jamais
// un doublon, jamais un responsable inventé.
test('usersAvecResponsable — liste vide : le responsable servi est ajouté', () => {
  const liste = usersAvecResponsable([], { owner: 6179, owner_nom: 'anon_commercial', owner_avatar: null })
  assert.equal(liste.length, 1)
  assert.equal(liste[0].id, 6179)
  assert.equal(liste[0].username, 'anon_commercial')
})

test('usersAvecResponsable — déjà dans la liste, sans nom servi ou sans responsable : liste inchangée', () => {
  const base = [{ id: 6179, username: 'anon_commercial' }]
  assert.deepEqual(usersAvecResponsable(base, { owner: 6179, owner_nom: 'anon_commercial' }), base)
  assert.deepEqual(usersAvecResponsable([], { owner: 6179, owner_nom: '' }), [])
  assert.deepEqual(usersAvecResponsable([], { owner: null, owner_nom: 'x' }), [])
  assert.deepEqual(usersAvecResponsable([], null), [])
})

// ── La charge de CRÉATION ────────────────────────────────────────────────────
// `chargeCreation` est ce que `createPayload` du hook envoie.
const creation = () => initState({ mode: 'create', currentUserId: 5, lastVille: 'Fès' })
const saisir = (state, champs) => Object.entries(champs)
  .reduce((s, [key, value]) => reducer(s, { type: 'SET_FIELD', key, value }), state)

// La liste ATTENDUE, écrite en clair : `TRACKED_KEYS` ne peut pas être son propre oracle. Retirer ou ajouter un champ
// suivi dans `draftCore.js` sans toucher cette liste rend le cas ci-dessous rouge. Ordre : celui de `TRACKED_KEYS`.
const CHAMPS_SUIVIS_ATTENDUS = [
  'nom', 'prenom', 'societe', 'email', 'telephone', 'whatsapp', 'adresse', 'ville', 'gps_lat', 'gps_lng', 'lien_maps',
  'ville_reference', 'ne_plus_contacter', 'stage',
  'owner', 'canal', 'contact_preference', 'priorite', 'langue_preferee', 'civilite', 'tags', 'motif_perte', 'perdu',
  'relance_date', 'type_installation', 'montant_estime', 'date_cloture_prevue', 'facture_hiver', 'facture_ete',
  'ete_differente', 'conso_mensuelle_kwh', 'tranche_onee', 'raccordement', 'regularisation_8221', 'occupation_jour',
  'equip_piscine', 'equip_piscine_pompe_kw', 'equip_voiture_electrique', 'equip_ve_km_semaine', 'equip_clim',
  'equip_clim_pieces', 'equip_chauffe_eau_electrique', 'equip_chauffe_eau_kw', 'equip_chauffe_eau_creneau',
  'equip_ve_chargeur_kw', 'equip_ve_creneau', 'equip_clim_kw', 'equip_piscine_heures_jour', 'equip_clim_creneau',
  'equip_piscine_creneau', 'pompe_actuelle_cv', 'pompe_hmt_m', 'pompe_debit_m3h', 'source_eau', 'niveau_statique_m',
  'niveau_statique_source', 'profondeur_forage_m', 'debit_forage_m3h', 'debit_forage_source', 'besoin_eau_m3j',
  'besoin_eau_source', 'culture', 'surface_irriguee_ha', 'irrigation_methode', 'region_agricole',
  'pompe_actuelle_type', 'pompe_actuelle_debit_m3h', 'butane_bouteilles_jour', 'carburant_prix_unitaire_mad',
  'depense_carburant_mad_mois', 'depense_electricite_pompe_mad_mois', 'depense_electricite_pompe_part_fixe_mad_mois',
  'mois_irrigation', 'jours_irrigation_semaine', 'mode_pompe', 'pompe_actuelle_kw', 'pompe_actuelle_tension_v',
  'pompe_actuelle_phases', 'distance_forage_champ_m', 'electricite_sur_place', 'autorisation_prelevement',
  'autorisation_numero', 'autorisation_debit_l_s', 'autorisation_volume_m3_an', 'compteur_eau', 'projet_pompage',
  'deja_beneficiaire_fda', 'pompe_hmt_source', 'type_toiture', 'surface_toiture_m2', 'orientation',
  'inclinaison_deg', 'ombrage', 'ombrage_notes', 'nb_etages', 'structure_pref', 'structure_produit',
  'taille_souhaitee_kwc', 'batterie_souhaitee', 'visite_prevue_le', 'visite_effectuee', 'visite_notes', 'note',
  'custom_data', 'type_bien', 'objectif_projet', 'decideur', 'devis_concurrents', 'equip_ve_statut',
  'pompage_heures_jour', 'pompe_alim_actuelle', 'carburant_litres_mois', 'contact_secondaire_nom',
  'contact_secondaire_telephone', 'frein_principal', 'declencheur', 'distributeur', 'bill_kwh', 'ownership',
  'financing_intent', 'project_timeline', 'facility_type', 'roof_age', 'dossier_subvention', 'dossier_subvention_le',
  'tension_raccordement', 'tension_source', 'compteur_puissance_kva', 'puissance_max_appelee_kva',
  'charge_moyenne_pct', 'contrat_electricite', 'option_tarifaire_bt', 'puissance_souscrite_source',
  'categorie_commerciale', 'reponses_categorie', 'secteur_industriel', 'export_ue_declare', 'regime_equipes',
  'jours_ouverture', 'heure_debut', 'heure_fin', 'fermeture_mois', 'equipements_hors_horaires', 'type_surface',
  'surface_source', 'groupe_electrogene', 'groupe_kva', 'groupe_litres_mois', 'groupe_depense_mad_mois',
  'pv_existant_kwc', 'cos_phi', 'cos_phi_source', 'releve_conso', 'tva_recuperable', 'ice', 'rc', 'if_fiscal',
  'adresse_siege', 'fonction_contact', 'contact_secondaire_fonction', 'contact_secondaire_email',
  'facture_tranche_declaree',
]

test('création — les champs suivis sont exactement la liste attendue, dans le même ordre', () => {
  assert.equal(CHAMPS_SUIVIS_ATTENDUS.length, 162)
  assert.deepEqual(TRACKED_KEYS, CHAMPS_SUIVIS_ATTENDUS)
})

test('création — la charge porte les champs suivis, et eux seuls (un texte non nullable laissé vide ne part pas)', () => {
  const charge = chargeCreation(creation())
  // `lien_maps` et `ville_reference` refusent `null` côté serveur : laissés vides, ils sont absents de la charge.
  // Aucun marqueur `effacer_gps` : à la création, il n'y a aucun GPS à effacer.
  const attendus = CHAMPS_SUIVIS_ATTENDUS.filter((k) => !['lien_maps', 'ville_reference'].includes(k))
  assert.deepEqual(Object.keys(charge).sort(), attendus.sort())
  assert.equal(new Set(TRACKED_KEYS).size, TRACKED_KEYS.length)   // aucun champ suivi deux fois
})

test('création — fiche laissée vide : les seules valeurs non nulles sont les valeurs de départ', () => {
  const charge = chargeCreation(creation())
  const nonNulles = Object.fromEntries(Object.entries(charge).filter(([, v]) => v !== null))
  assert.deepEqual(nonNulles, {
    stage: NEW_STAGE,
    owner: '5',
    priorite: 'normale',
    ville: 'Fès',
    perdu: false,
    ete_differente: false,
    regularisation_8221: false,
    visite_effectuee: false,
    custom_data: {},
    ne_plus_contacter: false,
  })
})

test('création — chaque champ suivi saisi part dans la charge avec sa valeur', () => {
  // Une valeur par champ, reconnaissable. Trois couplages faussent une saisie « tout à la fois » et ont leur cas plus bas :
  // l'étape (jamais saisie), la facture d'été (suit l'hiver) et le GPS.
  const HORS_SAISIE = ['stage']
  const valeur = (k) => (k === 'custom_data' ? { cle: 'valeur' } : k === 'ete_differente' ? true : `saisi-${k}`)
  const saisis = Object.fromEntries(CHAMPS_SUIVIS_ATTENDUS.filter((k) => !HORS_SAISIE.includes(k)).map((k) => [k, valeur(k)]))
  const charge = chargeCreation(saisir(creation(), saisis))
  for (const k of Object.keys(saisis)) {
    assert.deepEqual(charge[k], saisis[k], `${k} : la valeur saisie n'est pas dans la charge`)
  }
  assert.equal(charge.stage, NEW_STAGE)
  assert.equal('effacer_gps' in charge, false)   // GPS saisi : pas de marqueur d'effacement
  assert.deepEqual(Object.keys(charge).sort(), [...CHAMPS_SUIVIS_ATTENDUS].sort())
})

test('création — l\'étape ne se saisit pas : la charge garde l\'étape de départ', () => {
  const s = saisir(creation(), { stage: 'AUTRE' })
  assert.equal(chargeCreation(s).stage, NEW_STAGE)
})

test('création — la facture d\'été ne part que si « été différent » est coché', () => {
  assert.equal(chargeCreation(saisir(creation(), { facture_ete: '420' })).facture_ete, null)
  assert.equal(chargeCreation(saisir(creation(), { facture_ete: '420', ete_differente: true })).facture_ete, '420')
})

test('création — un seul des deux champs GPS saisi : aucun marqueur d\'effacement', () => {
  const charge = chargeCreation(saisir(creation(), { gps_lat: '33.5' }))
  assert.equal(charge.gps_lat, '33.5')
  assert.equal(charge.gps_lng, null)
  assert.equal('effacer_gps' in charge, false)
})

test('création — une saisie vidée ou faite d\'espaces part telle quelle : vide ⇒ null, espaces gardés', () => {
  const charge = chargeCreation(saisir(creation(), { nom: '', prenom: '  ', owner: '' }))
  assert.equal(charge.nom, null)
  assert.equal(charge.prenom, '  ')
  assert.equal(charge.owner, null)
})

// EX-F-22 — ce que les sections laissent saisir à la création part avec la fiche.
const SAISIS_HORS_GRILLE = {
  ne_plus_contacter: true,
  lien_maps: 'https://maps.example/essai',
  ville_reference: 'Fès',
}

test('création — « Ne plus contacter », le lien Maps et la ville de rattachement saisis partent à l\'identique', () => {
  const charge = chargeCreation(saisir(creation(), SAISIS_HORS_GRILLE))
  for (const [k, v] of Object.entries(SAISIS_HORS_GRILLE)) {
    assert.equal(charge[k], v, `${k} : la valeur saisie n'est pas dans la charge`)
  }
})

test('création — lien Maps et rattachement saisis puis vidés : absents de la charge, jamais `null`', () => {
  const vides = saisir(saisir(creation(), SAISIS_HORS_GRILLE), { lien_maps: '', ville_reference: '' })
  const charge = chargeCreation(vides)
  assert.equal('lien_maps' in charge, false)
  assert.equal('ville_reference' in charge, false)
})

test('création — ville retapée après un rattachement : le rattachement tombe, à l\'écran comme dans la charge', () => {
  const rattachee = saisir(creation(), { ville: 'Douar Essai', ville_reference: 'Marrakech' })
  assert.equal(chargeCreation(rattachee).ville_reference, 'Marrakech')
  const retapee = saisir(rattachee, { ville: 'Rabat' })
  assert.equal(getField(retapee, 'ville_reference'), '')
  assert.equal(chargeCreation(retapee).ville, 'Rabat')
  assert.equal('ville_reference' in chargeCreation(retapee), false)
})

test('création — rattachement gardé tant que la ville ne change pas, et reposé après une nouvelle ville', () => {
  const rattachee = saisir(creation(), { ville: 'Douar Essai', ville_reference: 'Marrakech' })
  assert.equal(chargeCreation(saisir(rattachee, { ville: 'Douar Essai' })).ville_reference, 'Marrakech')
  const reposee = saisir(saisir(rattachee, { ville: 'Autre Douar' }), { ville_reference: 'Rabat' })
  assert.equal(chargeCreation(reposee).ville_reference, 'Rabat')
})

test('édition — retaper la ville n\'ajoute rien au brouillon : le serveur efface lui-même le rattachement périmé', () => {
  const s = saisir(initState({ mode: 'edit', lead: { id: 1, ville: 'Douar Essai', ville_reference: 'Marrakech' } }), { ville: 'Rabat' })
  assert.deepEqual(dirtyKeys(s), ['ville'])
})

// ── L5F-136 — les champs qui voyagent ensemble ──────────────────────────────
// La liste est écrite ICI en toutes lettres : un groupe retiré du moteur fait rougir son test.
const ENSEMBLES = [
  ['perdu', 'motif_perte'],
  ['ete_differente', 'facture_ete'],
  ['gps_lat', 'gps_lng'],
  ['heure_debut', 'heure_fin'],
  ['contrat_electricite', 'option_tarifaire_bt'],
  ['categorie_commerciale', 'reponses_categorie'],
  ['dossier_subvention', 'dossier_subvention_le'],
  ['niveau_statique_m', 'niveau_statique_source'],
  ['debit_forage_m3h', 'debit_forage_source'],
  ['besoin_eau_m3j', 'besoin_eau_source'],
  ['pompe_hmt_m', 'pompe_hmt_source'],
]
for (const [a, b] of ENSEMBLES) {
  test(`L5F-136 — ${a} + ${b} : l'un refusé retient l'autre, jamais un champ étranger`, () => {
    for (const [refuse, lie] of [[a, b], [b, a]]) {
      assert.deepEqual([...groupeDe(refuse)].sort(), [a, b].sort())
      const reponse = { [refuse]: ['Refusé.'] }
      assert.deepEqual(champsMisEnCause(reponse, [a, 'ville', b]), [a, b])
      // Le serveur peut nommer celui qui MANQUAIT à l'envoi : celui qui est parti attend.
      assert.deepEqual(champsMisEnCause(reponse, [lie, 'ville']), [lie])
      let s = initState({ mode: 'edit', lead: { id: 7, ville: 'Fès' } })
      s = saisir(s, { [a]: 'v1', [b]: 'v2', ville: 'Rabat' })
      s = reducer(s, { type: 'FLUSH_START', keys: [a, b, 'ville'] })
      s = reducer(s, { type: 'FLUSH_ERROR', error: 'refus', ecartes: champsMisEnCause(reponse, [a, b, 'ville']) })
      assert.deepEqual(clesAEnvoyer(s), ['ville'])
      assert.deepEqual(clesAEnvoyer(s, { force: true }).sort(), [a, b, 'ville'].sort())
      assert.equal(getField(s, a), 'v1')
      assert.equal(getField(s, b), 'v2')
    }
  })
}

test('L5F-136 — ces onze groupes et aucun autre ; aucun champ dans deux groupes, aucun inconnu de TRACKED_KEYS', () => {
  const trier = (groupes) => groupes.map((g) => [...g].sort().join('+')).sort()
  assert.deepEqual(trier(CHAMPS_ENSEMBLE), trier(ENSEMBLES))
  const membres = CHAMPS_ENSEMBLE.flat()
  assert.equal(new Set(membres).size, membres.length)
  assert.deepEqual(membres.filter((k) => !TRACKED_KEYS.includes(k)), [])
})

test('L5F-136 — un champ hors groupe voyage seul', () => {
  assert.deepEqual(groupeDe('ville'), ['ville'])
  assert.deepEqual(champsMisEnCause({ ville: ['Refusée.'] }, ['ville', 'nom', 'gps_lat']), ['ville'])
})

test('L5F-136 — lien par la charge : tout champ que `toPayload` ajoute de lui-même est du groupe du champ envoyé', () => {
  const gps = toPayload({ gps_lat: '' })
  assert.equal(gps.effacer_gps, true)                  // efface la position ENTIÈRE : latitude et longitude
  assert.ok(groupeDe('gps_lat').includes('gps_lng'))
  const ete = toPayload({ ete_differente: false })
  assert.deepEqual(ete, { ete_differente: false, facture_ete: null })
  assert.ok(groupeDe('ete_differente').includes('facture_ete'))
})

test('L5F-138 — un refus qui ne nomme aucun champ envoyé ne met rien en cause (texte libre, enveloppe, autre champ)', () => {
  const envoyes = ['ville', 'nom']
  for (const reponse of [
    null, undefined, 'texte', ['liste'], {}, { detail: 'Verrouillé.' }, { non_field_errors: ['Non.'] },
    { code: 'x', error: { code: 'validation_error', fields: {} } }, { email: ['Faux.'] },
  ]) assert.deepEqual(champsMisEnCause(reponse, envoyes), [])
})

// ── L5F-140 — les essais d'une panne s'espacent ─────────────────────────────
test('L5F-140 — paliers de 2, 5, 15, 30 puis 60 s, et 60 s ensuite', () => {
  assert.deepEqual(REPRISES_MS, [2000, 5000, 15000, 30000, 60000])
  const delais = [1, 2, 3, 4, 5, 6, 40].map((echecs) => delaiAvantEnvoi({ panne: { echecs, depuis: 1000 } }, 1500, 1000))
  assert.deepEqual(delais, [2000, 5000, 15000, 30000, 60000, 60000, 60000])
})

test('L5F-140 — hors panne, le délai de frappe ; en panne, une frappe ne rapproche ni ne repousse l\'essai', () => {
  assert.equal(delaiAvantEnvoi({ panne: null }, 1500, 99), 1500)
  const panne = { echecs: 3, depuis: 0 }
  assert.equal(delaiAvantEnvoi({ panne }, 1500, 4000), 11000)
  assert.equal(delaiAvantEnvoi({ panne }, 1500, 14900), 1500)  // jamais en pleine frappe
  assert.equal(delaiAvantEnvoi({ panne }, 1500, 999999), 1500)
  assert.equal(delaiAvantEnvoi({ panne: { echecs: 1, depuis: 999999 } }, 1500, 0), 2000)  // horloge reculée
})

// ── L5F-236 — l'état d'enregistrement à dire ────────────────────────────────
test('L5F-236 — repos, modifie, enregistrement, enregistre, erreur : dérivés de l\'état', () => {
  let s = editState()
  assert.equal(etatEnregistrement(s), 'repos')
  s = reducer(s, { type: 'SET_FIELD', key: 'nom', value: 'Karim B' })
  assert.equal(etatEnregistrement(s), 'modifie')
  s = reducer(s, { type: 'FLUSH_START' })
  assert.equal(etatEnregistrement(s), 'enregistrement')
  const echec = reducer(s, { type: 'FLUSH_ERROR', error: 'réseau' })
  assert.equal(etatEnregistrement(echec), 'erreur')
  s = reducer(s, { type: 'FLUSH_SUCCESS', res: { id: 7, nom: 'Karim B' } })
  assert.equal(etatEnregistrement(s), 'enregistre')
  s = reducer(s, { type: 'SET_FIELD', key: 'nom', value: 'Karim C' })
  assert.equal(etatEnregistrement(s), 'modifie')
})

test('L5F-236 — un conflit passe avant tout autre état', () => {
  let s = reducer(editState(), { type: 'SET_FIELD', key: 'nom', value: 'Karim B' })
  s = reducer(s, { type: 'SET_SERVER', res: { id: 7, nom: 'Karim Z' } })
  assert.equal(etatEnregistrement(s), 'conflit')
})

test('L5F-280 — SET_STALE et CLEAR_STALE ne sont plus des actions : l\'état ne bouge pas', () => {
  const s = editState()
  assert.equal(reducer(s, { type: 'SET_STALE', stale: { theirs: 'Meriem' } }), s)
  assert.equal(reducer(s, { type: 'CLEAR_STALE' }), s)
})

// Une fiche lue sans le champ (ligne de liste partielle) : aucune valeur de départ n'est connue. Le refus du serveur
// tranche s'il NOMME le champ comme changé ; sinon la saisie repart.
test('L5F-280 — sans valeur de départ connue, un champ que le refus nomme est un conflit ; non nommé, il repart', () => {
  const tape = reducer(editState(), { type: 'SET_FIELD', key: 'champ_absent_de_la_ligne', value: 'Rabat' })
  assert.equal(Object.hasOwn(tape.base || {}, 'champ_absent_de_la_ligne'), false)
  const refus = { id: 7, champ_absent_de_la_ligne: 'Fès', lock_version: 4 }
  const nomme = reducer(tape, { type: 'CONFLIT_VERSION', actuel: refus, nommes: ['champ_absent_de_la_ligne'] })
  assert.deepEqual(conflitsAMontrer(nomme).map((c) => [c.champ, c.valeurServeur, c.valeurSaisie]),
    [['champ_absent_de_la_ligne', 'Fès', 'Rabat']])
  assert.deepEqual(clesAEnvoyer(nomme), [])
  const tu = reducer(tape, { type: 'CONFLIT_VERSION', actuel: refus })
  assert.deepEqual(conflitsAMontrer(tu), [])
  assert.deepEqual(clesAEnvoyer(tu), ['champ_absent_de_la_ligne'])
})

// L5F-183 — le canal d'une fiche neuve : vide (null au serveur) ou le dernier choisi, jamais « Visite » d'office.
test('création — canal : sans choix le serveur reçoit null ; le dernier canal choisi est repris ; un choix part tel quel', () => {
  const sansChoix = initState({ mode: 'create', currentUserId: 5 })
  assert.equal(chargeCreation(sansChoix).canal, null)
  const dernier = initState({ mode: 'create', currentUserId: 5, lastCanal: 'salon' })
  assert.equal(getField(dernier, 'canal'), 'salon')
  assert.equal(chargeCreation(dernier).canal, 'salon')
  const choisi = reducer(sansChoix, { type: 'SET_FIELD', key: 'canal', value: 'site_web' })
  assert.equal(chargeCreation(choisi).canal, 'site_web')
  const efface = reducer(dernier, { type: 'SET_FIELD', key: 'canal', value: '' })
  assert.equal(chargeCreation(efface).canal, null)
})
