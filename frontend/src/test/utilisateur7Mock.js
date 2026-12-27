import { createContext } from 'react'
import { vi } from 'vitest'

/* `useSelector` mocké pour les suites qui ne lisent que `auth.user.id` (ENF19) :
   l'utilisateur connecté vaut 7, sans vrai Provider redux. Importer ce module
   enregistre le `vi.mock('react-redux')`. `portee` : comme tout profil servi par
   `/auth/me/` (ADRG122 — sans elle, le profil vaut « pas encore chargé »). */
export const authUtilisateur7 = { user: { id: 7, portee: 'interne' }, modulesDesactives: [] }
vi.mock('react-redux', () => ({
  // Lu par la « Prise en main » montée dans les accueils : sans magasin, rien n'est détourné.
  ReactReduxContext: createContext(null),
  useSelector: (sel) => sel({ auth: authUtilisateur7 }),
}))
