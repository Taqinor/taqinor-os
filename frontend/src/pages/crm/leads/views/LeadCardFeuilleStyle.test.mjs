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

test('le nom tient sur deux lignes au plus, coupé par la feuille', () => {
  const bloc = regle('.kb-card--lead .kb-card-name {')
  assert.match(bloc, /-webkit-line-clamp: 2/)
  assert.match(bloc, /overflow: hidden/)
})

test('au survol rien ne bouge : la carte ne se soulève pas, les actions se posent par-dessus', () => {
  assert.match(regle('.lp-page[data-view] .kb-card--lead:hover {'), /transform: none/)
  const survol = tactile().slice(tactile().indexOf('@media (hover: hover)'))
  assert.match(survol, /\.kb-card--lead \.kb-card-value > \.kb-quick \{[^}]*position: absolute;/)
  assert.doesNotMatch(APX2(), /kb-card-reveal/)
})

test('le menu se voit sans survol ; un glisser ne suit pas le lien du nom', () => {
  assert.match(regle('.kb-card--lead .kb-card-menu-btn {'), /opacity: 1/)
  assert.match(regle('.kb-drag-source .kb-card--lead .kb-card-name {'), /pointer-events: none/)
})

test('le bloc de la carte ne code aucune couleur en dur', () => {
  const bloc = APX2().slice(0, APX2().indexOf('APX3 —')).replace(/\/\*[\s\S]*?\*\//g, '')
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

test('L5F-310 — pager mobile : la colonne est bornée par le tableau, c’est elle qui défile', () => {
  // `align-items: flex-start` du bureau laissait la colonne aussi haute que ses
  // cartes : aucun défilement vertical, et toute fin de colonne « visible ».
  const tableau = regle('.kb-board {', CSS.lastIndexOf('@media', CSS.indexOf('scroll-snap-type: x mandatory')))
  assert.match(tableau, /align-items:\s*stretch/)
})

test('les lignes 2 et 3 ne débordent pas de la carte', () => {
  for (const rangee of ['value', 'foot']) {
    assert.match(regle(`.kb-card--lead .kb-card-${rangee} {`), /min-width:\s*0/)
  }
  assert.match(regle('.kb-card--lead .kb-card-lieu {'), /text-overflow:\s*ellipsis/)
  // L'action tient sur une ligne : à l'étroit elle passe sous la pastille, et ne
  // finit en points de suspension que plus longue que la carte entière.
  for (const decl of [/white-space:\s*nowrap/, /text-overflow:\s*ellipsis/, /max-width:\s*100%/]) {
    assert.match(regle('.kb-card--lead .kb-quoi-texte {'), decl)
  }
  assert.match(regle('.kb-card--lead .kb-card-foot > .kb-quoi {'), /flex-wrap:\s*wrap/)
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

test('sans survol : actions dans le flux sur une rangée de 44px, sans doublon « Devis auto »', () => {
  const bloc = sansSurvol()
  assert.doesNotMatch(bloc, /position: absolute/)
  assert.match(bloc, /\.kb-card--lead \.kb-card-value \{[^}]*min-height: 44px;/)
  assert.match(bloc, /\.kb-card--lead \.kb-card-value > \.kb-quick > \.kb-flash \{\s*display: none;\s*\}/)
})

test('survol possible : les actions sont invisibles au repos, et reviennent au survol ou au focus', () => {
  const fin = tactile().slice(tactile().indexOf('@media (hover: hover)'))
  assert.match(fin, /\.kb-card--lead \.kb-card-value > \.kb-quick \{[^}]*opacity: 0;/)
  assert.match(fin, /:hover \.kb-card-value > \.kb-quick,\s*\.kb-card--lead:focus-within \.kb-card-value > \.kb-quick \{[^}]*opacity: 1;/)
})

test('au pointeur grossier, la case et le menu gardent leur zone tactile élargie', () => {
  assert.match(CSS, /\.kb-check-hit::before,\s*\.kb-card-menu-btn::before/)
})

test('L5F-181 — au doigt, les 44 × 44 de la case tiennent DANS la carte, sans couvrir le nom', () => {
  // Centrée sur la case, la zone dépassait de 10 px le bord gauche de la carte :
  // il n'en restait que 34 de large. Elle part du bord, le nom commence après.
  assert.match(regle('.kb-card--lead .kb-check-hit::before {'), /left:\s*-2px;[\s\S]*transform:\s*translate\(0, -50%\)/)
  const case24 = Number(regle('.kb-card--lead .kb-check-hit {').match(/width:\s*(\d+)px/)[1])
  const tete = CSS.lastIndexOf('.kb-card--lead .kb-card-head {')
  const ecart = Number(regle('.kb-card--lead .kb-card-head {', tete).match(/gap:\s*(\d+)px/)[1])
  const retrait = Number(regle('.kb-card--lead .kb-check-hit + .kb-card-name {').match(/margin-left:\s*(\d+)px/)[1])
  assert.ok(case24 + ecart + retrait >= 44, `le nom commence à ${case24 + ecart + retrait} px`)
})

/* L5F-178 — la maquette fait 12 px de bord à contenu (10 en haut et en bas aux
   écrans bas). La carte a une bordure transparente de 1 px : le padding la
   déduit, sinon chaque carte fait 2 px de trop. */
test('carte au repos : bordure de 1 px comprise, le retrait est celui de la maquette', () => {
  assert.match(regle('.kb-card--lead {', CSS.indexOf('APX2 — LA CARTE LEAD AU REPOS')), /padding: 11px;/)
  const bas = CSS.indexOf('@media (max-height: 800px)', CSS.indexOf('APX2 — LA CARTE LEAD AU REPOS'))
  assert.match(regle('.kb-card--lead {', bas), /padding: 9px 11px;/)
})
