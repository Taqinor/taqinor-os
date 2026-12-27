// PEM38 — la copie locale de la prise en main : dernière copie, « à envoyer », « à refaire ».
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  effacer, lireAvecCopie, marquer, ouverturesGardees, rejouerOuvertures, signalerOuGarder,
} from './copieLocale.js'

const contrat = JSON.parse(readFileSync(new URL(
  '../../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_moi.json', import.meta.url), 'utf8'))
const moi = contrat.exemple
const coupe = () => Promise.reject(new Error('Network Error'))
const refus = () => Promise.reject(Object.assign(new Error('400'), { response: { status: 400, data: { detail: 'Geste inconnu' } } }))
const geste = (d, cle) => d.paliers.flatMap((p) => p.gestes).find((g) => g.cle === cle)
const technicien = (cle) => ({ accorde: true, paliers: [{ faits: 0, total: 1, gestes: [{ cle, etat: 'a_faire' }] }] })

test('sans réseau, dernière copie ; rien sans copie, rien sur un refus du serveur', async () => {
  await effacer()
  await assert.rejects(lireAvecCopie(coupe))
  await lireAvecCopie(async () => moi)
  assert.deepEqual(await lireAvecCopie(coupe), moi)
  await assert.rejects(lireAvecCopie(refus))
  await lireAvecCopie(async () => ({ accorde: false, paliers: [] }))
  await assert.rejects(lireAvecCopie(coupe))
})

test('à envoyer n’est pas coché', () => {
  const d = marquer(technicien('scanner_series'), { ops: [{ op_type: 'intervention.serial' }] })
  assert.equal(geste(d, 'scanner_series').attente, true)
  assert.equal(geste(d, 'scanner_series').etat, 'a_faire')
  assert.equal(d.paliers[0].faits, 0)
})

test('matériel et sécurité : « à envoyer » quand la confirmation et la signature attendent', () => {
  const coche = marquer(technicien('cocher_materiel'), { ops: [{ op_type: 'intervention.cocher_materiel' }] })
  assert.equal(geste(coche, 'cocher_materiel').attente, undefined)
  for (const [cle, op] of [['cocher_materiel', 'intervention.confirmer_charge'], ['signer_securite', 'intervention.signer_safety']]) {
    assert.equal(geste(marquer(technicien(cle), { ops: [{ op_type: op }] }), cle).attente, true)
  }
})

test('refus rend à refaire, avec sa raison', () => {
  const d = marquer(technicien('pointer_arrivee'), { ops: [{ op_type: 'intervention.checkin', serverError: 'Trop loin' }] })
  assert.equal(geste(d, 'pointer_arrivee').refus, 'Trop loin')
  assert.equal(geste(d, 'pointer_arrivee').attente, undefined)
})

test('l’ouverture faite sans réseau part au retour, ou revient à refaire', async () => {
  await effacer()
  await signalerOuGarder(coupe, 'ouvrir_ma_journee')
  await rejouerOuvertures(coupe)
  assert.deepEqual(await ouverturesGardees(), [{ cle: 'ouvrir_ma_journee' }])
  const partis = []
  await rejouerOuvertures(async (cle) => partis.push(cle))
  assert.deepEqual(partis, ['ouvrir_ma_journee'])
  assert.deepEqual(await ouverturesGardees(), [])
  await signalerOuGarder(coupe, 'ouvrir_ma_journee')
  await rejouerOuvertures(refus)
  const d = marquer(technicien('ouvrir_ma_journee'), { ouvertures: await ouverturesGardees() })
  assert.equal(geste(d, 'ouvrir_ma_journee').refus, 'Geste inconnu')
})

// Tour 2 (C06) — « Fait, à envoyer » seulement quand le fait réel attend dans la file.
test('un volet ouvert puis fermé sans confirmer ne fait aucun geste', async () => {
  await effacer()
  for (const cle of ['cocher_materiel', 'pointer_arrivee', 'signaler_reserve', 'noter_appel']) {
    await signalerOuGarder(coupe, cle) // « Le faire maintenant » sans réseau
    const d = marquer(technicien(cle), { ouvertures: await ouverturesGardees() })
    assert.equal(geste(d, cle).attente, undefined, cle)
  }
  await effacer()
})

test('jumeaux : une moitié de fin de journée ne fait rien ; une ligne de consommation en file, si', () => {
  const marque = (cle, ...ops) => geste(marquer(technicien(cle), { ops }), cle).attente
  const de = (op_type, intervention = 7) => ({ op_type, payload: { intervention } })
  assert.equal(marque('signer_fin_journee', de('intervention.signer_client')), undefined)
  assert.equal(marque('signer_fin_journee', de('intervention.retour')), undefined)
  assert.equal(marque('signer_fin_journee', de('intervention.signer_client'), de('intervention.retour', 8)), undefined)
  assert.equal(marque('signer_fin_journee', de('intervention.signer_client'), de('intervention.retour')), true)
  // B3-02 — la preuve est la ligne que le technicien enregistre ; la validation est au bureau.
  assert.equal(marque('noter_consommation', de('intervention.consommation_ligne')), true)
})

// Tour 2 (Z12) — à moitié en file : ni « à envoyer » ni « fait », mais l'écran dit ce qu'il faut encore.
test('une moitié de fin de journée en file se dit, avec ce qu’il faut encore', () => {
  const de = (op_type, plus) => ({ op_type, payload: { intervention: 7 }, ...plus })
  const marque = (...ops) => geste(marquer(technicien('signer_fin_journee'), { ops }), 'signer_fin_journee')
  assert.equal(marque(de('intervention.retour')).moitie, 'Retour à envoyer. Il faut aussi la signature du client.')
  assert.equal(marque(de('intervention.signer_client')).moitie, 'Signature à envoyer. Il faut aussi le retour au dépôt.')
  assert.equal(marque(de('intervention.retour')).etat, 'a_faire')
  assert.equal(marque(de('intervention.retour'), de('intervention.signer_client')).moitie, undefined)
  // Une saisie refusée ne partira pas : elle ne se dit pas « à envoyer ».
  assert.equal(marque(de('intervention.retour', { serverError: 'Refusé' })).moitie, undefined)
})
