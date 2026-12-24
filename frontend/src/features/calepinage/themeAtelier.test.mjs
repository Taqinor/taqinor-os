// ACAL430 — l'atelier (`roofbuilder.css`) suit le thème clair/sombre de l'ERP : la palette
// `.rp9-host` est reliée aux jetons (`--card`, `--foreground`, `--primary-text`…). Seuls les 3
// calques posés sur l'imagerie satellite gardent une couleur littérale. Exécuté en CI :
//   node --test src/features/calepinage/themeAtelier.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync as lireBrut } from 'node:fs'

// Les feuilles se lisent en fins de ligne « LF », quel que soit le poste (Windows les extrait en CRLF).
const readFileSync = (url, codage) => lireBrut(url, codage).replace(/\r\n/g, '\n')

const css = readFileSync(new URL('../../styles/roofbuilder.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')

const LITTERAL = /rgba?\(|#[0-9a-fA-F]{3,8}\b/
const CALQUES = ['.rp9-compass', '.rp9-toit-client', '.rp9-toit-client-polygone']
const FEUILLE_JETONS = '49-jetons-v2.css' // ACAL1800 — la seule feuille du module à couleurs littérales

/** Déclarations (selecteur, corps) de toutes les règles, y compris dans les @media. */
function regles(source) {
  const out = []
  const re = /([^{}]+)\{([^{}]*)\}/g
  let m
  while ((m = re.exec(source))) out.push({ sel: m[1].trim(), corps: m[2] })
  return out
}

test('toute déclaration de couleur littérale est dans un des 3 calques sur la carte', () => {
  const fautives = []
  for (const { sel, corps } of regles(css)) {
    if (!LITTERAL.test(corps)) continue
    const ok = sel.split(',').every((s) => CALQUES.some(
      (c) => new RegExp(`${c.replace('.', '\\.')}(?![\\w-])`).test(s),
    ))
    if (!ok) fautives.push(sel)
  }
  assert.deepEqual(fautives, [], `couleurs littérales hors calques : ${fautives.join(' | ')}`)
})

/* Coque des maquettes (22/11) — les feuilles `styles/calepinage/5x-*.css` de la refonte (50 à 58) n'ont
   AUCUNE couleur littérale : jetons seuls, le thème sombre suit par les jetons. Les `url(data:…)` (masques
   de pictogrammes peints à `currentColor`) sont hors champ : leur tracé n'est pas une couleur affichée. */
// ACAL1800 — étendu à TOUTES les feuilles du module sauf `49-jetons-v2.css`, la seule qui porte les couleurs.
test('les feuilles du module (hors 49-jetons-v2.css) n’ont aucune couleur littérale', async () => {
  const { readdirSync } = await import('node:fs')
  const dossier = new URL('../../styles/calepinage/', import.meta.url)
  const feuilles = readdirSync(dossier).filter((f) => f.endsWith('.css') && f !== FEUILLE_JETONS).sort()
  assert.ok(feuilles.includes('50-coque-atelier.css') && feuilles.includes('56-coque-responsive.css'), feuilles.join(', '))
  assert.ok(feuilles.includes('40-choix-devis-design.css') && feuilles.includes('57-liste.css'), feuilles.join(', '))
  const fautives = []
  for (const f of feuilles) {
    const source = readFileSync(new URL(f, dossier), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/url\((["']?)data:[^)]*\1\)/g, 'url()')
    for (const { sel, corps } of regles(source)) if (LITTERAL.test(corps)) fautives.push(`${f} › ${sel}`)
  }
  assert.deepEqual(fautives, [], `couleurs littérales dans la coque : ${fautives.join(' | ')}`)
})

/** Corps d'une règle -> { propriété: valeur } (comparaison de valeurs, pas de motif sur le texte). */
function declarations(corps) {
  const out = {}
  for (const d of corps.split(';')) {
    const i = d.indexOf(':')
    if (i > 0) out[d.slice(0, i).trim()] = d.slice(i + 1).trim()
  }
  return out
}
const valeursDe = (selecteur) => Object.assign(
  {}, ...regles(css).filter((r) => r.sel === selecteur).map((r) => declarations(r.corps)),
)

/* ACAL1800 — les jetons v2 (LANGAGE.md, tableau « Jetons », colonnes Clair | Sombre) sous les racines du module.
   Valeur attendue = celle du tableau (normalisée : espaces retirés, minuscules) ; `null` en sombre = même valeur. */
const RACINES = ['.cal-coque', '.cliste', '.cal-tel', '.cal-client', '.cal-reglages'] // ACAL1985 : Démarrage rapide lit le bouton doré v2
const JETONS_V2 = {
  '--cal-papier': ['#f5f4f0', '#0a0f2a'],
  '--cal-surface': ['#ffffff', '#121a3f'],
  '--cal-surface-2': ['#ebe9e2', '#1a2350'],
  '--cal-flottante': ['rgba(255,255,255,0.86)', 'rgba(12,19,53,0.82)'],
  '--cal-flottante-filet': ['rgba(255,255,255,0.7)', 'rgba(255,255,255,0.1)'],
  '--cal-texte-1': ['#0c1335', '#f3f5fb'],
  '--cal-texte-2': ['#4a5072', '#a4abcb'],
  '--cal-texte-3': ['#656b8c', '#8087a9'],
  '--cal-filet': ['rgba(12,19,53,0.08)', 'rgba(255,255,255,0.08)'],
  '--cal-filet-fort': ['rgba(12,19,53,0.14)', 'rgba(255,255,255,0.16)'],
  '--cal-actif': ['#0c1335', '#e2b54a'],
  '--cal-actif-texte': ['#ffffff', '#0c1335'],
  '--cal-actif-picto': ['#e2b54a', '#0c1335'],
  // ACAL1828 — « Générer le devis » : marine en clair, blanc #f3f5fb à texte bleu nuit en sombre (maquette v2 ToitSombre)
  '--cal-marine': ['#0c1335', '#f3f5fb'],
  '--cal-marine-texte': ['#ffffff', '#0c1335'],
  '--cal-action': ['#e2b54a', null],
  '--cal-action-texte': ['#0c1335', null],
  '--cal-or-texte': ['#8a6a12', '#e2b54a'],
  '--cal-or-trait': ['#c99a2b', '#e2b54a'],
  '--cal-lien': ['#1f4fd8', '#6c86f2'],
  '--cal-ok': ['#1e7a57', '#3dbe8b'],
  '--cal-surveiller-fond': ['#fbf6e6', 'rgba(226,181,74,0.14)'],
  '--cal-surveiller-filet': ['#efdfae', 'rgba(226,181,74,0.3)'],
  '--cal-surveiller-texte': ['#5b4a12', '#f0d48a'],
  '--cal-refus': ['#c2410c', '#f26b5b'],
  '--cal-production': ['#e2b54a', null],
  '--cal-consommation': ['#1f4fd8', '#6c86f2'],
  '--cal-perte': ['#e9a48a', '#c9785e'],
  '--cal-ombre-posee': ['0 8px 24px rgba(12,19,53,0.07),0 1px 2px rgba(12,19,53,0.06)', 'differente'],
  '--cal-ombre-flottante': ['0 10px 34px rgba(12,19,53,0.16),0 1px 3px rgba(12,19,53,0.08)', 'differente'],
  '--cal-ombre-panneau': ['0 18px 48px rgba(12,19,53,0.22),0 2px 6px rgba(12,19,53,0.08)', 'differente'],
  '--cal-carte-fond': ['#eef1f8', 'differente'], // ACAL1977 — fond neutre de la carte sans imagerie : nuit au sombre
  '--cal-rayon-champ': ['8px', null],
  '--cal-rayon-bouton': ['11px', null],
  '--cal-rayon-tuile': ['12px', null],
  '--cal-rayon-pile': ['14px', null],
  '--cal-rayon-piece': ['16px', null],
  '--cal-rayon-panneau': ['20px', null],
  '--cal-rayon-carte': ['22px', null],
  '--cal-police-chiffres': ['var(--cal-police-titre)', null], // ACAL1941 — chiffres en Archivo d'abord (LANGAGE.md, « Les chiffres sont dessinés »)
  '--cal-chiffres': ['tabular-nums', null],
}
// Une couleur se compare par sa VALEUR : la feuille des jetons l'écrit en rgb() (voir sa tête), le tableau de
// LANGAGE.md en hexadécimal — les deux sont ramenés à la même écriture avant la comparaison.
const enRgb = (v) => String(v ?? '').replace(/#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g, (_, h) => {
  const x = h.length <= 4 ? [...h].map((c) => c + c).join('') : h
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16))
  return x.length === 8
    ? `rgb(${r} ${g} ${b} / ${Number((parseInt(x.slice(6, 8), 16) / 255).toFixed(3))})` : `rgb(${r} ${g} ${b})`
})
const normaliser = (v) => enRgb(v).replace(/\s+/g, '').toLowerCase()
const jetons = () => regles(readFileSync(new URL(`../../styles/calepinage/${FEUILLE_JETONS}`, import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, ''))
const blocDe = (liste) => {
  const r = jetons().find((x) => {
    const sels = x.sel.split(',').map((s) => s.trim())
    return sels.length === liste.length && liste.every((s) => sels.includes(s))
  })
  return r ? declarations(r.corps) : null
}

test('ACAL1800 : chaque jeton v2 du tableau LANGAGE.md existe en clair sous les racines du module', () => {
  const clair = blocDe(RACINES)
  assert.ok(clair, `bloc ${RACINES.join(', ')} absent de ${FEUILLE_JETONS}`)
  for (const [nom, [attendu]] of Object.entries(JETONS_V2)) {
    assert.equal(normaliser(clair[nom]), normaliser(attendu), `${nom} (clair)`)
  }
})

test('ACAL1800 : chaque jeton dont la valeur change en sombre est redéfini sous `.dark`', () => {
  const sombre = blocDe(RACINES.map((r) => `.dark ${r}`))
  assert.ok(sombre, 'bloc `.dark <racine>` absent')
  for (const [nom, [clair, attendu]] of Object.entries(JETONS_V2)) {
    if (attendu === null) continue
    assert.ok(sombre[nom], `${nom} n’est pas redéfini en sombre`)
    if (attendu === 'differente') assert.notEqual(normaliser(sombre[nom]), normaliser(clair), `${nom} (sombre)`)
    else assert.equal(normaliser(sombre[nom]), normaliser(attendu), `${nom} (sombre)`)
  }
})

/* ACAL1941 — la pile de police des TITRES commence par Archivo (la pile globale --font-display commence par « Noto
   Sans Arabic », NTI18N7) ; les titres de la coque, du téléphone et de la vue client la lisent. Mutant : Noto en tête. */
test('ACAL1941 : le jeton de police des titres commence par Archivo ; coque, téléphone et vue client le lisent', () => {
  const pile = blocDe(RACINES)?.['--cal-police-titre'] ?? ''
  // `pile` est la VALEUR du jeton lue par l'analyseur de feuille (blocDe), pas un motif sur le texte du source
  assert.ok(pile.startsWith("'Archivo'"), `--cal-police-titre : ${pile}`)
  assert.ok(pile.includes("'Noto Sans Arabic'"), 'l’arabe reste servi par Noto, en repli')
  const feuille = (f) => regles(readFileSync(new URL(`../../styles/calepinage/${f}`, import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, ''))
  const titres = {
    '50-coque-atelier.css': ['.cal-coque .cal-projet-titre', '.cal-coque .cal-panneau-etape-titre'],
    '58-telephone.css': ['.cal-tel-projet-titre', '.cal-tel-h', '.cal-client-puce-titre'],
    '55-etape-documents.css': ['.cdoc-titre'], // « Documents du projet », « Prêt à envoyer ? » (maquette v2 Documents.dc.html : Archivo)
  }
  for (const [f, selecteurs] of Object.entries(titres)) {
    const regs = feuille(f)
    for (const s of selecteurs) {
      const familles = regs.filter((r) => r.sel === s).map((r) => declarations(r.corps)['font-family']).filter(Boolean)
      assert.deepEqual(familles.map((v) => v.replace(/\s+/g, '')), ['var(--cal-police-titre)'], `${f} › ${s}`)
    }
  }
})

/* ACAL1941 (boutons du téléphone) — le texte et les boutons de `.cal-tel` portent Hanken Grotesk en tête (jeton
   `--cal-police-texte`, maquette v2 Telephone.dc.html), pas la pile globale --font-brand (Noto Sans Arabic d'abord).
   Mutant : remettre `var(--font-brand)` sur `.cal-tel` ⇒ échec. */
test('ACAL1941 : le texte et les boutons du téléphone lisent --cal-police-texte (Hanken en tête)', () => {
  const pile = blocDe(RACINES)?.['--cal-police-texte'] ?? ''
  assert.ok(pile.startsWith("'Hanken Grotesk'"), `--cal-police-texte : ${pile}`)
  const regs = regles(readFileSync(new URL('../../styles/calepinage/58-telephone.css', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, ''))
  const familles = regs.filter((r) => r.sel === '.cal-tel').map((r) => declarations(r.corps)['font-family']).filter(Boolean)
  assert.deepEqual(familles.map((v) => v.replace(/\s+/g, '')), ['var(--cal-police-texte)'])
  // les boutons posent leur propre raccourci `font` : aucun ne doit relire la pile globale
  for (const sel of ['.cal-tel-bouton', '.cal-tel-pied-or', '.cal-tel-provenance']) {
    const raccourcis = regs.filter((r) => r.sel === sel).map((r) => declarations(r.corps).font).filter(Boolean)
    assert.ok(raccourcis.length > 0 && raccourcis.every((v) => v.includes('var(--cal-police-texte)')), `${sel} : ${raccourcis}`)
  }
})

/* Lot 40 — « 2 à régler » tient sur une ligne dans la tuile de 60 px (maquette v2 Documents.dc.html, sans pastille).
   Mutant : pastille ::before remise, ou retour à la ligne permis. */
test('lot 40 : « N à régler » du rail sur une ligne, sans pastille devant (maquette v2 Documents)', () => {
  const feuille = regles(readFileSync(new URL('../../styles/calepinage/50-coque-atelier.css', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, ''))
  const decl = feuille.filter((r) => r.sel === '.cal-coque .cal-rail-a-regler').map((r) => declarations(r.corps))
  assert.ok(decl.some((d) => d['white-space'] === 'nowrap'), 'white-space: nowrap attendu')
  assert.equal(feuille.filter((r) => r.sel === '.cal-coque .cal-rail-a-regler::before').length, 0)
})

/* ACAL1280 / D-ACAL-233 — la maquette v2 (Main.dc.html, ToitSombre.dc.html) met la tuile du rail en Hanken Grotesk 12 px, pas en
   Archivo : aucune règle de `.cal-rail-etape` ne pose de famille (elle hérite de la coque). Mutant : Archivo remis sur la tuile. */
test('ACAL1280 : la tuile du rail ne pose aucune famille (Hanken hérité, maquette v2) et reste à 12 px', () => {
  const feuille = regles(readFileSync(new URL('../../styles/calepinage/50-coque-atelier.css', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, ''))
  const tuile = feuille.filter((r) => r.sel === '.cal-coque .cal-rail-etape').map((r) => declarations(r.corps))
  assert.ok(tuile.length >= 1)
  assert.deepEqual(tuile.map((d) => d['font-family']).filter(Boolean), [])
  assert.equal(tuile[0]['font-size'], '0.75rem')
})

/* ACAL1312 / ACAL1835 — Tablette.dc.html : le bouton du pied du panneau flottant fait 56 px, rayon 15, 16 px (bloc 640-1279 px). */
test('ACAL1835 : à la tablette le bouton du pied suit Tablette.dc.html (56 px, rayon 15, 16 px)', () => {
  const source = readFileSync(new URL('../../styles/calepinage/56-coque-responsive.css', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
  const r = regles(source).filter((x) => x.sel === '.cal-coque .cal-panneau-etape-pied .cal-bouton-or-plein').map((x) => declarations(x.corps))
  assert.equal(r.length, 1)
  assert.deepEqual([r[0].height, r[0]['border-radius'], r[0]['font-size']], ['56px', '15px', '1rem'])
  const bloc = source.slice(source.lastIndexOf('@media', source.indexOf('.cal-panneau-etape-pied .cal-bouton-or-plein')))
  assert.equal(bloc.split('{')[0].replace(/\s+/g, ' ').trim(), '@media (min-width: 640px) and (max-width: 1279px)')
})

/* ACAL1941 (garde de classe) — une feuille du calepinage qui lit `var(--cal-police-X)` doit lire un jeton DÉFINI quelque
   part (`--cal-police-titres`, au pluriel, ne l'était nulle part : le repli `--font-display` mettait Noto en tête). */
test('ACAL1941 : aucune feuille du calepinage ne lit un jeton --cal-police-* qui n’est défini nulle part', async () => {
  const { readdirSync } = await import('node:fs')
  const dossier = new URL('../../styles/calepinage/', import.meta.url)
  const sources = readdirSync(dossier).filter((f) => f.endsWith('.css')).sort()
    .map((f) => [f, readFileSync(new URL(f, dossier), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')])
  const definis = new Set()
  for (const [, src] of sources) for (const m of src.matchAll(/(--cal-police-[a-z0-9-]+)\s*:/g)) definis.add(m[1])
  assert.ok(definis.has('--cal-police-titre'), [...definis].join(', '))
  const inconnus = []
  for (const [f, src] of sources) {
    for (const m of src.matchAll(/var\(\s*(--cal-police-[a-z0-9-]+)/g)) if (!definis.has(m[1])) inconnus.push(`${f} › ${m[1]}`)
  }
  assert.deepEqual(inconnus, [], `jetons de police lus mais définis nulle part : ${inconnus.join(' | ')}`)
})

/* Lot 43 — ACAL1828 (écart « ordre des polices ») : ToitSombre.dc.html (l. 13) met le texte en Hanken Grotesk D'ABORD ; la pile globale
   --font-brand met Noto Sans Arabic en tête. Le corps de la coque lit donc --cal-police-texte (repli : --font-brand). Mutant : var(--font-brand) seul. */
test('ACAL1828 : le corps de la coque prend la pile de texte de la maquette (Hanken d\'abord), --font-brand en repli', () => {
  const feuille = regles(readFileSync(new URL('../../styles/calepinage/50-coque-atelier.css', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, ''))
  const corps = Object.assign({}, ...feuille.filter((r) => r.sel === '.rp9-host.cal-coque').map((r) => declarations(r.corps)))
  assert.equal(corps['font-family'], 'var(--cal-police-texte, var(--font-brand))')
})

/* ACAL1941 — les CHIFFRES (pilule, grands nombres, vue client) lisent la même pile qu'un titre : Archivo en tête, jamais
   la pile globale --font-display (Noto Sans Arabic d'abord). Mutant : remettre `var(--font-display)` ⇒ échec. */
test('ACAL1941 : le jeton de police des chiffres lit la pile Archivo-en-tête, pas la pile globale', () => {
  const chiffres = blocDe(RACINES)?.['--cal-police-chiffres'] ?? ''
  assert.equal(chiffres.replace(/\s+/g, ''), 'var(--cal-police-titre)', `--cal-police-chiffres : ${chiffres}`)
})

test('ACAL1800 : la feuille des jetons ne touche aucun jeton global de l’ERP (racines du module seules)', () => {
  for (const { sel, corps } of jetons()) {
    for (const s of sel.split(',').map((x) => x.trim())) {
      assert.ok(RACINES.some((r) => s === r || s === `.dark ${r}`), `sélecteur hors du module : ${s}`)
    }
    for (const nom of Object.keys(declarations(corps))) assert.ok(nom.startsWith('--cal-'), `${sel} › ${nom}`)
  }
})

test("`.rp9-host` lit les jetons de l'ERP", () => {
  const host = valeursDe('.rp9-host')
  assert.equal(host.background, 'var(--rp-nuit)')
  assert.equal(host['--rp-nuit'], 'var(--card)')
  assert.equal(host.border, '1px solid var(--border)')
  assert.equal(host['--rp-lune-soft'], 'var(--foreground)')
  assert.equal(host['--rp-lune-faint'], 'var(--muted-foreground)')
  assert.equal(host['--rp-brass-300'], 'var(--primary-text)')
  assert.equal(host['--rp-brass-400'], 'var(--primary-text)')
  assert.equal(host['--rp-alert-300'], 'var(--destructive)')
  assert.equal(host['--rp-ok-400'], 'var(--success-text)')
  assert.equal(host['--rp-ok-600'], 'var(--success)')
  assert.equal(host['--rp-azur-950'], 'var(--primary-foreground)')
})

test('le markup du script partagé (text-white, bg-white/N, border-white/N) est relié au thème', () => {
  assert.equal(valeursDe('.rp9-host .text-white').color, 'var(--foreground)')
  for (const n of [10, 15, 20, 25]) {
    const v = valeursDe(`.rp9-host .border-white\\/${n}`)['border-color']
    assert.ok(String(v).includes('var(--foreground)'), `border-white/${n}`)
  }
  assert.ok(String(valeursDe('.rp9-host .bg-white\\/5').background).includes('var(--foreground)'))
})

test('états des cellules du plan : jetons info / success / destructive', () => {
  const cells = regles(css).filter((r) => r.sel.includes('.rp9-layout-cell')).map((r) => r.corps).join('\n')
  for (const t of ['--info', '--success', '--destructive']) assert.ok(cells.includes(`var(${t})`), t)
})

// ACAL402 (rejeu ACAL490 du 21/11) — la colonne scène du mode studio vise la RACINE réelle de
// `atelier/BuilderDom.jsx` : depuis ACAL427 elle ne porte plus `.cine-card`, et la règle
// `.rp9-studio-scene > .cine-card` (hauteur + défilement de la colonne) ne s'appliquait plus.
test('studio : la colonne scène défile sur son premier enfant (aucune règle sur .cine-card)', () => {
  const studio = regles(css).filter((r) => r.sel.includes('.rp9-studio-scene >'))
  assert.ok(studio.length > 0, 'règle sur l’enfant direct de la colonne scène')
  for (const r of studio) {
    assert.ok(!r.sel.includes('.cine-card'), `« ${r.sel} » vise encore .cine-card, retirée par ACAL427`)
    assert.ok(r.sel.includes('.rp9-studio-scene > :first-child'), `« ${r.sel} » ne vise pas la racine (premier enfant)`)
    const v = valeursDe(r.sel)['overflow-y']
    if (v !== undefined) assert.equal(v, 'auto')
  }
})

// ACAL402 — hauteur du studio CALÉE EN DIRECT (rejeu runner 44877345993, 1 440 × 900) : la grille commence à 266 px ;
// avec 13 rem (208 px) retranchés, la colonne scène finissait à 957 px, hors de la fenêtre (ses dernières commandes
// ne s'atteignaient pas). Le retranchement par défaut couvre au moins ces 266 px.
test('studio : la hauteur retranche au moins le haut mesuré de la grille (266 px = 16,625 rem)', () => {
  const m = /\.rp9-studio\s*\{[^}]*height:\s*calc\(100dvh - var\(--rp9-studio-haut,\s*([\d.]+)rem\)\)/.exec(css)
  assert.ok(m, 'hauteur du studio lue')
  assert.ok(Number(m[1]) * 16 >= 266, `${m[1]} rem < 266 px mesurés`)
})

// ACAL1985 (rejeu T3-VAGUEC du 23/11) — en Guidé à Documents, « Générer le devis » mesurait 163 × 52, rayon 10, ancienne
// teinte : la classe `.cal-bouton-or-grand` était posée, mais une règle de `55-etape-documents.css`
// (`.cdoc-devis [data-testid=…] button`, plus spécifique que `.cal-coque .cal-bouton-or`) lui redonnait le fond
// `--primary`, le rayon 10 et la graisse 600. Aucune feuille du module ne redessine le bouton de `BoutonDevis` :
// fond, rayon, graisse et hauteur viennent des jetons du bouton d'étape.
test('ACAL1985 : aucune règle ne redessine le bouton de BoutonDevis par-dessus le bouton doré v2', async () => {
  const { readdirSync } = await import('node:fs')
  const dossier = new URL('../../styles/calepinage/', import.meta.url)
  const PROPRIETES = ['background', 'background-color', 'border-radius', 'font-weight', 'font-size', 'min-height', 'height']
  const fautives = []
  for (const f of readdirSync(dossier).filter((x) => x.endsWith('.css')).sort()) {
    const source = readFileSync(new URL(f, dossier), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    for (const { sel, corps } of regles(source)) {
      const cibles = sel.split(',').map((s) => s.trim()).filter((s) => {
        const i = s.indexOf('cal-bouton-devis')
        return i >= 0 && s.slice(i).split(/[\s>]+/).some((morceau) => morceau.startsWith('button'))
      })
      if (!cibles.length) continue
      const posees = Object.keys(declarations(corps)).filter((p) => PROPRIETES.includes(p))
      if (posees.length) fautives.push(`${f} › ${cibles.join(', ')} { ${posees.join(', ')} }`)
    }
  }
  assert.deepEqual(fautives, [], `bouton de BoutonDevis redessiné : ${fautives.join(' | ')}`)
})

// ACAL1942 — un seul aplat doré par écran, réservé à l'action suivante (K8). « Localiser » (Toit sans contour, à côté de
// « Poser les panneaux ») et « Recalculer » (Expert > Pertes, résultat frais : plus d'action suivante) passent au gabarit
// contour (surface + filet), sans fond d'or. Mutant : remettre `background: var(--cal-action)` / `var(--primary)` ⇒ échec.
test('ACAL1942 : « Localiser » et « Recalculer » sont des boutons à contour, jamais un aplat doré', () => {
  const feuille = (f) => regles(readFileSync(new URL(`../../styles/calepinage/${f}`, import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, ''))
  const OR = /var\(--(cal-action|primary|cal-production|cal-or[\w-]*)\)|brass/
  const cibles = [
    ['50-coque-atelier.css', (s) => s.includes('#rp9-search') && s.includes("button[type='submit']")],
    ['54-etape-resultats.css', (s) => s.includes('calx48-lancer-bouton') && s.includes("data-etat='frais'")],
  ]
  for (const [f, vise] of cibles) {
    const regs = feuille(f).filter((r) => r.sel.split(',').some((s) => vise(s) && !s.includes(':hover')))
    assert.ok(regs.length > 0, `${f} : aucune règle ne vise le bouton secondaire`)
    const d = Object.assign({}, ...regs.map((r) => declarations(r.corps)))
    assert.equal(d.background, 'var(--cal-surface)', `${f} : fond`)
    assert.ok(!OR.test(d.background), `${f} : fond doré`)
    assert.ok(/var\(--cal-filet-fort\)/.test(d.border ?? ''), `${f} : filet`)
  }
})

// ACAL1978 — « Montrer au client » à 1440 × 900 : la mise en page grand écran existe (58-telephone.css, @media ≥ 1024 px) —
// pied « Retour à l'atelier / Envoyer le lien » posé en haut à droite, sans barre ; la carte de production flotte. Le libellé
// vient de `PiedClient` (VueClient.test.jsx). Ce cas fige la règle : sans elle la vue client redevient la colonne du téléphone.
test('ACAL1978 : au bureau (≥ 1024 px) le pied de la vue client est posé en haut à droite, sans barre', () => {
  const source = readFileSync(new URL('../../styles/calepinage/58-telephone.css', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
  const debut = source.indexOf('@media (min-width: 1024px)')
  assert.ok(debut >= 0, 'bloc @media (min-width: 1024px) absent')
  const bloc = source.slice(debut, source.indexOf('\n}\n', debut))
  const regle = regles(bloc).find((r) => /\.cal-tel-pied\s*$/.test(r.sel))
  assert.ok(regle, 'aucune règle .cal-tel-pied dans le bloc grand écran')
  const d = declarations(regle.corps)
  assert.equal(d.position, 'absolute')
  assert.equal(d.top, '28px')
  assert.equal(d.right, '28px')
  assert.equal(d.background, 'transparent')
})

// R8-N3 / R8-N8 — étape Électrique : le message « Onduleur placé… » ne s'effondre plus en colonne d'un mot par ligne,
// et la légende des strings (70 strings = 1 558 px) reste bornée sous l'en-tête.
test('R8-N3 / R8-N8 : message de la barre à largeur réelle, légende bornée et défilante', () => {
  const source = readFileSync(new URL('../../styles/calepinage/53-etape-electrique.css', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
  const regle = (sel) => regles(source).find((r) => r.sel.trim() === sel)
  const message = regle('.cel-barre-message')
  assert.ok(message, 'règle .cel-barre-message absente')
  const m = declarations(message.corps)
  assert.ok(m.width || m['min-width'], '.cel-barre-message doit fixer width ou min-width (pas min-content)')
  assert.notEqual(m.width, 'min-content')
  const plafond = /(\d+)px/.exec(m['max-width'] ?? '')
  assert.ok(plafond && Number(plafond[1]) <= 420, 'max-width ≤ 420px attendu')
  const legende = regle('.cel-legende')
  assert.ok(legende, 'règle .cel-legende absente')
  const l = declarations(legende.corps)
  assert.ok(l['max-height'], '.cel-legende doit avoir un max-height')
  assert.equal(l['overflow-y'], 'auto')
})

/* ACAL1977 — `#rp9-map` (classe `bg-muted` posée par BuilderCarte, figée au golden) lit le jeton de fond de carte dans la
   coque : sans cette règle le fond neutre reste une plaque claire sous la coque sombre. */
test('ACAL1977 : #rp9-map de la coque lit --cal-carte-fond', () => {
  const src = readFileSync(new URL('../../styles/calepinage/50-coque-atelier.css', import.meta.url), 'utf8')
  const r = regles(src.replace(/\/\*[\s\S]*?\*\//g, '')).find((x) => x.sel === '.cal-coque #rp9-map')
  assert.ok(r, 'règle `.cal-coque #rp9-map` absente')
  assert.equal(declarations(r.corps)['background-color'], 'var(--cal-carte-fond)')
})

/* Défauts d'écran prouvés en direct (preuves T5, 05/12/2026) : règles de feuille figées. */
const feuille = (chemin) => readFileSync(new URL(`../../styles/${chemin}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const valeursFeuille = (src, selecteur) => Object.assign(
  {}, ...regles(src).filter((r) => r.sel === selecteur).map((r) => declarations(r.corps)),
)

test('ACAL1276 : à 820 px les grappes de droite de l’en-tête ne rétrécissent pas (le titre cède)', () => {
  const src = feuille('deploy/12-progression-mobile.css')
  const i = src.indexOf('@media (min-width: 769px) and (max-width: 900px)')
  assert.ok(i >= 0, 'palier tablette absent')
  const bloc = src.slice(i)
  const droite = regles(bloc.slice(bloc.indexOf('{') + 1)).find((r) => r.sel === '.header-right')
  assert.ok(droite, 'règle .header-right du palier tablette absente')
  assert.equal(declarations(droite.corps).flex, '0 0 auto')
})

test('ACAL1808 : au doigt, consignes sous la carte d’adresse et boutons du tracé au-dessus de la barre d’outils', () => {
  const src = feuille('calepinage/56-coque-responsive.css')
  const tel = src.slice(src.indexOf('@media (max-width: 639px)'))
  const vide = regles(tel).find((r) => r.sel === ".rp9-host.cal-coque[data-avance='0'] #rp9-etat-vide")
  assert.ok(vide && /top:\s*80px/.test(vide.corps), 'consigne #rp9-etat-vide sous la carte d’adresse')
  const adresse = regles(tel).find((r) => /#rp9-search$/.test(r.sel) && /sans-toit/.test(r.sel))
  assert.ok(adresse && declarations(adresse.corps)['flex-direction'] === 'row', 'carte d’adresse sur une rangée')
  const finir = regles(tel).find((r) => /has\(> #rp9-finish\)/.test(r.sel))
  assert.ok(finir && /var\(--cal-tiroir\)/.test(finir.corps), '« Terminer le tracé » au-dessus du tiroir et de la barre d’outils')
})

test('ACAL1819 : au téléphone « Comparer » / « Filtres » sont sur la rangée de la recherche (44 × 44)', () => {
  const src = feuille('calepinage/57-liste.css')
  const tel = src.slice(src.indexOf('@media (max-width: 639px)'))
  const outils = valeursFeuille(tel, '.cliste .cliste-outils')
  assert.equal(outils.position, 'absolute')
  assert.equal(outils.right, '0')
  assert.equal(valeursFeuille(tel, '.cliste .cliste-outils > button').width, '44px')
  assert.equal(valeursFeuille(tel, '.cliste .cliste-recherche').width, 'calc(100% - 100px)')
})

test('ACAL1825 : « Nouveau calepinage » de la liste = bouton doré v2 (46 px, rayon 13, texte bleu nuit, graisse 700, ombre dorée)', () => {
  const bureau = feuille('calepinage/57-liste.css').split('@media (max-width: 639px)')[0] // le téléphone (44 × 44) est ACAL1819
  const a = valeursFeuille(bureau, '.cliste .cliste-action')
  assert.equal(a.height, '46px')
  assert.equal(a['border-radius'], '13px')
  assert.equal(a['font-weight'], '700')
  assert.equal(a.background, 'var(--cal-action)')
  assert.equal(a.color, 'var(--cal-action-texte)')
  assert.equal(a['box-shadow'], 'var(--cal-action-ombre)')
})

// ACAL1725 — « Prêt à envoyer ? » à 1440 × 900 : aucune liste à défilement interne (les groupes Électrique et Résultats
// étaient coupés sous une liste de 561 px sur 1 249) et un détail de contrôle coupé à deux lignes, qui se déplie.
// Mutant : remettre `overflow-y: auto` sur `.cdoc-groupes` ou retirer le `line-clamp` ⇒ échec.
test('ACAL1725 : la liste des contrôles ne défile pas en interne et le détail est coupé à deux lignes', () => {
  const src = feuille('calepinage/55-etape-documents.css')
  const groupes = valeursFeuille(src, '.cdoc-groupes')
  assert.equal(groupes['overflow-y'], 'visible')
  assert.equal(groupes['min-height'], undefined)
  assert.equal(groupes.height, undefined)
  assert.equal(groupes['max-height'], undefined)
  assert.equal(valeursFeuille(src, '.cdoc-colonne:last-child')['overflow-y'], 'visible')
  assert.equal(valeursFeuille(src, '.cdoc-colonne > .cdoc-pret').flex, 'none')
  const ecran = valeursFeuille(src, '.cdoc-ecran')
  assert.equal(ecran['grid-template-rows'], 'none')
  assert.equal(ecran['min-height'], 'auto')
  const detail = valeursFeuille(src, '.cdoc-ligne-detail')
  assert.equal(detail['-webkit-line-clamp'], '2')
  assert.equal(detail.overflow, 'hidden')
  assert.equal(valeursFeuille(src, ".cdoc-ligne-detail[data-ouvert='oui']").overflow, 'visible')
})

/** Règles des feuilles données qui s'appliquent à une fenêtre `largeur` × `hauteur` (ordre de la cascade, blocs @media évalués). */
const reglesALaTaille = (chemins, largeur, hauteur) => regles(chemins.map(feuille).join('\n').replace(/@media([^{]+)\{([\s\S]*?)\n\}\n/g,
  (_, entete, corps) => (entete.split(',').some((alt) => [...alt.matchAll(/\(([\w-]+)\s*:\s*([\w.-]+)\)/g)].every(([, f, v]) => ({
    'min-width': largeur >= parseFloat(v), 'max-width': largeur <= parseFloat(v), 'min-height': hauteur >= parseFloat(v),
    'max-height': hauteur <= parseFloat(v), pointer: (v === 'coarse') === (largeur < 640), hover: (v === 'hover') === (largeur >= 640),
  })[f] ?? false)) ? `${corps}\n` : '\n')))

// Lot 67 (point 2) — « Prêt à envoyer ? » annonçait « 5 points à régler » et n'en montrait qu'une ligne, coupée : sous 960 px de
// haut (et avec un bandeau d'alerte) la liste RÉTRÉCISSAIT dans une carte bornée (`flex: 0 1 auto`, `overflow-y: auto`, carte
// `min-height: 0` ou `max-height`). La liste et sa carte ne rétrécissent plus et ne coupent rien, aux quatre largeurs ; dans le
// cadre de 1440 × 900 c'est la colonne qui défile. Mutant : rendre `flex: 0 1 auto; overflow-y: auto` à la liste du bloc dense ⇒ échec.
test('lot 67 : « Prêt à envoyer ? » montre tous ses points, la liste ne rétrécit ni ne se coupe, la colonne défile', () => {
  const feuilles = ['calepinage/55-etape-documents.css', 'calepinage/56-coque-responsive.css']
  for (const [largeur, hauteur] of [[1440, 900], [1280, 800], [1024, 768], [390, 844]]) {
    const toutes = reglesALaTaille(feuilles, largeur, hauteur)
    const vise = (classe) => toutes.filter((r) => r.sel.split(',').some((s) => new RegExp(`(^|[\\s>])\\${classe}$`).test(s.trim())))
    for (const classe of ['.cdoc-groupes', '.cdoc-pret']) {
      for (const r of vise(classe)) {
        const d = declarations(r.corps)
        const ou = `${largeur} px › ${r.sel.trim()}`
        assert.ok([undefined, 'none'].includes(d.flex) && [undefined, '0'].includes(d['flex-shrink']), `${ou} : rétrécit (${d.flex})`)
        assert.ok([undefined, 'visible'].includes(d['overflow-y']) && [undefined, 'visible'].includes(d.overflow), `${ou} : coupe`)
        assert.ok([undefined, 'none'].includes(d['max-height']) && d.height === undefined, `${ou} : hauteur bornée`)
      }
      assert.equal(Object.assign({}, ...vise(classe).map((r) => declarations(r.corps))).flex, 'none', `${largeur} px › ${classe}`)
    }
  }
  const colonne = Object.assign({}, ...reglesALaTaille(feuilles, 1440, 900)
    .filter((r) => r.sel.trim() === '.cdoc-ecran > .cdoc-colonne:first-child').map((r) => declarations(r.corps)))
  assert.equal(colonne['overflow-y'], 'auto', 'à 1440 × 900 la colonne des contrôles défile')
})

// ACAL1725 (lot 50, rejeu 17, dossier 2291) — à 1440 × 900 la colonne des contrôles faisait 928 px dans un cadre de 796 px
// (`.cal-coque-plein`, seul à défiler) : le cadre coupait « Ombrage proche chiffré » au milieu du bouton. Cause : l'écran
// ne se compactait pas à cette hauteur (carte à 22/20 px de marge, lignes à régler à 52 px mini, pied à 14 px). Les
// règles de densité d'une fenêtre ≤ 960 px de haut sont figées ici ; la mesure (cadre = contenu) se prend à l'écran.
// Mutant : retirer le bloc ou rendre sa hauteur mini aux lignes à régler ⇒ échec.
test('ACAL1725 (lot 50) : sous 960 px de haut, la carte des contrôles se compacte pour tenir dans le cadre sans défiler', () => {
  const dense = blocMedia(feuille('calepinage/56-coque-responsive.css'), '@media (min-width: 1301px) and (max-height: 960px)')
  const decl = (sel) => declarations(dense.find((r) => r.sel === sel)?.corps ?? '')
  assert.equal(decl('.cdoc-ecran .cdoc-pret').gap, '8px')
  assert.equal(decl('.cdoc-ecran .cdoc-pret').padding, '16px 20px 14px')
  assert.equal(decl('.cdoc-ecran .cdoc-groupes').gap, '4px')
  const aRegler = dense.find((r) => r.sel.includes("[data-etat='a_regler']"))
  assert.ok(aRegler, 'règle des lignes à régler')
  assert.equal(declarations(aRegler.corps)['min-height'], '0')
  assert.equal(decl('.cdoc-ecran .cdoc-pied')['padding-top'], '8px')
  // Rejeu 19 : « Tout voir » et les plis des groupes sans point se resserrent, sans rien couper de plus
  assert.equal(decl('.cdoc-ecran .cdoc-ligne-plus')['min-height'], '0')
  assert.equal(decl('.cdoc-ecran .cdoc-ligne-texte').gap, '0')
  assert.equal(decl('.cdoc-ecran .cdoc-groupe-replie > summary')['min-height'], '30px')
  // Rejeu 20 : le pied collé ne descend jamais plus bas que la marge basse de la carte (14 px)
  const pied = decl('.cdoc-ecran .cdoc-pret > .cdoc-pied')
  assert.equal(pied['margin-bottom'], '-14px')
  assert.equal(pied['padding-bottom'], '14px')
  assert.equal(pied['row-gap'], '4px')
  assert.equal(decl('.cdoc-ecran .cdoc-devis').gap, '0')
  // Rejeu 20 (ACAL1725) : détail lu en entier (ni coupure ni « Tout voir »), colonne de gauche élargie, devis à droite du texte du pied, colonne de droite à la hauteur du cadre
  assert.equal(decl('.cdoc-ecran .cdoc-ligne-detail')['-webkit-line-clamp'], 'unset')
  assert.equal(decl('.cdoc-ecran .cdoc-ligne-detail').overflow, 'visible')
  assert.equal(decl('.cdoc-ecran .cdoc-ligne-plus').display, 'none')
  assert.equal(decl('.cdoc-ecran')['grid-template-columns'], 'minmax(0, 700px) minmax(0, 1fr)')
  assert.equal(pied['flex-wrap'], 'nowrap')
  assert.equal(decl('.cdoc-ecran > .cdoc-colonne:last-child')['align-self'], 'stretch')
  assert.equal(decl('.cdoc-ecran > .cdoc-colonne:last-child').height, 'auto')
  // aucune hauteur fixe ni défilement ajouté : le cadre reste le contenu
  for (const r of dense) {
    const d = declarations(r.corps)
    assert.ok([undefined, 'auto'].includes(d.height), r.sel) // `auto` : rend la colonne de droite à la hauteur de la rangée (jamais un nombre de px)
    assert.equal(d['max-height'], undefined, r.sel)
    // Lot 67 : seule la COLONNE des contrôles défile (jamais la liste dans sa carte, test « lot 67 » ci-dessus).
    assert.ok([undefined, ...(r.sel === '.cdoc-ecran > .cdoc-colonne:first-child' ? ['auto'] : [])].includes(d['overflow-y']), r.sel)
  }
})

// Lot 54 (calepinage 1980) — à 1440 × 900 un refus LONG du devis (409 « onduleur », texte du serveur) est dans le pied de la carte,
// zone fixe (`flex: none`) : la liste `.cdoc-groupes` (`min-height: 0`) prenait le reste, 688 px sans bandeau, 620 avec, moins le
// bouton (52) et l'encadré (46 + 20 px par ligne) — vingt-six lignes la laissaient à ~70 px, une rangée et demie. Le refus replié
// tient en deux lignes ; déplié il défile dans sa hauteur bornée ; la liste garde au moins trois rangées entières (46 px :
// `.cdoc-ligne { min-height }`, 55-etape-documents.css). Prouve les règles et le calcul, pas les pixels (mesure à l'écran).
// Mutant : retirer la borne du refus déplié ou la hauteur mini de la liste ⇒ échec.
test('lot 54 (1980) : à 900 px un refus long reste borné et la liste « Prêt à envoyer ? » garde trois rangées entières', () => {
  const docs = feuille('calepinage/55-etape-documents.css')
  const rangee = px(valeursFeuille(docs, '.cdoc-ligne')['min-height'])
  const replie = valeursFeuille(docs, '.cdoc-refus-detail')
  assert.deepEqual([replie['-webkit-line-clamp'], replie['line-clamp'], replie.overflow], ['3', '3', 'hidden'])
  const deplie = valeursFeuille(docs, ".cdoc-refus-detail[data-ouvert='oui']")
  assert.deepEqual([deplie['line-clamp'], deplie['overflow-y']], ['unset', 'auto'])
  const dense = blocMedia(feuille('calepinage/56-coque-responsive.css'), '@media (min-width: 1301px) and (max-height: 960px)')
  const d = (sel) => Object.assign({}, ...dense.filter((r) => r.sel === sel).map((r) => declarations(r.corps)))
  const mini = 22 + 3 * rangee // lot 67 : trois rangées entières visibles dans la colonne au-dessus du pied collé (22 px de titre)
  assert.ok(mini >= 3 * rangee, `liste ${mini} px < trois rangées de ${rangee} px`)
  // Zone fixe au pire, refus DÉPLIÉ : en-tête (titre 30 + 3 + sous-titre ≈ 53), filet + marge du pied, bouton doré (52), encadré
  // (filet 2 + p-3 24 + libellé 16 + mt-1 4 + texte borné + « Réduire » + « Réessayer » 8 + 44). Constantes Tailwind nommées.
  const carte = d('.cdoc-ecran .cdoc-pret')
  const marges = carte.padding.split(' ').map(px)
  const encadre = 2 + 24 + 16 + 4 + px(deplie['max-height']) + px(valeursFeuille(docs, '.cdoc-refus-plus')['min-height']) + 8 + 44
  const fixe = marges[0] + marges[2] + 2 * px(carte.gap) + 53 + 1 + px(d('.cdoc-ecran .cdoc-pied')['padding-top']) + 52 + encadre
  for (const cadre of [900 - 104, 900 - 104 - 68]) assert.ok(cadre - fixe >= mini, `cadre ${cadre} : liste ${cadre - fixe} px`)
  // Avant : un encadré de vingt-six lignes non borné ne laissait pas deux rangées (la cause).
  assert.ok(900 - 104 - (fixe - encadre) - (2 + 24 + 16 + 4 + 26 * px(replie['line-height'])) < 2 * rangee)
})

// Lot 69 (devis-bloque, point 2) — après un 409 le texte du pied était serré dans une colonne étroite (`nowrap`, texte à
// `min-width: 0` à côté d'un devis de 60 %), l'encadré rouge débordait et « Le devis portera » passait sous le pied collé.
// Les DERNIERS blocs de la feuille 56 (ils l'emportent) : pied refusé non collé, puis, sous 960 px de haut, texte et devis
// chacun sur une rangée entière. Mutant : retirer un bloc ou rendre `nowrap` ⇒ échec.
test('lot 69 : un pied de devis refusé ne se serre plus et ne recouvre plus « Le devis portera »', () => {
  const src = feuille('calepinage/56-coque-responsive.css')
  const dernierBloc = (entete) => {
    const debut = src.lastIndexOf(entete)
    assert.ok(debut >= 0, `bloc ${entete} absent`)
    return regles(src.slice(debut, src.indexOf('\n}\n', debut)))
  }
  const refuse = ".cdoc-pied:has(.cdoc-refus-detail, [data-testid='cal-devis-bloquants'], [data-testid='cal-devis-bloque-avant'])"
  const vise = (bloc, sel) => Object.assign({}, ...bloc.filter((r) => r.sel === sel).map((r) => declarations(r.corps)))
  const colle = vise(dernierBloc('@media (min-width: 901px)'), `.cdoc-pret > ${refuse}`)
  assert.equal(colle.position, 'static')
  assert.equal(colle['margin-bottom'], '0')
  const dense = dernierBloc('@media (min-width: 1301px) and (max-height: 960px)')
  assert.equal(vise(dense, `.cdoc-ecran .cdoc-pret > ${refuse}`)['flex-wrap'], 'wrap')
  const texte = vise(dense, `.cdoc-ecran .cdoc-pret > ${refuse} > .cdoc-pied-texte`)
  assert.equal(texte.flex, '1 1 100%')
  const devis = vise(dense, `.cdoc-ecran .cdoc-pret > ${refuse} > .cdoc-devis`)
  assert.equal(devis.flex, '1 1 100%')
  assert.equal(devis['max-width'], '100%')
  const encadre = valeursFeuille(feuille('calepinage/55-etape-documents.css'),
    ".cdoc-devis [data-testid='cal-devis-bloquants'], .cdoc-devis [data-testid='cal-devis-bloque-avant']")
  assert.equal(encadre['overflow-wrap'], 'anywhere')
  assert.equal(encadre['min-width'], '0')
})

/** Règles d'un bloc @media (de son ouverture à sa fermeture en colonne 0). */
const blocMedia = (src, entete) => {
  const debut = src.indexOf(entete)
  assert.ok(debut >= 0, `bloc ${entete} absent`)
  return regles(src.slice(debut, src.indexOf('\n}\n', debut)))
}
const px = (v) => Number(/^(\d+)px$/.exec(v)?.[1])

test('bureau : « Terminer le tracé » désactivé se tait aussi en Expert, et la rangée passe au-dessus de la pastille d’état', () => {
  const toit = regles(feuille('calepinage/51-etape-toit.css'))
  const fantome = toit.find((r) => /#rp9-finish:disabled$/.test(r.sel))
  assert.ok(fantome, 'règle du bouton désactivé')
  assert.doesNotMatch(fantome.sel, /data-avance/, 'aucune restriction au mode Guidé')
  assert.equal(declarations(fantome.corps).display, 'none')
  const rangee = toit.find((r) => /has\(> #rp9-finish\)$/.test(r.sel))
  const pastille = regles(feuille('calepinage/50-coque-atelier.css')).find((r) => /^\.cal-coque \.cal-coque-statut$/.test(r.sel))
  // bas de la rangée > haut de la pastille (88 + 40) : la bande n'est plus partagée.
  assert.ok(px(declarations(rangee.corps).bottom) >= px(declarations(pastille.corps).bottom) + 40)
})

/* Lot 52 (rejeu 21, 1 440 × 900, Guidé, tracé en cours) — la pastille « Double-cliquez… » mordait sur « Annuler le dernier
   point ». Les deux n'ont pas le même repère : la rangée vit dans `.rp9-map-wrap`, posée `fixed; inset: 0` (bas = bas de la
   fenêtre), la pastille dans la scène (bas = bas de la fenêtre − 16 px de marge de la coque). Rectangles calculés en px depuis
   le bas de la fenêtre, de 1 150 px (en dessous, la rangée monte à 164 px) à 1 600 px ; pastille de deux lignes (42 px) ou de
   trois (63 px, jeu de réglages), 320 px au plus ; rangée de 139 + 8 + 181 px sur 44 px (rejeu). */
test('Lot 52 : bureau, tracé en cours, la pastille d’état reste à 8 px au moins de « Terminer » / « Annuler le dernier point »', () => {
  const toit = regles(feuille('calepinage/51-etape-toit.css'))
  const coque = feuille('calepinage/56-coque-responsive.css')
  const hote = (entete) => declarations(blocMedia(coque, entete).find((r) => /^\.rp9-host\.cal-coque:not/.test(r.sel)).corps)
  const [bureau, tablette] = [hote('@media (min-width: 640px) {'), hote('@media (min-width: 640px) and (max-width: 1279px) {')]
  const base = declarations(regles(feuille('calepinage/50-coque-atelier.css')).find((r) => /^\.cal-coque \.cal-coque-statut$/.test(r.sel)).corps)
  const enTrace = regles(coque).find((r) => /^\.cal-coque\[data-avance='0'\].*#rp9-undo-point:not\(\[hidden\]\).*\.cal-coque-statut$/.test(r.sel))
  const basPastille = enTrace ? enPxA(declarations(enTrace.corps).bottom, 0, {}) : px(base.bottom)
  const basRangee = px(declarations(toit.find((r) => /has\(> #rp9-finish\)$/.test(r.sel)).corps).bottom)
  const [RANGEE_L, RANGEE_H, MARGE] = [139 + 8 + 181, 44, px(bureau.padding)]
  const ecart = (a, b) => Math.max(b[0] - a[1], a[0] - b[1]) // > 0 : disjoints de cet écart
  for (const W of [1150, 1180, 1279, 1280, 1366, 1440, 1523, 1600]) {
    const vars = W < 1280 ? tablette : bureau
    const [g, d] = [px(vars['--cal-libre-gauche']), px(vars['--cal-libre-droite'])]
    const centre = (g + W - d) / 2
    const rangee = { x: [centre - RANGEE_L / 2, centre + RANGEE_L / 2], y: [basRangee, basRangee + RANGEE_H] }
    const largeur = Math.min(320, (W - g - d) / 2) // max-width: min(20rem, 50 %) de la scène
    for (const haut of [42, 63]) {
      const pastille = { x: [W - d - 16 - largeur, W - d - 16], y: [MARGE + basPastille, MARGE + basPastille + haut] }
      assert.ok(Math.max(ecart(rangee.x, pastille.x), ecart(rangee.y, pastille.y)) >= 8,
        `${W} px, pastille de ${haut} px : x ${pastille.x} / ${rangee.x}, y ${pastille.y} / ${rangee.y}`)
    }
  }
})

test('ACAL1272 : tablette étroite, « Terminer le tracé » est au-dessus du repère Soleil (bande non partagée)', () => {
  const tab = blocMedia(feuille('calepinage/56-coque-responsive.css'), '@media (min-width: 640px) and (max-width: 1023px)')
  const soleil = tab.find((r) => /\.cal-toit-soleil$/.test(r.sel))
  const finir = tab.find((r) => /has\(> #rp9-finish\)/.test(r.sel))
  assert.ok(soleil && finir, 'règles Soleil et Terminer du palier tablette')
  // bas du repère = 28 + 56 + 12 ; hauteur du repère = 56 (51-etape-toit.css) ; écart 12 : le bandeau commence au-dessus.
  const basSoleil = 28 + 56 + 12
  assert.equal(declarations(soleil.corps).bottom, 'calc(28px + 56px + 12px)')
  assert.equal(declarations(finir.corps).bottom, `calc(28px + 56px + 12px + 56px + 12px)`)
  assert.equal(basSoleil + 56 + 12, 164)
  const toit = feuille('calepinage/51-etape-toit.css')
  const reperes = regles(toit).find((r) => /cal-coque-sur-carte \.cal-toit-soleil$/.test(r.sel))
  assert.equal(declarations(reperes.corps).height, '56px')
})

/* R41-3 (rejeu du lot 41, tablette 1 180 × 820, étape Toit) — la carte « Soleil · 21 juin · 12 h » était posée à 50 % + 228 px
   du calque « sur la carte » (zone libre + 16 px de chaque côté). Le panneau d'étape mesure 344 px comme sur la maquette
   Tablette (right 16, width 344 : bord gauche à 820) ; c'est la règle du BUREAU, gardée telle quelle à la tablette, qui la
   coupait : calque de 736 px (84 → 820), 368 + 228 + 185 = 781 > 720 (16 px avant le panneau). Largeurs mesurées au
   rejeu : barre d'outils 431 px, carte Soleil 185 px. La maquette Tablette (étape Panneaux) range la rangée du bas depuis la
   gauche de la zone, 12 px d'écart ; elle ne dessine pas l'étape Toit à 1 180 : la rangée glisse vers la gauche juste
   assez pour tenir, et reste telle quelle à 1 440 (maquette Main). */
const enPxA = (v, cent, vars) => Number(Function(`return (${v
  .replace(/var\((--[\w-]+)\)/g, (_, n) => String(px(vars[n])))
  .replace(/(\d+(?:\.\d+)?)%/g, (_, n) => String((Number(n) * cent) / 100))
  .replace(/\bmin\(/g, 'Math.min(').replace(/\bmax\(/g, 'Math.max(').replace(/\bcalc\(/g, '(').replace(/px/g, '')})`)())

test('R41-3 : étape Toit, de 1 112 px au bureau, la carte Soleil tient entre la barre d’outils et le panneau (1 440 inchangé)', () => {
  const toit = regles(feuille('calepinage/51-etape-toit.css'))
  const soleil = declarations(toit.find((r) => /cal-coque-sur-carte \.cal-toit-soleil$/.test(r.sel)).corps)
  const barre = toit.find((r) => /has\(> \.cal-toit-soleil\)\) \.cal-barre-outils-carte$/.test(r.sel) && declarations(r.corps).left)
  const vars = declarations(toit.find((r) => r.sel === '.cal-coque .cal-coque-sur-carte' && /--cal-toit-soleil-l/.test(r.corps))?.corps ?? '')
  assert.ok(barre, 'règle de la barre d’outils de l’étape Toit (rangée avec la carte Soleil)')
  const [BARRE, SOLEIL] = [431, 185]
  assert.ok(px(vars['--cal-toit-soleil-l']) >= SOLEIL)
  assert.equal(soleil['max-width'], 'var(--cal-toit-soleil-l)') // la borne vaut pour la carte réelle
  // calque = largeur − zone gauche − zone droite + 32 (tablette : 100 / 376 ; bureau : 108 / 416)
  for (const [ecran, calque] of [[1150, 1150 - 444], [1180, 1180 - 444], [1280, 1280 - 492], [1440, 1440 - 492]]) {
    const centre = enPxA(declarations(barre.corps).left, calque, vars)
    const gaucheSoleil = enPxA(soleil.left, calque, vars)
    assert.ok(centre - BARRE / 2 >= 16, `${ecran} : barre sous le rail (${centre - BARRE / 2})`)
    assert.ok(gaucheSoleil >= centre + BARRE / 2 + 8, `${ecran} : Soleil sur la barre (${gaucheSoleil})`)
    assert.ok(gaucheSoleil + px(vars['--cal-toit-soleil-l']) <= calque - 16, `${ecran} : Soleil sous le panneau (${gaucheSoleil + SOLEIL} > ${calque - 16})`)
    if (ecran === 1440) assert.deepEqual([centre, gaucheSoleil], [calque / 2, calque / 2 + 228]) // maquette Main : inchangé
  }
  // sous 1 112 px la rangée ne tient plus (16 + 431 + 12 + 192 + 16) : comme à 820, la carte monte au-dessus de la barre,
  // la barre se recentre, « Terminer le tracé » monte d'un cran ; 1 180 et 1 440 hors de ce palier (ACAL1835).
  const etroit = blocMedia(feuille('calepinage/56-coque-responsive.css'), '@media (min-width: 1024px) and (max-width: 1111px)')
  const dans = (re) => declarations(etroit.find((r) => re.test(r.sel))?.corps ?? '')
  assert.deepEqual([dans(/\.cal-toit-soleil$/).left, dans(/\.cal-toit-soleil$/).bottom], ['16px', 'calc(28px + 56px + 12px)'])
  assert.equal(dans(/\.cal-barre-outils-carte$/).left, '50%')
  assert.equal(dans(/has\(> #rp9-finish\)$/).bottom, 'calc(28px + 56px + 12px + 56px + 12px)')
})

/** Valeur CSS « bottom » en px : nombres, px, + et var(--cal-tiroir) (280 px au téléphone). */
const enPx = (v) => Number(Function(`return (${v.replace(/^calc/, '').replace(/var\(--cal-tiroir\)/g, '280').replace(/px/g, '')})`)())

test('ACAL1272 : tablette et téléphone, la pastille d’état ne recouvre aucune part de « Terminer le tracé » / « Annuler le dernier point »', () => {
  const HAUT_BOUTON = 44 // .rp9-btn : cible de 44 px (rejeu : 139 × 44 et 181 × 44)
  const toutes = feuille('calepinage/56-coque-responsive.css')
  const bandes = (entete, selStatut) => {
    const bloc = blocMedia(toutes, entete)
    const rangee = bloc.filter((r) => /has\(> #rp9-finish\)$/.test(r.sel) && declarations(r.corps).bottom).pop()
    const statut = bloc.filter((r) => selStatut.test(r.sel) && declarations(r.corps).bottom && declarations(r.corps).bottom !== 'auto').pop()
    assert.ok(rangee && statut, `rangée et pastille de ${entete}`)
    const b = enPx(declarations(rangee.corps).bottom)
    const s = enPx(declarations(statut.corps).bottom)
    return { rangee: [b, b + HAUT_BOUTON], statut: [s, s + 1] } // la pastille occupe au moins sa ligne : [bas, bas + 1[
  }
  const disjointes = (a, b) => a[1] <= b[0] || b[1] <= a[0]
  const tab = bandes('@media (min-width: 640px) and (max-width: 1023px)', /cal-coque-statut$/)
  assert.ok(disjointes(tab.rangee, tab.statut), `tablette : rangée ${tab.rangee} / pastille ${tab.statut} se chevauchent`)
  // la pastille est au-dessus de la rangée entière (pas dedans, pas dessous : une seule bande de haut sur la carte).
  assert.ok(tab.statut[0] >= tab.rangee[1], 'tablette : la pastille commence au-dessus du haut des boutons')
  const tel = bandes('@media (max-width: 639px)', /data-expert='0'\]\[data-cadre='carte'\]|data-cadre='carte'\]:not\(\[data-presentation='1'\]\) \.cal-coque-statut$/)
  assert.ok(disjointes(tel.rangee, tel.statut), `téléphone : rangée ${tel.rangee} / pastille ${tel.statut} se chevauchent`)
})

test('ACAL2088 : Expert 640-1023 px, le panneau passe sous le centre (champ d’adresse non écrasé) et la bulle de consigne quitte le dessus des rangées', () => {
  const tab = blocMedia(feuille('calepinage/56-coque-responsive.css'), '@media (min-width: 640px) and (max-width: 1023px)')
  const regle = (re) => tab.filter((r) => re.test(r.sel)).map((r) => declarations(r.corps))
  const corps = regle(/data-expert='1'\]\s+\.cal-coque-corps$/)
  assert.ok(corps.some((d) => d['flex-wrap'] === 'wrap'), 'le corps de l’Expert passe à la ligne : le panneau ne vole plus 344 px au centre')
  const panneau = regle(/data-expert='1'\]\s+\.cal-panneau-etape$/)
  assert.ok(panneau.some((d) => d.width === 'auto' && /^1 1 100%$/.test(d.flex)), 'le panneau prend toute la largeur sous le centre')
  const bulle = regle(/data-expert='1'\].*\.cal-toit-bulle$/)
  assert.ok(bulle.some((d) => d.position === 'static'), 'la bulle n’est plus posée en absolu sur les rangées du constructeur')
})

/* ACAL2088 (suite au rejeu) — à 700/768/1 000 px en Expert, le centre wrappé ne gardait que ≈ 187 px de carte
   (pile de zoom coupée) et la pastille d'état, placée pour le Guidé, tombait sur la bulle et sur le zoom +.
   Règle qui tient : la carte garde au moins 360 px (la scène grandit), la pastille passe dans le flux sous
   les rangées ; l'étape Résultats (centre plein cadre) n'est pas visée. */
test('ACAL2088 (rejeu) : Expert 640-1023 px, carte d’au moins 360 px et pastille d’état dans le flux, hors Résultats', () => {
  const tab = blocMedia(feuille('calepinage/56-coque-responsive.css'), '@media (min-width: 640px) and (max-width: 1023px)')
  const regle = (re) => tab.filter((r) => re.test(r.sel))
  const horsResultats = (rs) => rs.length > 0 && rs.every((r) => /:not\(\[data-etape='resultats'\]\)/.test(r.sel))
  const scene = regle(/data-expert='1'\]\s+\.cal-coque-scene$/)
  assert.ok(horsResultats(scene), 'règle de la scène de l’Expert, hors Résultats')
  assert.ok(scene.some((r) => declarations(r.corps).flex === '1 0 auto'), 'la scène grandit au lieu d’écraser la carte')
  const carte = regle(/data-expert='1'\].*\.rp9-map-wrap:not\(\[data-plein-ecran='1'\]\)$/)
  assert.ok(horsResultats(carte), 'règle du cadre de carte de l’Expert, hors Résultats')
  assert.ok(carte.some((r) => parseFloat(declarations(r.corps)['min-height']) >= 360), 'le cadre de carte garde au moins 360 px')
  const map = regle(/data-expert='1'\].*\.rp9-map-wrap:not\(\[data-plein-ecran='1'\]\)\s+#rp9-map$/)
  assert.ok(map.some((r) => parseFloat(declarations(r.corps)['min-height']) >= 360), 'la carte elle-même garde au moins 360 px')
  const statut = regle(/data-expert='1'\].*\.cal-coque-scene\s*>\s*\.cal-coque-statut$/)
  assert.ok(horsResultats(statut), 'règle de la pastille d’état de l’Expert, hors Résultats')
  assert.ok(statut.some((r) => declarations(r.corps).position === 'static'), 'la pastille n’est plus posée en absolu sur la bulle ni sur le zoom')
})

test('ACAL2030 : Expert, les listes déroulantes du constructeur prennent le cadre du champ du Guidé (filet fort, surface, 44 px, rayon de champ)', () => {
  const guide = declarations(regles(feuille('calepinage/51-etape-toit.css')).find((r) => /(^|\s)\.cal-toit-saisie$/.test(r.sel)).corps)
  const liste = regles(feuille('roofbuilder.css'))
    .filter((r) => /data-expert='1'/.test(r.sel) && /\bselect\b/.test(r.sel) && !/:focus/.test(r.sel))
    .map((r) => declarations(r.corps))
  assert.ok(liste.length > 0, 'une règle Expert vise les select du constructeur')
  const d = Object.assign({}, ...liste)
  assert.ok(d.border.includes('var(--cal-filet-fort)'), d.border)
  assert.equal(d['background-color'] ?? d.background, 'var(--cal-surface)')
  assert.equal(d['min-height'], '44px')
  assert.equal(d['border-radius'], 'var(--cal-rayon-champ)') // 8 px : la valeur du texte de la tâche, jetons v2 (le Guidé garde ses 10 px)
  assert.ok(guide.border.includes('var(--cal-filet-fort)'), 'référence : le champ du Guidé')
})

test('ACAL1807 : téléphone, puce d’une rangée (phrase tronquée sur une ligne), pastille (à la ligne) et légende au-dessus du lecteur', () => {
  const tel = blocMedia(feuille('calepinage/56-coque-responsive.css'), '@media (max-width: 639px)')
  const phrase = tel.find((r) => /p\.cal-pan-puce-phrase$/.test(r.sel))
  assert.ok(phrase, 'règle de la phrase de la puce au téléphone')
  const d = declarations(phrase.corps)
  assert.equal(d['white-space'], 'nowrap')
  assert.equal(d.overflow, 'hidden')
  assert.equal(d['text-overflow'], 'ellipsis')
  const legende = tel.filter((r) => /cal-pan-legende$/.test(r.sel)).map((r) => declarations(r.corps)).filter((x) => px(x.bottom) > 0).pop()
  // lecteur : bas 12, hauteur 56 -> la légende commence au-dessus (écart ≥ 8) sans mordre sur lui.
  assert.ok(px(legende.bottom) >= 12 + 56 + 8, 'légende au-dessus du lecteur du soleil')
  assert.ok(px(legende.bottom) < 88, 'légende descendue sous l’ancien 88 px')
  const statut = tel.filter((r) => /cal-coque-statut$/.test(r.sel)).map((r) => declarations(r.corps))
  // « Imagerie satellite indisponible… » (390 px) : le texte passe à la ligne dans la largeur de la carte, il ne déborde plus.
  assert.ok(statut.some((s) => s['white-space'] === 'normal' && s['overflow-wrap'] === 'anywhere'), 'pastille à la ligne')
  assert.ok(!statut.some((s) => s['white-space'] === 'nowrap'), 'aucune pastille forcée sur une ligne')
  const texte = tel.find((r) => /cal-coque-statut #rp9-status$/.test(r.sel))
  assert.ok(texte && declarations(texte.corps)['min-width'] === '0', 'le texte peut se resserrer dans la pastille')
  assert.ok(statut.some((s) => s.top === '88px'), 'pastille sous la bande de chiffres')
})

// Lot 22 (ACAL1982) — téléphone COURT (390 × 664) : la carte ne mesure que ~390 px au-dessus du tiroir réduit ; la légende
// (196 × 86 px : titre de 44 px + dégradé + bornes) en prenait presque un quart. Sous 700 px de haut, le titre-bouton ne garde
// que sa hauteur de texte (la zone tactile de 44 px passe en ::after, comme la poignée du tiroir) et la légende se resserre :
// la bande basse (légende + lecteur) laisse le toit libre. La mesure du chevauchement se prend au navigateur (WebKit) : ce test
// garde la RÈGLE, pas la hauteur rendue.
test('ACAL1982 : téléphone court (hauteur ≤ 700 px), la légende se resserre et garde sa zone tactile de 44 px', () => {
  const court = blocMedia(feuille('calepinage/56-coque-responsive.css'), '@media (max-width: 639px) and (max-height: 700px)')
  const legende = court.find((r) => /cal-pan-legende$/.test(r.sel))
  assert.ok(legende, 'règle de la légende au téléphone court')
  assert.ok(legende.sel.includes("data-expert='0'"), 'Guidé seulement : Expert garde sa légende')
  const d = declarations(legende.corps)
  assert.ok(px(d.gap) <= 2, 'gap resserré')
  assert.equal(d['min-height'], '0')
  const titre = court.find((r) => /cal-pan-legende-titre$/.test(r.sel))
  assert.ok(titre, 'règle du titre-bouton')
  assert.ok(px(declarations(titre.corps)['min-height']) <= 20, 'le titre ne garde que sa hauteur de texte')
  const zone = court.find((r) => /cal-pan-legende-titre::after$/.test(r.sel))
  assert.ok(zone, 'la zone tactile passe en ::after')
  assert.equal(declarations(zone.corps).inset, '-12px 0', '20 + 2 × 12 = 44 px de cible')
  // la légende reste au-dessus du lecteur : sa position verticale n'est pas touchée par la règle courte.
  assert.equal(d.bottom, undefined)
})

// ACAL1982 (reste) — téléphone court (390 × 664) : la note d'état (« Imagerie satellite indisponible… ») ne passe plus sur 2 lignes
// à travers le toit : une seule ligne tronquée (le texte entier reste en infobulle). La mesure se prend au navigateur : ce test garde la RÈGLE.
test('ACAL1982 : téléphone court, la note d’état tient sur une ligne tronquée', () => {
  const court = blocMedia(feuille('calepinage/58-telephone.css'), '@media (max-width: 639px) and (max-height: 700px)')
  const pastille = court.find((r) => /cal-coque-statut$/.test(r.sel))
  assert.ok(pastille, 'règle de la pastille au téléphone court')
  assert.ok(pastille.sel.includes("data-expert='0'"), 'Guidé seulement')
  const p = declarations(pastille.corps)
  assert.equal(p['white-space'], 'nowrap')
  assert.equal(p.overflow, 'hidden')
  const texte = court.find((r) => /cal-coque-statut #rp9-status$/.test(r.sel))
  assert.ok(texte, 'règle du texte de la note')
  assert.equal(declarations(texte.corps)['text-overflow'], 'ellipsis')
  // Mesuré en Chromium : sans ces deux règles l'état se réduit à 24 px (« Im ») derrière le second texte de la pastille.
  assert.equal(declarations(texte.corps)['min-width'], '0')
  assert.equal(declarations(texte.corps).flex, '1 1 auto')
  const second = court.find((r) => /cal-coque-statut #rp9-jeu-reglages$/.test(r.sel))
  assert.ok(second, 'règle du second texte de la pastille')
  assert.equal(declarations(second.corps).flex, '0 10000 auto')
})

// ACAL1348 — téléphone (390 × 844) : « Enregistrer » est AU-DESSUS de « Générer le devis » (top strictement plus petit),
// pas seulement à sa gauche sur la même rangée. L'état d'enregistrement est sur la première rangée (Y-5), la cale de
// largeur entière vient après lui et le devis après la cale : il passe donc à la rangée suivante. La hauteur rendue se mesure au navigateur
// (`e2e/calepinage-mesures-ecran.spec.js`) : ce test garde la RÈGLE.
test('ACAL1348 : téléphone, l’état d’enregistrement est sur une rangée et « Générer le devis » passe dessous', () => {
  const tel = blocMedia(feuille('calepinage/56-coque-responsive.css'), '@media (max-width: 639px)')
  const enr = tel.filter((r) => /\.cal-barre-enregistrement$/.test(r.sel)).map((r) => declarations(r.corps)).pop()
  const devis = tel.filter((r) => /\.cal-barre-projet \.cal-bouton-devis$/.test(r.sel)).map((r) => declarations(r.corps)).pop()
  assert.ok(enr && devis, 'règles de la barre au téléphone')
  const cale = tel.filter((r) => /\.cal-barre-espace$/.test(r.sel)).map((r) => declarations(r.corps)).find((d) => d['flex-basis'])
  assert.ok(Number(enr.order) < Number(cale.order) && Number(cale.order) < Number(devis.order), 'la cale sépare les deux rangées')
})

// Lot 52 (rejeu 21, point 4 ; dossier 1980, 390 × 664, Expert, étape Toit, tiroir ouvert) — la barre des étapes était à y 632-696,
// 32 px sous la fenêtre (Guidé : 600-664). Somme : haut du corps 332 (bandeau + alertes, déduit : 632 − 300) + centre 300 + barre 64
// = 696. Les 300 px sont le `padding-bottom` du centre Expert (ACAL1815, tiroir déplié) : un rembourrage ne se comprime pas
// (`min-height: 0` n'y peut rien) ; le centre restait à 300 px dans un corps de 332 et poussait la barre dehors. La place pour défiler
// au-dessus du tiroir passe dans le contenu défilant (cale `::after`). Prouve la règle (centre comprimable, cale à la hauteur du
// tiroir), pas les pixels rendus (navigateur). Mutant : remettre le `padding-bottom` sur le centre Expert ⇒ échec.
test('lot 52 : téléphone, la barre des étapes reste dans la fenêtre en Expert, tiroir ouvert ou fermé, comme en Guidé', () => {
  const tel = blocMedia(feuille('calepinage/56-coque-responsive.css'), '@media (max-width: 639px)')
  const tiroirExpert = declarations(tel.filter((r) => r.sel === ".cal-coque[data-expert='1']").pop().corps)['--cal-tiroir']
  const enPx = (v) => (v === undefined ? 0 : px(v.replace('var(--cal-tiroir)', tiroirExpert)))
  const pour = (expert, deplie, fin) => Object.assign({}, ...tel.filter((r) => r.sel.endsWith(fin)
    && !r.sel.includes(`[data-expert='${expert ? 0 : 1}']`) && (deplie || !r.sel.includes("[data-deplie='1']"))).map((r) => declarations(r.corps)))
  const [HAUT, FENETRE, RAIL] = [332, 664, 64]
  const cas = [[false, false], [false, true], [true, false], [true, true]].map(([expert, deplie]) => ({
    expert, deplie, nom: `${expert ? 'Expert' : 'Guidé'}, tiroir ${deplie ? 'ouvert' : 'fermé'}`, centre: pour(expert, deplie, ' .cal-coque-centre'),
  }))
  // ce que `min-height: 0` ne retire pas : le rembourrage du centre
  const basBarre = ({ centre }) => HAUT + Math.max(FENETRE - HAUT - RAIL, enPx(centre['padding-top']) + enPx(centre['padding-bottom'])) + RAIL
  assert.deepEqual(cas.map((c) => `${c.nom} : ${basBarre(c)}`), cas.map((c) => `${c.nom} : ${FENETRE}`))
  for (const { expert, deplie, nom, centre } of cas) {
    assert.equal(centre['min-height'], '0', nom)
    const cale = pour(expert, deplie, ' .cal-coque-centre::after')
    assert.equal(enPx(cale.height), expert ? (deplie ? 300 : 96) : 0, `le contenu défile au-dessus du tiroir — ${nom}`)
  }
  assert.equal(pour(true, true, ' .cal-coque-centre')['overflow-y'], 'auto')
  assert.equal(pour(true, true, " .cal-panneau-etape[data-tiroir='1']:not([hidden])").bottom, 'var(--cal-rail-bas)', 'tiroir posé sur la barre')
})

test('ACAL1292 : la feuille « Avancé » se pose sous la barre ET le bandeau d’alertes, hors du contexte d’empilement du panneau', () => {
  const coque = regles(feuille('calepinage/50-coque-atelier.css')).find((r) => r.sel === ".cal-coque[data-feuille='1'] .cal-coque-avance:not([hidden])")
  assert.ok(declarations(coque.corps).top.startsWith('var(--cal-libre-haut,'), 'top = barre + alertes')
  const bureau = blocMedia(feuille('calepinage/56-coque-responsive.css'), '@media (min-width: 640px)')
  const panneau = bureau.find((r) => r.sel === ".cal-coque[data-feuille='1'] .cal-panneau-etape")
  assert.equal(declarations(panneau.corps)['z-index'], 'auto')
})

// Lot 20 — la carte d'accès solaire posée sur le plan (mode Expert) a un fond OPAQUE : les cotes du plan ne passent pas sous son texte.
test('lot 20 : la carte d’accès et le lecteur du soleil (Expert) ont un fond opaque, sans flou', () => {
  const regle = regles(feuille('calepinage/52-etape-panneaux.css')).find((r) => r.sel.includes("[data-expert='1']") && r.sel.includes('.cal-pan-legende'))
  assert.ok(regle, 'règle Expert de la carte d’accès')
  assert.ok(regle.sel.includes('.cal-pan-lecteur'), 'le lecteur du soleil suit la même règle')
  const d = declarations(regle.corps)
  assert.equal(d.background, 'var(--cal-surface)')
  assert.equal(d['backdrop-filter'], 'none')
})

// Lot 20 — la bulle « à revoir » de la barre Électrique et la pastille d'état (#rp9-status) s'empilent, ne se superposent pas.
test('lot 20 : la pastille d’état se relève au-dessus de la bulle de la barre Électrique', () => {
  const regle = regles(feuille('calepinage/56-coque-responsive.css')).find((r) => r.sel.includes("[data-etape='electrique']:has(.cel-barre-message)") && r.sel.endsWith('.cal-coque-statut'))
  assert.ok(regle, 'règle d’empilement de la pastille au-dessus de la bulle')
  assert.ok(declarations(regle.corps).bottom.startsWith('calc('), 'bas calculé au-dessus de la bulle')
})

// Lot 20 — onduleur hybride : la carte Batterie (absente de la maquette) est rangée APRÈS le Schéma ; les avances après elle.
test('lot 20 : ordre visuel Schéma < Batterie < Avancé dans l’étape Électrique', () => {
  const toutes = regles(feuille('calepinage/53-etape-electrique.css'))
  const ordre = (sel) => Number(declarations(toutes.find((r) => r.sel === sel).corps).order)
  assert.ok(ordre('.cel-batterie') > ordre('.cel-schema'), 'Batterie après Schéma')
  assert.ok(ordre('.cel-avances') > ordre('.cel-batterie'), 'Avancé après Batterie')
})

// ACAL1813 — cause reproduite (WebKit 390 × 664) : aucun toucher, aucune classe `maplibregl-show` ; le voile « Utilisez deux
// doigts… » est créé AVEC la carte alors que la feuille de MapLibre (lien ajouté au même instant) arrive ~4 s plus tard : sans
// elle, le voile est statique et opaque (opacité 1). L'atelier le cache lui-même tant qu'aucun geste ne l'a montré ; MapLibre garde
// la main sur l'apparition (`.maplibregl-show` n'est jamais redéfini ici).
test('ACAL1813 : le voile coopératif est invisible sans geste, même avant la feuille de MapLibre', () => {
  const cache = regles(css).find((r) => r.sel.split(',').some((s) => /\.rp9-host\b.*\.maplibregl-cooperative-gesture-screen:not\(\.maplibregl-show\)$/.test(s.trim())))
  assert.ok(cache, 'règle qui cache le voile hors geste')
  assert.equal(declarations(cache.corps).opacity, '0')
  assert.deepEqual(regles(css).filter((r) => /\.maplibregl-show(?![\w-)])/.test(r.sel)).map((r) => r.sel), [], 'apparition laissée à MapLibre')
})

// ACAL1813 — « borné à la carte » : le voile MapLibre (z-index 99999) vit dans le conteneur du canvas ; sans contexte d'empilement
// il passait par-dessus le tiroir et le bandeau. Le conteneur isolé l'enferme dans la carte (voile MapLibre réutilisé, aucun voile maison).
test('ACAL1813 : le conteneur du canvas coopératif est isolé, le voile reste sous le tiroir et le bandeau', () => {
  const isole = regles(css).find((r) => r.sel.split(',').some((s) => /^\.rp9-host #rp9-map \.maplibregl-canvas-container\.maplibregl-cooperative-gestures$/.test(s.trim())))
  assert.ok(isole, 'règle qui isole le conteneur du canvas coopératif')
  assert.equal(declarations(isole.corps).isolation, 'isolate')
  assert.deepEqual(regles(css).filter((r) => /maplibregl-cooperative-gesture-screen/.test(r.sel) && /z-index/.test(r.corps)).map((r) => r.sel), [], 'aucun z-index maison sur le voile')
})

// ACAL1982 — 390 × 664, Guidé (mesures WebKit R97) : la pastille « Imagerie satellite indisponible » (y 208-251, 366 px de large)
// couvrait le « + » de la pile de zoom (x 332-378, posée au même top: 88px) ; pendant le chargement elle couvrait aussi la consigne
// « 1 · Localisez le toit… » (#rp9-etat-vide, top: 80px) ; la légende du soleil (196 px, titre sur deux lignes) mordait sur le toit.
test('ACAL1982 : au téléphone, la pastille d’état laisse la pile de zoom et la consigne libres ; la légende tient en une ligne de titre', () => {
  const src = feuille('calepinage/56-coque-responsive.css')
  const tel = blocMedia(src, '@media (max-width: 639px)')
  const SEL = ".cal-coque.cal-coque[data-expert='0'][data-cadre='carte']:not([data-presentation='1'])"
  const statut = tel.find((r) => r.sel === `${SEL} .cal-coque-statut` && declarations(r.corps).top === '88px')
  assert.equal(declarations(statut.corps)['max-width'], 'calc(100% - 80px)', '12 px + pile de 46 px + 8 px + 12 px réservés à droite')
  const consigne = tel.find((r) => r.sel === `${SEL}:has(#rp9-etat-vide:not([hidden])) .cal-coque-statut`)
  assert.ok(consigne, 'pastille déplacée tant que la consigne du tracé est affichée')
  assert.equal(declarations(consigne.corps).top, '164px', 'sous la consigne (top 80 px, trois lignes)')
  const court = blocMedia(src, '@media (max-width: 639px) and (max-height: 700px)')
  const legende = court.find((r) => r.sel === ".cal-coque[data-expert='0'] .cal-carte-soleil .cal-pan-legende")
  assert.equal(declarations(legende.corps).width, 'calc(100% - 80px)', 'titre sur une ligne, la boussole (à droite) reste libre')
})

// ACAL1907 — rien de la carte ne dépasse ni ne se cache (1440 × 900). Règles figées ; la mesure (pile à y, barre sombre) se prend au navigateur.
test('ACAL1907 : la pile de zoom suit le bandeau (--cal-libre-haut inclut --cal-alertes-h) et le panneau plein masque la carte', () => {
  const bureau = blocMedia(feuille('calepinage/56-coque-responsive.css'), '@media (min-width: 640px)')
  const hote = bureau.find((r) => r.sel === '.rp9-host.cal-coque:not([data-presentation=\'1\'])')
  assert.ok(/var\(--cal-alertes-h/.test(declarations(hote.corps)['--cal-libre-haut']), 'libre-haut ajoute la bande d’alertes')
  const pile = bureau.find((r) => r.sel === ".cal-coque[data-avance='0'] .maplibregl-ctrl-top-right")
  assert.equal(declarations(pile.corps).top, 'var(--cal-libre-haut)', 'pile de zoom sous le bandeau')
  const plein = bureau.find((r) => r.sel === ".cal-coque[data-expert='1'][data-etape='resultats'] .cal-coque-centre" && /visibility/.test(r.corps))
  assert.equal(declarations(plein.corps).visibility, 'hidden', 'carte cachée sous le panneau plein')
})

test('ACAL1907 : « Localiser » mesure 44 px et ne s’étire pas à la hauteur de la carte d’adresse', () => {
  const base = valeursFeuille(feuille('calepinage/50-coque-atelier.css'), ".cal-coque #rp9-search > button[type='submit']")
  assert.equal(base.height, '44px')
  assert.equal(base.flex, 'none')
  const r = regles(feuille('calepinage/56-coque-responsive.css')).find((x) => /#rp9-search > button\[type='submit'\]$/.test(x.sel))
  assert.equal(declarations(r.corps)['align-self'], 'center')
})

/* ACAL1986 — la barre de progression du panneau d'étape : l'or (`--cal-action`) marque l'étape COURANTE seule ; les étapes
   faites sont d'un neutre SOUTENU, les à-venir plus clairs, en clair comme en sombre. Les VALEURS des jetons sont lues
   (un nom de jeton ne dit rien de sa couleur). Mutants : `--cal-progression-faite` = l'or ; = la valeur d'« à venir ». */
const composantes = (v) => {
  const n = String(v).replace(/rgba?\(|\)/g, '').replace(/[,/]/g, ' ').trim().split(/\s+/).map(Number)
  return { r: n[0], g: n[1], b: n[2], a: n.length > 3 ? n[3] : 1 }
}
const luminance = ({ r, g, b }) => 0.2126 * r + 0.7152 * g + 0.0722 * b
const neutre = ({ r, g, b }) => Math.max(r, g, b) - Math.min(r, g, b) < 16
test('ACAL1986 : « fait » = neutre soutenu, « à venir » plus clair, jamais l’or ; clair et sombre', () => {
  const clair = blocDe(RACINES)
  const sombre = blocDe(RACINES.map((r) => `.dark ${r}`))
  const [fC, avC, orC] = [clair['--cal-progression-faite'], clair['--cal-progression-a-venir'], clair['--cal-action']].map(composantes)
  assert.ok(neutre(fC), `fait (clair) doit être un neutre : ${JSON.stringify(fC)}`)
  assert.notDeepEqual(fC, orC, 'fait (clair) ≠ l’or')
  assert.ok(luminance(fC) < luminance(avC), 'clair : le fait est plus soutenu (plus sombre) que l’à-venir')
  const [fS, avS] = [sombre['--cal-progression-faite'], sombre['--cal-progression-a-venir']].map(composantes)
  assert.ok(neutre(fS), `fait (sombre) doit être un blanc translucide neutre : ${JSON.stringify(fS)}`)
  assert.ok(fS.a > avS.a, 'sombre : le fait est plus opaque que l’à-venir')
  assert.ok(fS.a < 1 && !(fS.r === 226 && fS.g === 181), 'sombre : pas l’or')
  // Les règles de la barre : l'actif porte l'or, le fait le jeton « fait », les autres « à venir ».
  const sheet = regles(feuille('calepinage/50-coque-atelier.css'))
  const bg = (sel) => valeursFeuille(sheet.map((r) => `${r.sel}{${r.corps}}`).join('\n'), sel).background
  assert.equal(bg('.cal-coque .cal-progression-etapes > span'), 'var(--cal-progression-a-venir)')
  assert.equal(bg(".cal-coque .cal-progression-etapes > span[data-etat='fait']"), 'var(--cal-progression-faite)')
  assert.equal(bg(".cal-coque .cal-progression-etapes > span[data-etat='actif']"), 'var(--cal-action)')
})

/* ACAL1804 — « sombre rgba(12,19,53,.82) » : le fond des pièces posées sur la carte (`--cal-flottante-dense`) vaut
   blanc 90 % en clair, bleu nuit 82 % en sombre ; et les quatre familles de pièces (carte flottante, pile de zoom,
   barre d'outils Toit, pilule/pastille Panneaux et Électrique) le lisent. Mutant : le jeton sombre = blanc 90 %. */
test('ACAL1804 : --cal-flottante-dense = blanc 90 % en clair, bleu nuit 82 % en sombre ; les pièces de la carte le lisent', () => {
  assert.equal(normaliser(blocDe(RACINES)['--cal-flottante-dense']), normaliser('rgba(255,255,255,0.9)'))
  assert.equal(normaliser(blocDe(RACINES.map((r) => `.dark ${r}`))['--cal-flottante-dense']), normaliser('rgba(12,19,53,0.82)'))
  const lit = (f, sel) => valeursFeuille(feuille(`calepinage/${f}`), sel).background
  assert.equal(lit('50-coque-atelier.css', '.cal-coque .cal-carte-flottante'), 'var(--cal-flottante-dense)')
  assert.equal(lit('50-coque-atelier.css', '.cal-coque .maplibregl-ctrl-top-right .maplibregl-ctrl-group'), 'var(--cal-flottante-dense)')
})

/* ACAL1801 — « sur Résultats et Documents le fond est --cal-papier et les pièces sont opaques » : le bandeau et le rail
   ne deviennent translucides (`--cal-flottante`) QUE sous `data-cadre='carte'` ; les cadres pleins (Résultats, Documents)
   gardent le fond opaque de base. (Que Documents soit en cadre plein : Rail.test.jsx, ACAL1801.) Mutant : dégater la règle. */
test('ACAL1801 : le fond translucide (--cal-flottante) du bandeau et du rail est réservé au cadre « carte » ; la coque pose le papier', () => {
  const hors = []
  for (const f of ['50-coque-atelier.css', '56-coque-responsive.css']) {
    for (const { sel, corps } of regles(feuille(`calepinage/${f}`))) {
      if (declarations(corps).background !== 'var(--cal-flottante)') continue
      if (!sel.split(',').every((s) => s.includes("[data-cadre='carte']"))) hors.push(`${f} › ${sel}`)
    }
  }
  assert.deepEqual(hors, [], `fond translucide hors du cadre carte : ${hors.join(' | ')}`)
  assert.equal(valeursFeuille(feuille('calepinage/50-coque-atelier.css'), '.rp9-host.cal-coque').background, 'var(--cal-papier)')
})

/* ACAL1312 — toutes les règles `@media` de la coque et de ses cinq étapes (feuilles 50 à 55) vivent dans
   56-coque-responsive.css. Les deux survols qu'une règle de même poids battait dans leur feuille d'origine gardent ce
   résultat par une exclusion `:where()` (poids inchangé). Mutant : remettre un `@media` dans une feuille d'étape. */
test('ACAL1312 : aucune règle @media dans les feuilles 50 à 55, toutes dans 56-coque-responsive.css', async () => {
  const { readdirSync } = await import('node:fs')
  const dossier = new URL('../../styles/calepinage/', import.meta.url)
  const etapes = readdirSync(dossier).filter((f) => f.endsWith('.css') && f >= '50' && f < '56').sort()
  assert.equal(etapes.length, 6, etapes.join(', '))
  assert.deepEqual(etapes.filter((f) => feuille(`calepinage/${f}`).includes('@media')), [])
  const sels = regles(feuille('calepinage/56-coque-responsive.css')).map((r) => r.sel.split('{').pop().trim())
  for (const attendu of [
    ".cal-coque .cal-outil-carte:hover:where(:not([aria-pressed='true'], :disabled))",
    '.csch-element:hover:where(:not(:focus-visible)) > rect:first-child',
    '.cdoc-groupe-replie > summary', '.cal-res-squelette', '.cal-coque .cal-pan-legende-titre',
  ]) assert.ok(sels.includes(attendu), `règle déplacée absente de la feuille 56 : ${attendu}`)
})

/* Lot 69 (ACAL1312) — `tablette.css` (importée par la coque) portait encore trois `@media` : elles vivent dans la feuille 56,
   mêmes sélecteurs, mêmes déclarations. Mutant : changer une valeur ou remettre un `@media` à côté de la coque. */
test('ACAL1312 : aucune règle @media dans les feuilles de la coque, les trois de la tablette à l’identique dans la 56', async () => {
  const { readdirSync } = await import('node:fs')
  const coque = new URL('./atelier/coque/', import.meta.url)
  const lire = (u) => lireBrut(u, 'utf8').replace(/\r\n/g, '\n')
  const avecMedia = readdirSync(coque, { recursive: true }).filter((n) => n.endsWith('.css'))
    .filter((n) => /^@media/m.test(lire(new URL(n.replace(/\\/g, '/'), coque))))
  assert.deepEqual(avecMedia, [])
  const feuille56 = lire(new URL('../../styles/calepinage/56-coque-responsive.css', import.meta.url))
  for (const bloc of [
    `@media (min-width: 1024px) and (max-width: 1279px) {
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

/* ACAL2093 — Tablette.dc.html : poignée de 28 × 64 px sur le bord gauche du panneau flottant, dans le bloc 640 à 1 279 px
   seulement (masquée ailleurs) ; replié, le panneau ne garde que sa poignée. Mutant : retirer la poignée du bloc. */
test('ACAL2093 : la poignée du bord gauche fait 28 × 64 px à la tablette, masquée ailleurs (sauf Expert au bureau, lot 67)', () => {
  const src = feuille('calepinage/56-coque-responsive.css')
  const sel = ".cal-coque .cal-tiroir-poignee[data-bord='gauche']"
  const tab = blocMedia(src, '@media (min-width: 640px) and (max-width: 1279px)')
  const toutes = regles(src).filter((r) => r.sel === sel).map((r) => declarations(r.corps))
  assert.equal(toutes.length, 2, 'deux règles : masquée hors tablette, posée dans le bloc tablette')
  assert.equal(toutes[0].display, 'none')
  const poignee = declarations(tab.find((r) => r.sel === sel).corps)
  assert.deepEqual([poignee.width, poignee.height, poignee.left, poignee.display], ['28px', '64px', '-28px', 'flex'])
  const replie = declarations(tab.find((r) => r.sel === ".cal-coque .cal-panneau-etape[data-replie='1']:not([hidden])").corps)
  assert.equal(replie.width, '0')
})

/* Lot 67 (point 3) — en Expert au bureau (1 440 et 1 280 px) rien ne repliait le panneau d'étape : sa poignée du bord gauche
   (PanneauEtape.jsx) restait `display: none` hors tablette. Expert : visible (≥ 24 px, zone de 44 px au doigt), le panneau se
   replie sur elle ; Guidé : rien ne change (Main.dc.html ne la montre pas). Mutant : retirer le bloc Expert du bureau ⇒ échec. */
test('lot 67 : en Expert au bureau la poignée du bord gauche replie et rouvre le panneau d’étape ; le Guidé ne la montre pas', () => {
  const feuilles = ['calepinage/56-coque-responsive.css']
  const pour = (largeur, mode, cible) => Object.assign({}, ...reglesALaTaille(feuilles, largeur, 900)
    .filter((r) => r.sel.split(',').some((s) => [`.cal-coque ${cible}`, `.cal-coque[data-expert='${mode}'] ${cible}`].includes(s.trim())))
    .map((r) => declarations(r.corps)))
  for (const largeur of [1440, 1280]) {
    const poignee = pour(largeur, '1', ".cal-tiroir-poignee[data-bord='gauche']")
    assert.equal(poignee.display, 'flex', `${largeur} px : poignée Expert visible`)
    assert.ok(px(poignee.width) >= 24 && px(poignee.height) >= 24, `${largeur} px : cible ${poignee.width} × ${poignee.height}`)
    const zone = pour(largeur, '1', ".cal-tiroir-poignee[data-bord='gauche']::after").inset?.split(' ').map((v) => -parseFloat(v))
    assert.ok(px(poignee.width) + (zone?.[3] ?? 0) >= 44, `${largeur} px : zone de toucher de 44 px`)
    assert.equal(pour(largeur, '1', ".cal-panneau-etape[data-replie='1']:not([hidden])").width, '0', `${largeur} px : replié`)
    assert.equal(pour(largeur, '1', ".cal-panneau-etape[data-replie='1'] > :not(.cal-tiroir-poignee)").display, 'none')
    assert.equal(pour(largeur, '0', ".cal-tiroir-poignee[data-bord='gauche']").display, 'none', `${largeur} px : Guidé inchangé`)
  }
})

/* ACAL1831 (lot 41) — les cotes restantes de l'écran Schéma, lues sur `docs/audits/l5-calepinage/maquettes-v2/Schema.dc.html`
   (numéros de ligne de la maquette). Une couleur de la maquette sans jeton exact est DÉRIVÉE d'un jeton (`color-mix`). */
const csch = (sel) => Object.assign({}, ...regles(feuille('calepinage/53-etape-electrique.css'))
  .filter((r) => r.sel.split(',').map((s) => s.trim()).includes(sel)).map((r) => declarations(r.corps)))
const texte1A = (pct) => `color-mix(in srgb, var(--cal-texte-1) ${pct}%, transparent)`

/* Lot 49 — mesuré en Chromium 1440 × 900 : « Légende » et « Cartouche » rendus en Archivo SemiBold 13 px sur 20 px de haut
   (la règle n'a ni police ni interligne : elle hérite `--font-display`, Noto en tête, interligne 1,5) ; la maquette dit
   `font: 600 13px 'Hanken Grotesk'` (hauteur normale). Mutant : la règle sans `font-family`. */
test('ACAL1831 : intitulés des sections du panneau Schéma en Hanken Grotesk, interligne normal (Légende, Câbles, Cartouche)', () => {
  const h2 = csch('.cel-section h2')
  assert.deepEqual([h2['font-family'], h2['line-height'], h2['font-size'], h2['font-weight']],
    ['var(--cal-police-texte)', 'normal', '0.8125rem', '600'])
})

test('ACAL1831 : tête de la carte — titre à 28 / 22 px, zoom à 24 px du bord droit, 3 px sous le titre (l. 75-79)', () => {
  assert.equal(csch('.csch-tete').padding, '20px 24px 0 28px')
  assert.equal(csch('.csch-titres').gap, '3px')
  assert.equal(csch('.csch-titres')['padding-top'], '2px')
})

test('ACAL1831 : zoom en segment — piste 6 %, 3 px, rayon 13 ; boutons 44 × 38 rayon 10 sans filet, « Zoomer » blanc (l. 79-81)', () => {
  const pile = csch('.csch-zoom')
  assert.deepEqual([pile.padding, pile['border-radius'], pile.background, pile['box-shadow']],
    ['3px', '13px', texte1A(6), 'none'])
  const b = csch('.csch-zoom button')
  assert.deepEqual([b.width, b.height, b['border-radius']], ['44px', '38px', 'var(--cal-rayon-puce)'])
  assert.equal(csch('.csch-zoom button + button')['border-left'], undefined, 'aucun filet entre les deux boutons')
  const premier = csch('.csch-zoom button:first-child')
  assert.deepEqual([premier.background, premier['box-shadow']], ['var(--cal-surface)', `0 1px 3px ${texte1A(14)}`])
})

test('ACAL1831 : les bandes — rayon 16, fond #f7f6f2 dérivé du papier, quadrillage de 16 px à 4,5 % ; la vue en blocs est blanche (l. 85-92)', () => {
  const bande = csch('.csch-bande')
  assert.equal(bande.rx, '16px')
  assert.equal(bande.fill, 'color-mix(in srgb, var(--cal-papier) 80%, var(--cal-surface))')
  const trait = csch('.csch-quadrillage path')
  assert.deepEqual([trait.fill, trait.stroke, trait['stroke-opacity'], trait['stroke-width']],
    ['none', 'var(--cal-texte-1)', '0.045', '1'])
  const vue = csch(".csch-vue[data-vue='blocs']")
  assert.deepEqual([vue['background-color'], vue['background-image']], ['var(--cal-surface)', 'none'])
})

test('ACAL1831 : pied de planche — filet 8 % au-dessus, 14 px, marges 28 / 22, coche verte à 10 px (l. 197-199)', () => {
  const n = csch('.csch-note')
  assert.deepEqual([n.display, n['align-items'], n.gap, n.margin, n.padding, n['border-top']],
    ['flex', 'center', '10px', '12px 28px 22px', '14px 0 0', '1px solid var(--cal-filet)'])
  assert.deepEqual([csch('.csch-note svg').flex, csch('.csch-note svg').color], ['none', 'var(--cal-ok)'])
})

test('ACAL1831 : panneau — 10 px entre un titre de section et son contenu (l. 218, 233)', () => {
  assert.equal(csch('.csch-panneau .cel-section').gap, '10px')
})

test('ACAL1831 : légende — lignes de 42 px, filet 10 %, rayon 12, « mm² » en 700 (l. 220-229)', () => {
  const l = csch('.csch-legende')
  assert.deepEqual([l.border, l['border-radius']], [`1px solid ${texte1A(10)}`, 'var(--cal-rayon-tuile)'])
  assert.equal(csch('.csch-legende li')['min-height'], '42px')
  assert.equal(csch('.csch-mm2')['font-weight'], '700')
})

test('ACAL1831 : cartouche — rayon 12, cases à 11 px × 14 px (l. 235-236)', () => {
  assert.equal(csch('.csch-cartouche')['border-radius'], 'var(--cal-rayon-tuile)')
  assert.equal(csch('.csch-cartouche dd').padding, '11px 14px')
  assert.equal(csch('.csch-cartouche dt').padding, '11px 14px')
})

test('ACAL1831 : note bleue — rayon 14, texte 13 px interligne 1,5, picto à 1 px du haut (l. 243-245)', () => {
  const i = csch('.csch-info')
  assert.deepEqual([i['border-radius'], i['font-size'], i['line-height']], ['var(--cal-rayon-pile)', '0.8125rem', '1.5'])
  assert.equal(csch('.csch-info svg')['margin-top'], '1px')
})

test('ACAL1831 : « DXF » — filet à 18 % (l. 254)', () => {
  assert.equal(csch('.csch-dxf').border, `1px solid ${texte1A(18)}`)
})

/* R41-7 / ACAL1280 — carte batterie de l'étape Électrique : « − » et « + » mesuraient 7 × 44 px (.cel-lien n'a pas de
   largeur minimale). Il faut une cible d'au moins 44 × 44 px, sans media query (vraie sur tous les formats).
   Mutant : retirer la classe cel-pas des boutons, ou la largeur minimale de la règle. */
test('R41-7 : les boutons « − » et « + » de la carte batterie font au moins 44 × 44 px', () => {
  const v = valeursFeuille(feuille('calepinage/53-etape-electrique.css'), '.cel-lien.cel-pas')
  assert.ok(px(v['min-width']) >= 44, `largeur minimale : ${v['min-width']}`)
  assert.ok(px(v['min-height']) >= 44, `hauteur minimale : ${v['min-height']}`)
  assert.equal(v['justify-content'], 'center')
})

/* R41-5 — Documents à 1440 × 900 après un échec de génération : la colonne des cartes passait le bord droit. Le motif d'une
   pièce indisponible (.cdoc-carte-motif, une ligne en nowrap) donnait sa phrase entière comme largeur min-content à la carte ;
   la colonne implicite de la grille (auto) s'élargissait d'autant. La piste est bornée : minmax(0, 1fr).
   Mutant : retirer grid-template-columns de .cdoc-cartes. */
test('R41-5 : la grille des cartes de documents a une piste bornée, un motif long ne l’élargit pas', () => {
  const src = feuille('calepinage/55-etape-documents.css')
  assert.equal(valeursFeuille(src, '.cdoc-cartes')['grid-template-columns'], 'minmax(0, 1fr)')
  assert.equal(valeursFeuille(src, '.cdoc-carte-motif')['white-space'], 'nowrap', 'le motif reste sur une ligne (la piste doit donc être bornée)')
})

/* R41-2 — tablette 1180 × 820, Résultats : la carte « Du soleil au réseau » était coupée (7 éléments finissaient à x 1182,
   dont cal-res-poste-pct). Une rangée de poste demande 200 + 12 + 0 + 12 + 58 = 282 px ; la colonne de droite de
   .cal-res-milieu (minmax(0, 1fr)) n'en recevait que 288 moins 48 de marges. La colonne garde le minimum d'une rangée,
   marges de la carte et barre de défilement (15 px) comprises ; le graphe cède. Mutant : remettre minmax(0, 1fr). */
test('R41-2 : la colonne « Du soleil au réseau » ne descend jamais sous la largeur d’une rangée de poste', () => {
  const src = feuille('calepinage/54-etape-resultats.css')
  const poste = declarations(regles(src).find((r) => r.sel === '.cal-res-poste').corps) // la règle de base (pas celle du @container étroit)
  const pistes = poste['grid-template-columns'].split(/\s+(?![^(]*\))/)
  const gap = px(poste.gap)
  const rangee = pistes.reduce((s, p) => s + (px(p) || 0), 0) + gap * (pistes.length - 1)
  assert.equal(rangee, 282)
  const [, droite] = valeursFeuille(src, '.cal-res-milieu')['grid-template-columns'].split(/\s+(?![^(]*\))/)
  const min = px(/^minmax\((\d+px),/.exec(droite)?.[1])
  assert.ok(min >= rangee + 2 * 24 + 15, `colonne de droite : ${droite}`)
})


/* R41-4 / ACAL1982 (et R41-1) — la mention du jeu de réglages (#rp9-jeu-reglages, créée par le script juste après #rp9-status,
   dans .cal-coque-statut) n'avait aucune règle : dans la pastille en rangée elle se posait À CÔTÉ de la ligne d'état. Au téléphone
   court (une ligne, overflow caché) elle prenait la largeur et #rp9-status (min-width 0) tombait à 24 px (« Im ») ; à la
   tablette la pastille doublait de largeur. La pastille passe à la ligne : l'état garde la première rangée (avec ×), la mention
   prend la sienne, dessous, au style de la note ; au téléphone court elle tient sur une ligne tronquée.
   Mutant : retirer flex-wrap de la pastille ou la règle de la mention. */
test('R41-4 : la mention du jeu de réglages passe SOUS la ligne d’état, jamais à côté', () => {
  const coque = feuille('calepinage/50-coque-atelier.css')
  assert.equal(valeursFeuille(coque, '.cal-coque .cal-coque-statut')['flex-wrap'], 'wrap')
  assert.equal(valeursFeuille(coque, '.cal-coque .cal-coque-statut #rp9-status').flex, '1 1 0')
  const mention = valeursFeuille(coque, '.cal-coque .cal-coque-statut #rp9-jeu-reglages')
  assert.deepEqual([mention.order, mention.flex, mention.margin], ['1', '1 1 100%', '0'])
  const court = blocMedia(feuille('calepinage/56-coque-responsive.css'), '@media (max-width: 639px) and (max-height: 700px)')
  const ligne = court.find((r) => r.sel === '.cal-coque .cal-coque-statut #rp9-jeu-reglages')
  assert.ok(ligne, 'téléphone court : règle de la mention')
  assert.deepEqual([declarations(ligne.corps)['white-space'], declarations(ligne.corps)['text-overflow']], ['nowrap', 'ellipsis'])
})

/* ACAL1828 — ToitSombre.dc.html (mesuré en Chromium, API simulée, à 1440 × 900) : en sombre, la tuile de forme et les champs
   sont sur `--cal-surface-2` (#1a2350, pas #121a3f), filet blanc 12 % ; le bouton à contour est transparent, filet blanc 22 % ;
   l'étiquette « À confirmer » est or 24 % ; le panneau d'étape porte un filet blanc 8 % de 1 px ; sous-titre du bandeau et
   « Enregistré » lisent les jetons de texte et de succès (#a4abcb, #3dbe8b). En clair rien ne bouge (valeurs d'avant).
   Mutant : `--cal-tuile-fond` sombre = `var(--cal-surface)`. */
test('ACAL1828 : jetons du thème sombre de l’écran Toit (tuiles, bouton à contour, étiquette, filet du panneau) lus par les règles', () => {
  const clair = blocDe(RACINES)
  const sombre = blocDe(RACINES.map((r) => `.dark ${r}`))
  const attendu = {
    '--cal-tuile-fond': ['var(--cal-surface)', 'var(--cal-surface-2)'],
    '--cal-tuile-filet': ['var(--cal-filet-fort)', 'rgba(255,255,255,0.12)'],
    '--cal-contour-fond': ['var(--cal-surface)', 'transparent'],
    '--cal-contour-filet': ['var(--cal-filet-fort)', 'rgba(255,255,255,0.22)'],
    '--cal-tag-fond': ['color-mix(in srgb, var(--cal-action) 32%, var(--cal-surveiller-fond))', 'rgba(226,181,74,0.24)'],
    '--cal-panneau-filet': ['transparent', 'var(--cal-filet)'],
    '--cal-panneau-filet-largeur': ['0px', '1px'],
    '--cal-pente-filet': ['var(--cal-surveiller-filet)', 'rgba(226,181,74,0.32)'], // cadre de la pente (ToitSombre : or 32 %)
  }
  for (const [nom, [c, s]] of Object.entries(attendu)) {
    assert.equal(normaliser(clair[nom]), normaliser(c), `${nom} (clair)`)
    assert.equal(normaliser(sombre[nom]), normaliser(s), `${nom} (sombre)`)
  }
  const toit = feuille('calepinage/51-etape-toit.css')
  const tuile = valeursFeuille(toit, ".cal-coque[data-avance='0'][data-etape='toit'] #rp9-formes-toit > .rp9-tuile-forme")
  assert.equal(tuile.background, 'var(--cal-tuile-fond)')
  assert.equal(tuile['border-color'], 'var(--cal-tuile-filet)')
  const contour = valeursFeuille(toit, '.cal-coque .cal-bouton-contour')
  assert.equal(contour.background, 'var(--cal-contour-fond)')
  assert.equal(contour['border-color'], 'var(--cal-contour-filet)')
  assert.equal(valeursFeuille(toit, '.cal-coque .cal-toit-pente-tag').background, 'var(--cal-tag-fond)')
  assert.equal(valeursFeuille(toit, '.cal-coque .cal-toit-pente-cadre')['border-color'], 'var(--cal-pente-filet)')
  const coque = feuille('calepinage/50-coque-atelier.css')
  assert.equal(valeursFeuille(coque, '.cal-coque .cal-projet-sous-titre').color, 'var(--cal-texte-2)')
  assert.equal(valeursFeuille(coque, '.cal-coque .cal-retour').color, 'var(--cal-texte-2)')
  const ok = valeursFeuille(coque, '.cal-coque .cal-etat-ok')
  assert.deepEqual([ok.color, ok['font-weight']], ['var(--cal-ok)', '500'])
  const bords = regles(feuille('calepinage/56-coque-responsive.css'))
    .filter((r) => r.sel === '.cal-coque .cal-panneau-etape').map((r) => declarations(r.corps).border).filter(Boolean)
  assert.equal(bords.at(-1), 'var(--cal-panneau-filet-largeur) solid var(--cal-panneau-filet)')
})

/* Lot 47 — ACAL1828, écart (4) « en-tête rgba(12,19,53,.82) flouté » : ToitSombre.dc.html mesuré en Chromium à 1440 × 900,
   l'en-tête a le fond rgba(12,19,53,.82) et `backdrop-filter: blur(18px) saturate(1.3)`. Le fond était gardé (jeton
   `--cal-flottante`), le flou non. Mutant : `--cal-flou: blur(8px)` ou la règle du bandeau sans `backdrop-filter`. */
test('ACAL1828 : en sombre, l’en-tête du projet à carte est sur le fond flottant de la maquette et flouté (18 px, saturation 1,3)', () => {
  const clair = blocDe(RACINES)
  const sombre = blocDe(RACINES.map((r) => `.dark ${r}`))
  assert.equal(normaliser(sombre['--cal-flottante']), normaliser('rgba(12,19,53,0.82)'))
  assert.equal(normaliser(sombre['--cal-flou'] ?? clair['--cal-flou']), normaliser('blur(18px) saturate(1.3)'))
  const bandeau = ".cal-coque[data-cadre='carte'] .cal-barre-projet"
  const decl = Object.assign({}, ...regles(feuille('calepinage/56-coque-responsive.css'))
    .filter((r) => r.sel.split(',').map((s) => s.trim()).includes(bandeau)).map((r) => declarations(r.corps)))
  assert.equal(decl.background, 'var(--cal-flottante)')
  assert.equal(decl['backdrop-filter'], 'var(--cal-flou)')
})

/* Lot 49 — ACAL1828, écarts RESTANTS mesurés en Chromium 1440 × 900 (ToitSombre.dc.html contre /calepinage/<id> en sombre) :
   intitulés « Forme / Obstacles » rendus en Archivo SemiBold 13 px sur 20 px de haut (v2 : Hanken Grotesk, hauteur normale) ;
   « Tracé libre » sur rgb(26,35,80) filet 12 % (v2 : sans fond, pointillés blancs 28 % ; clair : #fff, pointillés 28 %) ;
   liste des obstacles sans fond, filet 8 % (v2 : fond blanc 2 %, filet 10 % ; clair : filet 10 %) ; Plan | 3D à 14 px de
   marge (v2 : 16 px, comme Hiver | Été) ; titre de la bulle « Contour tracé » sur 21 px avec Noto en tête (v2 : Archivo, 16).
   Mutant : `--cal-tuile-libre-fond` sombre = `var(--cal-surface-2)` (la tuile reprend le fond des autres). */
test('ACAL1828 : panneau Toit sombre — intitulés en Hanken, « Tracé libre » sans fond en pointillés 28 %, liste des obstacles v2, Plan | 3D à 16 px', () => {
  const clair = blocDe(RACINES)
  const sombre = blocDe(RACINES.map((r) => `.dark ${r}`))
  const attendu = {
    '--cal-tuile-libre-fond': ['var(--cal-surface)', 'transparent'],
    '--cal-tuile-libre-filet': ['rgba(12,19,53,0.28)', 'rgba(255,255,255,0.28)'],
    '--cal-liste-fond': ['transparent', 'rgba(255,255,255,0.02)'],
    '--cal-liste-filet': ['rgba(12,19,53,0.1)', 'rgba(255,255,255,0.1)'],
  }
  for (const [nom, [c, s]] of Object.entries(attendu)) {
    assert.equal(normaliser(clair[nom]), normaliser(c), `${nom} (clair)`)
    assert.equal(normaliser(sombre[nom]), normaliser(s), `${nom} (sombre)`)
  }
  const toit = feuille('calepinage/51-etape-toit.css')
  const libre = valeursFeuille(toit, ".cal-coque[data-avance='0'][data-etape='toit'] #rp9-formes-toit > .rp9-tuile-forme[data-forme='libre']")
  assert.deepEqual([libre.background, libre['border-color'], libre['border-style']],
    ['var(--cal-tuile-libre-fond)', 'var(--cal-tuile-libre-filet)', 'dashed'])
  const liste = valeursFeuille(toit, '.cal-coque .cal-toit-obstacles')
  assert.deepEqual([liste.background, liste.border], ['var(--cal-liste-fond)', '1px solid var(--cal-liste-filet)'])
  const intitule = valeursFeuille(toit, '.cal-coque .cal-etape-toit .cal-section-etape-tete h2')
  assert.deepEqual([intitule['font-family'], intitule['line-height']], ['var(--cal-police-texte)', 'normal'])
  const coque = feuille('calepinage/50-coque-atelier.css')
  const bulle = valeursFeuille(coque, '.cal-coque .cal-coque-sur-carte .cal-toit-bulle-titre')
  assert.deepEqual([bulle['font-family'], bulle['line-height']], ['var(--cal-police-titre)', 'normal'])
  assert.equal(valeursFeuille(coque, '.cal-coque .cal-segmente-grand > button').padding, '0 16px')
})

// ACAL1808 — téléphone, tracé au doigt (mesuré en Chromium, 390 × 844, 3 coins posés) : la consigne garde la ligne de la pastille
// (le second texte cède en premier) et « Terminer le tracé » passe au-dessus de la pastille : il se touche sur toute sa surface.
test('ACAL1808 : téléphone, la pastille d’état ne recouvre plus « Terminer le tracé »', () => {
  const tel = blocMedia(feuille('calepinage/56-coque-responsive.css'), '@media (max-width: 639px)')
  const consigne = tel.find((r) => r.sel.includes("data-sans-toit='1'") && /cal-coque-statut #rp9-status$/.test(r.sel))
  assert.ok(consigne, 'règle de la consigne du tracé')
  assert.equal(declarations(consigne.corps).flex, '1 1 auto')
  const second = tel.find((r) => r.sel.includes("data-sans-toit='1'") && /cal-coque-statut #rp9-jeu-reglages$/.test(r.sel))
  assert.ok(second, 'règle du second texte')
  assert.equal(declarations(second.corps).flex, '0 10000 auto')
  const bouton = tel.filter((r) => /has\(> #rp9-finish\)$/.test(r.sel)).map((r) => declarations(r.corps)['z-index']).find(Boolean)
  assert.equal(bouton, 'calc(var(--z-base) + 12)')
})
// R41-10 — la phrase d'attente du bouton du haut se range DANS le bandeau : posée hors flux sous lui, elle couvrait le
// sous-titre de l'étape Documents.
test('R41-10 : la phrase d’attente « Générer le devis » du haut est dans le flux du bandeau, jamais posée sur le contenu', () => {
  const attente = valeursFeuille(feuille('calepinage/50-coque-atelier.css'), '.cal-coque .cal-barre-attente')
  assert.ok(Object.keys(attente).length > 0, 'règle .cal-barre-attente absente')
  assert.ok(!['absolute', 'fixed'].includes(attente.position), `position ${attente.position}`)
  assert.equal(attente.top, undefined)
  assert.equal(attente['-webkit-line-clamp'], '2')
  // R41-12 — elle rétrécit AVANT le titre du projet (facteur > 1, le titre garde 1) ; au téléphone, sa ligne est SOUS le bouton.
  assert.ok(Number(String(attente.flex).split(/\s+/)[1]) > 1, `flex ${attente.flex}`)
  const tel = blocMedia(feuille('calepinage/56-coque-responsive.css'), '@media (max-width: 639px)')
  const ordre = (sel) => Number(tel.filter((r) => r.sel.endsWith(sel)).map((r) => declarations(r.corps).order).find(Boolean))
  assert.ok(ordre('.cal-barre-attente') > ordre('.cal-bouton-devis'), 'phrase sous le bouton au téléphone')
})
// R41-1 — tablette 1 180 × 820, panneau replié : la pastille d'état (« Imagerie… ») couvrait « Annuler » de la barre de connexion.
test('R41-1 : 1 024–1 279 px, étape Électrique, la pastille d’état passe au-dessus de la barre de connexion', () => {
  const src = feuille('calepinage/56-coque-responsive.css')
  const debut = src.lastIndexOf('@media (min-width: 640px) and (max-width: 1279px)') // le bloc de la barre (ACAL423), pas le premier
  const barre = regles(src.slice(debut, src.indexOf('\n}\n', debut))).find((r) => r.sel === '.cal-coque .cel-barre')
  const statut = blocMedia(src, '@media (min-width: 1024px) and (max-width: 1279px)')
    .find((r) => /\[data-etape='electrique'\]:has\(\.cel-barre\) \.cal-coque-statut$/.test(r.sel))
  assert.ok(barre, 'règle .cel-barre (640–1 279 px)')
  assert.ok(statut, 'règle de la pastille sur l’étape Électrique (1 024–1 279 px)')
  const HAUT_BARRE_MAX = 104 // deux rangées de boutons de 44 px (padding 6, écart 2) + bordure
  const DECALAGE_PASTILLE = 16 // rejeu R41-1 : « bottom: 88px » ⇒ bas de la pastille à 104 px du bas de l'écran
  const hautBarre = enPx(declarations(barre.corps).bottom) + HAUT_BARRE_MAX
  const basPastille = enPx(declarations(statut.corps).bottom) + DECALAGE_PASTILLE
  assert.ok(basPastille > hautBarre, `pastille à ${basPastille} px, barre jusqu’à ${hautBarre} px`)
})

/** Règles de TOUS les blocs `@media` portant cet en-tête (une feuille en compte plusieurs du même palier). */
const reglesDesBlocs = (src, entete) => src.replace(/\r\n/g, '\n').split(entete).slice(1).flatMap((s) => regles(s.slice(0, s.indexOf('\n}\n'))))
const auTelephone = (selecteur) => Object.assign({}, ...reglesDesBlocs(feuille('calepinage/56-coque-responsive.css'),
  '@media (max-width: 639px)').filter((r) => r.sel === selecteur).map((r) => declarations(r.corps)))

// R41-14 — 390 × 664 : le pied est HORS de `.cal-res` (ses @container ne l'atteignent pas) ; il s'empile, le bouton garde 52 px. Mutant : retirer le bloc.
test('R41-14 : téléphone, le pied de Résultats s’empile et « Préparer les documents » garde sa hauteur de bouton (52 px)', () => {
  const cta = auTelephone('.cal-res-pied > .cal-res-cta')
  assert.deepEqual([auTelephone('.cal-res-pied')['flex-direction'], cta.width, px(cta['min-height']), cta.flex, auTelephone('.cal-res-pied > .cal-res-pied-ligne')['min-height']], ['column', 'auto', 52, 'none', '0'])
})

// R41-19 — 1 180 × 820, étape Toit : « 21 décembre · 12 h » (122 px mesurés au rejeu, 14 px gras) dans une carte bornée à
// 192 px (12 + 64 + 12 + 122 + 16 = 226) : « 12 h » sortait. La borne tient le mois le plus long (« septembre », ≈ 130 px) ;
// de 1 112 à 1 149 px la rangée ne tient plus : la carte monte au-dessus de la barre, comme de 1 024 à 1 111 px.
test('R41-19 : la carte Soleil tient « 21 septembre · 12 h » et, de 1 112 à 1 149 px, monte au-dessus de la barre', () => {
  const toit = regles(feuille('calepinage/51-etape-toit.css'))
  const soleil = declarations(toit.find((r) => /cal-coque-sur-carte \.cal-toit-soleil$/.test(r.sel)).corps)
  const vars = declarations(toit.find((r) => r.sel === '.cal-coque .cal-coque-sur-carte' && /--cal-toit-soleil-l/.test(r.corps)).corps)
  const [, droite = '0', , gauche = droite] = soleil.padding.split(/\s+/)
  const [SVG, TEXTE_LE_PLUS_LONG] = [64, 130]
  const contenu = px(gauche) + SVG + px(soleil.gap) + TEXTE_LE_PLUS_LONG + px(droite)
  assert.ok(px(vars['--cal-toit-soleil-l']) >= contenu, `carte ${vars['--cal-toit-soleil-l']} < contenu ${contenu} px`)
  const palier = blocMedia(feuille('calepinage/56-coque-responsive.css'), '@media (min-width: 1112px) and (max-width: 1149px)')
  const dans = (re) => declarations(palier.find((r) => re.test(r.sel))?.corps ?? '')
  assert.deepEqual([dans(/\.cal-toit-soleil$/).left, dans(/\.cal-toit-soleil$/).bottom], ['16px', 'calc(28px + 56px + 12px)'])
  assert.equal(dans(/\.cal-barre-outils-carte$/).left, '50%')
  assert.equal(dans(/has\(> #rp9-finish\)$/).bottom, 'calc(28px + 56px + 12px + 56px + 12px)')
})

// R41-21 — 390 × 664, tracé en cours : la barre d'outils commençait à x −229 (la rangée du bureau « barre + Soleil »
// appliquée à un calque de 390 px), la carte Soleil sortait à droite, la consigne (#rp9-etat-vide, `left: 50 %` inline,
// donc large de la moitié de l'écran) tenait sur quatre lignes et couvrait la pastille d'état posée à 164 px.
test('R41-21 : téléphone, la barre d’outils tient l’écran, la carte Soleil se tait, la consigne prend la largeur', () => {
  const barre = auTelephone('.cal-coque .cal-coque-sur-carte .cal-barre-outils-carte')
  assert.deepEqual([barre.left, barre.right, barre.transform, barre['max-width']], ['12px', '12px', 'none', 'calc(100% - 24px)'])
  assert.equal(auTelephone('.cal-coque .cal-coque-sur-carte .cal-toit-soleil').display, 'none')
  const consigne = auTelephone(".rp9-host.cal-coque[data-avance='0'] #rp9-etat-vide")
  assert.deepEqual([consigne.left, consigne.right, consigne.transform, consigne['max-width']],
    ['12px !important', 'calc(12px + 46px + 8px) !important', 'none !important', 'none !important']) // R43-6 : s'arrête avant la pile de zoom
  assert.equal(consigne.top, '80px !important') // sous la carte d'adresse, inchangé : 80 + 3 lignes (≈ 75 px) < 164 px
})

// R41-25 — 390 × 664 : le titre du projet (`.cal-projet-titre`, nowrap + ellipsis dans 50-coque-atelier.css) n'avait que
// 127 px à côté du retour et de Guidé | Expert. Y-5 (bandeau de 205 px sur 844) remplace le retour à la ligne : une ligne en
// « … », le nom entier reste dans la liste des calepinages. Mutant : retirer le bloc Y-5 de 56-coque-responsive.css ⇒ échec.
test('Y-5 (ex R41-25) : téléphone, le titre du projet tient sur une ligne avec une ellipse propre', () => {
  const titre = auTelephone('.cal-coque .cal-projet-titre')
  assert.deepEqual([titre['white-space'], titre.overflow, titre['text-overflow']], ['nowrap', 'hidden', 'ellipsis'])
  assert.equal(titre['font-size'], '0.875rem')
})

// R41-26 — 390 × 664, tracé en cours : (a) la consigne (#rp9-status, 489 px de texte dans 308) était coupée en « … » par la
// règle d'une ligne de 58-telephone.css (ACAL1982, 1,3,0) ; (b) « Terminer le tracé » / « Annuler le dernier point »
// flottaient SUR la carte : le 3e coin touché tombait sur un bouton. La consigne passe à la ligne ; les boutons prennent une
// bande opaque pleine largeur au-dessus du tiroir, la barre d'outils remonte au-dessus. Mutant : retirer le bloc ⇒ échec.
test('R41-26 : téléphone, pendant le tracé la consigne est entière et les boutons ont leur bande, hors de la carte', () => {
  const pastille = auTelephone(".cal-coque.cal-coque.cal-coque[data-expert='0'][data-sans-toit='1'][data-cadre='carte']:not([data-presentation='1']) .cal-coque-statut")
  assert.deepEqual([pastille['white-space'], pastille.overflow], ['normal', 'visible'])
  const statut = auTelephone(".cal-coque.cal-coque[data-sans-toit='1'] .cal-coque-statut #rp9-status")
  assert.deepEqual([statut['white-space'], statut.overflow, statut['text-overflow']], ['normal', 'visible', 'clip'])
  const BOUTONS = ':is(#rp9-finish:not(:disabled), #rp9-undo-point:not([hidden]))'
  const bande = auTelephone(`.cal-coque[data-expert='0'] .rp9-map-wrap:not([data-plein-ecran='1']) > div:has(> ${BOUTONS})`)
  assert.deepEqual([bande.left, bande.right, bande.bottom, bande.transform, bande.translate], ['0', '0', 'var(--cal-tiroir)', 'none', 'none'])
  assert.equal(bande.background, 'var(--cal-surface)') // un jeton, jamais une couleur en dur
  const barre = auTelephone(`.cal-coque[data-expert='0']:has(.rp9-map-wrap:not([data-plein-ecran='1']) > div > ${BOUTONS}) .cal-coque-sur-carte .cal-barre-outils-carte`)
  const HAUT_BANDE = 8 + 44 + 8 + 1 // marges, bouton de 44 px, filet du haut
  assert.ok(enPx(barre.bottom) > HAUT_BANDE, `barre à ${barre.bottom} du tiroir, bande haute de ${HAUT_BANDE} px`)
})

// R42-8 — 390 × 664, tracé en cours (rejeu 6, deux passes) : la bande R41-26 était à x −195..195, « Terminer le tracé » à
// x −164..−25 (hors écran). Cause mesurée : la minification du build (Lightning CSS) fond `transform: none; translate: none`
// en `transform: translate(0, 0)` ; `translate` disparaît et la classe Tailwind `-translate-x-1/2` du bandeau
// (BuilderCarte.jsx : `translate: var(--tw-translate-x) var(--tw-translate-y)`) décale la bande d'une demi-largeur.
// Le test minifie la règle comme le build puis rejoue la classe Tailwind. Mutant : retirer le bloc R42-8 ⇒ −50 %.
const BANDE_TRACE = ":is(#rp9-finish:not(:disabled), #rp9-undo-point:not([hidden]))"
test('R42-8 : téléphone, la bande du tracé tient l’écran après minification, les deux boutons entiers (44 px)', async () => {
  const bande = auTelephone(`.cal-coque[data-expert='0'] .rp9-map-wrap:not([data-plein-ecran='1']) > div:has(> ${BANDE_TRACE})`)
  assert.deepEqual([bande.position, bande.left, bande.right, bande.width, bande['box-sizing']], ['fixed', '0', '0', '100vw', 'border-box'])
  const { transform } = await import('lightningcss')
  const corps = Object.entries(bande).map(([k, v]) => `${k}:${v}`).join(';')
  const minifiee = String(transform({ filename: 'bande.css', code: Buffer.from(`.b{${corps}}`), minify: true }).code)
  const recue = declarations(minifiee.replace(/^\.b\{/, '').replace(/\}\s*$/, ''))
  const TAILWIND_X = '-50%' // `-translate-x-1/2`, posé par la classe tant que la bande ne remet pas sa variable à zéro
  const decalageX = recue.translate ? recue.translate.split(/\s+/)[0] : (recue['--tw-translate-x'] ?? TAILWIND_X)
  assert.equal(decalageX, '0', `feuille minifiée : ${minifiee}`)
  assert.equal(bande['flex-wrap'], 'wrap') // côte à côte à 390 px (≈ 330 px de boutons), empilés plus étroit : jamais coupés
  const boutons = auTelephone(`.cal-coque[data-expert='0'] .rp9-map-wrap:not([data-plein-ecran='1']) > div > :is(#rp9-finish, #rp9-undo-point)`)
  assert.equal(px(boutons['min-height']), 44)
  assert.equal(boutons['min-width'], undefined) // la largeur du texte entier (nowrap) reste le minimum du bouton
})

// R42-9 — 390 × 664, tracé fermé : « Calcul prêt… » coupé (363 px de texte dans 308). À l'étape Toit, la note passe sur deux
// lignes au plus (jamais coupée en plein mot ni tronquée) ; ACAL1982 (étape Panneaux, une ligne tronquée) reste intacte.
test('R42-9 : téléphone, étape Toit, la note d’état passe sur deux lignes au plus', () => {
  const pastille = auTelephone(".cal-coque.cal-coque.cal-coque[data-expert='0'][data-etape='toit'][data-cadre='carte']:not([data-presentation='1']) .cal-coque-statut")
  assert.equal(pastille['white-space'], 'normal')
  const texte = auTelephone(".cal-coque.cal-coque[data-etape='toit'] .cal-coque-statut #rp9-status")
  assert.deepEqual([texte['white-space'], texte['text-overflow'], texte['-webkit-line-clamp'], texte.display], ['normal', 'clip', '2', '-webkit-box'])
})

// R42-14 — 390 × 664 : libellés et valeurs des chiffres superposés. La phrase de la puce (`flex: 1 0 100 %` en 52) restait dans
// la rangée unique de 56 (`nowrap`, 0,4,0, plus forte que le `wrap` de 52) et écrasait les indicateurs à 0 px. Avec une phrase,
// la puce passe à la ligne : la phrase prend sa rangée, les indicateurs gardent la leur.
test('R42-14 : téléphone, la phrase de la puce prend sa rangée, les chiffres gardent la leur', () => {
  const puce = auTelephone(".cal-coque[data-expert='0'] .cal-coque-sur-carte .cal-pan-puce:has(> p.cal-pan-puce-phrase)")
  assert.equal(puce['flex-wrap'], 'wrap')
  const phrase = auTelephone(".rp9-host.cal-coque[data-expert='0'] .cal-coque-sur-carte .cal-pan-puce > p.cal-pan-puce-phrase")
  assert.equal(phrase.flex, '1 0 100%')
  assert.equal(phrase['white-space'], 'nowrap') // ACAL1807 : une ligne tronquée, inchangée
})

// ACAL2105 — au téléphone, pendant le tracé, la bande des deux boutons ne se cache pas sous le tiroir : elle est posée au-dessus
// du tiroir ET du rail du bas (la bande est `fixed`, le tiroir s'arrête au rail). La règle est lue, la hauteur rendue se mesure
// au navigateur (390 × 664 : les deux boutons ≥ 44 px, un toucher sur la carte pose un point).
test('ACAL2105 : au téléphone, les boutons du tracé ne recouvrent pas la carte ni ne passent sous le tiroir', () => {
  const tel = blocMedia(feuille('calepinage/42-trace-toit.css'), '@media (max-width: 639px)')
  const bande = tel.find((r) => /> div:has\(> :is\(#rp9-finish/.test(r.sel))
  assert.ok(bande, 'règle de la bande du tracé absente de 42-trace-toit.css')
  assert.equal(declarations(bande.corps).bottom, 'calc(var(--cal-tiroir) + var(--cal-rail-bas))')
})

// R43-4 (rejeu 8) — l'info-bulle d'un module a un fond OPAQUE tiré d'un jeton du thème : la règle de la coque lui donne
// `--cal-papier`, et ce jeton est sans transparence en clair comme en sombre (calculé depuis 49-jetons-v2.css).
test('R43-4 — l’info-bulle de module a un fond opaque du thème, clair comme sombre', () => {
  const sansCommentaires = (f) => readFileSync(new URL(`../../styles/calepinage/${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const bulle = regles(sansCommentaires('50-coque-atelier.css')).find((r) => r.sel === '.cal-coque .rp11-ombrage-bulle')
  assert.ok(bulle, 'aucune règle de fond pour .rp11-ombrage-bulle dans la coque')
  const fond = /(?:^|;)\s*background\s*:\s*var\((--[\w-]+)\)\s*(?:;|$)/.exec(bulle.corps)
  assert.ok(fond, `fond non tiré d'un jeton : ${bulle.corps.trim()}`)
  const valeurs = [...sansCommentaires(FEUILLE_JETONS).matchAll(new RegExp(`${fond[1]}\\s*:\\s*([^;]+);`, 'g'))].map((m) => m[1].trim())
  assert.ok(valeurs.length >= 2, `le jeton ${fond[1]} n'a pas ses deux thèmes`)
  for (const v of valeurs) {
    const alpha = /^rgba\([^)]*,\s*([\d.]+)\)$/.exec(v)?.[1] ?? /\/\s*([\d.]+%?)\s*\)$/.exec(v)?.[1]
    assert.ok(alpha == null || Number.parseFloat(alpha) >= (String(alpha).endsWith('%') ? 100 : 1), `${fond[1]} = ${v} n'est pas opaque`)
  }
})

/** Déclarations fusionnées (ordre de la feuille) d'un sélecteur dans TOUS les blocs d'un en-tête @media donné. */
const valeursMedia = (src, entete, selecteur) => {
  const out = {}
  for (let debut = src.indexOf(entete); debut >= 0; debut = src.indexOf(entete, debut + 1)) {
    const fin = src.indexOf('\n}\n', debut)
    for (const r of regles(src.slice(src.indexOf('{', debut) + 1, fin))) if (r.sel === selecteur) Object.assign(out, declarations(r.corps))
  }
  return out
}

test('ACAL2120 (R43-1) : téléphone : la barre d’outils du Toit tient dans l’écran (elle défile et le montre)', () => {
  const barre = valeursMedia(feuille('calepinage/56-coque-responsive.css'), '@media (max-width: 639px) {',
    '.cal-coque .cal-coque-sur-carte .cal-barre-outils-carte')
  assert.equal(barre['max-width'], 'calc(100% - 24px)', 'barre bornée à l’écran (12 px de chaque bord)')
  assert.equal(barre['overflow-x'], 'auto', 'la barre défile')
  const fondu = /calc\(100% - (\d+px)\), transparent\)$/.exec(barre['mask-image'] ?? '')?.[1]
  assert.ok(fondu, `bord droit effacé (indice de défilement) : ${barre['mask-image']}`)
  assert.equal(barre['-webkit-mask-image'], barre['mask-image'], 'WebKit (iPhone) lit le même indice')
  assert.equal(barre['padding-right'], fondu, 'le dernier outil sort entier du fondu en fin de défilement')
})

test('ACAL2122 (R43-6) : téléphone : pile de zoom et boussole hors de la consigne et de la barre', () => {
  const src = feuille('calepinage/56-coque-responsive.css')
  const TEL = '@media (max-width: 639px) {'
  const somme = (v) => [...String(v ?? '').matchAll(/\d+(?:\.\d+)?px/g)].map((m) => m[0]).reduce((t, n) => t + Number.parseFloat(n), 0)
  const pile = valeursMedia(src, TEL, ".cal-coque[data-expert='0'] .maplibregl-ctrl-top-right")
  const consigne = valeursMedia(src, TEL, ".rp9-host.cal-coque[data-avance='0'] #rp9-etat-vide")
  const LARGEUR_PILE = 46 // bouton de 44 px + filet de 1 px de chaque côté (50-coque-atelier.css)
  assert.ok(somme(pile.right) > 0, 'pile posée à droite au téléphone')
  assert.ok(somme(consigne.right.replace('!important', '')) >= somme(pile.right) + LARGEUR_PILE,
    `consigne (right ${consigne.right}) sous la pile (right ${pile.right} + ${LARGEUR_PILE} px)`)
  const boussole = valeursMedia(src, TEL,
    ".cal-coque.cal-coque[data-avance='0'][data-etape] .rp9-map-wrap:not([data-plein-ecran='1']) #rp9-compass")
  assert.equal(boussole.display, 'none', 'boussole hors de la barre d’outils et du lecteur du soleil, hors plein écran')
  // Étape Panneaux : le lecteur du soleil (« Hiver / Été ») s'arrête avant la pile de zoom.
  const lecteur = valeursMedia(src, TEL, ".cal-coque[data-expert='0'][data-etape='panneaux'] .cal-carte-soleil .cal-pan-lecteur")
  assert.ok(somme(lecteur.right) >= somme(pile.right) + LARGEUR_PILE, `lecteur du soleil (right ${lecteur.right}) sous la pile de zoom`)
})

// ACAL2131 (R45-3, rejeu 11) — 820 × 1 180, étape électrique : le titre du bandeau (`.cal-projet-titre`, nom du projet)
// mesurait 233 px dans 164 (1980) et 204 dans 154 (2004), coupé en « … » par la règle du bureau. Sur tablette il passe à
// la ligne, entier, comme au téléphone (R41-25). Mutant : retirer la règle tablette de 56-coque-responsive.css ⇒ échec.
test('ACAL2131 (R45-3) : tablette 820, le titre du bandeau se lit entier (passe à la ligne)', () => {
  const titre = valeursMedia(feuille('calepinage/56-coque-responsive.css'), '@media (min-width: 640px) and (max-width: 1279px) {',
    '.cal-coque .cal-projet-titre')
  assert.deepEqual([titre['white-space'], titre.overflow, titre['text-overflow']], ['normal', 'visible', 'clip'])
  assert.equal(titre['overflow-wrap'], 'anywhere')
})

// ACAL2114 (rejeu 12, 390 × 664) — la pastille d'état, posée en absolu par des règles propres à chaque étape, recouvrait
// « Ensoleillement de chaque panneau » (Panneaux), la carte d'actions du raccordement (Électrique) et, carte raccourcie par un
// bandeau, le titre et le bouton du tiroir. Règle unique : au téléphone la pastille prend une bande réservée en tête de la
// scène (dans le flux), le calque des pièces part du bas de cette bande. Valeurs lues dans les VRAIES feuilles 56 et 58 :
// le placement de la bande l'emporte (`!important`) sur chaque règle de l'étape, aucune autre n'est `!important`, et la bande
// (deux lignes de texte) finit là où commencent les pièces. Mutant : retirer la règle ACAL2114 ⇒ rouge aux trois étapes.
const PLACEMENT = ['position', 'inset', 'top', 'bottom', 'left', 'right', 'height', 'max-width', 'margin']
const bandePastille = (etape) => {
  const tel = ['calepinage/56-coque-responsive.css', 'calepinage/58-telephone.css']
    .flatMap((f) => reglesDesBlocs(feuille(f), '@media (max-width: 639px)'))
  const visePastille = (s) => /\.cal-coque-statut(:has\([^()]*\))?$/.test(s.trim())
    && !/data-expert='1'|data-presentation='1'\]\)?\s*\./.test(s) && [etape, undefined].includes(/data-etape='(\w+)'/.exec(s)?.[1])
  const pastille = tel.filter((r) => r.sel.split(',').some(visePastille)).map((r) => ({ sel: r.sel, d: declarations(r.corps) }))
  const bande = pastille.find((r) => r.sel.endsWith('#rp9-studio-scene > .cal-coque-statut'))
  assert.ok(bande, `étape ${etape} : aucune bande réservée à la pastille`)
  const autres = pastille.filter((r) => r !== bande)
  assert.ok(autres.some((r) => PLACEMENT.some((p) => r.d[p] !== undefined)), `étape ${etape} : aucune règle de placement de l'étape lue`)
  for (const p of ['position', 'inset', 'height', 'max-width', 'margin']) {
    assert.ok((bande.d[p] ?? '').endsWith('!important'), `étape ${etape} : ${p} de la bande ne l'emporte pas`)
  }
  for (const r of autres) for (const p of PLACEMENT) {
    assert.ok(!/!important/.test(r.d[p] ?? ''), `étape ${etape} : ${r.sel} { ${p}: ${r.d[p]} } passerait devant la bande`)
  }
  assert.equal(bande.d.position, 'relative !important', 'dans le flux de la scène : la carte commence sous elle')
  assert.equal(bande.d.inset, 'auto !important', 'aucun décalage d’étape ne la sort de sa bande')
  assert.equal(bande.d.height, 'var(--cal-statut-bande) !important')
  const hauteur = Object.assign({}, ...tel.filter((r) => r.sel.includes('#rp9-studio-scene:has(')).map((r) => declarations(r.corps)))['--cal-statut-bande']
  const texte = tel.find((r) => r.sel.endsWith('#rp9-studio-scene > .cal-coque-statut #rp9-status'))
  const t = declarations(texte.corps)
  const [hautTexte, basTexte] = t.padding.split(/\s+/).map((v) => Number.parseFloat(v))
  assert.equal(t['-webkit-line-clamp'], '2', 'deux lignes au plus')
  assert.ok(2 * Number.parseFloat(t['line-height']) + 2 * hautTexte + 1 <= Number.parseFloat(hauteur), `deux lignes dans ${hauteur} (${basTexte})`)
  const calque = tel.filter((r) => r.sel.endsWith('#rp9-studio-scene > .cal-coque-sur-carte')).map((r) => declarations(r.corps))
  assert.ok(calque.some((d) => d.top === 'var(--cal-statut-bande)'), 'les pièces de la carte partent du bas de la bande')
}
test('ACAL2114 — téléphone, étape Toit : la pastille a sa bande réservée, les pièces de la carte partent dessous', () => bandePastille('toit'))
test('ACAL2114 — téléphone, étape Panneaux : la pastille a sa bande réservée, les pièces de la carte partent dessous', () => bandePastille('panneaux'))
test('ACAL2114 — téléphone, étape Électrique : la pastille a sa bande réservée, les pièces de la carte partent dessous', () => bandePastille('electrique'))

// ACAL2118 (rejeu 12 puis 14, 390 × 664) — la poignée du tiroir (44 px au toucher par la règle `button { min-height: 44px }` de
// l'ERP) recouvrait « Voir les résultats » de 256 px² ; sa cible posée AU-DESSUS (-24 px) captait ensuite des touchers jusqu'à
// 14 px hors du tiroir (rejeu 14). Valeurs lues dans les VRAIES feuilles : la cible reste DANS le tiroir (jamais au-dessus du
// padding haut, jamais plus bas que la rangée suivante) pour le tiroir replié du mode guidé (rangée la plus serrée), ouvert, expert.
// Mutant : retirer le bloc ACAL2118 ⇒ hauteur 44 / marge -4 ⇒ rouge ; remettre `inset: -24px 0 0` ⇒ rouge.
const phoneRegles = () => reglesDesBlocs(feuille('calepinage/56-coque-responsive.css'), '@media (max-width: 639px)')
const deFin = (tel, fin) => Object.assign({}, ...tel.filter((r) => !r.sel.includes(':has(') && r.sel.trim().endsWith(fin)).map((r) => declarations(r.corps)))
const hautDuTiroir = (decl) => Number.parseFloat(String(decl.padding).split(/\s+/)[0])
// Rejeu 20 (ACAL1442) — DÉCISION FIGÉE AVANT (rejeu 12 et 14) : la poignée gardait 20 px dessinés (`min-height: 0`, `height: 20px`) et sa
// cible de 44 px était un `::after` qui débordait, sans toucher « Voir les résultats ». Un relecteur mesure la BOÎTE du contrôle
// (96 × 20) : un pseudo-élément ne se mesure pas. Décision actuelle : la poignée a une BOÎTE de 44 px de haut, qui monte dans le
// rembourrage haut du tiroir (marge haute négative) et s'arrête sur la rangée suivante (marge basse négative = écart entre rangées) :
// elle ne recouvre ni « Voir les résultats » ni le haut du tiroir, et le `::after` ne déborde plus de la boîte.
const etatsDuTiroir = (tel) => {
  const de = (fin) => deFin(tel, fin)
  const base = de("[data-tiroir='1'] .cal-tiroir-poignee")
  return [
    { nom: 'ouvert', poignee: base, tiroir: de("[data-tiroir='1']:not([hidden])") },
    { nom: 'replié', poignee: { ...base, ...de("[data-tiroir='1'][data-deplie='0'] .cal-tiroir-poignee") }, tiroir: { ...de("[data-tiroir='1']:not([hidden])"), ...de("[data-tiroir='1'][data-deplie='0']:not([hidden])") } },
  ]
}
test('ACAL2118 (rejeu 20) — téléphone : la poignée a une boîte de 44 px qui ne recouvre ni « Voir les résultats » ni le haut du tiroir', () => {
  const tel = phoneRegles()
  const cible = deFin(tel, "[data-tiroir='1'] .cal-tiroir-poignee::after")
  assert.equal(cible.inset, '0', 'plus de cible en ::after qui déborde de la boîte')
  for (const { nom, poignee, tiroir } of etatsDuTiroir(tel)) {
    assert.equal(Number.parseFloat(poignee.height), 44, `${nom} : boîte de 44 px de haut`)
    assert.equal(Number.parseFloat(poignee['min-height']), 44, `${nom} : la règle tactile de l’ERP ne la change pas`)
    const pad = hautDuTiroir(tiroir), gap = Number.parseFloat(tiroir['row-gap'])
    const haut = Number.parseFloat(poignee['margin-top']), bas = Number.parseFloat(poignee['margin-bottom'])
    assert.ok(Number.isFinite(pad) && Number.isFinite(gap), `${nom} : rembourrage et écart lus`)
    assert.ok(pad + haut >= 0, `${nom} : la boîte monte de ${-haut} px, le tiroir ne laisse que ${pad} px au-dessus`)
    assert.ok(bas + gap >= 0, `${nom} : la rangée suivante commence ${bas + gap} px sous la boîte (négatif = recouvrement)`)
  }
})

// ACAL2141 (R48-3) — après « Régler », le champ visé (la case de justification de la terre) a le focus posé par programme et
// la marque `data-champ-vise` (ouvrirChamp.js) : la coque lui donne l'anneau de ses boutons et liens, à `:focus` (`:focus-visible` ne s'allume pas après un clic), couleur par jeton.
test('ACAL2141 — le champ visé par « Régler » porte l’anneau de la coque, même focus posé par programme', () => {
  const feuille = regles(readFileSync(new URL('../../styles/calepinage/50-coque-atelier.css', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, ''))
  const anneau = feuille.filter((r) => r.sel.split(',').map((x) => x.trim()).includes(".cal-coque [data-champ-vise]:focus"))
    .map((r) => declarations(r.corps))
  assert.ok(anneau.length > 0, 'aucune règle pour le champ visé par « Régler »')
  const d = Object.assign({}, ...anneau)
  assert.equal(d.outline, '2px solid var(--ring)')
  const bouton = Object.assign({}, ...feuille.filter((r) => r.sel.split(',').map((x) => x.trim()).includes('.cal-coque button:focus-visible'))
    .map((r) => declarations(r.corps)))
  assert.deepEqual([d.outline, d['outline-offset']], [bouton.outline, bouton['outline-offset']])
})

test('ACAL2118 (rejeu 14, rejeu 20) — téléphone : la boîte de la poignée ne dépasse pas le haut du tiroir, même réduit à la poignée', () => {
  const tel = phoneRegles()
  // Tiroir ouvert / replié : le haut de la boîte est à `padding-top` + marge haute du bord du tiroir : jamais au-dessus.
  for (const { nom, poignee, tiroir } of etatsDuTiroir(tel)) {
    assert.ok(hautDuTiroir(tiroir) + Number.parseFloat(poignee['margin-top']) >= 0, `${nom} : la boîte dépasse le haut du tiroir`)
  }
  // Tiroir réduit à la poignée seule (étape Toit, tracé en cours) : 44 px, la boîte le remplit, sans marge ni rembourrage haut.
  const reduit = tel.filter((r) => r.sel.includes(':has('))
  const tiroir = Object.assign({}, ...reduit.filter((r) => r.sel.trim().endsWith("[data-tiroir='1'][data-deplie='0']:not([hidden])")).map((r) => declarations(r.corps)))
  const poignee = Object.assign({}, ...reduit.filter((r) => r.sel.trim().endsWith('.cal-tiroir-poignee')).map((r) => declarations(r.corps)))
  const hauteur = Object.assign({}, ...reduit.filter((r) => /\)\s*$/.test(r.sel.trim()) && declarations(r.corps)['--cal-tiroir']).map((r) => declarations(r.corps)))
  assert.equal(hauteur['--cal-tiroir'], '44px', 'tiroir réduit : 44 px, la hauteur de la boîte')
  assert.equal(String(tiroir.padding).split(/\s+/)[0], '0', 'tiroir réduit : aucun rembourrage haut')
  assert.equal(Number.parseFloat(poignee.margin), 0, 'tiroir réduit : la boîte ne monte ni ne descend')
})

/* ACAL2062 (rejeu 15, restes) — `text-red-300` (#fca5a5) est un rose pâle : 1,90:1 sur le blanc du thème clair,
   illisible. Un refus du calepinage se peint au jeton `--cal-refus` (clair #c2410c, sombre #f26b5b). Garde de CLASSE :
   aucune source du calepinage ne rappelle `text-red-300`, sauf les emplacements à fond TOUJOURS sombre prouvés
   ci-dessous (liste fermée ; vide : tout le calepinage se pose sur `bg-card` / `--cal-surface`, qui suivent le thème). */
const FOND_TOUJOURS_SOMBRE = [] // [{ fichier: 'chemin/relatif/au/calepinage', preuve: 'fond et valeurs dans les deux thèmes' }]

function sourcesCalepinage(dossier = new URL('./', import.meta.url), sortie = []) {
  return import('node:fs').then(async ({ readdirSync }) => {
    for (const e of readdirSync(dossier, { withFileTypes: true })) {
      const chemin = new URL(e.name + (e.isDirectory() ? '/' : ''), dossier)
      if (e.isDirectory()) await sourcesCalepinage(chemin, sortie)
      else if (/\.(jsx?|tsx?)$/.test(e.name) && !/\.test\./.test(e.name)) sortie.push(chemin)
    }
    return sortie
  })
}

test('ACAL2062 : aucun refus du calepinage en text-red-300 (illisible en thème clair)', async () => {
  const racine = new URL('./', import.meta.url).pathname
  const permis = new Set(FOND_TOUJOURS_SOMBRE.map((p) => p.fichier))
  const fautifs = []
  for (const u of await sourcesCalepinage()) {
    const rel = u.pathname.slice(racine.length)
    if (permis.has(rel)) continue
    if (/(?<![\w-])text-red-300(?![\w-])/.test(readFileSync(u, 'utf8'))) fautifs.push(rel)
  }
  assert.deepEqual(fautifs, [], `text-red-300 (contraste 1,9:1 sur blanc) dans : ${fautifs.join(' | ')}`)
})

test('ACAL2062 : --cal-refus se lit (≥ 4,5:1) sur la surface et le papier du calepinage, clair ET sombre', () => {
  // Valeurs RÉELLES de la feuille des jetons (pas une copie) : la racine `.cal-coque` en clair, `.dark .cal-coque` en sombre.
  const valeurs = (racine) => Object.assign({}, ...jetons()
    .filter((r) => r.sel.split(',').map((x) => x.trim()).includes(racine)).map((r) => declarations(r.corps)))
  const rgb = (v) => { const c = [...enRgb(v).matchAll(/\d+/g)].slice(0, 3).map((m) => Number(m[0])); assert.equal(c.length, 3, v); return c }
  const lum = (c) => c.map((v) => v / 255).map((s) => (s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4))
    .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0)
  const ratio = (a, b) => { const [h, l] = [lum(a), lum(b)].sort((x, y) => y - x); return (h + 0.05) / (l + 0.05) }
  for (const [theme, racine] of [['clair', '.cal-coque'], ['sombre', '.dark .cal-coque']]) {
    const t = { ...valeurs('.cal-coque'), ...(racine === '.cal-coque' ? {} : valeurs(racine)) }
    assert.ok(t['--cal-refus'], `${theme} : --cal-refus défini`)
    for (const fond of ['--cal-surface', '--cal-papier']) {
      const c = ratio(rgb(t['--cal-refus']), rgb(t[fond]))
      assert.ok(c >= 4.5, `${theme} : --cal-refus sur ${fond} = ${c.toFixed(2)}`)
    }
  }
  assert.ok(ratio([252, 165, 165], [255, 255, 255]) < 4.5, 'preuve : text-red-300 sur blanc échoue (1,90:1)')
})

/* Lot 50 (rejeu 17) — contraste (WCAG) du doré servi en thème clair : texte doré contre papier, surface et surface-2. */
const luminanceWcag = (rgb) => {
  const [r, g, b] = rgb.map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrasteWcag = (a, b) => { const [x, y] = [luminanceWcag(a), luminanceWcag(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
const canauxRgb = (v) => /rgb\(\s*(\d+)\s+(\d+)\s+(\d+)\s*\)/.exec(v)?.slice(1).map(Number)

test('lot 50 : le doré servi en thème clair (lien « Ce qui manque encore ») atteint 4,5:1 sur papier, surface et surface-2', () => {
  const source = readFileSync(new URL(`../../styles/calepinage/${FEUILLE_JETONS}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const clair = Object.assign({}, ...regles(source).filter((r) => r.sel.replace(/\s+/g, ' ').startsWith('.cal-coque, .cliste')).map((r) => declarations(r.corps)))
  const sombre = Object.assign({}, ...regles(source).filter((r) => r.sel.startsWith('.dark .cal-coque')).map((r) => declarations(r.corps)))
  const lien = canauxRgb(clair['--cal-lien-or'] || '')
  assert.ok(lien, 'jeton --cal-lien-or absent du thème clair')
  for (const fond of ['--cal-papier', '--cal-surface', '--cal-surface-2']) {
    const c = contrasteWcag(lien, canauxRgb(clair[fond]))
    assert.ok(c >= 4.5, `${fond} : ${c.toFixed(2)}:1 < 4,5:1`)
  }
  assert.equal(sombre['--cal-lien-or'], 'var(--primary)', 'le thème sombre garde le doré du thème')
})

test('lot 50 : la classe `text-primary` du calepinage lit le jeton', () => {
  const dossier = new URL('../../styles/calepinage/', import.meta.url)
  const rs = regles(readFileSync(new URL('50-coque-atelier.css', dossier), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''))
  const lien = rs.filter((r) => r.sel.endsWith('.text-primary')).map((r) => declarations(r.corps).color)
  assert.ok(lien.includes('var(--cal-lien-or)'), `règle de lien absente : ${lien.join(' | ')}`)
})

test('Rejeu 17 : la boussole N / S se lit (≥ 4,5:1, lettres sur fond) en thème clair ET sombre', () => {
  // Couleurs SERVIES par thème : la cascade des règles de la boussole (roofbuilder.css puis 50-coque-atelier.css), chaque
  // var(--…) résolue contre les jetons réels du thème (feuille des jetons de l'atelier, puis jetons globaux de l'ERP).
  const lireCss = (chemin) => regles(readFileSync(new URL(chemin, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''))
  const globaux = lireCss('../../design/tokens.css')
  const decl = (liste, racine) => Object.assign({}, ...liste
    .filter((r) => r.sel.split(',').map((x) => x.trim()).includes(racine)).map((r) => declarations(r.corps)))
  const pose = (liste, sels) => liste.filter((r) => sels.includes(r.sel)).map((r) => declarations(r.corps))
  const regsBoussole = [...lireCss('../../styles/roofbuilder.css'), ...lireCss('../../styles/calepinage/50-coque-atelier.css')]
  const servi = (prop, theme) => Object.assign({}, ...pose(regsBoussole, ['.rp9-host .rp9-compass', '.rp9-host.cal-coque .rp9-compass', '.rp9-host .rp9-compass-arrow', '.rp9-host.cal-coque .rp9-compass-arrow']))[prop]
  const lum = (c) => c.map((v) => v / 255).map((s) => (s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4))
    .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0)
  const ratio = (a, b) => { const [h, l] = [lum(a), lum(b)].sort((x, y) => y - x); return (h + 0.05) / (l + 0.05) }
  for (const [theme, rac, racG] of [['clair', '.cal-coque', ':root'], ['sombre', '.dark .cal-coque', '.dark']]) {
    const jt = { ...decl(jetons(), '.cal-coque'), ...(theme === 'clair' ? {} : decl(jetons(), rac)) }
    const gl = { ...decl(globaux, ':root'), ...(theme === 'clair' ? {} : decl(globaux, racG)) }
    const rp = Object.assign({}, ...pose(lireCss('../../styles/roofbuilder.css'), ['.rp9-host']))
    const resoudre = (v, garde = 0) => {
      assert.ok(garde < 8, `boucle de jetons : ${v}`)
      const m = /^var\((--[\w-]+)\)$/.exec(String(v).trim())
      if (!m) return String(v).trim()
      const suite = jt[m[1]] ?? rp[m[1]] ?? gl[m[1]]
      assert.ok(suite, `${theme} : jeton ${m[1]} introuvable`)
      return resoudre(suite, garde + 1)
    }
    const rgb = (v) => { const c = [...enRgb(v).matchAll(/[\d.]+/g)].map((m) => Number(m[0])); assert.ok(c.length >= 3, v); return c }
    const fond = rgb(resoudre(servi('background', theme)))
    const lettres = rgb(resoudre(servi('color', theme)))
    const alpha = fond.length > 3 ? fond[3] : 1
    // Le fond peut être translucide : on le pose sur le pire des deux extrêmes (carte blanche, carte noire).
    const sur = (base) => fond.slice(0, 3).map((v, i) => v * alpha + base * (1 - alpha))
    const pire = Math.min(ratio(lettres.slice(0, 3), sur(255)), ratio(lettres.slice(0, 3), sur(0)))
    assert.ok(pire >= 4.5, `${theme} : lettres N / S sur le fond de la boussole = ${pire.toFixed(2)}:1`)
  }
})

/* ACAL2143 (rejeu 18) — l'alerte « À régler : l'obstacle … est hors du toit » (`#rp9-hors-toit`, posée par objetsSite.ts dans la
   rangée Obstacles de `#rp9-config`) reste visible en GUIDÉ à l'étape Toit, où la maquette masque le reste de cette rangée.
   Cascade jouée (jsdom, `matches`) : un élément est masqué si une règle `display: none` de 51-etape-toit.css le vise, lui ou un parent. */
test('ACAL2143 — en guidé, à l’étape Toit, l’alerte « hors du toit » se lit ; la rangée Obstacles reste rangée', async () => {
  const { JSDOM } = await import('jsdom')
  const caches = regles(feuille('calepinage/51-etape-toit.css')).filter((r) => declarations(r.corps).display?.startsWith('none'))
  const selecteurs = caches.flatMap((r) => {
    const morceaux = []; let prof = 0; let debut = 0
    for (let i = 0; i < r.sel.length; i++) {
      if (r.sel[i] === '(') prof++; else if (r.sel[i] === ')') prof--
      else if (r.sel[i] === ',' && prof === 0) { morceaux.push(r.sel.slice(debut, i)); debut = i + 1 }
    }
    return [...morceaux, r.sel.slice(debut)].map((s) => s.trim()).filter(Boolean)
  })
  const vue = (avance, alerte) => new JSDOM(`<div class="cal-coque" data-avance="${avance}" data-etape="toit"><div id="rp9-config">` +
    '<div><span>Obstacles</span><button id="rp9-obstacle"></button><div id="rp9-env-panel"></div>' +
    `<div id="rp9-hors-toit"${alerte ? '' : ' hidden'}><p role="alert">À régler</p></div><details id="rp9-objets-site"></details></div>` +
    '<div id="rp9-obs-edit"></div></div></div>').window.document
  const masque = (doc, id) => {
    for (let el = doc.getElementById(id); el; el = el.parentElement) if (selecteurs.some((s) => el.matches(s))) return true
    return false
  }
  const guide = vue(0, true)
  assert.equal(masque(guide, 'rp9-hors-toit'), false, 'guidé : l’alerte doit se lire')
  assert.equal(masque(guide, 'rp9-obstacle'), true, 'guidé : le bouton de la rangée Obstacles reste rangé (maquette)')
  assert.equal(masque(guide, 'rp9-env-panel'), true, 'guidé : les objets du site restent rangés (maquette)')
  assert.equal(masque(vue(0, false), 'rp9-obstacle'), true, 'guidé sans alerte : la rangée reste masquée')
  assert.equal(masque(vue(1, true), 'rp9-hors-toit'), false, 'avancé : l’alerte se lit')
})

/* Lot 50 h — « Aucun panneau ne tient sur ce toit… » se lit en entier : sur les cartes de taille, chaque morceau de la ligne est
   en `nowrap` (les chiffres restent d'un bloc), mais le morceau sans chiffre (la phrase) se replie : aucun nowrap, aucune ellipse,
   aucun overflow caché, et il peut rétrécir (`min-width: 0`). */
test('la phrase « Aucun panneau ne tient… » d\'une carte de taille se replie, jamais coupée (52-etape-panneaux.css)', () => {
  const feuille = readFileSync(new URL('../../styles/calepinage/52-etape-panneaux.css', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
  const de = (sel) => Object.assign({}, ...regles(feuille).filter((r) => r.sel === sel).map((r) => declarations(r.corps)))
  const phrase = de('.cal-coque .cal-pan-option-ligne > .cal-pan-seg-phrase')
  assert.equal(phrase['white-space'], 'normal')
  assert.equal(phrase['overflow-wrap'], 'anywhere')
  assert.equal(phrase['min-width'], '0')
  for (const interdit of ['text-overflow', '-webkit-line-clamp', 'line-clamp', 'height', 'max-height']) assert.equal(phrase[interdit], undefined, interdit)
  assert.notEqual(phrase.overflow, 'hidden')
  // La règle des chiffres (nowrap) doit rester MOINS spécifique que celle de la phrase : (0,2,1) contre (0,3,0).
  assert.equal(de('.cal-coque .cal-pan-option-ligne > span')['white-space'], 'nowrap')
})

// ACAL2029 — « valeurs du dernier calcul, hors ligne » est une phrase de la carte résumé (`cal-pan-puce-phrase`) : à 1440, 820
// et 390, AUCUNE règle du module ne la sort du flux de la carte (ni `position` ni décalage) ; au téléphone elle prend sa rangée.
// Carte repliée, « hors ligne » s'ajoute aux valeurs de la poignée : une ligne de 16 px, la boîte de 44 px reste (ACAL2118).
test('ACAL2029 : la phrase « hors ligne » reste dans le flux de la carte à toutes les largeurs ; la poignée garde une ligne', async () => {
  const { readdirSync } = await import('node:fs')
  const dossier = new URL('../../styles/calepinage/', import.meta.url)
  const visent = readdirSync(dossier).filter((f) => f.endsWith('.css')).flatMap((f) => regles(feuille(`calepinage/${f}`))
    .filter((r) => r.sel.split(',').some((s) => /cal-pan-puce-phrase(?![\w-])[^)]*$/.test(s)))
    .map((r) => ({ f, sel: r.sel, d: declarations(r.corps) })))
  assert.ok(visent.length >= 3, `règles de la phrase lues : ${visent.length}`)
  for (const { f, sel, d } of visent) {
    assert.ok([undefined, 'static', 'relative'].includes(d.position), `${f} › ${sel} : position ${d.position}`)
    for (const decale of ['inset', 'top', 'left', 'right', 'bottom', 'transform']) assert.equal(d[decale], undefined, `${f} › ${sel} : ${decale}`)
  }
  assert.equal(auTelephone(".rp9-host.cal-coque[data-expert='0'] .cal-coque-sur-carte .cal-pan-puce > p.cal-pan-puce-phrase").flex, '1 0 100%')
  const resume = auTelephone('.cal-coque .cal-tiroir-resume')
  assert.deepEqual([resume['white-space'], resume['line-height']], ['nowrap', '16px'])
})

test('F29-1 : les bornes « 8 h » / « 16 h » du curseur du soleil ne se cassent jamais (insécables, sans rétrécir)', () => {
  const bornes = valeursFeuille(feuille('calepinage/52-etape-panneaux.css'), '.cal-coque .cal-pan-curseur-tete > span')
  assert.equal(bornes['white-space'], 'nowrap')
  assert.equal(bornes.flex, 'none')
})

// Lot 69 (390 × 844) — la ligne « 12 panneaux · 8,52 kWc · … » du bandeau passait sur trois lignes (quatre lignes de texte avec
// le nom) : au téléphone elle tient sur UNE ligne en « … », comme le nom (Y-5). Les bornes du curseur du soleil
// ne se touchent plus (« 5 h21 juin · 12 h19 h ») : un écart de 8 px les sépare.
test('Lot 69 : téléphone, sous-titre et nom du projet sur une ligne ; bornes du curseur du soleil espacées', () => {
  const sous = Object.assign({}, auTelephone('.cal-coque .cal-projet-sous-titre'), auTelephoneFin('.cal-coque .cal-projet-sous-titre'))
  // Y-5 : une seule ligne (remplace les deux lignes du constat 12) ; la puissance se relit à l'étape Panneaux.
  assert.deepEqual([sous['white-space'], sous.overflow, sous['text-overflow'], sous['-webkit-line-clamp']], ['nowrap', 'hidden', 'ellipsis', undefined])
  assert.equal(auTelephone('.cal-coque .cal-projet-titre')['white-space'], 'nowrap')
  const tete = valeursFeuille(feuille('calepinage/52-etape-panneaux.css'), '.cal-coque .cal-pan-curseur-tete')
  assert.equal(tete.gap, '8px')
})

/* ACAL2155 — la mention « Provisoire » d'une carte de Documents passe à la ligne ; le motif d'indisponibilité reste sur une ligne.
   Calcul 1440 × 900 : colonne des cartes 580 px, moins 2 px de marge, 6 + 13 de rembourrage, vignette 66, deux écarts de 14, bouton de
   téléchargement ≈ 44 : ≈ 400 px de texte pour 35 caractères à 12 px (≈ 215 px) : une ligne, la carte garde ses 109 px.
   Les rangées restent bornées à minmax(min-content, 148px) sous cinq cartes. Mutant : retirer la règle .cdoc-carte-mention. */
test('ACAL2155 : la mention provisoire d’une carte de documents passe à la ligne, le motif reste tronqué', () => {
  const src = feuille('calepinage/55-etape-documents.css')
  const mention = valeursFeuille(src, '.cdoc-carte-motif.cdoc-carte-mention')
  assert.equal(mention['white-space'], 'normal')
  assert.equal(mention['text-overflow'], 'clip')
  assert.equal(valeursFeuille(src, '.cdoc-carte-motif')['white-space'], 'nowrap')
  const texte = 580 - 2 - (6 + 13) - 66 - 2 * 14 - 44
  assert.ok(texte >= 35 * 6.2, `texte disponible ${texte} px pour la mention`)
  assert.equal(valeursFeuille(src, '.cdoc-cartes:not(:has(> :nth-child(5)))')['grid-auto-rows'], 'minmax(min-content, 148px)')
})

/* Lot 69 (tablette-telephone) — au doigt, le champ Longueur / Largeur remplit sa boîte de 44 px. Mutant : retirer la règle. */
test('Lot 69 : au doigt, les champs Longueur / Largeur de l’étape Toit mesurent 44 px de haut', () => {
  const src = feuille('calepinage/56-coque-responsive.css')
  const i = src.indexOf('@media (pointer: coarse) {\n  .cal-coque .cal-toit-saisie input')
  assert.ok(i >= 0, 'bloc au doigt absent')
  const r = regles(src.slice(src.indexOf('{', i) + 1)).find((x) => x.sel === '.cal-coque .cal-toit-saisie input')
  assert.equal(declarations(r.corps)['min-height'], '44px')
})

test('ACAL1311 : à 390 px chaque ligne de Démarrage rapide (réglages) est une carte empilée, l’en-tête de colonnes est masqué', () => {
  const src = feuille('calepinage/56-coque-responsive.css')
  const tel = src.slice(src.indexOf('@media (max-width: 639px)', src.indexOf('ACAL1311 (retour d')))
  const ligne = valeursFeuille(tel, '.cal-reglages .cal-dr-ligne')
  assert.equal(ligne.display, 'flex')
  assert.equal(ligne['flex-direction'], 'column')
  assert.equal(valeursFeuille(tel, '.cal-reglages .cal-dr-entete').display, 'none')
  assert.equal(valeursFeuille(tel, '.cal-reglages .cal-dr-case')['min-height'], '44px')
  const ordres = ['nom', 'valeur', 'source', 'etat', 'case'].map((c) => valeursFeuille(tel, `.cal-reglages .cal-dr-${c}`).order)
  assert.deepEqual(ordres, ['1', '2', '3', '4', '5'])
})

test('Réglages › Systèmes de fixation : à 390 px chaque composant est une carte empilée, champs pleine largeur de 44 px', () => {
  const src = feuille('calepinage/56-coque-responsive.css')
  const tel = src.slice(src.lastIndexOf('@media (max-width: 639px)'))
  const carte = valeursFeuille(tel, '.cal-fx-composants .cal-fx-composant.grid')
  assert.equal(carte.display, 'flex')
  assert.equal(carte['flex-direction'], 'column')
  assert.equal(valeursFeuille(tel, '.cal-fx-composants')['min-width'], '0')
  const champ = valeursFeuille(tel, '.cal-fx-composants .cal-fx-composant :is(input, select)')
  assert.equal(champ.width, '100%')
  assert.equal(champ['min-height'], '44px')
  assert.equal(valeursFeuille(tel, '.cal-fx-composants .cal-fx-composant .cal-fx-vide').display, 'none')
})

// Lot 69 (recouvrements, tablette 1 180 × 820) — la règle de chaque bloc, lue dans la feuille.
const blocTablette69 = () => {
  const src = feuille('calepinage/56-coque-responsive.css')
  const entete = '@media (min-width: 1024px) and (max-width: 1279px) and (min-height: 600px) {'
  const debut = src.lastIndexOf(entete)
  assert.ok(debut >= 0, 'bloc tablette du lot 69 absent')
  return src.slice(debut + entete.length, src.indexOf('\n}\n', debut))
}

test('lot 69 : à la tablette, le corps du panneau garde en fin de défilement la hauteur du pied collé (87 px + air)', () => {
  const d = valeursFeuille(blocTablette69(), '.cal-coque .cal-panneau-etape-corps')
  assert.ok(px(d['padding-bottom']) >= 87, 'fin de défilement ≥ hauteur du pied')
})

test('lot 69 : à la tablette, la puce Panneaux rend la place du zoom et revient à la ligne (rien ne passe dessous)', () => {
  const bloc = blocTablette69()
  const puce = valeursFeuille(bloc, '.cal-coque .cal-coque-sur-carte .cal-pan-puce')
  assert.equal(puce['max-width'], 'calc(100% - 106px)')
  assert.equal(puce['white-space'], 'normal')
  assert.equal(puce['flex-wrap'], 'wrap')
  assert.equal(valeursFeuille(bloc, '.cal-coque .cal-coque-sur-carte .cal-pan-puce > *')['min-width'], '0')
})

test('lot 69 : à la tablette, les cartes « Mois par mois » et « Du soleil au réseau » prennent la hauteur de leur contenu', () => {
  const bloc = blocTablette69()
  const milieu = valeursFeuille(bloc, ".cal-coque[data-expert='0'] .cal-res-milieu")
  assert.equal(milieu['max-height'], 'none')
  assert.equal(milieu['grid-template-rows'], 'none')
  assert.equal(valeursFeuille(bloc, ".cal-coque[data-expert='0'] .cal-res-milieu > .cal-res-carte").overflow, 'visible')
})

test('lot 69 : au doigt (640 px et plus) chaque petite cible a une zone de 44 px en ::after, sans agrandir le dessin', () => {
  const src = feuille('calepinage/56-coque-responsive.css')
  const entete = '@media (pointer: coarse) and (min-width: 640px) {'
  const debut = src.lastIndexOf(entete)
  assert.ok(debut >= 0, 'bloc au doigt absent')
  const bloc = src.slice(debut + entete.length, src.indexOf('\n}\n', debut))
  const cibles = ['.cal-coque .cal-etat-bandeau .cal-etat-resync', '.cal-coque .cal-etat-reference', '.cal-coque .cdoc-ligne-plus',
    ".cal-coque .cal-res-lien[data-tuile='pourquoi']", '.cal-coque .cal-cible-tactile']
  const zone = regles(bloc).find((r) => r.sel.split(',').map((x) => x.trim()).includes(`${cibles[0]}::after`))
  assert.ok(zone, 'zone ::after')
  const sels = zone.sel.split(',').map((x) => x.trim())
  for (const c of cibles) assert.ok(sels.includes(`${c}::after`), `${c}::after`)
  const d = declarations(zone.corps)
  assert.equal(d.height, '44px')
  assert.equal(d['min-width'], '44px')
  assert.equal(d.position, 'absolute')
})

test('lot 69 : « Ensoleillement de chaque panneau » allumé est un texte plein (maquette v2), éteint il garde son pointillé', () => {
  const src = feuille('calepinage/56-coque-responsive.css')
  const fin = src.slice(src.lastIndexOf(".cal-coque .cal-pan-legende-titre[aria-pressed='true']"))
  assert.equal(valeursFeuille(fin, ".cal-coque .cal-pan-legende-titre[aria-pressed='true']")['text-decoration'], 'none')
  const eteint = valeursFeuille(feuille('calepinage/52-etape-panneaux.css'), ".cal-coque .cal-pan-legende-titre[aria-pressed='false']")['text-decoration']
  assert.ok(eteint.includes('dotted'), `soulignement attendu pointillé, lu : ${eteint}`)
})

test('lot 69 : en mode guidé, la règle qui masque les rangées du constructeur épargne le décor de la vue client', () => {
  const src = feuille('calepinage/50-coque-atelier.css')
  const masquante = regles(src).find((r) => /data-avance='0'\]\s+\.cal-coque-scene\s*>\s*:not\(#rp9-search\)/.test(r.sel))
  assert.ok(masquante, 'la règle des rangées masquées de la scène est introuvable')
  assert.equal(valeursFeuille(`${masquante.sel} {${masquante.corps}}`, masquante.sel).display, 'none')
  // Le décor (`.cal-client-decor`, enfant de la scène) ne doit PAS être masqué : sinon fond beige, sans ciel ni soleil.
  assert.ok(masquante.sel.includes(':not(.cal-client-decor)'), 'le décor client est masqué par la règle des rangées du constructeur')
  const decor = valeursFeuille(feuille('calepinage/58-telephone.css'), '.cal-client-decor')
  assert.equal(decor.position, 'absolute')
  assert.equal(decor['z-index'], 'var(--z-derriere)')
  assert.notEqual(decor.display, 'none')
})

/* Lot 70 — « Nouveau calepinage » à 390 px : le pied d'action (Créer / Annuler) reste collé au bas de la zone qui défile, sous 640 px,
   avec des cibles de 44 px. Les valeurs sont LUES par l'analyseur de feuille. Mutant : `position: static`, ou bloc hors d'un @media (max-width: 639px). */
test('lot 70 : sous 640 px le pied d’action de « Nouveau calepinage » est collé en bas, cibles de 44 px, dans le bloc téléphone', () => {
  const source = readFileSync(new URL('../../styles/calepinage/56-coque-responsive.css', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\r\n/g, '\n')
  const regs = regles(source)
  const pied = regs.filter((r) => r.sel === '.cal-nouveau-actions').map((r) => declarations(r.corps))
  assert.equal(pied.length, 1)
  assert.equal(pied[0].position, 'sticky')
  assert.equal(pied[0].bottom, '0')
  const boutons = regs.filter((r) => r.sel === '.cal-nouveau-actions button').map((r) => declarations(r.corps))
  assert.equal(boutons.length, 1)
  assert.equal(boutons[0]['min-height'], '44px')
  // Le lot 69 a ajouté après lui des blocs tablette et « au doigt » : le pied n'est plus dans le dernier @media,
  // mais il reste dans un bloc téléphone et aucune autre règle de la feuille ne le reprend (pied.length === 1).
  const posPied = source.indexOf('.cal-nouveau-actions {')
  assert.ok(posPied >= 0, 'la règle du pied est absente de la feuille')
  const englobant = source.slice(source.lastIndexOf('@media', posPied))
  assert.equal(englobant.split('{')[0].replace(/\s+/g, ' ').trim(), '@media (max-width: 639px)')
})

/* Lot 69 (ACAL1829, police) — le titre d'une carte de l'étape Panneaux (« Couvrir la facture ») se rendait en « Noto Sans
   Arabic » 16 px : les règles du calepinage lisaient la pile GLOBALE `--font-display` (`design/tokens.css`, Noto Sans Arabic
   en tête pour l'arabe, NTI18N7) au lieu de la police titre de l'atelier (`--cal-police-titre`, Archivo en tête puis Noto
   Sans Arabic, ACAL1941). La source corrigée : chaque police de titre du module lit `--cal-police-…`, `--font-display` n'y
   est plus qu'un repli ; l'arabe reste servi, en deuxième, par la pile du jeton. */
const FEUILLES_POLICE = ['50-coque-atelier.css', '51-etape-toit.css', '52-etape-panneaux.css', '53-etape-electrique.css',
  '54-etape-resultats.css', '55-etape-documents.css', '56-coque-responsive.css', '57-liste.css', '58-telephone.css']
const REPLI_POLICE = /var\(--cal-police-[a-z-]+,\s*var\(--font-display(?:,\s*[a-z]+)?\)\)/g

test('ACAL1829 : aucune police du calepinage ne lit --font-display en tête (Noto Sans Arabic passait devant Archivo)', () => {
  const fautives = []
  for (const nom of FEUILLES_POLICE) {
    for (const { sel, corps } of regles(feuille(`calepinage/${nom}`))) {
      for (const [prop, val] of Object.entries(declarations(corps))) {
        if ((prop === 'font' || prop === 'font-family') && val.replace(REPLI_POLICE, '').includes('--font-display')) {
          fautives.push(`${nom} › ${sel.trim()} › ${prop}: ${val}`)
        }
      }
    }
  }
  assert.deepEqual(fautives, [])
})

test('ACAL1829 : le titre et le chiffre d’une carte Panneaux lisent la police titre (Archivo d’abord, l’arabe en repli)', () => {
  const src = feuille('calepinage/52-etape-panneaux.css')
  for (const sel of ['.cal-coque .cal-pan-option-nom', '.cal-coque .cal-pan-option-ligne b']) {
    assert.equal(valeursFeuille(src, sel)['font-family'], 'var(--cal-police-titre, var(--font-display))', sel)
  }
  const pile = /--cal-police-titre:\s*([^;]+);/.exec(feuille(`calepinage/${FEUILLE_JETONS}`))
  assert.ok(pile, '--cal-police-titre absent de la feuille des jetons')
  const polices = pile[1].split(',').map((p) => p.trim().replace(/['"]/g, ''))
  assert.equal(polices[0], 'Archivo')
  assert.ok(polices.includes('Noto Sans Arabic'), 'Noto Sans Arabic doit rester dans la pile (l’arabe)')
})

// Bloc de FIN de feuille (lot 69) : requête écrite « all and … », hors du « dernier bloc (max-width: 639px) » lu par d'autres tests.
const auTelephoneFin = (selecteur) => Object.assign({}, ...reglesDesBlocs(feuille('calepinage/56-coque-responsive.css'),
  '@media all and (max-width: 639px)').filter((r) => r.sel === selecteur).map((r) => declarations(r.corps)))

// Lot 69 (parcours 390 × 844, constats 6a, 6b, 12) — le paragraphe « Site non localisé » est un enfant DIRECT du contenu du bandeau
// (ToitureDesign.jsx) : Y-1, il se lit en entier (ni borne ni débordement caché), à toutes les étapes ; la pastille des chaînes ne rogne plus son
// contenu ; la barre d'actions de l'étape Électrique passe à la ligne au lieu de défiler. Mutant : retirer le bloc de fin de feuille.
test('Lot 69 : téléphone, « Site non localisé » jamais tranché, pastille des chaînes entière, barre d’actions à la ligne', () => {
  const alerte = auTelephoneFin(".cal-coque .cal-coque-alertes[data-deplie='0'] .cal-coque-alertes-contenu > p:not(.sr-only):not([role='alert'])")
  assert.equal(alerte['-webkit-line-clamp'], undefined)
  assert.equal(alerte.overflow, 'visible')
  assert.equal(alerte['line-height'], '20px')
  const pastille = auTelephoneFin(".cal-coque.cal-coque[data-etape='electrique'] .cal-coque-sur-carte .cel-pastille")
  assert.equal(pastille.height, 'auto')
  assert.equal(pastille.overflow, 'visible')
  const barre = auTelephoneFin(".cal-coque.cal-coque[data-etape='electrique'] .cal-coque-sur-carte .cel-barre-outils")
  assert.equal(barre['flex-wrap'], 'wrap')
  assert.equal(barre.overflow, 'visible')
})

// ACAL1807 — fenêtre courte (390 × 664) : la puce du soleil ne garde que son pictogramme de 44 × 44 (libellé lu par aria-label) ;
// lecteur et légende sont repliés d'emblée par le placement (voir BandeauxCoque.test.jsx). Mutant : retirer le bloc de fin de feuille.
test('ACAL1807 : fenêtre courte, la puce du soleil est un pictogramme de 44 px qui ne couvre qu’un coin de la carte', () => {
  const entete = '@media all and (max-width: 639px) and (max-height: 700px)'
  const fin = reglesDesBlocs(feuille('calepinage/56-coque-responsive.css'), entete)
  const puce = Object.assign({}, ...fin.filter((r) => r.sel === ".cal-coque[data-pl-puce='posee'] .cal-carte-soleil > .cal-soleil-puce").map((r) => declarations(r.corps)))
  assert.deepEqual([puce.width, puce.padding], ['44px', '0'])
  const libelle = Object.assign({}, ...fin.filter((r) => r.sel === ".cal-coque[data-pl-puce='posee'] .cal-carte-soleil > .cal-soleil-puce > span").map((r) => declarations(r.corps)))
  assert.deepEqual([libelle.width, libelle.height, libelle.overflow], ['1px', '1px', 'hidden'])
})

// ACAL1286 — 1 440 × 900, étape Panneaux : 8 tailles de texte pour un plafond de 7. Les maquettes v2 portent 12, 13, 14, 15, 16, 20
// et 24 px ; seule la mention « Jeu de réglages » (#rp9-jeu-reglages) était à 11 px : elle prend les 12 px de la ligne d'état.
test('ACAL1286 : la mention du jeu de réglages est à 12 px (la taille de la ligne d’état), plus à 11 px', () => {
  const coque = feuille('calepinage/50-coque-atelier.css')
  assert.equal(valeursFeuille(coque, '.cal-coque .cal-coque-statut #rp9-jeu-reglages')['font-size'], '0.75rem')
  assert.equal(valeursFeuille(coque, '.cal-coque .cal-coque-statut #rp9-status')['font-size'], '0.75rem')
})
