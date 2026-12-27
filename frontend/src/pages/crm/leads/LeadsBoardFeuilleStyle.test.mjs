// Nouveau fichier car : les gardes de feuille de style du board des leads (barre
// d'actions en masse flottante, chrome vertical, colonnes fluides, plein écran)
// ne sont pas observables dans jsdom (`css: false`). Regardés :
// LeadsPage.parcours.test.jsx (rendu de la page, n'applique aucune feuille),
// views/KanbanEnteteStyles.test.mjs (en-tête de colonne) et
// views/LeadCardFeuilleStyle.test.mjs (carte lead). Ne lit que des feuilles de
// style.
//   node --test src/pages/crm/leads/LeadsBoardFeuilleStyle.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { resolveCss } from '../../../test/readCss.mjs'

const CSS = resolveCss(join(dirname(fileURLToPath(import.meta.url)), '../../../index.css'))
  .replace(/\r\n/g, '\n')

/** Les règles d'une feuille, dans l'ordre de la cascade, avec leur `@media`. */
function regles(css, media = '') {
  const texte = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const sortie = []
  let debut = 0
  for (let i = 0; i < texte.length; i += 1) {
    if (texte[i] === ';') debut = i + 1
    if (texte[i] !== '{') continue
    let profondeur = 1
    let fin = i + 1
    for (; profondeur > 0 && fin < texte.length; fin += 1) {
      if (texte[fin] === '{') profondeur += 1
      if (texte[fin] === '}') profondeur -= 1
    }
    const tete = texte.slice(debut, i).trim()
    const corps = texte.slice(i + 1, fin - 1)
    if (tete.startsWith('@media')) sortie.push(...regles(corps, tete))
    else if (!tete.startsWith('@')) {
      sortie.push({ media, selecteurs: tete.split(',').map((s) => s.trim()), corps })
    }
    i = fin - 1
    debut = fin
  }
  return sortie
}

const TOUTES = regles(CSS)

/** La valeur gagnante d'une propriété pour ce sélecteur exact (hors `@media`,
    plus ceux des médias donnés). */
function valeur(selecteur, propriete, { medias = [], dans = TOUTES } = {}) {
  const motif = new RegExp(`(?:^|;)\\s*${propriete}\\s*:\\s*([^;]+)`, 'g')
  const trouvees = dans
    .filter((r) => (r.media === '' || medias.some((m) => r.media.includes(m)))
      && r.selecteurs.includes(selecteur))
    .flatMap((r) => [...r.corps.matchAll(motif)].map((m) => m[1].replace(/\s+/g, ' ').trim()))
  return trouvees.at(-1)
}

/* ── Barre d'actions en masse flottante (L5F-091) ────────────────────────── */

test('la barre en masse est fixe au palier --z-sticky, avec son ombre', () => {
  assert.equal(valeur('.lp-bulk-float', 'position'), 'fixed')
  assert.equal(valeur('.lp-bulk-float', 'z-index'), 'var(--z-sticky, 1100)')
  assert.match(valeur('.lp-bulk-float', 'bottom'), /env\(safe-area-inset-bottom\)/)
  assert.equal(valeur('.lp-bulk-float .bulk-bar', 'box-shadow'), 'var(--shadow-lg)')
})

test('la barre en masse remonte d’une lane de scrollbar et garde la réserve de la tabbar', () => {
  const lane = valeur('.kb-board::-webkit-scrollbar', 'height')
  assert.equal(lane, '10px')
  assert.equal(valeur(':root', '--kb-scrollbar-h'), lane)
  const bureau = valeur('.lp-bulk-float', 'bottom')
  const mobile = valeur('.lp-bulk-float', 'bottom', { medias: ['max-width: 768px'] })
  for (const bas of [bureau, mobile]) {
    assert.match(bas, /var\(--kb-scrollbar-h\)/)
    assert.match(bas, /var\(--lp-bulk-float-gap\)/)
  }
  assert.match(mobile, /52px \+ env\(safe-area-inset-bottom\) \+ 12px/)
})

/* ── Chrome vertical et colonnes du board (L5F-095) ──────────────────────── */

/** Les règles d'un bloc nommé, de son en-tête jusqu'au bandeau suivant. */
function bloc(titre) {
  const i = CSS.indexOf(titre)
  assert.ok(i > -1, `bloc « ${titre} » introuvable`)
  const suivant = CSS.indexOf('/* ====', i)
  return regles(CSS.slice(CSS.lastIndexOf('/*', i), suivant > -1 ? suivant : undefined))
}

const HEX = /#[0-9a-fA-F]{3,8}\b/
const corpsDe = (liste) => liste.map((r) => r.corps).join('\n')

test('chrome vertical : règles bornées au board leads, seuls les postes hauts sont resserrés', () => {
  const chrome = bloc('APX3 — REPRENDRE LE CHROME VERTICAL DU BOARD')
  const selecteurs = chrome.flatMap((r) => r.selecteurs)
  assert.ok(selecteurs.length >= 8, `trop peu de sélecteurs (${selecteurs.length})`)
  // `.lp-page` / `.kb-*` sont partagés avec d'autres boards : tout est scopé.
  assert.deepEqual(selecteurs.filter((s) => !s.includes('[data-view]')), [])
  const shell = chrome.find((r) => r.selecteurs[0].startsWith('.layout-content:has('))
  assert.equal(shell.corps.trim(), 'padding-top: 1rem;')
  const de = (selecteur, propriete) => valeur(selecteur, propriete, { dans: chrome })
  assert.equal(de('.lp-page[data-view] > .lp-view-area', 'margin-top'), '0.25rem')
  assert.equal(de('.lp-page[data-view] > .lp-view-area', 'padding'), '0.25rem')
  assert.equal(de('.lp-page[data-view] .kb-board', 'padding'), '0.5rem')
  assert.equal(de('.lp-page[data-view] .kb-col-header', 'padding'), '0.3rem 0.55rem 0.25rem')
})

test('chrome vertical : cible tactile de 44 px, chaîne de hauteur intacte, aucun hex', () => {
  const chrome = bloc('APX3 — REPRENDRE LE CHROME VERTICAL DU BOARD')
  const tactile = { medias: ['pointer: coarse'], dans: chrome }
  const zone = '.lp-page[data-view] .kb-col-collapse-btn::before'
  assert.equal(valeur(zone, 'width', tactile), '44px')
  assert.equal(valeur(zone, 'height', tactile), '44px')
  assert.equal(valeur('.layout-content > .route-fade:has(> .lp-page)', 'height'), '100%')
  assert.equal(valeur('.lp-page > .lp-view-area', 'flex'), '1 1 auto')
  assert.equal(valeur('.lp-page > .lp-view-area', 'min-height'), '0')
  assert.doesNotMatch(corpsDe(chrome), /height: 100%|flex: 1 1 auto|overflow/)
  assert.doesNotMatch(corpsDe(chrome), HEX)
})

test('colonnes : 204 px fluides sur le seul board leads, rail replié de 44 px', () => {
  const colonnes = bloc('APX4 — LES 6 ETAPES DU FUNNEL VISIBLES')
  const col = '.lp-page[data-view] .kb-col:not(.kb-col-collapsed)'
  assert.equal(valeur(col, 'flex', { dans: colonnes }), '1 1 204px')
  assert.equal(valeur(col, 'min-width', { dans: colonnes }), '204px')
  // Palier tablette en paysage : 150 px entre 900 et 1024 px.
  const tablette = { medias: ['max-width: 1024px) and (min-width: 900px'], dans: colonnes }
  assert.equal(valeur(col, 'min-width', tablette), '150px')
  assert.equal(valeur('.kb-col-collapsed', 'flex'), '0 0 44px')
  // Seuls le bouton et le calque plein écran, classes propres, échappent au scope.
  const partagees = colonnes.filter((r) => !r.selecteurs.every(
    (s) => s.startsWith('.lp-fullscreen-btn') || s.startsWith('.lp-page--fullscreen')))
  assert.deepEqual(partagees.flatMap((r) => r.selecteurs).filter((s) => !s.includes('[data-view]')), [])
  // Sous le seuil, le défilement horizontal reste la voie de secours.
  assert.doesNotMatch(corpsDe(partagees), /overflow/)
  assert.equal(valeur('.kb-board', 'overflow'), 'auto')
})

test('plein écran : calque fixe sur tout le shell, sans redéfinir la hauteur, aucun hex', () => {
  const colonnes = bloc('APX4 — LES 6 ETAPES DU FUNNEL VISIBLES')
  const calque = (propriete) => valeur('.lp-page--fullscreen', propriete, { dans: colonnes })
  assert.equal(calque('position'), 'fixed')
  assert.equal(calque('inset'), '0')
  assert.equal(calque('height'), undefined)
  assert.doesNotMatch(corpsDe(colonnes), HEX)
})
