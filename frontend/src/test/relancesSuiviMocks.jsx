import { vi } from 'vitest'
import { reponseContrat } from './fixtures/contractSamples'

/* Neutralisations COMMUNES des suites « Suivi des relances » (ENF19) : le hook
   de rôle est un mock réassignable par test (`isAdminOrResponsableMock`) et
   `useSelector` ne lit que `auth.user.id` (pas de vrai Provider redux). Importer
   ce module (de préférence en PREMIER) enregistre ces `vi.mock`. */
export const isAdminOrResponsableMock = vi.fn(() => false)
// `modulesDesactives` : réassignable par test (fonction éteinte pour la société).
export const authSuivi = { user: { id: 42 }, modulesDesactives: [] }

vi.mock('../hooks/useHasPermission', () => ({
  useIsAdminOrResponsable: () => isAdminOrResponsableMock(),
  useIsAdmin: () => isAdminOrResponsableMock(),
}))
vi.mock('react-redux', async () => ({
  useSelector: (sel) => sel({ auth: authSuivi }),
  // `useDroitMetier` (bouton « Déléguer ») lit le store par son contexte : sans
  // store, le geste reste visible, comme dans un rendu isolé.
  ReactReduxContext: (await import('react')).createContext(null),
}))

/** `crmApi` de base de l'écran ; `surcharge` remplace/ajoute des méthodes. */
export function crmApiSuivi(surcharge = {}) {
  return {
    default: {
      getRelanceEtapesSuivi: vi.fn(),
      getAssignableUsers: vi.fn(() => Promise.resolve({ data: { results: [] } })),
      marquerRelanceEtapeFait: vi.fn(),
      marquerRelanceEtapeSautee: vi.fn(),
      reporterRelanceEtape: vi.fn(),
      getRelanceEtapeMessage: vi.fn(),
      whatsappRelanceEtape: vi.fn(),
      // SUIVI-RELOAD (02/11/2026) — la relecture d'APRÈS-GESTE : les touches
      // du seul lead concerné (`?lead=`), jamais plus la période entière. Par
      // défaut « ce lead n'a aucune touche de plus à annoncer » : les suites
      // qui prouvent une fusion la surchargent avec leurs propres lignes.
      getRelanceEtapesDues: vi.fn(() => Promise.resolve(
        { data: { count: 0, results: [] } })),
      // SUIVI-ÉQUIPE — la vue d'équipe (rôles responsable/admin) lit le contrat
      // `controle_suivi` ; par défaut la société vide (`exemple_vide`), jamais
      // une forme retapée à la main (PACT10).
      getControleSuivi: vi.fn(() => Promise.resolve(
        reponseContrat('crm', 'controle_suivi', 'exemple_vide'))),
      ...surcharge,
    },
  }
}
