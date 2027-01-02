// L5F-258 — ce que la fiche dit de la prochaine action. Fonctions pures : le lead
// et ses étapes servies entrent, les mots du panneau sortent. Aucun calcul de
// retard ici : le nombre de jours est `jours_ouvres_retard`, servi.
import { getField, leadOppose } from './draftCore'
import { aujourdhuiCasa, heureCasa, jourTitre } from '../relances/datesSuivi'
import { heureTraite } from '../relances/brouillonTouche'
import { estTache, typeEtape } from '../relances/parcours'

const instant = (etape) => (etape.due_at ? new Date(etape.due_at).getTime() : Infinity)
const plusProche = (etapes) => [...etapes].sort((a, b) => instant(a) - instant(b))[0] ?? null

/** L'étape que le panneau montre, parmi celles que la frise rend actionnables :
 *  la plus ancienne en retard, sinon la plus proche à venir. */
export function etapePrincipale(etapes) {
  const ouvertes = (etapes ?? []).filter((e) => e.statut === 'a_faire')
  return plusProche(ouvertes.filter((e) => e.overdue)) ?? plusProche(ouvertes)
}

/** `{ tard, prevu }` ; `tard` est `null` à l'heure, `null` sans étape. */
export function retardAction(etape) {
  if (!etape) return null
  const n = etape.jours_ouvres_retard
  let tard = null
  if (etape.overdue) {
    tard = Number.isInteger(n) && n >= 1
      ? `En retard de ${n} ${n > 1 ? 'jours ouvrés' : 'jour ouvré'}`
      : 'En retard'
  }
  const heure = heureCasa(etape.due_at)
  const prevu = etape.due_date
    ? `prévu ${jourTitre(etape.due_date)}${heure ? ` à ${heure}` : ''}`
    : null
  return { tard, prevu }
}

/** Les propriétés de `PanneauAction` tirées de l'état de la fiche. */
export function proprietesDuLead(state) {
  const texte = (cle) => (getField(state, cle) || '').trim()
  return {
    leadId: state.server?.id ?? null,
    prenom: texte('prenom'),
    nom: texte('nom'),
    ville: texte('ville'),
    telephone: texte('telephone'),
    whatsapp: texte('whatsapp'),
    nePlusContacter: leadOppose(state),
    exemple: Boolean(state.server?.exemple),
  }
}

/* Les mêmes verrous que la ligne de suivi (`RelanceEtapeRow`, CAD44) : sur une
   étape à venir, « Fait » et « Sauter » attendent l'échéance, sauf une tâche ou,
   pour « Fait », un message déjà ouvert. */
export function verrousEtape(etape) {
  const enAvance = Boolean(etape?.due_date) && etape.due_date > aujourdhuiCasa()
  const tache = Boolean(etape) && estTache(typeEtape(etape))
  const messageOuvert = ['whatsapp', 'email'].includes(etape?.canal)
    && Boolean(heureTraite(etape.message_ouvert_le))
  return { enAvance, fait: enAvance && !tache && !messageOuvert, sauter: tache || enAvance }
}

/** Pourquoi « Fait » ou « Sauter » est grisé, en clair ; `null` quand rien ne l'est. */
export function raisonVerrous(etape) {
  const { enAvance, fait, sauter } = verrousEtape(etape)
  if (!fait && !sauter) return null
  if (!enAvance) return 'Une tâche ne se saute pas : « Fait » la termine, « Reporter » change la date.'
  const qui = fait ? '« Fait » et « Sauter » attendent' : '« Sauter » attend'
  return `${qui} le jour prévu (${jourTitre(etape.due_date)}). « Reporter » change la date.`
}
