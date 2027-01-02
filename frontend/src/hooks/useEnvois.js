// DT-31, DT-32, DT-33 — envoyer plusieurs fichiers, un par un. Chaque fichier a
// son état ; celui qui échoue reste dans la liste et repart sans être rechoisi.
import { useCallback, useRef, useState } from 'react'
import { frenchError } from '../lib/frenchError'

/** Pourquoi le fichier n'est pas parti, et s'il peut repartir tel quel. */
export function raisonDeLEchec(err) {
  const code = err?.response?.status
  if (!code) return { motif: 'Pas parti : plus de réseau.', rejouable: true }
  if (code === 429) return { motif: 'Pas parti : trop d’envois d’un coup. Patientez une minute.', rejouable: true }
  if (code >= 500) return { motif: 'Pas parti : le serveur ne répond pas.', rejouable: true }
  if (code === 413) return { motif: 'Refusé : fichier trop lourd.', rejouable: false }
  return { motif: frenchError(err, 'Refusé par le serveur.'), rejouable: false }
}

/** `envoyerUn(fichier, avancement, contexte)` rend une promesse ; `apres(arrives, rates)`
    est appelé à la fin d'une série où au moins un fichier est arrivé. */
export default function useEnvois(envoyerUn, apres) {
  const [lignes, setLignes] = useState([])
  const [enCours, setEnCours] = useState(false)
  const attente = useRef([])
  const actif = useRef(false)
  const numero = useRef(0)

  const changer = useCallback((cle, champs) => setLignes(
    (l) => l.map((ligne) => (ligne.cle === cle ? { ...ligne, ...champs } : ligne))), [])

  const derouler = useCallback(async () => {
    if (actif.current) return
    actif.current = true
    setEnCours(true)
    let arrives = 0
    let rates = 0
    while (attente.current.length) {
      const { cle, fichier, contexte } = attente.current.shift()
      changer(cle, { etat: 'envoi', avancement: 0, motif: null })
      try {
        await envoyerUn(fichier, (avancement) => changer(cle, { avancement }), contexte)
        changer(cle, { etat: 'fait' })
        arrives += 1
      } catch (err) {
        changer(cle, { etat: 'rate', ...raisonDeLEchec(err) })
        rates += 1
      }
    }
    actif.current = false
    setEnCours(false)
    if (arrives) apres?.(arrives, rates)
  }, [envoyerUn, apres, changer])

  /** `refus` : fichiers écartés avant l'envoi, `[{ file, error }]`. */
  const ajouter = useCallback((fichiers, { contexte, refus = [] } = {}) => {
    const nouvelles = [
      ...fichiers.map((fichier) => ({ fichier, contexte, etat: 'attente' })),
      ...refus.map(({ file, error }) => ({ fichier: file, etat: 'rate', motif: error, rejouable: false })),
    ].map((ligne) => ({ ...ligne, cle: (numero.current += 1), nom: ligne.fichier.name }))
    // Une série finie laisse la place ; ce qui peut encore repartir reste.
    const fini = !actif.current
    setLignes((l) => [...(fini ? l.filter((x) => x.etat === 'rate' && x.rejouable) : l), ...nouvelles])
    attente.current.push(...nouvelles.filter((x) => x.etat === 'attente'))
    return fichiers.length ? derouler() : Promise.resolve()
  }, [derouler])

  const reessayer = useCallback((cles) => {
    const aRefaire = lignes.filter((l) => l.etat === 'rate' && l.rejouable && (!cles || cles.includes(l.cle)))
    setLignes((l) => l.map((x) => (aRefaire.some((a) => a.cle === x.cle) ? { ...x, etat: 'attente', motif: null } : x)))
    attente.current.push(...aRefaire)
    return derouler()
  }, [lignes, derouler])

  const vider = useCallback(() => setLignes([]), [])

  return { lignes, enCours, ajouter, reessayer, vider }
}
