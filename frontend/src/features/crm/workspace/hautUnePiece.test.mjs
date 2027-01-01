// Le haut de la fiche est UNE pièce (maquette `.haut`) : étapes et chiffres à gauche, la
// prochaine action à droite ; les noms d'étape tiennent sur une ligne ; « Devis auto » et
// « Calepinage » sont de petits boutons sans icône, sur la ligne des chiffres.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ICI = dirname(fileURLToPath(import.meta.url))
const lire = (chemin) => readFileSync(join(ICI, chemin), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

// Les déclarations d'un sélecteur exact (dernière règle gagnante).
function regle(css, selecteur) {
  const corps = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, s]) => s.split(',').map((x) => x.trim()).includes(selecteur))
    .map(([, , c]) => c)
  return corps.join(';').replace(/\s+/g, ' ')
}

const PLAN = lire('../../../styles/lead/29-workspace-lw.css')
const ETAPES = lire('../../../styles/lead/93-fiche-etapes.css')

test('une seule carte : le fond et l’ombre sont au conteneur, sans espace entre les deux moitiés', () => {
  const haut = regle(PLAN, '.lw-haut.lw-haut')
  assert.match(haut, /gap: 0/)
  assert.match(haut, /background: var\(--surface\)/)
  assert.match(haut, /border-radius: var\(--r-carte\)/)
  assert.match(regle(PLAN, '.lw-haut > .lw-haut-gauche'), /box-shadow: none/)
  assert.match(regle(PLAN, '.lw-haut-droite > .lw-action'), /border-radius: 0 var\(--r-carte\) var\(--r-carte\) 0/)
})

test('les noms d’étape ne passent pas à la ligne', () => {
  assert.match(regle(ETAPES, '.lw-etapes__pas'), /white-space: nowrap/)
})

test('les deux boutons des chiffres sont sans icône', () => {
  assert.doesNotMatch(lire('ChiffresDossier.jsx'), /lucide-react/)
})
