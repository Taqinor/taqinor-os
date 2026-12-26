import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

const envoyer = vi.fn()
vi.mock('../commun/useEnvois', () => ({ default: () => ({ envoyer, aEnvoyer: [], sansReseau: false, refuses: [] }) }))
vi.mock('../commun/api', async (original) => {
  const reel = await original()
  return {
    ...reel,
    lectures: {
      aujourdhui: vi.fn(), journal: vi.fn(), aCharger: vi.fn(), aRendre: vi.fn(), lieux: vi.fn(), produits: vi.fn(),
    },
  }
})

import { lectures } from '../commun/api'
import { ContexteStock } from '../coque/contexteCoque'
import Mouvements from './Mouvements'

const monter = (adresse, permissions = ['stock_magasin', 'stock_export']) => render(
  <Provider store={configureStore({ reducer: { auth: () => ({ role: 'x', permissions }) } })}>
    <MemoryRouter initialEntries={[adresse]}>
      <ContexteStock.Provider value={null}><Mouvements /></ContexteStock.Provider>
    </MemoryRouter>
  </Provider>,
)

const charge = exempleContrat('stock', 'a_charger')

beforeEach(() => {
  envoyer.mockReset().mockResolvedValue({ etat: 'envoye', donnees: { id: 5, lignes: [{}, {}] } })
  lectures.journal.mockReset().mockResolvedValue(exempleContrat('stock', 'journal_stock'))
  lectures.aujourdhui.mockResolvedValue(exempleContrat('stock', 'aujourdhui_stock'))
  lectures.aCharger.mockResolvedValue(charge)
  lectures.lieux.mockResolvedValue([])
  lectures.produits.mockResolvedValue({ results: [] })
})

describe('Mouvements', () => {
  it('affiche le journal et la liste à charger telle que servie', async () => {
    monter('/stock/mouvements?geste=charger&chantier=41')
    const table = await screen.findByRole('table', { name: 'Mouvements' })
    const premiere = exempleContrat('stock', 'journal_stock').results[0]
    await waitFor(() => expect(table.textContent).toContain(premiere.articles[0].nom))
    expect(await screen.findByText(`${charge.installation.nom}, ${charge.installation.ville}`)).toBeTruthy()
    expect(screen.getByLabelText(`Quantité de ${charge.lignes[0].nom}`).value).toBe(String(charge.lignes[0].quantite))
    expect(lectures.aCharger).toHaveBeenCalledWith(41)
  })

  it('envoie le chargement avec les lignes et la camionnette servies', async () => {
    monter('/stock/mouvements?geste=charger&chantier=41')
    const bouton = await screen.findByRole('button', { name: /^Charger \d+ article/ })
    await waitFor(() => expect(bouton.disabled).toBe(false))
    fireEvent.click(bouton)
    await waitFor(() => expect(envoyer).toHaveBeenCalled())
    const { url, corps } = envoyer.mock.calls[0][0]
    expect(url).toBe('/stock/gestes/charger/')
    expect(corps.destination).toBe(charge.camionnette.id)
    expect(corps.installation).toBe(41)
    expect(corps.lignes.map((l) => l.produit)).toEqual(charge.lignes.map((l) => l.produit_id))
    expect(corps.company).toBeUndefined()
    expect(await screen.findByRole('status')).toBeTruthy()
  })

  it('propose de charger quand même après un dépassement, avec la même clé', async () => {
    envoyer.mockRejectedValueOnce({ response: { data: { code: 'depassement', lignes: [{ produit_id: 5, message: 'Plus que le dépôt.' }] } } })
    monter('/stock/mouvements?geste=charger&chantier=41')
    const bouton = await screen.findByRole('button', { name: /^Charger \d+ article/ })
    await waitFor(() => expect(bouton.disabled).toBe(false))
    fireEvent.click(bouton)
    fireEvent.click(await screen.findByRole('button', { name: 'Charger quand même' }))
    await waitFor(() => expect(envoyer).toHaveBeenCalledTimes(2))
    expect(envoyer.mock.calls[1][0].corps.accepter_depassement).toBe(true)
    expect(envoyer.mock.calls[1][0].cle).toBe(envoyer.mock.calls[0][0].cle)
  })

  it('dit que le journal n’est pas arrivé et permet de réessayer', async () => {
    lectures.journal.mockRejectedValue(new Error('x'))
    monter('/stock/mouvements')
    expect(await screen.findByText('Les mouvements ne sont pas arrivés.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeTruthy()
  })

  it('sans droit : pas de panneau, export grisé ; section nulle : ni zéro ni erreur', async () => {
    lectures.aujourdhui.mockResolvedValue({ ...exempleContrat('stock', 'aujourdhui_stock'), a_charger: null, livraisons: null })
    monter('/stock/mouvements?geste=charger', [])
    await screen.findByRole('table', { name: 'Mouvements' })
    expect(screen.queryByRole('region', { name: 'Charger une camionnette' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Exporter' }).disabled).toBe(true)
  })
})
