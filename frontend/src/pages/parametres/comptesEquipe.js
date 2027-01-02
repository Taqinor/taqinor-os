// F3 (rejeu de la PR 1836) — `/users/` rend aussi les comptes des clients,
// fournisseurs et partenaires : ils ne sont jamais proposés comme collègues.
// Même règle que le serveur (`apps/roles/selectors.py::est_compte_portail`) :
// la portée du compte, ou un rôle dont tous les droits sont ceux du portail.
import { isPortalUser } from '../../features/portail/portalScope'

export const estRoleExterne = (role) => {
  const codes = role?.permissions ?? []
  return codes.length > 0 && codes.every((c) => c.startsWith('portail_'))
}

export const estCompteExterne = (u) => isPortalUser(u) || estRoleExterne(u)

/** Les comptes proposés : l'équipe, plus un compte externe DÉJÀ choisi
    (`retenus`, des identifiants), pour qu'on puisse le retirer. */
export const comptesProposes = (users, retenus = []) =>
  users.filter((u) => !estCompteExterne(u) || retenus.includes(u.id))
