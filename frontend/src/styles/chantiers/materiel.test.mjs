// Nouveau fichier car : les règles de 65-materiel.css (ACHT1403) se vérifient ici, à côté des
// jetons ; le test de l'écran (MaterielChantiers.test.jsx) ne juge que le rendu.
// Règles LUES dans l'arbre postcss ; les pixels restent à juger à l'écran.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import postcss from 'postcss'

const FEUILLE = postcss.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '65-materiel.css'), 'utf8'))

/* Déclarations d'un sélecteur exact ; `dans` = paramètres de la règle @ qui l'enveloppe (null : aucune). */
function regle(selecteur, dans = null) {
  const decls = {}
  FEUILLE.walkRules((r) => {
    const enveloppe = r.parent.type === 'atrule' ? r.parent.params : null
    if (enveloppe !== dans || !r.selectors.includes(selecteur)) return
    r.walkDecls((d) => { decls[d.prop] = d.important ? `${d.value} !important` : d.value })
  })
  return decls
}
const verifier = (selecteur, attendu, dans) => {
  const lu = regle(selecteur, dans)
  for (const [prop, valeur] of Object.entries(attendu)) assert.equal(lu[prop], valeur, `${selecteur} { ${prop} }`)
}
const MARGE_HAUTE = 'max(20px, env(safe-area-inset-top))'

test('Matériel — la colonne de droite garde sa hauteur, le bouton or suit les articles', () => {
  verifier('.chantiers-v2 .mat-colonne', { 'align-self': 'flex-start' })
  verifier('.chantiers-v2 .mat-commande', { flex: 'none' })
  verifier('.chantiers-v2 .mat-bouton-or', { 'margin-top': '16px' })
})

test('Matériel — en plein cadre au bureau, chaque liste défile dans sa carte', () => {
  const plein = (classe, attendu) => verifier(`.ch-coque[data-cadre='plein'] ${classe}`, attendu, '(min-width: 1366px) and (min-height: 760px)')
  plein('.mat', { height: 'calc(100vh - 104px)', 'min-height': '0' })
  plein('.mat-rangee--bas', { flex: '1 1 0', 'min-height': '0' })
  plein('.mat-defile', { 'min-height': '0' })
  plein('.mat-defile > ul', { 'min-height': '0', 'overflow-y': 'auto' })
  plein('.mat-bouton-or', { 'margin-top': 'auto' })
  // Les articles et les équipes défilent, jamais les boutons.
  plein('.mat-commande', { 'min-height': '296px' })
  plein('.mat-commande__liste', { 'min-height': '0', 'overflow-y': 'auto' })
  plein('.mat-commande > :not(.mat-commande__liste)', { flex: 'none' })
  plein('.mat-charger__equipes', { 'min-height': '0', 'overflow-y': 'auto' })
  plein('.mat-charger > .mat-geste', { flex: 'none' })
})

test('Matériel — ce qui dépasse à droite se voit : bord fondu, et une fenêtre basse se resserre', () => {
  verifier('.chantiers-v2 [data-dessous]', { 'mask-image': 'linear-gradient(to top, transparent, var(--ch-texte-1) 28px)' })
  const basse = '(min-width: 1366px) and (min-height: 760px) and (max-height: 859px)'
  verifier(".ch-coque[data-cadre='plein'] .mat-commande", { 'min-height': '268px' }, basse)
  verifier(".ch-coque[data-cadre='plein'] .mat-commande .mat-sous", { display: 'none' }, basse)
})

test('Matériel — bandeau des 7 jours : pastille d\'un cinquième, « ! manque » en or, signe sur 12 px', () => {
  verifier('.chantiers-v2 .mat-sept__jour', { flex: '0 1 calc((100% - 32px) / 5)' })
  verifier('.chantiers-v2 .mat-sept__total', { 'align-items': 'last baseline' })
  // Sélecteur doublé : à poids égal, la règle grise écrite plus bas l'emportait.
  verifier('.chantiers-v2 .mat-sept__jour.mat-sept__jour--manque span', { color: 'color-mix(in srgb, var(--ch-or) 62%, var(--ch-navy-texte))' })
  verifier('.chantiers-v2 .mat-sept__jour span > b', { width: '12px' })
})

test('Matériel — six ou sept jours : une ligne par texte, le signe s\'efface quand la place manque', () => {
  verifier('.chantiers-v2 .mat-sept__serre .mat-sept__jour', { flex: '1 1 0', padding: '0 4px', 'white-space': 'nowrap' })
  verifier('.chantiers-v2 .mat-sept__serre .mat-sept__jour span > :is(b, svg)', { display: 'none' }, 'mat (max-width: 1239px)')
})

test('Matériel — textes, tuiles et jauge de la maquette', () => {
  verifier('.chantiers-v2 .mat', { 'line-height': 'normal' })
  verifier('.chantiers-v2 .mat-commande li strong', { 'font-weight': '600' })
  verifier('.chantiers-v2 .mat-commande li strong .mat-fois', { display: 'inline', 'font-family': 'var(--ch-police-titre)' })
  verifier('.chantiers-v2 .mat-jauge__plein--en_route', { background: 'rgb(from var(--ch-or) calc(r - 25) calc(g - 27) calc(b - 31))' })
  const enRoute = regle('.chantiers-v2 .mat-pastille--en_route').color
  assert.ok(enRoute)
  verifier('.chantiers-v2 .mat-tuile--liv strong', { color: enRoute })
  verifier('.ch-coque .ch-entete__outils .mat-champ .ch-entete__champ', { height: '40px' })
})

test('Matériel — le titre des dialogues ne colle pas au bord', () => {
  verifier('.chantiers-v2.mat-dialogue', { 'padding-top': MARGE_HAUTE })
  verifier("[role='dialog']:has(> .mat-apercu__pied)", { 'padding-top': MARGE_HAUTE })
})

test('Matériel — à l\'impression, la feuille de chargement est seule ; à l\'écran, elle est invisible', () => {
  verifier('.mat-feuille', { display: 'none' })
  verifier('.chantiers-v2.mat-feuille', { display: 'block', 'color-scheme': 'light', color: 'CanvasText' }, 'print')
  // Le titre « Manquant, pas en stock » (cellule unique, `colspan`) reste à gauche comme les articles.
  verifier('.chantiers-v2.mat-feuille :is(th, td)', { 'text-align': 'left' }, 'print')
  verifier('.chantiers-v2.mat-feuille :is(th, td):last-child:not([colspan])', { 'text-align': 'right' }, 'print')
  verifier('body:has(> .mat-feuille) > :not(.mat-feuille)', { display: 'none !important' }, 'print')
})

test('Matériel — places réduites : nom sur sa ligne, impression pleine largeur, fond du téléphone', () => {
  const etroit = 'mat ((min-width: 900px) and (max-width: 1099px)) or (max-width: 719px)'
  verifier('.chantiers-v2 .mat-ligne', { 'flex-wrap': 'wrap' }, etroit)
  verifier('.chantiers-v2 .mat-ligne__texte', { 'flex-basis': 'calc(100% - 68px)' }, etroit)
  verifier('.chantiers-v2 .mat-ligne > .mat-jauge', { flex: '1 1 136px', 'max-width': '150px' }, etroit)
  verifier('.chantiers-v2 .mat-geste--vide', { display: 'none' }, etroit)
  verifier('.chantiers-v2 .mat-geste--large', { width: '100%' }, 'mat (max-width: 1239px)')
  verifier('.chantiers-v2.ch-coque:has(.mat)', { 'box-shadow': '0 0 0 100vmax var(--ch-fond)' }, '(max-width: 767px)')
})
