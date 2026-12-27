import { describe, it, expect, vi, afterEach } from 'vitest'
import { screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { configureStore } from '@reduxjs/toolkit'

/* CHT21(a) — `handleChantier` naviguait vers la liste nue `/chantiers`,
   forçant à re-sélectionner le chantier qu'on venait pourtant de désigner
   (ou de créer). Fichier de test dédié et minimal (patron
   DevisListCreerProjet.test.jsx), pour ne pas alourdir DevisList.test.jsx. */

vi.mock('../../features/ventes/store/ventesSlice', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, fetchDevis: () => ({ type: 'ventes/fetchDevis/noop' }) }
})

vi.mock('../../api/installationsApi', () => ({
  default: {
    createFromDevis: vi.fn(() => Promise.resolve({ data: { id: 99, reference: 'CH-0099' } })),
  },
}))

const navigateMock = vi.fn()
// Z28 — ce que la prise en main dit de la personne : « non accordé » sauf test qui dit le contraire.
const lirePriseEnMain = vi.fn()
vi.mock('../../features/onboarding/priseEnMain/priseEnMainApi', async (importOriginal) => ({
  ...(await importOriginal()),
  lirePriseEnMain: (...a) => lirePriseEnMain(...a),
}))
vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, useNavigate: () => navigateMock }
})

import DevisList from './DevisList'
import installationsApi from '../../api/installationsApi'
// ARC49 — le tableau DevisList passe par le moteur `ui/datatable` (useDensity),
// qui EXIGE un <ThemeProvider> (présent en prod via <Layout>).
import { ThemeProvider } from '../../design/ThemeProvider.jsx'
import { renderListAvecStore } from './devisList.testHelpers.jsx'
import { exempleContrat } from '../../test/fixtures/contractSamples'

function makeStore(devis, permissions = []) {
  return configureStore({
    reducer: {
      ventes: (state = { devis, loading: false, error: null }) => state,
      auth: (state = { role: 'admin', role_nom: 'Directeur', permissions }) => state,
    },
  })
}

const renderList = (devis, permissions) => renderListAvecStore(makeStore(devis, permissions))

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('DevisList — CHT21(a) deep-link chantier', () => {
  it('« Voir le chantier » (chantier déjà créé) navigue vers sa fiche, pas la liste nue', async () => {
    const devis = [{
      id: 7, reference: 'DEV-0007', statut: 'accepte', is_active: true,
      client_nom: 'Amine', date_creation: '2026-07-01', total_ttc: '100000',
      version: 1, chantier: { id: 55, reference: 'CH-0055', statut: 'signe' },
    }]
    const user = userEvent.setup()
    renderList(devis)
    await user.click(screen.getByRole('button', { name: /Plus d'actions/ }))
    await user.click(await screen.findByRole('menuitem', { name: /Voir le chantier CH-0055/ }))
    expect(navigateMock).toHaveBeenCalledWith('/chantiers?id=55')
  })

  it('« Créer le chantier » navigue vers la fiche du chantier nouvellement créé (pas la liste nue)', async () => {
    const devis = [{
      id: 7, reference: 'DEV-0007', statut: 'accepte', is_active: true,
      client_nom: 'Amine', date_creation: '2026-07-01', total_ttc: '100000',
      version: 1, chantier: null,
    }]
    const user = userEvent.setup()
    renderList(devis)
    await user.click(screen.getByRole('button', { name: /Plus d'actions/ }))
    await user.click(await screen.findByRole('menuitem', { name: /Créer le chantier/ }))
    await waitFor(() => expect(installationsApi.createFromDevis).toHaveBeenCalledWith(7))
    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/chantiers?id=99'))
  })
})

describe('DevisList — prise en main : tant qu’elle s’exerce, aucun vrai devis ne porte de repère', () => {
  const devis = [
    ['DEV-PEM-0001', 'brouillon'], ['DEV-PEM-0002', 'envoye'], ['EXEMPLE-9', 'brouillon'],
  ].map(([reference, statut], i) => ({
    id: 900 + i, reference, statut, client_nom: 'ACME', date_creation: '2026-07-01',
    total_ttc: 5000, nb_options: 1, version: 1, is_active: true,
  }))
  const reperes = (ref) => [...screen.getByText(ref).closest('tr').querySelectorAll('[data-aide]')]
    .map((n) => n.getAttribute('data-aide'))

  it('seul le devis d’exemple porte « Voir le PDF » et « Envoyer »', async () => {
    lirePriseEnMain.mockResolvedValue(exempleContrat('onboarding', 'prise_en_main_moi'))
    renderList(devis, ['ventes_valider'])
    await waitFor(() => expect(reperes('EXEMPLE-9')).toContain('geste-envoyer-devis'))
    expect(reperes('EXEMPLE-9')).toContain('geste-voir-pdf-devis')
    expect(reperes('DEV-PEM-0001')).toEqual([])
    expect(reperes('DEV-PEM-0002')).toEqual([])
  })

  it('une fois validée, ses vrais devis les portent', async () => {
    lirePriseEnMain.mockResolvedValue(exempleContrat('onboarding', 'prise_en_main_moi', 'exemple_valide'))
    renderList(devis, ['ventes_valider'])
    await waitFor(() => expect(reperes('DEV-PEM-0001')).toContain('geste-envoyer-devis'))
    expect(reperes('DEV-PEM-0002')).toContain('geste-noter-decision')
  })
})
