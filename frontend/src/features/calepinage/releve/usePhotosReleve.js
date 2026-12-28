import { useCallback, useEffect, useRef, useState } from 'react'
import calepinageApi from '../../../api/calepinageApi'
import { apercusEnAttente, compterEnAttente, deposerOuMettreEnFile, genresEnAttente, rejouerFile } from '../fileEnvoiPhotos'
import { refusServeur } from '../commun/refusServeur'
import { dateDuJour } from './releveTelephone'

// L93 (ACAL1836) — le texte d'une erreur du navigateur est en anglais (« The I/O read operation failed. ») : jamais montré.
const MESSAGE_PHOTO_ILLISIBLE = 'La photo n’a pas pu être gardée sur ce téléphone : reprenez-la, ou choisissez-en une autre.'

/* Les photos de site du calepinage pour l'écran téléphone : la liste servie (`GET photos/`),
   le dépôt par la file hors ligne EXISTANTE (ACAL892, même corps que l'onglet Photos), le
   rejeu au retour du réseau (comme `PhotoSiteCalage`) et le compte RÉEL de la file. */
export default function usePhotosReleve(calepinageId) {
  const [photos, setPhotos] = useState([])
  const [enAttente, setEnAttente] = useState(0)
  const [genresEnFile, setGenresEnFile] = useState([])
  /* T4-U4-021 — les genres ENVOYÉS par le rejeu mais pas encore relus dans la liste du serveur : ils restent comptés
     (« envoyée ») jusqu'à la relecture, jamais une tuile vidée et un compteur qui redescend pendant qu'elle se fait. */
  const [genresEnvoyes, setGenresEnvoyes] = useState([])
  /* ACAL1974 — les genres dont la photo gardée a été REFUSÉE au rejeu (vrai refus, 400) : la tuile le dit et rouvre
     l'appareil photo, jamais « en attente d'envoi » pour une photo qui n'est plus dans la file. */
  const [genresRefuses, setGenresRefuses] = useState([])
  const enFileRef = useRef([])
  /* ACAL1836 — la vignette de chaque photo gardée hors ligne : l'image locale (adresse d'objet), jamais une tuile sans image. */
  const [apercus, setApercus] = useState({})
  const apercusRef = useRef({})
  const poserApercu = useCallback((genre, blob) => {
    if (!blob || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return
    const avant = apercusRef.current[genre]
    apercusRef.current = { ...apercusRef.current, [genre]: URL.createObjectURL(blob) }
    if (avant && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(avant)
    setApercus(apercusRef.current)
  }, [])
  const retirerApercus = useCallback((genres) => {
    const reste = { ...apercusRef.current }
    let change = false
    genres.forEach((g) => {
      if (reste[g]) { if (typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(reste[g]); delete reste[g]; change = true }
    })
    if (change) { apercusRef.current = reste; setApercus(reste) }
  }, [])
  useEffect(() => () => {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') Object.values(apercusRef.current).forEach((u) => URL.revokeObjectURL(u))
  }, [])
  const [genresAnciens, setGenresAnciens] = useState([]) // photos envoyées après plus de 20 h en file : la tuile le dit
  const [enCours, setEnCours] = useState(null)
  const [message, setMessage] = useState(null)

  const recharger = useCallback(() => {
    if (!calepinageId) return
    Promise.resolve(calepinageApi.calepinages.photos?.(calepinageId))
      .then((res) => { setPhotos(res?.data?.photos ?? []); setGenresEnvoyes([]) })
      .catch(() => {})
  }, [calepinageId])

  /* Deux retours du réseau rapprochés (événement `online` + réouverture) ne rejouent pas la file deux fois : la même
     photo partait deux fois (mesuré sur la pile de revue, 24/11). */
  const rejeuEnCours = useRef(false)
  const envoyerLaFile = useCallback(() => {
    if (!calepinageId || (typeof navigator !== 'undefined' && navigator.onLine === false)) return
    if (rejeuEnCours.current) return
    rejeuEnCours.current = true
    Promise.resolve(rejouerFile(calepinageId)).finally(() => { rejeuEnCours.current = false }).then(async (r) => {
      setEnAttente(r?.restantes ?? 0)
      const refuses = (r?.refusees ?? []).map((x) => x?.genre).filter(Boolean)
      if (r?.envoyees || r?.refusees?.length) {
        // T4-X8-003 — les genres encore en file restent « en attente d'envoi » ; ceux partis passent « envoyée »,
        // sauf les refusés (ACAL1974), qui sortent aussi de la file et se disent refusés.
        const restants = r.restantes ? await Promise.resolve(genresEnAttente(calepinageId)).catch(() => enFileRef.current) : []
        const partis = enFileRef.current.filter((g) => !(restants ?? []).includes(g) && !refuses.includes(g))
        enFileRef.current = restants ?? []
        retirerApercus([...partis, ...refuses])
        setGenresEnvoyes((e) => [...e, ...partis])
        if (r.anciennes?.length) setGenresAnciens((a) => [...new Set([...a, ...r.anciennes])])
        setGenresRefuses((e) => [...new Set([...e, ...refuses])])
        setGenresEnFile(enFileRef.current)
        if (r.envoyees) recharger()
      }
      if (r?.refusees?.length) setMessage(r.refusees[0].message || 'Une photo gardée a été refusée par le serveur.')
    }).catch(() => {})
  }, [calepinageId, recharger, retirerApercus])

  useEffect(() => {
    if (!calepinageId) return undefined
    recharger()
    Promise.resolve(compterEnAttente(calepinageId)).then((n) => setEnAttente(n ?? 0)).catch(() => {})
    /* T4-X8-003 — après un rechargement, les photos gardées sont relues dans la file : chaque tuile dit « en attente
       d'envoi » et le compte les porte, jamais une tuile vide qui invite à reprendre la photo. */
    Promise.resolve(genresEnAttente(calepinageId)).then((genres) => {
      const enFile = [...new Set([...(genres ?? []), ...enFileRef.current])]
      enFileRef.current = enFile
      setGenresEnFile(enFile)
    }).catch(() => setMessage('Les photos gardées sur cet appareil n’ont pas pu être relues.'))
    Promise.resolve(apercusEnAttente(calepinageId)).then((m) => Object.entries(m ?? {}).forEach(([g, b]) => poserApercu(g, b))).catch(() => {})
    envoyerLaFile()
    window.addEventListener('online', envoyerLaFile)
    return () => window.removeEventListener('online', envoyerLaFile)
  }, [calepinageId, recharger, envoyerLaFile, poserApercu])

  /** Dépose (ou garde en file) UNE photo du genre donné ; rend l'id créé, sinon `null`. */
  const deposer = async (genre, fichier) => {
    if (!fichier || !calepinageId) return null
    setEnCours(genre)
    setMessage(null)
    setGenresRefuses((e) => e.filter((g) => g !== genre))
    setGenresAnciens((a) => a.filter((g) => g !== genre))
    try {
      const { enFile, res } = await deposerOuMettreEnFile(calepinageId, fichier, { genre, prise_le: dateDuJour() })
      if (enFile) {
        enFileRef.current = [...enFileRef.current, genre]
        poserApercu(genre, fichier)
        setGenresEnFile(enFileRef.current)
        setEnAttente(await compterEnAttente(calepinageId))
        return null
      }
      recharger()
      return res?.data?.photo?.id ?? null
    } catch (err) {
      const { message: motif, champs } = refusServeur(err)
      const texte = Object.values(champs ?? {})[0]
      setMessage(texte ? `Photo refusée : ${texte}` :(motif || (err?.name === 'OutboxQuotaError' && err.message) || MESSAGE_PHOTO_ILLISIBLE))
      return null
    } finally {
      setEnCours(null)
    }
  }

  return { photos, enAttente, apercus, genresEnFile, genresEnvoyes, genresRefuses, genresAnciens, enCours, message, deposer, recharger, envoyer: envoyerLaFile }
}
