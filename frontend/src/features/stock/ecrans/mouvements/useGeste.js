/* Envoi d'un geste du panneau. Une clé par envoi, tenue jusqu'à son succès ; « quand même » ne vaut que pour le
   refus montré, avec le même contenu : un nouveau 409 se remontre. */
import { useState } from 'react'
import useEnvois from '../../commun/useEnvois'
import { frenchError } from '../../../../lib/frenchError'
import useCles from './useCles'

const empreinte = (e) => `${e.id} ${JSON.stringify(e.corps)}`

export default function useGeste(onFait) {
  const { envoyer } = useEnvois()
  const cles = useCles()
  const [enCours, setEnCours] = useState(false)
  const [refus, setRefus] = useState(null) // { phrases, montre }

  /** `envois` : [{ id, url, corps }], dans l'ordre. `onPasse(envoi)` retire ce qui est parti. */
  const lancer = async (titre, envois, { accepter = null, onPasse } = {}) => {
    setEnCours(true)
    setRefus(null)
    const reponses = []
    try {
      for (const e of envois) {
        const corps = accepter === empreinte(e) ? { ...e.corps, accepter_depassement: true } : e.corps
        try {
          reponses.push(await envoyer({ titre, url: e.url, cle: cles.de(e.id), corps, gardable: e.gardable }))
        } catch (err) {
          const d = err?.response?.data
          const depassement = d?.code === 'depassement'
          const phrases = depassement && d.lignes?.length ? d.lignes.map((l) => l.message || d.detail)
            : [d?.detail || frenchError(err, "Le serveur n'a pas répondu. Réessayez.")]
          const n = reponses.length
          if (n) phrases.push(`${n} article${n > 1 ? 's sont déjà passés' : ' est déjà passé'} et ne repartir${n > 1 ? 'ont' : 'a'} pas.`)
          setRefus({ phrases, montre: depassement ? empreinte(e) : null })
          return
        }
        cles.fini(e.id)
        onPasse?.(e)
      }
      onFait?.({ garde: reponses.some((r) => r?.etat === 'garde'), donnees: reponses.at(-1)?.donnees })
    } finally { setEnCours(false) }
  }
  return { lancer, enCours, refus }
}
