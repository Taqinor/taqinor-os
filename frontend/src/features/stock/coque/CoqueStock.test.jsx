import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../api/stockApi', () => ({ default: { getProduits: vi.fn() } }))
import stockApi from '../../../api/stockApi'
import config from '../module.config.jsx'
import CoqueStock from './CoqueStock'
import PlusStock from '../plus/PlusStock'

const monter = (chemin, { role = 'admin', permissions = [], cfg = config, enfant = <p>écran</p> } = {}) => render(
  <Provider store={configureStore({ reducer: { auth: () => ({ role, permissions }) } })}>
    <MemoryRouter initialEntries={[chemin]}><CoqueStock config={cfg}>{enfant}</CoqueStock></MemoryRouter>
  </Provider>)

const enTelephone = () => vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

describe('CoqueStock — bureau', () => {
  it('montre le rail, la vue courante et le nom simple de l’écran', () => {
    monter('/stock/entrepot/casiers')
    const rail = screen.getByRole('navigation', { name: 'Vues du module' })
    expect(within(rail).getByRole('link', { name: 'Plus' })).toHaveAttribute('aria-current', 'page')
    expect(within(rail).getByRole('link', { name: 'Produits' })).toHaveAttribute('href', '/stock')
    expect(screen.getByTestId('st-bandeau')).toHaveTextContent('Casiers')
    // L'écran d'avant garde SON titre de page : pas de second titre au bandeau.
    expect(screen.queryByRole('heading', { name: 'Casiers' })).toBeNull()
    expect(screen.getByRole('main')).toHaveTextContent('écran')
  })

  it('un compte normal ne voit pas Achats', () => {
    monter('/stock', { role: 'normal' })
    expect(screen.queryByRole('link', { name: 'Achats' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Mouvements' })).toBeInTheDocument()
  })

  it('« Plus » range les écrans par usage, avec la sortie vers les autres applications', () => {
    monter('/stock/plus', { enfant: <PlusStock /> })
    expect(screen.getByRole('heading', { level: 1, name: 'Plus' })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Qualité et pertes' })).getByRole('link', { name: /Lots et dates/ }))
      .toHaveAttribute('href', '/stock/lots-entrepot')
    expect(screen.getByRole('link', { name: 'Toutes les applications' })).toHaveAttribute('href', '/apps')
    expect(screen.getByText('Gérant seulement')).toBeInTheDocument()
  })
})

describe('CoqueStock — recherche', () => {
  beforeEach(() => { vi.useFakeTimers(); stockApi.getProduits.mockReset() })
  const taper = async (texte) => {
    fireEvent.change(screen.getByRole('searchbox', { name: 'Rechercher dans le stock' }), { target: { value: texte } })
    await act(async () => { await vi.advanceTimersByTimeAsync(300) })
  }

  it('propose les articles trouvés par le serveur', async () => {
    stockApi.getProduits.mockResolvedValue({ data: { results: [{ id: 7, nom: 'Onduleur Huawei 6 kW', sku: 'OND-HW-6K' }] } })
    monter('/stock')
    await taper('huawei')
    expect(stockApi.getProduits).toHaveBeenCalledWith({ search: 'huawei', page_size: 6 }, { suppressErrorToast: true })
    expect(screen.getByRole('link', { name: /Onduleur Huawei 6 kW/ })).toBeInTheDocument()
  })

  it('dit qu’aucun article ne correspond, et dit une panne', async () => {
    stockApi.getProduits.mockResolvedValueOnce({ data: [] }).mockRejectedValueOnce(new Error('panne'))
    monter('/stock')
    await taper('zz')
    expect(screen.getByText('Aucun article ne porte « zz ».')).toBeInTheDocument()
    await taper('zzz')
    expect(screen.getByText(/n.a pas répondu/)).toBeInTheDocument()
  })
})

describe('CoqueStock — téléphone', () => {
  const routee = { ...config, routes: [...config.routes, { path: '/stock/aujourdhui', plein: true }, { path: '/stock/chercher', plein: true }, { path: '/stock/charger', plein: true }] }

  it('remplace le rail par les quatre onglets', () => {
    enTelephone()
    monter('/stock/aujourdhui', { cfg: routee })
    expect(screen.queryByTestId('st-bandeau')).toBeNull()
    const onglets = screen.getByRole('navigation', { name: 'Onglets du stock' })
    expect(within(onglets).getAllByRole('link').map((l) => l.textContent)).toEqual(['Accueil', 'Chercher', 'Chargements', 'Plus'])
    expect(within(onglets).getByRole('link', { name: 'Accueil' })).toHaveAttribute('aria-current', 'page')
  })

  it('sans écran d’accueil routé, laisse la barre de l’ERP', () => {
    enTelephone()
    monter('/stock', { cfg: { ...config, routes: config.routes.filter((r) => r.path !== '/stock/aujourdhui') } })
    expect(screen.queryByRole('navigation', { name: 'Onglets du stock' })).toBeNull()
  })
})
