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
