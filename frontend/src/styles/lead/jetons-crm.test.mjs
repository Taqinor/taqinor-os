// Nouveau fichier car : aucun test ne compare des jetons de code à un fichier de docs
// (regardés : src/styles/structure.test.mjs, qui ne juge que l'ordre des @import, et
// src/styles/chantiers/, dont les jetons n'ont pas de source dans docs/).
// Les jetons du CRM ont UNE source, docs/audits/l5-crm-commun/jetons-maquette.css,
// partagée avec la session du suivi. Ce test lit les deux fichiers et compare
// chaque variable, nom et valeur.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ICI = dirname(fileURLToPath(import.meta.url))
const lire = (...morceaux) => readFileSync(join(ICI, ...morceaux), 'utf8')
const sansCommentaires = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '')

const SOURCE = sansCommentaires(lire('..', '..', '..', '..', 'docs', 'audits', 'l5-crm-commun', 'jetons-maquette.css'))
const CODE = sansCommentaires(lire('00-jetons-crm.css'))

// Un bloc = un sélecteur et ses déclarations ; aucun des deux fichiers n'imbrique.
function blocs(css) {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selecteur, corps]) => ({
    selecteur: selecteur.trim(),
    declarations: corps.split(';').map((d) => d.trim()).filter(Boolean),
  }))
}

function variables(declarations) {
  return declarations.map((d) => {
    const coupe = d.indexOf(':')
    return [d.slice(0, coupe).trim(), d.slice(coupe + 1).trim().replace(/\s+/g, ' ')]
  })
}

test('le fichier de jetons ne porte qu\'une règle, sur la classe .crm-jetons', () => {
  const regles = blocs(CODE)
  assert.deepEqual(regles.map((r) => r.selecteur), ['.crm-jetons'])
  assert.equal(CODE.replace(/([^{}]+)\{([^{}]*)\}/g, '').trim(), '', 'rien hors de la règle')
})

test('rien dans cette règle n\'est autre chose qu\'une variable', () => {
  const [{ declarations }] = blocs(CODE)
  const intrus = variables(declarations).map(([nom]) => nom).filter((nom) => !nom.startsWith('--'))
  assert.deepEqual(intrus, [])
})

test('chaque variable de la source est dans le code, même nom, même valeur, même ordre', () => {
  const source = blocs(SOURCE)
  assert.equal(source.length, 1, 'la source tient en un seul bloc')
  const attendu = variables(source[0].declarations)
  const obtenu = variables(blocs(CODE)[0].declarations)
  assert.ok(attendu.length > 0, 'la source déclare des variables')
  assert.deepEqual(obtenu, attendu)
})

test('aucune variable n\'est déclarée deux fois', () => {
  const noms = variables(blocs(CODE)[0].declarations).map(([nom]) => nom)
  assert.equal(new Set(noms).size, noms.length)
})

// ── Thème sombre de l'ERP (`<html class="dark">`) sur la liste des leads ──
// La maquette n'a que le clair : 30-board-lb.css reporte les jetons sur le thème.
// Calcul pur : on empile tokens.css (:root, .dark), les jetons du CRM puis les
// blocs sombres de la liste, et on juge chaque texte sur son fond (WCAG).
// Les réglages sous @media (au doigt, contraste renforcé) ne sont pas jugés ici.
const TOKENS = sansCommentaires(lire('..', '..', 'design', 'tokens.css'))
  .replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '')
const SOMBRE = sansCommentaires(lire('30-board-lb.css'))
const SIGNES = sansCommentaires(lire('45-signes.css'))

// Un des sélecteurs du bloc vise `suffixe` en thème sombre.
const sombre = (selecteur, suffixe) =>
  selecteur.split(',').map((x) => x.trim()).some((x) => x.includes('.dark') && x.endsWith(suffixe))

// `css` et `suffixe` : la feuille qui reporte les jetons en sombre, et l'élément qui les porte.
function environnement(css = SOMBRE, suffixe = '.lp-page.crm-jetons') {
  const env = new Map()
  const poser = (feuille, garde) => {
    for (const bloc of blocs(feuille)) {
      if (garde(bloc.selecteur)) for (const [nom, valeur] of variables(bloc.declarations)) env.set(nom, valeur)
    }
  }
  poser(TOKENS, (s) => s === ':root')
  poser(TOKENS, (s) => s === '.dark')
  poser(CODE, (s) => s === '.crm-jetons')
  poser(css, (s) => sombre(s, suffixe))
  return env
}

// Rend [r, g, b] en 0-255 pour les formes présentes : hex, var(), oklch(), color-mix(in srgb).
// Ces motifs LISENT une valeur CSS pour la calculer ; aucun n'affirme rien sur le texte d'une feuille.
const VAR = /^var\((--[\w-]+)\)$/
const MELANGE = /^color-mix\(in srgb, (.+) (\d+)%, (.+)\)$/
const OKLCH = /^oklch\(([\d.]+)% ([\d.]+) ([\d.]+)\)$/

function couleur(env, expression) {
  const e = expression.trim()
  let m = VAR.exec(e)
  if (m) {
    assert.ok(env.has(m[1]), `jeton ${m[1]} sans valeur`)
    return couleur(env, env.get(m[1]))
  }
  if (e.startsWith('#')) return [1, 3, 5].map((i) => parseInt(e.slice(i, i + 2), 16))
  m = MELANGE.exec(e)
  if (m) {
    const [a, b] = [couleur(env, m[1]), couleur(env, m[3])]
    return a.map((v, i) => v * (m[2] / 100) + b[i] * (1 - m[2] / 100))
  }
  m = OKLCH.exec(e)
  assert.ok(m, `couleur non lue : ${e}`)
  const [L, C, h] = [m[1] / 100, Number(m[2]), (m[3] * Math.PI) / 180]
  const [a, b] = [C * Math.cos(h), C * Math.sin(h)]
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const mm = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s,
  ].map((c) => {
    const v = Math.max(0, Math.min(1, c))
    return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)
  })
}

function contraste(a, b) {
  const lum = (rgb) => {
    const [r, g, bl] = rgb.map((v) => {
      const c = v / 255
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [haut, bas] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (haut + 0.05) / (bas + 0.05)
}

function jugerSombre(paires, seuil, env = environnement()) {
  const rates = paires
    .map(([texte, fond]) => [texte, fond, contraste(couleur(env, `var(${texte})`), couleur(env, `var(${fond})`))])
    .filter(([, , r]) => r < seuil)
    .map(([texte, fond, r]) => `${texte} sur ${fond} : ${r.toFixed(2)}`)
  assert.deepEqual(rates, [])
}

test('sombre : le nom d\'un lead se lit, sur les surfaces des jetons comme sur celles de l\'ERP', () => {
  jugerSombre([
    ['--texte-1', '--surface'], ['--texte-1', '--fond'], ['--texte-1', '--surface-2'],
    ['--texte-1', '--card'], ['--texte-1', '--background'],
  ], 4.5)
})

test('sombre : textes secondaires, retards, compte de la vue active', () => {
  jugerSombre([
    ['--texte-2', '--surface'], ['--texte-3', '--surface'], ['--texte-2', '--surface-2'],
    ['--regler', '--surface'], ['--regler', '--fond'], ['--regler', '--surface-2'],
    ['--retard-texte', '--retard-fond'], ['--retard-fort-texte', '--retard-fort-fond'],
    ['--nuit-texte', '--nuit'], ['--or-haut', '--nuit'], ['--lien', '--surface'],
  ], 4.5)
  jugerSombre([['--wa', '--surface'], ['--contour-champ', '--surface']], 3)
})

test('sombre : mes initiales se lisent dans le rond plein', () => {
  const env = environnement()
  const declare = (css) => blocs(css)
    .filter((b) => b.selecteur.endsWith('.sg-rond-moi'))
    .flatMap((b) => variables(b.declarations))
  const rond = new Map([...declare(SIGNES), ...declare(SOMBRE)])
  const r = contraste(couleur(env, rond.get('color')), couleur(env, rond.get('background')))
  assert.ok(r >= 4.5, `initiales : ${r.toFixed(2)}`)
})

// ── Le même report sur la fiche du lead (29-workspace-lw.css) ──
const FICHE = sansCommentaires(lire('29-workspace-lw.css'))
  .replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '')
const RACINE_FICHE = '.lw-root.crm-jetons'

test('fiche, sombre : chaque texte se lit sur son fond', () => {
  const env = environnement(FICHE, RACINE_FICHE)
  jugerSombre([
    ['--texte-1', '--surface'], ['--texte-1', '--fond'], ['--texte-1', '--surface-2'], ['--texte-1', '--surface-3'],
    ['--texte-2', '--surface'], ['--texte-3', '--surface'], ['--texte-2', '--surface-2'], ['--texte-2', '--fond'],
    ['--regler', '--surface'], ['--lien', '--surface'], ['--lien', '--jour-fond'],
    ['--retard-texte', '--retard-fond'], ['--retard-fort-texte', '--retard-fort-fond'],
    ['--surveiller-texte', '--surveiller-fond'], ['--or-texte', '--surveiller-fond'], ['--ok-texte', '--ok-fond'],
    ['--nuit-texte', '--nuit'],
  ], 4.5, env)
  jugerSombre([['--wa', '--surface'], ['--wa', '--wa-fond'], ['--ok', '--surface'], ['--contour-champ', '--surface']], 3, env)
})

test('fiche, sombre : le panneau « Prochaine action » reste bleu nuit et se lit', () => {
  const env = environnement(FICHE, RACINE_FICHE)
  for (const bloc of blocs(FICHE).filter((b) => sombre(b.selecteur, `${RACINE_FICHE} .lw-action`))) {
    for (const [nom, valeur] of variables(bloc.declarations)) env.set(nom, valeur)
  }
  assert.deepEqual(couleur(env, 'var(--nuit)'), couleur(env, 'var(--panneau-nuit)'))
  jugerSombre([
    ['--nuit-texte', '--nuit'], ['--nuit-detail', '--nuit'], ['--or', '--nuit'], ['--wa-nuit', '--nuit'],
    ['--retard-fort-fond', '--nuit'], ['--nuit', '--or'], ['--nuit', '--or-haut'],
  ], 4.5, env)
})

test('fiche, sombre : mes initiales et la pastille « 3 devis » se lisent', () => {
  const env = environnement(FICHE, RACINE_FICHE)
  const declare = (css, fin) => new Map(blocs(css)
    .filter((b) => b.selecteur.endsWith(fin))
    .flatMap((b) => variables(b.declarations)))
  const juge = (regle) => contraste(couleur(env, regle.get('color')), couleur(env, regle.get('background')))
  const rond = new Map([...declare(SIGNES, '.sg-rond-moi'), ...declare(FICHE, '.sg-rond-moi')])
  assert.ok(juge(rond) >= 4.5, `initiales : ${juge(rond).toFixed(2)}`)
  const pastille = declare(FICHE, `${RACINE_FICHE} .lead-devis-badge`)
  assert.ok(pastille.size > 0, 'la fiche redessine la pastille')
  assert.ok(juge(pastille) >= 4.5, `pastille : ${juge(pastille).toFixed(2)}`)
})
