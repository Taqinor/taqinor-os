// Nouveau fichier car : aucun test ne fige la LISTE de ce que `draftCore.js` exporte. Avant de ranger le module
// (L5F-204 : règles par section sorties ; L5F-208 : code mort retiré), cette liste est figée : un nom qui disparaît ou
// change de nature rend ce test rouge et le nomme. Les composants de la fiche importent ces noms depuis `draftCore.js`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as coeur from './draftCore.js'
import * as regles from './reglesSections.js'

// [nom, nature] — 'function' ou 'object' (constantes : listes, tables), 'string' pour une constante texte.
// L5F-208 : `sectionCoeurKeys` retiré (lu par deux tests seulement ; ils lisent `sectionCoeurGroupes`).
const EXPORTS = [
  ['CHAMPS_ENSEMBLE', 'object'],
  ['CHAMPS_SITE', 'object'],
  ['CLES_DETAIL_CALCULEES', 'object'],
  ['CLES_EMBARQUEES_RETRIEVE', 'object'],
  ['CLES_SANS_CHAMP', 'object'],
  ['PERIODICITES_FACTURE', 'object'],
  ['REPRISES_MS', 'object'],
  ['SECTION_FIELDS', 'object'],
  ['SECTION_TRAVAIL', 'string'],
  ['SEGMENTS_PRO', 'object'],
  ['TRACKED_KEYS', 'object'],
  ['WEB_ORIGIN_FIELDS', 'object'],
  ['WEB_QUESTIONNAIRE_STRUCTURED_FIELDS', 'object'],
  ['applyFlushSuccess', 'function'],
  ['buildCreateDefaults', 'function'],
  ['canonEq', 'function'],
  ['champsMisEnCause', 'function'],
  ['champsSiteAPoser', 'function'],
  ['chargeCreation', 'function'],
  ['clesAEnvoyer', 'function'],
  ['clesEcartees', 'function'],
  ['clesEnConflit', 'function'],
  ['conflitsAMontrer', 'function'],
  ['currentFields', 'function'],
  ['default', 'function'],
  ['delaiAvantEnvoi', 'function'],
  ['dirtyKeys', 'function'],
  ['erreurEnAttente', 'function'],
  ['estValeurWebRenseignee', 'function'],
  ['etatChampSite', 'function'],
  ['etatEnregistrement', 'function'],
  ['factureAuMois', 'function'],
  ['fusionnerServeur', 'function'],
  ['getField', 'function'],
  ['groupeDe', 'function'],
  ['hasWebQuestionnaireData', 'function'],
  ['initState', 'function'],
  ['isDirty', 'function'],
  ['isEmpty', 'function'],        // L5F-204 : ajouté, lu par `reglesSections.js`
  ['isNumericLike', 'function'],  // L5F-204 : ajouté, lu par `reglesSections.js`
  ['isSuggested', 'function'],
  ['leadOppose', 'function'],
  ['plusAncienne', 'function'],
  ['poserServeur', 'function'],
  ['reducer', 'function'],
  ['resteAEnvoyer', 'function'],
  ['sectionAutoRepliee', 'function'],
  ['sectionCoeurGroupes', 'function'],
  ['sectionEstVide', 'function'],
  ['signatureCharge', 'function'],
  ['toPayload', 'function'],
  ['trierSaisie', 'function'],
  ['usersAvecResponsable', 'function'],
  ['versionDe', 'function'],
]

test('draftCore — la liste des exports et leur nature ne bougent pas', () => {
  assert.deepEqual(Object.keys(coeur).sort().map((k) => [k, typeof coeur[k]]), EXPORTS)
})

// L5F-204 — les règles par section vivent dans `reglesSections.js` ; `draftCore.js` sert les MÊMES objets (pas une copie).
test('reglesSections — chaque règle est servie à l\'identique par draftCore', () => {
  const noms = Object.keys(regles)
  assert.ok(noms.length >= 15)
  for (const nom of noms) assert.equal(coeur[nom], regles[nom], nom)
})

// E-4 — les composants lisent ces règles à leur source, pas à travers `draftCore.js`.
test('les composants importent les règles par section depuis reglesSections.js', () => {
  const FICHIERS = [
    'BandeauxIdentite.jsx', 'BlocEnergie.jsx', 'SectionsPane.jsx', 'SectionsFiche.jsx', 'registreSections.js',
    'sections/SectionContact.jsx', 'sections/SectionDivers.jsx', 'missingFields.js', 'reglesEnergie.js',
    'groupesFiche.js', 'useSaisieFacture.js',
  ]
  const fautes = []
  for (const fichier of FICHIERS) {
    const source = readFileSync(new URL(fichier, import.meta.url), 'utf8')
    for (const [, liste] of source.matchAll(/import\s*\{([^}]*)\}\s*from\s*'\.\.?\/draftCore(?:\.js)?'/g)) {
      for (const nom of liste.split(',').map((n) => n.trim()).filter((n) => n in regles)) fautes.push(`${fichier} : ${nom}`)
    }
  }
  assert.deepEqual(fautes, [])
})

test('L5F-211 : les segments professionnels sont UNE seule liste, celle du guide d’appel', async () => {
  const guide = await import('../relances/appelGuidance.js')
  assert.equal(regles.SEGMENTS_PRO, guide.SEGMENTS_PRO)
  assert.equal(coeur.SEGMENTS_PRO, guide.SEGMENTS_PRO)
})
