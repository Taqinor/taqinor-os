import { useState } from 'react'
import calepinageApi from '../../api/calepinageApi'
import useSuiviJob from './production/useSuiviJob'
import CarteConseils from './CarteConseils'
import { regimeDePreuve } from './RemplissageProuve.helpers'

/* ============================================================================
   CAL79 — LE REMPLISSAGE, ET L'HONNÊTETÉ SUR SON RÉGIME DE PREUVE.
   ----------------------------------------------------------------------------
   Constat : l'atelier affiche déjà une note « calepinage automatique » (AP-F2)
   mais AUCUN régime de preuve, et aucun écran ne consomme le moteur prouvé. Un
   plan heuristique et un optimum démontré s'affichaient donc à l'identique —
   c'est-à-dire que le commercial ne pouvait pas savoir lequel des deux il
   promettait au client.

   LES DEUX PHRASES, ET JAMAIS L'UNE POUR L'AUTRE :
     * « Optimum prouvé (N) » — UNIQUEMENT quand le moteur le démontre
       (`preuve.optimal` ET `preuve.methode_exacte`) ;
     * « Meilleur plan trouvé (N) — borne supérieure B » sinon, avec la borne
       que le moteur publie. Sans borne publiée, on le DIT plutôt que d'en
       inventer une.
   C'est la règle fondateur « zéro chiffre inventé » appliquée à un mot : le
   mot « prouvé » est un chiffre comme un autre.

   L'ÉDITION MANUELLE RESTE PRIORITAIRE : ce panneau ne pose JAMAIS le plan
   tout seul. Il propose ; c'est un geste explicite (« Appliquer ce plan ») qui
   écrase le travail en cours, et en lecture seule il ne le propose même pas.

   LA PORTE MOTEUR EST CELLE DE CAL22/CAL23, sans seconde forme d'URL :
   `POST /calepinage/moteur/calculer/` rend soit le résultat, soit un 202
   `{job_id}` au-delà du budget de calcul synchrone ; on suit alors
   `GET /calepinage/moteur/resultat/<job_id>/` et on AFFICHE l'avancement
   publié (`progress_pct`), jamais une barre qui avance toute seule.
   ========================================================================== */

export default function RemplissageProuve({
  entree = null, onAppliquer = null, lectureSeule = false, intervalleMs = 2000,
}) {
  const [resultat, setResultat] = useState(null)
  const [refus, setRefus] = useState(null)
  // ACAL345 — le suivi du job de fond est l'UNIQUE copie partagée avec le
  // bouton de simulation (`useSuiviJob`) ; seule l'issue est propre à l'écran.
  const { enCours, job, lancer } = useSuiviJob({
    intervalleMs,
    surIssue: (issue, suivi) => {
      if (issue.etat === 'refus') {
        setRefus(issue.refus.motif)
      } else if (suivi?.resultat) {
        setResultat(suivi.resultat)
      }
    },
    surInterruption: () => setRefus('Le suivi du calcul de fond a été interrompu.'),
  })

  const remplir = () => {
    if (!entree) {
      setRefus('Aucune surface à remplir : dessinez d’abord un pan de toit.')
      return
    }
    setRefus(null)
    setResultat(null)
    lancer(calepinageApi.moteur.calculer(entree), {
      surSynchrone: (donnees) => setResultat(donnees),
      surErreur: (e) => setRefus(e?.response?.data?.detail
        || 'Le moteur n’a pas pu calculer ce remplissage.'),
    })
  }

  const regime = regimeDePreuve(resultat)

  return (
    <div className="rounded-xl border border-border bg-card mt-6 p-6" data-testid="cal-remplissage">
      <p className="text-xs font-semibold uppercase tracking-wide text-primary-text">Remplissage automatique</p>

      {!lectureSeule && (
        <button
          type="button"
          onClick={remplir}
          disabled={enCours}
          data-testid="cal-remplissage-lancer"
          className="mt-3 rounded bg-brass-500/20 px-4 py-2 text-sm font-semibold text-primary-text"
        >
          {enCours ? 'Calcul en cours…' : 'Remplir automatiquement'}
        </button>
      )}

      {/* L'AVANCEMENT PUBLIÉ par la tâche de fond — jamais une barre qui
          avance toute seule pour faire patienter. */}
      {enCours && job?.job_id && (
        <p className="mt-3 text-sm text-foreground" role="status"
          data-testid="cal-remplissage-avancement">
          Calcul de fond n°{job.job_id} —{' '}
          {job.progress_pct === null || job.progress_pct === undefined
            ? 'avancement non publié'
            : `${job.progress_pct} %`}{' '}
          ({job.statut ?? '—'})
        </p>
      )}

      {refus && (
        <p className="mt-3 text-sm text-[color:var(--cal-refus)]" role="alert"
          data-testid="cal-remplissage-refus">{refus}</p>
      )}

      {regime && (
        <div className="mt-4 border-t border-border pt-4">
          <p
            className={`text-sm font-semibold ${regime.prouve ? 'text-emerald-300' : 'text-amber-200'}`}
            data-testid="cal-remplissage-regime"
            data-regime={regime.prouve ? 'prouve' : 'heuristique'}
          >
            {regime.phrase}
          </p>
          <p className="mt-1 text-xs text-muted-foreground" data-testid="cal-remplissage-methode">
            Méthode : {regime.methode ?? 'non publiée'}
          </p>

          {/* L'ÉDITION MANUELLE RESTE PRIORITAIRE : le plan proposé n'écrase
              rien tant que ce geste n'est pas fait. */}
          {!lectureSeule && (
            <button
              type="button"
              onClick={() => onAppliquer && onAppliquer(resultat)}
              data-testid="cal-remplissage-appliquer"
              className="mt-3 rounded border border-border px-4 py-2 text-sm font-semibold text-foreground"
            >
              Appliquer ce plan (remplace la disposition en cours)
            </button>
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            Tant que vous ne l’appliquez pas, votre disposition manuelle reste
            celle du calepinage.
          </p>
          <CarteConseils suggestions={resultat?.suggestions} />
        </div>
      )}

      {resultat && !regime && (
        <p className="mt-3 text-sm text-foreground" data-testid="cal-remplissage-sans-preuve">
          Le moteur n’a publié aucun régime de preuve pour ce plan : rien n’est
          affirmé — ni « prouvé », ni borne supérieure.
        </p>
      )}
    </div>
  )
}
