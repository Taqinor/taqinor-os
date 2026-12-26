// « Consommé » : la quantité « Utilisé » de chaque ligne. Elle s'enregistre en quittant le champ ou par
// Entrée. Fermer le panneau (Échap, retour du navigateur) ou changer d'application l'enregistre aussi ;
// recharger la page l'envoie et fait poser la question par le navigateur.
import { useEffect, useRef, useState } from 'react'
import { toNumber } from '../../../lib/format'

export function useQuantitesUtilisees(dernier, enregistrer) {
  // Dernière quantité envoyée et pas encore relue (file hors ligne) : la ligne affiche encore l'ancienne.
  const envoyees = useRef({})
  const tapees = useRef({}) // ligne → { ligne, valeur } : tapée, champ pas encore quitté
  const [affichees, setAffichees] = useState({}) // quantité telle qu'à l'écran

  const derniereConnue = (ligne) => {
    const li = dernier.current?.lignes?.find((l) => l.id === ligne.id) ?? ligne
    return { li, avant: li.id in envoyees.current ? envoyees.current[li.id] : li.quantite_utilisee }
  }

  // Quitter le champ sans changer la valeur n'envoie rien (« 216 » = « 216.00 »).
  const saisir = async (ligne, valeur) => {
    delete tapees.current[ligne.id]
    const { li, avant } = derniereConnue(ligne)
    setAffichees((a) => ({ ...a, [li.id]: valeur }))
    if (toNumber(valeur) === toNumber(avant)) return
    envoyees.current[li.id] = valeur
    const r = await enregistrer(li, { ligne: li.id, quantite_utilisee: valeur })
    // Une saisie plus récente de la même ligne garde la main.
    if (envoyees.current[li.id] !== valeur) return
    if (!r) envoyees.current[li.id] = avant
    else if (!r.queued) delete envoyees.current[li.id]
  }

  /** Envoie ce qui est tapé et pas encore quitté ; rend le nombre de quantités parties. Un champ vidé n'en est pas une. */
  const garder = () => {
    const aEnvoyer = Object.values(tapees.current).filter(({ ligne, valeur }) => (
      toNumber(valeur) !== null && toNumber(valeur) !== toNumber(derniereConnue(ligne).avant)))
    aEnvoyer.forEach(({ ligne, valeur }) => { saisir(ligne, valeur) })
    return aEnvoyer.length
  }
  const garderRef = useRef(garder)
  useEffect(() => { garderRef.current = garder })
  useEffect(() => {
    const quandCache = () => { if (document.visibilityState === 'hidden') garderRef.current() }
    const avantDeQuitter = (e) => {
      if (garderRef.current() === 0) return
      e.preventDefault()
      e.returnValue = '' // requis par certains navigateurs
    }
    document.addEventListener('visibilitychange', quandCache)
    window.addEventListener('beforeunload', avantDeQuitter)
    return () => {
      document.removeEventListener('visibilitychange', quandCache)
      window.removeEventListener('beforeunload', avantDeQuitter)
      garderRef.current()
    }
  }, [])

  /** Les gestes du champ « Utilisé » d'une ligne. */
  const champ = (ligne) => ({
    onChange: (e) => { tapees.current[ligne.id] = { ligne, valeur: e.target.value } },
    onBlur: (e) => saisir(ligne, e.target.value),
    onKeyDown: (e) => { if (e.key === 'Enter') { e.preventDefault(); saisir(ligne, e.target.value) } },
  })

  return { affichees, saisir, champ }
}
