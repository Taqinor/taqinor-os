// EZ13 — Le bouton dangereux dégradé : « ✓ Payée » ne gagne plus contre
// « ⚡ Encaisser ».
// État d'avant : les deux boutons étaient CÔTE À CÔTE dans la rangée, « Payée »
// en `variant="success"` (donc plus attirant). Or « Payée » est le bouton
// PAUVRE : marquage sec qui DÉTRUIT le mode, la date et la référence du
// règlement, quand « Encaisser » capture tout. Sur une liste chargée, le
// pauvre gagnait.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { lireSourcesFactureList } from './factureList/lireSources.mjs'
import {
  chercherPaiements, compterPaiements, facturesAEncaisser, lireVuePaiements, paiementsVisibles, totalRecu,
} from './paiements/vuePaiements.js'
import { montantPropose } from './factureList/factureHelpers.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
// SPL211 — FactureList.jsx + factureList/*.{js,jsx} (la ligne FactureRow y vit).
const src = lireSourcesFactureList()
const dialog = readFileSync(path.join(__dirname, 'PaiementDialog.jsx'), 'utf8')
const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')

test('« Payée » a quitté la rangée d’actions rapides', () => {
  // Plus aucun bouton de marquage sec dans la rangée.
  assert.doesNotMatch(code, /<Button size="sm" variant="success"[\s\S]{0,220}?marquerPayeeFacture/)
  assert.doesNotMatch(code, /<Check \/> Payée/)
})

test('« Encaisser » est l’unique action rapide d’encaissement', () => {
  // Une seule formulation : le geste du moment de la ligne, et celui de la fiche.
  assert.doesNotMatch(code, /Enregistrer paiement/)
  assert.match(code, /openPayModal\(f\)\}>Encaisser<\/Button>/)
  const gestes = code.match(/<Button[^\n]*openPayModal\(f\)[^\n]*/g) || []
  for (const geste of gestes) assert.match(geste, /Encaisser/)
})

test('le marquage sec vit dans le menu ⋯, derrière une confirmation qui EXPLIQUE', () => {
  assert.match(src, /data-testid="marquer-payee"/)
  assert.match(src, /Marquer payée \(sans détail\)/)
  assert.match(src, /<ConfirmDialog/)
  // La confirmation nomme ce qu'on perd — jamais « êtes-vous sûr ? ».
  assert.match(src, /Le MODE de règlement, la DATE et la RÉFÉRENCE ne seront pas enregistrés/)
  // Et elle propose l'échappatoire riche.
  assert.match(src, /Préférez « Encaisser »/)
})

test('le « paiement simple » existe DANS le dialogue, sans rien détruire', () => {
  assert.match(dialog, /data-testid="paiement-simple-hint"/)
  // Tout est réellement pré-rempli : reste dû, date du jour, dernier mode.
  assert.match(dialog, /const propose = montantPropose\(facture\) \?\? ''\n    [^\n]*\n    setPayMontant\(propose\)/)
  assert.match(dialog, /setPayDate\(todayIso\(\)\)/)
  assert.match(dialog, /setPayMode\(lireDernierMode\(\)\)/)
})

// ── Liste des encaissements : retrouver, compter, trier, additionner (logique pure) ──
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

test('le montant proposé laisse la retenue de garantie de côté, sauf quand elle seule reste', () => {
  const avec = { montant_du: '12000.00', montant_exigible: '10800.00' }
  assert.equal(montantPropose(avec), '10800.00')
  assert.equal(montantPropose({ montant_du: '1200.00', montant_exigible: '0.00' }), '1200.00')
  const facture = { id: 7, client_nom: 'H', reference: 'F7', statut: 'emise', total_ttc: '12000', ...avec }
  assert.deepEqual(ids(facturesAEncaisser([facture], '10 800')), [7])
})
