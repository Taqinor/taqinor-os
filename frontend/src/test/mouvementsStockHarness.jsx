/* Le banc commun des tests de Mouvements : monter l'écran, ses lectures par défaut, ajouter un article. */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect } from 'vitest'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { exempleContrat } from './fixtures/contractSamples'
import { lectures } from '../features/stock/commun/api'
import { ContexteStock } from '../features/stock/coque/contexteCoque'
import Mouvements from '../features/stock/ecrans/Mouvements'
import { envoyer, file } from './mouvementsStockMocks'

export const monter = (adresse, permissions = ['stock_magasin', 'stock_export']) => render(
  <Provider store={configureStore({ reducer: { auth: () => ({ role: 'x', permissions }) } })}>
    <MemoryRouter initialEntries={[adresse]}>
      <ContexteStock.Provider value={null}><Mouvements /></ContexteStock.Provider>
    </MemoryRouter>
  </Provider>,
)

export const charge = exempleContrat('stock', 'a_charger')

export const preparer = () => {
  localStorage.clear()
  Object.assign(file, { gardes: [], refuses: [] })
  envoyer.mockReset().mockResolvedValue({ etat: 'envoye', donnees: { id: 5, lignes: [{}, {}] } })
  lectures.journal.mockReset().mockResolvedValue(exempleContrat('stock', 'journal_stock'))
  lectures.aujourdhui.mockReset().mockResolvedValue(exempleContrat('stock', 'aujourdhui_stock'))
  lectures.aCharger.mockReset().mockResolvedValue(charge)
  lectures.lieux.mockResolvedValue([])
  lectures.produits.mockResolvedValue({ results: [] })
}

export const article = (id, nom, extra = {}) => ({
  id, nom, unite: 2, unite_stock: 'm', stock_par_emplacement: [{ emplacement_id: 1, is_principal: true, quantite: 4 }], ...extra,
})
export const deux = () => lectures.produits.mockResolvedValue({ results: [article(1, 'Câble A'), article(2, 'Câble B'), article(3, 'Câble C')] })
export const ajouter = async (id) => {
  const liste = await screen.findByLabelText('Ajouter un article')
  await waitFor(() => expect(liste.querySelector(`option[value="${id}"]`)).toBeTruthy())
  fireEvent.change(liste, { target: { value: String(id) } })
}
