/* R105-7 — l'état des « Saisies électriques » : l'entrée LUE (le repère), son jeton de version (`empreinte`) et la saisie de
   l'écran. Une écriture n'envoie que les clés changées, avec le jeton lu. Refusée parce que les réglages ont changé
   ailleurs (409 `document_modifie`), elle relit et rapproche : des champs différents se rejoignent sans rien demander ; un
   même champ changé des deux côtés ouvre un conflit que seul l'utilisateur tranche.
   R105-1 — un champ s'enregistre quand on le quitte (comme à l'étape Toit). Ce qui n'est pas enregistré est gardé dans
   l'onglet et rendu au retour ; quitter la page avec une saisie en attente pose la question.
   R105-8 — sans réseau, rien ne repart tout seul et l'écran ne le promet pas : la saisie reste, « Réessayer » la renvoie. */
import { useCallback, useEffect, useRef, useState } from 'react'
import calepinageApi from '../../../api/calepinageApi'
import { useNavigationGuard } from '../../../hooks/useNavigationGuard'
import { toastError } from '../../../lib/toast'
import { useDirtyGuard } from '../../../ui/useDirtyGuard'
import { estPanneReseau } from '../brouillon'
import { MESSAGE_DELAI_DEPASSE } from '../../../lib/apiError'
import { estDelaiDepasse } from '../delaiReseau'
import { lireConflit } from '../conflitEcriture'
import { garderBrouillonSaisies, lireBrouillonSaisies } from './brouillonSaisies'
import {
  configEcriture, estEnregistre, ESSAIS, lireServeur, PAS_RETROUVE, phraseSansReponse, RELECTURE_EN_PANNE, RETROUVE,
  sansRefus, SANS_REPONSE, SANS_RESEAU,
} from './ecritureElectrique'
import { refusParChamp } from './entreeElectrique'
import { corpsAuDepart, corpsModifie, depuisEntree, rapprocher } from './SaisiesElectriques.helpers'

const NON_ACCEPTEE = 'Saisies non enregistrées : le serveur n’a pas accepté la saisie.'
const MODIFIEES_AILLEURS = 'Saisies non enregistrées : ces réglages ont été modifiés ailleurs.'
const ILLISIBLE = 'Pas encore enregistré : un nombre n’est pas lisible, corrigez-le.'
const QUITTER = 'Des saisies électriques ne sont pas enregistrées. Restez sur la page pour les enregistrer.'

const VIDE = { entree: null, empreinte: null, saisie: null, conflit: null }

const resteAEnvoyer = ({ entree, saisie, conflit }) => (
  Boolean(saisie) && (Boolean(conflit) || Object.keys(corpsModifie(saisie, entree)).length > 0))

export function useSaisiesElectriques(id, { lectureSeule = false } = {}) {
  // Le `ref` porte l'état COURANT pour une écriture en cours (on tape pendant qu'elle part) ; l'état React l'affiche.
  const courant = useRef(VIDE)
  const [etat, setEtat] = useState(VIDE)
  const enCours = useRef(false)
  const aRefaire = useRef(null) // un départ de champ pendant une écriture : rejoué à sa fin
  const corpsRefuse = useRef('') // un même corps refusé n'est pas renvoyé à chaque départ de champ
  const monte = useRef(false)
  const enLecture = useRef(lectureSeule)
  const [enregistrement, setEnregistrement] = useState(false)
  const [erreurLecture, setErreurLecture] = useState(null)
  const [essaiLecture, setEssaiLecture] = useState(0) // « Réessayer » relit
  const [erreurs, setErreurs] = useState({})
  const [message, setMessage] = useState('')
  const [horsLigne, setHorsLigne] = useState(null) // la phrase à montrer avec « Réessayer »
  const [retrouvees, setRetrouvees] = useState(false)

  const poser = useCallback((partie) => {
    courant.current = { ...courant.current, ...partie }
    const { entree, saisie } = courant.current
    if (!enLecture.current) garderBrouillonSaisies(id, resteAEnvoyer(courant.current) ? { entree, saisie } : null)
    setEtat(courant.current)
  }, [id])
  const changer = (fn) => { setMessage(''); poser({ saisie: fn(courant.current.saisie) }) }

  /** L'état relu, posé sous la saisie ; `false` quand un même champ a changé des deux côtés (rien n'est alors remplacé). */
  const accueillir = useCallback((base, lu) => {
    const { saisie, conflits } = rapprocher(base, courant.current.saisie, lu.entree)
    if (conflits.length) {
      poser({ entree: base, conflit: lu })
      return false
    }
    poser({ ...lu, saisie, conflit: null })
    return true
  }, [poser])

  useEffect(() => { enLecture.current = lectureSeule }, [lectureSeule])

  useEffect(() => {
    monte.current = true
    let actif = true
    lireServeur(id)
      .then((lu) => {
        if (!actif) return
        const garde = enLecture.current ? null : lireBrouillonSaisies(id)
        if (garde) {
          poser(garde)
          accueillir(garde.entree, lu)
          setRetrouvees(true)
        } else poser({ ...lu, saisie: depuisEntree(lu.entree), conflit: null })
        setErreurLecture(null)
      })
      .catch((err) => {
        if (actif) setErreurLecture(estDelaiDepasse(err) ? `Saisies électriques pas encore lues. ${MESSAGE_DELAI_DEPASSE}` : 'Saisies électriques indisponibles.')
      })
    return () => { actif = false; monte.current = false }
  }, [id, poser, accueillir, essaiLecture])

  /** Une écriture, rejouée sur l'état relu tant que rien n'est à trancher. Rend le message à montrer. */
  const ecrire = async (partiel) => {
    for (let essai = 1; ; essai += 1) {
      const { entree, empreinte, saisie } = courant.current
      const { corps, attente } = partiel ? corpsAuDepart(saisie, entree) : { corps: corpsModifie(saisie, entree), attente: '' }
      if (Object.keys(corps).length === 0) {
        setHorsLigne(null)
        if (!attente) setErreurs({}) // revenu à la valeur enregistrée : plus rien n'est refusé
        corpsRefuse.current = ''
        // Une écriture sans réponse avait abouti, ou l'autre onglet a posé les mêmes valeurs : elles SONT enregistrées.
        if (essai > 1) return ['Saisies enregistrées.', attente].filter(Boolean).join(' ')
        return partiel ? attente : 'Aucune saisie à enregistrer.'
      }
      if (partiel && corpsRefuse.current === JSON.stringify(corps)) return attente
      setErreurs({})
      setEnregistrement(true) // seulement quand quelque chose part : la garde de sortie se lève pendant ce temps
      try {
        await calepinageApi.calepinages.enregistrerEntreeElectrique(id, corps, configEcriture(empreinte))
      } catch (err) {
        // Sans réponse ou 5xx : ce n'est pas un refus, le serveur est relu avant de dire quoi que ce soit.
        const relu = sansRefus(err) ? await lireServeur(id).catch(() => null) : null
        if (relu && estEnregistre(corps, relu.entree)) {
          accueillir({ ...entree, ...corps }, relu)
          setRetrouvees(false)
          return [RETROUVE, attente].filter(Boolean).join(' ')
        }
        if (relu && !estPanneReseau(err)) err.phrase = PAS_RETROUVE
        if (!lireConflit(err)?.documentModifie || essai === ESSAIS) {
          corpsRefuse.current = err?.response ? JSON.stringify(corps) : ''
          throw err
        }
        const lu = await lireServeur(id).catch(() => null)
        if (!lu) throw Object.assign(new Error('relecture'), { phrase: RELECTURE_EN_PANNE })
        if (!accueillir(entree, lu)) return ''
        continue
      }
      // Écrit : ce qui a été tapé pendant l'envoi reste à l'écran. Relecture en panne : l'ancien jeton est gardé, la
      // prochaine écriture sera donc refusée puis rapprochée, jamais acceptée à l'aveugle.
      const base = { ...entree, ...corps }
      const lu = await lireServeur(id).catch(() => null)
      if (lu) accueillir(base, lu)
      else poser({ entree: base })
      setRetrouvees(false)
      return ['Saisies enregistrées.', attente].filter(Boolean).join(' ')
    }
  }

  /** L'écran n'est plus là pour montrer le refus (étape quittée) : il est dit en notification. */
  const direSiParti = (texte) => {
    if (!monte.current) toastError(`${texte} Rouvrez « Saisies électriques » pour les retrouver.`)
  }

  /** `partiel` : au départ d'un champ ; sinon le bouton, qui envoie tout. */
  const enregistrer = async ({ partiel = false } = {}) => {
    if (courant.current.conflit) return
    if (enCours.current) {
      aRefaire.current = { partiel: partiel && aRefaire.current?.partiel !== false }
      return
    }
    enCours.current = true
    if (!partiel) setMessage('')
    try {
      const texte = await ecrire(partiel)
      setHorsLigne(null)
      // Un départ de champ sans rien à écrire laisse « Saisies enregistrées. » en place.
      setMessage((avant) => texte || (avant === ILLISIBLE ? '' : avant))
      if (courant.current.conflit) direSiParti(MODIFIEES_AILLEURS)
    } catch (err) {
      // Sans réponse (le bandeau « Réessayer » la porte) ; une erreur 5xx se dit sous la saisie.
      const sansReponse = !err?.response
      const coupure = sansReponse ? (err.phrase ?? (estPanneReseau(err) ? SANS_RESEAU : SANS_REPONSE)) : null
      setHorsLigne(coupure)
      if (coupure) {
        direSiParti(coupure)
        return
      }
      const conflit = lireConflit(err)?.documentModifie
      const phrase = err?.phrase ?? (conflit ? null : phraseSansReponse(err))
      const parChamp = phrase || conflit ? {} : refusParChamp(err?.response?.data)
      const refus = Object.keys(parChamp).length
        ? parChamp
        : { saisies: phrase ?? (conflit ? RELECTURE_EN_PANNE : NON_ACCEPTEE) }
      setErreurs(refus)
      direSiParti(refus.saisies ?? `Saisies non enregistrées : ${Object.values(refus).join(' ')}`)
    } finally {
      enCours.current = false
      setEnregistrement(false)
    }
    const suite = aRefaire.current
    aRefaire.current = null
    if (suite) await enregistrer(suite)
  }

  /** Au départ d'un champ. Un nombre que le navigateur ne sait pas lire vaut « vide » pour l'écran : ne jamais l'envoyer. */
  const quitterChamp = (illisible) => {
    if (lectureSeule) return
    if (illisible) setMessage(ILLISIBLE)
    else enregistrer({ partiel: true })
  }

  /** « Garder ma saisie » : elle repart de l'état relu ; changé encore ailleurs entre-temps, il sera redemandé. */
  const garder = () => {
    const { entree, saisie, conflit } = courant.current
    poser({ ...conflit, saisie: rapprocher(entree, saisie, conflit.entree).saisie, conflit: null })
    return enregistrer()
  }

  /** « Recharger » : les valeurs enregistrées, la saisie d'ici est abandonnée ; rien n'est écrit. */
  const recharger = () => {
    const { conflit } = courant.current
    setErreurs({})
    poser({ ...conflit, saisie: depuisEntree(conflit.entree), conflit: null })
  }

  /** « Abandonner ma saisie » : retour aux valeurs enregistrées, rien n'est écrit. */
  const abandonner = () => {
    setErreurs({})
    setMessage('')
    setHorsLigne(null)
    setRetrouvees(false)
    poser({ saisie: depuisEntree(courant.current.entree) })
  }

  const { entree, saisie, conflit } = etat
  const enAttente = !lectureSeule && resteAEnvoyer(etat)
  useDirtyGuard(enAttente, QUITTER)
  // Une écriture partie au départ du champ va au bout même si l'écran est quitté : pas de question pour elle.
  useNavigationGuard(enAttente && !enregistrement, QUITTER)
  return {
    entree, saisie, erreurs, erreurLecture, enregistrement, message, changer, enregistrer, quitterChamp, garder,
    recharger, abandonner, horsLigne, retrouvees: retrouvees && enAttente && !conflit,
    relireEntree: () => { setErreurLecture(null); setEssaiLecture((n) => n + 1) },
    conflits: conflit ? rapprocher(entree, saisie, conflit.entree).conflits : null,
  }
}
