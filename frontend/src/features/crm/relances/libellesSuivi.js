/* Les libellés du suivi commercial, écrits une seule fois. */
import { formatPersonName } from '../../../lib/format'
import { jourCourt } from './datesSuivi'
import { COLD_STAGE, PIPELINE_STAGES, SIGNED_STAGE } from '../stages'
import { RAISONS_FROID } from '../raisonsFroid'

/** L5S-184 — un collègue tel qu'on l'affiche (`assignable-users`) : ses prénom et nom, sinon le `nom` servi.
 *  Jamais l'identifiant de connexion, même servi comme `nom` : un compte sans nom le dit, avec son numéro. */
export const nomPersonne = (u) => {
  if (!u) return ''
  const servi = u.nom && u.nom !== (u.username ?? u.identifiant) ? u.nom : ''
  return formatPersonName(u.first_name, u.last_name) || servi || `Compte sans nom${u.id ? ` (n° ${u.id})` : ''}`
}

/** L5S-292 — en retard sans un jour ouvré écoulé (week-end, férié) : le jour prévu le dit, jamais un compte inventé. */
export const motRetard = (etape) => (etape.due_date ? `En retard, prévue ${jourCourt(etape.due_date)}` : 'En retard')

/** L5S-228 — LA mention de retard d'une ligne : depuis combien de jours ouvrés, quand le serveur le sert
 *  (`jours_ouvres_retard`, entier d'au moins 1) ; sinon « En retard » seul, jamais un compte fait à l'écran. */
export function mentionRetard(etape) {
  const jours = etape?.jours_ouvres_retard
  if (!(Number.isInteger(jours) && jours >= 1)) return 'En retard'
  return `En retard de ${jours} ${jours > 1 ? 'jours ouvrés' : 'jour ouvré'}`
}

/** « Classer » met la fiche au Froid ; sur une fiche signée, le serveur dés-accepterait son devis et annulerait
 *  le chantier. Fermé par défaut : sans étape servie (`lead_stage`, ou `stage` dans « Sans suite »), jamais. */
export function peutClasser(ligne) {
  const etape = ligne.lead_stage ?? ligne.stage
  return PIPELINE_STAGES.includes(etape) && ![SIGNED_STAGE, COLD_STAGE].includes(etape)
}

/** La fiche est-elle au Froid ? Elle se reprend, elle ne reçoit pas de suite (le serveur refuse : 409). */
export const estAuFroid = (ligne) => (ligne.lead_stage ?? ligne.stage) === COLD_STAGE

/** Le canal d'une touche (`etape.canal`), tel qu'il s'affiche. */
export const CANAL_LABELS = {
  appel: 'Appel',
  whatsapp: 'WhatsApp',
  email: 'E-mail',
  visite: 'Visite',
}

/** Les périodes offertes par le contrôle du suivi et la vue d'équipe. */
export const PERIODES_SUIVI = [
  { value: 7, label: '7 jours' },
  { value: 14, label: '14 jours' },
  { value: 30, label: '30 jours' },
]

// Les quatre raisons de « Classer » (maquette, D-SUIVI-15), chacune avec son code serveur (`Lead.ParcRaison`).
export const RAISONS_CLASSER = [
  ['pas_maintenant_sans_date', 'Projet repoussé'],
  ['trop_cher', 'Trop cher pour lui'],
  ['achete_ailleurs', 'Déjà équipé'],
  ['injoignable', 'Injoignable après plusieurs essais'],
]

// Les raisons que le serveur accepte sur une fiche jamais contactée (`RAISONS_SANS_TOUCHE`) : les quatre autres
// demandent un contact noté.
export const RAISONS_SANS_CONTACT = RAISONS_FROID.filter(([code]) => ['faux_numero', 'doublon', 'test'].includes(code))

/** La ligne repliée de la pièce Équipe (écran étroit) : les retards SERVIS d'abord, puis le nombre de personnes ;
 *  aucun retard servi, aucun signe ni mot sur les retards. */
export function resumeEquipe(lignes, perime = false) {
  const servis = lignes.map((l) => l.retards).filter((n) => typeof n === 'number')
  const n = servis.reduce((a, b) => a + b, 0)
  const personnes = `${lignes.length} ${lignes.length > 1 ? 'personnes' : 'personne'}`
  if (servis.length === 0) return { etat: null, texte: personnes }
  // L5S-173 — des retards d'avant une panne ne passent pas pour ceux de maintenant.
  if (perime) return { etat: null, texte: 'pas à jour' }
  return { etat: n > 0 ? 'surveiller' : 'ok', texte: `${n > 0 ? `${n} ${n > 1 ? 'retards' : 'retard'}` : 'à l’heure'}, ${personnes}` }
}

/* L5S-161 — l'adresse du contrôle en page entière : la route du cockpit, sans entrée de plus au module. */
export const ADRESSE_CONTROLE = '/crm/cockpit?vue=controle'

/* L5S-165 — « Poser une suite » : les types que `relance/poser-suite/` accepte, une seule étape à la date choisie. */
export const SUITES_A_POSER = [
  ['appel', 'Appeler le client'],
  ['devis', 'Préparer et envoyer le devis'],
  ['decider_suite', 'Décider la suite'],
]
