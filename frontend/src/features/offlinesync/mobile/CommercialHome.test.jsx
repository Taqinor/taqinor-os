// NTMOB4 — accueil mobile Commercial : redirection desktop, cartes leads/RDV.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { isMobileMock } from '../../../test/mobileMocks'
import { authUtilisateur7 } from '../../../test/utilisateur7Mock'
import { act, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

const { crmApiMock, reportingApiMock, installationsApiMock } = vi.hoisted(() => ({
  crmApiMock: { getRelances: vi.fn() },
  reportingApiMock: {
    getCalendar: vi.fn(), approbationsEnAttente: vi.fn(), getNotifications: vi.fn(),
  },
  installationsApiMock: { getMaTournee: vi.fn() },
}))
vi.mock('../../../api/crmApi', () => ({ default: crmApiMock }))
vi.mock('../../../api/reportingApi', () => ({ default: reportingApiMock }))
vi.mock('../../../api/installationsApi', () => ({ default: installationsApiMock }))
vi.mock('../../onboarding/priseEnMain/priseEnMainApi', () => ({
  lirePriseEnMain: vi.fn(), remettrePlusTard: vi.fn(), signalerOuverture: vi.fn(),
  lireFicheExemple: vi.fn(() => Promise.resolve({ fiche: null })),
  creerFicheExemple: vi.fn(), retirerFicheExemple: vi.fn(),
}))

import contrat from '../../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_moi.json'
import { lirePriseEnMain } from '../../onboarding/priseEnMain/priseEnMainApi'
import CommercialHome from './CommercialHome'
import { reponseContrat } from '../../../test/fixtures/contractSamples'

beforeEach(() => {
  vi.clearAllMocks()
  isMobileMock.mockReturnValue(true)
  authUtilisateur7.modulesDesactives = []
  crmApiMock.getRelances.mockResolvedValue({
    data: {
      count: 2,
      results: [
        { id: 1, nom: 'Alami', prenom: 'Youssef', telephone: '0600000001', priorite: 'basse' },
        { id: 2, nom: 'Bennani', prenom: 'Sara', telephone: '0600000002', priorite: 'haute' },
      ],
    },
  })
  reportingApiMock.getCalendar.mockResolvedValue({
    data: { events: [{ id: 'ev-1', title: 'Visite chantier', date: '2026-07-17' }] },
  })
  reportingApiMock.approbationsEnAttente.mockResolvedValue({ data: { items: [] } })
  reportingApiMock.getNotifications.mockResolvedValue({ data: { factures_impayees: [] } })
  installationsApiMock.getMaTournee.mockResolvedValue(reponseContrat('installations', 'ma_tournee_journee'))
  window.localStorage.clear()
  lirePriseEnMain.mockResolvedValue(contrat.exemple_non_accorde)
})

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/mobile/commercial']}>
      <Routes>
        <Route path="/mobile/commercial" element={<CommercialHome />} />
        <Route path="/dashboard" element={<div>Dashboard desktop</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('CommercialHome (NTMOB4)', () => {
  it('redirige vers le dashboard hors viewport mobile', async () => {
    isMobileMock.mockReturnValue(false)
    renderPage()
    await waitFor(() => expect(screen.getByText('Dashboard desktop')).toBeInTheDocument())
    expect(crmApiMock.getRelances).not.toHaveBeenCalled()
  })

  it('affiche les leads du jour triés par priorité (haute avant basse)', async () => {
    renderPage()
    await waitFor(() => expect(crmApiMock.getRelances).toHaveBeenCalledWith({ scope: 'today' }))
    const items = await screen.findAllByRole('button', { name: /Alami|Bennani/ })
    expect(items[0]).toHaveTextContent('Bennani')
    expect(items[1]).toHaveTextContent('Alami')
  })

  it("affiche l'agenda du jour", async () => {
    renderPage()
    expect(await screen.findByText('Visite chantier')).toBeInTheDocument()
  })

  it('propose les raccourcis Nouveau lead / Créer devis / Carte', async () => {
    renderPage()
    expect(await screen.findByRole('button', { name: /Nouveau lead/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Créer devis/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Carte de mes leads/ })).toBeInTheDocument()
  })

  it('une facture échue servie sous `factures_impayees` apparaît dans la liste', async () => {
    reportingApiMock.getNotifications.mockResolvedValue({
      data: { factures_impayees: [{ id: 77, label: 'FAC-0077', sublabel: 'Alami', overdue: true, date: '2026-07-01' }] },
    })
    renderPage()
    expect(await screen.findByText('FAC-0077')).toBeInTheDocument()
  })

  // AERR121 — l'utilisateur de test n'a pas `crm_voir` : le widget ne lit pas
  // les relances ; sa panne est simulée sur la tournée (même chemin `safe`).
  it("panne des relances : jamais « Rien d'urgent », avis + Réessayer", async () => {
    const panne = new Error('Network Error')
    crmApiMock.getRelances.mockRejectedValue(panne)
    installationsApiMock.getMaTournee.mockRejectedValue(panne)
    renderPage()
    expect(await screen.findByText(/Une partie de la journée n'a pas pu être lue/)).toBeInTheDocument()
    expect(await screen.findByText('Lecture impossible')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Réessayer' }).length).toBeGreaterThanOrEqual(2)
    expect(screen.queryByText("Rien d'urgent aujourd'hui")).toBeNull()
    expect(screen.queryByText("Aucune relance due aujourd'hui")).toBeNull()
  })

  it('un 403 (droit, module absent) reste silencieux', async () => {
    installationsApiMock.getMaTournee.mockRejectedValue({ response: { status: 403 } })
    renderPage()
    expect(await screen.findByText("Rien d'urgent aujourd'hui")).toBeInTheDocument()
    expect(screen.queryByText(/n'a pas pu être lue/)).toBeNull()
  })

  // PEM40 — la carte « Ma prise en main » dans l'accueil du téléphone.
  it('accordé : le geste en cours est ouvert et le bouton du bas mène à lui', async () => {
    lirePriseEnMain.mockResolvedValue(contrat.exemple)
    renderPage()
    const carte = await screen.findByRole('complementary', { name: 'Ma prise en main' })
    expect(carte.textContent).toContain('Le geste en cours')
    expect(carte.textContent).toContain('Demander à Salma')
    expect(screen.getByRole('button', { name: /Cette semaine/ })).toHaveAttribute('aria-expanded', 'false')
    // FB-02 — le doré vise le geste affiché par la carte.
    expect(screen.getByRole('link', { name: 'Le faire maintenant' })).toHaveAttribute('href', '/crm/relances')
  })

  it('accordé : une lecture au montage, pas de relecture sans cause', async () => {
    lirePriseEnMain.mockResolvedValue(contrat.exemple)
    renderPage()
    await screen.findByRole('complementary', { name: 'Ma prise en main' })
    await act(() => new Promise((r) => setTimeout(r, 100)))
    expect(lirePriseEnMain).toHaveBeenCalledTimes(1)
  })

  it('accordé : jamais les deux aides ensemble', async () => {
    lirePriseEnMain.mockResolvedValue(contrat.exemple)
    renderPage()
    await screen.findByRole('complementary', { name: 'Ma prise en main' })
    expect(screen.queryByTestId('onboarding-terrain')).toBeNull()
    expect(await screen.findByRole('button', { name: 'Créer ma fiche d’exemple' })).toBeInTheDocument()
  })

  it('non accordé ou lecture refusée : l’écran d’avant, avec l’ancienne aide', async () => {
    renderPage()
    expect(await screen.findByTestId('onboarding-terrain')).toBeInTheDocument()
    expect(screen.queryByRole('complementary', { name: 'Ma prise en main' })).toBeNull()
    expect(screen.queryByRole('link', { name: /Ouvrir ma file du jour|Le faire maintenant/ })).toBeNull()
  })

  it('fonction éteinte pour la société : aucune lecture, l’ancienne aide reste', async () => {
    authUtilisateur7.modulesDesactives = ['prise_en_main']
    lirePriseEnMain.mockResolvedValue(contrat.exemple)
    renderPage()
    expect(await screen.findByTestId('onboarding-terrain')).toBeInTheDocument()
    expect(await screen.findByText('Visite chantier')).toBeInTheDocument()
    expect(lirePriseEnMain).not.toHaveBeenCalled()
    expect(screen.queryByRole('complementary', { name: 'Ma prise en main' })).toBeNull()
  })

  it('lecture en échec : l’ancienne aide reste', async () => {
    lirePriseEnMain.mockRejectedValue(new Error('404'))
    renderPage()
    expect(await screen.findByTestId('onboarding-terrain')).toBeInTheDocument()
  })
})
