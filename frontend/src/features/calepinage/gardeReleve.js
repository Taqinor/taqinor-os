import { useEffect, useRef } from 'react'
import { EVENEMENTS_DE_GESTE } from '../../ui/suivreGestes.js'

/* ACAL1347 — LA GARDE DU RELEVÉ de la scène (une seule définition, lot 53) : `serializeLayout` coûte 111-150 ms à 500
   modules, et trois lecteurs périodiques le rappelaient (relevé « modifié ? » de l'atelier toutes les 1,5 s, résumé de
   l'atelier chaque seconde, pose vivante toutes les 1,5 s), glissé compris, scène immobile comprise. Le constructeur
   n'expose aucun signal de changement : la VERSION bouge donc à chaque geste de l'utilisateur (ceux d'ACAL1661, plus le
   relâchement du pointeur), et un geste garde le relevé ouvert `FENETRE_EFFETS_MS` (ce qu'il déclenche en différé :
   recalcul, réponse serveur appliquée). Un battement (`BATTEMENT_RELEVE_MS`) relève de toute façon ce qui changerait sans
   aucun geste. Pendant un GLISSÉ (pointeur enfoncé qui a bougé), aucun relevé : il se fait au relâchement. Chaque lecteur
   tient sa propre garde (sa version relevée), toutes sur cette définition. */
export const FENETRE_EFFETS_MS = 10000
export const BATTEMENT_RELEVE_MS = 15000

export function creerGardeReleve(cible, vue, maintenant = () => Date.now()) {
  let version = 1
  let versionRelevee = 0
  let ouvertJusqua = 0
  let dernierReleve = -Infinity
  let enfonce = false
  let glisse = false
  const bouger = () => { version += 1; ouvertJusqua = maintenant() + FENETRE_EFFETS_MS }
  const relacher = () => { if (!enfonce) return; enfonce = false; glisse = false; bouger() }
  const surGeste = (e) => { if (e.type === 'pointerdown') enfonce = true; bouger() }
  const surDeplacement = (e) => { if (!enfonce) return; if (e.buttons === 0) relacher(); else glisse = true } // relâché hors fenêtre
  // en capture, `blur` de la fenêtre voit aussi celui de chaque élément (le glissé de la carte ôte le focus d'un champ) :
  // seule la fenêtre qui perd le focus relâche le glissé
  const surFocusPerdu = (e) => { if (!e.target?.nodeType) relacher() } // la fenêtre n'est pas un nœud
  const ecoutes = [...EVENEMENTS_DE_GESTE.map((nom) => [cible, nom, surGeste]), [cible, 'pointermove', surDeplacement],
    [cible, 'pointerup', relacher], [cible, 'pointercancel', relacher], [vue, 'blur', surFocusPerdu]]
  ecoutes.forEach(([c, nom, f]) => c?.addEventListener(nom, f, { capture: true }))
  return {
    glisseEnCours: () => glisse,
    aRelever: () => !glisse && (version !== versionRelevee || maintenant() < ouvertJusqua
      || maintenant() - dernierReleve >= BATTEMENT_RELEVE_MS),
    noterReleve: () => { versionRelevee = version; dernierReleve = maintenant() },
    arreter: () => ecoutes.forEach(([c, nom, f]) => c?.removeEventListener(nom, f, { capture: true })),
  }
}

/** La garde d'un lecteur périodique, posée sur le document tant que `actif` : `ref.current` (ou `null` hors montage). */
export function useGardeReleve(actif = true) {
  const ref = useRef(null)
  useEffect(() => {
    if (!actif) return undefined
    const garde = creerGardeReleve(document, window)
    ref.current = garde
    return () => { garde.arreter(); if (ref.current === garde) ref.current = null }
  }, [actif])
  return ref
}
