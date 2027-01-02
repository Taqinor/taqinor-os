// M-17 — ce qu'il y a à préciser pour chaque déclencheur et chaque action.
import { PIPELINE_STAGES, STAGE_LABELS } from '../../features/crm/stages'
import { INSTALLATION_STATUSES, STATUS_LABELS } from '../../features/installations/statuses'

const choix = (cles, noms) => cles.map((k) => [k, noms[k] ?? k])
const ETAPES = choix(PIPELINE_STAGES, STAGE_LABELS)
const STATUTS = choix(INSTALLATION_STATUSES, STATUS_LABELS)

// Type de déclencheur ou d'action → ce qu'il y a à préciser (clés du moteur,
// apps/automation). Un type absent n'a que le réglage avancé.
export const CHAMPS = {
  lead_stage_change: [{ cle: 'stage', label: 'Nouvelle étape du lead', choix: ETAPES, tous: 'Toutes les étapes' }],
  chantier_status: [{ cle: 'statut', label: 'Statut atteint', choix: STATUTS, tous: 'Tous les statuts' }],
  send_whatsapp: [{ cle: 'body', label: 'Texte du message', long: true }],
  send_email: [{ cle: 'subject', label: 'Objet' }, { cle: 'body', label: 'Texte de l’e-mail', long: true }],
  create_activity: [{ cle: 'body', label: 'Texte de la note', long: true }],
  create_sav_ticket: [{ cle: 'description', label: 'Description du ticket', long: true }],
  assign_record: [{ cle: 'user_id', label: 'Personne', personnes: true }],
}
// Rien à préciser : l'événement suffit.
export const SANS_PRECISION = [
  'devis_accepted', 'facture_overdue', 'warranty_expiring', 'maintenance_due',
  'stock_below_threshold', 'webhook_inbound',
]

export function lire(texte) {
  if (!(texte || '').trim()) return {}
  try {
    const v = JSON.parse(texte)
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null
  } catch { return null }
}

/** La condition d'une règle enregistrée, en mots (`''` sans condition). */
export function conditionEnMots(rule) {
  const champ = (CHAMPS[rule.trigger_type] ?? []).find((c) => c.choix)
  const valeur = champ && rule.trigger_config?.[champ.cle]
  return valeur ? (champ.choix.find(([k]) => k === valeur)?.[1] ?? String(valeur)) : ''
}
