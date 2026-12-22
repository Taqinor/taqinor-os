// Lot 73 — gardes de mise en page du pied de Résultats (feuilles 50, 54 et 56), sorties de themeAtelier.test.mjs (fichier mur).
//   node --test src/features/calepinage/themeResultats.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const feuille = (chemin) => readFileSync(new URL(`../../styles/${chemin}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const regles = (source) => [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), corps: m[2] }))
const declarations = (corps) => Object.fromEntries(corps.split(';').map((d) => d.split(/:(.*)/s)).filter((p) => p[1] !== undefined).map(([k, v]) => [k.trim(), v.trim()]))
const reglesDesBlocs = (src, entete) => src.replace(/\r\n/g, '\n').split(entete).slice(1).flatMap((s) => regles(s.slice(0, s.indexOf('\n}\n'))))
const auTelephone = (selecteur) => Object.assign({}, ...reglesDesBlocs(feuille('calepinage/56-coque-responsive.css'),
  '@media (max-width: 639px)').filter((r) => r.sel === selecteur).map((r) => declarations(r.corps)))

// Lot 73 — 768 × 1024 : le pied (conteneur `cal-pied` de hauteur bornée, feuille 50) passe à la ligne sous 1 100 px, plus de colonne d'un mot par ligne (feuille 56).
test('Lot 73 : le pied de Résultats est un conteneur borné et s’empile par requête de conteneur', () => {
  assert.ok(feuille('calepinage/50-coque-atelier.css').includes('container: cal-pied / inline-size; max-height: 40dvh; overflow-y: auto') && feuille('calepinage/56-coque-responsive.css').includes('@container cal-pied (max-width: 1099px)'))
})

// Lot 73 — la requête de conteneur du pied (`flex-direction: row`) précède le bloc téléphone : à égalité de spécificité la dernière gagne, le téléphone garde sa colonne.
test('Lot 73 : l’ordre des règles du pied — le bloc téléphone (colonne) vient après les @container cal-pied', () => {
  const css = feuille('calepinage/56-coque-responsive.css').replace(/\r\n/g, '\n')
  const colonne = css.indexOf('@media (max-width: 639px) {\n  .cal-res-pied { flex-direction: column')
  assert.ok(colonne > 0 && css.lastIndexOf('@container cal-pied (max-width: 1099px)') < colonne && css.lastIndexOf('@container cal-pied (max-width: 699px)') < colonne)
  assert.equal(auTelephone('.cal-res-pied > .cal-res-pied-ligne').flex, 'none')
})

// Lot 73 — 390 × 844 : le pied de Résultats suit le contenu (la colonne centrale défile, le pied n'est plus épinglé) et chacun des 12 mois garde 44 px de large (la rangée défile).
test('Lot 73 : téléphone, le pied de Résultats n’est pas épinglé et les 12 mois gardent 44 px', () => {
  const r = "[data-etape='resultats']"
  assert.equal(auTelephone(`.cal-coque${r} .cal-coque-centre`)['overflow-y'], 'auto')
  assert.deepEqual([auTelephone(`.cal-coque${r} .cal-coque-plein`).flex, auTelephone(`.cal-coque${r} .cal-coque-plein`).overflow], ['none', 'visible'])
  assert.deepEqual([auTelephone(`.cal-coque${r} .cal-coque-plein-pied`)['max-height'], auTelephone(`.cal-coque${r} .cal-coque-plein-pied`).overflow], ['none', 'visible'])
  assert.equal(auTelephone('.cal-res-defile')['overflow-x'], 'auto')
  assert.equal(auTelephone('.cal-res-defile > .cal-res-graphe, .cal-res-defile > .cal-res-mois-noms')['min-width'], 'calc(36px + 12 * 44px)')
  assert.ok(/\.cal-res-defile \{ display: contents; \}/.test(feuille('calepinage/54-etape-resultats.css')))
})
