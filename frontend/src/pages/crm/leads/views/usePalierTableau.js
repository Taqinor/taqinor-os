// Plafond de rendu du tableau des leads (« Charger plus », « Voir les N
// autres ») et retour repéré sur la ligne de départ.
import { startTransition, useEffect, useMemo, useRef, useState } from 'react'
import { ecrireStockage, retirerStockage } from '../../../../lib/stockageBestEffort.js'
import { avecLesCrees, monterSections } from './sectionsUrgence'
import { LIST_RETOUR_KEY, REPERE_MS, lireSession, ligneVisible } from './memoireTableau'

/* APX9 — palier de RENDU de la liste (le pendant de RENDER_CAP=40 du kanban).
   Une ligne de tableau coûte bien moins qu'une carte, et la Liste EST la vue
   dense (APX5) : la faire cliquer tous les 40 leads irait contre sa raison
   d'être. 200 monte tout jusqu'à 200 leads — la très grande majorité des
   pipelines — et borne le pire cas. */
const LIST_RENDER_CAP = 200
// L5F-167 — les lignes posées tout de suite : celles que l'écran montre (38 px l'une). Les autres
// suivent juste après l'affichage : les 200 d'un coup retardaient la bascule depuis « Par étape ».
const lignesImmediates = () => Math.max(20, Math.ceil(window.innerHeight / 36))

export default function usePalierTableau({
  sort, tri, listGroup, filtres, crees, sorted, ordonnes, sections,
  ficheOuverte, listeComplete, wrapRef, theadRef,
}) {
  /* APX9 — PLAFOND DE RENDU (même principe que le kanban, taille adaptée).
     -------------------------------------------------------------------------
     `fetchLeads` charge toutes les pages en mémoire et cette vue montait
     CHAQUE ligne. Le plafond ne touche que le RENDU : « Charger plus » découpe
     plus loin dans le tableau DÉJÀ chargé — zéro appel réseau, zéro dépendance.
     Palier de 200 (contre 40 pour le kanban) : une ligne de tableau coûte bien
     moins qu'une carte, et la Liste EST la vue dense — la faire cliquer tous
     les 40 leads irait contre sa raison d'être. */
  const [palierChoisi, setLimiteRendu] = useState(LIST_RENDER_CAP)
  // Un retour attend peut-être une ligne plus basse : tout est alors posé d'un coup.
  const [pose, setPose] = useState(() => lireSession(LIST_RETOUR_KEY) != null)
  useEffect(() => {
    if (pose) return undefined
    let apres
    const image = requestAnimationFrame(() => {
      apres = setTimeout(() => startTransition(() => setPose(true)))
    })
    return () => { cancelAnimationFrame(image); clearTimeout(apres) }
  }, [pose])
  const [premieres] = useState(lignesImmediates)
  const entier = pose || sorted.length <= premieres
  const limiteRendu = entier ? palierChoisi : premieres
  // Un retour commence au montage ou à la fermeture de la fiche, et ne sert qu'une fois.
  const retourAttendu = useRef(true)
  const finirRetour = () => {
    retourAttendu.current = false
    retirerStockage('session', LIST_RETOUR_KEY)
  }
  const chargerPlus = () => {
    finirRetour()
    setLimiteRendu((n) => n + LIST_RENDER_CAP)
  }
  // « Voir les N autres » : le palier suivant d'une seule section.
  const [ajouts, setAjouts] = useState({})
  const voirPlus = (cle) => {
    finirRetour()
    setAjouts((a) => ({ ...a, [cle]: (a[cle] ?? 0) + LIST_RENDER_CAP }))
  }
  // Un changement de tri/filtre/groupe repart du premier palier (sinon on
  // garderait « 400 lignes montées » sur une liste qui n'en a plus que 12).
  // Un lead modifié (nouveau tableau `leads`) garde les lignes déjà montées.
  // Remise au 1er palier quand le tri/filtre/groupe change : reinitialisation
  // ponctuelle d'un plafond d'affichage, jamais une cascade (la valeur posee
  // est une constante, elle ne peut pas re-declencher l'effet).
  // eslint-disable-next-line react-hooks/set-state-in-effect -- remise du plafond d'affichage au 1er palier (constante, pas de cascade) (D-ENF22)
  useEffect(() => { setLimiteRendu(LIST_RENDER_CAP); setAjouts({}) }, [sort, tri, listGroup, filtres])
  const rendus = useMemo(() => avecLesCrees(sorted, limiteRendu, crees), [sorted, limiteRendu, crees])
  const restants = sorted.length - rendus.length
  const montees = useMemo(
    () => (sections ? monterSections(sections, limiteRendu, ajouts, crees) : null),
    [sections, limiteRendu, ajouts, crees],
  )

  // Au retour (fiche fermée, ou liste remontée après une autre page), la ligne
  // de départ est montée si le palier l'exclut et repérée ; la page ne défile
  // que si elle ne se voit pas. Lead sorti de la liste, groupe replié, ou liste
  // changée entre-temps (filtre, tri, groupe, « Charger plus ») : le retour est
  // abandonné, il ne ferait que déplacer la page plus tard.
  const [repereId, setRepereId] = useState(null)
  // Un lead qu'on vient de créer est repéré de la même façon, où que le tri le range.
  const creeVu = useRef(crees.at(-1))
  useEffect(() => {
    const id = crees.at(-1)
    if (id === creeVu.current) return
    creeVu.current = id
    ecrireStockage('session', LIST_RETOUR_KEY, JSON.stringify(id))
    retourAttendu.current = true
  }, [crees])
  const affichage = JSON.stringify([sort, tri, listGroup, filtres])
  const affichageVu = useRef(affichage)
  useEffect(() => {
    if (affichageVu.current !== affichage) {
      affichageVu.current = affichage
      finirRetour()
    }
    if (ficheOuverte) retourAttendu.current = true
    if (ficheOuverte || !retourAttendu.current) return
    const id = lireSession(LIST_RETOUR_KEY)
    const ligne = wrapRef.current?.querySelector(`tr.lv-row[data-lead-id="${id}"]`)
    if (ligne) {
      finirRetour()
      if (!ligneVisible(ligne, wrapRef.current, theadRef.current)) ligne.scrollIntoView?.({ block: 'center' })
      setRepereId(id)
      return
    }
    if (!entier) return // le reste des lignes arrive : on cherchera alors
    const lead = sorted.find((l) => l.id === id)
    if (!lead) {
      if (id == null || listeComplete) finirRetour()
      return
    }
    const groupe = listGroup === 'stage' ? ordonnes.filter((l) => l.stage === lead.stage) : ordonnes
    const palier = Math.ceil((groupe.indexOf(lead) + 1) / LIST_RENDER_CAP) * LIST_RENDER_CAP
    // eslint-disable-next-line react-hooks/set-state-in-effect -- palier élargi une fois, au retour
    if (palier > limiteRendu) setLimiteRendu(palier)
    else finirRetour()
  }, [ficheOuverte, sorted, ordonnes, affichage, listGroup, limiteRendu, entier, listeComplete, wrapRef, theadRef])
  useEffect(() => {
    // Les 2 s ne courent qu'une fois toutes les lignes posées : leur pose, lente, les épuisait.
    if (repereId == null || !entier) return undefined
    const t = setTimeout(() => setRepereId(null), REPERE_MS)
    return () => clearTimeout(t)
  }, [repereId, entier])
  return { limiteRendu, palier: palierChoisi, rendus, restants, montees, chargerPlus, voirPlus, repereId }
}
