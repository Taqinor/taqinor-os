/* Envoi d'un geste du panneau : une clé par envoi, le 409 « dépassement » se renvoie avec la même clé. */
import { useRef, useState } from 'react'
import useEnvois from '../../commun/useEnvois'
import { makeOpId } from '../../../../lib/offlineOutbox'
import { frenchError } from '../../../../lib/frenchError'

export default function useGeste(onFait) {
  const { envoyer } = useEnvois()
  const [enCours, setEnCours] = useState(false)
  const [refus, setRefus] = useState(null) // { phrases, depassement }
  const cles = useRef([])
  const faites = useRef(0)

  /** `envois` : [{ url, corps }], envoyés dans l'ordre ; une ligne déjà passée n'est pas renvoyée. */
  const lancer = async (titre, envois, { accepter = false } = {}) => {
    if (!accepter) { cles.current = []; faites.current = 0 }
    setEnCours(true)
    setRefus(null)
    let dernier = null
    try {
      for (let i = faites.current; i < envois.length; i += 1) {
        cles.current[i] ||= makeOpId()
        const { url, corps } = envois[i]
        dernier = await envoyer({ titre, url, cle: cles.current[i], corps: accepter ? { ...corps, accepter_depassement: true } : corps })
        faites.current = i + 1
      }
      onFait?.(dernier?.donnees)
    } catch (err) {
      const d = err?.response?.data
      const depassement = d?.code === 'depassement'
      setRefus({
        depassement: depassement ? envois : null,
        phrases: depassement && d.lignes?.length ? d.lignes.map((l) => l.message || d.detail)
          : [d?.detail || frenchError(err, "Le serveur n'a pas répondu. Réessayez.")],
      })
    } finally { setEnCours(false) }
  }
  return { lancer, enCours, refus }
}
