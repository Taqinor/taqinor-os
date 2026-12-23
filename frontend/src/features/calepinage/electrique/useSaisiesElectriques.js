/* R105-7 — l'état des « Saisies électriques » : l'entrée LUE (le repère), son jeton de version (`empreinte`) et la saisie de
   l'écran. Une écriture n'envoie que les clés changées, avec le jeton lu. Refusée parce que les réglages ont changé
   ailleurs (409 `document_modifie`), elle relit et rapproche : des champs différents se rejoignent sans rien demander ; un
   même champ changé des deux côtés ouvre un conflit que seul l'utilisateur tranche. */
import { useCallback, useEffect, useRef, useState } from 'react'
import calepinageApi from '../../../api/calepinageApi'
import { lireConflit } from '../conflitEcriture'
import { refusParChamp } from './entreeElectrique'
import { corpsModifie, depuisEntree, rapprocher } from './SaisiesElectriques.helpers'

const NON_ACCEPTEE = 'Saisies non enregistrées : le serveur n’a pas accepté la saisie.'
const RELECTURE_EN_PANNE = 'Saisies non enregistrées : ces réglages ont été modifiés ailleurs et n’ont pas pu être relus. Réessayez.'
/** Relectures sans conflit tentées de suite (d'autres cartes écrivent la même entrée) avant de rendre la main. */
const ESSAIS = 3

const VIDE = { entree: null, empreinte: null, saisie: null, conflit: null }

const lireServeur = async (id) => {
  const { data } = (await calepinageApi.calepinages.entreeElectrique(id)) ?? {}
  return { entree: data?.entree ?? {}, empreinte: data?.empreinte ?? null }
}

/** Le refus est montré par l'écran, sous son champ ou en bandeau. Sans jeton servi, aucun en-tête : l'écriture reste acceptée. */
const configEcriture = (empreinte) => ({
  suppressErrorToast: true,
  ...(empreinte ? { headers: { 'If-Match': `"${empreinte}"` } } : {}),
})

export function useSaisiesElectriques(id) {
  // Le `ref` porte l'état COURANT pour une écriture en cours (on tape pendant qu'elle part) ; l'état React l'affiche.
  const courant = useRef(VIDE)
  const [etat, setEtat] = useState(VIDE)
  const enCours = useRef(false)
  const [enregistrement, setEnregistrement] = useState(false)
  const [erreurLecture, setErreurLecture] = useState(null)
  const [erreurs, setErreurs] = useState({})
  const [message, setMessage] = useState('')

  const poser = useCallback((partie) => {
    courant.current = { ...courant.current, ...partie }
    setEtat(courant.current)
  }, [])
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

  useEffect(() => {
    let monte = true
    lireServeur(id)
      .then((lu) => {
        if (!monte) return
        poser({ ...lu, saisie: depuisEntree(lu.entree), conflit: null })
        setErreurLecture(null)
      })
      .catch(() => { if (monte) setErreurLecture('Saisies électriques indisponibles.') })
    return () => { monte = false }
  }, [id, poser])

  /** Une écriture, rejouée sur l'état relu tant que rien n'est à trancher. Rend le message à montrer. */
  const ecrire = async () => {
    for (let essai = 1; ; essai += 1) {
      const { entree, empreinte, saisie } = courant.current
      const corps = corpsModifie(saisie, entree)
      if (Object.keys(corps).length === 0) return essai === 1 ? 'Aucune saisie à enregistrer.' : ''
      try {
        await calepinageApi.calepinages.enregistrerEntreeElectrique(id, corps, configEcriture(empreinte))
      } catch (err) {
        if (!lireConflit(err)?.documentModifie || essai === ESSAIS) throw err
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
      return 'Saisies enregistrées.'
    }
  }

  const enregistrer = async () => {
    if (enCours.current || courant.current.conflit) return
    enCours.current = true
    setEnregistrement(true)
    setErreurs({})
    setMessage('')
    try {
      setMessage(await ecrire())
    } catch (err) {
      const conflit = lireConflit(err)?.documentModifie
      const parChamp = err?.phrase || conflit ? {} : refusParChamp(err?.response?.data)
      setErreurs(Object.keys(parChamp).length
        ? parChamp
        : { saisies: err?.phrase ?? (conflit ? RELECTURE_EN_PANNE : NON_ACCEPTEE) })
    } finally {
      enCours.current = false
      setEnregistrement(false)
    }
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

  const { entree, saisie, conflit } = etat
  return {
    entree, saisie, erreurs, erreurLecture, enregistrement, message, changer, enregistrer, garder, recharger,
    conflits: conflit ? rapprocher(entree, saisie, conflit.entree).conflits : null,
  }
}
