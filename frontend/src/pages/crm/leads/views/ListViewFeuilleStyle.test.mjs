// Nouveau fichier car : les gardes de feuille de style du tableau des leads
// (rangées de groupe collantes, colonne épinglée, densité, cellule Lead) ne
// sont pas observables dans jsdom (`css: false`). Regardés :
// ListView.rendu.test.jsx (rendu, n'applique aucune feuille),
// KanbanEnteteStyles.test.mjs (en-tête de colonne kanban) et
// LeadCardFeuilleStyle.test.mjs (carte lead). Ne lit que des feuilles de style.
//   node --test src/pages/crm/leads/views/ListViewFeuilleStyle.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { resolveCss } from '../../../../test/readCss.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const lire = (chemin) => resolveCss(join(HERE, chemin)).replace(/\r\n/g, '\n')
const CSS = lire('../../../../index.css')
const JETONS = lire('../../../../design/tokens.css')

/** Le bloc « vue liste dense », du commentaire d'ouverture au bandeau suivant. */
function blocDense() {
  const i = CSS.indexOf('APX5 — LA VUE LISTE ASSUME')
  assert.ok(i > -1, 'bloc de densité de la liste introuvable')
  const debut = CSS.lastIndexOf('/*', i)
  const suivant = CSS.indexOf('/* ====', i)
  return suivant > -1 ? CSS.slice(debut, suivant) : CSS.slice(debut)
}
const sansCommentaires = () => blocDense().replace(/\/\*[\s\S]*?\*\//g, '')
const regle = (selecteur) => {
  const bloc = blocDense()
  const i = bloc.indexOf(`${selecteur} {`)
  assert.ok(i > -1, `règle ${selecteur} absente`)
  return bloc.slice(i, bloc.indexOf('}', i))
}

test('la rangée de groupe colle sous l’en-tête, à la hauteur mesurée', () => {
  assert.match(CSS, /\.lv-table tr\.lv-group td \{[^}]*position: sticky;[^}]*top: var\(--lv-thead-h, 37px\);/)
})

test('la cible de repli d’un groupe fait au moins 44px', () => {
  assert.match(CSS, /\.lv-group-toggle \{[^}]*min-height: 44px;/)
})

test('largeurs de colonnes figées, ombre de la colonne nom au défilement', () => {
  assert.match(CSS, /\.lv-table \{\s*table-layout: fixed;\s*\}/)
  assert.match(CSS, /\.lv-wrap\.lv-scrolled-x \.lv-sticky-name \{\s*box-shadow: /)
})

test('la hauteur de ligne vient du jeton de densité partagé, présent dans les deux densités', () => {
  assert.match(blocDense(), /\.lv-table td \{\s*\n\s*padding: var\(--row-py\) 12px;\s*\n\s*\}/)
  assert.match(blocDense(), /\.lv-table th \{\s*\n\s*padding: var\(--row-py\) 12px;\s*\n\s*\}/)
  assert.match(JETONS, /\[data-density='compact'\] \{[^}]*--row-py: 0\.375rem;/)
  assert.match(JETONS, /--row-py: 0\.625rem;/)
})

test('la densité de la liste ne touche ni le tableau partagé ni la densité par vue', () => {
  assert.doesNotMatch(sansCommentaires(), /\.data-table|densityOverride/)
})

test('la cellule Lead est une rangée ; nom et société tronquent ; contacts à droite', () => {
  assert.match(regle('.lv-lead-cell'), /flex-direction: row;[\s\S]*flex-wrap: nowrap;/)
  for (const sel of ['.lv-lead-cell .lv-lead-name', '.lv-lead-cell .lv-lead-societe']) {
    for (const decl of [/white-space: nowrap/, /text-overflow: ellipsis/, /overflow: hidden/]) {
      assert.match(regle(sel), decl, sel)
    }
  }
  assert.match(regle('.lv-lead-contact'), /margin-left: auto;/)
})

test('au téléphone, la cellule Lead repasse en colonne', () => {
  const bloc = blocDense()
  const i = bloc.indexOf('@media (max-width: 768px)')
  assert.ok(i > -1, 'repli mobile absent')
  assert.match(bloc.slice(i), /\.lv-lead-cell \{\s*\n\s*flex-direction: column;/)
})

test('aucune couleur en dur dans le bloc de densité', () => {
  assert.doesNotMatch(sansCommentaires(), /#[0-9a-fA-F]{3,8}\b/)
})

// Lisibilité mesurée dans la page : ces règles tiennent le texte à 4,5 pour 1
// et le contour de la recherche comme le repère de focus à 3 pour 1.
const regles = (chemin) => lire(chemin).replace(/\/\*[\s\S]*?\*\//g, '')

test('aucun texte de la liste n’est pâli par transparence ou filtre', () => {
  assert.doesNotMatch(regles('../../../../styles/lead/24-liste.css'), /\.lv-row-archived[^{]*\{[^}]*opacity/)
  assert.doesNotMatch(regles('../../../../styles/lead/23-kanban.css'), /\.kb-card-perdu \.kb-card-sub[^{]*\{/)
  assert.match(regles('../../../../styles/lead/20-leadspage.css'), /\.ap-trigger:disabled \{ opacity: 1; \}/)
})

test('la recherche a un contour et le focus un repère plein', () => {
  const page = regles('../../../../styles/lead/20-leadspage.css')
  assert.match(page, /\.fb-search input \{\s*border: 1px solid var\(--contour-champ\);/)
  assert.match(page, /:focus-visible \{\s*outline: 2px solid var\(--lien\);/)
  assert.doesNotMatch(regles('../../../../styles/lead/24-liste.css'), /outline: 2px solid var\(--or[,)]/)
})
