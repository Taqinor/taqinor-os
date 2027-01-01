// QX12 — Notification/Dashboard deep-links that actually land: DevisList must
// read ?devis=<pk> (highlight/scroll to that quote) AND ?statut=<key>
// (pre-set the filter) on mount. Verified against the SOURCE (no node_modules
// installed in this worktree/lane — same convention as MesActivitesPage.test.mjs
// / SigneDialog.test.mjs).
//   node --test src/pages/ventes/DevisListDeepLinks.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { lireSourcesDevisList } from './devisList/lireSources.mjs'

// SPL203 — DevisList.jsx + devisList/*.{js,jsx} (le code suit ses déplacements).
const SRC = lireSourcesDevisList()

test('QX12 : statutFilter se pré-règle depuis ?statut= au montage', () => {
  const block = SRC.slice(
    SRC.indexOf('const [statutFilter, setStatutFilter] = useState('),
    SRC.indexOf('const [query, setQuery]'))
  assert.match(block, /searchParams\.get\('statut'\)/)
  // Une valeur inconnue retombe sur 'tous' (jamais un filtre cassé/vide).
  assert.match(block, /return s && \(s === 'tous' \|\| STATUT_DISPLAY\[s\]\) \? s : 'tous'/)
})

test('QX12 : highlightId se lit dans ?devis= à CHAQUE rendu (lot 8 : le devis ouvert vit dans l\'adresse)', () => {
  assert.match(SRC, /const highlightId = entier\(searchParams\.get\('devis'\)\)/)
  // Un identifiant illisible ne désigne aucun devis.
  assert.match(SRC, /const entier = \(v\) => \(\/\^\\d\+\$\/\.test\(v \?\? ''\) && Number\(v\) > 0 \? Number\(v\) : null\)/)
})

test('QX12 : un effet fait défiler jusqu\'à la ligne ciblée une fois les devis chargés', () => {
  assert.match(SRC, /if \(!highlightId \|\| loading \|\| defile\.current === highlightId\) return/)
  assert.match(SRC, /getElementById\(`devis-row-\$\{highlightId\}`\)/)
  assert.match(SRC, /scrollIntoView/)
})

test('QX12 : chaque ligne du tableau porte un id DOM stable devis-row-<id>', () => {
  assert.match(SRC, /<tr id=\{`devis-row-\$\{d\.id\}`\}/)
})

test('QX12 : la ligne ciblée est visuellement distinguée (surbrillance)', () => {
  const trBlock = SRC.slice(
    SRC.indexOf('<tr id={`devis-row-${d.id}`}'),
    SRC.indexOf('<tr id={`devis-row-${d.id}`}') + 300)
  assert.match(trBlock, /highlightId === d\.id/)
})
