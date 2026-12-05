// VT10 — tests des helpers PURS de la visite technique. Les objets utilisés
// ici copient EXACTEMENT la forme du contrat committé
// `apps/crm/contract_samples/visite_terrain.json` (PACT10, garde
// check_api_shapes.py) : mêmes clés, mêmes natures.
//   node --test src/pages/visites/visiteHelpers.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  trierCategories, progressionPhotos, manquantsMesures, manquantsPhotos,
  whatsappUrl, mapsUrl, labelQualification, ligneQualification, QUALIFICATION_DEFAULTS,
  MESURES_SCHEMA, schemaMesures, formDepuisValeurs, payloadDepuisForm, heureServeur,
} from './visiteHelpers.js'

const CHECKLIST = [
  {
    categorie: 'general', libelle: 'Général',
    slots: [{ code: 'general_facade', libelle: 'Façade', guide: '', requis: true, min_photos: 1, etat: 'manquant', photos: [] }],
  },
  {
    categorie: 'toiture', libelle: 'Toiture',
    slots: [
      { code: 'toiture_vue_generale', libelle: 'Vue générale', guide: '', requis: true, min_photos: 2, etat: 'ok', photos: [{ id: 1 }] },
      {
        code: 'toiture_obstacles', libelle: 'Obstacles', guide: '', requis: true, min_photos: 1, etat: 'a_refaire',
        photos: [{ id: 2, a_refaire: true, motif_refaire: 'Photo floue — reprendre.' }],
      },
    ],
  },
  {
    categorie: 'cheminement', libelle: 'Cheminement',
    slots: [{ code: 'cheminement_parcours', libelle: 'Parcours', guide: '', requis: false, min_photos: 1, etat: 'manquant', photos: [] }],
  },
]

const COMPLETUDE = {
  complet: false,
  manquants: [
    { type: 'photo', categorie: 'tableau', code: 'tableau_ouvert', libelle: 'Tableau ouvert' },
    { type: 'photo_a_refaire', categorie: 'toiture', code: 'toiture_obstacles', libelle: 'Obstacles et ombrages' },
    { type: 'mesure', categorie: 'local_onduleur', code: 'largeur_mur_cm', libelle: 'Largeur du mur libre (cm)' },
  ],
}

test('trierCategories — remet toiture -> tableau -> local_onduleur -> cheminement -> general dans l’ordre du wizard', () => {
  const ordre = trierCategories(CHECKLIST).map((c) => c.categorie)
  assert.deepEqual(ordre, ['toiture', 'cheminement', 'general'])
})

test('trierCategories — garde une catégorie inconnue du serveur À LA FIN plutôt que de la perdre', () => {
  const avecInconnue = [...CHECKLIST, { categorie: 'exotique', libelle: 'Exotique', slots: [] }]
  const ordre = trierCategories(avecInconnue).map((c) => c.categorie)
  assert.equal(ordre[ordre.length - 1], 'exotique')
})

test('trierCategories — rend un tableau vide sans planter sur une entrée absente/invalide', () => {
  assert.deepEqual(trierCategories(null), [])
  assert.deepEqual(trierCategories(undefined), [])
})

test('progressionPhotos — compte les slots requis en état ok sur le total des slots requis (jamais les optionnels)', () => {
  // requis : general_facade (manquant), toiture_vue_generale (ok), toiture_obstacles (a_refaire) = 3
  // cheminement_parcours est optionnel -> exclu du total
  assert.deepEqual(progressionPhotos(CHECKLIST), { done: 1, total: 3 })
})

test('manquantsMesures — ne garde que type=mesure, lecture directe (jamais recalculé)', () => {
  assert.deepEqual(manquantsMesures(COMPLETUDE), [
    { type: 'mesure', categorie: 'local_onduleur', code: 'largeur_mur_cm', libelle: 'Largeur du mur libre (cm)' },
  ])
})

test('manquantsPhotos — garde photo ET photo_a_refaire', () => {
  assert.deepEqual(manquantsPhotos(COMPLETUDE).map((m) => m.type), ['photo', 'photo_a_refaire'])
})

test('manquants* — rendent un tableau vide sans completude', () => {
  assert.deepEqual(manquantsMesures(null), [])
  assert.deepEqual(manquantsPhotos(undefined), [])
})

test('whatsappUrl — construit un lien wa.me depuis un numéro E164', () => {
  assert.equal(whatsappUrl('+212600000000'), 'https://wa.me/212600000000')
})

test('whatsappUrl — renvoie null sans numéro exploitable', () => {
  assert.equal(whatsappUrl(''), null)
  assert.equal(whatsappUrl(null), null)
})

test('mapsUrl — construit un lien Maps depuis lat/lng', () => {
  assert.equal(mapsUrl(33.4589, -7.6528), 'https://www.google.com/maps/search/?api=1&query=33.4589,-7.6528')
})

test('mapsUrl — renvoie null sans coordonnées', () => {
  assert.equal(mapsUrl(null, null), null)
})

test('QUALIFICATION_DEFAULTS — un défaut par question, exactement les clés du contrat', () => {
  assert.deepEqual(QUALIFICATION_DEFAULTS, {
    temperature: 'tiede', devis: 'convient', decideur: 'seul', frein: 'aucun',
    declencheur: 'economies', rappel: 'demain_matin',
  })
})

test('labelQualification — mappe une valeur connue vers son libellé FR', () => {
  assert.equal(labelQualification('temperature', 'chaud'), 'Chaud — prêt à signer')
  assert.equal(labelQualification('frein', 'compare'), 'Compare d’autres devis')
})

test('labelQualification — repli sur la valeur brute si hors schéma (jamais avalée)', () => {
  assert.equal(labelQualification('temperature', 'exotique'), 'exotique')
  assert.equal(labelQualification('champ_inconnu', 'x'), 'x')
})

test('labelQualification — repli sur « — » sans valeur du tout', () => {
  assert.equal(labelQualification('temperature', null), '—')
  assert.equal(labelQualification('temperature', undefined), '—')
})

test('ligneQualification — une ligne compacte « · »-séparée des 6 libellés choisis', () => {
  const qualification = {
    temperature: 'chaud', devis: 'convient', decideur: 'seul',
    frein: 'aucun', declencheur: 'economies', rappel: 'demain_matin',
  }
  assert.equal(
    ligneQualification(qualification),
    'Chaud — prêt à signer · Le devis convient · Seul · Aucun · Les économies · Demain matin',
  )
})

test('ligneQualification — chaîne vide sans qualification enregistrée (jamais un texte inventé)', () => {
  assert.equal(ligneQualification(null), '')
  assert.equal(ligneQualification(undefined), '')
})

// ERR-QAH-VISITES-COUVERTURE-ENUM-SANS-AFFORDANCE (qa-explorer 28/09/2026) —
// « Type de couverture » et « État de la couverture » étaient des champs
// texte libres (type: 'text', aucune option) alors que le serveur
// (apps/visites/visite_checklist.py) n'accepte que des codes fermés : un
// technicien tapait « Tuile »/« Bon état » et se faisait refuser sans jamais
// voir les valeurs permises. Ils doivent être des listes, comme
// « Orientation » — mêmes codes EXACTS que le serveur (jamais un libellé
// inventé qui divergerait du contrat).
test('MESURES_SCHEMA.toiture — type_couverture est une liste des codes serveur', () => {
  const champ = MESURES_SCHEMA.toiture.find((c) => c.key === 'type_couverture')
  assert.equal(champ.type, 'select')
  assert.deepEqual(
    champ.options.map((o) => o.value),
    ['tuile', 'tole', 'bac_acier', 'beton', 'fibrociment', 'autre'],
  )
})

test('MESURES_SCHEMA.toiture — etat_couverture est une liste des codes serveur', () => {
  const champ = MESURES_SCHEMA.toiture.find((c) => c.key === 'etat_couverture')
  assert.equal(champ.type, 'select')
  assert.deepEqual(champ.options.map((o) => o.value), ['bon', 'moyen', 'mauvais'])
})

test('valeurVersPayload — un booléen requis jamais répondu part null', () => {
  // ACVI56 — `Boolean(undefined) === false` sortait le champ des manquants et le
  // calepinage lisait « non » : jamais répondu reste null, à l'aller-retour aussi.
  const schema = schemaMesures('local_onduleur', 'toiture')
  const vierge = payloadDepuisForm(schema, formDepuisValeurs(schema, {}))
  assert.equal(vierge.local_abrite, null)
  assert.equal(vierge.local_ventile, null)
  const repondu = formDepuisValeurs(schema, { local_abrite: true, local_ventile: false })
  assert.equal(repondu.local_abrite, 'oui')
  assert.equal(repondu.local_ventile, 'non')
  const payload = payloadDepuisForm(schema, repondu)
  assert.equal(payload.local_abrite, true)
  assert.equal(payload.local_ventile, false)
})

test('AVIS328 — « non mesurable » coupe son champ ; la pompe se masque sur « Non » ; clés inchangées', () => {
  const eau = MESURES_SCHEMA.point_eau
  const rang = (cle) => eau.findIndex((c) => c.key === cle)
  assert.equal(eau[rang('niveau_statique_m')].desactiveSi, 'niveau_non_mesurable')
  assert.equal(eau[rang('debit_mesure_m3h')].desactiveSi, 'debit_non_mesurable')
  assert.deepEqual(eau.map((c) => c.key).sort(), [
    'bassin_volume_m3', 'debit_mesure_m3h', 'debit_methode', 'debit_non_mesurable', 'diametre_conduite_mm',
    'diametre_tubage_mm', 'hauteur_refoulement_m', 'longueur_conduite_m', 'niveau_dynamique_m',
    'niveau_non_mesurable', 'niveau_statique_m', 'profondeur_forage_m', 'source_eau',
  ])
  const pompe = MESURES_SCHEMA.pompe_existante
  assert.deepEqual(pompe.map((c) => c.key), [
    'pompe_presente', 'pompe_actuelle_type', 'pompe_actuelle_cv', 'pompe_actuelle_kw', 'tension_v', 'alimentation',
  ])
  for (const champ of pompe.slice(1)) assert.deepEqual(champ.masqueSi, ['pompe_presente', 'non'], champ.key)
})

test('AVIS328 (T2) — `aEffacer` : un champ qui vient de se masquer part à null une fois', () => {
  const schema = MESURES_SCHEMA.pompe_existante
  const out = payloadDepuisForm(schema, { pompe_presente: 'non', pompe_actuelle_cv: '' }, new Set(['pompe_actuelle_cv']))
  assert.equal(out.pompe_actuelle_cv, null)
  assert.equal(Object.hasOwn(out, 'tension_v'), false)
})

test('AVIS328 (T2) — un champ masqué (masqueSi) n’est pas envoyé, ni null ni son ancienne valeur', () => {
  const schema = MESURES_SCHEMA.pompe_existante
  const masque = payloadDepuisForm(schema, { pompe_presente: 'non', pompe_actuelle_cv: '5', tension_v: '380' })
  assert.equal(masque.pompe_presente, false)
  for (const cle of ['pompe_actuelle_type', 'pompe_actuelle_cv', 'pompe_actuelle_kw', 'tension_v', 'alimentation']) {
    assert.equal(Object.hasOwn(masque, cle), false, `${cle} masqué ne doit pas partir`)
  }
  const visible = payloadDepuisForm(schema, { pompe_presente: 'oui', pompe_actuelle_cv: '5' })
  assert.equal(visible.pompe_actuelle_cv, 5)
  assert.equal(Object.hasOwn(visible, 'tension_v'), true)
})
test('AVIS47 (T2) — « En route depuis HH:MM » sort à l’heure de Casablanca, quel que soit le fuseau du poste', () => {
  // Date d'été 2026 (Casablanca UTC+1 pour TOUTES les tzdata, avant comme après
  // le décret 2.26.530) : le test ne dépend pas de la version ICU du poste.
  const avant = process.env.TZ
  try {
    process.env.TZ = 'Europe/Paris'
    assert.equal(heureServeur('2026-06-05T08:00:00+00:00'), '09:00')
    process.env.TZ = 'America/New_York'
    assert.equal(heureServeur('2026-06-05T08:00:00+00:00'), '09:00')
    assert.equal(heureServeur(null), '')
  } finally {
    if (avant === undefined) delete process.env.TZ
    else process.env.TZ = avant
  }
})
