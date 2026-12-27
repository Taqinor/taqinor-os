import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom'

/**
 * Le bouton Retour du téléphone ferme d'abord ce qui est ouvert sur la page.
 *
 * Tant qu'une couche est ouverte, UNE étape d'historique marquée (`lpCouche`)
 * est posée au-dessus de la page, sous la même adresse : la page n'est jamais
 * remontée, la liste garde sa place. Fermer par un autre chemin (croix,
 * Échap, enregistrement) reprend l'étape : aucune étape fantôme.
 *
 * `couches` : [ouverte, fermer] dans l'ordre de fermeture. Sans `fermer`, la
 * couche se ferme elle-même sur la touche Échap, qu'on lui envoie : sa garde
 * (« Abandonner les modifications ? ») reste la sienne, et la couche la plus
 * haute à l'écran répond la première.
 */
const MARQUE = 'lpCouche'

export default function useRetourCouche(couches) {
  const location = useLocation()
  const navigate = useNavigate()
  const type = useNavigationType()
  const posee = useRef(false)
  const attente = useRef(null) // navigation demandée, pas encore arrivée
  const [, relancer] = useState(0)

  useEffect(() => {
    const marquee = Boolean(location.state?.[MARQUE])
    const dessus = couches.find(([ouverte]) => ouverte)

    if (attente.current) {
      const { retrait, cle } = attente.current
      const arrivee = retrait ? type === 'POP' && location.key !== cle : marquee
      if (!arrivee) return
      attente.current = null
    }

    const poser = (replace) => {
      const params = new URLSearchParams(location.search)
      // Déjà retirés de l'adresse par la page : ne pas les y remettre.
      params.delete('new')
      params.delete('onglet')
      const search = params.toString()
      attente.current = { retrait: false, cle: location.key }
      navigate(
        { pathname: location.pathname, search: search ? `?${search}` : '', hash: location.hash },
        { replace, preventScrollReset: true, state: { ...location.state, [MARQUE]: true } },
      )
    }
    const retirer = () => {
      posee.current = false
      attente.current = { retrait: true, cle: location.key }
      navigate(-1)
    }

    if (posee.current && !marquee) {
      if (type !== 'POP') {
        // L'adresse a été réécrite par-dessus l'étape : elle a perdu sa marque.
        if (dessus) poser(true)
        else retirer()
        return
      }
      // Retour.
      posee.current = false
      if (!dessus) return
      if (dessus[1]) dessus[1]()
      else {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      }
      // La couche (ou une autre) peut rester ouverte : revoir au rendu suivant.
      queueMicrotask(() => relancer((n) => n + 1))
      return
    }

    if (marquee) {
      posee.current = true
      if (!dessus) retirer()
    } else if (dessus) {
      poser(false)
    }
  })
}
