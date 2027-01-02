import { useEffect } from 'react'

/* ============================================================================
   Le focus ne tombe jamais dans le vide.
   Un geste fait partir l'élément qui avait le focus : la tâche rangée quitte À trier, l'étoile la change de section,
   « Suivant » passe au projet d'après, la feuille ouverte depuis une ligne se ferme quand la ligne n'est plus là. Le
   navigateur rend alors le focus à `<body>` : au clavier comme avec VoiceOver, on repartait du haut de la page.
   Un seul gardien pour tout le module (posé par la coquille), dans cet ordre :
     1. le même élément, s'il n'était que désactivé le temps de l'envoi ;
     2. la même tâche ailleurs dans l'écran (★ : de Prévu à Essentiel), sur le même bouton ;
     3. la ligne suivante, sinon la précédente, sur le même bouton ;
     4. le même bouton de l'écran (« Suivant » de la revue) ;
     5. le titre de l'écran.
   Dans une feuille ouverte (« Reporter » d'une fiche), le focus reste dans la feuille, au plus près du bouton parti.
   Il n'agit que si RIEN n'a le focus : un écran qui le pose lui-même (« Garder ces 3 » → Prévu) garde la main. Au doigt
   et à la souris rien ne se voit (`:focus-visible`) et la page ne défile pas (`preventScroll`).
   ========================================================================== */

/** Une ligne de liste : tâche, activité, ou élément d'une liste. */
const LIGNE = '[data-ligne], [role="listitem"], li'
const PRENABLE = 'button:not([disabled]), a[href], input:not([disabled]), [tabindex="0"]'
const DIALOGUE = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]'
/** Le temps qu'un écran (ou une feuille qui se ferme) pose le focus lui-même. */
export const DELAI_MS = 80

const visible = (el) => !el.closest('[inert], [aria-hidden="true"], [hidden]')
const cleDe = (ligne) => ligne.getAttribute('data-ligne')
/** Ce que dit un bouton, sans le titre de SA ligne : « Actions pour « X » » et « Actions pour « Y » » sont le même. */
const nomDe = (el) => (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/«[^»]*»/g, '«»').replace(/\s+/g, ' ').trim()

/** Retient l'élément focalisé et ses voisines : une fois la ligne partie, le document ne sait plus où elle était. */
function retenir(el) {
  const ligne = el.closest(LIGNE)
  const voisines = ligne ? [...document.querySelectorAll('.tch [data-ligne], .tch [role="listitem"], .tch li')].filter((l) => !l.closest(DIALOGUE)) : []
  const rang = ligne ? voisines.indexOf(ligne) : -1
  return {
    el,
    nom: nomDe(el),
    cle: ligne ? cleDe(ligne) : null,
    suite: rang < 0 ? [] : [...voisines.slice(rang + 1), ...voisines.slice(0, rang).reverse()].map((l) => [l, cleDe(l)]),
  }
}

const parCle = (cle) => (cle ? [...document.querySelectorAll('.tch [data-ligne]')].find((l) => cleDe(l) === cle && !l.closest(DIALOGUE) && visible(l)) : null)
const dansLaLigne = (ligne, nom) => {
  const prenables = [...ligne.querySelectorAll(PRENABLE)].filter(visible)
  return prenables.find((el) => nomDe(el) === nom) ?? prenables.find((el) => el.matches('.ligne-corps-bouton')) ?? prenables[0]
}

/** Où va le focus quand l'élément retenu n'est plus là ? */
export function destination({ el, nom, cle, suite }) {
  if (el.isConnected && !el.disabled && visible(el)) return el
  const meme = parCle(cle)
  if (meme) return dansLaLigne(meme, nom)
  for (const [voisine, cleVoisine] of suite) {
    const ligne = voisine.isConnected && visible(voisine) ? voisine : parCle(cleVoisine)
    const cible = ligne && dansLaLigne(ligne, nom)
    if (cible) return cible
  }
  const jumeau = nom ? [...document.querySelectorAll('.tch .tch-page button:not([disabled])')].find((b) => nomDe(b) === nom && visible(b)) : null
  return jumeau ?? document.querySelector('.tch h1.entete-titre')
}

/** Les conteneurs d'un élément dans sa feuille, du plus proche à la feuille : lus au focus, avant qu'il ne parte. */
function parentsDansLaFeuille(el) {
  const feuille = el?.closest?.(DIALOGUE)
  const parents = []
  for (let p = feuille ? el.parentElement : null; p; p = p === feuille ? null : p.parentElement) parents.push(p)
  return parents
}
const dansLaFeuille = (parents) => {
  for (const parent of parents) {
    const cible = parent.isConnected ? [...parent.querySelectorAll(PRENABLE)].find(visible) : null
    if (cible) return cible
  }
  return null
}

export default function useGardeFocus() {
  useEffect(() => {
    if (typeof MutationObserver === 'undefined') return undefined
    let dernier = null // le dernier élément focalisé de la page, hors feuille et menu
    let perdu = false // le focus était dans Tâches (page, feuille, menu) et l'élément qui l'avait est parti
    let actuel = null
    let feuille = [] // où était `actuel` dans sa feuille (vide : il était dans la page)
    let minuterie = null
    const surFocus = (e) => {
      const el = e.target
      actuel = el
      feuille = parentsDansLaFeuille(el)
      perdu = false
      if (el?.closest?.('.tch .tch-page') && !el.closest(DIALOGUE)) dernier = retenir(el)
    }
    const verifier = () => {
      minuterie = null
      if (!perdu || (document.activeElement && document.activeElement !== document.body)) return
      const reste = dansLaFeuille(feuille)
      if (!reste && document.querySelector('[role="dialog"]:not([aria-modal="false"])')) return // une feuille vient de s'ouvrir : elle prend le focus
      const cible = reste ?? (dernier ? destination(dernier) : document.querySelector('.tch h1.entete-titre'))
      if (!cible) return
      perdu = false
      if (cible.matches('h1')) cible.setAttribute('tabindex', '-1')
      cible.focus({ preventScroll: true })
    }
    const observateur = new MutationObserver(() => {
      if (document.activeElement && document.activeElement !== document.body) return
      // un clic dans le vide retire aussi le focus, mais son élément est toujours là : ce n'est pas une perte
      if (!perdu && !(actuel && (!actuel.isConnected || actuel.disabled))) return
      perdu = true
      if (minuterie) clearTimeout(minuterie)
      minuterie = setTimeout(verifier, DELAI_MS)
    })
    document.addEventListener('focusin', surFocus)
    observateur.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] })
    return () => {
      document.removeEventListener('focusin', surFocus)
      observateur.disconnect()
      if (minuterie) clearTimeout(minuterie)
    }
  }, [])
}
