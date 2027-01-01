// ERR-QAH-VENTES-FACTURES-KPI-ENCAISSER — l'écran Factures ne se contredit plus :
// « Reste à encaisser » ignore brouillons/annulées/payées, et une facture au
// statut « en_retard » (même sans échéance) tombe dans l'onglet « En retard ».
// Test SOURCE (aucun node_modules requis) :
//   node --test src/pages/ventes/FactureListKpiEncaisser.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { lireSourcesFactureList } from './factureList/lireSources.mjs'
import { decimalesDe, lireMontantCherche, lireTri, triSuivant } from './triListe.js'
import {
  adresseDeVue, chercherFactures, compterVues, dansVue, lignesDecompte, lireVue, precisionStatut, resteAPayer, retenueAPart,
  texteRelance, totalReste, totalRetenues, trierFactures, TRIS_FACTURE,
} from './factureList/vueFactures.js'

const HERE = dirname(fileURLToPath(import.meta.url))
// SPL211 — FactureList.jsx + factureList/*.{js,jsx} (la ligne et ses aides y vivent).
const SRC = lireSourcesFactureList()

test('« reste à payer » de la vue exclut brouillon, annulée et payée', () => {
  assert.match(SRC, /const STATUTS_HORS_ENCAISSEMENT = \['brouillon', 'annulee', 'payee'\]/)
  // Le comportement (sommes, onglets) est prouvé plus bas.
  assert.match(SRC, /const estVivante = \(f\) => !STATUTS_HORS_ENCAISSEMENT\.includes\(f\.statut\)/)
  assert.match(SRC, /const resteAPayer = \(f\) => \(estVivante\(f\) \? resteServi\(f\) : 0\)/)
})

test('isOverdue couvre le statut « en_retard » (onglet En retard = lignes En retard)', () => {
  const m = SRC.match(/const isOverdue = \(f, aujourdhui\) =>([\s\S]*?)\r?\n\}\r?\n/)
  assert.ok(m, 'isOverdue introuvable')
  assert.match(m[1], /f\?\.statut === 'en_retard'/)
})

// ── Vues, recherche, tri et total de la liste (L5 Ventes lot 9, logique pure) ──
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

// ── Le reste à payer, sa retenue et ses lignes : lus dans le contrat du serveur ──
const CONTRAT = JSON.parse(readFileSync(join(HERE, '..', '..', '..', '..', 'backend', 'django_core',
  'apps', 'facturation', 'contract_samples', 'facture_encaissable.json'), 'utf8')).exemple_retenue_garantie

test('avec une retenue de garantie, le reste est l’exigible servi et la retenue est nommée à part', () => {
  assert.equal(resteAPayer(CONTRAT), '10800.00')
  assert.equal(retenueAPart(CONTRAT), 1200)
  assert.equal(totalReste([CONTRAT, LISTE[3]]), 15600.1)
  assert.equal(totalRetenues([CONTRAT, LISTE[3]]), 1200)
  assert.deepEqual(ids(chercherFactures([CONTRAT], { q: '10 800' })), [121])
})

test('chaque ligne du décompte est listée avec son sens, et leur somme est le reste', () => {
  const decompte = {
    facture: '12000.00', notes_debit: '240.00', paiements: '1000.00', escomptes: '20.00', avances: '500.00',
    retenues_subies: '150.00', avoirs: '120.00', abandons: '10.00', retenue_garantie: '1200.00', ecart: '0.00', reste: '9240.00',
  }
  const lignes = lignesDecompte({ statut: 'emise', decompte })
  assert.deepEqual(lignes.map((l) => l.libelle), ['Notes de débit', 'Escompte accordé', 'Avances affectées', 'Avoirs',
    'Retenue à la source', 'Abandon de créance', 'Retenue de garantie, due plus tard'])
  assert.equal(12000 - 1000 + lignes.reduce((s, l) => s + l.sens * l.montant, 0), 9240)
  const seule = (statut, ecart) => lignesDecompte({ statut, decompte: { ecart } })
  assert.deepEqual(seule('payee', '12000.00'), [{ libelle: 'Soldée sans paiement noté', montant: 12000, sens: -1 }])
  assert.deepEqual(seule('emise', '-500.00'), [{ libelle: 'Trop-perçu', montant: 500, sens: 1 }])
})

test('la date se trie, dans les deux sens', () => {
  const datees = [facture(1, 'emise', '1', '1', { date_emission: '2026-12-05' }), facture(2, 'emise', '1', '1', { date_emission: '2027-01-02' }),
    facture(3, 'emise', '1', '1', { date_emission: '2026-11-30' })]
  assert.deepEqual(ids(trierFactures(datees, lireTri('-date', TRIS_FACTURE))), [2, 1, 3])
  assert.deepEqual(ids(trierFactures(datees, lireTri('date', TRIS_FACTURE))), [3, 1, 2])
})

test('`?vue=en_retard&etat=a_relancer` garde les seules factures que le serveur dit à relancer', () => {
  const { vue, etat } = lireVue(new URLSearchParams('vue=en_retard&etat=a_relancer'))
  const contestee = { ...LISTE[2], a_relancer: false }
  const liste = [CONTRAT, contestee, LISTE[3]]
  assert.deepEqual(ids(dansVue(liste, 'en_retard')), [121, 3])
  assert.deepEqual(ids(dansVue(chercherFactures(liste, { etat }), vue)), [121])
})

test('la dernière relance se lit sur la ligne ; un message préparé n’est pas dit envoyé', () => {
  assert.equal(texteRelance(CONTRAT, JOUR), 'message préparé le 21/12')
  assert.equal(texteRelance({ ...CONTRAT, message_prepare_le: null, derniere_relance: '2026-12-28' }, JOUR), 'relancée le 28/12')
  assert.equal(texteRelance({ ...CONTRAT, statut: 'payee' }, JOUR), '')
})
