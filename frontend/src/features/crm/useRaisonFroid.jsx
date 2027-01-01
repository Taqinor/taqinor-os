// ERR-ACVI9-KANBAN-FROID — la question « pourquoi au Froid ? » des gestes
// unitaires (glisser du kanban, sélecteur de la liste, menu d'étape de la fiche) :
// même forme que `useConfirmerRecul`, une promesse. Elle rend le code choisi, ou
// `null` si l'utilisateur annule (l'appelant n'écrit alors RIEN). Le serveur reste
// seul juge (`parquer_lead`).
// L5F-308 — avec `envoyer(raison)`, l'écriture part depuis le dialogue : un texte
// de refus rendu s'affiche sous la raison et le dialogue reste ouvert.
import { useCallback, useRef, useState } from 'react'
import RaisonFroidDialog from './RaisonFroidDialog'

export function useRaisonFroid() {
  const [lead, setLead] = useState(null)
  const [refus, setRefus] = useState('')
  const [enCours, setEnCours] = useState(false)
  const question = useRef(null)
  const demander = useCallback((fiche, envoyer) => new Promise((resolve, reject) => {
    question.current = { resolve, reject, envoyer }
    setRefus('')
    setEnCours(false)
    setLead(fiche)
  }), [])
  const fermer = useCallback(() => {
    question.current = null
    setLead(null)
  }, [])
  const finir = useCallback(async (raison) => {
    const q = question.current
    if (!q) return
    if (!raison || !q.envoyer) {
      fermer()
      q.resolve(raison)
      return
    }
    setRefus('')
    setEnCours(true)
    let texte
    try {
      texte = await q.envoyer(raison)
    } catch (err) {
      fermer()
      q.reject(err)
      return
    }
    setEnCours(false)
    if (texte) {
      setRefus(texte)
      return
    }
    fermer()
    q.resolve(raison)
  }, [fermer])
  const effacerRefus = useCallback(() => setRefus(''), [])
  return {
    demanderRaisonFroid: demander,
    dialogueRaisonFroid: lead ? (
      <RaisonFroidDialog lead={lead} refus={refus} enCours={enCours}
                         onChangeRaison={effacerRefus} onFin={finir} />
    ) : null,
  }
}
