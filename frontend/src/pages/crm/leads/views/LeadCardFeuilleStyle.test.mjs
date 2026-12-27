/* Nouveau fichier car : les gardes de feuille de style de la carte lead ne sont
   pas observables dans jsdom (`css: false`). Regardés : LeadCard.rendu.test.jsx
   (rendu, n'applique aucune feuille), KanbanEnteteStyles.test.mjs (en-tête de
   colonne) et LeadCardTouchPII.test.mjs (taille des cibles tactiles). */
//   node --test src/pages/crm/leads/views/LeadCardFeuilleStyle.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { resolveCss } from '../../../../test/readCss.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const CSS = resolveCss(join(HERE, '../../../../index.css'))

const depuis = (ancre) => {
  const i = CSS.indexOf(ancre)
  assert.ok(i > -1, `« ${ancre} » introuvable dans la feuille`)
  return CSS.slice(i)
}
const APX2 = () => depuis('APX2 — LA CARTE LEAD AU REPOS')

test('la densité ne touche que la carte lead, jamais le .kb-card partagé', () => {
  for (const ligne of APX2().split('\n')) {
    assert.doesNotMatch(ligne, /^\s*\.kb-card[^-]/, `règle non scopée : ${ligne.trim()}`)
  }
})

test('le nom est tronqué sur une seule ligne par la feuille', () => {
  const bloc = depuis('.kb-card--lead .kb-card-name {').slice(0, 400)
  assert.match(bloc, /white-space: nowrap/)
  assert.match(bloc, /text-overflow: ellipsis/)
})

test('la zone révélée s’ouvre au survol, au focus clavier et sans survol, jamais selon la largeur', () => {
  const bloc = APX2()
  assert.match(bloc, /@media \(hover: hover\) \{\s*\n\s*\.kb-card--lead:hover > \.kb-card-reveal/)
  assert.match(bloc, /\.kb-card--lead:focus-within > \.kb-card-reveal \{/)
  assert.match(bloc, /@media \(hover: none\) \{/)
  for (const m of bloc.split('@media').filter((x) => /kb-card-reveal/.test(x))) {
    assert.doesNotMatch(m.split('{')[0], /width/)
  }
})

test('repliée, la zone reste focalisable : hauteur nulle, jamais visibility:hidden', () => {
  const regle = APX2()
  const bloc = regle.slice(regle.indexOf('.kb-card--lead .kb-card-reveal {')).slice(0, 500)
  assert.match(bloc, /max-height: 0/)
  assert.doesNotMatch(bloc, /visibility:\s*hidden/)
})

test('mouvement réduit : dépliage sans transition', () => {
  assert.match(APX2(), /@media \(prefers-reduced-motion: reduce\) \{\s*\n\s*\.kb-card--lead \.kb-card-reveal \{ transition: none; \}/)
})

test('les tons de signaux sont des jetons sémantiques, aucun hex dans le bloc', () => {
  const bloc = APX2()
  const tons = {
    danger: '--destructive', warning: '--warning-text', info: '--info',
    success: '--success', muted: '--muted-foreground',
  }
  for (const [ton, jeton] of Object.entries(tons)) {
    assert.match(bloc, new RegExp(`\\.kb-signal-${ton} \\{ color: var\\(${jeton}\\); \\}`))
  }
  assert.doesNotMatch(bloc, /#[0-9a-fA-F]{3,8}\b/)
})

test('la case est masquée au repos et révélée par la sélection en cours, hors de la garde de survol', () => {
  assert.match(CSS, /\.kb-card-check \{\s*\r?\n\s*opacity: 0;/)
  const i = CSS.indexOf('.kb-card-selection-active .kb-card-check {')
  assert.ok(i > 0, 'règle de sélection introuvable')
  assert.match(CSS.slice(i, i + 90), /opacity: 1;/)
  const survol = CSS.search(/@media \(hover: hover\) \{\r?\n\s*\.kb-card:hover \.kb-card-check/)
  assert.ok(survol > i, 'la révélation par sélection précède la garde de survol et vit hors d’elle')
})
