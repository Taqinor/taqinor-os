import test from 'node:test'
import assert from 'node:assert/strict'
import texteDuSuivi from './texteDuSuivi.js'
import { emploieMotInterdit } from '../relances/lexique.js'

// Les trois phrases lues à l'essai 5 dans l'historique déplié, plus celles que le serveur écrit encore.
const PHRASES = [
  ['Cadence contact, reveil, deuxieme_affaire arrêtée (1 touche(s)) : joint.', 'Suivi arrêté (1 étape) : joint.'],
  ['Cadence toutes cadences arrêtée (1 touche(s)) : lead signé.', 'Tout le suivi arrêté (1 étape) : lead signé.'],
  ['Cadence contact arrêtée (3 touche(s)) : Locataire.', 'Suivi arrêté (3 étapes) : Locataire.'],
  ['Plan de relance initialisé — cadence « contact » (8 touche(s) prévue(s), première le 02/01/2027).',
    'Plan de relance initialisé — suivi « contact » (8 étapes prévues, première le 02/01/2027).'],
  ['Plan de relance initialisé — cadence « reveil » (1 touche(s) prévue(s), première le 02/01/2027).',
    'Plan de relance initialisé — suivi « reveil » (1 étape prévue, première le 02/01/2027).'],
  ['WhatsApp ouvert — touche « Premier message »', 'WhatsApp ouvert — étape « Premier message »'],
  ['Cadence de relance non initialisée : aucun téléphone.', 'Suivi non démarré : aucun téléphone.'],
  ['Cadence après devis déjà en cours pour ce lead.', 'Suivi après devis déjà en cours pour ce lead.'],
]

test('les phrases du serveur se redisent avec les mots de l’écran, sans mot interdit', () => {
  for (const [ecrit, dit] of PHRASES) {
    assert.equal(texteDuSuivi(ecrit), dit)
    assert.equal(emploieMotInterdit(texteDuSuivi(ecrit)), false, dit)
  }
})

test('une note tapée par une personne n’est jamais réécrite', () => {
  for (const note of [
    'Le client touche sa retraite en mars, rappeler après.',
    'Il veut la même cadence de paiement que son voisin.',
    'Vu : Cadence contact arrêtée (3 touche(s)) hier.',
    '',
  ]) assert.equal(texteDuSuivi(note), note)
  assert.equal(texteDuSuivi(null), null)
  assert.equal(texteDuSuivi(undefined), undefined)
})
