// L5F-255 — les quatre groupes d'urgence de « À traiter ». Règle PURE, sans JSX :
// titres, vues et colonnes la lisent ici, nulle part ailleurs.
//
// « En retard » est le retard que la carte lead montre en rouge : `relance_date`
// passée (`isEnRetard`, jamais sur un perdu), verdict serveur `touche_en_retard`,
// ou activité planifiée `overdue`. Aucun jour ouvré n'est calculé à l'écran.
// Une échéance passée que rien de tout cela ne dit en retard va sous « Aujourd'hui ».
import { COLD_STAGE, SIGNED_STAGE, isPerdu, sortLeads } from '../../../../features/crm/stages'
import { fuseauMaroc, heureMaroc, todayLocalIso } from '../../../../lib/dateLocale'
import { isEnRetard } from './carteLead'

// Dans l'ordre de l'écran.
export const GROUPES_URGENCE = [
  { cle: 'retard', libelle: 'En retard' },
  { cle: 'jour', libelle: "Aujourd'hui" },
  { cle: 'rien', libelle: 'Rien de prévu' },
  { cle: 'plus', libelle: 'Plus tard' },
]

/** Vrai si le lead fait partie de « À traiter » : ni Froid, ni Signé, ni archivé. */
export const estATraiter = (lead) => (
  !lead.is_archived && lead.stage !== COLD_STAGE && lead.stage !== SIGNED_STAGE
)

// Échéances du lead en « AAAA-MM-JJ » ou « AAAA-MM-JJ HH:MM » (heure du Maroc),
// la plus proche d'abord ; un jour sans heure passe avant les heures du même jour.
function echeances(lead) {
  const dates = [lead.relance_date, lead.next_activity?.due_date].filter(Boolean)
  const touche = new Date(lead.prochaine_touche_at || NaN)
  if (!Number.isNaN(touche.getTime())) {
    dates.push(`${todayLocalIso(touche, fuseauMaroc(touche))} ${heureMaroc(touche)}`)
  }
  return dates.sort()
}

const estEnRetard = (lead) => (
  (!!lead.relance_date && isEnRetard(lead.relance_date)) ||
  !!lead.touche_en_retard ||
  lead.next_activity?.state === 'overdue'
)

/** La clé du groupe du lead, ou null s'il est hors de « À traiter ». */
export function groupeUrgence(lead) {
  if (!estATraiter(lead)) return null
  // Un perdu n'est jamais en retard et n'a plus rien à faire.
  if (isPerdu(lead)) return 'rien'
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
