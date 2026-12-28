// L5F-255 — les quatre groupes d'urgence de « À traiter ». Règle PURE, sans JSX :
// titres, vues et colonnes la lisent ici, nulle part ailleurs.
//
// « En retard » : la touche de cadence que le SERVEUR dit en retard
// (`toucheEnRetard`), l'activité planifiée `next_activity.state` = `overdue`, ou
// un rappel manuel dont la date est passée. « Aujourd'hui » est le jour du Maroc.
import { COLD_STAGE, SIGNED_STAGE, isPerdu, sortLeads } from '../../../../features/crm/stages'
import { fuseauMaroc, heureMaroc, todayLocalIso } from '../../../../lib/dateLocale'
import { toucheEnRetard } from './carteLead'

// Dans l'ordre de l'écran.
export const GROUPES_URGENCE = [
  { cle: 'retard', libelle: 'En retard' },
  { cle: 'jour', libelle: "Aujourd'hui" },
  { cle: 'rien', libelle: 'Rien de prévu' },
  { cle: 'plus', libelle: 'Plus tard' },
]

/** Vrai si le lead fait partie de « À traiter » : ni Froid, ni Signé, ni perdu,
    ni archivé. */
export const estATraiter = (lead) => (
  !lead.is_archived && !isPerdu(lead) &&
  lead.stage !== COLD_STAGE && lead.stage !== SIGNED_STAGE
)

const jourDuMaroc = (instant) => todayLocalIso(instant, fuseauMaroc(instant))

/** La date du rappel manuel dépassé, ou null. Tombant le jour de la touche
    ouverte, `relance_date` est la date que le serveur recopie de cette touche :
    lui seul dit alors le retard (un jour non ouvré ne compte pas). */
export function rappelDepasse(lead) {
  const jour = lead.relance_date
  if (!jour || jour >= todayLocalIso()) return null
  const touche = new Date(lead.prochaine_touche_at || NaN)
  return !Number.isNaN(touche.getTime()) && jourDuMaroc(touche) === jour ? null : jour
}

/** La date `relance_date` s'écrit-elle en retard (colonne, calendrier) ? */
export const dateRelanceEnRetard = (lead) => (
  !!rappelDepasse(lead) || (toucheEnRetard(lead) && lead.relance_date < todayLocalIso())
)

// Échéances du lead en « AAAA-MM-JJ » ou « AAAA-MM-JJ HH:MM » (heure du Maroc),
// la plus proche d'abord ; un jour sans heure passe avant les heures du même jour.
export function echeances(lead) {
  const dates = [lead.relance_date, lead.next_activity?.due_date].filter(Boolean)
  const touche = new Date(lead.prochaine_touche_at || NaN)
  if (!Number.isNaN(touche.getTime())) {
    dates.push(`${jourDuMaroc(touche)} ${heureMaroc(touche)}`)
  }
  return dates.sort()
}

export const estEnRetard = (lead) => (
  toucheEnRetard(lead) || lead.next_activity?.state === 'overdue' || !!rappelDepasse(lead)
)

/** La clé du groupe du lead, ou null s'il est hors de « À traiter ». */
export function groupeUrgence(lead) {
  if (!estATraiter(lead)) return null
  if (estEnRetard(lead)) return 'retard'
  const [prochaine] = echeances(lead)
  if (!prochaine) return 'rien'
  return prochaine.slice(0, 10) <= todayLocalIso() ? 'jour' : 'plus'
}

/** « En retard · 41 » ; null pour un groupe vide, dont le titre ne s'écrit pas. */
export function titreGroupe(cle, nombre) {
  if (!nombre) return null
  return `${GROUPES_URGENCE.find((g) => g.cle === cle).libelle} · ${nombre}`
}

// La plus urgente d'abord : l'échéance la plus ancienne (donc le plus gros
// retard) ; sans échéance ou à égalité, le lead le plus récent.
function trierParUrgence(leads) {
  const cles = new Map(leads.map((l) => [l, echeances(l)[0] ?? '9999']))
  return sortLeads(leads, 'recent')
    .sort((a, b) => cles.get(a).localeCompare(cles.get(b)))
}

/** Range les leads sous les quatre groupes (toujours les quatre, même vides).
    `total` = nombre de leads « À traiter » ; `horsATraiter` = les autres. */
export function grouperParUrgence(leads) {
  const parCle = Object.fromEntries(GROUPES_URGENCE.map((g) => [g.cle, []]))
  const horsATraiter = []
  for (const lead of leads ?? []) {
    const cle = groupeUrgence(lead)
    if (cle) parCle[cle].push(lead)
    else horsATraiter.push(lead)
  }
  const groupes = GROUPES_URGENCE.map(({ cle }) => ({
    cle,
    titre: titreGroupe(cle, parCle[cle].length),
    nombre: parCle[cle].length,
    leads: trierParUrgence(parCle[cle]),
  }))
  return { groupes, horsATraiter, total: groupes.reduce((s, g) => s + g.nombre, 0) }
}
