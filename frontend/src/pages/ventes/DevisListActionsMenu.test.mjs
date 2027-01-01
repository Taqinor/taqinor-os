// QX27 — Action-row sanity: secondary/rare devis actions (Réviser, Approuver
// remise, Contacter mon supérieur, Email) move into a "⋯" DropdownMenu
// (pattern already used in crm/leads/views/ListView.jsx) instead of gonflating
// the row with 10-14 buttons. Verified against SOURCE (no node_modules in
// this worktree/lane).
//   node --test src/pages/ventes/DevisListActionsMenu.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { lireSourcesDevisList } from './devisList/lireSources.mjs'

// SPL203 — DevisList.jsx + devisList/*.{js,jsx} (le code suit ses déplacements).
const SRC = lireSourcesDevisList()

test('QX27 : menu de ligne ui/MenuActionsLigne, entrées DropdownMenu de ../../ui (même primitive que ListView.jsx)', () => {
  assert.match(SRC, /import MenuActionsLigne from '\.\.\/\.\.\/\.\.\/ui\/MenuActionsLigne/)
  assert.match(SRC, /DropdownMenuItem, DropdownMenuLabel,/)
})

// Lot 8 (V-E-10) — le menu est DÉCRIT une fois dans actionsDevis.js : on lit cette description.
const MENU = fs.readFileSync(new URL('./devisList/actionsDevis.js', import.meta.url), 'utf8')

test('QX27 : les actions secondaires sont dans le menu « ••• », plus des boutons directs', () => {
  for (const libelle of ['Réviser (nouvelle version)', 'Approuver la remise', 'Contacter mon supérieur', 'Envoyer par email']) {
    assert.ok(MENU.includes(`libelle: '${libelle}'`), `« ${libelle} » absent du menu`)
  }
})

test('QX27 : les anciens boutons directs « Réviser »/« Approuver remise »/« Email » ont disparu', () => {
  assert.doesNotMatch(SRC, />\s*Réviser\s*<\/Button>/)
  assert.doesNotMatch(SRC, />\s*Approuver remise\s*<\/Button>/)
  assert.doesNotMatch(SRC, />\s*Email\s*<\/Button>/)
})

test('QX27/V-E-10 : le geste qui fait avancer la vente reste un bouton direct, un seul par état', () => {
  const table = fs.readFileSync(new URL('./devisList/actionPrincipale.js', import.meta.url), 'utf8')
  for (const cle of ['envoyer', 'relancer', 'facturer', 'pdf']) assert.match(table, new RegExp(`cle: '${cle}'`))
  // La rangée et le panneau lisent cette table, jamais un statut à eux.
  assert.match(SRC, /actionPrincipale\(d,/)
})
