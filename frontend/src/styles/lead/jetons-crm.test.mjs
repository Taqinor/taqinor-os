// Nouveau fichier car : aucun test ne compare des jetons de code à un fichier de docs
// (regardés : src/styles/structure.test.mjs, qui ne juge que l'ordre des @import, et
// src/styles/chantiers/, dont les jetons n'ont pas de source dans docs/).
// Les jetons du CRM ont UNE source, docs/audits/l5-crm-commun/jetons-maquette.css,
// partagée avec la session du suivi. Ce test lit les deux fichiers et compare
// chaque variable, nom et valeur.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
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

// ── L5S-181/182/213 : la feuille du suivi, en clair et en sombre ──
// Chaque couleur de texte de 46-suivi.css est écrite ici avec les fonds qui la portent. Une règle qui emploie
// une couleur absente, ou un couple texte et fond absent, rend l'essai rouge.
const SUIVI = sansCommentaires(lire('46-suivi.css'))
const ENCRE_OR = 'var(--encre-or, var(--nuit))'
const ALERTE_NUIT = 'var(--panneau-alerte, var(--retard-fort-fond))'
const PAPIERS = ['--fond', '--surface', '--surface-2', '--surface-3']
const COUPLES = {
  'var(--texte-1)': [...PAPIERS, '--wa-fond'],
  'var(--texte-2)': PAPIERS,
  'var(--texte-3)': ['--surface'],
  'var(--nuit-texte)': ['--nuit', '--panneau-nuit'],
  'var(--nuit-detail)': ['--nuit', '--panneau-nuit'],
  'var(--ok-texte)': ['--surface', '--fond', '--ok-fond'],
  'var(--regler)': ['--surface', '--fond', '--surface-3'],
  'var(--surveiller-texte)': ['--surface', '--fond', '--surface-3', '--surveiller-fond'],
  'var(--retard-texte)': ['--surface', '--surface-3', '--retard-fond'],
  'var(--retard-fort-texte)': ['--surface-3', '--retard-fort-fond'],
  'var(--lien)': ['--surface', '--fond', '--surface-3'],
  'var(--fond)': ['--regler'],
  'var(--or)': ['--panneau-nuit'],
  'var(--wa-nuit)': ['--panneau-nuit'],
  [ALERTE_NUIT]: ['--panneau-nuit'],
  [ENCRE_OR]: ['--or', '--or-haut'],
}
// Un pictogramme, pas du texte : 3 pour 1.
const PICTOS = { 'var(--wa)': ['--surface', '--wa-fond'] }

function environnementSuivi(sombre) {
  const env = new Map()
  const poser = (css, garde) => {
    for (const b of blocs(css)) if (garde(b.selecteur)) for (const [n, v] of variables(b.declarations)) env.set(n, v)
  }
  poser(TOKENS, (s) => s === ':root')
  if (sombre) poser(TOKENS, (s) => s === '.dark')
  poser(CODE, (s) => s === '.crm-jetons')
  if (sombre) poser(SUIVI, (s) => s.startsWith(':root.dark') && s.includes('.cs-coque'))
  return env
}
const THEMES = [['clair', environnementSuivi(false)], ['sombre', environnementSuivi(true)]]
const lireCouleur = (env, expression) => {
  const repli = /^var\((--[\w-]+), (.+)\)$/.exec(expression)
  return couleur(env, repli ? (env.has(repli[1]) ? `var(${repli[1]})` : repli[2]) : expression)
}
const rapport = (env, texte, fond) => contraste(lireCouleur(env, texte), lireCouleur(env, `var(${fond})`))

for (const [theme, env] of THEMES) {
  test(`suivi, ${theme} : chaque texte à 4,5 pour 1 sur ses fonds, chaque pictogramme à 3`, () => {
    const rates = [[COUPLES, 4.5], [PICTOS, 3]].flatMap(([table, seuil]) => Object.entries(table).flatMap(([texte, fonds]) => fonds
      .map((fond) => [fond, rapport(env, texte, fond)])
      .filter(([, r]) => r < seuil)
      .map(([fond, r]) => `${texte} sur ${fond} : ${r.toFixed(2)}`)))
    assert.deepEqual(rates, [])
  })

  test(`suivi, ${theme} : papier, pièce et ligne marquée se distinguent ; l'or n'est pas le rouge`, () => {
    const marches = ['--fond', '--surface', '--surface-3'].map((n) => lireCouleur(env, `var(${n})`))
    for (const [a, b] of [[0, 1], [1, 2]]) {
      assert.ok(Math.max(...marches[a].map((v, i) => Math.abs(v - marches[b][i]))) >= 4, `${theme} : marches ${a} et ${b}`)
    }
    const [or, rouge] = ['--or', '--regler'].map((n) => lireCouleur(env, `var(${n})`))
    assert.ok(or[1] - rouge[1] >= 60, `vert de l'or ${or[1]}, du rouge ${rouge[1]}`)
  })
}

test('suivi : aucune couleur ni aucun couple de la feuille n\'échappe à la table', () => {
  const connus = { ...COUPLES, ...PICTOS }
  const absents = []
  for (const { selecteur, declarations } of blocs(SUIVI)) {
    const d = new Map(variables(declarations))
    const texte = d.get('color')
    if (!texte || texte === 'inherit') continue
    const fond = /^var\((--[\w-]+)\)/.exec(d.get('background') ?? d.get('background-color') ?? '')?.[1]
    if (!connus[texte]) absents.push(`${selecteur} : ${texte}`)
    else if (fond && fond !== '--panneau-lumiere' && !connus[texte].includes(fond)) absents.push(`${selecteur} : ${texte} sur ${fond}`)
  }
  assert.deepEqual(absents, [])
})

test('suivi : chaque bloc qui pose les jetons du CRM les reprend en sombre, panneau « Contrôle » compris', () => {
  const racine = join(ICI, '..', '..', 'features', 'crm', 'relances')
  const poses = readdirSync(racine, { recursive: true }).filter((f) => /\.jsx$/.test(f) && !/test/.test(f))
    .flatMap((f) => [...readFileSync(join(racine, f), 'utf8').matchAll(/crm-jetons (cs-[\w-]+)/g)].map((m) => `.${m[1]}`))
  assert.ok(poses.includes('.cs-panneau'))
  const sombre = blocs(SUIVI).find((b) => b.selecteur.includes('.dark') && b.declarations.some((d) => d.startsWith('--fond:'))).selecteur
  assert.deepEqual([...new Set(poses)].filter((c) => !sombre.includes(c)), [])
})

test('suivi : en étroit, le « Dernier geste » ne flotte plus dès qu\'un panneau de ligne est ouvert', () => {
  const regles = blocs(SUIVI).filter((b) => b.selecteur.includes("[data-disposition='etroite']") && b.selecteur.endsWith('.cs-file__bandeau:has(.cs-dernier)'))
  const ouvert = regles.find((b) => b.selecteur.includes(':has(.cs-ligne__hors, .cs-ligne[data-ouverte])'))
  assert.ok(ouvert?.declarations.includes('position: relative'))
  assert.ok(regles.indexOf(ouvert) > regles.findIndex((b) => b.declarations.includes('position: sticky')))
})

test('suivi : la note d\'un report reste contre son libellé', () => {
  const note = blocs(SUIVI).find((b) => b.selecteur === '.cs-report__note')
  assert.ok(note.declarations.includes('grid-template-columns: max-content minmax(0, 420px)'))
})

test('suivi : le texte 3 sur la surface 2 serait refusé', () => {
  assert.ok(rapport(THEMES[0][1], 'var(--texte-3)', '--surface-2') < 4.5)
})

test('suivi : le cadre du clavier se voit partout, l\'or compris', () => {
  const cadres = [...SUIVI.matchAll(/outline(?:-color)?:\s*(?:2px solid )?(var\([^;]+\))/g)].map((m) => m[1])
  assert.ok(cadres.length > 5)
  const fonds = { 'var(--texte-1)': PAPIERS, 'var(--nuit-texte)': ['--panneau-nuit'] }
  const rates = THEMES.flatMap(([theme, env]) => cadres.flatMap((c) => (fonds[c] ?? [])
    .filter((f) => rapport(env, c, f) < 3).map((f) => `${theme} : ${c} sur ${f}`)))
  assert.deepEqual(rates, [])
  assert.deepEqual(cadres.filter((c) => !fonds[c]), [])
})

// L5F-197 (essai 6) — « Nouveau lead », formulaire complet : la rangée de repères défilait hors de l'écran (mesuré :
// 1 736 px au-dessus après un clic). En création c'est le corps qui défile ; la colonne ne doit pas être une zone de
// défilement à elle seule, sinon la rangée collante part avec le formulaire.
test('en création, la colonne des sections ne défile pas elle-même : la rangée de repères reste collée', () => {
  const fiche = sansCommentaires(lire('29-workspace-lw.css'))
  assert.match(fiche, /\.lw-body--create\s*\{[^}]*overflow-y:\s*auto/)
  assert.match(fiche, /\.lw-body--create \.lw-zone\.lw-center\s*\{\s*overflow:\s*visible;?\s*\}/)
  assert.match(fiche, /\.lw-secnav\s*\{[^}]*position:\s*sticky/)
})
