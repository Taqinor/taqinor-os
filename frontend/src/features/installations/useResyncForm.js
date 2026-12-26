import { useEffect, useRef, useState } from 'react'

/* ACHT57 / ACHT102 — resynchronise un formulaire sur sa valeur serveur après
   chaque rafraîchissement : un champ NON touché suit la nouvelle valeur
   serveur, un champ édité par l'utilisateur garde sa saisie. Le diff envoyé se
   calcule contre `initial`, donc un champ périmé n'est jamais renvoyé.
   `envoi` : les valeurs du dernier enregistrement RÉUSSI (sinon `false`). Un
   champ resté tel qu'envoyé prend la valeur servie, même remise en forme par
   le serveur (« 7 » → « 7.00 ») ; retouché depuis, il garde sa saisie.
   UNE seule implémentation pour les formulaires `fields` et `mes` de la fiche
   chantier. */
export function useResyncForm(initial, setForm, envoi = false) {
  const cle = JSON.stringify(initial)
  const base = useRef(cle)
  const envoiTraite = useRef(false)
  useEffect(() => {
    const envoyes = envoiTraite.current === envoi ? false : envoi
    if (base.current === cle && !envoyes) return
    const ancien = JSON.parse(base.current)
    base.current = cle
    envoiTraite.current = envoi
    const pareil = (a, b) => JSON.stringify(a) === JSON.stringify(b)
    setForm((f) => Object.fromEntries(Object.keys(initial).map(
      (k) => [k, pareil(f[k], ancien[k]) || (envoyes && k in envoyes && pareil(f[k], envoyes[k]))
        ? initial[k] : f[k]])))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `cle` encode `initial` : seul son changement resynchronise (ACHT57, D-ENF22)
  }, [cle, envoi])
}

export default useResyncForm

/**
 * AERR91 — état local qui SUIT une clé (id de la fiche affichée) : quand le
 * composant est re-rendu avec une AUTRE clé, l'état repart de `valeur`,
 * réinitialisé pendant le rendu (patron React « ajuster l'état quand une prop
 * change », sans effet). Renvoie `[etat, setEtat, cleChangee]` — `cleChangee`
 * est vrai le temps du rendu où la clé vient de changer (l'état servi est
 * encore l'ancien : lire `valeur` à sa place).
 */
export function useEtatSuivi(cle, valeur) {
  const [etat, setEtat] = useState(valeur)
  const [cleVue, setCleVue] = useState(cle)
  const cleChangee = cleVue !== cle
  if (cleChangee) { setCleVue(cle); setEtat(valeur) }
  return [etat, setEtat, cleChangee]
}
