/* L5S-190 — une ouverture du panneau « Script d'appel » = un envoi. La ligne remonte parfois son panneau (et React,
   en mode strict, rejoue les effets) : l'ouverture n'est finie que si rien ne la reprend au tour suivant. L'envoi
   est muet : un échec ne montre rien et ne retient rien. */
import { useEffect } from 'react'
import suiviApi from './suiviApi'

const ouvertes = new Map()

export function useOuvertureScript({ lead, scriptCle, actif, place }) {
  useEffect(() => {
    if (!actif || !lead || !scriptCle) return undefined
    const id = `${place}:${lead}:${scriptCle}`
    if (!ouvertes.has(id)) Promise.resolve().then(() => suiviApi.noterOuvertureScript({ lead, script_cle: scriptCle })).catch(() => {})
    ouvertes.set(id, null)
    return () => {
      const jeton = {}
      ouvertes.set(id, jeton)
      queueMicrotask(() => { if (ouvertes.get(id) === jeton) ouvertes.delete(id) })
    }
  }, [actif, lead, scriptCle, place])
}
