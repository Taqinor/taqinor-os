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

// R45-2 (rejeu 10, 390 × 664, bandeau « Site non localisé » de cinq lignes) — la note d'état coupée (461 px dans 308) et posée
// sur « Raccorder automatiquement ». Zone = 664 − bandeau du projet 184 − bandeau d'alertes − rail 64 − tiroir réduit 96.
test('R45-2 — à 390 × 664, étape Électrique, la note passe à la ligne et chaque pièce garde sa bande malgré le bandeau d’alertes', () => {
  const regles = reglesTelephoneElectrique()
  const statut = regle(regles, '.cal-coque-statut')
  const texte = regle(regles, '#rp9-status p')
  assert.equal(texte['white-space'], 'normal')
  assert.equal(texte['-webkit-line-clamp'], '2')
  assert.ok(2 * px(texte['line-height']) <= px(statut.height), 'deux lignes ne tiennent pas dans la bande de la note')
  const alerte = regle(regles, '.cal-coque-alertes-contenu > * > p:first-child')
  const lignes = Number(alerte['-webkit-line-clamp'])
  assert.ok(lignes > 0 && lignes <= 2, 'le bandeau d’alertes n’est pas borné à l’étape Électrique')
  const zone = 664 - 184 - (lignes * px(alerte['line-height']) + 16) - 64 - 96
  const legende = regle(regles, '.cel-legende')
  const barre = regle(regles, '.cel-barre')
  const outils = regle(regles, '.cel-barre-outils')
  const bandes = [
    ['pastille', px(regle(regles, '.cel-pastille').top), px(regle(regles, '.cel-pastille').height)],
    ['note d’état', px(statut.top), px(statut.height)],
    ['légende', px(legende.top), px(legende['max-height'])],
    ['barre', zone - px(barre.bottom) - px(outils.height), px(outils.height)],
  ].sort((a, b) => a[1] - b[1])
  for (let i = 1; i < bandes.length; i += 1) {
    const [avant, haut, h] = bandes[i - 1]
    assert.ok(haut + h <= bandes[i][1], `${avant} (fin ${haut + h}) recouvre ${bandes[i][0]} (début ${bandes[i][1]})`)
  }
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
  const barre = px(regle(regles, '.cel-barre').bottom)
  const legende = regle(regles, '.cel-legende')
  const statut = px(regle(regles, '.cal-coque-statut').bottom)
  const finBarre = barre + px(outils['max-height'])
  assert.ok(px(legende.bottom) >= finBarre, `la légende (bas ${legende.bottom}) recouvre la barre (haut ${finBarre})`)
  const finLegende = px(legende.bottom) + px(legende['max-height'])
  assert.ok(statut >= finLegende, `la note d’état (bas ${statut}) recouvre la légende (haut ${finLegende})`)
})

test('P101-06 — à 1 024 de large, la note d’état reste au-dessus de la barre et sous la moitié de la carte', () => {
  const media = lireBlocs(css).filter((b) => b.selecteur === '@media (min-width: 1024px) and (max-width: 1279px)')
    .flatMap((b) => b.enfants).filter((r) => r.selecteur.includes("[data-etape='electrique']") && r.selecteur.endsWith(':not(:has(.cel-barre-message)) .cal-coque-statut'))
  assert.equal(media.length, 1)
  const bas = media[0].declarations.bottom.replace(/^calc\(|\)$/g, '').split('+').reduce((s, v) => s + px(v.trim()), 0)
  assert.ok(bas >= 28 + 56 + 12 + 104, `la note d’état (bas ${bas}) recouvre la barre en deux rangées`)
  assert.ok(bas + 82 < 768 / 2, `la note d’état (haut ${bas + 82}) dépasse la moitié de la carte : elle serait comptée en marge haute`)
})

// R45-3 (rejeu 10, 820 × 1 180) — la rangée unique qui défile gardait ses derniers boutons SOUS le panneau droit.
test('R45-3 — à 820, la barre d’actions s’arrête au bord du panneau : ses boutons passent à la ligne, aucun ne défile dessous', () => {
  const outils = regle(reglesTabletteElectrique(), '.cel-barre-outils')
  assert.equal(outils['flex-wrap'], 'wrap')
  assert.notEqual(outils['overflow-x'], 'auto')
  assert.notEqual(outils.overflow, 'auto')
  assert.equal(outils['mask-image'], undefined)
  // Quatre rangées de 44 px tiennent dans la hauteur réservée (padding 6 + 6, écarts 2, bordure 2).
  assert.ok(px(outils['max-height']) >= 6 + 4 * 44 + 3 * 2 + 6 + 2, `max-height ${outils['max-height']} : quatre rangées ne tiennent pas`)
})

// R44-2 (rejeu 9, 390 × 664, tracé du toit) — la pastille d'état restait à 84 px au-dessus du tiroir pendant que la barre
// d'outils remonte au-dessus de la bande « Terminer / Annuler le dernier point » (R41-26) : « Coin 2 placé » cachait les outils.
// Les bandes se calculent à partir des valeurs déclarées (décalages au-dessus du tiroir, en px).
const sommePx = (v) => (v ?? '').replace(/^calc\(|\)$/g, '').split('+').map((t) => t.trim())
  .filter((t) => t !== 'var(--cal-tiroir)').reduce((s, t) => s + (px(t) ?? Number.NaN), 0)
const reglesTelephone = () => lireBlocs(css).filter((b) => b.selecteur === '@media (max-width: 639px)').flatMap((b) => b.enfants)

const FENETRE = 664
const BANDEAU_PROJET_390 = 184
const RAIL_390 = 64
const CARTE_TRACE_390 = FENETRE - BANDEAU_PROJET_390 - RAIL_390 - 28

test('R44-2 — au téléphone, pendant le tracé du toit, la pastille d’état se pose au-dessus de la barre d’outils remontée', () => {
  const regles = reglesTelephone()
  const barre = regles.find((r) => r.selecteur.includes('#rp9-undo-point') && r.selecteur.endsWith('.cal-barre-outils-carte'))
  const statut = regles.find((r) => r.selecteur.includes("[data-etape='toit']") && r.selecteur.includes('#rp9-undo-point')
    && r.selecteur.endsWith('.cal-coque-statut:has(#rp9-status)'))
  assert.ok(barre, 'aucune règle ne remonte la barre pendant le tracé')
  assert.ok(statut, 'aucune règle ne place la pastille pendant le tracé')
  // R45-1 : la pastille prend la bande du HAUT (deux lignes au plus, ~48 px) ; la barre reste en bas.
  assert.equal(statut.declarations.bottom, 'auto')
  const basPastille = px(statut.declarations.top) + 48
  const hautBarre = CARTE_TRACE_390 - sommePx(barre.declarations.bottom) - 56
  assert.ok(basPastille <= hautBarre, `la pastille (bas ${basPastille}) recouvre la barre (haut ${hautBarre})`)
})

// R45-1 (rejeu 10, 390 × 664, tracé du toit) — la carte ne gardait que ~15 px : bandeau du projet mesuré 184 px (titre sur deux
// lignes, « Enregistrer », « Générer le devis »), bandeau d'alertes 95 px, rail 64 px, tiroir réduit 96 px. Pendant le tracé la
// carte visible (entre le bandeau du projet et la poignée du tiroir) garde au moins 55 % de la fenêtre.
test('R45-1 — à 390 × 664, pendant le tracé du toit, la carte garde au moins 55 % de la fenêtre', () => {
  const regles = reglesTelephone()
  const enTrace = (r) => r.selecteur.startsWith(".cal-coque[data-etape='toit'][data-expert='0']:has(") && r.selecteur.includes('#rp9-undo-point')
  const coque = regles.find((r) => enTrace(r) && r.selecteur.endsWith(')))') && r.declarations['--cal-tiroir'])
  assert.ok(coque, 'aucune règle ne replie le tiroir pendant le tracé')
  const tiroir = px(coque.declarations['--cal-tiroir'])
  const alertes = regles.find((r) => enTrace(r) && r.selecteur.endsWith('.cal-coque-alertes'))
  const adresse = regles.find((r) => enTrace(r) && r.selecteur.endsWith('#rp9-search'))
  assert.equal(alertes?.declarations.display, 'none')
  assert.equal(adresse?.declarations.display, 'none')
  const tete = regles.find((r) => enTrace(r) && r.selecteur.endsWith(':is(.cal-panneau-etape-tete, .cal-panneau-etape-pied)'))
  assert.equal(tete?.declarations.display, 'none')
  const carte = FENETRE - BANDEAU_PROJET_390 - RAIL_390 - tiroir
  assert.ok(carte >= 0.55 * FENETRE, `carte visible ${carte} px < 55 % de ${FENETRE}`)
  assert.ok(tiroir <= 28, `tiroir ${tiroir} px : plus que sa poignée`)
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

/* Lot 73 — gardes du pied de Résultats (feuilles 50, 54 et 56), sorties de themeAtelier.test.mjs (fichier mur). */
const feuilleRes = (chemin) => readFileSync(new URL(`../../../styles/${chemin}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\r\n/g, '\n')
const auTelephoneRes = (selecteur) => Object.assign({}, ...reglesTelephone().filter((b) => b.selecteur === selecteur).map((b) => b.declarations))

// Lot 73 — 768 × 1024 : le pied (conteneur `cal-pied` de hauteur bornée, feuille 50) passe à la ligne sous 1 100 px, plus de colonne d'un mot par ligne (feuille 56).
test('Lot 73 : le pied de Résultats est un conteneur borné et s’empile par requête de conteneur', () => {
  assert.ok(feuilleRes('calepinage/50-coque-atelier.css').includes('container: cal-pied / inline-size; max-height: 40dvh; overflow-y: auto') && feuilleRes('calepinage/56-coque-responsive.css').includes('@container cal-pied (max-width: 1099px)'))
})

// Lot 73 — la requête de conteneur du pied (`flex-direction: row`) précède le bloc téléphone : à égalité de spécificité la dernière gagne, le téléphone garde sa colonne.
test('Lot 73 : l’ordre des règles du pied — le bloc téléphone (colonne) vient après les @container cal-pied', () => {
  const css = feuilleRes('calepinage/56-coque-responsive.css').replace(/\r\n/g, '\n')
  const colonne = css.indexOf('@media (max-width: 639px) {\n  .cal-res-pied { flex-direction: column')
  assert.ok(colonne > 0 && css.lastIndexOf('@container cal-pied (max-width: 1099px)') < colonne && css.lastIndexOf('@container cal-pied (max-width: 699px)') < colonne)
  assert.equal(auTelephoneRes('.cal-res-pied > .cal-res-pied-ligne').flex, 'none')
})

// P101-12 — le pied non épinglé vaut du téléphone à la tablette (moins de 1 280 de large OU moins de 760 de haut) : ses règles vivent dans ce bloc.
const SEUIL_PIED_LIBRE = '@media (max-width: 1279px), (max-height: 759px)'
const auPiedLibreRes = (selecteur) => Object.assign({}, ...lireBlocs(css).filter((b) => b.selecteur === SEUIL_PIED_LIBRE).flatMap((b) => b.enfants)
  .filter((b) => b.selecteur === selecteur).map((b) => b.declarations))

// Lot 73 — 390 × 844 : le pied de Résultats suit le contenu (la colonne centrale défile, le pied n'est plus épinglé) et chacun des 12 mois garde 44 px de large (la rangée défile).
test('Lot 73 : téléphone, le pied de Résultats n’est pas épinglé et les 12 mois gardent 44 px', () => {
  const r = "[data-etape='resultats']"
  const [centre, plein, pied] = ['centre', 'plein', 'plein-pied'].map((zone) => `.cal-coque${r} .cal-coque-${zone}`)
  assert.equal(auPiedLibreRes(centre)['overflow-y'], 'auto')
  assert.deepEqual([auPiedLibreRes(plein).flex, auPiedLibreRes(plein).overflow], ['none', 'visible'])
  assert.deepEqual([auPiedLibreRes(pied)['max-height'], auPiedLibreRes(pied).overflow], ['none', 'visible'])
  // Aucun bloc « téléphone » ne défait ces règles : à 390 px elles s'appliquent telles quelles.
  assert.equal(auTelephoneRes(centre)['overflow-y'] ?? 'auto', 'auto')
  assert.deepEqual([auTelephoneRes(plein).flex ?? 'none', auTelephoneRes(plein).overflow ?? 'visible'], ['none', 'visible'])
  assert.deepEqual([auTelephoneRes(pied)['max-height'] ?? 'none', auTelephoneRes(pied).overflow ?? 'visible'], ['none', 'visible'])
  assert.equal(auTelephoneRes('.cal-res-defile')['overflow-x'], 'auto')
  assert.equal(auTelephoneRes('.cal-res-defile > .cal-res-graphe, .cal-res-defile > .cal-res-mois-noms')['min-width'], 'calc(36px + 12 * 44px)')
  assert.ok(/\.cal-res-defile \{ display: contents; \}/.test(feuilleRes('calepinage/54-etape-resultats.css')))
})

// ACAL1828 — ToitSombre.dc.html, écarts (2) et (4) : les valeurs des jetons sont dites par themeAtelier.test.mjs ; ici, les
// RÈGLES qui les posent sur l'étape active et sur le panneau (sans elles, l'or et le #121a3f radius 20 ne sont nulle part).
test('ACAL1828 : l’étape active prend --cal-actif, le panneau --cal-surface et, au bureau, --cal-rayon-panneau', () => {
  const coque = lireBlocs(readFileSync(new URL('../../../styles/calepinage/50-coque-atelier.css', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, ''))
  const dans = (blocs, selecteur) => Object.assign({}, ...blocs.filter((b) => b.selecteur === selecteur).map((b) => b.declarations))
  const active = dans(coque, ".cal-coque .cal-rail-etape[aria-current='step']")
  assert.equal(active.background, 'var(--cal-actif)')
  assert.equal(active.color, 'var(--cal-actif-texte)')
  assert.equal(dans(coque, '.cal-coque .cal-panneau-etape').background, 'var(--cal-surface)')
  const bureau = lireBlocs(css).filter((b) => /^@media \(min-width: \d+px\)$/.test(b.selecteur)).flatMap((b) => b.enfants)
  assert.equal(dans(bureau, '.cal-coque .cal-panneau-etape')['border-radius'], 'var(--cal-rayon-panneau)')
})
