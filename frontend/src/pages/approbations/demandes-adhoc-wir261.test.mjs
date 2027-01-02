// WIR261 — cycle « complément d'information » (ZCTR8) enfin atteignable depuis
// l'onglet « Demandes ad-hoc » : les demandes `info_requested` restaient
// invisibles (seul `status=pending` était chargé), et automationApi exposait
// `demandeInfoApprovalRequest`/`resoumettreApprovalRequest`/
// `deleteApprovalRequestType` sans AUCUN appelant applicatif (dead code,
// couvert seulement par le test de SOURCE demandes-adhoc-wir62.test.mjs).
// Vérification de SOURCE (JSX, pas de node_modules dans ce lane — cf.
// demandes-adhoc-wir62.test.mjs).
//   node --test src/pages/approbations/demandes-adhoc-wir261.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const HERE = dirname(fileURLToPath(import.meta.url))
const PAGE = readFileSync(join(HERE, 'MesDemandes.jsx'), 'utf8')

test('compléter : les valeurs viennent de la demande info_requested', () => {
  assert.match(PAGE, /getApprovalRequests\(\{ \.\.\.p, status: 'info_requested' \}\)/)
})

// « tests des 3 appels » (Done WIR261) : resoumettre et supprimer un type ; la
// demande de complément se fait depuis la fiche (`Fiche.jsx`).
test('appel 2/3 — « Compléter ma demande », payload corrigé', () => {
  assert.match(PAGE, /const confirmResoumettre = async \(\) => \{/)
  assert.match(
    PAGE,
    /automationApi\.resoumettreApprovalRequest\(\s*resoumettreState\.demande\.id, resoumettreState\.values\)/,
  )
  // Offert seulement dans « Mes demandes » (`?vue=mes_demandes`) : jamais à un tiers.
  assert.match(PAGE, /useVue\('mes_demandes'\)/)
})

test('appel 3/3 — suppression d’un type (403 FR toléré, jamais un crash)', () => {
  assert.match(PAGE, /const supprimerType = async \(type\) => \{/)
  assert.match(PAGE, /automationApi\.deleteApprovalRequestType\(type\.id\)/)
  assert.match(
    PAGE,
    /toast\.error\(err\?\.response\?\.data\?\.detail \|\| 'Suppression impossible \(réservé admin \?\)\.'\)/,
  )
})

test('une demande à compléter reste visible et affiche son motif', () => {
  assert.match(PAGE, /r\.etat === 'complement'/)
  assert.match(PAGE, /Motif : « \{r\.motif\} »/)
})
