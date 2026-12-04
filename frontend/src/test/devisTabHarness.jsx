import { vi, beforeAll, afterEach } from 'vitest'
import { screen, cleanup } from '@testing-library/react'
import { initState } from '../features/crm/workspace/draftCore'

/* Harnais commun des suites `DevisTab*.test.jsx` : le même état de lead, la même ouverture de la boîte d'envoi et les
   mêmes crochets de suite (scrollIntoView absent de jsdom ; nettoyage + mocks remis à zéro entre deux tests). */

export function installerHooksDevisTab() {
  beforeAll(() => {
    if (!window.HTMLElement.prototype.scrollIntoView) window.HTMLElement.prototype.scrollIntoView = () => {}
  })
  afterEach(() => { cleanup(); vi.clearAllMocks() })
}

export const leadState = (leadOverrides = {}) => initState({
  lead: {
    id: 7, nom: 'Karim', telephone: '0612345678', whatsapp: '',
    devis: [], devis_auto: { pret: true, manquants: [], message: null },
    ...leadOverrides,
  },
  mode: 'edit',
})

// ALEA52 — la boîte d'envoi montre les trois canaux d'abord ; niveau, OTP, sections et options 1/2/3 vivent sous
// « Avancé » (replié par défaut) : `avance` (vrai par défaut) déplie ce panneau pour les tests de réglages.
export const ouvrirEnvoi = async (user, { avance = true } = {}) => {
  await user.click(screen.getByRole('button', { name: /Envoyer au client/ }))
  if (avance) await user.click(screen.getByRole('button', { name: /Avancé/ }))
}
