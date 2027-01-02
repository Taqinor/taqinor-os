/* Ce que la liste des comptes dit de chacun, sans ouvrir de fiche (TR-28, TR-36). */
import { formatDate } from '../../lib/format'
import { quandEnMots } from '../../features/auth/quandEnMots'
import { PORTEE_CLIENT, PORTEE_FOURNISSEUR, PORTEE_PARTENAIRE, porteeDe } from '../../features/portail/portalScope'

const SORTES_EXTERNES = { [PORTEE_CLIENT]: 'Client', [PORTEE_FOURNISSEUR]: 'Fournisseur', [PORTEE_PARTENAIRE]: 'Partenaire' }

/** « Client », « Fournisseur », « Partenaire », ou `undefined` pour une personne de l'équipe. */
export const sorteExterne = (compte) => SORTES_EXTERNES[porteeDe(compte)]

/** Au-delà, un compte actif sans connexion se signale. */
export const JOURS_SANS_CONNEXION = 90

const JOUR = 24 * 3600 * 1000

/** « 14:20 », ou « demain à 01:10 » quand le blocage passe minuit. */
export const heureDuBlocage = (fin, maintenant = new Date()) => {
  const date = new Date(fin)
  const heure = date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  return date.toDateString() === maintenant.toDateString() ? heure : `demain à ${heure}`
}

/** `{ texte, alerte }` : la dernière connexion en mots ; `alerte` pour un compte actif jamais
 *  venu, ou absent depuis 90 jours. */
export const derniereConnexion = (compte, maintenant = Date.now()) => {
  if (!compte.last_login) return { texte: 'Jamais connecté', alerte: compte.is_active && !compte.invitation }
  const jours = Math.floor((maintenant - new Date(compte.last_login).getTime()) / JOUR)
  const date = quandEnMots(compte.last_login, maintenant)
  if (jours < JOURS_SANS_CONNEXION) return { texte: date, alerte: false }
  return { texte: `${date}, il y a ${jours} jours`, alerte: compte.is_active }
}

/** TR-76 — le dernier jour d'accès est passé (règle serveur : `CustomUser.acces_termine`). */
const accesTermine = (compte) => !!compte.acces_jusquau && compte.acces_jusquau < new Date().toLocaleDateString('en-CA')

/** Peut se connecter aujourd'hui (règle serveur : `authentication.selectors.peut_se_connecter`). */
export const peutSeConnecter = (compte) => !!compte.is_active && !accesTermine(compte)

/** La pastille d'état : un seul mot, le plus utile. */
export const etatDuCompte = (compte) => {
  if (!compte.is_active) return { label: 'Inactif', tone: 'neutral' }
  if (accesTermine(compte)) return { label: `Accès terminé le ${formatDate(compte.acces_jusquau)}`, tone: 'neutral' }
  if (compte.bloque_jusqua) return { label: `Bloqué jusqu'à ${heureDuBlocage(compte.bloque_jusqua)}`, tone: 'danger' }
  if (compte.invitation) return { label: 'Invité', tone: compte.invitation.expiree ? 'danger' : 'warning' }
  if (compte.acces_jusquau) return { label: `Actif jusqu'au ${formatDate(compte.acces_jusquau)}`, tone: 'success' }
  return { label: 'Actif', tone: 'success' }
}

/** TR-33 — « 1 personne : Salma », « 11 personnes, dont 1 inactive ». */
export const compteDesPorteurs = (role) => {
  const personnes = role.users ?? []
  const n = role.users_count
  const inactifs = personnes.filter((u) => u.actif === false).length
  const base = `${n} personne${n > 1 ? 's' : ''}`
  if (inactifs) return `${base}, dont ${inactifs} inactive${inactifs > 1 ? 's' : ''}`
  return n <= 3 && personnes.length === n ? `${base} : ${personnes.map((u) => u.nom ?? u.username).join(', ')}` : base
}

/** Le pied de la liste : « 7 personnes, dont 1 invitée et 2 inactives. » */
export const compteDesPersonnes = (comptes) => {
  const invitees = comptes.filter((c) => c.is_active && c.invitation).length
  const inactives = comptes.filter((c) => !c.is_active).length
  const parts = [[invitees, 'invitée'], [inactives, 'inactive']].filter(([n]) => n).map(([n, mot]) => `${n} ${mot}${n > 1 ? 's' : ''}`)
  return `${comptes.length} personne${comptes.length > 1 ? 's' : ''}${parts.length ? `, dont ${parts.join(' et ')}` : ''}.`
}
