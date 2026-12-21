/* ACAL345 — l'UNIQUE suivi d'un calcul moteur qui peut passer en tâche de fond
   (CAL23 / ACAL125). `RemplissageProuve.jsx` et `PanneauProduction.jsx`
   portaient deux copies du même cycle : lancer l'appel, reconnaître un 202
   (`job_id`) et suivre `moteur.resultat(jobId)` jusqu'à une issue RÉELLE
   (`issueDuJob` : queued/running/done/failed), sans qu'un minuteur survive au
   démontage. Seul ce que chaque écran fait de l'issue reste chez lui. */
import { useEffect, useRef, useState } from 'react'
import calepinageApi from '../../../api/calepinageApi'
import { issueDuJob } from './suiviSimulation'

/** Au-delà de ce délai sans le moindre changement publié (avancement ni statut), l'écran dit que le calcul n'avance plus. */
export const DELAI_STAGNATION_MS = 3 * 60 * 1000

/**
 * @param {object} o
 * @param {number} o.intervalleMs           pas de relecture du job
 * @param {Function} o.surIssue             (issue, suivi) — job terminé (succès ou refus)
 * @param {Function} o.surInterruption      le suivi lui-même a échoué
 */
export default function useSuiviJob({ intervalleMs, surIssue, surInterruption }) {
  const [enCours, setEnCours] = useState(false)
  const [job, setJob] = useState(null)
  const [stagne, setStagne] = useState(false)
  const minuterie = useRef(null)
  // Dernier état publié (avancement + statut) et l'instant où il a CHANGÉ pour la dernière fois.
  const dernierEtat = useRef({ cle: null, depuis: 0 })

  // Un suivi de travail de fond ne doit jamais survivre au démontage.
  useEffect(() => () => {
    if (minuterie.current) clearTimeout(minuterie.current)
  }, [])

  const suivre = (jobId) => {
    Promise.resolve(calepinageApi.moteur.resultat(jobId))
      .then((res) => {
        const suivi = res?.data ?? null
        setJob(suivi)
        const cle = `${suivi?.statut ?? ''}|${suivi?.progress_pct ?? ''}`
        const maintenant = Date.now()
        if (dernierEtat.current.cle !== cle) dernierEtat.current = { cle, depuis: maintenant }
        setStagne(maintenant - dernierEtat.current.depuis >= DELAI_STAGNATION_MS)
        // ACAL125 — statuts RÉELS du job partagé (queued/running/done/failed).
        const issue = issueDuJob(suivi)
        if (issue.etat === 'attente') {
          minuterie.current = setTimeout(() => suivre(jobId), intervalleMs)
          return
        }
        setEnCours(false)
        setStagne(false)
        surIssue(issue, suivi)
      })
      .catch(() => {
        setEnCours(false)
        surInterruption()
      })
  }

  /**
   * Lance `appel` (une promesse axios). 202 au-delà du budget synchrone : le
   * moteur rend un job, suivi ici ; sinon `surSynchrone(donnees)`.
   */
  const lancer = (appel, { surSynchrone, surErreur }) => {
    setJob(null)
    setStagne(false)
    dernierEtat.current = { cle: null, depuis: 0 }
    setEnCours(true)
    Promise.resolve(appel)
      .then((res) => {
        const donnees = res?.data ?? null
        if (donnees?.job_id) {
          setJob(donnees)
          suivre(donnees.job_id)
          return
        }
        setEnCours(false)
        surSynchrone(donnees)
      })
      .catch((e) => {
        setEnCours(false)
        surErreur(e)
      })
  }

  /** ACAL398 — reprend un job déjà parti (simulation automatique). */
  const reprendre = (jobId) => {
    setJob({ job_id: jobId })
    setStagne(false)
    dernierEtat.current = { cle: null, depuis: 0 }
    setEnCours(true)
    suivre(jobId)
  }

  return { enCours, job, stagne, lancer, reprendre }
}
