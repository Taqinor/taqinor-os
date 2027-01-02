// Nouveau fichier car : regleEtape.js est un module neuf, pur, éprouvé sous node --test.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { regleChangementEtape } from './regleEtape.js'
import {
  NEW_STAGE, CONTACTED_STAGE, QUOTE_SENT_STAGE, SIGNED_STAGE, COLD_STAGE,
} from '../stages.js'

const regle = (confirmerSortieSigne, demanderRaisonFroid, confirmerRecul) => (
  { confirmerSortieSigne, demanderRaisonFroid, confirmerRecul }
)

test('une avancée ne pose aucune question', () => {
  assert.deepEqual(regleChangementEtape(NEW_STAGE, CONTACTED_STAGE), regle(false, false, false))
  assert.deepEqual(regleChangementEtape(QUOTE_SENT_STAGE, SIGNED_STAGE), regle(false, false, false))
})

test('un recul se confirme', () => {
  assert.deepEqual(regleChangementEtape(QUOTE_SENT_STAGE, CONTACTED_STAGE), regle(false, false, true))
})

test('vers le Froid : la raison, sans question de recul', () => {
  assert.deepEqual(regleChangementEtape(QUOTE_SENT_STAGE, COLD_STAGE), regle(false, true, false))
})

test('quitter le Froid n’est pas un recul', () => {
  assert.deepEqual(regleChangementEtape(COLD_STAGE, CONTACTED_STAGE), regle(false, false, false))
})

test('Signé vers le Froid : aucune confirmation, le dialogue du Froid dit le refus', () => {
  assert.deepEqual(regleChangementEtape(SIGNED_STAGE, COLD_STAGE), regle(false, true, false))
})

test('quitter Signé en reculant : la question du recul la porte (une seule)', () => {
  assert.deepEqual(regleChangementEtape(SIGNED_STAGE, CONTACTED_STAGE), regle(false, false, true))
})
