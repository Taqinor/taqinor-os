import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  toggleId, toggleAll, allVisibleSelected, pruneSelection, bulkResultMessage, sautsLisibles,
  rejouerSautsPasseOutre,
} from './bulk.js'
import { STAGE_LABELS } from './stages.js'

test('toggleId ajoute puis retire', () => {
  let s = new Set()
  s = toggleId(s, 1)
  assert.ok(s.has(1))
  s = toggleId(s, 1)
  assert.ok(!s.has(1))
})

test('toggleAll coche tous les visibles puis vide', () => {
  const visible = [1, 2, 3]
  let s = toggleAll(new Set(), visible)
  assert.deepEqual([...s].sort(), [1, 2, 3])
  // tous cochés → un nouveau toggle vide
  s = toggleAll(s, visible)
  assert.equal(s.size, 0)
})

test('allVisibleSelected ne vaut que si tous cochés', () => {
  assert.ok(allVisibleSelected(new Set([1, 2]), [1, 2]))
  assert.ok(!allVisibleSelected(new Set([1]), [1, 2]))
  assert.ok(!allVisibleSelected(new Set(), []))
})

test('pruneSelection retire les ids disparus', () => {
  const s = pruneSelection(new Set([1, 2, 3]), [2, 3])
  assert.deepEqual([...s].sort(), [2, 3])
})

test('bulkResultMessage résume et détaille les ignorés', () => {
  const msg = bulkResultMessage({
    updated: 2, unchanged: 1,
    skipped: [{ nom: 'A', reason: 'lead Perdu' }],
  })
  assert.match(msg, /2 mis à jour/)
  assert.match(msg, /1 inchangé/)
  assert.match(msg, /1 ignoré/)
  assert.match(msg, /A \(lead Perdu\)/)
})

test('un lead écarté « Nom [CLÉ] » se lit avec le libellé de son étape', () => {
  const bilan = (nom) => bulkResultMessage(sautsLisibles({ updated: 0, skipped: [{ nom, reason: 'x' }] }))
  for (const [cle, libelle] of Object.entries(STAGE_LABELS)) {
    assert.match(bilan(`Essai Un [${cle}]`), new RegExp(`Essai Un \\[${libelle}\\] \\(x\\)`))
  }
  assert.match(bilan('Essai [AUTRE]'), /Essai \[AUTRE\]/)
})

test('bulkResultMessage gère le cas vide', () => {
  assert.equal(bulkResultMessage({ updated: 0, unchanged: 0, skipped: [] }),
    'Aucune modification')
})

test('rejouerSautsPasseOutre : sans saut marqué, le bilan reste tel quel', async () => {
  const bilan = { updated: 1, skipped: [{ id: 2, nom: 'B', reason: 'x' }] }
  let pose = false
  const r = await rejouerSautsPasseOutre(bilan, {
    demander: async () => { pose = true; return true },
    relancer: async () => { throw new Error('jamais') },
  })
  assert.equal(r, bilan)
  assert.equal(pose, false)
})

test('rejouerSautsPasseOutre : « Annuler » garde les sauts, aucun rejeu', async () => {
  const bilan = { updated: 0, skipped: [{ id: 2, nom: 'B', reason: 'facture', passe_outre: 'directeur', passe_outre_effet: 'Le lead est archivé.' }] }
  let question = null
  const r = await rejouerSautsPasseOutre(bilan, {
    demander: async (message, effet) => { question = [message, effet]; return false },
    relancer: async () => { throw new Error('jamais') },
  })
  assert.equal(r, bilan)
  assert.deepEqual(question, ['« B » : facture', 'Le lead est archivé.'])
})

test('rejouerSautsPasseOutre : « Passer outre » rejoue les seuls sauts marqués', async () => {
  const bilan = {
    updated: 1,
    skipped: [
      { id: 2, nom: 'B', reason: 'facture', passe_outre: 'directeur' },
      { id: 3, nom: 'C', reason: 'autre' },
    ],
  }
  let rejoues = null
  const r = await rejouerSautsPasseOutre(bilan, {
    demander: async () => true,
    relancer: async (ids) => { rejoues = ids; return { updated: 1, skipped: [] } },
  })
  assert.deepEqual(rejoues, [2])
  assert.equal(r.updated, 2)
  assert.deepEqual(r.skipped, [{ id: 3, nom: 'C', reason: 'autre' }])
})

test('rejouerSautsPasseOutre : le motif, facultatif, suit le rejeu s’il est écrit', async () => {
  const bilan = { updated: 0, skipped: [{ id: 2, nom: 'B', reason: 'facture', passe_outre: 'directeur' }] }
  const recus = []
  const relancer = async (ids, motif) => { recus.push([ids, motif]); return { updated: 1, skipped: [] } }
  await rejouerSautsPasseOutre(bilan, { demander: async () => 'Client disparu', relancer })
  await rejouerSautsPasseOutre(bilan, { demander: async () => true, relancer })
  assert.deepEqual(recus, [[[2], 'Client disparu'], [[2], '']])
})
