// VX230 — Encaisser LÀ où on chasse l'impayé + total « reste à encaisser ».
// La modale de paiement est extraite en PaiementDialog PARTAGÉ, montée depuis
// FactureList ET RelancesPage ; le reste à payer de la vue entière se lit
// dans l'en-tête (zéro appel réseau). Test SOURCE (aucun node_modules ici).
//   node --test src/pages/ventes/FactureListVX230Encaisser.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { lireSourcesFactureList } from './factureList/lireSources.mjs'
import { phraseBalance, phraseListe } from '../../features/ventes/ecartBalance.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const DIALOG = readFileSync(join(HERE, 'PaiementDialog.jsx'), 'utf8')
// VNT102 — FactureList.jsx + ses fichiers extraits (factureList/).
const FACTURE_LIST = lireSourcesFactureList()
const RELANCES = readFileSync(join(HERE, 'RelancesPage.jsx'), 'utf8')

test('VX230 : PaiementDialog est un composant PARTAGÉ (props facture / onOpenChange / onSaved)', () => {
  assert.match(DIALOG, /export default function PaiementDialog\(\{ facture, onOpenChange, onSaved \}\)/)
  // Le flux d'enregistrement + le rafraîchissement parent + l'arrondi ZFAC11
  // ont bien suivi la modale.
  assert.match(DIALOG, /ventesApi\.enregistrerPaiement\(facture\.id/)
  assert.match(DIALOG, /onSaved\?\.\(\)/)
  assert.match(DIALOG, /ventesApi\.arrondiCaisseFacture\(facture\.id, 'especes'\)/)
})

test('VX230 : PaiementDialog se (ré)initialise à chaque nouvelle facture ciblée', () => {
  assert.match(DIALOG, /useEffect\(\(\) => \{\s*if \(!facture\) return/)
  assert.match(DIALOG, /\}, \[facture\?\.id\]\)/)
})

test('VX230 : FactureList monte le PaiementDialog partagé et rafraîchit la liste au save', () => {
  assert.match(FACTURE_LIST, /import PaiementDialog from '\.\/PaiementDialog'/)
  assert.match(FACTURE_LIST, /<PaiementDialog[\s\S]{0,160}facture=\{payTarget\}/)
  // EZ12 — le save rafraîchit TOUJOURS la liste ; il arme en plus le bandeau
  // « Voir l'encaissement » (l'action suivante offerte).
  // AERR3 — le rafraîchissement passe par `relire()`, qui relit la liste.
  assert.match(FACTURE_LIST, /onSaved=\{\(\) => \{ relire\(\); setDernierEncaissement\(payTarget\) \}\}/)
  assert.match(FACTURE_LIST, /const relire = \(\) => relireApresGeste\(dispatch\)/)
  assert.match(FACTURE_LIST, /export function relireApresGeste\(dispatch\) \{\s*(return )?dispatch\(fetchFactures\(\)\)/)
  // La modale locale (et ses constantes) ne vit plus ici.
  assert.doesNotMatch(FACTURE_LIST, /const handleEnregistrerPaiement/)
  assert.doesNotMatch(FACTURE_LIST, /const MODES_PAIEMENT/)
})

test('VX230 : le reste à payer de la vue entière est en tête, sans appel réseau', () => {
  assert.match(FACTURE_LIST, /total: totalReste\(deLaVue\)/)
  assert.match(FACTURE_LIST, /data-testid="factures-total"/)
})

test('VX230 : RelancesPage propose « Encaisser » et monte la MÊME modale, rechargée au save', () => {
  assert.match(RELANCES, /import PaiementDialog from '\.\/PaiementDialog'/)
  assert.match(RELANCES, /onClick=\{\(\) => setPayTarget\(r\)\}/)
  assert.match(RELANCES, /Encaisser/)
  assert.match(RELANCES, /<PaiementDialog[\s\S]{0,160}facture=\{payTarget\}[\s\S]{0,120}onSaved=\{load\}/)
})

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
