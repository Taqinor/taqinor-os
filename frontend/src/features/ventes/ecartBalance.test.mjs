import test from 'node:test'
import assert from 'node:assert/strict'
import { phraseBalance, phraseListe } from './ecartBalance.js'

const ECART = { reste_a_payer: '6614309.65', balance_agee: '6573508.86', retenues: '1200.00', exclues_relances: '24000.79', contestees: '18000.00' }
const lu = (phrase) => phrase?.replace(/[\u202f\u00a0]/g, ' ')
const montants = (phrase) => [...lu(phrase).matchAll(/([\d ]+,\d\d) MAD/g)].map((m) => Math.round(Number(m[1].replace(/ /g, '').replace(',', '.')) * 100))

test('chaque écran dit son écart poste par poste, au centime', () => {
  assert.equal(lu(phraseListe(ECART, 6614309.65)),
    'La balance âgée affiche 6 573 508,86 MAD : elle ajoute 1 200,00 MAD de retenues de garantie et laisse de côté 24 000,79 MAD de factures exclues des relances et 18 000,00 MAD de factures contestées, soit 40 800,79 MAD de moins.')
  assert.equal(lu(phraseBalance(ECART, 6573508.86)),
    'La liste des factures affiche 6 614 309,65 MAD de reste à payer : elle ne compte pas 1 200,00 MAD de retenues de garantie et compte en plus 24 000,79 MAD de factures exclues des relances et 18 000,00 MAD de factures contestées, soit 40 800,79 MAD de plus.')
  const [balance, retenues, exclues, contestees, ecart] = montants(phraseListe(ECART, 6614309.65))
  assert.equal(661430965 - balance, ecart)
  assert.equal(exclues + contestees - retenues, ecart)
})

test('sans écart, sans donnée, ou pour un total partiel', () => {
  const egal = { reste_a_payer: '100.00', balance_agee: '100.00', retenues: '0.00', exclues_relances: '0.00', contestees: '0.00' }
  assert.equal(phraseListe(egal, 100), 'La balance âgée affiche le même montant.')
  assert.equal(phraseBalance(egal, 100), 'La liste des factures affiche le même reste à payer.')
  assert.equal(phraseListe(null, 100), null)
  assert.equal(phraseListe(ECART, 5), null)
  assert.equal(phraseBalance(ECART, 5), null)
})
