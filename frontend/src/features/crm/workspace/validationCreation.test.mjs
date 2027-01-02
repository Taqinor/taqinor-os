// Nouveau fichier car : validationCreation.js est un module neuf, pur, éprouvé sous node --test.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validerCreation } from './validationCreation.js'

const valider = (valeurs) => validerCreation((cle) => valeurs[cle])

test('L5F-182 — un nom seul ne suffit pas : un moyen de contact est exigé', () => {
  assert.deepEqual(valider({ nom: 'Essai', telephone: '  ' }),
    { telephone: 'Indiquez un téléphone, un e-mail ou un WhatsApp' })
})

test('L5F-182 — un seul des trois moyens de contact suffit', () => {
  assert.deepEqual(valider({ nom: 'Essai', telephone: '0600000000' }), {})
  assert.deepEqual(valider({ nom: 'Essai', whatsapp: '0600000000' }), {})
  assert.deepEqual(valider({ nom: 'Essai', email: 'a@exemple.ma' }), {})
})

test('nom vide ou fait d’espaces : requis', () => {
  assert.deepEqual(valider({ telephone: '1' }), { nom: 'Nom requis' })
  assert.deepEqual(valider({ nom: '   ', telephone: '1' }), { nom: 'Nom requis' })
})

test('e-mail : facultatif, mais complet s’il est saisi', () => {
  assert.deepEqual(valider({ nom: 'Essai', email: '  ', telephone: '1' }), {})
  assert.deepEqual(valider({ nom: 'Essai', email: ' a@exemple.ma ' }), {})
  assert.deepEqual(valider({ nom: 'Essai', email: 'a@exemple' }), { email: 'Email invalide' })
})

test('perdu : le motif est exigé', () => {
  assert.deepEqual(valider({ nom: 'Essai', telephone: '1', perdu: true, motif_perte: ' ' }),
    { motif_perte: 'Indiquez le motif de perte' })
  assert.deepEqual(valider({ nom: 'Essai', telephone: '1', perdu: true, motif_perte: 'Prix' }), {})
})
