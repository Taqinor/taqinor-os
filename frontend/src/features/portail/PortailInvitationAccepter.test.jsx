import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'
import { documentContrat } from '../../test/fixtures/contractSamples'

/* ADOC117 — page publique /portail/invitation/accepter : l'invité choisit son
   mot de passe. Le « serveur de test » rejoue le contrat committé
   invitation_accepter.json : 400 {mot_de_passe:[…]} puis 200 {detail}. */

vi.mock('../../api/portailApi', () => ({
  default: { themePublic: vi.fn(), invitation: { accepter: vi.fn(), verifier: vi.fn() } },
}))

import portailApi from '../../api/portailApi'
import PortailInvitationAccepter from './PortailInvitationAccepter.jsx'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const contrat = documentContrat('portail', 'invitation_accepter')
const verification = documentContrat('portail', 'invitation_verifier')

beforeEach(() => {
  portailApi.invitation.verifier.mockResolvedValue({ data: verification.exemple })
  portailApi.themePublic.mockResolvedValue({ data: {} })
})

function renderPage(url = '/portail/invitation/accepter#token=abc') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <ThemeProvider>
        <Routes>
          <Route path="/portail/invitation/accepter" element={<PortailInvitationAccepter />} />
          <Route path="/login" element={<div>PAGE LOGIN</div>} />
        </Routes>
      </ThemeProvider>
    </MemoryRouter>,
  )
}

function saisir(mdp) {
  fireEvent.change(screen.getByLabelText('Mot de passe'), { target: { value: mdp } })
  fireEvent.change(screen.getByLabelText('Confirmez le mot de passe'), { target: { value: mdp } })
  fireEvent.click(screen.getByRole('button', { name: /Créer mon compte/ }))
}

describe('PortailInvitationAccepter — ADOC117', () => {
  it('affiche le refus de la politique puis envoie vers /login au succès', async () => {
    portailApi.invitation.accepter
      .mockRejectedValueOnce({
        response: { status: 400, data: contrat.exemple_mot_de_passe_refuse },
      })
      .mockResolvedValueOnce({ data: contrat.exemple })
    renderPage()
    await screen.findByLabelText('Mot de passe')
    saisir('1')
    for (const m of contrat.exemple_mot_de_passe_refuse.mot_de_passe) {
      expect(await screen.findByText(m)).toBeTruthy()
    }
    expect(portailApi.invitation.accepter).toHaveBeenCalledWith({
      token: 'abc', mot_de_passe: '1',
    })
    saisir(contrat.exemple_corps.mot_de_passe)
    expect(await screen.findByText(contrat.exemple.detail)).toBeTruthy()
    expect(screen.getByText(contrat.exemple.identifiant)).toBeTruthy() // SEC-9
    expect(portailApi.invitation.accepter).toHaveBeenLastCalledWith({
      token: 'abc', mot_de_passe: contrat.exemple_corps.mot_de_passe,
    })
    fireEvent.click(screen.getByRole('link', { name: /Se connecter/ }))
    await waitFor(() => expect(screen.getByText('PAGE LOGIN')).toBeTruthy())
  })

  it('un lien qui meurt pendant la saisie ne laisse plus aucun champ', async () => {
    portailApi.invitation.accepter.mockRejectedValue({
      response: { status: 404, data: contrat.exemple_jeton_invalide },
    })
    renderPage()
    await screen.findByLabelText('Mot de passe')
    saisir('Un-mot-de-passe-solide-2026')
    expect(await screen.findByText(/n’est plus valable/)).toBeTruthy()
    expect(screen.queryByLabelText('Mot de passe')).toBeNull()
  })

  it('PT-09 — lien mort : dit à l’ouverture, aucun champ, marque du domaine', async () => {
    portailApi.invitation.verifier.mockRejectedValue({
      response: { status: 404, data: verification.exemple_jeton_invalide },
    })
    portailApi.themePublic.mockResolvedValue({ data: verification.exemple.marque })
    const { container } = renderPage()
    expect(await screen.findByText(/n’est plus valable/)).toBeTruthy()
    expect(container.querySelector('input')).toBeNull()
    expect(await screen.findByText('Solaire Exemple')).toBeTruthy()
    expect(screen.getByText(/Demandez une nouvelle invitation/)).toBeTruthy()
  })

  it('PT-09 — lien ouvert : marque de la société et langue du compte qui invite', async () => {
    portailApi.invitation.verifier.mockResolvedValue({ data: { ...verification.exemple, langue: 'ar' } })
    const { container } = renderPage()
    expect(await screen.findByLabelText('كلمة المرور')).toBeTruthy()
    expect(container.querySelector('[dir="rtl"]')).toBeTruthy()
    expect(screen.getByText('Solaire Exemple')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'FR' }))
    expect(screen.getByLabelText('Mot de passe')).toBeTruthy()
  })

  it('PT-09 — une panne n’est pas un lien mort : on réessaie', async () => {
    portailApi.invitation.verifier.mockRejectedValueOnce(new Error('Network Error'))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByLabelText('Mot de passe')).toBeTruthy()
  })

  it('SEC-2 — un lien déjà envoyé, avec « ?token= », s’ouvre encore', async () => {
    renderPage('/portail/invitation/accepter?token=ancien')
    await screen.findByLabelText('Mot de passe')
    expect(portailApi.invitation.verifier).toHaveBeenCalledWith('ancien')
  })

  it('sans jeton dans le lien, rien n’est envoyé', async () => {
    renderPage('/portail/invitation/accepter')
    expect(await screen.findByText(/lien d’invitation/i)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Créer mon compte/ })).toBeNull()
  })
})
