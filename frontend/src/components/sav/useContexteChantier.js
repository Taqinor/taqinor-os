// XS-F4 — lectures du contexte d'un ticket : les chantiers de SON client, puis
// les équipements du chantier choisi.
import { useEffect, useState } from 'react'
import savApi from '../../api/savApi'
import installationsApi from '../../api/installationsApi'
import { lireToutesLesPages } from '../../utils/fetchAllPages'

const AUCUN = []

/**
 * `null` tant que rien ne peut être proposé (droit absent, lecture refusée, vue
 * réduite sans le client) : la fiche garde alors le chantier en lecture seule.
 * La liste des chantiers n'a pas de filtre par client : tri côté écran.
 */
export function useChantiersDuClient(client, actif) {
  const [chantiers, setChantiers] = useState(null)
  useEffect(() => {
    if (!actif || !client) return undefined
    let vivant = true
    lireToutesLesPages((params) => installationsApi.getInstallations({ annule: 'sans', ...params }))
      .then((lus) => {
        if (!vivant || lus.some((c) => c.client === undefined)) return
        setChantiers(lus.filter((c) => String(c.client) === String(client)))
      })
      .catch(() => {})
    return () => { vivant = false }
  }, [client, actif])
  return chantiers
}

/** Les équipements du chantier choisi (toutes les pages) et leur relecture. */
export function useEquipementsDuChantier(chantier) {
  const [lu, setLu] = useState({ cle: '', liste: AUCUN })
  const [tour, setTour] = useState(0)
  const cle = String(chantier || '')
  useEffect(() => {
    if (!cle) return undefined
    let vivant = true
    lireToutesLesPages((params) => savApi.getEquipements({ installation: Number(cle), ...params }))
      .then((liste) => { if (vivant) setLu({ cle, liste }) })
      .catch(() => {})
    return () => { vivant = false }
  }, [cle, tour])
  return [lu.cle === cle ? lu.liste : AUCUN, () => setTour((n) => n + 1)]
}
