// Ce que « Dernier geste » dit d'un geste enregistré : le mot de la table, jamais un libellé de plus.
import { jourTitre } from './datesSuivi'
import { STAGE_LABELS } from '../stages'
import { reponsesDeLEtape, typeEtape } from './parcours'

/** La réponse de la table à laquelle correspond un corps envoyé (`outcome` ou `reponse`, puis sa note). */
function reponseEnvoyee(etape, payload = {}) {
  const memes = reponsesDeLEtape(typeEtape(etape), etape).filter((r) => (
    payload.reponse ? r.reponse === payload.reponse : !r.reponse && (r.outcome ?? '') === (payload.outcome ?? '')))
  return memes.find((r) => r.note && payload.note?.startsWith(r.note)) ?? memes.find((r) => !r.note) ?? memes[0]
}

export function direGeste(etape, action, payload) {
  if (action === 'sauter') return 'étape sautée'
  if (action === 'reporter') {
    const quand = [jourTitre(payload.rappel_le), payload.rappel_heure].filter(Boolean).join(', ')
    return payload.mode === 'veille' ? `en veille jusqu’au ${quand}` : `reportée au ${quand}`
  }
  return reponseEnvoyee(etape, payload)?.label ?? 'étape faite'
}

/** Ce qu'une mise en veille a vraiment fait, lu dans l'étape rendue : même étape déplacée, ou (au-delà d'un mois)
    suivi arrêté et réveil daté. Vide pour tout autre geste. */
export function direVeille(etape, payload, rendue) {
  if (payload?.mode !== 'veille' || !rendue) return ''
  return rendue.cadence === 'reveil' && etape.cadence !== 'reveil'
    ? 'Plus d’un mois d’attente : le suivi est arrêté et un réveil est daté.'
    : 'Fiche en veille : le suivi reprendra à cette même étape.'
}

/** L5S-187 — le passage d'étape que le geste a causé : `passage`, servi avec sa raison (L5S-088 ; null : rien n'a
    changé) ; un serveur qui ne le sert pas : l'étape de la fiche servie avant, et celle que la réponse rend.
    « Annuler » le geste la ramène (le serveur défait les deux). Vide sans passage, ou si l'une des deux manque. */
export function direPassage(etape, rendue) {
  const servi = rendue?.passage
  if (servi === null) return ''
  const [avant, apres] = [STAGE_LABELS[servi?.avant ?? etape.lead_stage], STAGE_LABELS[servi?.apres ?? rendue?.lead_stage]]
  const raison = servi?.raison ? ` (${servi.raison})` : ''
  return avant && apres && avant !== apres ? `Ce geste a fait passer la fiche de « ${avant} » à « ${apres} »${raison}.` : ''
}

/** L5S-054 — les AUTRES étapes que le geste a retirées du suivi (arrêt, refus, client joint) : nommées, jamais tues. */
export function direRetirees(retirees) {
  if (!retirees?.length) return ''
  const noms = retirees.map((e) => `« ${e.libelle} »`).join(', ')
  return retirees.length > 1 ? `${retirees.length} autres étapes retirées : ${noms}.` : `Étape retirée aussi : ${noms}.`
}

/** L5S-142 — « Pas joint » sur un appel : le message prêt est proposé (maquette) quand l'étape suivante SERVIE est un
    WhatsApp, et c'est le sien qui s'ouvre : jamais le script parlé de l'appel. Jamais non plus sur un numéro invalide
    ou bloqué, ni pour qui ne veut plus être contacté. */
export function messageApres(etape, action, payload, data) {
  return data?.prochaine_touche?.canal === 'whatsapp' && action === 'fait' && payload?.outcome === 'non_joint' && etape.canal === 'appel'
    && !reponseEnvoyee(etape, payload)?.junk && !etape.lead_ne_plus_contacter
    && Boolean(etape.lead_whatsapp || etape.lead_telephone)
}
