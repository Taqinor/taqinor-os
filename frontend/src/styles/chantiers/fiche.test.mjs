// Nouveau fichier car : les règles de 62-fiche.css (verdict 3) se vérifient à côté des jetons.
// Règles LUES dans l'arbre postcss ; les pixels restent à juger à l'écran.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import postcss from 'postcss'

const FEUILLE = postcss.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '62-fiche.css'), 'utf8'))
const lire = (selecteur, dans = null) => {
  const decls = {}
  FEUILLE.walkRules((r) => {
    if ((r.parent.type === 'atrule' ? r.parent.params : null) !== dans || r.selector !== selecteur) return
    r.walkDecls((d) => { decls[d.prop] = d.value })
  })
  return decls
}

test('Fiche — le message WhatsApp coupe une adresse longue et défile chez lui', () => {
  const pre = lire("body:has(.ch-fiche-dialogue) [role='dialog']:not(.ch-fiche-dialogue) pre")
  assert.equal(pre['overflow-wrap'], 'anywhere')
  assert.equal(pre['overflow-y'], 'auto')
  assert.ok(pre['max-height'])
})

test('Fiche — le voile d’une fenêtre passe devant la fiche', () => {
  assert.equal(lire('.chantiers-v2.ch-fiche-dialogue')['z-index'], 'var(--z-overlay)')
})

test('Fiche — case à cocher : jamais étirée, cible de 44 px', () => {
  const cible = lire(".chantiers-v2 .ch-fiche__detail button[role='checkbox']::before")
  assert.equal(cible.width, 'var(--ch-cible)')
  assert.equal(cible.height, 'var(--ch-cible)')
  FEUILLE.walkRules(/ch-fiche__detail :is\(/, (r) => assert.match(r.selector, /button:not\(\[role='checkbox'\]\)/))
})

test('Fiche — la colonne de droite laisse la place aux ombres', () => {
  const colonne = lire('.chantiers-v2 .ch-fiche__colonne', '(min-width: 1024px)')
  assert.equal(colonne.margin, '-16px')
  assert.equal(colonne.padding, '16px')
})
