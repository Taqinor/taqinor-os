/* D-CHL5-71 — un rôle qui porte le passe-outre ne se donne que par un Directeur.
   Règle serveur : `core/passe_outre.py::attribution_refusee`. L'écran grise le
   choix et dit pourquoi ; le serveur décide (403 `role_directeur`). */

/** Ce rôle est-il fermé à ce compte ? Le rôle déjà porté reste choisi. */
export const roleReserve = (role, estDirecteur, roleActuel) => !estDirecteur
  && Array.isArray(role?.permissions) && role.permissions.includes('passe_outre_directeur')
  && String(role.id) !== String(roleActuel ?? '')

export const SUFFIXE_RESERVE = ' — donné par un Directeur seulement'
