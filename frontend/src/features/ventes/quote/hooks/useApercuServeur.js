// CIQ223 — LE hook d'aperçu serveur partagé (C&I étude, C&I économie) :
// débondi, annulable en vol (AbortController + jeton `cancelled`), jamais
// périmé — le résultat est EFFACÉ au début de chaque appel et la réponse
// d'une saisie dépassée est jetée. `corps` = `null` ⇒ aucun appel.
// `appeler(body, {signal})` rend une promesse axios ; `corpsServi` nomme la
// saisie qui a produit `donnees`.
// T4-X6-010 / 011 — `precedentes` = la dernière réponse REÇUE, gardée pendant le
// calcul suivant (les cartes restent en place sous « Calcul en cours… », jamais
// lues comme `donnees`) et effacée sur un échec (pas d'anciens chiffres) ;
// `relancer()` rejoue la dernière saisie (« Réessayer ») ; au retour du réseau
// (`online`), un échec est rejoué tout seul.
import { useEffect, useRef, useState } from 'react'
import { useDebouncedValue } from '../../../../lib/debounce'

export function useApercuServeur(corps, { appeler, erreurParDefaut, delai = 500 }) {
  const corpsKey = corps ? JSON.stringify(corps) : null
  const debouncedKey = useDebouncedValue(corpsKey, delai)
  const [donnees, setDonnees] = useState(null)
  const [precedentes, setPrecedentes] = useState(null)
  const [chargement, setChargement] = useState(false)
  const [erreur, setErreur] = useState(null)
  const [corpsServi, setCorpsServi] = useState(null)
  // CIQ224 — le champ NOMMÉ par un 400 du serveur (`{detail, champ}`).
  const [erreurChamp, setErreurChamp] = useState(null)
  const [essai, setEssai] = useState(0)
  // Course réseau (lot 13, ci3) : l'état d'échec et l'appel en vol sont suivis par des refs posées DANS le
  // cycle de l'appel (pas par un effet après rendu), sinon un `online` reçu avant cet effet est perdu.
  // `retourPendantVol` : un `online` reçu pendant un appel ; si cet appel échoue, il est relancé UNE fois.
  const enEchec = useRef(false)
  const enVol = useRef(false)
  const retourPendantVol = useRef(false)

  useEffect(() => {
    const auRetour = () => {
      if (enVol.current) { retourPendantVol.current = true; return }
      if (enEchec.current) { enEchec.current = false; setEssai((n) => n + 1) }
    }
    window.addEventListener('online', auRetour)
    return () => window.removeEventListener('online', auRetour)
  }, [])

  useEffect(() => {
    if (!debouncedKey) {
      enEchec.current = false
      enVol.current = false
      retourPendantVol.current = false
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reflète l'absence de corps (D-ENF22)
      setDonnees(null)
      setPrecedentes(null)
      setCorpsServi(null)
      setChargement(false)
      setErreur(null)
      setErreurChamp(null)
      return undefined
    }
    let body
    try { body = JSON.parse(debouncedKey) } catch { body = null }
    if (!body) return undefined

    let cancelled = false
    const controller = new AbortController()
    // `null` = l'API n'expose pas (encore) cet aperçu : aucun appel.
    const promesse = appeler(body, { signal: controller.signal })
    if (!promesse) return undefined
    enEchec.current = false
    enVol.current = true
    retourPendantVol.current = false
    setChargement(true)
    setErreur(null)
    setErreurChamp(null)
    setDonnees(null)
    setCorpsServi(null)
    promesse
      .then((res) => {
        if (cancelled) return
        enVol.current = false
        retourPendantVol.current = false
        setDonnees(res.data)
        setPrecedentes(res.data)
        setCorpsServi(debouncedKey)
      })
      .catch((err) => {
        if (cancelled) return
        enVol.current = false
        if (err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError') return
        const detail = err?.response?.data?.detail
        setErreur(typeof detail === 'string' && detail ? detail : erreurParDefaut)
        setErreurChamp(err?.response?.data?.champ || null)
        setPrecedentes(null)
        if (retourPendantVol.current) {
          // le réseau est revenu pendant cet appel : relancé une fois, tout seul
          retourPendantVol.current = false
          setEssai((n) => n + 1)
        } else {
          enEchec.current = true
        }
      })
      .finally(() => { if (!cancelled) setChargement(false) })
    return () => { cancelled = true; enVol.current = false; controller.abort() }
    // `appeler` est une référence stable (méthode de ventesApi) : seul le corps relance.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `appeler` est une référence stable (méthode de ventesApi) : seul le corps relance (D-ENF22)
  }, [debouncedKey, essai])

  const relancer = () => setEssai((n) => n + 1)
  return { donnees, precedentes, chargement, erreur, erreurChamp, corpsServi, corpsKey, relancer }
}
