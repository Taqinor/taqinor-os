/* La règle « ce compte est-il un Directeur ? » de l'écran, écrite UNE fois (D-CHL5-95) — même règle
   que `core/passe_outre.py::est_directeur` : le super-administrateur toujours ; un rôle fin qui porte
   `passe_outre_directeur` ; un compte hérité sans rôle fin → palier admin. `auth` : la tranche du
   store. Jamais une garde : le serveur décide. */
export const estSuperAdministrateur = (auth) => auth?.user?.is_superuser === true

export default function estDirecteurDe(auth) {
  if (!auth) return false
  if (estSuperAdministrateur(auth)) return true
  if (auth.role_nom) return (auth.permissions || []).includes('passe_outre_directeur')
  return auth.role === 'admin'
}
