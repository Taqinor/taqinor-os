// VX95 — câblage de toastWithUndo (primitive zéro consommateur avant cette
// tâche) : archivage/désarchivage leads (ListView + BulkActionBar via
// LeadsPage.runBulk), drop kanban en avant (LeadsPage.changeStage), et
// archivage/désarchivage stock (StockList). Vérifié contre la SOURCE (pas de
// node_modules dans ce worktree/lane) :
//   node --test src/pages/crm/leads/VX95ForgivenessKanbanArchive.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const HERE = dirname(fileURLToPath(import.meta.url))
const LIST_VIEW = readFileSync(join(HERE, 'views', 'useGestesTableau.js'), 'utf8')
// L'écran des leads vit dans la page et les hooks qu'elle assemble.
const LEADS_PAGE = ['LeadsPage.jsx', 'useActionsMasse.js', 'useGestesLead.js']
  .map((f) => readFileSync(join(HERE, f), 'utf8')).join('\n')
const STOCK_LIST = readFileSync(
  join(HERE, '..', '..', 'stock', 'StockList.jsx'), 'utf8',
)

// EZ14 — le motif VX95 (« appliquer tout de suite, l'inverse à l'annulation »)
// est INCHANGÉ ; il passe désormais par l'util unique `mutateWithUndo`, qui
// n'accepte PAS de commit différé. Ce que VX95 protège reste vrai : l'undo
// d'un archivage est une restauration, et réciproquement.
test('VX95/EZ14 : archiver un lead offre l’undo dont l’inverse est restoreLead', () => {
  const start = LIST_VIEW.indexOf('const onArchive =')
  assert.ok(start > 0)
  const block = LIST_VIEW.slice(start, start + 700)
  assert.match(block, /mutateWithUndo\(\{/)
  assert.match(block, /apply: \(\) => dispatch\(archiveLead\(lead\.id\)\)\.unwrap\(\)/)
  assert.match(block, /revert: \(\) => dispatch\(restoreLead\(lead\.id\)\)\.unwrap\(\)/)
})

test('VX95/EZ14 : restaurer un lead offre l’undo dont l’inverse est archiveLead', () => {
  const start = LIST_VIEW.indexOf('const onRestore =')
  assert.ok(start > 0)
  const block = LIST_VIEW.slice(start, start + 700)
  assert.match(block, /mutateWithUndo\(\{/)
  assert.match(block, /apply: \(\) => dispatch\(restoreLead\(lead\.id\)\)\.unwrap\(\)/)
  assert.match(block, /revert: \(\) => dispatch\(archiveLead\(lead\.id\)\)\.unwrap\(\)/)
})

test('LeadsPage.runBulk : archive/unarchive en masse déclenchent toastWithUndo avec action inverse sur le même lot', () => {
  const start = LEADS_PAGE.indexOf('const runBulk =')
  assert.ok(start > 0)
  const block = LEADS_PAGE.slice(start, LEADS_PAGE.indexOf('const exportSelection =', start))
  assert.match(block, /toastWithUndo\(/)
  assert.match(block, /reverse = action === 'archive' \? 'unarchive' : 'archive'/)
  assert.match(block, /bulkLeads\(\{ ids, action: reverse \}\)/)
})

test('LeadsPage.changeStage : le drop kanban en avant réussi propose annulerEtape (L5F-253) restaurant l’étape antérieure EXACTE', () => {
  const start = LEADS_PAGE.indexOf('const changeStage =')
  assert.ok(start > 0)
  const block = LEADS_PAGE.slice(start, start + 3000)
  assert.match(block, /annulerEtape\(/)
  // Restaure `prev` (l'étape AVANT le drop), pas une valeur recalculée.
  assert.match(block, /leadStagePatched\(\{ id: lead\.id, stage: prev \}\)/)
  // LB39 — le PATCH arrière porte désormais le marqueur d'annulation : sans
  // lui, la garde funnel du serializer 400ait TOUT recul et chaque
  // « Annuler » finissait en « Annulation impossible » (undo mort en prod).
  // Le serveur revérifie le marqueur (mouvement inverse exact + fenêtre
  // courte) — il n'autorise rien à lui seul.
  assert.match(block, /updateLead\(\{\s*id: lead\.id, data: \{ stage: prev, undo: true \},\s*\}\)/)
  // Le chemin AVANT (le drop lui-même) ne porte JAMAIS le marqueur d'undo.
  const forward = block.slice(0, block.indexOf('annulerEtape('))
  assert.match(forward, /const data = \{ stage: newStage \}/)
  assert.doesNotMatch(forward, /undo: true/)
  // ORDRE FONDATEUR 2026-08-01 — le marqueur de RECUL CONFIRMÉ n'est ajouté au
  // corps que si l'appelant l'a demandé : un drop en avant reste un PATCH nu.
  assert.match(forward, /if \(confirmeRecul\) data\.confirme_recul = true/)
})

test('LeadsPage.changeStage : la DÉCISION de sens reste en amont (KanbanView) — cette fonction ne la duplique pas', () => {
  // Le sens du mouvement se juge dans KanbanView.handleDragEnd, AVANT l'appel
  // à onChangeStage/changeStage — qui ne fait que TRANSPORTER la réponse.
  // changeStage ne contient donc aucune logique de rang de funnel : ni un
  // `stageRank` local (bug #7), ni un appel aux prédicats de stages.js.
  const start = LEADS_PAGE.indexOf('const changeStage =')
  const end = LEADS_PAGE.indexOf('\n  }', start)
  const block = LEADS_PAGE.slice(start, end)
  assert.doesNotMatch(block, /stageRank/)
  assert.doesNotMatch(block, /isStageMove(Allowed|Backward)/)
})

test('StockList : archiver un produit (delete → archived) affiche toastWithUndo restaurant via unarchiveProduit', () => {
  const start = STOCK_LIST.indexOf('const handleDelete =')
  assert.ok(start > 0)
  const block = STOCK_LIST.slice(start, start + 900)
  assert.match(block, /toastWithUndo\(/)
  assert.match(block, /unarchiveProduit\(p\.id\)/)
})

test('StockList : désarchiver un produit affiche toastWithUndo ré-archivant via patchProduit (ASTK83)', () => {
  const start = STOCK_LIST.indexOf('const handleUnarchive =')
  assert.ok(start > 0)
  const block = STOCK_LIST.slice(start, start + 700)
  assert.match(block, /toastWithUndo\(/)
  assert.match(block, /patchProduit\(p\.id, \{ is_archived: true \}\)/)
})

test('LeadsPage.changeStage : un échec sans réponse relit le lead au lieu de revenir en arrière (ACNC53)', () => {
  const start = LEADS_PAGE.indexOf('const changeStage =')
  assert.ok(start > 0)
  const block = LEADS_PAGE.slice(start, start + 6000)
  const catchBlock = block.slice(block.indexOf('} catch (err) {'))
  // Rejet sans corps (chaîne) : relecture par getLead, puis l'étape SERVIE.
  assert.match(catchBlock, /typeof err === 'string' \|\| err == null/)
  assert.match(catchBlock, /crmApi\.getLead\(lead\.id\)/)
  assert.match(catchBlock, /leadStagePatched\(\{ id: lead\.id, stage: servie \}\)/)
  // Relecture en échec : retour arrière sur l'étape précédente.
  assert.match(catchBlock, /catch \{ servie = prev \}/)
  // Étape servie = étape demandée : pas de message d'échec.
  assert.match(catchBlock, /if \(servie === newStage\) return/)
})
