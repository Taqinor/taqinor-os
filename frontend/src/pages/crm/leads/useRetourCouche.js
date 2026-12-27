import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import {
  UNSAFE_DataRouterContext as Routeur, UNSAFE_DataRouterStateContext as EtatRouteur,
  useLocation, useNavigate, useNavigationType,
} from 'react-router-dom'

/**
 * Le bouton Retour du téléphone ferme d'abord ce qui est ouvert sur la page.
 *
 * Tant qu'une couche est ouverte, UNE étape d'historique marquée (`lpCouche`)
 * est posée au-dessus de la page, sous la même adresse : la page n'est jamais
 * remontée, la liste garde sa place. Fermer par un autre chemin (croix,
 * Échap, enregistrement) reprend l'étape : aucune étape fantôme.
 *
 * L'étape ne passe jamais devant l'utilisateur : tant qu'il navigue (route en
 * chargement, ou déjà partie sans que React l'ait rendue), rien n'est posé ni
 * repris ; et la reprise attend la fin de son appui, car le même appui ferme un
 * panneau PUIS suit un lien. L'état lu est celui du routeur, pas du rendu.
 *
 * `couches` : [ouverte, fermer] dans l'ordre de fermeture. Sans `fermer`, la
 * couche se ferme elle-même sur la touche Échap, qu'on lui envoie : sa garde
 * (« Abandonner les modifications ? ») reste la sienne, et la couche la plus
 * haute à l'écran répond la première.
 *
 * Rend `adresseLibre()` : la page n'y réécrit son adresse que si elle dit oui.
 */
const MARQUE = 'lpCouche'
// Un doigt levé précède son clic : au-delà, il n'y en aura pas (défilement, appui annulé).
const CLIC_APRES_APPUI_MS = 400
const REVOIR_MS = 50
// Une reprise que le navigateur n'a pas suivie ne gèle pas l'adresse plus longtemps.
const REPRISE_MAX_MS = 2000

/** Un appui (doigt ou souris) est-il en cours, clic compris ? */
function useAppuiEnCours() {
  const enCours = useRef(false)
  useEffect(() => {
    let fin
    const commence = () => { clearTimeout(fin); enCours.current = true }
    const finitDans = (ms) => () => {
      clearTimeout(fin)
      fin = setTimeout(() => { enCours.current = false }, ms)
    }
    const ecoutes = [
      ['pointerdown', commence],
      ['pointerup', finitDans(CLIC_APRES_APPUI_MS)],
      ['pointercancel', finitDans(CLIC_APRES_APPUI_MS)],
      ['click', finitDans(0)], // après tous les gestionnaires du clic
    ]
    ecoutes.forEach(([nom, fn]) => window.addEventListener(nom, fn, true))
    return () => {
      clearTimeout(fin)
      ecoutes.forEach(([nom, fn]) => window.removeEventListener(nom, fn, true))
    }
  }, [])
  return enCours
}

export default function useRetourCouche(couches) {
  const location = useLocation()
  const navigate = useNavigate()
  const type = useNavigationType()
  const routeur = useContext(Routeur)?.router
  useContext(EtatRouteur) // un rendu à chaque début et fin de navigation
  const appui = useAppuiEnCours()
  const posee = useRef(false)
  const [, relancer] = useState(0)
  const attente = useRef(null) // { cle, depuis } : navigation demandée ici, pas encore arrivée

  const cleRendue = useRef(location.key)
  useEffect(() => { cleRendue.current = location.key }, [location.key])
  // Stables : la page écrit son adresse quand ses filtres changent, pas à chaque navigation.
  const enRoute = useCallback(() => Boolean(routeur)
    && (routeur.state.navigation.state !== 'idle' || routeur.state.location.key !== cleRendue.current),
  [routeur])
  const adresseLibre = useCallback(() => !enRoute()
    && !(attente.current && Date.now() - attente.current.depuis < REPRISE_MAX_MS), [enRoute])

  useEffect(() => {
    if (enRoute() || attente.current?.cle === location.key) return undefined
    attente.current = null
    const marquee = Boolean(location.state?.[MARQUE])
    const dessus = couches.find(([ouverte]) => ouverte)
    const demander = (naviguer) => {
      attente.current = { cle: location.key, depuis: Date.now() }
      naviguer()
    }

    const poser = (replace) => {
      const params = new URLSearchParams(location.search)
      // Déjà retirés de l'adresse par la page : ne pas les y remettre.
      params.delete('new')
      params.delete('onglet')
      const search = params.toString()
      demander(() => navigate(
        { pathname: location.pathname, search: search ? `?${search}` : '', hash: location.hash },
        { replace, preventScrollReset: true, state: { ...location.state, [MARQUE]: true } },
      ))
    }

    // Rejugé à chaque rendu : une navigation partie entre-temps annule la reprise.
    let minuterie
    const retirer = () => {
      if (enRoute()) return
      if (appui.current) {
        minuterie = setTimeout(retirer, REVOIR_MS)
        return
      }
      posee.current = false
      demander(() => navigate(-1))
    }
    const retirerApresLeGeste = () => {
      minuterie = setTimeout(retirer, 0)
      return () => clearTimeout(minuterie)
    }

    if (marquee) {
      posee.current = true
      return dessus ? undefined : retirerApresLeGeste()
    }
    if (posee.current && type === 'REPLACE') {
      // L'adresse a été réécrite par-dessus l'étape : elle a perdu sa marque.
      if (!dessus) return retirerApresLeGeste()
      poser(true)
      return undefined
    }
    const retour = posee.current && type === 'POP'
    posee.current = false
    if (!dessus) return undefined
    if (!retour) {
      poser(false)
      return undefined
    }
    if (dessus[1]) dessus[1]()
    else {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    }
    // La couche (ou une autre) peut rester ouverte : revoir au rendu suivant.
    queueMicrotask(() => relancer((n) => n + 1))
    return undefined
  })

  return adresseLibre
}
