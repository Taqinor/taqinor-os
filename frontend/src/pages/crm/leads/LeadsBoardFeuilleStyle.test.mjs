// Nouveau fichier car : les gardes de feuille de style du board des leads (barre
// d'actions en masse flottante, chrome vertical, colonnes fluides, plein écran)
// ne sont pas observables dans jsdom (`css: false`). Regardés :
// LeadsPage.parcours.test.jsx (rendu de la page, n'applique aucune feuille),
// views/KanbanEnteteStyles.test.mjs (en-tête de colonne) et
// views/LeadCardFeuilleStyle.test.mjs (carte lead). Ne lit que des feuilles de
// style.
//   node --test src/pages/crm/leads/LeadsBoardFeuilleStyle.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { resolveCss } from '../../../test/readCss.mjs'

const CSS = resolveCss(join(dirname(fileURLToPath(import.meta.url)), '../../../index.css'))
  .replace(/\r\n/g, '\n')

/** Les règles d'une feuille, dans l'ordre de la cascade, avec leur `@media`. */
function regles(css, media = '') {
  const texte = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const sortie = []
  let debut = 0
  for (let i = 0; i < texte.length; i += 1) {
    if (texte[i] === ';') debut = i + 1
    if (texte[i] !== '{') continue
    let profondeur = 1
    let fin = i + 1
    for (; profondeur > 0 && fin < texte.length; fin += 1) {
      if (texte[fin] === '{') profondeur += 1
      if (texte[fin] === '}') profondeur -= 1
    }
    const tete = texte.slice(debut, i).trim()
    const corps = texte.slice(i + 1, fin - 1)
    if (tete.startsWith('@media')) sortie.push(...regles(corps, tete))
    else if (!tete.startsWith('@')) {
      sortie.push({ media, selecteurs: tete.split(',').map((s) => s.trim()), corps })
    }
    i = fin - 1
    debut = fin
  }
  return sortie
}

const TOUTES = regles(CSS)

/** La valeur gagnante d'une propriété pour ce sélecteur exact (hors `@media`,
    plus ceux des médias donnés). */
function valeur(selecteur, propriete, { medias = [], dans = TOUTES } = {}) {
  const motif = new RegExp(`(?:^|;)\\s*${propriete}\\s*:\\s*([^;]+)`, 'g')
  const trouvees = dans
    .filter((r) => (r.media === '' || medias.some((m) => r.media.includes(m)))
      && r.selecteurs.includes(selecteur))
    .flatMap((r) => [...r.corps.matchAll(motif)].map((m) => m[1].replace(/\s+/g, ' ').trim()))
  return trouvees.at(-1)
}

/* ── Chrome vertical et colonnes du board (L5F-095) ──────────────────────── */

/** Les règles d'un bloc nommé, de son en-tête jusqu'au bandeau suivant. */
function bloc(titre) {
  const i = CSS.indexOf(titre)
  assert.ok(i > -1, `bloc « ${titre} » introuvable`)
  const suivant = CSS.indexOf('/* ====', i)
  return regles(CSS.slice(CSS.lastIndexOf('/*', i), suivant > -1 ? suivant : undefined))
}

const HEX = /#[0-9a-fA-F]{3,8}\b/
const corpsDe = (liste) => liste.map((r) => r.corps).join('\n')

test('chrome vertical : règles bornées au board leads, seuls les postes hauts sont resserrés', () => {
  const chrome = bloc('APX3 — REPRENDRE LE CHROME VERTICAL DU BOARD')
  const selecteurs = chrome.flatMap((r) => r.selecteurs)
  assert.ok(selecteurs.length >= 8, `trop peu de sélecteurs (${selecteurs.length})`)
  // `.lp-page` / `.kb-*` sont partagés avec d'autres boards : tout est scopé.
  assert.deepEqual(selecteurs.filter((s) => !s.includes('[data-view]')), [])
  const shell = chrome.find((r) => r.selecteurs[0].startsWith('.layout-content:has('))
  assert.equal(shell.corps.trim(), 'padding-top: 1rem;')
  const de = (selecteur, propriete) => valeur(selecteur, propriete, { dans: chrome })
  assert.equal(de('.lp-page[data-view] > .lp-view-area', 'margin-top'), '0.25rem')
  assert.equal(de('.lp-page[data-view] > .lp-view-area', 'padding'), '0.25rem')
  assert.equal(de('.lp-page[data-view] .kb-board', 'padding'), '0.5rem')
  assert.equal(de('.lp-page[data-view] .kb-col-header', 'padding'), '0.3rem 0.55rem 0.25rem')
})

test('chrome vertical : cible tactile de 44 px, chaîne de hauteur intacte, aucun hex', () => {
  const chrome = bloc('APX3 — REPRENDRE LE CHROME VERTICAL DU BOARD')
  const tactile = { medias: ['pointer: coarse'], dans: chrome }
  const zone = '.lp-page[data-view] .kb-col-collapse-btn::before'
  assert.equal(valeur(zone, 'width', tactile), '44px')
  assert.equal(valeur(zone, 'height', tactile), '44px')
  assert.equal(valeur('.layout-content > .route-fade:has(> .lp-page)', 'height'), '100%')
  assert.equal(valeur('.lp-page > .lp-view-area', 'flex'), '1 1 auto')
  assert.equal(valeur('.lp-page > .lp-view-area', 'min-height'), '0')
  assert.doesNotMatch(corpsDe(chrome), /height: 100%|flex: 1 1 auto|overflow/)
  assert.doesNotMatch(corpsDe(chrome), HEX)
})

test('colonnes : 204 px fluides sur le seul board leads, rail replié de 44 px', () => {
  const colonnes = bloc('APX4 — LES 6 ETAPES DU FUNNEL VISIBLES')
  const col = '.lp-page[data-view] .kb-col:not(.kb-col-collapsed)'
  assert.equal(valeur(col, 'flex', { dans: colonnes }), '1 1 204px')
  assert.equal(valeur(col, 'min-width', { dans: colonnes }), '204px')
  // Palier tablette en paysage : 150 px entre 900 et 1024 px.
  const tablette = { medias: ['max-width: 1024px) and (min-width: 900px'], dans: colonnes }
  assert.equal(valeur(col, 'min-width', tablette), '150px')
  assert.equal(valeur('.kb-col-collapsed', 'flex'), '0 0 44px')
  // Seuls le bouton et le calque plein écran, classes propres, échappent au scope.
  const partagees = colonnes.filter((r) => !r.selecteurs.every(
    (s) => s.startsWith('.lp-fullscreen-btn') || s.startsWith('.lp-page--fullscreen')))
  assert.deepEqual(partagees.flatMap((r) => r.selecteurs).filter((s) => !s.includes('[data-view]')), [])
  // Sous le seuil, le défilement horizontal reste la voie de secours.
  assert.doesNotMatch(corpsDe(partagees), /overflow/)
  assert.equal(valeur('.kb-board', 'overflow'), 'auto')
})

test('plein écran : calque fixe sur tout le shell, sans redéfinir la hauteur, aucun hex', () => {
  const colonnes = bloc('APX4 — LES 6 ETAPES DU FUNNEL VISIBLES')
  const calque = (propriete) => valeur('.lp-page--fullscreen', propriete, { dans: colonnes })
  assert.equal(calque('position'), 'fixed')
  assert.equal(calque('inset'), '0')
  assert.equal(calque('height'), undefined)
  assert.doesNotMatch(corpsDe(colonnes), HEX)
})

/* ── L5F-162 — étoile de la vue par défaut, ombres intérieures nommées ───── */

test('étoile de la vue par défaut : hors des leads sa couleur d’avant, sur les leads celle d’aujourd’hui', () => {
  // La liste des Clients porte la même classe, sans `.crm-jetons`.
  assert.equal(valeur('.lp-saved-view-star', 'color'), 'var(--warning)')
  const leads = 'var(--or-texte, var(--warning-text))'
  assert.equal(valeur('.lp-page.crm-jetons .lp-saved-view-star', 'color'), leads)
  // Le menu « Autres listes » est porté hors de `.lp-page` (portail).
  assert.equal(valeur('.lvp-menu .lp-saved-view-star', 'color'), leads)
})

test('aucune des quatre feuilles de la liste n’écrit une ombre `inset` hors d’un var()', () => {
  const sansVar = (v) => {
    let reste = v
    for (let i = reste.indexOf('var('); i > -1; i = reste.indexOf('var(')) {
      let fin = i + 4
      for (let p = 1; p > 0 && fin < reste.length; fin += 1) {
        if (reste[fin] === '(') p += 1
        if (reste[fin] === ')') p -= 1
      }
      reste = reste.slice(0, i) + reste.slice(fin)
    }
    return reste
  }
  const fautes = ['23-kanban.css', '24-liste.css', '30-board-lb.css', '20-leadspage.css']
    .flatMap((nom) => regles(resolveCss(join(dirname(fileURLToPath(import.meta.url)), '../../../styles/lead', nom)))
      .flatMap((r) => [...r.corps.matchAll(/(?:^|;)\s*box-shadow\s*:\s*([^;]+)/g)]
        .filter(([, v]) => /\binset\b/.test(sansVar(v)))
        .map(() => `${nom} : ${r.selecteurs.join(', ')}`)))
  assert.deepEqual(fautes, [])
})

test('les ombres nommées gardent la valeur écrite auparavant', () => {
  const med = { medias: ['min-width: 769px'] }
  assert.equal(valeur('.lp-page.crm-jetons .kb-col', '--ombre-cible-colonne'), 'inset 0 0 0 2px var(--kb-accent)')
  assert.equal(valeur('.lp-page.crm-jetons', '--ombre-cible'), 'inset 0 0 0 2px var(--or-trait)')
  assert.equal(valeur('.lp-page.crm-jetons', '--ombre-entete'), 'inset 0 -1px 0 var(--filet-fort)')
  assert.equal(valeur('.lp-page.crm-jetons', '--ombre-jour'), 'inset 0 0 0 2px var(--module-accent-azur)')
  // Hors de la page des leads, les jetons n'existent pas : repli identique.
  assert.equal(valeur('.kb-over', 'box-shadow'),
    'var(--ombre-cible-colonne, inset 0 0 0 2px var(--kb-accent)), var(--ombre-menu, var(--shadow-ui-md))')
  assert.equal(valeur('.lp-page.crm-jetons[data-view] .kb-col.kb-over', 'box-shadow'), 'var(--ombre-cible)')
  assert.equal(valeur('.lv-wrap .lv-table thead th', 'box-shadow', med),
    'var(--ombre-entete, inset 0 -1px 0 var(--filet-fort))')
  assert.equal(valeur('.lp-page[data-view="calendrier"] .cal-cell-today', 'box-shadow'),
    'var(--ombre-jour, inset 0 0 0 2px var(--module-accent-azur))')
})

/* L5F-162 — « Fini quand » : tailles, graisses et couleurs par jeton. Restent
   écrits : le 700 des seuls ronds (règle à `border-radius: 50%`). */
const FEUILLES_LISTE = ['20-leadspage.css', '23-kanban.css', '24-liste.css', '30-board-lb.css']
const dossierLead = join(dirname(fileURLToPath(import.meta.url)), '../../../styles/lead')

test('les quatre feuilles de la liste : tailles, graisses et couleurs par jeton', () => {
  const fautes = []
  for (const nom of FEUILLES_LISTE) {
    for (const r of regles(resolveCss(join(dossierLead, nom)))) {
      const ou = `${nom} : ${r.selecteurs.join(', ')}`
      const rond = /border-radius\s*:\s*50%/.test(r.corps)
      for (const [, prop, v] of r.corps.matchAll(/(?:^|;)\s*([\w-]+)\s*:\s*([^;]+)/g)) {
        const val = v.trim()
        if (/#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\(/.test(val)) fautes.push(`${ou} — ${prop}: ${val}`)
        if (prop === 'font-size' && !/^(var\(--t-(12|13|14|16|18|20|24)\b|inherit$|0$)/.test(val)) {
          fautes.push(`${ou} — ${prop}: ${val}`)
        }
        if (prop === 'font-weight' && !(/^(var\(--graisse-|400$|600$|inherit$)/.test(val)
          || (val === '700' && rond))) fautes.push(`${ou} — ${prop}: ${val}`)
      }
    }
  }
  assert.deepEqual(fautes, [])
})

/* L5F-171 — à 1366×768 la liste rend au tableau les marges basses que la
   maquette n'a pas, sans retirer d'information (en-tête ERP gardé). */
test('liste au bureau : la carte du tableau descend jusqu’au pied, sans marge perdue', () => {
  const o = { medias: ['(min-width: 769px)'] }
  const vue = '.lp-page.crm-jetons[data-view="liste"] > .lp-view-area'
  assert.equal(valeur(vue, 'margin-top', o), '0')
  assert.equal(valeur(vue, 'padding-bottom', o), '0')
  assert.equal(valeur('.lp-page.crm-jetons[data-view="liste"] > .lp-pied', 'margin-top', o), '2px')
  assert.equal(valeur('.lv-wrap', 'border-radius', o), '0 0 var(--r-carte) var(--r-carte)')
})

/* L5F-171 — « N fiches masquées : … » reste sur une ligne au pied : repliée,
   la mention doublait le pied (32 → 56 px) et coûtait une ligne à 1366×768. */
test('liste au bureau : la mention des fiches masquées ne replie pas le pied', () => {
  const o = { medias: ['(min-width: 769px)'] }
  assert.equal(valeur('.lp-pied .lp-masquees', 'flex-wrap', o), 'nowrap')
  assert.equal(valeur('.lp-pied .lp-masquees', 'min-width', o), '0')
  assert.equal(valeur('.lp-pied .lp-masquees > span', 'text-overflow', o), 'ellipsis')
})

/* MB6 — « Lecture des leads en cours » vit dans l'en-tête, hors de la vue : elle
   ne pousse pas la liste et, au bureau, garde la largeur de la date. */
test('la mention de lecture en cours ne prend que la place libre de l’en-tête', () => {
  assert.equal(valeur('.lp-lecture', 'flex'), '1 1 0')
  assert.equal(valeur('.lp-lecture', 'min-width'), '0')
  const o = { medias: ['(min-width: 769px)'] }
  assert.equal(valeur('.lp-bandeau-date > .lp-lecture', 'position', o), 'absolute')
  assert.equal(valeur('.lp-bandeau-date:has(> .lp-lecture) > :first-child', 'visibility', o), 'hidden')
})

/* L5F-303 — le pied garde ses 28 px quand des fiches sont masquées : le bouton
   « Tout montrer » (32 px) le portait à 32, et le chrome de « Par étape » à 319. */
test('au bureau, « Tout montrer » ne grandit pas le pied', () => {
  const o = { medias: ['(min-width: 769px)'] }
  const pied = valeur('.lp-pied', 'min-height', o)
  assert.equal(pied, '28px')
  assert.equal(valeur('.lp-pied .lp-masquees button', 'height', o), pied)
})

test('L5F-186 — la recherche a un contour qui se voit (3 pour 1, sur fond blanc)', () => {
  assert.match(valeur('.lp-page .fb-search input', 'border'), /var\(--contour-champ\)/)
  assert.equal(valeur('.lp-page .fb-search input', 'background'), 'var(--surface)')
})

test('L5F-187 — au téléphone aussi, « Nouveau lead » est bleu nuit, jamais or', () => {
  assert.equal(valeur('.lp-page .fab-button', 'background', { medias: ['(max-width: 768px)'] }), 'var(--nuit)')
})

test('L5F-188 — le squelette du kanban a les quatre colonnes et les deux bandes étroites', () => {
  assert.equal(valeur('.lp-skeleton-col', 'flex'), '1 1 0')
  assert.equal(valeur('.lp-skeleton-bande', 'flex'), '0 0 44px')
})

test('L5F-189 — à 1366, la cellule du téléphone laisse voir « +212 6 12 34 56 78 » en entier', () => {
  const sel = '.lv-wrap .lv-table.lv-avec-actions tbody tr.lv-row td.m-hide:has(> .lv-tel)'
  assert.equal(valeur(sel, 'padding-right', { medias: ['max-width: 1439px'] }), '0')
})

test('pastille « N devis » : en sombre, le texte du thème, pas la nuit de marque sur fond nuit', () => {
  const sombre = TOUTES.find((r) => r.selecteurs.includes('.dark .lead-devis-badge:not(.is-zero)'))
  assert.ok(sombre, 'règle sombre présente')
  assert.match(sombre.corps, /color: var\(--foreground\)/)
})

/* L5F-169 / L5F-251 — à 1366, « Casablanca » et « Sans responsable » se lisent
   en entier (77 et 72 px de colonne), sans élargir le tableau. */
test('liste à 1366 : la ville et « Sans responsable » ne sont pas coupés', () => {
  const medias = ['(max-width: 1600px)']
  const cellule = '.lv-wrap .lv-table.lv-avec-actions tbody tr.lv-row td.lv-texte'
  assert.equal(valeur(cellule, 'padding-right', { medias }), '0')
  assert.equal(valeur(cellule, 'font-size', { medias }), 'var(--t-13)')
  assert.equal(valeur('.lv-table.lv-avec-actions td .sg-resp-aucun', 'white-space', { medias }), 'normal')
})

/* L5F-186 — ces boutons réécrivent leur ombre : sans contour, leur halo de
   focus disparaissait ; ailleurs, le contour or ne faisait que 1,92 pour 1. */
test('L5F-186 — au clavier, chaque contrôle de la page Leads montre son contour', () => {
  const regle = '.lp-page :is(a, button, input, select, summary, [tabindex]):focus-visible'
  const i = CSS.lastIndexOf(regle)
  assert.ok(i > -1)
  assert.match(CSS.slice(i, CSS.indexOf('}', i)), /outline: 2px solid var\(--lien\);/)
})

test('L5F-188 — au téléphone, par étape, la mention se pose sous les colonnes sans les pousser', () => {
  assert.equal(valeur('.lp-page[data-view="kanban"] > .lp-masquees', 'order', { medias: ['(max-width: 768px)'] }), '1')
})

/* L5F-187 — la légende de la carte n'avait aucune règle : libellés collés,
   pastilles de largeur nulle. Et une case cochée de la liste n'est pas dorée. */
test('la légende de la carte a ses espaces et ses pastilles de couleur', () => {
  assert.equal(valeur('.lp-page .carte-legend', 'display'), 'flex')
  assert.equal(valeur('.lp-page .carte-legend', 'gap'), '4px 16px')
  assert.equal(valeur('.lp-page .carte-legend-item', 'gap'), '6px')
  assert.equal(valeur('.lp-page .carte-legend-dot', 'width'), '10px')
  assert.equal(valeur('.lp-page .carte-legend-dot', 'height'), '10px')
})

test('une case cochée de la liste est en bleu nuit, pas en or', () => {
  assert.equal(valeur('.lp-page [role="checkbox"][data-state]:not([data-state="unchecked"])', 'background'), 'var(--nuit)')
})

/* L5F-188 — « moins de mouvement » : ni animation ni transition ; et le
   squelette est immobile (sa boucle durait 1,6 s). */
test('le squelette ne scintille pas, et « moins de mouvement » coupe tout', () => {
  assert.equal(valeur('.lp-page .lp-view-skeleton-swap *', 'animation'), 'none !important')
  const o = { medias: ['(prefers-reduced-motion: reduce)'] }
  assert.equal(valeur('.lp-page *', 'animation', o), 'none !important')
  assert.equal(valeur('.lp-page *', 'transition', o), 'none !important')
})
