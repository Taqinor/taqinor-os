// Nouveau fichier car : la garde de feuille de style de l'en-tête de colonne
// kanban n'est pas observable dans jsdom (`css: false`). Regardés :
// KanbanView.test.jsx (rendu, vitest : n'applique aucune feuille) et
// LeadCardTouchPII.test.mjs (feuille de style, mais cibles tactiles de la carte).
// Ne lit que la feuille de style, jamais un composant.
//   node --test src/pages/crm/leads/views/KanbanEnteteStyles.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { resolveCss } from '../../../../test/readCss.mjs'

const CSS = resolveCss(join(dirname(fileURLToPath(import.meta.url)), '../../../../index.css'))

test('ordre fondateur 2026-08-01 : aucune règle de barre d’activité d’en-tête, la somme reste stylée', () => {
  assert.doesNotMatch(CSS, /\.kb-(act-seg|col-activite)[^{};]*\{/)
  assert.match(CSS, /\.kb-col-money[^{};]*\{/)
})
