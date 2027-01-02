// APX13 — la chaîne documentaire est visible PARTOUT, pas seulement sur la
// liste des devis. Ce test verrouille (a) la dérivation de la piste vue d'une
// facture et d'un bon de commande, (b) le fait qu'aucune clé du funnel
// STAGES.py (règle #2) n'entre dans la couche STATUTS DOCUMENT (règle #4),
// (c) le câblage réel des deux nouveaux écrans.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { DOC_STATUT_TRACK, bonCommandeTrack } from './documentChain.js'
import { lireSourcesDevisList } from '../../pages/ventes/devisList/lireSources.mjs'
import { lireSourcesFactureList } from '../../pages/ventes/factureList/lireSources.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
// SPL211 — la liste des factures vit en FactureList.jsx + factureList/*.
const page = (f) => (f === 'FactureList.jsx'
  ? lireSourcesFactureList()
  : readFileSync(path.join(__dirname, '..', '..', 'pages', 'ventes', f), 'utf8'))

test('la piste est la chaîne DOCUMENT, jamais le funnel STAGES.py (règles #2/#4)', () => {
  assert.deepEqual(
    DOC_STATUT_TRACK.map(s => s.key),
    ['brouillon', 'envoye', 'accepte', 'bc', 'facture', 'chantier'],
  )
  // Les 6 clés canoniques du funnel CRM n'ont RIEN à faire ici.
  const src = readFileSync(path.join(__dirname, 'documentChain.js'), 'utf8')
  for (const stage of ['NEW', 'CONTACTED', 'QUOTE_SENT', 'FOLLOW_UP', 'SIGNED', 'COLD']) {
    assert.doesNotMatch(src, new RegExp(`['"\`]${stage}['"\`]`), `clé de funnel ${stage} interdite`)
  }
})

test('un bon de commande avance d’un cran une fois facturé', () => {
  assert.deepEqual(bonCommandeTrack({ statut: 'confirme' }), { current: 'bc', blocked: [] })
  assert.deepEqual(
    bonCommandeTrack({ statut: 'livre', has_facture: true }),
    { current: 'facture', blocked: [] },
  )
})

test('un bon de commande annulé marque la puce BC en anomalie', () => {
  assert.deepEqual(bonCommandeTrack({ statut: 'annule' }), { current: 'bc', blocked: ['bc'] })
})

test('la piste est réellement rendue sur les bons de commande', () => {
  // L5 Ventes lot 9 — la facture montre « Toute la vente » dans sa fiche, plus la piste.
  const src = page('BonCommandeList.jsx')
  assert.match(src, /import DocumentStageTrack from '\.\.\/\.\.\/ui\/DocumentStageTrack'/)
  assert.match(src, /\{\.\.\.bonCommandeTrack\(/, 'piste non dérivée')
  assert.match(page('factureList/FacturePanneau.jsx'), /Toute la vente/)
})

test('l’amont est cliquable et pointe sur le paramètre que DevisList lit vraiment', () => {
  // `?ref=` n'est lu nulle part (vérifié) : le lien atterrissait sur la liste
  // nue. `?devis=<id>` est le deep-link QX12 qui surligne et scrolle.
  for (const file of ['FactureList.jsx', 'BonCommandeList.jsx']) {
    const src = page(file)
    assert.match(src, /\/ventes\/devis\?devis=\$\{encodeURIComponent\(/, `${file} : lien amont absent`)
    assert.doesNotMatch(src, /\/ventes\/devis\?ref=/, `${file} : lien mort ?ref= encore présent`)
  }
  // DevisList lit bien ce paramètre.
  assert.match(lireSourcesDevisList(), /searchParams\.get\('devis'\)/)
})

test('la définition de la chaîne n’existe qu’UNE fois', () => {
  // DevisList consommait sa propre copie du tableau : il importe désormais
  // la source partagée.
  // SPL203 — la ligne (DevisRow) vit dans devisList/ : un niveau de plus.
  const src = lireSourcesDevisList()
  assert.match(src, /import \{ DOC_STATUT_TRACK \} from '(\.\.\/)+features\/ventes\/documentChain(\.js)?'/)
  assert.doesNotMatch(src, /const DOC_STATUT_TRACK = \[/)
})
