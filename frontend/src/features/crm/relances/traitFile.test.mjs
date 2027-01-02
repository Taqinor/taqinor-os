// Nouveau fichier car : le trait de la file du suivi se juge sur sa feuille et sur les jetons du CRM ;
// `jetons-crm.test.mjs` est partagé avec une autre session et ne porte que la parité des jetons.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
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
   pièce, dans les deux thèmes (mesuré plus bas, sur les valeurs finales de chaque thème). */
const SUIVI = lire('46-suivi.css')

const JETONS = Object.fromEntries(blocs(CODE).flatMap((r) => variables(r.declarations)))

function rvba(valeur) {
  const moderne = /^rgb\((\d+) (\d+) (\d+)\)$/.exec(valeur)
  if (moderne) return [Number(moderne[1]), Number(moderne[2]), Number(moderne[3]), 1]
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

/* L5S-288 (D-SUIVI-20) — la coque suit le thème de l'ERP. On calcule les jetons qu'un élément y reçoit :
   socle clair, puis `.dark`, puis les jetons du CRM que porte `.crm-jetons`, puis les correspondances
   sombres de la feuille du suivi. */
const SOCLE = sansCommentaires(readFileSync(join(STYLES, '..', '..', 'design', 'tokens.css'), 'utf8'))
const sansMedia = (css) => css.replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '')
const lesVariables = (css, choisir) => Object.fromEntries(blocs(sansMedia(css))
  .filter((r) => choisir(r.selecteur.split(';').pop().trim()))
  .flatMap((r) => variables(r.declarations))
  .filter(([nom]) => nom.startsWith('--'))
  .map(([nom, valeur]) => [nom, valeur.replace(/\s+/g, ' ')]))
const CLAIR = lesVariables(SOCLE, (s) => s === ':root')
const SOMBRE = lesVariables(SOCLE, (s) => s === '.dark')
const COQUE = lesVariables(SUIVI, (s) => s.startsWith(':root.dark') && s.includes('.cs-coque'))

// Les couleurs primitives (`--color-*`) ne basculent pas : celles du socle (`@theme`), et le blanc
// que Tailwind fournit.
const TAILWIND = readFileSync(join(STYLES, '..', '..', '..', 'node_modules', 'tailwindcss', 'theme.css'), 'utf8')
const PRIMITIVES = {
  '--color-white': /--color-white:\s*(#[0-9a-f]+);/i.exec(TAILWIND)[1].replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3'),
  ...Object.fromEntries([...SOCLE.matchAll(/(--color-[\w-]+):\s*(oklch\([^)]*\))\s*;/g)].map(([, nom, v]) => [nom, v])),
}

const THEMES = {
  clair: { ...PRIMITIVES, ...CLAIR, ...JETONS },
  sombre: { ...PRIMITIVES, ...CLAIR, ...SOMBRE, ...JETONS, ...COQUE },
}

// Couleur d'un jeton, `var()` et mélanges sRGB suivis ; `.dark` écrit ses surfaces en OKLCH.
const couleur = (table, nom) => {
  assert.ok(table[nom], `jeton ${nom} sans valeur`)
  return lireCouleur(table, table[nom])
}
function lireCouleur(table, valeur) {
  const renvoi = /^var\((--[\w-]+)\)$/.exec(valeur)
  if (renvoi) return couleur(table, renvoi[1])
  const melange = /^color-mix\(in srgb, (var\([^)]*\)) (\d+)%, (var\([^)]*\))\)$/.exec(valeur)
  if (melange) {
    const [x, y] = [lireCouleur(table, melange[1]), lireCouleur(table, melange[3])]
    return [0, 1, 2].map((i) => x[i] * (melange[2] / 100) + y[i] * (1 - melange[2] / 100)).concat(1)
  }
  const ok = /^oklch\(([\d.]+)% ([\d.]+) ([\d.]+)\)$/.exec(valeur)
  if (!ok) return rvba(valeur)
  const [L, C, H] = [ok[1] / 100, Number(ok[2]), ok[3] * Math.PI / 180]
  const [a, b] = [C * Math.cos(H), C * Math.sin(H)]
  const [l, m, s] = [[0.3963377774, 0.2158037573], [-0.1055613458, -0.0638541728], [-0.0894841775, -1.291485548]]
    .map(([ka, kb]) => (L + ka * a + kb * b) ** 3)
  return [[4.0767416621, -3.3077115913, 0.2309699292], [-1.2684380046, 2.6097574011, -0.3413193965],
    [-0.0041960863, -0.7034186147, 1.707614701]]
    .map(([x, y, z]) => Math.min(1, Math.max(0, x * l + y * m + z * s)))
    .map((c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)).concat(1)
}

function contraste(a, b) {
  const lum = ([r, v, bleu]) => [r, v, bleu]
    .map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4))
    .reduce((somme, c, i) => somme + c * [0.2126, 0.7152, 0.0722][i], 0)
  const [haut, bas] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (haut + 0.05) / (bas + 0.05)
}

test('le trait entre les lignes de la file atteint Lc 15 sur la pièce, clair et sombre', () => {
  const trait = /li\.cs-ligne::after\s*\{[^}]*border-bottom:\s*1px solid var\((--[\w-]+)\)/.exec(SUIVI)
  assert.ok(trait, 'la feuille du suivi dessine le trait avec un jeton')
  for (const theme of ['clair', 'sombre']) {
    const mesure = lc(couleur(THEMES[theme], trait[1]), couleur(THEMES[theme], '--surface'))
    assert.ok(mesure >= 15, `${theme} : Lc ${mesure.toFixed(1)}`)
  }
})

test('L5S-288 la coque suit le thème : ses fonds sont sombres en sombre, et aucune couleur n’y est recopiée', () => {
  assert.ok(Object.keys(COQUE).length > 20, 'le bloc sombre de la feuille est lu')
  for (const [nom, valeur] of Object.entries(COQUE)) {
    assert.doesNotMatch(valeur, /#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|oklch)\(|var\(--color-/i, `${nom} : un jeton du thème, jamais une valeur`)
  }
  for (const fond of ['--fond', '--surface', '--surface-2', '--surface-3', '--nuit', '--panneau-nuit']) {
    assert.ok(contraste(couleur(THEMES.sombre, fond), [0, 0, 0, 1]) < 3, `${fond} reste clair en sombre`)
  }
  // Tout jeton de couleur du CRM qu'emploie la feuille est redit en sombre : aucun ne reste figé en clair.
  const estCouleur = (valeur) => /#[0-9a-f]{3,8}\b|\brgba?\(/i.test(valeur)
  const employes = new Set([...SUIVI.matchAll(/var\((--[\w-]+)/g)].map(([, nom]) => nom))
  const figes = [...employes].filter((nom) => estCouleur(JETONS[nom] ?? '') && !(nom in COQUE))
  assert.deepEqual(figes, [])
})

test('chaque jeton employé sans repli par la feuille du suivi est défini', () => {
  // `--cs-colonnes` est posé en ligne par ProchaineAction.jsx.
  const definis = new Set(['--cs-colonnes'].concat([SOCLE, CODE, SUIVI, TAILWIND].flatMap((css) => [...css.matchAll(/(--[\w-]+)\s*:/g)].map(([, nom]) => nom))))
  const employes = [...SUIVI.matchAll(/var\((--[\w-]+)\)/g)].map(([, nom]) => nom)
  assert.deepEqual([...new Set(employes)].filter((nom) => !definis.has(nom)), [])
})

/* Chaque texte du suivi sur les fonds où il se pose, dans les deux thèmes. Le troisième champ remplace le
   texte en sombre quand la feuille y lit un autre jeton (`var(--encre-or, var(--nuit))`). */
const PIECES = ['--surface', '--surface-3', '--fond', '--card', '--background']
const TEXTES = [
  ...['--texte-1', '--texte-2', '--foreground', '--muted-foreground', '--primary-text', '--success-text', '--warning-text', '--destructive']
    .map((texte) => [texte, PIECES]),
  ['--texte-3', ['--surface', '--fond']],
  ['--ok-texte', ['--surface', '--ok-fond']],
  ['--lien', ['--surface']],
  ['--retard-texte', ['--retard-fond']],
  ['--retard-fort-texte', ['--retard-fort-fond']],
  ['--surveiller-texte', ['--surveiller-fond']],
  ['--texte-1', ['--wa-fond', '--jour-fond']],
  ...['--nuit-texte', '--nuit-detail'].map((texte) => [texte, ['--nuit', '--panneau-nuit', 'haut du panneau']]),
  ['--or', ['--panneau-nuit', 'haut du panneau']],
  ['--retard-fort-fond', ['--panneau-nuit', 'haut du panneau'], '--panneau-alerte'],
  ['--nuit', ['--or', '--or-haut'], '--encre-or'],
]

test('L5S-288 chaque texte du suivi garde 4,5 de contraste sur ses fonds, en clair et en sombre', () => {
  const faibles = []
  for (const [theme, vus] of Object.entries(THEMES)) {
    // La teinte la plus claire du dégradé de « Prochaine action » : son premier arrêt opaque.
    const haut = /linear-gradient\(165deg, (#[0-9a-f]{6}|color-mix\((?:[^()]|\([^()]*\))*\))/i.exec(vus['--panneau-lumiere'])
    assert.ok(haut, `${theme} : dégradé du panneau lisible`)
    for (const [texte, fonds, enSombre] of TEXTES) {
      const nom = theme === 'sombre' && enSombre ? enSombre : texte
      for (const fond of fonds) {
        const pose = fond === 'haut du panneau' ? lireCouleur(vus, haut[1]) : couleur(vus, fond)
        const mesure = contraste(couleur(vus, nom), pose)
        if (mesure < 4.5) faibles.push(`${theme} : ${nom} sur ${fond} : ${mesure.toFixed(2)}`)
      }
    }
  }
  assert.deepEqual(faibles, [])
})

/* L5S-283 — `text-warning` (2,75 sur blanc) et `text-primary` (1,89) ne sont pas des couleurs de TEXTE :
   « Segment non renseigné… » du script d'appel, « Voir le suivi ». Les écrans du suivi écrivent avec
   `-text` (mesuré ci-dessus) ; seule une icône décorative (`aria-hidden`) garde la teinte pleine. */
test('L5S-283 aucun texte des écrans du suivi n’est écrit en text-warning ni en text-primary', () => {
  const SRC = join(STYLES, '..', '..')
  const relances = join(SRC, 'features', 'crm', 'relances')
  // Les pages du suivi (les autres pages du CRM ont leur propriétaire).
  const pages = ['CockpitEquipePage', 'ControleSuiviPanel', 'CrmCockpit', 'KpiRelancesPanel', 'ListeFroideCard',
    'PlacementAnciensLeadsCard', 'RelancesDuJourWidget', 'RelancesEquipePanel', 'RelancesSuiviPage']
  const fichiers = [
    ...readdirSync(relances, { recursive: true }).filter((f) => f.endsWith('.jsx') && !f.includes('.test.')).map((f) => join(relances, f)),
    ...pages.map((nom) => join(SRC, 'pages', 'crm', `${nom}.jsx`)),
  ]
  assert.ok(fichiers.length > 30)
  const fautes = []
  for (const f of fichiers) {
    readFileSync(f, 'utf8').split('\n').forEach((ligne, i) => {
      if (!ligne.includes('aria-hidden') && /text-(warning|primary)(?![-\w/])/.test(ligne)) fautes.push(`${f}:${i + 1}`)
    })
  }
  assert.deepEqual(fautes, [])
})
