import { useSyncExternalStore } from 'react'

import { annulerGeste, modifierRecurrence } from '../../../api/tachesApi'
import { frenchError } from '../../../lib/frenchError'
import { signalerEcrite } from './fiche'
import { fermerToast, proposerAnnuler } from './gestes'
import { heureDite } from './textes'

/* ============================================================================
   PT-18 — « Celle-ci seulement » / « Toutes les suivantes » : une occurrence d'une série vient de changer de jour ou d'heure (le
   serveur l'a déplacée, elle seule) ; si ce jour n'est pas déjà un jour de la série, la question se pose UNE fois, dans
   la feuille que la coquille monte (`QuestionSerie`). Fermer la feuille = celle-ci seulement. L'heure, elle, passe d'elle-même
   à la suivante : « celle-ci seulement » écrit donc l'heure que la série garde (`heure_serie`, '' = sans heure).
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

const heureDe = (tache) => (tache?.heure_debut ?? '').slice(0, 5)

/** Ce que la série de `tache` (TACHE rendue par le serveur) demande, partie de `avant` (`{ jour_prevu, heure_debut }`) :
 *  `{ jour, heure }`, ou `null` quand il n'y a rien à demander. */
export function serieADemander(tache, avant) {
  const regle = tache?.recurrence
  if (!regle?.id || !regle.actif || !tache.jour_prevu || !tache.occurrence_du) return null
  const jour = tache.jour_prevu !== avant.jour_prevu && tache.jour_prevu !== tache.occurrence_du && !dansLaSerie(regle, tache.jour_prevu)
  const heure = heureDe(tache) !== heureDe(avant) && heureDe(tache) !== (regle.heure_serie ?? null)
  return jour || heure ? { jour, heure } : null
}

/**
 * Pose la question si elle a un sens ; rend `true` quand elle est posée (le toast du déplacement attend la réponse).
 * `toast` = celui du déplacement (`{ message, onAnnuler }`) ; `apres(data)` : l'écran prend la réponse du serveur.
 */
export function demanderSerie({ tache, avant, toast, apres }) {
  const change = serieADemander(tache, avant)
  if (!change) return false
  fermerToast()
  poser({ tache, change, heureAvant: heureDe(avant), toast, apres })
  return true
}

/** Ce qui part au serveur pour cette réponse ; vide : la règle dit déjà cela. */
function corpsDeLaReponse({ tache, change, heureAvant }, toutes) {
  const fixee = tache.recurrence.heure_serie ?? null
  if (toutes) return { ...(change.jour ? { suivre_l_ouverte: true } : {}), ...(change.heure && fixee !== null ? { heure_serie: null } : {}) }
  return change.heure && fixee === null ? { heure_serie: heureAvant } : {}
}

/** La réponse : `toutes` → la règle suit ; « Annuler » remet la règle PUIS le jour et l'heure. */
export async function repondreSerie(toutes) {
  const posee = question
  if (!posee) return
  poser(null)
  const { tache, change, toast, apres } = posee
  const corps = corpsDeLaReponse(posee, toutes)
  try {
    let data = null
    if (Object.keys(corps).length) {
      data = (await modifierRecurrence(tache.recurrence.id, corps)).data
      apres?.(data)
      signalerEcrite(data?.tache ?? null)
    }
    const libelle = (data?.tache ?? tache).recurrence.libelle
    const heure = change.heure && heureDe(tache) ? ` à ${heureDite(tache.heure_debut)}` : ''
    proposerAnnuler({
      message: toutes ? `Toutes les suivantes aussi : ${libelle}${heure}` : toast.message,
      onAnnuler: async () => {
        if (data?.geste_id) await annulerGeste(data.geste_id)
        await toast.onAnnuler?.()
      },
    })
  } catch (err) {
    // rien n'est écrit : sans cette reprise, « celle-ci seulement » deviendrait « toutes » sans le dire
    proposerAnnuler({ message: frenchError(err), libelle: 'Réessayer', onAnnuler: () => poser(posee) })
  }
}

/** Oublie la question (tests, déconnexion). */
export const oublierQuestionSerie = () => { if (question) poser(null) }
if (typeof window !== 'undefined') window.addEventListener('taqinor:auth-logout', oublierQuestionSerie)
