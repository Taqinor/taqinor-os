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
   pièce, dans les deux thèmes. Le thème sombre reprend la règle claire, sauf ce qu'une règle sombre
   redirait ; les jetons du CRM n'en ont aucune aujourd'hui. */
const SUIVI = lire('46-suivi.css')

const jetons = (theme) => Object.fromEntries(blocs(CODE)
  .filter((r) => theme === 'sombre' || !/dark|sombre/.test(r.selecteur))
  .flatMap((r) => variables(r.declarations)))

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

test('le trait entre les lignes de la file atteint Lc 15 sur la pièce, clair et sombre', () => {
  const trait = /li\.cs-ligne::after\s*\{[^}]*border-bottom:\s*1px solid var\((--[\w-]+)\)/.exec(SUIVI)
  assert.ok(trait, 'la feuille du suivi dessine le trait avec un jeton')
  for (const theme of ['clair', 'sombre']) {
    const t = jetons(theme)
    const mesure = lc(rvba(t[trait[1]]), rvba(t['--surface']))
    assert.ok(mesure >= 15, `${theme} : Lc ${mesure.toFixed(1)}`)
  }
})

/* D1 — la coque du suivi reste claire quand l'ERP est en sombre. On calcule les jetons qu'un élément
   reçoit dans la coque (socle clair, puis `.dark`, puis la redéclaration de la coque, puis ceux du
   CRM que porte `.crm-jetons`) au lieu de chercher des motifs dans la feuille. */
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

// La valeur FINALE d'un jeton : un renvoi à une primitive ou une couleur opaque devient un hexa,
// quelle que soit la notation ; le reste (ombres, mélanges, renvois sémantiques) se compare tel quel.
function finale(valeur) {
  if (valeur === undefined) return valeur
  const primitive = /^var\((--color-[\w-]+)\)$/.exec(valeur)
  const directe = primitive ? PRIMITIVES[primitive[1]] : valeur
  if (!/^(#[0-9a-f]{6}|rgb\(\d+ \d+ \d+\)|oklch\([^)]*\))$/i.test(directe ?? '')) return valeur
  return `#${couleur({ v: directe }, 'v').slice(0, 3).map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`
}

// Ce que `.dark` change, directement ou par un `var()` ; les jetons `--tch-*` et `--ao-*` sont ceux
// d'autres écrans.
function basculent() {
  const noms = new Set(Object.keys(SOMBRE))
  for (let avant = 0; avant !== noms.size;) {
    avant = noms.size
    for (const [nom, valeur] of Object.entries(CLAIR)) {
      if ([...valeur.matchAll(/var\((--[\w-]+)/g)].some(([, cite]) => noms.has(cite))) noms.add(nom)
    }
  }
  return [...noms].filter((nom) => !/^--(tch|ao)-/.test(nom))
}

test('les primitives employées par la coque ne basculent pas en sombre', () => {
  const employees = Object.values(COQUE).flatMap((v) => [...v.matchAll(/var\((--color-[\w-]+)\)/g)].map(([, nom]) => nom))
  assert.ok(employees.length > 0)
  assert.deepEqual(employees.filter((nom) => !PRIMITIVES[nom] || nom in SOMBRE), [])
})

test('en sombre, la coque du suivi rend aux jetons du socle leur valeur claire', () => {
  const tous = new Set([...basculent(), ...Object.keys(COQUE)])
  const ecarts = [...tous].filter((nom) => finale(COQUE[nom]) !== finale(CLAIR[nom]))
  assert.deepEqual(ecarts, [], 'jetons restés sombres ou recopiés de travers')
  const crm = jetons('clair')
  for (const [nom, valeur] of Object.entries(COQUE)) {
    if (nom in crm) assert.equal(finale(valeur), finale(crm[nom]), `${nom} écraserait le jeton du CRM`)
  }
  const auDoigt = (css, choisir) => lesVariables([...css.matchAll(/@media \(pointer: coarse\)\s*\{((?:[^{}]*\{[^{}]*\})*)/g)]
    .map(([, dedans]) => dedans).join(''), choisir)['--muted-foreground']
  assert.equal(finale(auDoigt(SUIVI, (s) => s.includes('.dark') && s.includes('.cs-coque'))),
    finale(auDoigt(SOCLE, (s) => s === ':root:not(.dark)')), 'texte secondaire au doigt')
})

// Couleur opaque d'un jeton, `var()` suivis ; `.dark` écrit ses surfaces en OKLCH.
function couleur(table, nom) {
  const valeur = table[nom]
  const renvoi = /^var\((--[\w-]+)\)$/.exec(valeur)
  if (renvoi) return couleur(table, renvoi[1])
  const ok = /^oklch\(([\d.]+)% ([\d.]+) ([\d.]+)\)$/.exec(valeur)
  if (!ok) return rvba(valeur)
  const [L, C, H] = [ok[1] / 100, Number(ok[2]), ok[3] * Math.PI / 180]
  const [a, b] = [C * Math.cos(H), C * Math.sin(H)]
  const [l, m, s] = [[0.3963377774, 0.2158037573], [-0.1055613458, -0.0638541728], [-0.0894841775, -1.291485548]]
    .map(([ka, kb]) => (L + ka * a + kb * b) ** 3)
  return [[4.0767416621, -3.3077115913, 0.2309699292], [-1.2684380046, 2.6097574011, -0.3413193965],
    [-0.0041960863, -0.7034186147, 1.707614701]]
    .map(([x, y, z]) => Math.min(1, Math.max(0, x * l + y * m + z * s)))
    .map((c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055))
}

function contraste(a, b) {
  const lum = ([r, v, bleu]) => [r, v, bleu]
    .map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4))
    .reduce((somme, c, i) => somme + c * [0.2126, 0.7152, 0.0722][i], 0)
  const [haut, bas] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (haut + 0.05) / (bas + 0.05)
}

test('en sombre, noms et textes secondaires de la coque gardent 4,5 de contraste sur leurs fonds', () => {
  const vus = { ...PRIMITIVES, ...CLAIR, ...SOMBRE, ...COQUE, ...jetons('sombre') }
  const faibles = []
  for (const texte of ['--texte-1', '--texte-2', '--foreground', '--muted-foreground']) {
    for (const fond of ['--fond', '--surface', '--background', '--card', '--popover']) {
      const mesure = contraste(couleur(vus, texte), couleur(vus, fond))
      if (mesure < 4.5) faibles.push(`${texte} sur ${fond} : ${mesure.toFixed(2)}`)
    }
  }
  assert.deepEqual(faibles, [])
})

// Les écritures d'accent de la coque : « Voir le suivi », les pourcentages du cockpit d'équipe et les
// avertissements du script d'appel (L5S-283), sur la carte ET sur le papier de la ligne ouverte.
test('les textes d’accent gardent 4,5 de contraste sur la carte, en clair et dans la coque en sombre', () => {
  const themes = {
    clair: { ...PRIMITIVES, ...CLAIR, ...jetons('clair') },
    sombre: { ...PRIMITIVES, ...CLAIR, ...SOMBRE, ...COQUE, ...jetons('sombre') },
  }
  const faibles = []
  for (const [theme, vus] of Object.entries(themes)) {
    for (const texte of ['--primary-text', '--success', '--warning-text', '--destructive']) {
      for (const fond of ['--card', '--surface', '--surface-3', '--fond']) {
        const mesure = contraste(couleur(vus, texte), couleur(vus, fond))
        if (mesure < 4.5) faibles.push(`${theme} : ${texte} sur ${fond} : ${mesure.toFixed(2)}`)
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
