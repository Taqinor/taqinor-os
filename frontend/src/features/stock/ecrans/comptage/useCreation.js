import { useRef, useState } from 'react'
import { makeOpId } from '../../../../lib/offlineOutbox'
import { frenchError } from '../../../../lib/frenchError'
import { adresses, lectures } from '../../commun/api'
import useEnvois from '../../commun/useEnvois'
import { lieu } from '../../commun/mots'

const SANS_REPONSE = 'Pas de réponse du serveur. Réessayez avec le réseau.'
const SANS_ARTICLE = "La feuille est revenue sans aucun article : le comptage n'est pas ouvert."

/* Créer la feuille d'un lieu, remplie et démarrée en une fois. Jamais gardé sur le téléphone : la suite a besoin de
   la réponse. La clé reste après une panne, donc un nouvel appui ne fait pas deux feuilles. Un comptage déjà en cours
   (409) se reprend : son identifiant est celui que `lieux/` sert. */
export default function useCreation() {
  const { sansReseau, envoyer } = useEnvois()
  const [envoi, setEnvoi] = useState(false)
  const [refus, setRefus] = useState(null)
  const [aReprendre, setAReprendre] = useState(null)
  const cles = useRef(new Map())
  const oublier = () => { setRefus(null); setAReprendre(null) }
  const creer = async (l) => {
    if (!cles.current.has(l.id)) cles.current.set(l.id, makeOpId())
    const cle = cles.current.get(l.id)
    setEnvoi(true)
    oublier()
    try {
      const rendu = await envoyer({ titre: `Comptage : ${lieu(l.nom)}`, url: adresses.comptages, cle, gardable: false,
        corps: { emplacement: l.id, intitule: lieu(l.nom), avec_les_articles: true } })
      cles.current.delete(l.id)
      if (rendu.donnees?.lignes?.length) return rendu.donnees.id
      setRefus(SANS_ARTICLE)
      return null
    } catch (e) {
      setRefus(e?.response ? frenchError(e, "Le comptage n'a pas été créé.") : SANS_REPONSE)
      if (e?.response?.status === 409) {
        const lieux = await lectures.lieux().catch(() => [])
        setAReprendre(lieux?.find((x) => x.id === l.id)?.comptage_en_cours?.id ?? null)
      }
      return null
    } finally {
      setEnvoi(false)
    }
  }
  return { creer, envoi, refus, aReprendre, horsLigne: sansReseau, oublier }
}
