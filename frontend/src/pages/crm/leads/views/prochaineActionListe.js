// L5F-170 — ce que dit la colonne « Prochaine action » : un état (retard, jour,
// rien, plus), sa date en clair et l'action. Les règles de retard et d'échéance
// sont celles des groupes d'urgence : rien n'est recompté ici.
import {
  CONTACTED_STAGE, FOLLOW_UP_STAGE, NEW_STAGE, QUOTE_SENT_STAGE, isPerdu, relanceEnRetard,
} from '../../../../features/crm/stages'
import { formateurDate, todayLocalIso } from '../../../../lib/dateLocale'
import { GROUPES_URGENCE, echeances, estEnRetard } from './groupesUrgence'

const VERBES = {
  [NEW_STAGE]: 'Premier appel',
  [CONTACTED_STAGE]: 'Rappeler',
  [QUOTE_SENT_STAGE]: 'Relancer le devis',
  [FOLLOW_UP_STAGE]: 'Rappeler',
}

const lendemain = (jour) => {
  const d = new Date(`${jour}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  const deux = (n) => String(n).padStart(2, '0')
  return `${d.getUTCFullYear()}-${deux(d.getUTCMonth() + 1)}-${deux(d.getUTCDate())}`
}

// « Lun. 4 janv. » (« 4 janv. » sans le jour de la semaine) : le jour est déjà
// celui du Maroc, lu sans décalage.
const jourEnClair = (jour, semaine = true) => {
  const texte = formateurDate('fr-FR', {
    ...(semaine && { weekday: 'short' }), day: 'numeric', month: 'short', timeZone: 'UTC',
    // Une date d'une année passée dit son année.
    ...(jour.slice(0, 4) < todayLocalIso().slice(0, 4) && { year: 'numeric' }),
  }).format(new Date(`${jour}T12:00:00Z`))
  return texte.charAt(0).toUpperCase() + texte.slice(1)
}

/** `{ etat, date, action, jours }` ; `jours` : le nombre servi, sinon null ;
    `rappel` (seulement s'il y en a un) : la date écrite à côté du retard, celle du
    rappel manuel dépassé ou d'un retard sans nombre. */
export function prochaineActionListe(lead) {
  // Un lead perdu n'a rien à faire et n'est jamais en retard.
  if (isPerdu(lead)) return { etat: 'rien', date: 'Perdu', action: null, jours: null }
  const [echeance] = echeances(lead)
  const jour = echeance?.slice(0, 10)
  const heure = echeance?.slice(11)
  const activite = lead.next_activity
  // Le résumé de l'activité planifiée l'emporte quand l'échéance est la sienne.
  const action = activite?.summary && activite.due_date === echeance
    ? activite.summary
    : VERBES[lead.stage] ?? null
  if (estEnRetard(lead)) {
    const jours = lead.jours_ouvres_retard
    // Un rappel manuel dépassé s'écrit avec sa date, nombre servi ou non ; un
    // retard sans jour ouvré entier (tombé un jour férié) aussi, faute de nombre.
    const rappel = relanceEnRetard(lead, { rappelSeul: true }) || (!(jours >= 1) && jour)
    const enClair = rappel && jourEnClair(rappel, false)
    const date = enClair ? `En retard · ${enClair}` : 'En retard'
    return {
      etat: 'retard', date, action, jours: jours >= 1 ? jours : null,
      ...(enClair && { rappel: enClair }),
    }
  }
  if (!echeance) return { etat: 'rien', date: 'Rien de prévu', action: null, jours: null }
  const aujourdhui = todayLocalIso()
  if (jour <= aujourdhui) {
    // L'heure d'un autre jour tromperait : elle ne s'écrit que le jour même.
    const a = jour === aujourdhui && heure ? ` à ${heure}` : ''
    return { etat: 'jour', date: `Aujourd'hui${a}`, action, jours: null }
  }
  const date = jour === lendemain(aujourdhui) ? 'Demain' : jourEnClair(jour)
  return { etat: 'plus', date, action, jours: null }
}

const rang = (lead) => GROUPES_URGENCE.findIndex((g) => g.cle === prochaineActionListe(lead).etat)

/** La plus urgente d'abord : l'état, puis l'échéance la plus ancienne. */
export const comparerProchaineAction = (a, b) => (
  rang(a) - rang(b) || (echeances(a)[0] ?? '9999').localeCompare(echeances(b)[0] ?? '9999')
)
