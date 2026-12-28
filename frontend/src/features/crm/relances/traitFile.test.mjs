// Nouveau fichier car : le trait de la file du suivi se juge sur sa feuille et sur les jetons du CRM ;
// `jetons-crm.test.mjs` est partagé avec une autre session et ne porte que la parité des jetons.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const STYLES = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'styles', 'lead')
const sansCommentaires = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '')
const lire = (nom) => sansCommentaires(readFileSync(join(STYLES, nom), 'utf8'))
const CODE = lire('00-jetons-crm.css')

// Un bloc = un sélecteur et ses déclarations ; la feuille des jetons n'imbrique pas.
function blocs(css) {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selecteur, corps]) => ({
    selecteur: selecteur.trim(),
    declarations: corps.split(';').map((d) => d.trim()).filter(Boolean),
  }))
}

function variables(declarations) {
  return declarations.map((d) => {
    const coupe = d.indexOf(':')
    return [d.slice(0, coupe).trim(), d.slice(coupe + 1).trim()]
  })
}

/* L5S-141 — le trait entre deux lignes de la file se voit : contraste APCA (Lc) d'au moins 15 sur la
   pièce, dans les deux thèmes. Le thème sombre reprend la règle claire, sauf ce qu'une règle sombre
   redirait ; les jetons du CRM n'en ont aucune aujourd'hui. */
const SUIVI = lire('46-suivi.css')

const jetons = (theme) => Object.fromEntries(blocs(CODE)
  .filter((r) => theme === 'sombre' || !/dark|sombre/.test(r.selecteur))
  .flatMap((r) => variables(r.declarations)))

function rvba(valeur) {
  const hexa = /^#([0-9a-f]{6})$/i.exec(valeur)
  if (hexa) return [0, 2, 4].map((i) => parseInt(hexa[1].slice(i, i + 2), 16)).concat(1)
  const fonction = /^rgba?\(([^)]+)\)$/.exec(valeur)
  assert.ok(fonction, `couleur lisible : ${valeur}`)
  const [r, v, b, a = 1] = fonction[1].split(',').map(Number)
  return [r, v, b, a]
}

// APCA 0.1.9 : la clarté d'un sRGB, les noirs relevés, puis l'écart selon le sens.
function clarte([r, v, b]) {
  const y = 0.2126729 * (r / 255) ** 2.4 + 0.7151522 * (v / 255) ** 2.4 + 0.072175 * (b / 255) ** 2.4
  return y < 0.022 ? y + (0.022 - y) ** 1.414 : y
}

function lc(trait, fond) {
  const [r, v, b, a] = trait
  const pose = [r, v, b].map((c, i) => c * a + fond[i] * (1 - a))
  const yt = clarte(pose)
  const yf = clarte(fond)
  const s = yf > yt ? (yf ** 0.56 - yt ** 0.57) * 1.14 : (yf ** 0.65 - yt ** 0.62) * 1.14
  return Math.abs(s) < 0.1 ? 0 : (Math.abs(s) - 0.027) * 100
}

test('le trait entre les lignes de la file atteint Lc 15 sur la pièce, clair et sombre', () => {
  const trait = /li\.cs-ligne::after\s*\{[^}]*border-bottom:\s*1px solid var\((--[\w-]+)\)/.exec(SUIVI)
  assert.ok(trait, 'la feuille du suivi dessine le trait avec un jeton')
  for (const theme of ['clair', 'sombre']) {
    const t = jetons(theme)
    const mesure = lc(rvba(t[trait[1]]), rvba(t['--surface']))
    assert.ok(mesure >= 15, `${theme} : Lc ${mesure.toFixed(1)}`)
  }
})

// Au téléphone, les périodes tiennent sur deux rangées : libellés entiers, aucun défilement de côté.
test('au téléphone, les périodes sont en deux colonnes, sans défilement et à la cible du doigt', () => {
  const telephone = SUIVI.slice(SUIVI.indexOf('@media (max-width: 767px) {\n  .cs-suivi-tete'))
  const liste = /\.cs-suivi-onglets \[role='tablist'\] \{([^}]*)\}/.exec(telephone)
  assert.ok(liste, 'la rangée des périodes a sa règle au téléphone')
  assert.match(liste[1], /display: grid;/)
  assert.match(liste[1], /grid-template-columns: repeat\(2, /)
  assert.match(liste[1], /overflow: visible;/)
  assert.match(liste[1], /height: auto;/)
  assert.match(telephone, /\.cs-suivi-onglets \[role='tab'\] \{[^}]*min-height: var\(--cible\);/)
  assert.doesNotMatch(telephone, /\[aria-controls='suivi-liste'\]\) \{ height: var\(--cible\)/)
})
