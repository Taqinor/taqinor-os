import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { ThemeProvider } from '../../design/ThemeProvider'
import { ConfirmProvider } from '../../providers/ConfirmProvider'
import { confirmerSuppression } from './confirmation.testHelpers.js'

/* WIR134 — l'écran Sécurité & Identité monte ses onglets, liste/crée une règle
   IP, lit la posture. */

const H = vi.hoisted(() => ({
  npList: vi.fn(() => Promise.resolve({ data: [] })),
  npCreate: vi.fn(() => Promise.resolve({ data: { id: 7 } })),
  ipList: vi.fn(() => Promise.resolve({ data: [] })),
  ipCreate: vi.fn(() => Promise.resolve({ data: { id: 1 } })),
  ipRemove: vi.fn(() => Promise.resolve({ data: {} })),
  posture: vi.fn(() => Promise.resolve({ data: { score: 72, mfa_pct: 12.5, sso_configured: true, dormant_accounts: 4, sod_open_violations: 2, items_faibles: ['1 compte dormant'] } })),
  bgList: vi.fn(() => Promise.resolve({ data: [] })),
  bgGrant: vi.fn(() => Promise.resolve({ data: { id: 1 } })),
  bgArreter: vi.fn(() => Promise.resolve({ data: { id: 1 } })),
  saList: vi.fn(() => Promise.resolve({ data: [] })),
  saCreate: vi.fn(() => Promise.resolve({ data: {} })),
  saRemove: vi.fn(() => Promise.resolve({ data: {} })),
  getProfile: vi.fn(() => Promise.resolve({ data: { login_banner_text: '', lockout_max_attempts: 5 } })),
  updateProfile: vi.fn(() => Promise.resolve({ data: {} })),
}))

vi.mock('../../api/identityApi', () => ({
  default: {
    networkPolicies: { list: H.npList, create: H.npCreate },
    ipRules: { list: H.ipList, create: H.ipCreate, remove: H.ipRemove },
    posture: H.posture,
    breakGlass: { list: H.bgList, grant: H.bgGrant, arreter: H.bgArreter },
    serviceAccounts: { list: H.saList, create: H.saCreate, remove: H.saRemove },
  },
}))
vi.mock('../../api/axios', () => ({ default: { get: vi.fn(() => Promise.resolve({ data: [
  { id: 5, username: 'admin', first_name: 'Dina', last_name: 'Saidi', is_active: true },
  { id: 6, username: 'nour', first_name: 'Nour', last_name: 'Alaoui', is_active: true, role_nom: 'Viewer' },
  { id: 7, username: 'parti', is_active: false },
] })) } }))
vi.mock('../../api/parametresApi', () => ({
  default: { getProfile: H.getProfile, updateProfile: H.updateProfile },
}))

import SecuriteIdentitePage from './SecuriteIdentitePage'

const renderPage = () => render(
  <Provider store={configureStore({ reducer: { auth: () => ({ user: { id: 5, username: 'admin' } }) } })}>
    <ThemeProvider><ConfirmProvider><SecuriteIdentitePage /></ConfirmProvider></ThemeProvider>
  </Provider>,
)

beforeEach(() => { Object.values(H).forEach((f) => f.mockClear && f.mockClear()) })
afterEach(() => cleanup())

describe('WIR134 SecuriteIdentitePage', () => {
  it('monte l’écran et l’onglet Réseau', async () => {
    renderPage()
    expect(screen.getByText('Sécurité & Identité')).toBeInTheDocument()
    await waitFor(() => expect(H.ipList).toHaveBeenCalled())
    expect(screen.getByText('Adresses réseau autorisées')).toBeInTheDocument()
    expect(screen.queryByText(/CIDR|allowlist|comportement historique/)).toBeNull()
    expect(screen.getByText(/10\.0\.0\.0\/8/)).toBeInTheDocument()
  })

  it('crée une règle IP (crée la politique au besoin)', async () => {
    renderPage()
    await waitFor(() => expect(H.ipList).toHaveBeenCalled())
    fireEvent.change(screen.getByLabelText('Adresses autorisées'), { target: { value: '10.0.0.0/8' } })
    fireEvent.click(screen.getByText('Ajouter ces adresses'))
    await waitFor(() => expect(H.npCreate).toHaveBeenCalled())
    await waitFor(() => expect(H.ipCreate).toHaveBeenCalledWith(
      expect.objectContaining({ cidr: '10.0.0.0/8', policy: 7 })))
  })

  it('AERR141 — plages IP illisibles : avis + Réessayer, jamais Aucune adresse enregistrée', async () => {
    H.ipList.mockImplementationOnce(() => Promise.reject(new Error('panne')))
    renderPage()
    expect(await screen.findByText(/illisible/)).toBeInTheDocument()
    expect(screen.queryByText('Aucune adresse enregistrée')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Aucune adresse enregistrée')).toBeInTheDocument()
  })

  it('lit TOUTES les pages des règles IP (51 objets ⇒ 51 lignes)', async () => {
    const tout = Array.from({ length: 51 }, (_, i) => ({ id: i + 1, cidr: `10.0.${i}.0/24`, label: '' }))
    H.ipList.mockImplementation(({ page = 1 } = {}) => Promise.resolve({ data: {
      count: 51,
      next: page === 1 ? 'http://x/?page=2' : null,
      results: page === 1 ? tout.slice(0, 50) : tout.slice(50),
    } }))
    renderPage()
    await waitFor(() => expect(screen.getAllByRole('button', { name: /^Supprimer 10/ })).toHaveLength(51))
    H.ipList.mockImplementation(() => Promise.resolve({ data: [] }))
  })

  it('lit la posture de sécurité', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('tab', { name: /Niveau de sécurité/ }))
    await waitFor(() => expect(H.posture).toHaveBeenCalled())
    expect(await screen.findByText('72')).toBeInTheDocument()
    expect(screen.getByText('1 compte dormant')).toBeInTheDocument()
    const bloc = screen.getByTestId('posture').textContent.replace(/[\u00a0\u202f]/g, ' ')
    expect(bloc).toContain('Double vérification activée : 12,5 %')
    expect(bloc).toContain('(SSO) : configuré')
    expect(bloc).toContain('Comptes sans connexion récente : 4')
    expect(bloc).toContain('Cumuls de droits à revoir : 2')
  })

  it('AERR57 — lecture du profil rejetée : aucun enregistrement possible', async () => {
    const user = userEvent.setup()
    H.getProfile.mockImplementationOnce(() => Promise.reject(new Error('panne')))
    renderPage()
    await user.click(screen.getByRole('tab', { name: /Bannière/ }))
    expect(await screen.findByText(/n.ont pas pu être lus/)).toBeInTheDocument()
    const enregistrer = screen.getByRole('button', { name: 'Enregistrer' })
    expect(enregistrer).toBeDisabled()
    fireEvent.click(enregistrer)
    expect(H.updateProfile).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeEnabled())
    expect(screen.getByLabelText(/Seuil de verrouillage/)).toHaveValue(5)
  })

  it('enregistre le seuil des comptes dormants', async () => {
    // ACEL13 (D-ACEL-2) — lu (45), saisi (60), envoyé avec les autres
    // réglages de connexion ; un champ vide envoie 0 (jamais).
    H.getProfile.mockImplementationOnce(() => Promise.resolve(
      { data: { login_banner_text: 'Accès réservé', lockout_max_attempts: 5, dormant_days: 45 } }))
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('tab', { name: /Bannière/ }))
    const champ = await screen.findByLabelText(/sans connexion depuis/)
    expect(champ).toHaveValue(45)
    await user.clear(champ)
    await user.type(champ, '60')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(H.updateProfile).toHaveBeenCalledWith(
      { login_banner_text: 'Accès réservé', lockout_max_attempts: 5, dormant_days: 60, allow_device_trust: false }))
    await user.clear(champ)
    await new Promise((r) => setTimeout(r, 450)) // verrou anti-double-clic du Button (CAD177)
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(H.updateProfile).toHaveBeenLastCalledWith(
      expect.objectContaining({ dormant_days: 0 })))
  })

  it('TR-67 : « ne plus taper le code » est éteint par défaut et se règle ici', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('tab', { name: /Bannière/ }))
    const laCase = await screen.findByRole('checkbox', { name: /ne plus taper le code/ })
    expect(laCase).not.toBeChecked()
    await user.click(laCase)
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(H.updateProfile).toHaveBeenCalledWith(expect.objectContaining({ allow_device_trust: true })))
  })

  it('AERR64 — Supprimer puis Annuler : aucune suppression ; confirmation nommée', async () => {
    H.ipList.mockImplementation(() => Promise.resolve({ data: [{ id: 4, cidr: '10.0.0.0/24', label: 'Bureau' }] }))
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: /^Supprimer 10/ }))
    expect(await screen.findByText(/Supprimer la plage « 10\.0\.0\.0\/24 »/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByText(/Supprimer la plage/)).toBeNull())
    expect(H.ipRemove).not.toHaveBeenCalled()
    // CAD177 — le verrou anti-double-clic du Button tombe après 400 ms sans
    // rendu du bouton (Annuler ne le re-rend pas).
    await new Promise((r) => setTimeout(r, 450))
    await user.click(screen.getByRole('button', { name: /^Supprimer 10/ }))
    await confirmerSuppression(user)
    await waitFor(() => expect(H.ipRemove).toHaveBeenCalledWith(4))
    H.ipList.mockImplementation(() => Promise.resolve({ data: [] }))
  })

  it('TR-75, D-CHL5-73 : l’accès d’urgence se donne par le nom, jamais à soi-même', async () => {
    H.bgList.mockResolvedValue({ data: [{ id: 1, user: 6, motif: 'serveur en panne', actif: false, active_jusqu_a: '2027-01-02T10:00:00', revoque_le: '2027-01-02T09:30:00', accorde_par: 6 }] })
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('tab', { name: /Accès d'urgence/ }))
    expect(await screen.findByText('Nour Alaoui')).toBeInTheDocument()
    expect(screen.getByText(/^Terminé le samedi 2 janvier.* à 09:30, donné par Nour Alaoui$/)).toBeInTheDocument()
    await user.click(screen.getByRole('combobox', { name: 'Personne' }))
    expect((await screen.findAllByRole('option')).map((o) => o.textContent)).toEqual(['Nour Alaoui (Lecture seule)'])
    await user.click(screen.getByRole('option', { name: /Nour/ }))
    const donner = screen.getByRole('button', { name: 'Donner l\'accès' })
    expect(donner).toBeDisabled()
    await user.type(screen.getByLabelText('Motif'), 'panne')
    await user.click(donner)
    await waitFor(() => expect(H.bgGrant).toHaveBeenCalledWith({ user_id: 6, motif: 'panne', duree_minutes: 60 }))
  })

  it('un accès d’urgence en cours s’arrête tout de suite, après un oui', async () => {
    const octroi = { id: 8, user: 6, motif: 'panne', actif: true, active_jusqu_a: '2027-01-02T10:00:00', revoque_le: null, accorde_par: 5 }
    H.bgList.mockResolvedValue({ data: [octroi, { ...octroi, id: 9, actif: false, revoque_le: '2027-01-01T09:30:00' }] })
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('tab', { name: /Accès d'urgence/ }))
    // Un seul bouton : l'accès déjà terminé n'en a pas.
    await user.click(await screen.findByRole('button', { name: /^Mettre fin maintenant/ }))
    expect(H.bgArreter).not.toHaveBeenCalled()
    H.bgList.mockResolvedValue({ data: [{ ...octroi, actif: false, revoque_le: '2027-01-02T09:40:00' }] })
    const fenetre = await screen.findByRole('alertdialog')
    await user.click(within(fenetre).getByRole('button', { name: 'Mettre fin maintenant' }))
    await waitFor(() => expect(H.bgArreter).toHaveBeenCalledWith(8))
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Mettre fin/ })).toBeNull())
  })
})
