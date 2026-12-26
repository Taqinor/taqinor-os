/* D-CHL5-71 — un rôle qui porte le passe-outre ne se donne que par un Directeur.
   Règle serveur : `core/passe_outre.py::attribution_refusee`. L'écran grise le
   choix et dit pourquoi ; le serveur décide (403 `role_directeur`). */

/** Ce rôle est-il fermé à ce compte ? Le rôle déjà porté reste choisi. */
export const roleReserve = (role, estDirecteur, roleActuel) => !estDirecteur
  && Array.isArray(role?.permissions) && role.permissions.includes('passe_outre_directeur')
  && String(role.id) !== String(roleActuel ?? '')

export const SUFFIXE_RESERVE = ' — donné par un Directeur seulement'

/* D-CHL5-73 — le mot de passe d'un Directeur ne se réinitialise que par un Directeur.
   Règle serveur : `authentication/services.py::exiger_reinitialisation` (403 `role_directeur`). */
export const motDePasseReserve = (compte, estDirecteur) => {
  if (estDirecteur || !compte) return false
  if (compte.is_superuser) return true
  return compte.role
    ? (compte.permissions || []).includes('passe_outre_directeur')
    : compte.role_legacy === 'admin'
}

/* D-CHL5-85 — mêmes comptes : le rôle « Directeur » ne se retire que par un Directeur.
   Règle serveur : `authentication/role_tiers.py::refus_retrait_directeur` (403 `retrait_directeur`). */
export const RAISON_RETRAIT_RESERVE = 'Seul un Directeur peut retirer le rôle « Directeur » : demandez à un Directeur.'

export const RAISON_COURRIEL_RESERVE = 'Seul un Directeur change l\'adresse e-mail d\'un Directeur : demandez à un autre Directeur.'
export const RAISON_MOT_DE_PASSE_RESERVE = 'Seul un Directeur réinitialise le mot de passe d\'un Directeur : demandez à un autre Directeur.'
