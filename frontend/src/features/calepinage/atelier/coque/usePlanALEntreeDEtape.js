import { useEffect, useRef, useState } from 'react'
import { cadrerDansZoneLibre, defilerVersLaCarte, estPaysageCourt } from './cadrageZoneLibre'
import { documentADeQuoiPoser, lireOutils } from './etapes/EtapeToit.helpers'

// Les gestes qui CHOISISSENT une vue (segment Plan/3D de la carte, vues de la feuille « Avancé », boussole) : après
// l'un d'eux, la coque ne repose plus « Plan » d'office pour la séance. Le cadrage reste reposé à chaque étape.
const CHOIX_VUE = '.cal-barre-outils-carte [role="group"] button, [data-testid^="cal-vue-"], '
  + '[data-testid="cal-onglet-3d"], [data-testid="cal-onglet-2d"], .maplibregl-ctrl-compass'
// Lot 69 (saut) — un défilement arrivé tard, APRÈS un geste, se lisait « la page défile seule » : tout geste sur la page
// l'annule. Seul le choix d'une AUTRE étape (rail, bouton du pied) est une nouvelle entrée, qui peut défiler de nouveau.
const GESTES_PAGE = ['pointerdown', 'touchstart', 'wheel', 'keydown']
const CHOIX_ETAPE = 'button[data-testid^="cal-etape-"]:not([aria-current]), [data-testid="cal-action-etape-suivante"]'
// La carte et le constructeur se posent tard sur un poste chargé : la vue est reposée à ces instants après l'entrée.
const ESSAIS_PLAN_MS = [0, 1500, 4000, 8000]
// Les conteneurs des pièces posées sur la carte, que le cadrage retranche de la zone libre (`cadrageZoneLibre.js`).
const PIECES_OBSERVEES = '.cal-coque-sur-carte, .cal-coque-statut'

// P101-04 — tablette tournée : la carte et le panneau changent de place, la zone libre avec eux.
const PORTRAIT = '(orientation: portrait)'
const mediaPortrait = () => (typeof window.matchMedia === 'function' ? window.matchMedia(PORTRAIT) : null)
function usePortrait() {
  const [portrait, setPortrait] = useState(() => !!mediaPortrait()?.matches)
  useEffect(() => {
    const mq = mediaPortrait()
    if (!mq?.addEventListener) return undefined
    const suivre = () => setPortrait(!!mq.matches)
    mq.addEventListener('change', suivre)
    return () => mq.removeEventListener('change', suivre)
  }, [])
  return portrait
}

/* Lot 69 (saut) — ne défiler vers la carte que s'il y a à y voir : un contour fermé ou une surface de pose. Sans toit,
   l'étape Toit comprise, on commence par l'adresse, au-dessus de la carte. Lecture impossible : on laisse défiler.
   Lu SEULEMENT quand le défilement allait partir, et jamais avant l'hydratation (ACAL311, ACAL1347). */
function aUnToitAVoir(builder, hydratee) {
  if (lireOutils(document).ferme || typeof builder.serializeLayout !== 'function') return true
  if (!hydratee) return false
  try { return documentADeQuoiPoser(builder.serializeLayout()) } catch { return true }
}

/** Plan + cadrage à l'entrée d'une étape à carte (caméra seule : rien n'est écrit, aucun brouillon). */
export function usePlanALEntreeDEtape({ builderRef, actif, cleEtape, tiroir, deplie = false, replie = false, builderApiCoque, hydratee = true }) {
  // La zone libre dépend de l'étape, du mode tiroir et — en tiroir — de son état déplié / replié (ACAL1422).
  // ACAL2093 — à la tablette, le panneau flottant replié par sa poignée rend sa largeur à la carte : même rejeu.
  // P101-04 — une rotation rejoue le cadrage (caméra seule : rien du tracé n'est touché).
  const portrait = usePortrait()
  const cle = `${portrait}:${cleEtape}:${tiroir}:${tiroir && deplie ? 'deplie' : 'replie'}:${!tiroir && replie ? 'panneau-replie' : 'panneau'}`
  const hydrateeRef = useRef(hydratee) // lue au moment de l'essai : l'hydratation ne rejoue pas l'entrée d'étape
  useEffect(() => { hydrateeRef.current = hydratee })
  const vueChoisie = useRef(false)
  const agi = useRef(false) // un geste depuis le chargement (ou depuis le choix de l'étape) : plus de défilement
  useEffect(() => {
    const noter = (e) => {
      if (e.target?.closest?.(CHOIX_VUE)) vueChoisie.current = true
      if (e.target?.closest?.(CHOIX_ETAPE)) agi.current = false
    }
    const agir = () => { agi.current = true }
    document.addEventListener('click', noter, true)
    GESTES_PAGE.forEach((g) => window.addEventListener(g, agir, { capture: true, passive: true }))
    return () => {
      document.removeEventListener('click', noter, true)
      GESTES_PAGE.forEach((g) => window.removeEventListener(g, agir, { capture: true }))
    }
  }, [])
  useEffect(() => {
    if (!actif || !builderApiCoque) return undefined
    let touchee = false
    let defile = false // lot 67 — la carte cachée sous le tiroir (Expert, téléphone) est amenée en vue une fois par entrée
    const carte = document.getElementById('rp9-map')
    const toucher = () => { touchee = true }
    carte?.addEventListener('pointerdown', toucher, true)
    carte?.addEventListener('wheel', toucher, { capture: true, passive: true })
    const poser = () => {
      const b = builderRef.current
      if (!b || touchee) return
      if (!vueChoisie.current) b.appliquerVue?.('dessus')
      if (!defile && !agi.current) defile = defilerVersLaCarte(document, () => aUnToitAVoir(b, hydrateeRef.current))
      cadrerDansZoneLibre(b)
    }
    const minuteurs = ESSAIS_PLAN_MS.map((ms) => window.setTimeout(() => window.requestAnimationFrame(poser), ms))
    // ACAL1824 (garde K-COUCHE-FIXE) — les pièces de l'étape se posent sur la carte APRÈS le cadrage de 0 ms (1 440 × 900 :
    // la puce de Panneaux paraît vers 600 ms) : le toit, cadré sans elle, passait dessous jusqu'au rejeu de 1,5 s. Pendant
    // la fenêtre d'entrée, une pièce posée ou retirée sur la carte (ou la mention ajoutée à la pastille) rejoue le cadrage.
    let image = 0
    const observateur = typeof MutationObserver === 'function' ? new MutationObserver(() => {
      if (image) return
      image = window.requestAnimationFrame(() => { image = 0; poser() })
    }) : null
    for (const noeud of document.querySelectorAll(PIECES_OBSERVEES)) observateur?.observe(noeud, { childList: true, subtree: true })
    minuteurs.push(window.setTimeout(() => observateur?.disconnect(), ESSAIS_PLAN_MS.at(-1)))
    // Lot 48 / Lot 49 — la scène devient courte (un bandeau paraît) ou la zone libre du placement au téléphone change
    // (`data-pl-libre`, BandeauxCoque.jsx::usePlacementTelephone) : les pièces se replient / se déplient, le toit se recadre. Un brouillon ou une alerte arrive à tout moment : cette veille dure autant que l'étape, pas la seule fenêtre d'entrée.
    const coque = carte?.closest?.('.cal-coque') ?? document.querySelector('.cal-coque')
    let imageScene = 0
    const veilleScene = coque && typeof MutationObserver === 'function' ? new MutationObserver(() => {
      if (imageScene) return
      imageScene = window.requestAnimationFrame(() => { imageScene = 0; poser() })
    }) : null
    // M1 — en paysage court un bandeau qui paraît déplace les pièces sans changer d'attribut : sa hauteur publiée (`style`) recadre aussi.
    veilleScene?.observe(coque, { attributes: true, attributeFilter: ['data-scene-courte', 'data-pl-libre', ...(estPaysageCourt() ? ['style'] : [])] })
    return () => {
      veilleScene?.disconnect()
      window.cancelAnimationFrame(imageScene)
      observateur?.disconnect()
      window.cancelAnimationFrame(image)
      minuteurs.forEach((m) => window.clearTimeout(m))
      carte?.removeEventListener('pointerdown', toucher, true)
      carte?.removeEventListener('wheel', toucher, { capture: true })
    }
  }, [actif, cle, builderApiCoque, builderRef])
}
