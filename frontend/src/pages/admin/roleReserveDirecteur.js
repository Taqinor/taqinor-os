/* D-CHL5-71 — un rôle qui porte le passe-outre ne se donne que par un Directeur.
   Règle serveur : `core/passe_outre.py::attribution_refusee`. L'écran grise le
   choix et dit pourquoi ; le serveur décide (403 `role_directeur`). */
import { nomDuRole } from '../../lib/nomDuRole'

/** Ce rôle est-il fermé à ce compte ? Le rôle déjà porté reste choisi. */
export const roleReserve = (role, estDirecteur, roleActuel) => !estDirecteur
  && Array.isArray(role?.permissions) && role.permissions.includes('passe_outre_directeur')
  && String(role.id) !== String(roleActuel ?? '')

export const SUFFIXE_RESERVE = ' — donné par un Directeur seulement'

/** Libellé d'un rôle dans un sélecteur : nom + étiquette Système / Personnalisé. */
export const roleOptionLabel = (r) => `${nomDuRole(r.nom)} ${r.est_systeme ? '(Système)' : '(Personnalisé)'}`

/** Un rôle « admin » octroie roles_gerer (ou se nomme Administrateur / Directeur) : le propriétaire
 *  protégé en garde toujours un. */
export const isAdminRole = (r) => {
  if (!r) return false
  if (Array.isArray(r.permissions) && r.permissions.includes('roles_gerer')) return true
  const n = (r.nom || '').toLowerCase()
  return n.includes('admin') || n.includes('directeur')
}

/** Le nom affiché partout ; l'identifiant seulement quand le nom est vide. */
export const nomDe = (u) => [u.first_name, u.last_name].filter(Boolean).join(' ').trim() || u.username

/* Un compte SERVI compte-t-il pour un Directeur ? Même règle que `hooks/estDirecteurDe.js`. */
const porteLeDirecteur = (compte) => {
  if (compte.is_superuser) return true
  return compte.role
    ? (compte.permissions || []).includes('passe_outre_directeur')
    : compte.role_legacy === 'admin'
}

/* D-CHL5-73 — un lien de mot de passe ne part à un Directeur que d'un Directeur.
   Règle serveur : `authentication/services.py::exiger_reinitialisation` (403 `role_directeur`). */
export const motDePasseReserve = (compte, estDirecteur) => !estDirecteur && !!compte && porteLeDirecteur(compte)

/* D-CHL5-89 — mêmes comptes : le rôle « Directeur » ne se retire que par un Directeur.
   Règle serveur : `authentication/role_tiers.py::refus_retrait_directeur` (403 `retrait_directeur`). */
export const RAISON_RETRAIT_RESERVE = 'Seul un Directeur peut retirer le rôle « Directeur » : demandez à un Directeur.'

export const RAISON_COURRIEL_RESERVE = 'Seul un Directeur change l\'adresse e-mail d\'un Directeur : demandez à un autre Directeur.'
export const RAISON_MOT_DE_PASSE_RESERVE = 'Mot de passe oublié : un Directeur demande lui-même son lien à l\'écran de connexion, ou un autre Directeur le lui envoie.'

/* D-CHL5-95 — un compte de Directeur ne sort (désactivé, supprimé) que par un Directeur, et le dernier
   Directeur actif jamais. Règle serveur : `authentication/services.py::exiger_sortie_directeur`
   (403 `role_directeur`, 409 `dernier_directeur`). */
export const RAISON_SORTIE_RESERVE = 'Seul un Directeur désactive ou supprime le compte d\'un Directeur : demandez à un Directeur.'
export const RAISON_DERNIER_DIRECTEUR = 'Ce compte est le dernier Directeur actif : donnez d\'abord ce rôle à un autre compte.'

/* TR-05 — personne ne désactive son propre compte. Règle serveur :
   `authentication/services.py` (403 `propre_compte`). */
export const RAISON_PROPRE_COMPTE = 'Vous ne pouvez pas désactiver votre propre compte : demandez à une autre personne habilitée de le faire.'

/** Pourquoi ce compte ne se désactive ni ne se supprime, ou `null`. */
export const raisonCompteGarde = (compte, estDirecteur, comptes) => {
  if (!compte || !porteLeDirecteur(compte)) return null
  if (!estDirecteur) return RAISON_SORTIE_RESERVE
  // Un Directeur dont l'accès a une fin ne compte pas (serveur : `directeurs_actifs`).
  const unAutre = comptes.some((c) => c.id !== compte.id && c.is_active && !c.acces_jusquau && porteLeDirecteur(c))
  return compte.is_active && !unAutre ? RAISON_DERNIER_DIRECTEUR : null
}

/** Pourquoi une sélection ne se désactive pas en bloc, ou `null` : même règle que la ligne, le compte est nommé. */
export const raisonSelectionGardee = (choisis, estDirecteur) => {
  const reserves = estDirecteur ? [] : choisis.filter(porteLeDirecteur).map(nomDe)
  return reserves.length
    ? `La sélection contient un Directeur : seul un Directeur gère ce compte (${reserves.join(', ')}).` : null
}

/** VX235(d) — désactivation groupée : les comptes à désactiver, et ceux laissés tels quels avec leur
 *  raison (« Nom (raison) »). Il reste toujours un administrateur actif dans la société. */
export const trierDesactivation = (choisis, comptes, { soi, estDirecteur, estAdmin }) => {
  const aDesactiver = []
  const laisses = []
  // Un administrateur dont l'accès a une fin ne compte pas (serveur : `est_dernier_proprietaire`).
  const quiReste = (c) => estAdmin(c) && c.is_active && !c.acces_jusquau
  let admins = comptes.filter(quiReste).length
  const raisonDe = (compte) => {
    if (!compte.is_active) return 'déjà inactif'
    if (compte.username === soi) return 'votre compte'
    if (compte.is_protected) return 'propriétaire protégé'
    const garde = raisonCompteGarde(compte, estDirecteur, comptes)
    if (garde) return garde === RAISON_DERNIER_DIRECTEUR ? 'dernier Directeur actif' : 'géré par un Directeur seulement'
    return estAdmin(compte) && admins - quiReste(compte) <= 0 ? 'dernier administrateur actif' : null
  }
  for (const compte of choisis) {
    const raison = raisonDe(compte)
    if (raison) {
      laisses.push(`${nomDe(compte)} (${raison})`)
      continue
    }
    if (quiReste(compte)) admins -= 1
    aDesactiver.push(compte)
  }
  return { aDesactiver, laisses }
}
