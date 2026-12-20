// VX194(a) — plancher visuel WCAG 2.2 : tout texte accent (variant `link` de
// Button, utilitaires `text-primary-text`/`text-warning-text`) doit atteindre
// ≥ 4.5:1 (SC 1.4.3) CLAIR ET SOMBRE. Test en CALCUL PUR (0 dépendance —
// formule WCAG officielle + conversion OKLCH->sRGB, les deux vérifiées ci-
// dessous contre des valeurs connues) sur les mêmes couleurs que
// `design/tokens.css` — un changement de token qui casse le contraste fait
// échouer CE test avant tout rendu visuel.
// Exécuté en CI : node --test src/ui/contrast.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// ── Conversion OKLCH -> sRGB (algorithme Björn Ottosson, référence CSS Color
// 4). Utilisée pour les tokens du thème SOMBRE, définis en oklch() dans
// tokens.css. ────────────────────────────────────────────────────────────
function oklchToSrgb(L, C, H) {
  const hRad = (H * Math.PI) / 180
  const a = C * Math.cos(hRad)
  const b = C * Math.sin(hRad)
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b
  const s_ = L - 0.0894841775 * a - 1.291485548 * b
  const l = l_ ** 3
  const m = m_ ** 3
  const s = s_ ** 3
  const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
  const bl = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
  const toSrgb = (c) => {
    const clamped = Math.max(0, Math.min(1, c))
    return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055
  }
  return [r, g, bl].map((c) => Math.round(toSrgb(c) * 255))
}

function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

// Luminance relative + ratio de contraste — formule WCAG 2.x officielle.
function relLum([r, g, b]) {
  const f = (c) => {
    const cs = c / 255
    return cs <= 0.03928 ? cs / 12.92 : ((cs + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
function contrastRatio(rgbA, rgbB) {
  const [hi, lo] = [relLum(rgbA), relLum(rgbB)].sort((a, b) => b - a)
  return (hi + 0.05) / (lo + 0.05)
}

const AA_TEXT = 4.5

// ── Sanity check du convertisseur OKLCH : valeurs déjà documentées en
// commentaire dans tokens.css (ex. `--color-nuit: oklch(15.7% 0.0388
// 271.18); /* #070b1d */`) — si ce test casse, le convertisseur est faux,
// pas les tokens. ──────────────────────────────────────────────────────
test('oklchToSrgb : concorde avec les hex déjà documentés dans tokens.css', () => {
  assert.deepEqual(oklchToSrgb(0.157, 0.0388, 271.18), hexToRgb('#070b1d'))
  assert.deepEqual(oklchToSrgb(0.859, 0.1283, 88.58), hexToRgb('#f3cc66'))
})

// ── Thème CLAIR — tokens.css `:root` (hex directs) ──────────────────────
const LIGHT_BG = hexToRgb('#f6f8fc')
const LIGHT_PRIMARY = hexToRgb('#e8b54a')       // --primary (remplissage, PAS du texte)
const LIGHT_PRIMARY_TEXT = hexToRgb('#8f6a0e')  // --primary-text = --color-brass-600
const LIGHT_WARNING = hexToRgb('#c8870f')       // --warning (remplissage, PAS du texte)
const LIGHT_WARNING_TEXT = hexToRgb('#96650b')  // --warning-text

test('VX194 régression : --primary EN TEXTE échoue AA (preuve du bug corrigé)', () => {
  assert.ok(contrastRatio(LIGHT_PRIMARY, LIGHT_BG) < AA_TEXT)
})

test('VX194 régression : --warning EN TEXTE échoue AA (preuve du bug corrigé)', () => {
  assert.ok(contrastRatio(LIGHT_WARNING, LIGHT_BG) < AA_TEXT)
})

test('thème clair : --primary-text (variant link de Button) ≥ 4.5:1', () => {
  assert.ok(
    contrastRatio(LIGHT_PRIMARY_TEXT, LIGHT_BG) >= AA_TEXT,
    `contraste ${contrastRatio(LIGHT_PRIMARY_TEXT, LIGHT_BG).toFixed(2)}:1`,
  )
})

test('thème clair : --warning-text ≥ 4.5:1', () => {
  assert.ok(
    contrastRatio(LIGHT_WARNING_TEXT, LIGHT_BG) >= AA_TEXT,
    `contraste ${contrastRatio(LIGHT_WARNING_TEXT, LIGHT_BG).toFixed(2)}:1`,
  )
})

// ── Thème SOMBRE — tokens.css `.dark` (oklch()) ──────────────────────────
const DARK_BG = oklchToSrgb(0.157, 0.028, 270)          // --background
const DARK_PRIMARY = oklchToSrgb(0.859, 0.0961, 89)     // --primary == --primary-text (déjà AA)
const DARK_WARNING = oklchToSrgb(0.859, 0.0961, 89)     // --warning == --warning-text (idem)

test('thème sombre : --primary-text (== --primary, déjà clair sur navy) ≥ 4.5:1', () => {
  assert.ok(
    contrastRatio(DARK_PRIMARY, DARK_BG) >= AA_TEXT,
    `contraste ${contrastRatio(DARK_PRIMARY, DARK_BG).toFixed(2)}:1`,
  )
})

test('thème sombre : --warning-text ≥ 4.5:1', () => {
  assert.ok(
    contrastRatio(DARK_WARNING, DARK_BG) >= AA_TEXT,
    `contraste ${contrastRatio(DARK_WARNING, DARK_BG).toFixed(2)}:1`,
  )
})

// ── CAD177 (LB34, axe sur la pastille « Signé » de la liste des leads) —
// le Badge `success` écrit son texte SUR son propre fond `bg-success/12`
// (12 % de --success sur blanc). Valeurs LUES dans tokens.css (premier bloc
// = thème clair), le fond composé comme le navigateur le peint.
const TOKENS_CSS = readFileSync(new URL('../design/tokens.css', import.meta.url), 'utf8')
function tokenClair(nom) {
  const m = TOKENS_CSS.match(new RegExp(`--${nom}:\\s*(#[0-9a-fA-F]{6})\\s*;`))
  assert.ok(m, `--${nom} introuvable (hex) dans tokens.css`)
  return hexToRgb(m[1])
}
const surBlanc = (rgb, alpha) => rgb.map((c) => Math.round(alpha * c + (1 - alpha) * 255))

test('CAD177 régression : --success EN TEXTE sur sa pastille success/12 sous AA', () => {
  const succes = tokenClair('success')
  assert.ok(contrastRatio(succes, surBlanc(succes, 0.12)) < AA_TEXT)
})

test('thème clair : --success-text sur la pastille success/12 ≥ 4.5:1 (et sur blanc)', () => {
  const pastille = surBlanc(tokenClair('success'), 0.12)
  const texte = tokenClair('success-text')
  assert.ok(contrastRatio(texte, pastille) >= AA_TEXT,
    `contraste ${contrastRatio(texte, pastille).toFixed(2)}:1`)
  assert.ok(contrastRatio(texte, [255, 255, 255]) >= AA_TEXT)
})

// AVIS338 — le Badge `warning` (bg-warning/15 + text-warning-text) est posé sur
// la carte, le fond de page ET le fond muted : le texte tient AA sur les TROIS.
test('thème clair : --warning-text sur warning/15 composé sur carte, fond et muted ≥ 4.5:1', () => {
  const texte = tokenClair('warning-text')
  const avertissement = tokenClair('warning')
  const compose = (fond) => avertissement.map((c, i) => Math.round(0.15 * c + 0.85 * fond[i]))
  for (const nom of ['card', 'background', 'muted']) {
    const pastille = compose(tokenClair(nom))
    const r = contrastRatio(texte, pastille)
    assert.ok(r >= AA_TEXT, `warning-text sur warning/15 sur ${nom} : ${r.toFixed(2)}:1`)
  }
})

// ACAL2113 — l'alerte « conception refusée » de la carte « Calcul à refaire » (variante « carte » de
// `AlerteConceptionRefusee`) pose `bg-card text-card-foreground` ; son lien n'a pas de couleur propre et hérite de
// ce même texte. Le fond (`--card`) et le texte (`--card-foreground`) sont lus dans tokens.css, clair puis sombre :
// ≥ 4.5:1 chacun. (Que l'alerte porte bien ces deux classes : production/lectureUnique.test.jsx, R42-18.)
test('ACAL2113 — alerte de conception refusée (variante carte) : --card-foreground sur --card ≥ 4.5:1, clair ET sombre', () => {
  const css = readFileSync(new URL('./../design/tokens.css', import.meta.url), 'utf8')
  const iDark = css.indexOf('\n.dark {')
  assert.ok(iDark > 0, 'bloc .dark')
  const lire = (bloc, nom) => {
    const m = new RegExp(`\\n\\s*--${nom}:\\s*(#[0-9a-fA-F]{6}|oklch\\(\\s*([\\d.]+)%\\s+([\\d.]+)\\s+([\\d.]+)\\s*\\))`).exec(bloc)
    assert.ok(m, `--${nom}`)
    return m[1].startsWith('#') ? hexToRgb(m[1]) : oklchToSrgb(Number(m[2]) / 100, Number(m[3]), Number(m[4]))
  }
  for (const [theme, bloc] of [['clair', css.slice(0, iDark)], ['sombre', css.slice(iDark)]]) {
    const r = contrastRatio(lire(bloc, 'card-foreground'), lire(bloc, 'card'))
    assert.ok(r >= AA_TEXT, `${theme} : --card-foreground sur --card = ${r.toFixed(2)}:1`)
  }
  // Le défaut que la correction a retiré : le texte pâle de la carte sombre (oklch 0.922 0.027 267) sur le fond de carte clair.
  assert.ok(contrastRatio(oklchToSrgb(0.922, 0.027, 267), hexToRgb('#ffffff')) < AA_TEXT, 'le texte hérité de la carte sombre sur blanc échoue')
})

// LOT52-B1 — pastille « Calepinage périmé » (BadgePerime, liste /calepinage) et son jumeau « devis périmé » de
// l'en-tête de l'atelier : elles lisent les jetons --cal-surveiller-texte / -fond de la feuille 49-jetons-v2.css, posés
// sur la carte (`--card` de tokens.css). Valeurs LUES (rgb()/rgba() de la feuille, oklch()/hex de tokens.css), le fond
// translucide composé sur la carte comme le navigateur le peint ; ≥ 4.5:1 clair ET sombre.
const CAL_CSS = readFileSync(new URL('../styles/calepinage/49-jetons-v2.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
function jetonCal(nom, sombre) {
  for (const bloc of CAL_CSS.split('}')) {
    const [entete, corps] = bloc.split('{')
    if (!corps || !entete.includes('.cliste') || entete.trim().startsWith('.dark') !== sombre) continue
    const m = new RegExp(`--${nom}:\\s*rgba?\\(([^)]*)\\)`).exec(corps)
    if (m) {
      const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number)
      return { rgb: [r, g, b], alpha: a }
    }
  }
  throw new Error(`--${nom} introuvable (${sombre ? 'sombre' : 'clair'}) dans 49-jetons-v2.css`)
}
function carteDe(sombre) {
  const iDark = TOKENS_CSS.indexOf('\n.dark {')
  const m = new RegExp('\\n\\s*--card:\\s*(#[0-9a-fA-F]{6}|oklch\\(\\s*([\\d.]+)%\\s+([\\d.]+)\\s+([\\d.]+)\\s*\\))')
    .exec(sombre ? TOKENS_CSS.slice(iDark) : TOKENS_CSS.slice(0, iDark))
  assert.ok(m, '--card')
  return m[1].startsWith('#') ? hexToRgb(m[1]) : oklchToSrgb(Number(m[2]) / 100, Number(m[3]), Number(m[4]))
}
const surFond = (rgb, alpha, fond) => rgb.map((c, i) => Math.round(alpha * c + (1 - alpha) * fond[i]))

test('LOT52-B1 : « Calepinage périmé » — --cal-surveiller-texte sur --cal-surveiller-fond posé sur la carte ≥ 4.5:1, clair ET sombre', () => {
  for (const sombre of [false, true]) {
    const fond = jetonCal('cal-surveiller-fond', sombre)
    const texte = jetonCal('cal-surveiller-texte', sombre)
    const r = contrastRatio(texte.rgb, surFond(fond.rgb, fond.alpha, carteDe(sombre)))
    assert.ok(r >= AA_TEXT, `${sombre ? 'sombre' : 'clair'} : ${r.toFixed(2)}:1`)
  }
})

test('LOT52-B1 régression : l\'ancien couple amber-300 sur amber-500/10 échoue AA en clair (1,33:1), pas en sombre', () => {
  const ambre300 = hexToRgb('#fcd34d') // palette Tailwind (text-amber-300)
  const ambre500 = hexToRgb('#f59e0b') // palette Tailwind (bg-amber-500/10)
  assert.ok(contrastRatio(ambre300, surFond(ambre500, 0.1, carteDe(false))) < AA_TEXT)
  assert.ok(contrastRatio(ambre300, surFond(ambre500, 0.1, carteDe(true))) >= AA_TEXT)
})
