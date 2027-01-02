import { useSyncExternalStore } from 'react'

import { annulerGeste, modifierRecurrence } from '../../../api/tachesApi'
import { frenchError } from '../../../lib/frenchError'
import { signalerEcrite } from './fiche'
import { fermerToast, proposerAnnuler } from './gestes'

/* ============================================================================
   PT-18 — « Celle-ci seulement » / « Toutes les suivantes » : une occurrence d'une série vient de changer de jour (le
   serveur l'a déplacée, elle seule) ; si ce jour n'est pas déjà un jour de la série, la question se pose UNE fois, dans
   la feuille que la coquille monte (`QuestionSerie`). Fermer la feuille = celle-ci seulement : rien de plus ne part.
   Jamais depuis « Reporter » (rattraper n'est pas changer l'habitude) ni sans réseau.
   ========================================================================== */

let question = null
const ecouteurs = new Set()
const poser = (suite) => { question = suite; ecouteurs.forEach((fn) => fn()) }
const abonner = (fn) => { ecouteurs.add(fn); return () => { ecouteurs.delete(fn) } }
const lire = () => question

export const useQuestionSerie = () => useSyncExternalStore(abonner, lire, lire)

const jourDeSemaine = (iso) => (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7
const quantieme = (iso) => Number(iso.slice(8, 10))

/** Le jour `iso` est-il déjà une date que la règle sait donner ? Alors la série n'a rien à suivre. */
function dansLaSerie(regle, iso) {
  if (regle.frequence === 'hebdo') {
    const jours = regle.jours_semaine?.includes('1') ? regle.jours_semaine : null
    const retenu = jours ? jours[jourDeSemaine(iso)] === '1' : jourDeSemaine(iso) === jourDeSemaine(regle.date_debut)
    return retenu && (regle.intervalle === 1 || regle.mode === 'apres_fait')
  }
  if (regle.mode === 'apres_fait' || regle.frequence === 'jours_ouvres') return true
  if (regle.frequence === 'quotidien') return regle.intervalle === 1
  if (regle.frequence !== 'mensuel' || regle.intervalle !== 1) return false
  if (regle.rang_dans_mois) {
    return regle.jours_semaine?.[jourDeSemaine(iso)] === '1' && Math.ceil(quantieme(iso) / 7) === regle.rang_dans_mois
  }
  return quantieme(iso) === (regle.jour_du_mois ?? quantieme(regle.date_debut))
}

/** La série de `tache` (TACHE rendue par le serveur) a-t-elle une question à poser, partie du jour `avant` ? */
export function serieADemander(tache, avant) {
  const regle = tache?.recurrence
  if (!regle?.id || !regle.actif || !tache.jour_prevu || !tache.occurrence_du) return false
  if (tache.jour_prevu === avant || tache.jour_prevu === tache.occurrence_du) return false
  return !dansLaSerie(regle, tache.jour_prevu)
}

/**
 * Pose la question si elle a un sens ; rend `true` quand elle est posée (le toast du déplacement attend la réponse).
 * `toast` = celui du déplacement (`{ message, onAnnuler }`) ; `apres(data)` : l'écran prend la réponse du serveur.
 */
export function demanderSerie({ tache, avant, toast, apres }) {
  if (!serieADemander(tache, avant)) return false
  fermerToast()
  poser({ tache, toast, apres })
  return true
}

/** La réponse : `toutes` → la règle suit ; son « Annuler » remet la règle PUIS le jour. */
export async function repondreSerie(toutes) {
  const posee = question
  if (!posee) return
  poser(null)
  const { tache, toast, apres } = posee
  if (!toutes) { proposerAnnuler(toast); return }
  try {
    const { data } = await modifierRecurrence(tache.recurrence.id, { suivre_l_ouverte: true })
    apres?.(data)
    signalerEcrite(data?.tache ?? null)
    proposerAnnuler({
      message: `Toutes les suivantes aussi : ${data?.tache?.recurrence?.libelle ?? 'série déplacée'}`,
      onAnnuler: async () => {
        if (data?.geste_id) await annulerGeste(data.geste_id)
        await toast.onAnnuler?.()
      },
    })
  } catch (err) {
    proposerAnnuler({ message: frenchError(err) })
  }
}

/** Oublie la question (tests, déconnexion). */
export const oublierQuestionSerie = () => { if (question) poser(null) }
if (typeof window !== 'undefined') window.addEventListener('taqinor:auth-logout', oublierQuestionSerie)
