// Liste des encaissements : retrouver un virement, compter, trier, additionner.
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  chercherPaiements, compterPaiements, facturesAEncaisser, lireVuePaiements, paiementsVisibles, totalRecu,
} from './vuePaiements.js'

const P = [
  { id: 1, client: 3, client_nom: 'Mme Hind Squalli', facture_reference: 'FAC-202612-0005', montant: '30000.00', mode: 'cheque', date_paiement: '2026-12-21', statut: 'encaisse' },
  { id: 2, client: 4, client_nom: 'Société Énergie Sud', facture_reference: 'FAC-202612-0003', montant: '68900.10', mode: 'virement', date_paiement: '2026-12-22', statut: 'encaisse', reference: 'VIR-889' },
  { id: 3, client: 3, client_nom: 'Mme Hind Squalli', facture_reference: 'FAC-202612-0005', montant: '30000.20', mode: 'virement', date_paiement: '2027-01-05', statut: 'encaisse' },
  { id: 4, client: 5, client_nom: 'M. Youssef Tazi', facture_reference: 'FAC-202612-0011', montant: '25950.00', mode: 'cheque', date_paiement: '2027-01-08', statut: 'rejete' },
  { id: 5, client: 5, client_nom: 'M. Youssef Tazi', facture_reference: 'FAC-202612-0011', montant: '999.00', mode: 'especes', date_paiement: '2027-01-02', statut: 'annule_saisie' },
]
const ids = (liste) => liste.map((p) => p.id)

test('un virement se retrouve par montant, client sans accent, date, facture ou référence bancaire', () => {
  assert.deepEqual(ids(chercherPaiements(P, { q: '68 900,10' })), [2])
  assert.deepEqual(ids(chercherPaiements(P, { q: '30000' })), [1, 3])
  assert.deepEqual(ids(chercherPaiements(P, { q: 'energie' })), [2])
  assert.deepEqual(ids(chercherPaiements(P, { q: '05/01' })), [3])
  assert.deepEqual(ids(chercherPaiements(P, { q: '0011' })), [4, 5])
  assert.deepEqual(ids(chercherPaiements(P, { q: 'vir-889' })), [2])
})

test('mode, période et client se cumulent', () => {
  assert.deepEqual(ids(chercherPaiements(P, { mode: 'virement', client: '3' })), [3])
  assert.deepEqual(ids(chercherPaiements(P, { du: '2026-12-22', au: '2027-01-05' })), [2, 3, 5])
})

test('un rejeté et une saisie annulée restent visibles, hors du nombre et du total reçus', () => {
  assert.deepEqual(compterPaiements(P), { tous: 5, recus: 3, rejetes: 1 })
  assert.equal(totalRecu(P), 128900.3)
  assert.equal(lireVuePaiements('inconnue'), 'tous')
})

test('le plus récent d’abord, puis le tri demandé', () => {
  assert.deepEqual(ids(paiementsVisibles(P, 'tous')), [4, 3, 5, 2, 1])
  assert.deepEqual(ids(paiementsVisibles(P, 'recus', { cle: 'montant', sens: 'desc' })), [2, 3, 1])
  assert.deepEqual(ids(paiementsVisibles(P, 'tous', { cle: 'client', sens: 'asc' })), [5, 4, 3, 1, 2])
})

test('factures à encaisser : encaissables avec un reste, le montant exact d’abord', () => {
  const F = [
    { id: 1, client_nom: 'A', reference: 'F1', statut: 'emise', montant_du: '30000.50', total_ttc: '60000', date_echeance: '2026-01-01' },
    { id: 2, client_nom: 'B', reference: 'F2', statut: 'en_retard', montant_du: '30000.00', total_ttc: '30000', date_echeance: '2026-09-01' },
    { id: 3, client_nom: 'C', reference: 'F3', statut: 'brouillon', montant_du: '30000.00' },
    { id: 4, client_nom: 'D', reference: 'F4', statut: 'emise', montant_du: '30000.00', encaissable: false },
    { id: 5, client_nom: 'E', reference: 'F5', statut: 'emise', montant_du: '0.00' },
    { id: 6, client_nom: 'G', reference: 'F6', statut: 'emise', montant_du: '12.00', total_ttc: '12' },
  ]
  assert.deepEqual(ids(facturesAEncaisser(F, '30 000')), [2, 1])
  assert.deepEqual(ids(facturesAEncaisser(F)), [1, 2, 6])
})
