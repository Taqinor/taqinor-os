/* B04 — un bouton « Le faire maintenant » ou « Y aller » a toujours un effet. Si le repère du
   geste (`data-aide`) est à l'écran, on le montre et on y pose le focus. Sinon, un geste du
   technicien mène à son endroit (partie du chantier, fin de journée ; hors d'un chantier, « Ma
   journée » le trouve) ; un geste de la commerciale mène à sa fiche d'exemple ; ailleurs on le
   dit sur son écran, et le lien navigue depuis un autre. */
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { toast } from '../../../lib/toast'
import { LIEUX, MONTRER_EXEMPLE, adresseDe, chemin } from './commun'
import { lireFicheExemple } from './priseEnMainApi'

const CHANTIER = /^\/ma-journee\/(sur-le-toit|fin-de-journee)\/(\d+)$/
const ATTENTE = 8000

const CACHE = '[hidden], [aria-hidden="true"], [inert]'
const SAISISSABLE = 'a[href], button, input, select, textarea, [tabindex]'
/* Z18 A3-02/07/09 — chaque geste de la commerciale a sa destination sur SA fiche d'exemple : le
   repère y est, après ce qu'il faut ouvrir (onglet du volet, section du centre). */
const onglet = (nom) => () => window.dispatchEvent(new CustomEvent('lw:open-onglet', { detail: { onglet: nom } }))
const deplier = (nom) => () => document
  .querySelector(`.lw-center [data-nav-id="${nom}"] .lw-section-head[aria-expanded="false"]`)?.click()
const FICHE = {
  noter_appel: null,
  envoyer_whatsapp: null,
  fixer_rappel: null,
  planifier_visite: deplier('visite'),
  creer_devis: onglet('devis'),
  voir_pdf_devis: onglet('devis'),
  envoyer_devis: onglet('devis'),
  terminer_visite: onglet('visite'),
}
export const surLaFiche = (geste) => !geste.detourne && Object.hasOwn(FICHE, geste.cle)
// Ceux dont le repère est aussi sur une ligne de la file « Suivi des relances ».
const DANS_LA_FILE = ['noter_appel', 'envoyer_whatsapp', 'fixer_rappel']

// Z18 A3-01 — sous l'en-tête fixe, au-dessus de la barre du bas du téléphone.
const HAUT = 64
const BAS = 80
// Toutes les demi-secondes pendant dix secondes : une fiche longue à lire s'allonge tard.
const REPRISES = Array.from({ length: 20 }, (_, i) => (i + 1) * 500)
const PRISE_EN_MAIN = ['wheel', 'touchstart', 'pointerdown', 'keydown']
let lacher = () => {}

/* B5-02 — un repère plus haut que la place libre (un panneau entier) se montre par son début :
   centré, on arrivait au milieu, la première chose à faire hors de l'écran. */
const tropHaut = ({ height }) => height > window.innerHeight - HAUT - BAS
/* D1/D2 — la bulle posée au-dessus du repère se lit en entier avec lui : quand les deux tiennent
   dans la fenêtre, ou quand le repère, trop haut, ne se montre que par son début. */
function bulleAMontrer(repere) {
  const bulle = document.querySelector(`[data-aide-bulle="${repere.dataset.aide}"]`)
  if (!bulle) return null
  const { height, bottom } = repere.getBoundingClientRect()
  return tropHaut({ height }) || bottom - bulle.getBoundingClientRect().top <= window.innerHeight - HAUT - BAS ? bulle : null
}
function amener(vise, repere) {
  const bulle = bulleAMontrer(repere)
  if (bulle) {
    bulle.style.scrollMarginTop = `${HAUT}px`
    bulle.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
    return
  }
  if (vise.closest('[data-epingle]')) return
  const haut = tropHaut(vise.getBoundingClientRect())
  if (haut) vise.style.scrollMarginTop = `${HAUT}px`
  vise.scrollIntoView?.({ block: haut ? 'start' : 'center', behavior: 'smooth' })
}

// Dans la fenêtre ET à découvert : la zone de la fiche peut s'arrêter avant le bas de l'écran.
function enVue(vise, repere) {
  const bulle = bulleAMontrer(repere)
  if (bulle) {
    const b = bulle.getBoundingClientRect()
    const v = repere.getBoundingClientRect()
    return b.top >= 0 && b.bottom <= window.innerHeight && (tropHaut(v) || v.bottom <= window.innerHeight)
  }
  // Un pied épinglé est toujours à l'écran : le « ramener » pousserait l'aide hors de vue.
  if (vise.closest('[data-epingle]')) return true
  const { top, bottom, left, width, height } = vise.getBoundingClientRect()
  if (tropHaut({ height })) return top >= 0 && top <= HAUT + 8
  if (top < HAUT || bottom > window.innerHeight - BAS) return false
  const dessus = document.elementFromPoint?.(left + width / 2, top + height / 2)
  return !dessus || vise.contains(dessus)
}

/* La page bouge encore après la désignation (fiche lue, consigne posée) : on ramène le repère
   tant que la personne n'a pas repris la main. */
function garderEnVue(vise, repere) {
  lacher()
  const reprises = REPRISES.map((attente) => setTimeout(() => {
    if (vise.isConnected && !enVue(vise, repere)) amener(vise, repere)
  }, attente))
  lacher = () => {
    reprises.forEach(clearTimeout)
    PRISE_EN_MAIN.forEach((e) => window.removeEventListener(e, lacher, true))
  }
  PRISE_EN_MAIN.forEach((e) => window.addEventListener(e, lacher, { capture: true, passive: true }))
}

export const cibleDe = (geste) => [...document.querySelectorAll(`[data-aide="${geste.ancre}"]`)]
  .find((n) => !n.closest(CACHE) && getComputedStyle(n).display !== 'none') ?? null

export function designer(cible) {
  // Un bouton éteint ne prend pas le focus : on montre ce qui l'entoure.
  const vise = cible.matches(':disabled') ? cible.parentElement : cible
  if (!vise.matches(SAISISSABLE)) vise.setAttribute('tabindex', '-1')
  amener(vise, cible)
  vise.focus({ preventScroll: true })
  garderEnVue(vise, cible)
  vise.style.outline = '3px solid #c99a2b'
  vise.style.outlineOffset = '3px'
  setTimeout(() => { vise.style.outline = ''; vise.style.outlineOffset = '' }, 6000)
}

let arreter = () => {}
/* Le repère d'un écran qu'on vient d'ouvrir n'est là qu'une fois l'écran lu. */
export function designerDesQuIlParait(geste) {
  arreter()
  let veille = null
  let minuteur = null
  let relance = null
  arreter = () => { veille?.disconnect(); clearTimeout(minuteur); clearInterval(relance) }
  const essai = () => {
    const cible = cibleDe(geste)
    if (!cible) return false
    arreter()
    setTimeout(() => designer(cible), 0) // une feuille qui s'ouvre prend d'abord le focus
    return true
  }
  if (essai()) return
  // L'onglet ou la section s'ouvre quand la fiche est là : on le redemande tant qu'elle se lit.
  const ouvrir = FICHE[geste.cle]
  if (ouvrir) relance = setInterval(() => { if (!essai()) ouvrir() }, 300)
  veille = new MutationObserver(essai)
  veille.observe(document.body, { childList: true, subtree: true, attributeFilter: ['aria-hidden', 'hidden', 'inert', 'data-aide'] })
  minuteur = setTimeout(() => {
    arreter()
    const ou = LIEUX[geste.cle] ? 'ce chantier' : 'cette fiche'
    toast.info?.(`« ${geste.titre} » n’est pas disponible sur ${ou} pour l’instant.`)
  }, ATTENTE)
}

/* Abandonne le repère encore attendu et le recadrage en cours : entre deux tests, la veille d'un
   écran démonté désignait le bouton du suivant. */
export function oublier() { arreter(); lacher() }

/* Sur la fiche d'exemple, une visite se planifie par la date « Visite prévue le » de la fiche : la
   fenêtre de planification y est refusée par le serveur. */
export const montrerDateDeVisite = () => designerDesQuIlParait(
  { cle: 'planifier_visite', ancre: 'geste-planifier-visite', titre: 'Planifier une visite' })

/* `viser(geste, clic, fermer)` : `fermer` ferme ce qui recouvre l'écran avant de montrer.
   `absent` : le geste dont le repère manque sur l'écran où l'on est (null sinon). */
export function useViser() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [manque, setManque] = useState(null)
  const viser = (geste, clic, fermer) => {
    const cible = cibleDe(geste)
    // Derrière « ? Aide » ouverte, tout l'écran est masqué : on ferme, puis on cherche.
    const derriereAide = !!fermer && geste.cle === 'ouvrir_ma_journee' && pathname === '/ma-journee'
    if (!cible && (LIEUX[geste.cle] || derriereAide)) {
      clic.preventDefault()
      fermer?.()
      setManque(null)
      if (derriereAide) { designerDesQuIlParait(geste); return }
      const [, ecran, id] = CHANTIER.exec(pathname) ?? []
      if (!id) { navigate('/ma-journee', { replace: pathname === '/ma-journee', state: { viser: geste } }); return }
      // Sur « Sur le toit », le détail s'ouvre par-dessus : « Retour » le referme.
      navigate(adresseDe(geste.cle, id), ecran === 'sur-le-toit' ? { state: { depuisLeToit: true } } : undefined)
      designerDesQuIlParait(geste)
      return
    }
    // Absent d'ici : la fiche d'exemple le porte, d'où que l'on vienne.
    if (!cible && surLaFiche(geste)) {
      clic.preventDefault()
      setManque(null)
      const versLaFiche = () => Promise.resolve(lireFicheExemple()).catch(() => null).then((d) => {
        const fiche = d?.fiche && `/crm/leads/${d.fiche.lead}`
        // Sans fiche : l'écran du geste ; si l'on y est déjà, on le dit.
        if (!fiche && chemin(geste) === pathname) { setManque({ geste, pathname }); return }
        fermer?.()
        if ((fiche || chemin(geste)) !== pathname) navigate(fiche || chemin(geste))
        designerDesQuIlParait(geste)
      })
      const demande = new CustomEvent(MONTRER_EXEMPLE, { cancelable: true, detail: {
        // F1 — ne se ferme que si l'on a quelque chose à montrer : sinon le message a sa place.
        montrer: () => { fermer?.(); designerDesQuIlParait(geste) }, sinon: versLaFiche } })
      if (!DANS_LA_FILE.includes(geste.cle) || window.dispatchEvent(demande)) versLaFiche()
      return
    }
    // Écran de repli (le compte n'ouvre pas celui du geste) : le lien mène, sans repère à attendre.
    if (!cible && geste.detourne && chemin(geste) !== pathname) { fermer?.(); return }
    // Le lien mène à l'écran du geste : le repère s'y montre dès qu'il paraît.
    if (!cible && chemin(geste) !== pathname) { fermer?.(); designerDesQuIlParait(geste); return }
    clic.preventDefault()
    setManque(cible ? null : { geste, pathname })
    if (!cible) return
    if (!fermer) { designer(cible); return }
    fermer()
    setTimeout(() => designer(cible), 0) // la fermeture rend d'abord le focus à son bouton
  }
  return { absent: manque?.pathname === pathname ? manque.geste : null, viser }
}
