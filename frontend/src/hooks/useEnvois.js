// DT-31, DT-32, DT-33 — envoyer plusieurs fichiers, un par un. Chaque fichier a
// son état ; celui qui échoue reste dans la liste et repart sans être rechoisi.
import { useCallback, useEffect, useRef, useState } from 'react'
import { frenchError } from '../lib/frenchError'
import { toast } from '../ui/Toaster'

/** Dix mégaoctets sur un réseau de chantier : le délai ordinaire couperait l'envoi. */
export const DELAI_ENVOI_MS = 120000

/** Pourquoi le fichier n'est pas parti, et s'il peut repartir tel quel. */
export function raisonDeLEchec(err) {
  if (err?.motif) return { motif: err.motif, rejouable: false }
  const code = err?.response?.status
  if (!code && err?.code === 'ECONNABORTED') return { motif: 'Pas parti : le réseau est trop lent.', rejouable: true }
  if (!code) return { motif: 'Pas parti : plus de réseau.', rejouable: true }
  if (code === 429) return { motif: 'Pas parti : trop d’envois d’un coup. Patientez une minute.', rejouable: true }
  if (code >= 500) return { motif: 'Pas parti : le serveur ne répond pas.', rejouable: true }
  if (code === 413) return { motif: 'Refusé : fichier trop lourd.', rejouable: false }
  // « Format non supporté… », sans le nom du champ devant.
  const dit = [err.response?.data?.file].flat()[0]
  return { motif: typeof dit === 'string' ? dit : frenchError(err, 'Refusé par le serveur.'), rejouable: false }
}

/** `envoyerUn(fichier, avancement, contexte)` rend une promesse ; `apres(arrives, rates)`
    est appelé à la fin d'une série où un fichier est arrivé, ou a pu arriver. `dejaLa(fichier)`
    (DT-55) rend le document identique déjà rangé : l'envoi attend alors un choix.
    `preparer(fichier)` rend le fichier à envoyer, ou jette `{ motif }`. */
export default function useEnvois(envoyerUn, apres, dejaLa, preparer) {
  const [lignes, setLignes] = useState([])
  const [enCours, setEnCours] = useState(false)
  const attente = useRef([])
  const actif = useRef(false)
  const numero = useRef(0)
  const affichee = useRef(true)

  // Quitter la fiche n'arrête pas l'envoi ; fermer la page, si : on prévient.
  useEffect(() => { affichee.current = true; return () => { affichee.current = false } }, [])
  useEffect(() => {
    if (!enCours) return undefined
    const retenir = (e) => e.preventDefault()
    window.addEventListener('beforeunload', retenir)
    return () => window.removeEventListener('beforeunload', retenir)
  }, [enCours])

  const changer = useCallback((cle, champs) => setLignes(
    (l) => l.map((ligne) => (ligne.cle === cle ? { ...ligne, ...champs } : ligne))), [])

  const derouler = useCallback(async () => {
    if (actif.current) return
    actif.current = true
    setEnCours(true)
    let arrives = 0
    let rates = 0
    const perdus = []
    const deja = []
    while (attente.current.length) {
      const { cle, fichier, contexte, voulu } = attente.current.shift()
      changer(cle, { etat: 'envoi', avancement: 0, motif: null })
      try {
        const pret = preparer ? await preparer(fichier) : fichier
        const document = voulu ? null : await dejaLa?.(pret)
        if (document) {
          changer(cle, { etat: 'deja', document })
          deja.push(fichier.name)
          rates += 1
          continue
        }
        await envoyerUn(pret, (avancement) => changer(cle, { avancement }), contexte)
        changer(cle, { etat: 'fait' })
        arrives += 1
      } catch (err) {
        changer(cle, { etat: 'rate', ...raisonDeLEchec(err) })
        rates += 1
        perdus.push(fichier.name)
      }
    }
    // La liste n'est plus à l'écran : l'échec se dit quand même.
    if (perdus.length && !affichee.current) toast.error(`Pas envoyé : ${perdus.join(', ')}. Ajoutez-le de nouveau sur sa fiche.`)
    if (deja.length && !affichee.current) toast.info(`Déjà dans la bibliothèque, pas renvoyé : ${deja.join(', ')}.`)
    actif.current = false
    setEnCours(false)
    // Une réponse perdue en route : relire dit ce qui est vraiment arrivé.
    if (arrives || perdus.length) apres?.(arrives, rates)
  }, [envoyerUn, apres, changer, dejaLa, preparer])

  /** `refus` : fichiers écartés avant l'envoi, `[{ file, error }]`. */
  const ajouter = useCallback((fichiers, { contexte, refus = [] } = {}) => {
    const nouvelles = [
      ...fichiers.map((fichier) => ({ fichier, contexte, etat: 'attente' })),
      ...refus.map(({ file, error }) => ({ fichier: file, etat: 'rate', motif: error, rejouable: false })),
    ].map((ligne) => ({ ...ligne, cle: (numero.current += 1), nom: ligne.fichier.name }))
    // Une série finie laisse la place ; ce qui peut encore repartir reste.
    const fini = !actif.current
    setLignes((l) => [...(fini ? l.filter((x) => x.etat === 'deja' || (x.etat === 'rate' && x.rejouable)) : l), ...nouvelles])
    attente.current.push(...nouvelles.filter((x) => x.etat === 'attente'))
    return fichiers.length ? derouler() : Promise.resolve()
  }, [derouler])

  /** Sans `cles` : tout ce qui a échoué. Un fichier « déjà là » repart s'il est nommé. */
  const reessayer = useCallback((cles) => {
    const aRefaire = lignes.filter((l) => (cles ? cles.includes(l.cle) : l.etat === 'rate') && (l.rejouable || l.etat === 'deja'))
      .map((l) => ({ ...l, voulu: l.etat === 'deja' }))
    setLignes((l) => l.map((x) => (aRefaire.some((a) => a.cle === x.cle) ? { ...x, etat: 'attente', motif: null } : x)))
    attente.current.push(...aRefaire)
    return derouler()
  }, [lignes, derouler])

  const vider = useCallback(() => setLignes([]), [])
  const oublier = useCallback((cle) => setLignes((l) => l.filter((x) => x.cle !== cle)), [])

  return { lignes, enCours, ajouter, reessayer, vider, oublier }
}
