// OFFGRID (ajout produit onduleur hors réseau) — verrou de régression pour le
// contrôle « Raccordement » de DevisGenerator.jsx : même patron « lecture de
// source » que generateurOptions.apx16.test.mjs / dimensionnementKwc.ez5.test.mjs
// (le fichier est trop lourd — ~5000 lignes, wiring API/Redux/Radix — pour un
// rendu React Testing Library fiable à écrire SANS pouvoir l'exécuter ici ;
// cette garde vérifie directement le code livré plutôt que de simuler un DOM).
//
// Contrat vérifié :
//   1. le contrôle « Raccordement » existe, à deux choix, DÉFAUT « Raccordé au
//      réseau » (byte-identique à l'historique) ;
//   2. le sélecteur Scénario est désactivé (jamais retiré du DOM) quand
//      `horsReseau` est vrai — un système hors réseau n'a qu'une option ;
//   3. `composeLocalement`/`handleAutoFill` routent vers la composition
//      hors réseau (`offgrid: horsReseau || undefined`, jamais la branche
//      L-2OPT ni la garde industriel/commercial qui viderait la batterie) ;
//   4. le dry-run serveur porte `hors_reseau: true` quand le contrôle est activé ;
//   5. `validate()` compte un onduleur hors réseau comme un onduleur (devis
//      hors réseau enregistrable sans ligne hybride factice) ;
//   6. le défaut dérive du lead (`raccordement === 'aucun'`), protégé par un
//      drapeau « touché » — jamais réécrit après un choix manuel du vendeur.
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { lireSourceGenerateur } from './DevisGeneratorSource.js'
import { equipementSolaireDesLignes } from '../../features/ventes/quote/gardeComposition.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const gen = lireSourceGenerateur()

test('contrôle « Raccordement » : deux choix, id stable, importe la garde de composition', () => {
  // Lot 11 : la classification onduleur vit dans `gardeComposition.js` (testée par comportement ci-dessous).
  assert.match(gen, /equipementSolaireDesLignes/)
  assert.match(gen, /<Label htmlFor="gen-raccordement">Raccordement<\/Label>/)
  assert.match(gen, /<SelectTrigger id="gen-raccordement">/)
  assert.match(gen, /<SelectItem value="reseau">Raccordé au réseau<\/SelectItem>/)
  assert.match(gen, /<SelectItem value="hors_reseau">Hors réseau \(site isolé\)<\/SelectItem>/)
})

test('état : `horsReseau` démarre à `false` (défaut byte-identique), avec son drapeau « touché »', () => {
  assert.match(gen, /const \[horsReseau, setHorsReseau\] = useState\(false\)/)
  assert.match(gen, /const \[horsReseauTouched, setHorsReseauTouched\] = useState\(false\)/)
})

test('le Select Raccordement pose `horsReseauTouched` avant `horsReseau` (choix manuel jamais réécrit)', () => {
  assert.match(gen,
    /value=\{horsReseau \? 'hors_reseau' : 'reseau'\}[\s\S]{0,120}?onValueChange=\{\(v\) => \{[\s\S]{0,80}?setHorsReseauTouched\(true\)[\s\S]{0,80}?setHorsReseau\(v === 'hors_reseau'\)/)
})

test('le sélecteur Scénario est désactivé (jamais retiré du DOM) en hors réseau', () => {
  assert.match(gen,
    /<Select value=\{scenario\} onValueChange=\{onScenarioChange\} disabled=\{horsReseau\}>/)
})

test('défaut dérivé du lead : raccordement === \'aucun\' → horsReseau, protégé par horsReseauTouched', () => {
  assert.match(gen,
    /if \(!horsReseauTouched\) setHorsReseau\(lead\.raccordement === 'aucun'\)/)
})

test('CIQ126 — plus aucune composition JavaScript : le hors réseau ne passe que par le dry-run serveur', () => {
  // `composeLocalement` (et sa garde indus/commercial qui vidait batterie et
  // hybride) est supprimé : le résidentiel compose au serveur (hors_reseau),
  // le C&I au moteur C&I serveur.
  assert.doesNotMatch(gen, /const composeLocalement|offgrid: horsReseau \|\| undefined/)
  assert.doesNotMatch(gen,
    /if \(!horsReseau && \(modeInstallation === 'industriel' \|\| modeInstallation === 'commercial'\)\) \{/)
})

test('dry-run serveur : `hors_reseau: true` envoyé quand horsReseau est actif, jamais dimensionnement_avec', () => {
  assert.match(gen, /if \(horsReseau\) body\.hors_reseau = true/)
  assert.match(gen,
    /if \(!horsReseau && \(scenario === SCENARIO_LES_DEUX \|\| scenario === SCENARIO_AVEC\)\) \{/)
})

test('validate() : un onduleur hors réseau compte comme onduleur (devis hors réseau enregistrable seul)', () => {
  // Comportement (la garde de `validate()` : `equipementSolaireDesLignes`), pas une regex sur le source.
  const offgrid = [{ produit: 1, designation: 'Onduleur hors réseau 5 kW' }]
  assert.equal(equipementSolaireDesLignes(offgrid, []).hasInverter, true)
  const offgridRole = [{ produit: 2, designation: 'Coffret Beta', role_devis: 'onduleur_offgrid' }]
  assert.equal(equipementSolaireDesLignes(offgridRole, []).hasInverter, true)
  const accessoire = [{ produit: 3, designation: 'Câble solaire 6 mm²', role_devis: 'accessoires' }]
  assert.equal(equipementSolaireDesLignes(accessoire, []).hasInverter, false)
})

test('brouillon local : horsReseau est sauvegardé/restauré comme accessoiresOnly (même patron d\'état)', () => {
  assert.match(gen, /prixCible, remiseMax, accessoiresOnly, horsReseau, horsReseauTouched,/)
  assert.match(gen,
    /if \(d\.horsReseau != null\) \{ setHorsReseau\(d\.horsReseau\); setHorsReseauTouched\(true\) \}/)
})

test('les gardes de saisie du générateur restent intactes (noValidate, jamais de snap)', () => {
  assert.match(gen, /<form id="gen-form"[\s\S]{0,200}?noValidate/)
  assert.doesNotMatch(gen, /step="0\.\d+"/)
})

// ── Incident fondateur 01/09 round 2 — « Composition libre » en évidence ────
// L'échappatoire accessoiresOnly était étiquetée « accessoires seuls » et
// enfouie dans LigneTable : ce bloc verrouille sa reprise en haut de l'écran
// (même state, même clé de brouillon), à côté de Raccordement/Scénario.
test('« Composition libre » : Switch en évidence à côté de Raccordement/Scénario, même state accessoiresOnly', () => {
  assert.match(gen, /Switch,/) // importé depuis '../../ui'
  assert.match(gen,
    /<Switch id="gen-composition-libre" checked=\{accessoiresOnly\}\s*\n\s*onCheckedChange=\{setAccessoiresOnly\} \/>/)
  assert.match(gen, /Composition libre \(aucun panneau\/onduleur imposé\)/)
})

test('validate() : les hints d\'échappatoire citent « Composition libre » (libellé aligné, jamais l\'ancien texte)', () => {
  const hints = gen.match(/ou cochez '[\s\S]{0,40}?« Composition libre »\.'/g) ?? []
  assert.equal(hints.length, 2, 'les DEUX hints (pompage + panneau/onduleur) doivent citer « Composition libre »')
  assert.doesNotMatch(gen, /avenant \/ accessoires seuls/)
})

// ── MODE_OPTIONS / sizingReducer MODES : contrat gardé, jamais une valeur ────
// hors réseau n'y a été ajoutée (ce n'est PAS un marché, c'est un raccordement).
test('MODE_OPTIONS reste à 4 valeurs — hors réseau n\'y ajoute JAMAIS de marché', () => {
  const m = gen.match(/const MODE_OPTIONS = \[([\s\S]*?)\]/)
  assert.ok(m, 'MODE_OPTIONS introuvable')
  const entries = m[1].match(/value: '\w+'/g) ?? []
  assert.deepEqual(entries, [
    "value: 'residentiel'", "value: 'industriel'",
    "value: 'commercial'", "value: 'agricole'",
  ])
})
