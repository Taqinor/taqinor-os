import { vi } from 'vitest'
import './ficheSansDevis'
import { installerHooksLeadWorkspace } from './leadWorkspaceMocks'

/* Harnais des suites « fiche au téléphone » : `crmApi` de base, hooks communs et
   une media query qui ne répond « oui » qu'à la largeur du téléphone. */
vi.mock('../api/crmApi', async () => (await import('./leadWorkspaceMocks')).crmApiLeadWorkspace())

installerHooksLeadWorkspace()

const TELEPHONE = '(max-width: 767px)'
export const ecran = (telephone) => {
  window.matchMedia = (media) => ({
    media,
    matches: telephone && media === TELEPHONE,
    addEventListener: () => {},
    removeEventListener: () => {},
  })
}

/** Arrivée sur une fiche au téléphone : écran étroit, session et historique remis à neuf. */
export function arriverAuTelephone() {
  ecran(true)
  sessionStorage.clear()
  window.history.replaceState({ fiche: 'ouverte' }, '')
}
