/* Le banc commun des tests d'Inventaire. Chaque fichier de test pose ses `vi.mock` (`commun/api`, droits, scanner). */
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import { exempleContrat } from './fixtures/contractSamples'
import { ecrire, lectures } from '../features/stock/commun/api'
import { ContexteStock } from '../features/stock/coque/contexteCoque'
import Inventaire from '../features/stock/ecrans/Inventaire'
import { useIsAdmin } from '../hooks/useHasPermission'

export const FEUILLE = exempleContrat('installations', 'comptage_par_lieu')
export const LIEUX = exempleContrat('stock', 'lieux_stock')
export const PAS_COMPTEE = { compte: false, quantite_comptee: null, quantite_theorique: null, ecart: null, compte_par: '', compte_le: null }

export const monter = (telephone = false, url = `/stock/inventaire?comptage=${FEUILLE.id}`) => render(
  <MemoryRouter initialEntries={[url]}>
    <ContexteStock.Provider value={{ telephone, placeSousTitre: null, placeAction: null, poserTitre: () => {} }}>
      <Inventaire />
    </ContexteStock.Provider>
  </MemoryRouter>,
)

export function preparer() {
  vi.clearAllMocks()
  useIsAdmin.mockReturnValue(true)
  lectures.lieux.mockResolvedValue(LIEUX.lieux)
  lectures.comptage.mockResolvedValue(FEUILLE)
  lectures.produits.mockResolvedValue({ results: [] })
  lectures.journal.mockResolvedValue({ results: [] })
  lectures.aujourdhui.mockResolvedValue({})
  ecrire.mockResolvedValue({})
}
