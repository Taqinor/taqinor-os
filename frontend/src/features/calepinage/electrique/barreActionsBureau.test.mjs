// Lot 25 (D5) — étape Électrique, 1440 × 900 : la barre d'actions du bas ne passe plus sous le rail. Au bureau, elle est
// bornée à la zone libre (left/right 16 px, plus de translateX(-50%)) et ses boutons passent à la ligne.
// Exécuté en CI : node --test src/features/calepinage/electrique/barreActionsBureau.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../../../styles/calepinage/56-coque-responsive.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')

/** Lit une feuille CSS en arbre : [{ selecteur, declarations: {prop: valeur}, enfants: [...] }]. */
function lireBlocs(texte) {
  let i = 0
  function lire() {
    const blocs = []
    let entete = ''
    while (i < texte.length) {
      const c = texte[i]
      i += 1
      if (c === '{') {
        const selecteur = entete.trim()
        entete = ''
        const enfants = lire()
        const declarations = {}
        for (const bloc of enfants.simples) declarations[bloc.prop] = bloc.valeur
        blocs.push({ selecteur, declarations, enfants: enfants.blocs })
      } else if (c === '}') {
        return { blocs, simples: simples(entete) }
      } else {
        entete += c
      }
    }
    return { blocs, simples: simples(entete) }
  }
  function simples(corps) {
    return corps.split(';').map((d) => d.split(':')).filter((d) => d.length >= 2)
      .map(([prop, ...reste]) => ({ prop: prop.trim(), valeur: reste.join(':').trim() }))
  }
  return lire().blocs
}

/** Les règles du bloc `@media (min-width: 1280px) { … }` qui contient `.cal-coque .cel-barre`. */
function reglesBureau() {
  const media = lireBlocs(css).find((b) => b.selecteur === '@media (min-width: 1280px)'
    && b.enfants.some((r) => r.selecteur === '.cal-coque .cel-barre'))
  return media ? media.enfants : null
}

test('au bureau, la barre d’actions est bornée à la zone libre et ne se centre plus par translateX', () => {
  const regles = reglesBureau()
  assert.ok(regles, 'aucun bloc @media (min-width: 1280px) ne règle .cel-barre')
  const barre = regles.find((r) => r.selecteur === '.cal-coque .cel-barre').declarations
  assert.equal(barre.left, '16px')
  assert.equal(barre.right, '16px')
  assert.equal(barre.transform, 'none')
})

test('au bureau, les boutons passent à la ligne au lieu de sortir de la zone', () => {
  const outils = (reglesBureau() ?? []).find((r) => r.selecteur === '.cal-coque .cel-barre-outils')?.declarations ?? {}
  assert.equal(outils['max-width'], '100%')
  assert.equal(outils['flex-wrap'], 'wrap')
})
