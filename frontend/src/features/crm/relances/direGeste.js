// Ce que « Dernier geste » dit d'un geste enregistré : le mot de la table, jamais un libellé de plus.
import { jourTitre } from './datesSuivi'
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
    const quand = `${jourTitre(payload.rappel_le)}, ${payload.rappel_heure}`
    return payload.mode === 'veille' ? `en veille jusqu’au ${quand}` : `reportée au ${quand}`
  }
  return reponseEnvoyee(etape, payload)?.label ?? 'étape faite'
}
