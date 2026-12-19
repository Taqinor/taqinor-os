// VX79 — Lien interne partageable pour les chantiers : /chantiers?id=<pk> ouvre
// le panneau du chantier ciblé (patron ?lead= de LeadsPage), bouton « Copier le
// lien » pointé vers l'URL INTERNE, id introuvable → EmptyState inline.
// Vérifié contre la SOURCE (pas de node_modules dans ce worktree).
//   node --test src/pages/installations/InstallationsVX79ShareLink.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const HERE = dirname(fileURLToPath(import.meta.url))
const SRC = readFileSync(join(HERE, 'InstallationsPage.jsx'), 'utf8')
const HOOK = readFileSync(join(HERE, '..', '..', 'hooks', 'useDeepLinkId.js'), 'utf8')

test('VX79 : ?id=<pk> ouvre le chantier ciblé (état dérivé, patron ?lead=)', () => {
  assert.match(SRC, /useSearchParams/)
  // Logique PARTAGÉE : hooks/useDeepLinkId.js (ENF19), consommée par cet écran.
  assert.match(HOOK, /const wantedId = searchParams\.get\('id'\)/)
  assert.match(HOOK, /const dansListe = useMemo\(/)
  assert.match(SRC, /useDeepLinkId\(\s*searchParams, setSearchParams, items,/)
  // Le panneau suit l'URL (rejeu C3) : ?id= décide ; la sélection n'est reprise que si elle est ce chantier,
  // sinon le chantier du lien profond ; sans ?id= (retour navigateur), le panneau se ferme.
  assert.match(SRC, /const detailItem = wantedId\s*\?\s*\(\(selected && String\(selected\.id\) === String\(wantedId\)\) \? selected : deepItem\)\s*:\s*null/)
  assert.match(SRC, /<InstallationDetail installation=\{detailItem\}/)
})

test('VX79 : fermer retire le paramètre ?id de l\'URL (ne ré-ouvre pas)', () => {
  assert.match(HOOK, /const clearDeepLink = \(\) =>/)
  assert.match(HOOK, /next\.delete\('id'\)/)
  assert.match(SRC, /const onClose = \(\) => \{ setSelected\(null\); clearDeepLink\(\) \}/)
})

test('VX79 : « Copier le lien » pointe vers l\'URL INTERNE /chantiers?id=<pk>', () => {
  assert.match(SRC, /const copierLien = async \(it\) =>/)
  assert.match(SRC, /window\.location\.origin\}\/chantiers\?id=\$\{it\.id\}/)
  assert.match(SRC, /navigator\.clipboard\?\.writeText/)
  assert.match(SRC, /onClick=\{\(\) => copierLien\(detailItem\)\}/)
})

test('VX79 : ?id=<pk> introuvable → EmptyState inline (pas de page blanche)', () => {
  assert.match(SRC, /const deepMissing = !!wantedId && !loading && !deepLoading && !deepItem/)
  const block = SRC.slice(
    SRC.indexOf('{deepMissing && ('),
    SRC.indexOf('{deepMissing && (') + 400)
  assert.match(block, /<EmptyState/)
  assert.match(block, /Chantier introuvable/)
})
