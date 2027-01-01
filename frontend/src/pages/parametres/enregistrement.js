import { useState } from 'react'
import { frenchError } from '../../lib/frenchError'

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
  return {
    resultat: etat && (etat.cle === null || etat.cle === cle) ? etat : null,
    reussir: () => setEtat({ ok: true, cle: null }),
    echouer: (e) => setEtat({ ok: false, phrase: phraseNonEnregistre(e), cle: null }),
    effacer: () => setEtat(null),
  }
}
