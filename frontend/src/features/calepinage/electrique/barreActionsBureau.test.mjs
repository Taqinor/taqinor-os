// Lot 25 (D5) — étape Électrique, 1440 × 900 : la barre d'actions du bas ne passe plus sous le rail. Au bureau, elle est
// bornée à la zone libre (left/right 16 px, plus de translateX(-50%)) et ses boutons passent à la ligne.
// Exécuté en CI : node --test src/features/calepinage/electrique/barreActionsBureau.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../../../styles/calepinage/56-coque-responsive.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')

/** Le corps du bloc `@media (min-width: 1280px) { … }` qui contient `.cel-barre`. */
function blocBureau() {
  const re = /@media \(min-width: 1280px\) \{/g
  let m
  while ((m = re.exec(css))) {
    let profondeur = 1
    let i = re.lastIndex
    while (i < css.length && profondeur > 0) {
      if (css[i] === '{') profondeur += 1
      else if (css[i] === '}') profondeur -= 1
      i += 1
    }
    const corps = css.slice(re.lastIndex, i - 1)
    if (corps.includes('.cel-barre ')) return corps
  }
  return null
}

test('au bureau, la barre d’actions est bornée à la zone libre et ne se centre plus par translateX', () => {
  const corps = blocBureau()
  assert.ok(corps, 'aucun bloc @media (min-width: 1280px) ne règle .cel-barre')
  const barre = /\.cal-coque \.cel-barre \{([^}]*)\}/.exec(corps)?.[1] ?? ''
  assert.match(barre, /left:\s*16px/)
  assert.match(barre, /right:\s*16px/)
  assert.match(barre, /transform:\s*none/)
})

test('au bureau, les boutons passent à la ligne au lieu de sortir de la zone', () => {
  const corps = blocBureau() ?? ''
  const outils = /\.cel-barre-outils \{([^}]*)\}/.exec(corps)?.[1] ?? ''
  assert.match(outils, /max-width:\s*100%/)
  assert.match(outils, /flex-wrap:\s*wrap/)
})
