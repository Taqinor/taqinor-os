import { useEffect, useRef } from 'react'

let numero = 0

/**
 * Le geste « retour » du téléphone ferme d'abord la couche ouverte, puis seulement quitte l'écran. Même principe que
 * les feuilles des tâches (`FeuilleACrans`) : tant que la couche est ouverte, une entrée d'historique marquée, sans
 * changement d'adresse, se tient au-dessus de celle de l'écran. Le retour la consomme ; toute autre fermeture la retire.
 *
 * @param {boolean} ouverte
 * @param {() => void} onRetour  Ferme la couche.
 */
export default function useRetourDabord(ouverte, onRetour) {
  const retour = useRef(onRetour)
  useEffect(() => { retour.current = onRetour }, [onRetour])

  useEffect(() => {
    if (!ouverte) return undefined
    numero += 1
    const moi = numero
    const enTete = () => window.history.state?.lwCouche === moi
    const surPop = () => { if (!enTete()) retour.current() }
    // Un tour plus tard : le double montage du mode strict ne laisse ainsi aucune entrée orpheline. L'état du
    // routeur est conservé dans l'entrée, sinon il ne saurait plus où il en est.
    const pose = setTimeout(() => {
      window.history.pushState({ ...window.history.state, lwCouche: moi }, '')
      window.addEventListener('popstate', surPop)
    }, 0)
    return () => {
      clearTimeout(pose)
      window.removeEventListener('popstate', surPop)
      if (enTete()) window.history.back()
    }
  }, [ouverte])
}
