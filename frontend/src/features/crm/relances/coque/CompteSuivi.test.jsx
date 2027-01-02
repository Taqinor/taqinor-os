// Nouveau fichier car : composant neuf (compte et déconnexion sur le bandeau du suivi).
import { describe, it, expect, afterEach, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import config from '../../module.config.jsx'
import { mockMatchMedia } from '../../../../test/matchMedia'
import { logoutUser } from '../../../auth/store/authSlice'
import CoqueSuivi from './CoqueSuivi'

vi.mock('../../../../components/layout/NotificationBell', () => ({
  default: () => <button type="button">Notifications</button>,
}))
vi.mock('../../../auth/store/authSlice', () => ({
  logoutUser: vi.fn(() => ({ type: 'auth/logout-essai' })),
}))

const NOM_LU = 'CT Compte Test — Menu utilisateur'

function rendre(user = { first_name: 'Compte', last_name: 'Test' }) {
  const etat = { role: 'admin', permissions: [], user }
  const store = configureStore({ reducer: { auth: (s = etat) => s } })
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/crm/relances']}>
        <Routes>
          <Route path="/crm/relances" element={<CoqueSuivi config={config}>contenu</CoqueSuivi>} />
          <Route path="/parametres" element={<p>Écran paramètres</p>} />
          <Route path="/login" element={<p>Écran de connexion</p>} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  )
}

const ouvrir = async (user) => user.click(screen.getByRole('button', { name: NOM_LU }))

afterEach(() => { cleanup(); vi.clearAllMocks(); delete window.matchMedia })

describe('Compte sur le bandeau du suivi', () => {
  it('le menu s’ouvre : le nom, « Paramètres » et « Déconnexion »', async () => {
    const user = userEvent.setup()
    rendre()
    expect(screen.queryByRole('menu')).toBeNull()
    await ouvrir(user)
    expect(screen.getByRole('menu')).toHaveTextContent('Compte Test')
    expect(screen.getAllByRole('menuitem').map((e) => e.textContent.trim())).toEqual(['Paramètres', 'Déconnexion'])
  })

  it('L5S-184 le compte porte le nom de la personne, jamais son identifiant de connexion', async () => {
    const user = userEvent.setup()
    rendre({ username: 'compte.test', first_name: 'Compte', last_name: 'Test' })
    await ouvrir(user)
    expect(screen.getByRole('menu')).toHaveTextContent('Compte Test')
    expect(document.body).not.toHaveTextContent('compte.test')
  })

  it('L5S-184 un compte sans nom le dit, sans montrer son identifiant de connexion', async () => {
    const user = userEvent.setup()
    rendre({ id: 7, username: 'compte.test', nom: 'compte.test' })
    await user.click(screen.getByRole('button', { name: /Menu utilisateur$/ }))
    expect(screen.getByRole('menu')).toHaveTextContent('Compte sans nom (n° 7)')
    expect(document.body).not.toHaveTextContent('compte.test')
  })

  it('« Déconnexion » déconnecte une fois puis va sur /login', async () => {
    const user = userEvent.setup()
    rendre()
    await ouvrir(user)
    await user.click(screen.getByRole('menuitem', { name: 'Déconnexion' }))
    await waitFor(() => expect(screen.getByText('Écran de connexion')).toBeInTheDocument())
    expect(logoutUser).toHaveBeenCalledTimes(1)
  })

  it('« Paramètres » ouvre les paramètres sans déconnecter', async () => {
    const user = userEvent.setup()
    rendre()
    await ouvrir(user)
    await user.click(screen.getByRole('menuitem', { name: 'Paramètres' }))
    expect(screen.getByText('Écran paramètres')).toBeInTheDocument()
    expect(logoutUser).not.toHaveBeenCalled()
  })

  it('au téléphone : aucun second menu de compte', () => {
    mockMatchMedia(true)
    rendre()
    expect(screen.queryByRole('button', { name: /Menu utilisateur/ })).toBeNull()
  })
})
