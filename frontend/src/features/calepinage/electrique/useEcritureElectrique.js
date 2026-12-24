/* R105-7 — une carte de l'étape Électrique écrit avec le jeton de sa lecture (`ecritureElectrique.js`). Le conflit ouvert
   se montre par `<AvisConflit>` : « Garder ma saisie » (`garder`) ou « Recharger » (`recharger`). */
import { useCallback, useRef, useState } from 'react'
import { conflitsEnMots, ecrireAvecJeton, PAS_RELU, phraseSansReponse, PORTE_ENTREE } from './ecritureElectrique'

/* `vocabulaire` : { libelles, mots } propres à la carte (chemin → libellé, valeur codée → mot affiché). */
export function useEcritureElectrique(id, { relire = null, porte = PORTE_ENTREE, vocabulaire } = {}) {
  const [enCours, setEnCours] = useState(false)
  const [attente, setAttente] = useState(null)
  const derniere = useRef(null) // { lecture, corps } : la dernière écriture acceptée de cette carte

  /* `demande` : { corps, lecture (la réponse du GET), depart, geste, config, apres(res), refus(err, phrase) }. `phrase` est
     la phrase à montrer quand le serveur n'a rien refusé : pas de réseau, pas de réponse, relecture en panne. */
  const ecrire = useCallback((demande) => {
    setEnCours(true)
    setAttente(null)
    const propre = derniere.current && derniere.current.lecture === demande.lecture ? derniere.current.corps : {}
    return ecrireAvecJeton(id, porte, demande, propre)
      .then((issue) => {
        if (issue.conflits) {
          setAttente({ demande, corps: issue.corps, lue: issue.lue, bruts: issue.conflits })
          return null
        }
        derniere.current = { lecture: demande.lecture, corps: { ...propre, ...issue.corps } }
        return Promise.resolve(issue.res).then(demande.apres).catch((err) => demande.refus?.(err, PAS_RELU))
      }, (err) => {
        // Écrit, mais pas relu : c'est tout de même la dernière écriture de cette carte.
        if (err?.ecrit) derniere.current = { lecture: demande.lecture, corps: { ...propre, ...err.ecrit } }
        return demande.refus?.(err, phraseSansReponse(err))
      })
      .finally(() => setEnCours(false))
  }, [id, porte])

  const garder = () => {
    const { demande, corps, lue } = attente
    return ecrire({ ...demande, corps, lecture: lue, depart: lue.entree, geste: false })
  }
  const recharger = () => {
    setAttente(null)
    return relire?.()
  }
  const candidats = attente ? attente.lue.candidats ?? attente.demande.lecture?.candidats : null
  return { ecrire, enCours, conflits: attente && conflitsEnMots(attente.bruts, candidats, vocabulaire), garder, recharger }
}
