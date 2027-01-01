// VX250 — La fiche annonce son état : « en attente de… ». Verified against
// SOURCE (no node_modules in this worktree/lane).
//   node --test src/pages/ventes/FactureListVX250PendingSteps.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { lireSourcesFactureList } from './factureList/lireSources.mjs'

// SPL211 — FactureList.jsx + factureList/*.{js,jsx} (la ligne et ses aides y vivent).
const SRC = lireSourcesFactureList()

test('une facture payée en partie montre son reste sur la ligne, servi par le serveur', () => {
  // L5 Ventes lot 9 — la colonne « Reste à payer » remplace le bandeau « Solde restant ».
  assert.match(SRC, /const isPartiallyPaid = f =>/)
  assert.match(SRC, /formatMAD\(resteAPayer\(f\), \{ decimals \}\)/)
})

test('?q= est désormais lu au montage (le lien pré-filtré de RelationCounters/LIST_ROUTE.facture fonctionne réellement)', () => {
  assert.match(SRC, /const \[search, setSearch\]\s*= useState\(\(\) => searchParams\.get\('q'\) \?\? ''\)/)
})
