// ACAL1833 — « Années basses » de l'état incomplet : le bloc garde la hauteur de son contenu et le centre ; il ne s'étire
// plus à la hauteur restante (≈ 318 px, ≈ 130 px de blanc au-dessus du texte). jsdom ne mesure pas de pixels : on lit la feuille.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

const CSS = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/54-etape-resultats.css`, 'utf8')
const regle = (selecteur) => {
  const debut = CSS.indexOf(`\n${selecteur} {`)
  expect(debut).toBeGreaterThan(-1)
  return CSS.slice(debut, CSS.indexOf('}', debut))
}

describe('ACAL1833 — bloc « Années basses » de l\'état incomplet', () => {
  it('prend la hauteur de son contenu, centré, sans vide au-dessus du texte', () => {
    const bloc = regle('.cal-resinc-absent-annees')
    expect(bloc).toMatch(/flex: none;/)
    expect(bloc).toMatch(/align-items: center;/)
    expect(bloc).not.toMatch(/align-items: stretch/)
    expect(regle('.cal-resinc-hachures')).toMatch(/height: 170px/)
  })

  it('la place restante va à la carte « Pour un résultat complet », pas au bloc vide ; l\'état complet n\'est pas touché', () => {
    expect(regle(".cal-resinc-colonne > [data-testid='acal700-liste']")).toMatch(/flex: 1;/)
    expect(CSS).not.toMatch(/\n\.cal-res-carte\s*\{[^}]*flex: 1/)
  })
})
