import { useState } from 'react'
import { frenchError } from '../../lib/frenchError'
import { frErrDetail } from '../../lib/frErr'
import { toast } from '../../ui/confirm'
import { erreursDeReponse } from './valeursAvant'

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
  const [refus, setRefus] = useState({ champs: {}, saisie: null })
  // La saisie de référence est celle du premier rendu qui suit la réponse.
  if (etat && etat.cle === null) setEtat({ ...etat, cle })
  const echouer = (e) => {
    setEtat({ ok: false, phrase: phraseNonEnregistre(e), cle: null })
    setRefus({ champs: erreursDeReponse(e), saisie })
  }
  return {
    resultat: etat && (etat.cle === null || etat.cle === cle) ? etat : null,
    /** Les refus par champ : chacun s'efface quand on corrige SON champ. */
    erreurs: Object.fromEntries(Object.entries(refus.champs).filter(
      ([champ]) => JSON.stringify(saisie?.[champ]) === JSON.stringify(refus.saisie?.[champ]))),
    /** Change à chaque réponse, jamais à la frappe : un bloc fermé le reste. */
    signal: refus,
    reussir: () => { setEtat({ ok: true, cle: null }); setRefus({ champs: {}, saisie: null }) },
    echouer,
    /** Pages de réglages : la phrase reste près du bouton, le toast est gardé. */
    refuser: (e) => {
      echouer(e)
      toast.error(frErrDetail(e, "L'enregistrement a échoué."))
    },
    effacer: () => setEtat(null),
  }
}
