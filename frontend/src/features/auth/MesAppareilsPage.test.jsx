import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import api from '../../api/axios'
import identityApi from '../../api/identityApi'
import { ConfirmProvider } from '../../providers/ConfirmProvider'
import MesAppareilsPage from './MesAppareilsPage'

const monter = (adresse = '/mes-appareils') => render(
  <MemoryRouter initialEntries={[adresse]}>
    <ConfirmProvider>
      <Routes>
        <Route path="/mes-appareils" element={<MesAppareilsPage />} />
        <Route path="/mon-compte" element={<p>PAGE MON COMPTE</p>} />
      </Routes>
    </ConfirmProvider>
  </MemoryRouter>,
)

const ICI = { id: 1, appareil: 'Chrome sur Windows', ip_address: null, created_at: '2027-01-01T08:00:00Z', is_current: true }
const AILLEURS = { id: 2, appareil: 'Safari sur iPhone', ip_address: '41.0.0.1', created_at: '2026-12-30T08:00:00Z', is_current: false }

describe('Mes appareils, où mène l’alerte « nouvel appareil »', () => {
  beforeEach(() => {
    vi.spyOn(api, 'get').mockReset()
    vi.spyOn(api, 'post').mockReset()
    vi.spyOn(identityApi.trustedDevices, 'list').mockResolvedValue({ data: [] })
  })
  afterEach(() => { cleanup(); vi.restoreAllMocks() })

  it('déconnecter un appareil le retire de la liste et garde le mien', async () => {
    api.get.mockResolvedValueOnce({ data: [ICI, AILLEURS] }).mockResolvedValue({ data: [ICI] })
    api.post.mockResolvedValue({ data: {} })
    monter()
    expect(await screen.findByText('Cet appareil')).toBeInTheDocument()
    expect(screen.getByText(/^Connecté mercredi 30 décembre.* à \d{2}:\d{2} · adresse 41\.0\.0\.1$/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Déconnecter Safari sur iPhone' }))
    expect(api.post).toHaveBeenCalledWith('/auth/sessions/2/revoke/')
    await waitFor(() => expect(screen.queryByText('Safari sur iPhone')).toBeNull())
    expect(screen.getByText('Chrome sur Windows')).toBeInTheDocument()
    // La carte maison retire la marge du haut sur grand écran : sans en-tête, le texte touchait le bord.
    expect(screen.getByText('Chrome sur Windows').parentElement.parentElement).not.toHaveClass('sm:pt-0')
  })

  it('une panne offre « Réessayer », qui recharge', async () => {
    api.get.mockRejectedValueOnce(new Error('panne')).mockResolvedValue({ data: [ICI] })
    monter()
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Chrome sur Windows')).toBeInTheDocument()
  })

  it('TR-65 : « Déconnecter tous les autres appareils » demande d’abord, puis garde celui-ci', async () => {
    api.get.mockResolvedValueOnce({ data: [ICI, AILLEURS, { ...AILLEURS, id: 3 }] }).mockResolvedValue({ data: [ICI] })
    api.post.mockResolvedValue({ data: { fermes: 2 } })
    monter()
    fireEvent.click(await screen.findByRole('button', { name: 'Déconnecter tous les autres appareils' }))
    const boite = await screen.findByRole('alertdialog')
    expect(api.post).not.toHaveBeenCalled()
    fireEvent.click(within(boite).getByRole('button', { name: 'Déconnecter les autres' }))
    await waitFor(() => expect(screen.queryByText('Safari sur iPhone')).toBeNull())
    expect(api.post.mock.calls[0][0]).toBe('/auth/mes-appareils/fermer-les-autres/')
    expect(screen.queryByRole('button', { name: /tous les autres/ })).toBeNull()
  })

  it('TR-71 : l’alerte demande « était-ce vous ? » ; « Ce n’était pas moi » ferme et mène au mot de passe', async () => {
    api.get.mockResolvedValue({ data: [ICI, AILLEURS] })
    api.post.mockResolvedValue({ data: { fermes: 1 } })
    monter('/mes-appareils?alerte=2')
    const alerte = within(await screen.findByRole('region', { name: 'Nouvelle connexion' }))
    expect(alerte.getByText('Safari sur iPhone')).toBeInTheDocument()
    fireEvent.click(alerte.getByRole('button', { name: 'Ce n\'était pas moi' }))
    expect(await screen.findByText('PAGE MON COMPTE')).toBeInTheDocument()
    expect(api.post.mock.calls[0][0]).toBe('/auth/mes-appareils/fermer-les-autres/')
    cleanup()
    monter('/mes-appareils?alerte=1')
    expect(await screen.findByText(/que vous utilisez en ce moment/)).toBeInTheDocument()
    cleanup()
    monter('/mes-appareils?alerte=99')
    expect(await screen.findByText(/déjà déconnecté/)).toBeInTheDocument()
  })

  it('TR-67 : un appareil qui ne demande plus de code se retire', async () => {
    api.get.mockResolvedValue({ data: [ICI] })
    const retenu = { id: 9, appareil: 'Firefox sur Mac', expire_le: '2027-01-31T08:00:00Z', is_active: true }
    identityApi.trustedDevices.list.mockResolvedValueOnce({ data: [retenu, { ...retenu, id: 8, appareil: 'Vieux', is_active: false }] })
    const oublier = vi.spyOn(identityApi.trustedDevices, 'forget').mockResolvedValue({})
    monter()
    fireEvent.click(await screen.findByRole('button', { name: 'Redemander le code sur Firefox sur Mac' }))
    await waitFor(() => expect(screen.queryByText('Firefox sur Mac')).toBeNull())
    expect(oublier).toHaveBeenCalledWith(9)
    expect(screen.queryByText('Vieux')).toBeNull()
  })
})
