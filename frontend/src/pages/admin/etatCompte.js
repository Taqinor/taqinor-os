/* Ce que la liste des comptes dit de chacun, sans ouvrir de fiche (TR-28, TR-36). */
import { formatDate } from '../../lib/format'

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
  const date = formatDate(compte.last_login)
  if (jours < JOURS_SANS_CONNEXION) return { texte: date, alerte: false }
  return { texte: `${date}, il y a ${jours} jours`, alerte: compte.is_active }
}

/** TR-76 — le dernier jour d'accès est passé (règle serveur : `CustomUser.acces_termine`). */
const accesTermine = (compte) => !!compte.acces_jusquau && compte.acces_jusquau < new Date().toLocaleDateString('en-CA')

/** La pastille d'état : un seul mot, le plus utile. */
export const etatDuCompte = (compte) => {
  if (!compte.is_active) return { label: 'Inactif', tone: 'neutral' }
  if (accesTermine(compte)) return { label: `Accès terminé le ${formatDate(compte.acces_jusquau)}`, tone: 'neutral' }
  if (compte.bloque_jusqua) return { label: `Bloqué jusqu'à ${heureDuBlocage(compte.bloque_jusqua)}`, tone: 'danger' }
  if (compte.invitation) return { label: 'Invité', tone: compte.invitation.expiree ? 'danger' : 'warning' }
  if (compte.acces_jusquau) return { label: `Actif jusqu'au ${formatDate(compte.acces_jusquau)}`, tone: 'success' }
  return { label: 'Actif', tone: 'success' }
}

/** TR-33 — « 11 utilisateurs, 1 inactif » : les actifs d'abord, les inactifs à part. */
export const compteDesPorteurs = (role) => {
  const inactifs = (role.users ?? []).filter((u) => u.actif === false).length
  const actifs = role.users_count - inactifs
  const base = `${actifs} utilisateur${actifs > 1 ? 's' : ''}`
  return inactifs ? `${base}, ${inactifs} inactif${inactifs > 1 ? 's' : ''}` : base
}
