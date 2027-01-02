// APX11 — L'identité Ventes atteint ses écrans de flux.
// Vérification STRUCTURELLE (node --test, sans jsdom) : avant APX11, `brass`
// (l'accent du module déclaré dans `features/ventes/module.config.jsx`)
// n'apparaissait que dans le générateur ; les 5 écrans de flux utilisaient le
// vieux `<div className="page-header"><h2>`, sans icône ni accent. Ce test
// verrouille les 3 acquis :
//   1. plus AUCUN en-tête legacy dans pages/ventes/ ;
//   2. les écrans de flux passent par l'en-tête unique `ui/PageHeader` (VX28) ;
//   3. l'accent vient de la source UNIQUE `features/ventes/accent.js`, jamais
//      d'une couleur en dur (donc lisible clair ET sombre).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { fichiersPagesVentes } from './fichiersPagesVentes.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const read = (f) => readFileSync(path.join(__dirname, f), 'utf8')
// ENF19 — l'en-tête Ventes (PageHeader + accent laiton) est un composant unique.
const ENTETE = read('../../features/ventes/EnteteVentes.jsx')

// Les 5 écrans de FLUX nommés par la tâche + les 4 autres pages du dossier :
// la clause « zéro en-tête legacy dans pages/ventes/ » vaut pour tout le dossier.
// SPL206 — l'en-tête de la liste des devis vit dans devisList/DevisListChrome.jsx,
// celui des factures dans factureList/EnteteFactures.jsx.
const FLUX = [
  'devisList/DevisListChrome.jsx', 'DevisGenerator.jsx', 'factureList/EnteteFactures.jsx',
  'RelancesPage.jsx', 'BonCommandeList.jsx',
]

test('plus aucun en-tête legacy dans pages/ventes/', () => {
  const offenders = []
  // SPL206/SPL211 — devisList/ et factureList/ (fichiers extraits) sont balayés aussi.
  for (const f of fichiersPagesVentes()) {
    if (!f.endsWith('.jsx') || f.includes('.test.')) continue
    if (/className="page-header/.test(read(f))) offenders.push(f)
  }
  assert.deepEqual(offenders, [], `en-tête legacy encore présent : ${offenders.join(', ')}`)
})

test('les 5 écrans de flux rendent l’en-tête unique ui/PageHeader (VX28)', () => {
  for (const f of FLUX) {
    const src = read(f)
    // SPL206 — un niveau de plus pour devisList/DevisListChrome.jsx.
    assert.match(src, /import EnteteVentes from '(\.\.\/)+features\/ventes\/EnteteVentes'/, `${f} : import manquant`)
    assert.match(src, /<EnteteVentes\b/, `${f} : EnteteVentes non rendu`)
  }
  assert.match(ENTETE, /import \{ PageHeader \} from '\.\.\/\.\.\/ui\/PageHeader'/)
  assert.match(ENTETE, /<PageHeader\b/)
})

test('l’accent Ventes vient de la source unique, jamais d’une couleur en dur', () => {
  const accent = read('../../features/ventes/accent.js')
  // La teinte est une VARIABLE de thème (--module-accent-brass), donc elle
  // suit clair/sombre — le patron déjà utilisé par Sidebar/Header/HomeMenu.
  assert.match(accent, /'--module-accent':\s*'var\(--module-accent-brass\)'/)
  assert.match(ENTETE, /style=\{VENTES_ACCENT_STYLE\}/)
  for (const f of FLUX) {
    const src = read(f)
    assert.match(src, /<EnteteVentes\b/, `${f} : accent de module absent`)
    // Aucun hex posé à la main dans le style de l'en-tête.
    assert.doesNotMatch(src, /'--module-accent':\s*'#/, `${f} : couleur en dur`)
  }
})

test('l’icône du module accompagne le titre, sauf sur les listes dessinées sans elle', () => {
  // Maquette L5 Ventes : le titre des factures est nu.
  for (const f of FLUX.filter((x) => x !== 'factureList/EnteteFactures.jsx')) {
    assert.match(read(f), /<EnteteVentes[\s\S]{0,400}?icon=\{/, `${f} : icône absente`)
  }
})
