// Vues, recherche, tri et total de la liste des factures (logique pure).
//   node --test src/pages/ventes/factureList/vueFactures.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { decimalesDe, lireMontantCherche, lireTri, triSuivant } from '../triListe.js'
import {
  adresseDeVue, chercherFactures, compterVues, dansVue, lireVue, precisionStatut, totalReste, trierFactures, TRIS_FACTURE,
} from './vueFactures.js'

const JOUR = '2027-01-15'
const facture = (id, statut, total, reste, plus = {}) => ({
  id, reference: `FAC-${id}`, client_nom: `Client ${id}`, statut, type_facture: 'complete',
  total_ttc: total, montant_du: reste, montant_paye: '0.00', date_echeance: '2099-01-19', ...plus,
})
const LISTE = [
  facture(1, 'brouillon', '500.00', '500.00'),
  facture(2, 'emise', '107000.00', '67000.00', { client_nom: 'Ferme Oulad Zidane', montant_paye: '40000.00', date_echeance: '2026-12-29', is_overdue: true, jours_retard: 17 }),
  facture(3, 'en_retard', '14200.00', '14200.00', { client_nom: 'Mme Hind Squalli', jours_retard: 40 }),
  facture(4, 'emise', '4800.10', '4800.10', { client_nom: 'Hôtel Dar Nour', type_facture: 'acompte' }),
  facture(5, 'payee', '900.00', '0.00'),
  facture(6, 'annulee', '900.00', '0.00'),
]
const ids = (liste) => liste.map((f) => f.id)

test('chaque onglet ouvre exactement le nombre de lignes qu’il annonce', () => {
  const comptes = compterVues(LISTE)
  assert.deepEqual(comptes, { toutes: 5, en_retard: 2, a_payer: 3, payees: 1, annulees: 1 })
  for (const [vue, n] of Object.entries(comptes)) assert.equal(dansVue(LISTE, vue).length, n, vue)
})

test('le total suit la vue, en centimes exacts, sans brouillon ni annulée', () => {
  assert.equal(totalReste(dansVue(LISTE, 'toutes')), 86000.1)
  assert.equal(totalReste(dansVue(LISTE, 'en_retard')), 81200)
  const centimes = Array.from({ length: 300 }, (_, i) => facture(i, 'emise', '0.10', '0.10'))
  assert.equal(totalReste(centimes), 30, 'plus d’une page, sans dérive de virgule flottante')
})

test('recherche par référence, client sans accent, ou montant', () => {
  assert.deepEqual(ids(chercherFactures(LISTE, { q: 'fac-3' })), [3])
  assert.deepEqual(ids(chercherFactures(LISTE, { q: 'hotel' })), [4])
  assert.deepEqual(ids(chercherFactures(LISTE, { q: '67 000' })), [2], 'le reste dû')
  assert.deepEqual(ids(chercherFactures(LISTE, { q: '4800,10' })), [4])
  assert.equal(lireMontantCherche('FAC-3'), null)
})

test('sans tri demandé les plus en retard passent d’abord ; un tri couvre toute la vue', () => {
  assert.deepEqual(ids(trierFactures(LISTE, null)).slice(0, 3), [3, 2, 4])
  assert.deepEqual(ids(trierFactures(dansVue(LISTE, 'a_payer'), { cle: 'reste', sens: 'desc' })), [2, 3, 4])
  assert.deepEqual(ids(trierFactures(dansVue(LISTE, 'a_payer'), { cle: 'client', sens: 'asc' })), [2, 4, 3])
  assert.deepEqual(lireTri('-total', TRIS_FACTURE), { cle: 'total', sens: 'desc' })
  assert.equal(lireTri('prix_achat', TRIS_FACTURE), null)
  assert.equal(triSuivant({ cle: 'total', sens: 'desc' }, 'total'), 'total')
})

test('les anciennes adresses et vues enregistrées ouvrent la bonne vue', () => {
  const vue = (q) => lireVue(new URLSearchParams(q))
  assert.deepEqual(vue('statut=en_retard'), { vue: 'en_retard', etat: '' })
  assert.deepEqual(vue('statut=payee'), { vue: 'payees', etat: '' })
  assert.deepEqual(vue('statut=brouillon'), { vue: 'toutes', etat: 'brouillon' })
  assert.deepEqual(vue('vue=nimporte&etat=quoi'), { vue: 'toutes', etat: '' })
  assert.deepEqual(adresseDeVue({ activeTab: 'overdue', typeFilter: 'solde' }), { vue: 'en_retard', etat: '', type: 'solde', statut: '' })
  assert.deepEqual(adresseDeVue({ activeTab: 'partielle' }), { vue: '', etat: 'partielle', type: '', statut: '' })
})

test('sous la pastille : le retard servi, l’échéance, ou le jour du dernier paiement compté', () => {
  assert.equal(precisionStatut(LISTE[1], JOUR), 'de 17 jours')
  assert.equal(precisionStatut({ ...LISTE[3], date_echeance: '2099-01-19' }, '2099-01-02'), 'à payer avant le 19/01')
  const payee = { ...LISTE[4], paiements: [
    { statut: 'encaisse', date_paiement: '2027-01-05' }, { statut: 'rejete', date_paiement: '2027-01-09' }] }
  assert.equal(precisionStatut(payee, JOUR), 'le 05/01')
})

test('les centimes s’affichent partout dès qu’un montant en porte', () => {
  assert.equal(decimalesDe(['10.00', '20.00']), 0)
  assert.equal(decimalesDe(['10.00', '20.05']), 2)
})
