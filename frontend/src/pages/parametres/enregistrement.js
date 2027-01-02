import { useState } from 'react'
import { frenchError } from '../../lib/frenchError'
import { frErrDetail } from '../../lib/frErr'
import { toast } from '../../ui/confirm'

/* Gestes d'enregistrement PARTAGÉS des sections Paramètres : un seul endroit,
   jamais recopiés section par section. */

/** TP-39 — la phrase d'un échec : la saisie reste, le champ est nommé quand le
    serveur le nomme. */
export function phraseNonEnregistre(e) {
  return `Non enregistré, votre saisie est gardée. ${frenchError(e, 'Réessayez.')}`
}

/** TP-39 — résultat du dernier enregistrement. Il reste affiché tant que
    `saisie` n'a pas changé : « Enregistré » ne couvre jamais une modification
    faite après coup. */
export function useResultatEnregistrement(saisie) {
  const cle = JSON.stringify(saisie ?? null)
  const [etat, setEtat] = useState(null)
  // La saisie de référence est celle du premier rendu qui suit la réponse.
  if (etat && etat.cle === null) setEtat({ ...etat, cle })
  const echouer = (e) => setEtat({ ok: false, phrase: phraseNonEnregistre(e), cle: null })
  return {
    resultat: etat && (etat.cle === null || etat.cle === cle) ? etat : null,
    reussir: () => setEtat({ ok: true, cle: null }),
    echouer,
    /** Pages de réglages : la phrase reste près du bouton, le toast est gardé. */
    refuser: (e) => {
      echouer(e)
      toast.error(frErrDetail(e, "L'enregistrement a échoué."))
    },
    effacer: () => setEtat(null),
  }
}
