// Lot 66 (fidélité) — la place de l'en-tête commun, au bureau (> 900 px).
//
// Constat (1280 × 720, compte « demo_admin ») : la cloche chevauchait l'icône de langue et le titre touchait le champ de
// recherche, dont le texte était coupé (« Rechercher (l »). Les grappes de droite rétrécissaient sous leur contenu
// (`min-width: 0`) et leurs boutons débordaient les uns sur les autres ; le champ, lui, prenait le reste, quel qu'il soit.
//
// Ici, UNE décision, prise sur les largeurs naturelles mesurées (jamais sur la largeur d'écran, qui ignore le menu latéral
// et le nombre de contrôles du compte) :
//   - `champ`   : tout tient, le champ de recherche montre son texte en entier ;
//   - `icone`   : le champ ne tient pas en entier → il se replie derrière sa loupe (le raccourci ⌘K, doublon, se tait) ;
//   - `compact` : même la loupe ne laisse pas le titre entier → le nom du compte, le nom de l'app et la touche ⌘K se taisent,
//                 puis seulement le titre s'abrège (« … »).
// La feuille deploy/02-coquille.css applique l'état publié sur `.header[data-entete]` ; rien ne se recouvre jamais.

import { useLayoutEffect, useRef, useState } from 'react'

// Largeur du champ qui montre « Rechercher (leads, clients, devis, factures…) » en entier (270 px de texte à 0,875 rem,
// + 2 × 12 px de marge intérieure + 2 px de bord), arrondie au-dessus.
export const CHAMP_PLEIN_PX = 304
// Largeur de la loupe repliée (.gs-mobile-toggle : icône de 18 px + 2 × 7 px), quand elle n'a pas encore été mesurée.
export const LOUPE_PX = 32
// Écart minimal entre le titre et le premier contrôle de droite (la feuille pose 0,75 rem entre les deux groupes).
export const ECART_MIN_PX = 8
// Pour revenir à un état moins replié, il faut cette marge en plus : pas de va-et-vient au pixel près.
export const HYSTERESE_PX = 12

const RANG = { champ: 0, icone: 1, compact: 2 }

/**
 * État de l'en-tête à partir de ses largeurs naturelles (toutes en px, mesurées comme si rien n'était replié).
 * @param {object} m
 * @param {number} m.interieur  largeur intérieure de l'en-tête (hors marges intérieures)
 * @param {number} m.ecart      écart posé entre le groupe de gauche et celui de droite
 * @param {number} m.gauche     groupe de gauche sans le titre (marque, pastille d'app, écarts)
 * @param {number} m.titre      largeur naturelle du titre (ou du fil d'Ariane s'il est plus large)
 * @param {number} m.droite     groupe de droite sans le champ (toutes grappes, écarts compris, ⌘K compris)
 * @param {number} m.cmdk       largeur du bouton ⌘K et de son écart (il se tait dès que le champ se replie)
 * @param {number} m.loupe      largeur de la loupe et de son écart
 * @param {string} [actuel]     état courant (pour l'hystérésis)
 * @returns {'champ'|'icone'|'compact'}
 */
export function etatEntete(m, actuel = 'champ') {
  const ecart = Math.max(m.ecart || 0, ECART_MIN_PX)
  const base = m.gauche + m.titre + ecart + m.droite
  const besoin = {
    champ: base + CHAMP_PLEIN_PX,
    icone: base - (m.cmdk || 0) + (m.loupe || LOUPE_PX),
  }
  for (const etat of ['champ', 'icone']) {
    const marge = RANG[etat] < RANG[actuel] ? HYSTERESE_PX : 0
    if (m.interieur >= besoin[etat] + marge) return etat
  }
  return 'compact'
}

// Largeur mesurée, ou la dernière vue quand l'élément est replié par CET état (display: none → 0). La mémoire retient
// aussi le texte : la même pastille passe de « CRM » à « VENTES » sans être recréée, sa vieille largeur ne vaut plus.
function largeur(el, memoire) {
  if (!el) return 0
  const texte = el.textContent
  const w = el.getBoundingClientRect().width
  if (w > 0) { memoire.set(el, { texte, w }); return w }
  const vu = memoire.get(el)
  return vu && vu.texte === texte ? vu.w : 0
}
const nombre = (v) => parseFloat(v) || 0

// Largeur naturelle d'un nom que l'état compact tait (display: none) : la dernière vue pour ce texte, sinon son texte
// mesuré dans sa police calculée — jamais 0, sinon l'en-tête croirait avoir la place, le rendrait, et basculerait.
function largeurNom(el, memoire) {
  const vue = largeur(el, memoire)
  if (vue > 0 || typeof OffscreenCanvas !== 'function') return vue
  const cs = getComputedStyle(el)
  const ctx = new OffscreenCanvas(1, 1).getContext('2d')
  if (!ctx) return 0
  ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
  const texte = cs.textTransform === 'uppercase' ? el.textContent.toUpperCase() : el.textContent
  return ctx.measureText(texte).width + nombre(cs.letterSpacing) * texte.length
}
// Nom replié : sa largeur et l'écart qui le sépare de son icône dans son bouton. Visible, il ne compte pas en plus (son
// bouton le porte déjà) : sa largeur est seulement retenue pour quand il se taira.
function nomReplie(el, memoire) {
  if (!el) return 0
  if (el.getBoundingClientRect().width > 0) { largeur(el, memoire); return 0 }
  return largeurNom(el, memoire) + nombre(getComputedStyle(el.parentElement).columnGap)
}

/** Mesure l'en-tête monté et rend les largeurs naturelles attendues par `etatEntete`. */
export function mesurerEntete(header, memoire) {
  const cs = getComputedStyle(header)
  const interieur = header.getBoundingClientRect().width - nombre(cs.paddingLeft) - nombre(cs.paddingRight)
  const gaucheEl = header.querySelector('.header-left')
  const droiteEl = header.querySelector('.header-right')
  let gauche = 0
  let titre = 0
  if (gaucheEl) {
    const enfants = [...gaucheEl.children].filter((el) => el.classList.contains('header-heading') || largeur(el, memoire) > 0)
    gauche += Math.max(0, enfants.length - 1) * nombre(getComputedStyle(gaucheEl).columnGap)
    for (const el of enfants) {
      if (el.classList.contains('header-heading')) {
        const t = el.querySelector('.header-title')
        const fil = el.querySelector('.breadcrumbs')
        titre = Math.max(t ? t.scrollWidth : 0, fil ? fil.scrollWidth : 0)
      } else gauche += largeur(el, memoire)
    }
    const nomApp = gaucheEl.querySelector('.header-app-pill-name')
    // Le nom de l'app : compté dans sa largeur pleine même quand l'état compact le tait.
    gauche += nomReplie(nomApp, memoire)
  }
  let droite = 0
  let cmdk = 0
  let loupe = LOUPE_PX
  if (droiteEl) {
    const grappes = [...droiteEl.children].filter((el) => largeur(el, memoire) > 0 || el.querySelector('.gs-wrap'))
    droite += Math.max(0, grappes.length - 1) * nombre(getComputedStyle(droiteEl).columnGap)
    for (const grappe of grappes) {
      const ecartGrappe = nombre(getComputedStyle(grappe).columnGap)
      const items = [...grappe.children].filter((el) => el.classList.contains('gs-wrap') || largeur(el, memoire) > 0)
      droite += Math.max(0, items.length - 1) * ecartGrappe
      for (const el of items) {
        if (el.classList.contains('gs-wrap')) {
          const l = el.querySelector('.gs-mobile-toggle')
          if (l && largeur(l, memoire) > 0) loupe = largeur(l, memoire)
          continue
        }
        droite += largeur(el, memoire)
        if (el.classList.contains('header-cmdk')) cmdk = largeur(el, memoire) + ecartGrappe
      }
    }
    // Le nom du compte : compté dans sa largeur pleine même quand l'état compact le tait.
    const nom = droiteEl.querySelector('.header-user-name')
    droite += nomReplie(nom, memoire)
  }
  return { interieur, ecart: nombre(cs.columnGap), gauche, titre, droite, cmdk, loupe }
}

// Au téléphone et à la tablette, les règles à média de 12-progression-mobile.css décident déjà : rien n'est publié.
const MEDIA_ETROIT = '(max-width: 900px)'

/**
 * Publie l'état de l'en-tête monté sous `ref` (null au téléphone et à la tablette). `cle` (route, titre) relance la mesure.
 * Mesure au redimensionnement de la fenêtre, de l'en-tête et de ses grappes, et quand le contenu change (une cloche qui
 * paraît, un titre plus long) ; une seule mesure par image.
 */
export function useEtatEntete(ref, cle) {
  const [etat, setEtat] = useState(null)
  const memoire = useRef(new WeakMap())
  const courant = useRef(null)
  useLayoutEffect(() => {
    const header = ref.current
    if (!header) return undefined
    const decider = () => {
      const etroit = typeof window.matchMedia === 'function' && window.matchMedia(MEDIA_ETROIT).matches
      courant.current = etroit ? null : etatEntete(mesurerEntete(header, memoire.current), courant.current || 'champ')
      setEtat(courant.current)
    }
    let image = 0
    const planifier = () => {
      if (image || typeof window.requestAnimationFrame !== 'function') return
      image = window.requestAnimationFrame(() => { image = 0; decider() })
    }
    decider()
    window.addEventListener('resize', decider)
    const observateurs = []
    if (typeof window.ResizeObserver === 'function') {
      const ro = new window.ResizeObserver(planifier)
      for (const el of [header, ...header.querySelectorAll('.header-left, .header-right, .header-right > *')]) ro.observe(el)
      observateurs.push(ro)
    }
    if (typeof window.MutationObserver === 'function') {
      const mo = new window.MutationObserver(planifier)
      mo.observe(header, { childList: true, subtree: true, characterData: true })
      observateurs.push(mo)
    }
    return () => {
      window.removeEventListener('resize', decider)
      if (image) window.cancelAnimationFrame(image)
      observateurs.forEach((o) => o.disconnect())
    }
  }, [ref, cle])
  return etat
}
