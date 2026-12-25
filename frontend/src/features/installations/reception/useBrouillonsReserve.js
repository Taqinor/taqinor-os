import { useState } from 'react'

const sans = (id) => (b) => Object.fromEntries(Object.entries(b).filter(([cle]) => cle !== String(id)))

/* Ce qu'on a tapé dans « Modifier » reste gardé tant que le serveur ne l'a pas enregistré (refus, passe-outre annulé,
   réseau coupé) : rouvrir la réserve le retrouve. `phrase` : les textes changés et non enregistrés (jamais une gravité ou une date seules). `oublier` : la fenêtre a été fermée sans enregistrer. */
export default function useBrouillonsReserve() {
  const [brouillons, setBrouillons] = useState({})
  const oublier = (id) => setBrouillons(sans(id))
  const envoyer = async ({ id, description }, corps, appel) => {
    setBrouillons((b) => ({ ...sans(id)(b), [id]: { ...corps, reecrit: corps.description !== description } }))
    const rendu = await appel()
    oublier(id)
    return rendu
  }
  const textes = Object.values(brouillons).filter((c) => c.reecrit).map((c) => `« ${c.description} »`)
  const phrase = textes.length ? `Votre texte n'est pas enregistré : ${textes.join(', ')}.` : null
  return { brouillons, envoyer, oublier, phrase }
}
