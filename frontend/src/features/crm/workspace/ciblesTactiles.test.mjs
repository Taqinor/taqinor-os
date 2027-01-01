// L5F-242 — garde de la feuille : sur tout écran tactile, les cibles de la fiche font 44 px.
// La vraie preuve est un comptage au navigateur ; ici on empêche la règle de disparaître.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../../../styles/lead/107-fiche-telephone.css', import.meta.url), 'utf8')

test('L5F-242 — un bloc tactile porte les cibles de la fiche à var(--cible)', () => {
  const bloc = css.split('@media (pointer: coarse) {')[1]
  assert.ok(bloc, 'bloc @media (pointer: coarse) sans condition de largeur')
  for (const cible of [
    'input', 'select', 'textarea.chatter-note-input', 'button.inline-flex', 'button.btn',
    '.btn-icon-danger', '.lv-score-badge', '.lw-dup-link', '.lw-chiffre-lien', '.lw-chiffres-geste',
    '.lw-stagepill', '.lw-table-tout', '.lw-table-ligne', 'summary', 'a.lw-facts-ref',
    'a.lw-rail-contact-link', 'a.gen-hint', '[role="checkbox"]',
  ]) assert.ok(bloc.includes(cible), `cible absente : ${cible}`)
  assert.match(bloc, /min-height:\s*var\(--cible\)/)
})
