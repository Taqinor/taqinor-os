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

// Corps d'une règle `selecteur {` à partir de `depuis`, accolades équilibrées.
function regle(selecteur, depuis = 0) {
  const debut = CSS.indexOf(selecteur, depuis)
  assert.ok(debut > -1, `règle « ${selecteur} » introuvable`)
  const ouvrante = CSS.indexOf('{', debut)
  let profondeur = 0
  for (let i = ouvrante; i < CSS.length; i += 1) {
    if (CSS[i] === '{') profondeur += 1
    else if (CSS[i] === '}' && (profondeur -= 1) === 0) return CSS.slice(ouvrante + 1, i)
  }
  return assert.fail(`règle « ${selecteur} » non refermée`)
}

test('pager mobile : la colonne défile verticalement et ne devient jamais un scrolleur horizontal', () => {
  const pager = CSS.indexOf('scroll-snap-type: x mandatory')
  assert.ok(pager > -1, 'le pager mobile du board a disparu')
  const colonne = regle('.kb-col {', pager)
  assert.match(colonne, /scroll-snap-align:\s*start/)
  assert.match(colonne, /overflow-y:\s*auto/)
  assert.match(colonne, /overflow-x:\s*clip/)
  assert.doesNotMatch(colonne, /overflow-x:\s*hidden/)
})

test('les rangées du montant et du pied ne débordent pas de la carte', () => {
  for (const rangee of ['value', 'foot']) {
    const corps = regle(`.kb-card--lead .kb-card-${rangee} {`)
    assert.match(corps, /min-width:\s*0/)
    assert.match(corps, /overflow:\s*clip/)
  }
  assert.match(regle('.kb-card--lead .kb-card-montant {'), /min-width:\s*0/)
})

// Bloc « téléphone et tablette », sans ses commentaires.
const tactile = () => {
  const i = CSS.indexOf('APX7 — TELEPHONE ET TABLETTE')
  assert.ok(i > -1, 'bloc APX7 introuvable')
  const debut = CSS.lastIndexOf('/*', i)
  const suivant = CSS.indexOf('/* ====', i)
  return CSS.slice(debut, suivant > -1 ? suivant : undefined)
    .replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '')
}
const sansSurvol = () => tactile().slice(tactile().indexOf('@media (hover: none)'))

test('l’anatomie tactile dépend du survol et du pointeur, jamais d’une largeur d’écran', () => {
  const medias = tactile().match(/@media[^{]+/g) ?? []
  assert.ok(medias.length >= 2)
  for (const m of medias) {
    assert.doesNotMatch(m, /width/)
    assert.match(m, /hover:\s*(hover|none)|pointer:\s*coarse/)
  }
  assert.match(tactile(), /@media \(hover: none\)/)
  assert.match(tactile(), /@media \(hover: hover\)/)
  assert.doesNotMatch(tactile(), /#[0-9a-fA-F]{3,8}\b/)
})

test('sans survol : zone révélée fermée, actions visibles sur une rangée de 44px, sans doublon « Devis auto »', () => {
  const bloc = sansSurvol()
  assert.match(bloc, /\.kb-card--lead > \.kb-card-reveal \{[^}]*max-height: 0;/)
  assert.match(bloc, /\.kb-card--lead \.kb-card-value > \.kb-quick \{[^}]*opacity: 1;/)
  assert.match(bloc, /\.kb-card--lead \.kb-card-value \{[^}]*min-height: 44px;/)
  assert.match(bloc, /\.kb-card--lead \.kb-card-value > \.kb-quick > \.kb-flash \{\s*display: none;\s*\}/)
})

test('sans survol : seul le focus clavier déplie la zone, pas le toucher', () => {
  assert.match(sansSurvol(), /\.kb-card--lead:has\(:focus-visible\) > \.kb-card-reveal \{[^}]*max-height: 14rem;/)
  assert.doesNotMatch(sansSurvol(), /:focus-within > \.kb-card-reveal/)
})

test('pointeur fin : les actions n’occupent aucune largeur au repos, et reviennent au survol ou au focus', () => {
  const fin = tactile().slice(tactile().indexOf('@media (hover: hover)'))
  assert.match(fin, /\.kb-card--lead \.kb-card-value > \.kb-quick \{[^}]*max-width: 0;/)
  assert.match(fin, /:hover \.kb-card-value > \.kb-quick,\s*\.kb-card--lead:focus-within \.kb-card-value > \.kb-quick \{[^}]*max-width: none;/)
})

test('au pointeur grossier, la case et le menu gardent leur zone tactile élargie', () => {
  assert.match(CSS, /\.kb-check-hit::before,\s*\.kb-card-menu-btn::before/)
})
