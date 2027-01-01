// L5F-221 — à 1440 × 900 la fiche ne défile que dans le fil et dans la colonne de droite : la page
// autour ne glisse pas quand on va à un champ.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const css = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../../../styles/lead/29-workspace-lw.css'), 'utf8',
).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ')

test('les champs masqués des zones qui défilent ne débordent pas sur la page', () => {
  assert.match(css, /\.lw-body--edit, \.lw-zone, \.lw-bas-gauche \.lw-fil__suite \{ position: relative; \}/)
})

test('en page, la fiche prend la hauteur qui reste sous la barre de l’écran', () => {
  assert.match(css, /\.route-fade:has\(> \.lw-page\) \{ display: flex; flex-direction: column; height: 100%; \}/)
  assert.match(css, /\.route-fade > \.lw-page \{ flex: 1 1 0; height: auto; \}/)
})

test('le bas de la fiche laisse le corps tenir dans l’écran, même avec deux bandeaux', () => {
  assert.match(css, /\.lw-bas \{ flex: 1 0 300px;/)
})
