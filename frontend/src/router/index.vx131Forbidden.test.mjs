// VX131(c) — Vérification structurelle (node --test, sans jsdom/vitest dans ce
// worktree) : un refus de rôle/permission (roleLoader) doit atterrir sur un
// écran DÉDIÉ (features/auth/AccesRefuse.jsx) au lieu de rebondir en silence vers
// /dashboard.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const routerSrc = readFileSync(path.join(__dirname, 'index.jsx'), 'utf8')

test('roleLoader redirige un refus vers /403 avec le droit qui manque, plus vers /dashboard', () => {
  assert.match(routerSrc, /redirect\(droit \? `\/403\?droit=\$\{droit\}` : `\/403\$\{reserve \? '\?niveau=admin' : ''\}`\)/)
  assert.doesNotMatch(routerSrc, /return allowed \? null : redirect\('\/dashboard'\)/)
})

test('la route "/403" rend AccesRefuse (dans WithLayout), gatée par authLoader', () => {
  assert.match(
    routerSrc,
    /\{\s*path:\s*'\/403',\s*loader:\s*authLoader,\s*element:\s*<WithLayout><AccesRefuse \/><\/WithLayout>\s*\}/,
  )
})
