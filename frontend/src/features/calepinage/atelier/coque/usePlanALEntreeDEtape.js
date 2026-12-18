import { useEffect, useRef } from 'react'
import { cadrerDansZoneLibre } from './cadrageZoneLibre'

// Les gestes qui CHOISISSENT une vue (segment Plan/3D de la carte, vues de la feuille « Avancé », boussole) : après
// l'un d'eux, la coque ne repose plus « Plan » d'office pour la séance. Le cadrage reste reposé à chaque étape.
const CHOIX_VUE = '.cal-barre-outils-carte [role="group"] button, [data-testid^="cal-vue-"], '
  + '[data-testid="cal-onglet-3d"], [data-testid="cal-onglet-2d"], .maplibregl-ctrl-compass'
// La carte et le constructeur se posent tard sur un poste chargé : la vue est reposée à ces instants après l'entrée.
const ESSAIS_PLAN_MS = [0, 1500, 4000, 8000]

/** Plan + cadrage à l'entrée d'une étape à carte (caméra seule : rien n'est sérialisé, aucun brouillon). */
export function usePlanALEntreeDEtape({ builderRef, actif, cleEtape, tiroir, deplie = false, replie = false, builderApiCoque }) {
  // La zone libre dépend de l'étape, du mode tiroir et — en tiroir — de son état déplié / replié (ACAL1422).
  // ACAL2093 — à la tablette, le panneau flottant replié par sa poignée rend sa largeur à la carte : même rejeu.
  const cle = `${cleEtape}:${tiroir}:${tiroir && deplie ? 'deplie' : 'replie'}:${!tiroir && replie ? 'panneau-replie' : 'panneau'}`
  const vueChoisie = useRef(false)
  useEffect(() => {
    const noter = (e) => { if (e.target?.closest?.(CHOIX_VUE)) vueChoisie.current = true }
    document.addEventListener('click', noter, true)
    return () => document.removeEventListener('click', noter, true)
  }, [])
  useEffect(() => {
    if (!actif || !builderApiCoque) return undefined
    let touchee = false
    const carte = document.getElementById('rp9-map')
    const toucher = () => { touchee = true }
    carte?.addEventListener('pointerdown', toucher, true)
    carte?.addEventListener('wheel', toucher, { capture: true, passive: true })
    const poser = () => {
      const b = builderRef.current
      if (!b || touchee) return
      if (!vueChoisie.current) b.appliquerVue?.('dessus')
      cadrerDansZoneLibre(b)
    }
    const minuteurs = ESSAIS_PLAN_MS.map((ms) => window.setTimeout(() => window.requestAnimationFrame(poser), ms))
    return () => {
      minuteurs.forEach((m) => window.clearTimeout(m))
      carte?.removeEventListener('pointerdown', toucher, true)
      carte?.removeEventListener('wheel', toucher, { capture: true })
    }
  }, [actif, cle, builderApiCoque, builderRef])
}
