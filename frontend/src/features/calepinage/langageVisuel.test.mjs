// ACAL427 — UN SEUL langage visuel dans le module Calepinage : les classes
// héritées du site public (liste L) migrent vers les jetons de l'ERP. Le garde
// lit les SOURCES (pas de node_modules requis) et compte L par fichier non-test
// de features/calepinage/ + ToitureDesign.jsx. ACAL479 : STRICT, zéro classe
// tolérée dans tout fichier non-test (un fichier neuf compris), aucune table
// d'exception.
//   node --test src/features/calepinage/langageVisuel.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
const SRC = fileURLToPath(new URL('../../', import.meta.url))
const L = /\b(?:cine|lune|nuit)-|\b(?:tech-label|rule-brass)\b|text-brass-\d+|text-alert-\d+|text-white|(?:border|bg|divide)-white\/\d+/g
const C = 'features/calepinage/'
const ENVELOPPE = [
  ...['BuilderDom', 'OutilsVue', 'Rail', 'RetourAtelier'].map((n) => `${C}atelier/${n}.jsx`),
  'pages/ventes/ToitureDesign.jsx',
]
function fichiers(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) { if (e.name !== '__golden__' && e.name !== 'node_modules') fichiers(p, out) }
    else if (/\.(jsx?|mjs)$/.test(e.name) && !/\.test\./.test(e.name)) out.push(p)
  }
  return out
}
const cibles = [...fichiers(join(SRC, C)), join(SRC, ENVELOPPE[4])].map((p) => relative(SRC, p).split(sep).join('/'))
const compte = (f) => (readFileSync(join(SRC, f), 'utf8').match(L) || []).length
test("les 5 fichiers de l'enveloppe n'ont plus aucune classe de L", () => {
  for (const f of ENVELOPPE) assert.equal(compte(f), 0, `${f} porte encore des classes du site public`)
})
test('ACAL479 : aucune classe héritée du site public, nulle part, sans exception', () => {
  for (const f of cibles) assert.equal(compte(f), 0, `${f} : ${(readFileSync(join(SRC, f), 'utf8').match(L) || []).join(', ')} (classe(s) du site public)`)
})
// Lot 90 (B9) — plus aucun « module(s) » ni « panneau(x) » écrit à l'écran, dans l'ERP comme dans l'outil de toit : les accords
// passent par `roofPro11/accord.ts`. Commentaires ôtés ; `mot(s)` collé à un mot ACCENTUÉ ou précédé d'un nombre, d'un guillemet ou
// d'une espace dans un TEXTE. Mutant : réécrire « ${n} module(s) » dans un écran.
test('lot 90 : aucune forme « (s) » dans les textes du calepinage (écrans et outil de toit)', () => {
  const OUTIL = join(SRC, '../../apps/web/src/scripts/roofPro11')
  const outil = readdirSync(OUTIL).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts')).map((f) => join(OUTIL, f))
  const FORME = /(?:[\s>}][a-zà-ÿ]+|\})\((?:s|x|es|nt)\)(?=[\s.,;:)<`'"$])/gi
  const fautifs = []
  for (const p of [...cibles.map((f) => join(SRC, f)), ...outil]) {
    const texte = readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
    for (const m of texte.matchAll(FORME)) {
      if (/^[\s>}](?:module|pan|panneau|obstacle|chaîne|point|heure|jour|surface|ligne|calepinage|variante|produit|string|onduleur|photo|sommet|coin|étage|hypothèse|.*[éè].*)\(/i.test(m[0]) || m[0].startsWith('}(')) {
        const suite = texte.slice(m.index, m.index + 60).split('\n')[0]
        if (!/renseigné\(s\)', accord\(/.test(suite)) fautifs.push(`${relative(SRC, p)} : ${suite}`) // le motif SERVI, lu pour être accordé
      }
    }
  }
  assert.deepEqual(fautifs, [])
})
// ACAL1823 — plus aucun fond noir/blanc translucide littéral (`bg-black/30` : pavé gris moyen en thème clair).
// Le champ actif lit `--cal-surface`, qui suit le thème.
test('ACAL1823 : aucune classe bg-black/ ni bg-white/ dans les écrans du module', () => {
  const FOND = /bg-(?:black|white)\/\d+/g
  const fautifs = []
  for (const p of fichiers(join(SRC, C))) {
    const trouves = readFileSync(p, 'utf8').match(FOND)
    if (trouves) fautifs.push(`${relative(SRC, p).split(sep).join('/')} : ${trouves.join(', ')}`)
  }
  assert.deepEqual(fautifs, [])
})
const SOUS_DOSSIERS = [
  'pompage/PompagePanel.jsx', 'equipements/FichesIncompletes.jsx', 'electrique/SaisiesElectriques.jsx',
  'electrique/Raccordement.jsx', 'electrique/VerdictElectrique.jsx', 'electrique/MaterielElectrique.jsx',
  'electrique/DecisionsElectriques.jsx', 'production/BandeauProvenanceProduction.jsx', 'plan/AffectationChaines.jsx',
].map((n) => C + n)
test("ACAL442 : les 9 fichiers des sous-dossiers n'ont plus de classe de L", () => {
  for (const f of SOUS_DOSSIERS) {
    assert.equal(compte(f), 0, `${f} porte encore des classes du site public`)
  }
})
test("ACAL438 : aucun texte de l'atelier sous 12 px", () => {
  for (const f of ['DossiersReglementaires.jsx', 'commun/Provenance.jsx', 'plan/AffectationChaines.jsx']) {
    assert.ok(!/text-\[1[01]px\]/.test(readFileSync(join(SRC, C + f), 'utf8')), `${f} porte text-[10px]/text-[11px]`)
  }
  const css = readFileSync(join(SRC, 'styles/roofbuilder.css'), 'utf8')
  for (const m of css.matchAll(/font(?:-size)?:\s*(?:[0-9]+\s+)?(0?\.\d+)rem/g)) assert.ok(parseFloat(m[1]) >= 0.75, `roofbuilder.css : ${m[0]} < 0,75 rem`)
})

// ACAL1746 — la grille des chiffres de la cible (`AtelierPanneaux.jsx`) suit la colonne : prouvé en RENDANT le composant
// (`AtelierPanneaux.test.jsx`, cas « ACAL1746 »), pas en lisant son source.

// ACAL969 — GARDE « K-STYLE » : toute classe `rp9-*` posée par le constructeur (`className = '…'` dans
// `apps/web/src/scripts/roof-tool-pro11.ts`) a une règle dans `roofbuilder.css`, un seul état « choisi »
// (`[aria-pressed='true']`, fond doré), un survol réservé aux pointeurs qui survolent, un badge « recommandé »
// distinct (sans fond, ≥ 12 px).
const CSS_ROOFBUILDER = readFileSync(join(SRC, 'styles/roofbuilder.css'), 'utf8')
const SCRIPT_PRO11 = readFileSync(join(SRC, '../../apps/web/src/scripts/roof-tool-pro11.ts'), 'utf8')
const declarations = (corps) => Object.fromEntries(corps.split(';')
  .map((d) => d.split(':').map((x) => x.trim())).filter(([nom, valeur]) => nom && valeur !== undefined))
const regles = (css) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selecteur: m[1].trim(), corps: m[2] }))

test('ACAL969 : toute classe rp9-* créée par roof-tool-pro11.ts a une règle dans roofbuilder.css', () => {
  const creees = new Set()
  for (const m of SCRIPT_PRO11.matchAll(/\.className\s*=\s*'([^']*)'/g)) {
    for (const c of m[1].split(/\s+/)) if (/^rp9-/.test(c)) creees.add(c)
  }
  assert.ok(creees.size > 0, 'aucune classe rp9-* repérée : le motif de la garde ne lit plus le script')
  const sansRegle = [...creees].filter((c) => !new RegExp(`\.${c}(?![\w-])`).test(CSS_ROOFBUILDER))
  assert.deepEqual(sansRegle, [], `classe(s) créée(s) par le constructeur sans règle dans roofbuilder.css : ${sansRegle.join(', ')}`)
})

test('ACAL969 : le survol de rp9-chip n’existe que sous @media (hover: hover)', () => {
  const survolsNus = []
  let reste = CSS_ROOFBUILDER
  // On retire chaque bloc @media (hover: hover) { … } (accolades équilibrées) avant de chercher le survol.
  for (let i = reste.indexOf('@media (hover: hover)'); i !== -1; i = reste.indexOf('@media (hover: hover)')) {
    let profondeur = 0
    let fin = reste.indexOf('{', i)
    for (let j = fin; j < reste.length; j += 1) {
      if (reste[j] === '{') profondeur += 1
      if (reste[j] === '}') { profondeur -= 1; if (profondeur === 0) { fin = j; break } }
    }
    reste = reste.slice(0, i) + reste.slice(fin + 1)
  }
  for (const r of regles(reste)) if (/\.rp9-chip[^,{]*:hover/.test(r.selecteur)) survolsNus.push(r.selecteur)
  assert.deepEqual(survolsNus, [], 'survol collé après un toucher : le placer sous @media (hover: hover)')
})

test('ACAL969 : UN seul état « choisi » (fond doré sur [aria-pressed]) ; le badge « recommandé » reste distinct', () => {
  const dore = /background:\s*color-mix\(in srgb,\s*var\(--primary-text\)/
  for (const r of regles(CSS_ROOFBUILDER)) {
    if (/\.rp9-chip(?![\w-])/.test(r.selecteur) && dore.test(r.corps)) {
      assert.ok(r.selecteur.includes("aria-pressed='true'"), `${r.selecteur} : un second état « choisi » doré`)
    }
  }
  const badge = regles(CSS_ROOFBUILDER).find((r) => /\.rp9-reco-badge\s*$/.test(r.selecteur))
  assert.ok(badge, 'règle .rp9-reco-badge absente')
  assert.ok(!/background/.test(badge.corps), '.rp9-reco-badge ne doit pas porter de fond doré')
  assert.ok(parseFloat(declarations(badge.corps)['font-size']) >= 0.75, '.rp9-reco-badge : texte sous 12 px')
})

// ACAL1823 (revue) — le jeton `--cal-surface` n'existe que sous `.cal-coque, .cliste, .cal-tel, .cal-client, .cal-reglages`
// (`49-jetons-v2.css`). Une PAGE (écran de route, hors coque) qui le lit doit poser elle-même l'une de ces classes,
// sinon le fond est indéfini, donc transparent.
test('ACAL1823 : une page qui lit --cal-surface porte la classe qui le définit', () => {
  const DEFINISSEURS = /\b(?:cal-coque|cliste|cal-tel|cal-client|cal-reglages)\b/
  const pages = fichiers(join(SRC, C)).filter((p) => /[\\/]reglages[\\/]/.test(p) || /Page\.jsx$/.test(p))
  const fautifs = pages.filter((p) => {
    const src = readFileSync(p, 'utf8')
    return src.includes('--cal-surface') && !DEFINISSEURS.test(src)
  }).map((p) => relative(SRC, p).split(sep).join('/'))
  assert.deepEqual(fautifs, [])
})

/* Lot 69 (ACAL1312) — `tablette.css` (importée par la coque) portait encore trois `@media` : elles vivent dans la feuille 56,
   mêmes sélecteurs, mêmes déclarations. Mutant : changer une valeur ou remettre un `@media` à côté de la coque. */
test('ACAL1312 : aucune règle @media dans les feuilles de la coque, les trois de la tablette à l’identique dans la 56', () => {
  const coque = new URL('./atelier/coque/', import.meta.url)
  const lire = (u) => readFileSync(u, 'utf8').replace(/\r\n/g, '\n')
  const avecMedia = readdirSync(coque, { recursive: true }).filter((n) => n.endsWith('.css'))
    .filter((n) => /^@media/m.test(lire(new URL(n.replace(/\\/g, '/'), coque))))
  assert.deepEqual(avecMedia, [])
  const feuille56 = lire(new URL('../../styles/calepinage/56-coque-responsive.css', import.meta.url))
  for (const bloc of [
    `@media (min-width: 1024px) and (max-width: 1179px) {
  .cal-coque .cal-carte-soleil .cal-pan-legende { bottom: calc(28px + 56px + 12px); }
  .cal-coque .cal-carte-soleil .cal-pan-lecteur { left: 16px; right: 16px; }
  .cal-coque .cal-carte-soleil .cal-pan-curseur { flex: 1 1 0; width: auto; min-width: 0; }
}
`,
    `@media (pointer: coarse) {
  .cal-coque .cel-avances .cel-avances-lien { min-height: 44px; }
  .cal-coque [data-testid='cal-panneaux-disposition'] > summary { line-height: 44px; }
  .cal-coque .cal-res-legende:has(> button) { height: auto; }
  .cal-coque .cal-res-legende > button { min-width: 44px; min-height: 44px; }
  .cal-coque .cal-brouillon-bouton { min-height: 44px; }
  /* CHAMPS-36 — « Longueur » / « Largeur » d'un obstacle (36 px) et « Réessayer » de l'erreur de chargement. */
  .cal-coque :is(#rp9-obs-length, #rp9-obs-width) { min-height: 44px; }
  .cal-coque [data-testid='cal-erreur-chargement'] button { min-height: 44px; }
}
`,
    `@media (pointer: coarse) and (max-width: 639px) {
  .cal-coque .cal-cible-tactile { position: relative; }
  .cal-coque .cal-cible-tactile::after {
    content: ''; position: absolute; left: 50%; top: 50%; width: 100%; min-width: 44px; height: 44px; transform: translate(-50%, -50%);
  }
}
`,
  ]) assert.ok(feuille56.includes(bloc), `bloc absent ou changé : ${bloc.split('\n')[0]}`)
})

// Lot 90 (ACAL1312) — AUCUNE autre feuille du module n'a de règle @media qui vise la coque (elles vivaient aussi dans les
// feuilles 42, 58 et 59). Mutant : remettre un `@media { .cal-coque … }` dans 42-trace-toit.css.
test('lot 90 (ACAL1312) : les règles @media de la coque vivent dans la seule 56-coque-responsive.css', () => {
  const dossier = join(SRC, 'styles/calepinage')
  const feuilles = readdirSync(dossier).filter((f) => f.endsWith('.css') && f !== '56-coque-responsive.css')
  const visent = feuilles.flatMap((f) => readFileSync(join(dossier, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').split('@media').slice(1).map((bloc) => {
    let profondeur = 0
    const fin = [...bloc].findIndex((c) => { profondeur += c === '{' ? 1 : c === '}' ? -1 : 0; return c === '}' && profondeur === 0 })
    return /\.cal-coque(?![\w-])/.test(bloc.slice(0, fin)) ? `${f} › @media${bloc.split('{')[0]}` : null
  })).filter(Boolean)
  assert.deepEqual(visent, [])
})
