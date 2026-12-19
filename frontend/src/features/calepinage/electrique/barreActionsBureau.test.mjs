// Lot 25 (D5) — étape Électrique, 1440 × 900 : la barre d'actions du bas ne passe plus sous le rail. Au bureau, elle est
// bornée à la zone libre (left/right 16 px, plus de translateX(-50%)) et ses boutons passent à la ligne.
// Exécuté en CI : node --test src/features/calepinage/electrique/barreActionsBureau.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../../../styles/calepinage/56-coque-responsive.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')

/** Lit une feuille CSS en arbre : [{ selecteur, declarations: {prop: valeur}, enfants: [...] }]. */
function lireBlocs(texte) {
  let i = 0
  function lire() {
    const blocs = []
    let entete = ''
    while (i < texte.length) {
      const c = texte[i]
      i += 1
      if (c === '{') {
        const selecteur = entete.trim()
        entete = ''
        const enfants = lire()
        const declarations = {}
        for (const bloc of enfants.simples) declarations[bloc.prop] = bloc.valeur
        blocs.push({ selecteur, declarations, enfants: enfants.blocs })
      } else if (c === '}') {
        return { blocs, simples: simples(entete) }
      } else {
        entete += c
      }
    }
    return { blocs, simples: simples(entete) }
  }
  function simples(corps) {
    return corps.split(';').map((d) => d.split(':')).filter((d) => d.length >= 2)
      .map(([prop, ...reste]) => ({ prop: prop.trim(), valeur: reste.join(':').trim() }))
  }
  return lire().blocs
}

/** Les règles du bloc `@media (min-width: 1280px) { … }` qui contient `.cal-coque .cel-barre`. */
function reglesBureau() {
  const media = lireBlocs(css).find((b) => b.selecteur === '@media (min-width: 1280px)'
    && b.enfants.some((r) => r.selecteur === '.cal-coque .cel-barre'))
  return media ? media.enfants : null
}

test('au bureau, la barre d’actions est bornée à la zone libre et ne se centre plus par translateX', () => {
  const regles = reglesBureau()
  assert.ok(regles, 'aucun bloc @media (min-width: 1280px) ne règle .cel-barre')
  const barre = regles.find((r) => r.selecteur === '.cal-coque .cel-barre').declarations
  assert.equal(barre.left, '16px')
  assert.equal(barre.right, '16px')
  assert.equal(barre.transform, 'none')
})

test('au bureau, les boutons passent à la ligne au lieu de sortir de la zone', () => {
  const outils = (reglesBureau() ?? []).find((r) => r.selecteur === '.cal-coque .cel-barre-outils')?.declarations ?? {}
  assert.equal(outils['max-width'], '100%')
  assert.equal(outils['flex-wrap'], 'wrap')
})

// R43-5 (rejeu 8, WebKit iPhone 13, 390 × 664, étape Raccordement) — au téléphone la pastille, la note d'état, la légende et
// la barre d'actions s'empilaient sur la carte. Chacune a sa bande : on calcule les bandes verticales à partir des valeurs
// déclarées (zone libre mesurée au rejeu : 318 px au-dessus du tiroir réduit) et on exige qu'aucune ne recouvre l'autre et
// qu'une part du toit reste visible.
const ZONE_TELEPHONE_PX = 318
function reglesTelephoneElectrique() {
  const media = lireBlocs(css).find((b) => b.selecteur === '@media (max-width: 639px)'
    && b.enfants.some((r) => r.selecteur.includes("[data-etape='electrique']") && r.selecteur.endsWith('.cel-pastille')))
  return media ? media.enfants : []
}
const px = (v) => (v == null || !/^-?\d+(\.\d+)?px$/.test(v) ? null : Number.parseFloat(v))
const regle = (regles, fin) => regles.find((r) => r.selecteur.includes("[data-etape='electrique']") && r.selecteur.endsWith(fin))?.declarations ?? {}

test('au téléphone, étape Raccordement : pastille, note d’état, légende et barre ont chacune leur bande', () => {
  const regles = reglesTelephoneElectrique()
  assert.ok(regles.length > 0, 'aucune règle téléphone pour l’étape Raccordement')
  const pastille = regle(regles, '.cel-pastille')
  const statut = regle(regles, '.cal-coque-statut')
  const legende = regle(regles, '.cel-legende')
  const barre = regle(regles, '.cel-barre')
  const outils = regle(regles, '.cel-barre-outils')
  const bandes = [
    ['pastille', px(pastille.top), px(pastille.height)],
    ['note d’état', px(statut.top), px(statut.height)],
    ['légende', px(legende.top), px(legende['max-height'])],
    ['barre', ZONE_TELEPHONE_PX - px(barre.bottom) - px(outils.height), px(outils.height)],
  ]
  for (const [nom, haut, hauteur] of bandes) assert.ok(Number.isFinite(haut) && Number.isFinite(hauteur), `${nom} : bande non calculable`)
  bandes.sort((a, b) => a[1] - b[1])
  for (let i = 1; i < bandes.length; i += 1) {
    const [avant, hautAvant, hAvant] = bandes[i - 1]
    const [nom, haut] = bandes[i]
    assert.ok(hautAvant + hAvant <= haut, `${avant} (fin ${hautAvant + hAvant}) recouvre ${nom} (début ${haut})`)
  }
  const libre = Math.max(...bandes.slice(1).map((b, i) => b[1] - (bandes[i][1] + bandes[i][2])))
  assert.ok(libre >= 60, `il ne reste que ${libre} px de carte visible`)
})

test('au téléphone, la barre d’actions tient sur une rangée qui défile et le montre', () => {
  const outils = regle(reglesTelephoneElectrique(), '.cel-barre-outils')
  assert.equal(outils['flex-wrap'], 'nowrap')
  assert.equal(outils['overflow-x'], 'auto')
  assert.ok((outils['mask-image'] ?? '').endsWith('transparent)'), 'mask-image doit finir par transparent)')
})

test('R44-1 / ACAL2118 — au téléphone, les valeurs de la pastille passent à la ligne et le câble prend sa rangée', () => {
  const regles = reglesTelephoneElectrique()
  const valeur = regle(regles, '.cal-indicateur-valeur')
  assert.equal(valeur['white-space'], 'normal')
  assert.equal(valeur['text-overflow'], undefined)
  assert.equal(regle(regles, '.cel-pastille')['flex-wrap'], 'wrap')
  assert.equal(regle(regles, ':last-child > .cal-indicateur').flex, '1 0 100%')
})

function reglesTabletteElectrique() {
  const media = lireBlocs(css).find((b) => b.selecteur === '@media (min-width: 640px) and (max-width: 1279px)'
    && b.enfants.some((r) => r.selecteur.includes("[data-etape='electrique']") && r.selecteur.endsWith('.cel-legende')))
  return media ? media.enfants : []
}

test('R44-1 / ACAL2118 — à 820, la valeur du câble passe à la ligne et barre, légende, note d’état ont chacune leur bande', () => {
  const regles = reglesTabletteElectrique()
  assert.ok(regles.length > 0, 'aucune règle tablette pour l’étape Raccordement')
  assert.equal(regle(regles, '.cal-indicateur-valeur')['white-space'], 'normal')
  const outils = regle(regles, '.cel-barre-outils')
  assert.equal(outils['flex-wrap'], 'nowrap')
  assert.equal(outils['overflow-x'], 'auto')
  const barre = px(regle(regles, '.cel-barre').bottom)
  const legende = regle(regles, '.cel-legende')
  const statut = px(regle(regles, '.cal-coque-statut').bottom)
  const finBarre = barre + px(outils.height)
  assert.ok(px(legende.bottom) >= finBarre, `la légende (bas ${legende.bottom}) recouvre la barre (haut ${finBarre})`)
  const finLegende = px(legende.bottom) + px(legende['max-height'])
  assert.ok(statut >= finLegende, `la note d’état (bas ${statut}) recouvre la légende (haut ${finLegende})`)
})

// R44-2 (rejeu 9, 390 × 664, tracé du toit) — la pastille d'état restait à 84 px au-dessus du tiroir pendant que la barre
// d'outils remonte au-dessus de la bande « Terminer / Annuler le dernier point » (R41-26) : « Coin 2 placé » cachait les outils.
// Les bandes se calculent à partir des valeurs déclarées (décalages au-dessus du tiroir, en px).
const sommePx = (v) => (v ?? '').replace(/^calc\(|\)$/g, '').split('+').map((t) => t.trim())
  .filter((t) => t !== 'var(--cal-tiroir)').reduce((s, t) => s + (px(t) ?? Number.NaN), 0)
const reglesTelephone = () => lireBlocs(css).filter((b) => b.selecteur === '@media (max-width: 639px)').flatMap((b) => b.enfants)

test('R44-2 — au téléphone, pendant le tracé du toit, la pastille d’état se pose au-dessus de la barre d’outils remontée', () => {
  const regles = reglesTelephone()
  const barre = regles.find((r) => r.selecteur.includes('#rp9-undo-point') && r.selecteur.endsWith('.cal-barre-outils-carte'))
  const statut = regles.find((r) => r.selecteur.includes("[data-etape='toit']") && r.selecteur.includes('#rp9-undo-point')
    && r.selecteur.endsWith('.cal-coque-statut:has(#rp9-status)'))
  assert.ok(barre, 'aucune règle ne remonte la barre pendant le tracé')
  assert.ok(statut, 'aucune règle ne place la pastille pendant le tracé')
  const hautBarre = sommePx(barre.declarations.bottom) + 56
  const basPastille = sommePx(statut.declarations.bottom)
  assert.ok(basPastille >= hautBarre, `la pastille (bas ${basPastille}) recouvre la barre (haut ${hautBarre})`)
})

// R44-3 (rejeu 9, 390 × 664, carte raccourcie à ~172 px) — la pastille d'état couvrait la phrase de la bulle « Contour tracé ».
test('R44-3 — sur un téléphone court, la bulle de l’étape Toit garde son titre seul, la phrase reste aux lecteurs d’écran', () => {
  const media = lireBlocs(css).find((b) => b.selecteur === '@media (max-width: 639px) and (max-height: 720px)'
    && b.enfants.some((r) => r.selecteur.endsWith('.cal-toit-bulle-texte')))
  assert.ok(media, 'aucune règle pour la bulle sur un téléphone court')
  const texte = media.enfants.find((r) => r.selecteur.endsWith('.cal-toit-bulle-texte')).declarations
  assert.equal(texte.position, 'absolute')
  assert.equal(texte['clip-path'], 'inset(50%)')
  assert.notEqual(texte.display, 'none')
  assert.equal(media.enfants.find((r) => r.selecteur.endsWith('.cal-toit-bulle')).declarations.top, '8px')
})
