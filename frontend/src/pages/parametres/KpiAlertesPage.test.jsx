import { describe, it, expect, vi, beforeAll } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'

beforeAll(polyfillResizeObserver)

function renderPage(ui) {
  return render(<MemoryRouter><ThemeProvider><ConfirmProvider>{ui}</ConfirmProvider></ThemeProvider></MemoryRouter>)
}

/* XPLT6 — CRUD des alertes de seuil sur KPI agrégés (reporting/kpi-alertes/). */

vi.mock('../../api/reportingApi', () => ({
  default: {
    listKpiAlertes: vi.fn(() => Promise.resolve({
      data: [
        {
          id: 1, nom: 'DSO trop élevé', kpi: 'dso', kpi_label: 'DSO (délai moyen de recouvrement, jours)',
          operateur: 'sup', operateur_label: '>', seuil: '60.00',
          derniere_valeur: '45.00', actif: true,
        },
      ],
    })),
    createKpiAlerte: vi.fn(() => Promise.resolve({ data: {} })),
    updateKpiAlerte: vi.fn(() => Promise.resolve({ data: {} })),
    deleteKpiAlerte: vi.fn(() => Promise.resolve({})),
  },
}))

vi.mock('../../api/axios', () => ({
  default: {
    get: vi.fn(() => Promise.resolve({
      data: [{ id: 3, username: 'reda', email: 'reda@taqinor.ma' }],
    })),
  },
}))

import reportingApi from '../../api/reportingApi'
import KpiAlertesPage from './KpiAlertesPage'
import { polyfillResizeObserver } from '../../test/selectNatif'
import { ConfirmProvider } from '../../providers/ConfirmProvider'

describe('KpiAlertesPage (XPLT6 — alertes de seuil sur KPI agrégés)', () => {
  it('liste les alertes existantes', async () => {
    renderPage(<KpiAlertesPage />)

    expect((await screen.findAllByText('DSO trop élevé')).length).toBeGreaterThan(0)
    await waitFor(() => expect(reportingApi.listKpiAlertes).toHaveBeenCalled())
  })

  it('ouvre le dialogue de création', async () => {
    renderPage(<KpiAlertesPage />)
    await screen.findAllByText('DSO trop élevé')

    screen.getByRole('button', { name: /Nouvelle alerte/i }).click()
    expect(await screen.findByText('Nouvelle alerte KPI')).toBeInTheDocument()
  })

  it('ne propose pas le DSO (refusé par le serveur) et crée sur l’encours', async () => {
    const user = userEvent.setup()
    renderPage(<KpiAlertesPage />)
    await screen.findAllByText('DSO trop élevé')
    await user.click(screen.getByRole('button', { name: /Nouvelle alerte/i }))
    const dialogue = await screen.findByRole('dialog')
    expect(within(dialogue).getByRole('combobox', { name: 'Indicateur' }))
      .toHaveTextContent('Encours client échu total (MAD)')
    await user.type(within(dialogue).getByLabelText('Seuil'), '100000')
    await user.click(within(dialogue).getByRole('button', { name: /Créer|Enregistrer/ }))
    await waitFor(() => expect(reportingApi.createKpiAlerte)
      .toHaveBeenCalledWith(expect.objectContaining({ kpi: 'encours_echu_total' })))
  })

  // VX236 — la dernière valeur d'une alerte DSO ouvre la balance âgée (source
  // réelle du KPI) au lieu de rester un chiffre affiché sans suite.
  it('VX236 : la dernière valeur (DSO) est un lien vers la balance âgée', async () => {
    renderPage(<KpiAlertesPage />)
    // DataTable rend simultanément la table desktop (role="grid") et les
    // cartes mobiles (même ligne dupliquée en jsdom, la visibilité CSS
    // responsive n'étant pas évaluée) : on scope au tableau desktop pour
    // ne matcher qu'une seule fois le lien « 45.00 ».
    const grid = await screen.findByRole('grid', { name: 'Alertes KPI' })
    const link = within(grid).getByRole('link', { name: '45.00' })
    expect(link).toHaveAttribute('href', '/reporting/balance-agee')
  })
})

describe('édition : bouton au changement, refus sous le champ, deux personnes', () => {
  it('joue les trois cas sur le nom', async () => {
    const user = userEvent.setup()
    const ALERTE = { id: 1, nom: 'DSO trop élevé', kpi: 'dso', operateur: 'sup', seuil: '60.00', actif: true }
    let nom = ALERTE.nom
    reportingApi.listKpiAlertes.mockImplementation(() => Promise.resolve({ data: [{ ...ALERTE, nom }] }))
    reportingApi.updateKpiAlerte.mockRejectedValueOnce({
      response: { status: 400, data: { nom: ['Ce nom existe déjà.'] } } })
    renderPage(<KpiAlertesPage />)
    const grid = await screen.findByRole('grid', { name: 'Alertes KPI' })
    await user.click(within(grid).getAllByRole('button', { name: /Modifier/ })[0])
    const dialogue = await screen.findByRole('dialog')
    const champ = within(dialogue).getByDisplayValue('DSO trop élevé')
    const bouton = () => within(dialogue).queryByRole('button', { name: 'Enregistrer' })
    expect(bouton()).toBeNull()
    await user.type(champ, ' 2')
    await user.click(bouton())
    expect(await within(dialogue).findByTestId('erreur-nom')).toHaveTextContent('Ce nom existe déjà.')
    expect(champ).toHaveValue('DSO trop élevé 2')

    nom = 'DSO Casa'
    await new Promise((r) => setTimeout(r, 450)) // le bouton maison ignore un 2e clic
    await user.click(bouton())
    await user.click(await screen.findByRole('button', { name: 'Ne pas enregistrer' }))
    expect(reportingApi.updateKpiAlerte).toHaveBeenCalledTimes(1)
    await new Promise((r) => setTimeout(r, 450))
    await user.click(bouton())
    await user.click(await screen.findByRole('button', { name: 'Garder ma version' }))
    await waitFor(() => expect(reportingApi.updateKpiAlerte)
      .toHaveBeenLastCalledWith(1, { nom: 'DSO trop élevé 2' }))
    nom = ALERTE.nom // le mock reste en place pour les tests suivants
  })
})

// TP-11 — « Aucune alerte » seulement après une lecture réussie.
describe('TP-11 alertes illisibles', () => {
  it('dit « Chargement impossible », jamais la liste vide, puis relit', async () => {
    const normal = reportingApi.listKpiAlertes.getMockImplementation()
    reportingApi.listKpiAlertes.mockImplementation(
      () => Promise.reject({ response: { status: 500 } }))
    renderPage(<KpiAlertesPage />)
    expect(await screen.findByText('Chargement impossible.')).toBeInTheDocument()
    expect(screen.queryByText('Aucune alerte KPI')).toBeNull()
    reportingApi.listKpiAlertes.mockImplementation(normal)
    screen.getByRole('button', { name: 'Réessayer' }).click()
    expect((await screen.findAllByText('DSO trop élevé')).length).toBeGreaterThan(0)
  })
})
