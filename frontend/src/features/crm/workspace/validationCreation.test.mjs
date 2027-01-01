import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validerCreation } from './validationCreation.js'

const valider = (valeurs) => validerCreation((cle) => valeurs[cle])

test('un nom suffit', () => {
  assert.deepEqual(valider({ nom: 'Essai' }), {})
})

test('nom vide ou fait d’espaces : requis', () => {
  assert.deepEqual(valider({}), { nom: 'Nom requis' })
  assert.deepEqual(valider({ nom: '   ' }), { nom: 'Nom requis' })
})

test('e-mail : facultatif, mais complet s’il est saisi', () => {
  assert.deepEqual(valider({ nom: 'Essai', email: '  ' }), {})
  assert.deepEqual(valider({ nom: 'Essai', email: ' a@exemple.ma ' }), {})
  assert.deepEqual(valider({ nom: 'Essai', email: 'a@exemple' }), { email: 'Email invalide' })
})

test('perdu : le motif est exigé', () => {
  assert.deepEqual(valider({ nom: 'Essai', perdu: true, motif_perte: ' ' }),
    { motif_perte: 'Indiquez le motif de perte' })
  assert.deepEqual(valider({ nom: 'Essai', perdu: true, motif_perte: 'Prix' }), {})
})
