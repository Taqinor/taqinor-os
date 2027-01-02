// M-17 — ce qu'il y a à préciser pour chaque déclencheur et chaque action.
import {
  PIPELINE_STAGES, STAGE_LABELS, CANAL_LABELS, PRIORITE_LABELS, TYPE_INSTALLATION_LABELS,
} from '../../features/crm/stages'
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
// Déclencheurs (événements internes) — libellés FR, clés EN alignées sur le
// backend (apps.automation.models.TriggerType).
export const TRIGGERS = [
  { key: 'lead_stage_change', label: "Changement d'étape d'un lead" },
  { key: 'devis_accepted', label: 'Devis accepté' },
  { key: 'chantier_status', label: 'Chantier atteint un statut' },
  { key: 'facture_overdue', label: 'Facture en retard' },
  { key: 'warranty_expiring', label: 'Garantie proche expiration' },
  { key: 'maintenance_due', label: 'Visite de maintenance due' },
  { key: 'stock_below_threshold', label: 'Stock sous le seuil' },
  // WIR61 — les 5 déclencheurs backend jusqu'ici invisibles côté UI.
  { key: 'date_echeance_champ', label: 'Échéance de champ (± N jours)' },
  { key: 'webhook_inbound', label: 'Webhook entrant' },
  { key: 'record_state_change', label: "Changement d'état d'un enregistrement" },
  // APAR43 — émetteur parqué (gestion_projet) : libellé gardé pour les règles
  // existantes, jamais proposé à la création (refusé 400 côté serveur).
  { key: 'projet_status_change', label: 'Changement de statut de projet', indisponible: true },
  { key: 'projet_phase_change', label: 'Changement de phase de projet', indisponible: true },
]

// Actions — clés EN alignées sur ActionType.
export const ACTIONS = [
  { key: 'send_whatsapp', label: 'Envoyer un WhatsApp' },
  { key: 'send_email', label: 'Envoyer un email' },
  { key: 'create_activity', label: 'Créer une activité / tâche' },
  { key: 'assign_record', label: 'Assigner un enregistrement' },
  { key: 'set_field', label: 'Mettre à jour un champ' },
  { key: 'create_sav_ticket', label: 'Créer un ticket SAV' },
]

export const libelleDeclencheur = (regle) => TRIGGERS.find((t) => t.key === regle.trigger_type)?.label
  ?? regle.trigger_type_display ?? 'Autre événement'
export const libelleAction = (regle) => ACTIONS.find((a) => a.key === regle.action_type)?.label
  ?? regle.action_type_display ?? 'Autre action'

// ── Sorte de fiche visée ──
export const NOMS_FICHES = {
  'crm.lead': 'Lead',
  'ventes.devis': 'Devis',
  'facturation.facture': 'Facture',
  'installations.installation': 'Chantier',
  'sav.ticket': 'Ticket SAV',
  'sav.equipement': 'Équipement',
  'sav.contratmaintenance': 'Contrat de maintenance',
  'stock.produit': 'Produit',
}
const FICHE_DU_DECLENCHEUR = {
  lead_stage_change: 'crm.lead',
  devis_accepted: 'ventes.devis',
  chantier_status: 'installations.installation',
  facture_overdue: 'facturation.facture',
  warranty_expiring: 'sav.equipement',
  maintenance_due: 'sav.contratmaintenance',
  stock_below_threshold: 'stock.produit',
}

/** La fiche que la règle recevra (`null` si on ne peut pas le savoir). */
export function ficheVisee(declencheur, reglage) {
  return FICHE_DU_DECLENCHEUR[declencheur]
    ?? (typeof reglage?.model === 'string' ? reglage.model.toLowerCase() : null)
}

// « crm.lead » ne se montre jamais : les textes du serveur sont redits.
const enMotsFiches = (texte) => String(texte ?? '').replace(
  new RegExp(`\\b(${Object.keys(NOMS_FICHES).join('|').replaceAll('.', '\\.')})\\b`, 'g'),
  (cle) => NOMS_FICHES[cle])

// ── « Mettre à jour un champ » ──
// Sous-ensemble du registre fermé du serveur (apps/automation/actions.py,
// SET_FIELD_TARGETS), qui ne le publie pas : un test vérifie la concordance.
const PRIORITES = Object.entries(PRIORITE_LABELS)
export const CHAMPS_MODIFIABLES = {
  'crm.lead': [
    { cle: 'priorite', label: 'Priorité', choix: PRIORITES },
    { cle: 'canal', label: 'Canal', choix: Object.entries(CANAL_LABELS) },
    { cle: 'type_installation', label: 'Type d’installation', choix: Object.entries(TYPE_INSTALLATION_LABELS) },
    { cle: 'langue_preferee', label: 'Langue préférée', choix: [['fr', 'Français'], ['darija', 'Darija'], ['en', 'Anglais']] },
    { cle: 'relance_date', label: 'Date de relance', date: true },
    { cle: 'tags', label: 'Étiquettes' },
    { cle: 'note', label: 'Note', long: true },
  ],
  'ventes.devis': [{ cle: 'note', label: 'Note', long: true }],
  'sav.ticket': [
    { cle: 'priorite', label: 'Priorité', choix: [...PRIORITES, ['urgente', 'Urgente']] },
    { cle: 'date_tournee', label: 'Date de tournée', date: true },
    { cle: 'en_attente_client', label: 'En attente du client', choix: [[true, 'Oui'], [false, 'Non']] },
    { cle: 'instructions', label: 'Instructions', long: true },
  ],
}

// « Champ « priorite » mis à jour. » : le nom du champ à l'écran.
const NOMS_CHAMPS = Object.fromEntries(
  Object.values(CHAMPS_MODIFIABLES).flat().map((c) => [c.cle, c.label]))
export const enMots = (texte) => enMotsFiches(texte).replace(
  /Champ « (\w+) »/g, (tout, cle) => (NOMS_CHAMPS[cle] ? `Champ « ${NOMS_CHAMPS[cle]} »` : tout))

// Seules ces fiches ont une personne responsable (actions.py, champ_assignation).
export const FICHES_ASSIGNABLES = ['crm.lead', 'installations.installation', 'sav.ticket']

/** Une action sans effet sur cette fiche ne se propose pas. */
const possible = (action, fiche) => {
  if (action === 'set_field') return Boolean(CHAMPS_MODIFIABLES[fiche])
  if (action === 'assign_record') return !fiche || FICHES_ASSIGNABLES.includes(fiche)
  return true
}
export const actionsProposees = (fiche, actuelle) => ACTIONS.filter(
  (a) => a.key === actuelle || possible(a.key, fiche))

const vide = (v) => v == null || String(v).trim() === ''

/** Ce qui manque avant l'envoi : `{ champ: phrase }`, à dire sous le champ. */
export function manquesDeLAction(action, reglage, fiche) {
  if (action === 'assign_record' && vide(reglage.user_id)) {
    return { user_id: 'Choisissez une personne.' }
  }
  if (action === 'set_field') {
    const champs = CHAMPS_MODIFIABLES[fiche]
    if (vide(reglage.field) || (champs && !champs.some((c) => c.cle === reglage.field))) {
      return { field: 'Choisissez le champ à modifier.' }
    }
    if (vide(reglage.value)) return { value: 'Indiquez la nouvelle valeur.' }
  }
  return {}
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

/** Ce que l'action fera au juste : champ et valeur, personne, début du texte. */
export function detailAction(rule, personnes = new Map()) {
  const reglage = rule.action_config ?? {}
  if (rule.action_type === 'set_field' && reglage.field) {
    const champ = (CHAMPS_MODIFIABLES[ficheVisee(rule.trigger_type, rule.trigger_config)] ?? [])
      .find((c) => c.cle === reglage.field)
    const valeur = champ?.choix?.find(([k]) => String(k) === String(reglage.value))?.[1] ?? reglage.value
    return `${champ?.label ?? 'Champ'} : ${valeur ?? 'vide'}`
  }
  if (rule.action_type === 'assign_record' && reglage.user_id) {
    return `À ${personnes.get(String(reglage.user_id)) ?? 'la personne choisie'}`
  }
  const texte = [reglage.subject, reglage.body ?? reglage.description]
    .filter((t) => typeof t === 'string' && t.trim()).join(' : ')
  return texte && `« ${texte.length > 90 ? `${texte.slice(0, 90).trimEnd()}…` : texte} »`
}

const CE_QUI_COMPTE = ['nom', 'enabled', 'trigger_type', 'trigger_config', 'action_type',
  'action_config', 'requires_approval', 'approval_threshold']
const empreinte = (etat) => JSON.stringify(CE_QUI_COMPTE.map((c) => {
  const v = etat?.[c]
  if (c === 'approval_threshold') return vide(v) ? null : Number(v)
  return v && typeof v === 'object' ? Object.entries(v).sort(([a], [b]) => a.localeCompare(b)) : (v ?? null)
}))
/** Un enregistrement sans rien changer laisse une version identique : on ne la montre pas.
    `versions` : la plus récente d'abord. */
export const versionsUtiles = (versions, regle) => versions.filter((v, i) => {
  const suivant = i === 0 ? regle : versions[i - 1].snapshot
  return empreinte(v.snapshot) !== empreinte(suivant)
    || JSON.stringify(v.snapshot?.steps ?? []) !== JSON.stringify((i === 0 ? v.snapshot : suivant)?.steps ?? [])
})
