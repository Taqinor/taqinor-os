// Nouveau fichier car : aucun test du générateur n'applique la pagination DRF au
// CATALOGUE. Regardés : DevisGenerator.selecteurAncien.test.jsx (clients et leads
// seulement), LeadDevisPanelSorties.test.jsx (le panneau ne lit plus le catalogue).
//
// Run : npx vitest run src/pages/ventes/DevisGenerator.catalogueComplet.test.jsx
import { describe, it, expect, vi } from 'vitest'
import { cycleEcran } from '../../test/cycleEcran'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'

import { CATALOGUE, DATE_FIGEE, monter, attendreStable } from './DevisGeneratorGoldenHarnais'

vi.mock('../../api/crmApi', async () => (await import('../../test/mocksApiDevis.js')).apiAutoMock())
vi.mock('../../api/stockApi', async () => (await import('../../test/mocksApiDevis.js')).apiAutoMock())
vi.mock('../../api/parametresApi', async () => (await import('../../test/mocksApiDevis.js')).apiAutoMock())
vi.mock('../../api/ventesApi', async () => (await import('../../test/mocksApiDevis.js')).apiAutoMock())

// 50 accessoires remplissent la page 1 : tout le matériel solaire tombe en page 2.
const PRODUITS = [
  ...Array.from({ length: 50 }, (_, k) => ({
    id: 900 + k, nom: `Accessoire ${k + 1}`, prix_vente: 10, tva: 20, is_archived: false,
  })),
  ...CATALOGUE,
]

cycleEcran({ date: DATE_FIGEE })

describe('DevisGenerator — catalogue de plus de 50 produits', () => {
  it('lit toutes les pages : le panneau de la page 2 est proposé dans les lignes', async () => {
    const vue = await monter('/ventes/devis/nouveau', {
      avant: ({ stockApi }) => stockApi.getProduits.mockImplementation((params) => {
        const page = Number(params?.page) || 1
        return Promise.resolve({ data: {
          count: PRODUITS.length,
          next: page * 50 < PRODUITS.length ? `?page=${page + 1}` : null,
          results: PRODUITS.slice((page - 1) * 50, page * 50),
        } })
      }),
    })
    await waitFor(() => expect(vue.stockApi.getProduits)
      .toHaveBeenCalledWith({ page: 2, page_size: 200 }))
    await attendreStable(vue.container, act)
    // La ligne « Panneaux » du devis neuf ouvre son sélecteur de produit sur le catalogue lu.
    const ligne = screen.getByDisplayValue('Panneaux').closest('tr')
    fireEvent.click(within(ligne).getByRole('button', { name: /produit/i }))
    expect((await screen.findAllByText(/Panneau Canadien Solar 715W/)).length).toBeGreaterThan(0)
  }, 60000)
})
