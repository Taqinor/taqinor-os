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
  CHAMPS_ENSEMBLE,
  champsMisEnCause,
  clesRetenues,
  clesAEnvoyer,
  aVerifier,
  brouillonAGarder,
  doutesAGarder,
  usersAvecResponsable,
  DEFAULT_CANAL,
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

test('LOAD_LEAD purge TOUT l\'état satellite (wa/note/bill/stale)', () => {
  const dirty = editState({
    draft: { nom: 'X' },
    wa: { selected: [1, 2], langue: 'darija', preview: { message: 'hi' } },
    composer: { note: 'brouillon note', file: {} },
    bill: { editing: true, hiver: '650', ete: '', error: 'boom' },
    stale: { theirs: 'Meriem', at: '2026-01-01' },
    saveState: 'error',
  })
  const next = reducer(dirty, { type: 'LOAD_LEAD', payload: { lead: { id: 9, nom: 'Y' }, mode: 'edit' } })
  assert.deepEqual(next.wa.selected, [])
  assert.equal(next.wa.preview, null)
  assert.equal(next.composer.note, '')
  assert.equal(next.composer.file, null)
  assert.equal(next.bill.editing, false)
  assert.equal(next.stale, null)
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
  assert.equal(getField(s, 'canal'), 'walk_in')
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
    canal: DEFAULT_CANAL,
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

// L5F-136 — les champs qui voyagent ensemble. Un cas par groupe : [ce que le groupe dit, ses champs].
const GROUPES = [
  ['perdu et son motif', 'perdu', 'motif_perte'],
  ['« été différent » et la facture d\'été', 'ete_differente', 'facture_ete'],
  ['la position (et son effacement)', 'gps_lat', 'gps_lng'],
  ['les heures d\'ouverture', 'heure_debut', 'heure_fin'],
  ['le contrat et l\'option tarifaire', 'contrat_electricite', 'option_tarifaire_bt'],
  ['la catégorie et ses réponses', 'categorie_commerciale', 'reponses_categorie'],
  ['le dossier de subvention et sa date', 'dossier_subvention', 'dossier_subvention_le'],
  ['le niveau statique et son origine', 'niveau_statique_m', 'niveau_statique_source'],
  ['le débit du forage et son origine', 'debit_forage_m3h', 'debit_forage_source'],
  ['le besoin en eau et son origine', 'besoin_eau_m3j', 'besoin_eau_source'],
  ['la HMT et son origine', 'pompe_hmt_m', 'pompe_hmt_source'],
]
const REFUS = ['Refusé.']

for (const [titre, a, b] of GROUPES) {
  test(`champs ensemble — ${titre} : l'un refusé retient l'autre, jamais la note`, () => {
    assert.deepEqual(champsMisEnCause({ [a]: REFUS }, ['note', a, b]), [a, b])
    assert.deepEqual(champsMisEnCause({ [b]: REFUS }, ['note', a, b]), [a, b])
    // Le serveur nomme celui qui manquait : c'est celui qui est parti seul qui attend.
    assert.deepEqual(champsMisEnCause({ [b]: REFUS }, ['note', a]), [a])
  })
}

test('champs ensemble — chaque groupe a son cas, aucun champ n\'est dans deux groupes ni inconnu de la fiche', () => {
  assert.deepEqual(CHAMPS_ENSEMBLE, GROUPES.map(([, ...champs]) => champs))
  const tous = CHAMPS_ENSEMBLE.flat()
  assert.equal(new Set(tous).size, tous.length)
  assert.deepEqual(tous.filter((k) => !TRACKED_KEYS.includes(k)), [])
})

test('champs ensemble — la charge lie aussi l\'effacement de la position et la facture d\'été', () => {
  assert.deepEqual(toPayload({ gps_lat: '', gps_lng: '' }), { gps_lat: null, gps_lng: null, effacer_gps: true })
  assert.deepEqual(toPayload({ ete_differente: false }), { ete_differente: false, facture_ete: null })
})

test('champs mis en cause — un champ sans groupe est seul ; un refus sans champ envoyé n\'en désigne aucun', () => {
  const envoyes = ['email', 'facture_hiver', 'note']
  assert.deepEqual(champsMisEnCause({ email: REFUS, error: { code: 'validation_error' } }, envoyes), ['email'])
  for (const rien of [{ detail: 'Verrouillé.' }, { non_field_errors: REFUS }, { error: {} }, { ville: REFUS }, REFUS, 'texte', null]) {
    assert.deepEqual(champsMisEnCause(rien, envoyes), [])
  }
})

test('champs mis en cause — un nom inconnu de la fiche désigne les champs personnalisés, s\'ils sont partis', () => {
  const envoyes = ['custom_data', 'note']
  assert.deepEqual(champsMisEnCause({ profondeur_essai: REFUS, error: { code: 'validation_error' } }, envoyes), ['custom_data'])
  assert.deepEqual(champsMisEnCause({ profondeur_essai: REFUS }, ['note']), [])
  for (const rien of [{ detail: 'Verrouillé.' }, { non_field_errors: REFUS }, { error: {} }, { code: 'conflit_version' }, { ville: REFUS }]) {
    assert.deepEqual(champsMisEnCause(rien, envoyes), [])
  }
})

// L5F-137 — un champ mis de côté attend un vrai changement de la saisie, ou de son groupe.
test('champ mis de côté — retenu tant que rien ne change ; un nombre égal écrit autrement est une correction', () => {
  const saisi = { gps_lat: '33.5731100', gps_lng: '-7.5', note: 'a' }
  const cles = ['gps_lat', 'gps_lng']
  let s = reducer(editState({ draft: saisi }), { type: 'FLUSH_START', keys: Object.keys(saisi) })
  s = reducer(s, { type: 'FLUSH_ERROR', error: 'refus', ecartes: { cles, erreurs: { gps_lat: { brut: REFUS, texte: 'refus' } } } })
  assert.deepEqual(clesRetenues(s), cles)
  assert.deepEqual(clesRetenues(reducer(s, { type: 'SET_FIELD', key: 'note', value: 'b' })), cles)
  assert.deepEqual(clesRetenues(reducer(s, { type: 'SET_FIELD', key: 'gps_lat', value: '33.57311' })), [])
  assert.deepEqual(clesRetenues(reducer(s, { type: 'ABANDONNER' })), [])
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

// Une copie périmée de la fiche (ligne de liste, lecture d'avant l'envoi) ne dit pas ce que le serveur a.
const FICHE = { id: 7, note: 'n0' }
const NOTE_RETROUVEE = { draft: { note: 'n0' }, note: '' }

test('brouillon retrouvé, égal à la copie affichée — à enregistrer tant que le serveur n\'a pas montré ce champ', () => {
  const s = initState({ mode: 'edit', lead: FICHE, restoredDraft: NOTE_RETROUVEE })
  assert.deepEqual(dirtyKeys(s), ['note'])
  assert.deepEqual(dirtyKeys(reducer(s, { type: 'SET_SERVER', res: { id: 7, ville: 'Fès' } })), ['note'])
  assert.deepEqual(dirtyKeys(reducer(s, { type: 'SET_SERVER', res: { id: 7, note: 'erreur' } })), ['note'])
  assert.deepEqual(dirtyKeys(reducer(s, { type: 'SET_SERVER', res: FICHE })), [])
})

test('valeur d\'origine retapée sans que rien ne soit parti — rien à envoyer, et la valeur suivante du serveur l\'emporte', () => {
  const s = saisir(initState({ mode: 'edit', lead: FICHE }), { note: 'x' })
  const remise = saisir(s, { note: 'n0' })
  assert.deepEqual(dirtyKeys(remise), [])
  assert.equal(reducer(remise, { type: 'SET_SERVER', res: { id: 7, note: 'collègue' } }).draft.note, undefined)
})

// Un envoi resté sans réponse (« erreur »), puis la valeur d'origine (« n0 ») remise.
const envoyer = (s, key = 'note') => reducer(s, { type: 'FLUSH_START', keys: [key] })
const remettreApres = (perdue) => saisir(reducer(
  envoyer(saisir(initState({ mode: 'edit', lead: FICHE }), { note: 'erreur' })), { type: 'FLUSH_ERROR', error: 'x', perdue }), { note: 'n0' })

test('envoi sans réponse, origine remise — rien à envoyer ; ce que le serveur porte tranche', () => {
  const remise = remettreApres(true)
  assert.deepEqual(dirtyKeys(remise), [])
  assert.deepEqual(aVerifier(remise), ['note'])
  assert.equal(remise.saveState, 'idle')
  const relue = (note) => reducer(remise, { type: 'SET_SERVER', res: { id: 7, note } })
  assert.deepEqual(clesAEnvoyer(relue('erreur')), ['note'])      // l'envoi avait été écrit
  assert.equal(relue('erreur').draft.note, 'n0')
  for (const note of ['n0', 'collègue']) {                       // il ne l'avait pas été, ou un collègue a écrit après
    assert.deepEqual(dirtyKeys(relue(note)), [])
    assert.equal(getField(relue(note), 'note'), note)
    assert.deepEqual(aVerifier(relue(note)), [])
  }
  assert.deepEqual(aVerifier(reducer(remise, { type: 'SET_SERVER', res: { id: 7, ville: 'Fès' } })), ['note'])
  assert.deepEqual(aVerifier(remettreApres(false)), [])          // un refus n'a rien écrit
})

test('deux envois sans réponse — l\'un ou l\'autre au serveur, l\'origine est à renvoyer', () => {
  let s = envoyer(saisir(remettreApres(true), { note: 'erreur 2' }))
  s = saisir(reducer(s, { type: 'FLUSH_ERROR', error: 'x', perdue: true }), { note: 'n0' })
  for (const note of ['erreur', 'erreur 2']) {
    assert.deepEqual(clesAEnvoyer(reducer(s, { type: 'SET_SERVER', res: { id: 7, note } })), ['note'])
  }
})

test('origine renvoyée par la fiche fermée puis refusée — la fiche rouverte la garde à vérifier', () => {
  const s = reducer(remettreApres(true), { type: 'AILLEURS', valeurs: { note: 'n0' } })
  const refusee = reducer(s, { type: 'AILLEURS_FINI', valeurs: { note: 'n0' }, res: null, perdue: false, reste: null, encore: false })
  assert.deepEqual(aVerifier(refusee), ['note'])
  assert.deepEqual(clesAEnvoyer(reducer(refusee, { type: 'SET_SERVER', res: { ...FICHE, note: 'erreur' } })), ['note'])
  const passee = reducer(s, { type: 'AILLEURS_FINI', valeurs: { note: 'n0' }, res: FICHE, reste: null, encore: false })
  assert.deepEqual([dirtyKeys(passee), aVerifier(passee)], [[], []])
  const autre = reducer(remettreApres(true), { type: 'AILLEURS', valeurs: { note: 'liste' } })
  assert.equal('note' in autre.draft, false)                     // une autre valeur part : c'est elle, le dernier geste
})

test('réponse d\'une écriture alors qu\'une autre est en route — aucun doute n\'est levé', () => {
  let s = remettreApres(true)
  s = reducer(s, { type: 'SET_SERVER', res: { id: 7, note: 'collègue' }, encore: true })
  assert.deepEqual(aVerifier(s), ['note'])
  s = reducer(initState({ mode: 'edit', lead: FICHE }), { type: 'AILLEURS', valeurs: { note: 'A', ville: 'Rabat' } })
  s = saisir(s, { note: 'n0' })                                  // retapée ici : le dernier geste
  s = reducer(s, { type: 'AILLEURS_FINI', valeurs: { ville: 'Rabat' }, reste: { note: 'A' }, encore: true, res: { ...FICHE, ville: 'Rabat' } })
  assert.deepEqual(dirtyKeys(s), ['note'])
  assert.deepEqual(clesAEnvoyer(s), [])                          // pas avant la réponse de l'autre
  s = reducer(s, { type: 'AILLEURS_FINI', valeurs: { note: 'A' }, reste: null, encore: false, res: { ...FICHE, note: 'A' } })
  assert.deepEqual(clesAEnvoyer(s), ['note'])
  assert.equal(s.draft.note, 'n0')
})

// Une frappe se juge contre la valeur enregistrée que la fiche TIENT quand elle est faite, jamais contre celle d'un doute ancien.
const DOUTE_ANCIEN = { note: { origine: 'n0', valeurs: ['erreur'], remise: true } }
const rouverteApresCollegue = () => initState({ mode: 'edit', lead: { id: 7, note: 'collègue' }, doutes: DOUTE_ANCIEN })

test('doute ancien, fiche rouverte sur la valeur d\'un collègue — la valeur tapée part, même égale à l\'origine du doute', () => {
  const rouverte = rouverteApresCollegue()
  assert.deepEqual([clesAEnvoyer(rouverte), aVerifier(rouverte)], [[], ['note']])   // sans frappe : relire d'abord
  const tapee = saisir(rouverte, { note: 'n0' })
  assert.deepEqual(clesAEnvoyer(tapee), ['note'])
  assert.deepEqual(aVerifier(tapee), [])
  assert.deepEqual(brouillonAGarder(tapee), { note: 'n0' })
  // La relecture qui suit ne retire pas cette saisie, quoi que le serveur porte.
  for (const note of ['collègue', 'erreur', 'n0']) {
    const relue = reducer(tapee, { type: 'SET_SERVER', res: { id: 7, note } })
    assert.deepEqual(clesAEnvoyer(relue), note === 'n0' ? [] : ['note'])
    assert.equal(getField(relue, 'note'), 'n0')
  }
})

test('doute ancien — retaper la valeur que la fiche tient n\'envoie rien sans relire ; ce que le serveur porte tranche', () => {
  const tenue = saisir(saisir(rouverteApresCollegue(), { note: 'x' }), { note: 'collègue' })
  assert.deepEqual([clesAEnvoyer(tenue), aVerifier(tenue)], [[], ['note']])
  const relue = (note) => reducer(tenue, { type: 'SET_SERVER', res: { id: 7, note } })
  assert.deepEqual(clesAEnvoyer(relue('erreur')), ['note'])      // l'envoi perdu avait été écrit : la valeur voulue repart
  assert.equal(relue('erreur').draft.note, 'collègue')
  assert.deepEqual([clesAEnvoyer(relue('autre')), getField(relue('autre'), 'note')], [[], 'autre'])
})

test('doute, puis le serveur change sous le brouillon — la frappe se juge comme sans doute, contre la valeur tenue', () => {
  let s = reducer(envoyer(saisir(initState({ mode: 'edit', lead: FICHE }), { note: 'erreur' })), { type: 'FLUSH_ERROR', error: 'x', perdue: true })
  s = reducer(s, { type: 'SET_SERVER', res: { id: 7, note: 'collègue' }, encore: true })
  assert.deepEqual(clesAEnvoyer(saisir(s, { note: 'n0' })), ['note'])
  assert.deepEqual([clesAEnvoyer(saisir(s, { note: 'collègue' })), aVerifier(saisir(s, { note: 'collègue' }))], [[], ['note']])
})

test('origine ramenée par la relecture sur une fiche sans geste — gardée comme valeur à vérifier, pas comme saisie', () => {
  const ramenee = reducer(initState({ mode: 'edit', lead: FICHE, doutes: DOUTE_ANCIEN }), { type: 'SET_SERVER', res: { id: 7, note: 'erreur' } })
  assert.deepEqual([ramenee.draft.note, ramenee.restored, clesAEnvoyer(ramenee)], ['n0', true, ['note']])
  assert.deepEqual(brouillonAGarder(ramenee), {})
  assert.deepEqual(doutesAGarder(ramenee), DOUTE_ANCIEN)
  const confirmee = reducer(ramenee, { type: 'CLEAR_RESTORED' })     // « OK » du bandeau : c'est maintenant une saisie
  assert.deepEqual([brouillonAGarder(confirmee), doutesAGarder(confirmee)], [{ note: 'n0' }, {}])
})

test('origine remise pendant qu\'une autre fenêtre envoie encore — gardée avec son repère, jamais comme saisie à la réouverture', () => {
  const VILLE = { id: 7, ville: 'Fès' }
  const remise = saisir(initState({ mode: 'edit', lead: VILLE, restoredDraft: { draft: { ville: 'Agadir' } }, ailleurs: { ville: 'Agadir' } }), { ville: 'Fès' })
  assert.deepEqual([dirtyKeys(remise), clesAEnvoyer(remise)], [['ville'], []])
  const gardes = doutesAGarder(remise)
  assert.deepEqual(gardes, { ville: { origine: 'Fès', valeurs: ['Agadir'], remise: true } })
  // Rouverte depuis une ligne où un collègue a mis « Rabat », l'envoi d'« Agadir » toujours en route.
  const rouverte = initState({
    mode: 'edit', lead: { id: 7, ville: 'Rabat' }, restoredDraft: { draft: brouillonAGarder(remise) }, ailleurs: { ville: 'Agadir' }, doutes: gardes,
  })
  assert.deepEqual([getField(rouverte, 'ville'), clesAEnvoyer(rouverte), aVerifier(rouverte)], ['Fès', [], []])
  const perdu = reducer(rouverte, { type: 'AILLEURS_FINI', valeurs: { ville: 'Agadir' }, res: null, perdue: true, reste: null, encore: false })
  assert.deepEqual([clesAEnvoyer(perdu), aVerifier(perdu)], [[], ['ville']])
  const relue = (ville) => reducer(perdu, { type: 'SET_SERVER', res: { id: 7, ville } })
  assert.deepEqual([clesAEnvoyer(relue('Rabat')), getField(relue('Rabat'), 'ville')], [[], 'Rabat'])   // le collègue garde sa valeur
  assert.deepEqual([clesAEnvoyer(relue('Agadir')), getField(relue('Agadir'), 'ville')], [['ville'], 'Fès'])   // l'envoi avait été écrit
  const ecrit = reducer(rouverte, { type: 'AILLEURS_FINI', valeurs: { ville: 'Agadir' }, res: { id: 7, ville: 'Agadir' }, reste: null, encore: false })
  assert.deepEqual([clesAEnvoyer(ecrit), getField(ecrit, 'ville')], [['ville'], 'Fès'])
})

test('brouillon retrouvé — la réponse d\'une écriture partie d\'ailleurs ne le confirme que pour les champs qu\'elle portait', () => {
  const retrouve = initState({
    mode: 'edit', lead: { id: 7, note: 'n0', ville: 'Fès' }, restoredDraft: { draft: { note: 'n0', ville: 'Rabat' } }, ailleurs: { ville: 'Rabat' },
  })
  const repondu = reducer(retrouve, { type: 'AILLEURS_FINI', valeurs: { ville: 'Rabat' }, res: { id: 7, note: 'n0', ville: 'Rabat' }, reste: null, encore: false })
  assert.deepEqual([clesAEnvoyer(repondu), brouillonAGarder(repondu), repondu.restored], [['note'], { note: 'n0' }, true])
  const relu = reducer(repondu, { type: 'SET_SERVER', res: { id: 7, note: 'n0', ville: 'Rabat' } })   // une LECTURE, elle, le dit enregistré
  assert.deepEqual([clesAEnvoyer(relu), brouillonAGarder(relu)], [[], {}])
})

test('saisie sur une fiche ouverte pendant qu\'une autre fenêtre envoie — la réponse de cet envoi, plus ancienne que la fiche, ne la dit pas enregistrée', () => {
  // La ligne ouverte porte déjà « Cid », écrit par un collègue APRÈS l'envoi de la ville, toujours en route.
  const ouverte = saisir(initState({ mode: 'edit', lead: { id: 7, nom: 'Cid', ville: 'Rabat' }, ailleurs: { ville: 'Rabat' } }), { nom: 'Ali' })
  assert.deepEqual(clesAEnvoyer(ouverte), ['nom'])
  const repondu = reducer(ouverte, { type: 'AILLEURS_FINI', valeurs: { ville: 'Rabat' }, res: { id: 7, nom: 'Ali', ville: 'Rabat' }, reste: null, encore: false })
  assert.deepEqual([clesAEnvoyer(repondu), brouillonAGarder(repondu)], [['nom'], { nom: 'Ali' }])
  const relu = (nom) => reducer(repondu, { type: 'SET_SERVER', res: { id: 7, nom, ville: 'Rabat' } })   // seule une LECTURE dit ce que le serveur a
  assert.deepEqual([clesAEnvoyer(relu('Cid')), clesAEnvoyer(relu('Ali'))], [['nom'], []])
})

test('brouillon retrouvé égal à la ligne ouverte — son envoi perdu n\'en fait pas une valeur remise, la relecture ne l\'efface pas', () => {
  // La ligne est ancienne : le serveur porte « Cid », écrit par un collègue, que la personne voyait en tapant « Ali ».
  const retrouve = reducer(initState({ mode: 'edit', lead: { id: 7, nom: 'Ali' }, restoredDraft: { draft: { nom: 'Ali' } } }), { type: 'CLEAR_RESTORED' })
  assert.deepEqual(clesAEnvoyer(retrouve), ['nom'])
  const perdu = reducer(reducer(retrouve, { type: 'FLUSH_START' }), { type: 'FLUSH_ERROR', error: 'réseau', perdue: true })
  assert.deepEqual([clesAEnvoyer(perdu), aVerifier(perdu)], [['nom'], []])
  const relu = reducer(perdu, { type: 'SET_SERVER', res: { id: 7, nom: 'Cid' } })
  assert.deepEqual([clesAEnvoyer(relu), getField(relu, 'nom'), relu.doutes], [['nom'], 'Ali', {}])
})

test('valeur à confirmer dont l\'envoi se perd ou vole encore — gardée comme saisie, la fiche rouverte la renvoie', () => {
  const retrouve = reducer(initState({ mode: 'edit', lead: { id: 7, nom: 'Ali' }, restoredDraft: { draft: { nom: 'Ali' } } }), { type: 'CLEAR_RESTORED' })
  const enVol = reducer(retrouve, { type: 'FLUSH_START' })
  const perdu = reducer(enVol, { type: 'FLUSH_ERROR', error: 'réseau', perdue: true })
  for (const fermee of [enVol, perdu]) {
    assert.deepEqual([brouillonAGarder(fermee), doutesAGarder(fermee, true)], [{ nom: 'Ali' }, {}])
    const rouverte = initState({ mode: 'edit', lead: { id: 7, nom: 'Ali' }, restoredDraft: { draft: brouillonAGarder(fermee) }, doutes: doutesAGarder(fermee, true) })
    assert.deepEqual([getField(rouverte, 'nom'), clesAEnvoyer(rouverte), aVerifier(rouverte)], ['Ali', ['nom'], []])
  }
})

test('origine remise pendant son propre envoi encore en route — gardée avec son repère, jamais comme saisie à la réouverture', () => {
  const VILLE = { id: 7, ville: 'Fès' }
  const parti = reducer(saisir(initState({ mode: 'edit', lead: VILLE }), { ville: 'Agadir' }), { type: 'FLUSH_START' })
  const remise = saisir(parti, { ville: 'Fès' })
  const gardes = doutesAGarder(remise)
  assert.deepEqual([brouillonAGarder(remise), gardes], [{ ville: 'Fès' }, { ville: { origine: 'Fès', valeurs: ['Agadir'], remise: true } }])
  // Fiche refermée, puis rouverte depuis une ligne où un collègue a mis « Rabat », l'envoi d'« Agadir » toujours en route.
  const rouverte = initState({
    mode: 'edit', lead: { id: 7, ville: 'Rabat' }, restoredDraft: { draft: brouillonAGarder(remise) }, ailleurs: { ville: 'Agadir' }, doutes: gardes,
  })
  assert.deepEqual([getField(rouverte, 'ville'), clesAEnvoyer(rouverte), aVerifier(rouverte)], ['Fès', [], []])
  const perdu = reducer(rouverte, { type: 'AILLEURS_FINI', valeurs: { ville: 'Agadir' }, res: null, perdue: true, reste: null, encore: false })
  const relue = (ville) => reducer(perdu, { type: 'SET_SERVER', res: { id: 7, ville } })
  assert.deepEqual([clesAEnvoyer(relue('Rabat')), getField(relue('Rabat'), 'ville')], [[], 'Rabat'])   // le collègue garde sa valeur
  assert.deepEqual([clesAEnvoyer(relue('Agadir')), getField(relue('Agadir'), 'ville')], [['ville'], 'Fès'])   // l'envoi avait été écrit
})

test('réponse d\'une écriture rangée AVANT la fiche tenue — la fiche tenue reste, l\'origine retapée ne part pas', () => {
  // « Rabat » est parti d'une fiche refermée ; un collègue a remis « Fès » ensuite ; la ligne ouverte, plus récente, le montre.
  const ouverte = initState({
    mode: 'edit', lead: { id: 7, ville: 'Fès', date_modification: 'a++' }, restoredDraft: { draft: { ville: 'Rabat' } }, ailleurs: { ville: 'Rabat' },
  })
  const remise = saisir(ouverte, { ville: 'Fès' })
  const fini = (res) => reducer(remise, { type: 'AILLEURS_FINI', valeurs: { ville: 'Rabat' }, res, reste: null, encore: false })
  const ancienne = fini({ id: 7, ville: 'Rabat', date_modification: 'a+' })
  assert.deepEqual([clesAEnvoyer(ancienne), aVerifier(ancienne), ancienne.server.ville, ancienne.server.date_modification], [[], [], 'Fès', 'a++'])
  // La même réponse, plus récente que la fiche tenue : le serveur porte « Rabat », « Fès » est à renvoyer.
  const recente = fini({ id: 7, ville: 'Rabat', date_modification: 'a+++' })
  assert.deepEqual([clesAEnvoyer(recente), recente.server.ville], [['ville'], 'Rabat'])
})
