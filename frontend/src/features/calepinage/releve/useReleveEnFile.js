import { useCallback, useEffect, useRef, useState } from 'react'
import { mettreReleveEnFile, oublierReleveEnFile, rejouerReleve, releveEnAttente } from '../fileEnvoiPhotos'

/* ACAL1810 — le relevé de visite terminé HORS LIGNE : gardé dans la file des photos (même magasin, même rejeu), renvoyé
   seul au retour du réseau et à l'ouverture de l'écran. `onEnvoye(releve)` : le serveur l'a pris ; `onRefus(refus)` : il l'a
   refusé (message + champs). `enAttente` se lit dans la file : il survit au rechargement. */
export default function useReleveEnFile(calepinageId, { onEnvoye, onRefus }) {
  const [enAttente, setEnAttente] = useState(false)
  const [echecLecture, setEchecLecture] = useState(false) // Lot 69 — la file non relue se dit
  const rappels = useRef({ onEnvoye, onRefus })
  useEffect(() => { rappels.current = { onEnvoye, onRefus } })

  const renvoyer = useCallback(async () => {
    if (!calepinageId || (typeof navigator !== 'undefined' && navigator.onLine === false)) return
    const r = await rejouerReleve(calepinageId)
    setEnAttente(r.restantes > 0)
    if (r.envoye) rappels.current.onEnvoye?.(r.releve, { ancien: !!r.ancien })
    if (r.refus) rappels.current.onRefus?.(r.refus)
  }, [calepinageId])

  const relire = useCallback(async () => {
    try {
      setEnAttente(!!(await releveEnAttente(calepinageId)))
      setEchecLecture(false)
      await renvoyer()
    } catch {
      setEchecLecture(true)
    }
  }, [calepinageId, renvoyer])

  useEffect(() => {
    if (!calepinageId) return undefined
    let vivant = true
    Promise.resolve(releveEnAttente(calepinageId)).then((oui) => { if (vivant) setEnAttente(!!oui) })
      .catch(() => { if (vivant) setEchecLecture(true) })
    Promise.resolve().then(renvoyer).catch(() => {})
    const auRetour = () => { Promise.resolve(renvoyer()).catch(() => {}) }
    window.addEventListener('online', auRetour)
    return () => { vivant = false; window.removeEventListener('online', auRetour) }
  }, [calepinageId, renvoyer])

  const garder = async (corps, releveId, cle = null) => {
    await mettreReleveEnFile(calepinageId, { corps, releveId, cle })
    setEnAttente(true)
  }
  const oublier = async () => {
    await oublierReleveEnFile(calepinageId)
    setEnAttente(false)
  }
  return { enAttente, echecLecture, relire, garder, oublier, renvoyer }
}
