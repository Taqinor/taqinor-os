import { useEffect, useMemo, useState } from 'react'
import installationsApi from '../../api/installationsApi'
import toutesLesPages from '../../pages/parametres/toutesLesPages'

/** Le matériel demandé depuis chaque chantier et pas encore décidé : `Map(id du chantier → lignes)`,
    lu sur les demandes d'achat soumises. Illisible ou sans droit : vide, les cartes ne changent pas. */
export default function useDemandesTerrain(actif) {
  const [demandes, setDemandes] = useState([])
  useEffect(() => {
    if (!actif || !installationsApi.getDemandesAchat) return undefined
    let vivant = true
    toutesLesPages((params) => installationsApi.getDemandesAchat(params, { suppressErrorToast: true }), { statut: 'soumise' })
      .then((l) => { if (vivant) setDemandes(Array.isArray(l) ? l : []) }).catch(() => {})
    return () => { vivant = false }
  }, [actif])
  return useMemo(() => {
    const m = new Map()
    demandes.forEach((d) => { if (d.chantier != null && d.lignes?.length) m.set(d.chantier, [...(m.get(d.chantier) ?? []), ...d.lignes]) })
    return m
  }, [demandes])
}
