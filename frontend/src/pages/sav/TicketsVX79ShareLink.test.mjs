// VX79 — Lien interne partageable pour les tickets SAV : /sav?id=<pk> ouvre la
// fiche du ticket ciblé (patron ?lead= de LeadsPage), bouton « Copier le lien »
// pointé vers l'URL INTERNE, id introuvable → EmptyState inline.
// Vérifié contre la SOURCE (pas de node_modules dans ce worktree).
//   node --test src/pages/sav/TicketsVX79ShareLink.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const HERE = dirname(fileURLToPath(import.meta.url))
const SRC = readFileSync(join(HERE, 'TicketsPage.jsx'), 'utf8')
// Le bouton vit dans l'en-tête de la page (EnteteTickets).
const ENTETE = readFileSync(join(HERE, '..', '..', 'components', 'sav', 'EnteteTickets.jsx'), 'utf8')
const HOOK = readFileSync(join(HERE, '..', '..', 'hooks', 'useDeepLinkId.js'), 'utf8')

test('VX79 : ?id=<pk> ouvre le ticket ciblé (état dérivé, patron ?lead=)', () => {
  assert.match(SRC, /useSearchParams/)
  // Logique PARTAGÉE : hooks/useDeepLinkId.js (ENF19), consommée par cet écran.
  assert.match(HOOK, /const wantedId = searchParams\.get\('id'\)/)
  assert.match(HOOK, /const dansListe = useMemo\(/)
  assert.match(SRC, /deepItem: deepTicket, deepLoading, clearDeepLink \} = useDeepLinkId\(\s*searchParams, setSearchParams, items,/)
  assert.match(SRC, /const detailTicket = selected \?\? deepTicket/)
  assert.match(SRC, /<TicketDetail ticket=\{detailTicket\}/)
})

test('VX79 : fermer retire le paramètre ?id de l\'URL (ne ré-ouvre pas)', () => {
  assert.match(HOOK, /const clearDeepLink = \(\) =>/)
  assert.match(HOOK, /next\.delete\('id'\)/)
  assert.match(SRC, /const closeDetail = \(\) => \{ setSelected\(null\); clearDeepLink\(\) \}/)
  assert.match(SRC, /onClose=\{closeDetail\}/)
})

test('VX79 : « Copier le lien » pointe vers l\'URL INTERNE /sav?id=<pk>', () => {
  assert.match(ENTETE, /async function copierLien\(ticket\) \{/)
  assert.match(ENTETE, /window\.location\.origin\}\/sav\?id=\$\{ticket\.id\}/)
  assert.match(ENTETE, /navigator\.clipboard\?\.writeText/)
  assert.match(ENTETE, /onClick=\{\(\) => copierLien\(ticketOuvert\)\}/)
  assert.match(SRC, /ticketOuvert=\{detailTicket\}/)
})

test('VX79 : ?id=<pk> introuvable → EmptyState inline (pas de page blanche)', () => {
  assert.match(SRC, /const deepMissing = !!wantedId && !loading && !deepLoading && !deepTicket/)
  const block = SRC.slice(
    SRC.indexOf('{deepMissing && ('),
    SRC.indexOf('{deepMissing && (') + 400)
  assert.match(block, /<EmptyState/)
  assert.match(block, /Ticket introuvable/)
})
