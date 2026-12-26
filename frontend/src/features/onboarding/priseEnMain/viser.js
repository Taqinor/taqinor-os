/* B04 — un bouton « Le faire maintenant » ou « Y aller » a toujours un effet. Si le repère du
   geste (`data-aide`) est à l'écran, on le montre et on y pose le focus. Sinon, un geste du
   technicien mène à son endroit (partie du chantier, fin de journée ; hors d'un chantier, « Ma
   journée » le trouve) ; un geste que la fiche d'exemple porte mène à elle quand la file n'a plus
   de ligne ; ailleurs on le dit sur son écran, et le lien navigue depuis un autre. */
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { toast } from '../../../lib/toast'
import { LIEUX, adresseDe, chemin } from './commun'
import { lireFicheExemple } from './priseEnMainApi'

const CHANTIER = /^\/ma-journee\/(sur-le-toit|fin-de-journee)\/(\d+)$/
const ATTENTE = 8000

const CACHE = '[hidden], [aria-hidden="true"], [inert]'
const SAISISSABLE = 'a[href], button, input, select, textarea, [tabindex]'
// Z11 A2-05/08 — les gestes dont la fiche d'exemple a toujours le repère.
export const SUR_LA_FICHE = ['envoyer_whatsapp', 'fixer_rappel']

export const cibleDe = (geste) => [...document.querySelectorAll(`[data-aide="${geste.ancre}"]`)]
  .find((n) => !n.closest(CACHE) && getComputedStyle(n).display !== 'none') ?? null

export function designer(cible) {
  // Un bouton éteint ne prend pas le focus : on montre ce qui l'entoure.
  const vise = cible.matches(':disabled') ? cible.parentElement : cible
  if (!vise.matches(SAISISSABLE)) vise.setAttribute('tabindex', '-1')
  vise.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
  vise.focus({ preventScroll: true })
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
  arreter = () => { veille?.disconnect(); clearTimeout(minuteur) }
  const essai = () => {
    const cible = cibleDe(geste)
    if (!cible) return false
    arreter()
    setTimeout(() => designer(cible), 0) // une feuille qui s'ouvre prend d'abord le focus
    return true
  }
  if (essai()) return
  veille = new MutationObserver(essai)
  veille.observe(document.body, { childList: true, subtree: true, attributeFilter: ['aria-hidden', 'hidden', 'inert'] })
  minuteur = setTimeout(() => {
    arreter()
    const ou = LIEUX[geste.cle] ? 'ce chantier' : 'cette fiche'
    toast.info?.(`« ${geste.titre} » n’est pas disponible sur ${ou} pour l’instant.`)
  }, ATTENTE)
}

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
    if (!cible && chemin(geste) !== pathname) { fermer?.(); return }
    if (!cible && SUR_LA_FICHE.includes(geste.cle)) {
      clic.preventDefault()
      setManque(null)
      Promise.resolve(lireFicheExemple()).catch(() => null).then((d) => {
        if (!d?.fiche) { setManque({ geste, pathname }); return }
        fermer?.()
        navigate(`/crm/leads/${d.fiche.lead}`)
        designerDesQuIlParait(geste)
      })
      return
    }
    clic.preventDefault()
    setManque(cible ? null : { geste, pathname })
    if (!cible) return
    if (!fermer) { designer(cible); return }
    fermer()
    setTimeout(() => designer(cible), 0) // la fermeture rend d'abord le focus à son bouton
  }
  return { absent: manque?.pathname === pathname ? manque.geste : null, viser }
}
