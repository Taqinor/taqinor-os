/* P99-05 — en pompage, l'étape Panneaux ne parle pas de facture. Fichier à part : EtapePanneaux.test.jsx est au-delà
   des 2 000 lignes (aucune ligne nette). */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../../../../../hooks/useHasPermission', async (vrai) => ({ ...(await vrai()), useHasPermission: () => true, useIsAdmin: () => true, useIsAdminOrResponsable: () => true }))
vi.mock('../../../../../api/calepinageApi', () => ({
  default: { calepinages: {
    designContext: vi.fn(), cibleFactures: vi.fn(), modulesDisponibles: vi.fn(), entreeElectrique: vi.fn(), resultat: vi.fn(),
    explications: vi.fn(), couverture: vi.fn(),
  } },
}))

import calepinageApi from '../../../../../api/calepinageApi'
import { ContexteCoque } from '../contexteCoque'
import EtapePanneaux from './EtapePanneaux'
import { oublierLecturesServies } from './panneaux/lectures'

let noeud
afterEach(() => {
  cleanup()
  noeud?.remove()
  vi.clearAllMocks()
  oublierLecturesServies()
})

describe('P99-05 — pompage : ni carte « Couvrir la facture » ni facture à renseigner', () => {
  it('la carte facture est absente et la taille suit la pompe', async () => {
    const api = calepinageApi.calepinages
    api.designContext.mockResolvedValue({ data: { calepinage: { lead: 40 }, consommation_lead: { motif: 'facture absente' } } })
    api.cibleFactures.mockResolvedValue({ data: { cible_factures: null } })
    api.modulesDisponibles.mockResolvedValue({ data: { modules: [] } })
    api.entreeElectrique.mockResolvedValue({ data: { materiel: { module: null, modules_par_pan: [] } } })
    api.resultat.mockResolvedValue({ data: { simule: false } })
    api.explications.mockResolvedValue({ data: { entrees: {} } })
    noeud = document.createElement('div')
    document.body.appendChild(noeud)
    render(
      <MemoryRouter>
        <ContexteCoque.Provider value={{ noeuds: { surCarte: noeud }, prendrePied: () => () => {} }}>
          <EtapePanneaux calepinageId={7} contexte={{ calepinage: { lead: 40 }, devis_agricole_requis: true }} />
        </ContexteCoque.Provider>
      </MemoryRouter>,
    )
    expect(await screen.findByText(/puissance de la pompe/)).toBeInTheDocument()
    expect(screen.queryByTestId('cal-panneaux-option-facture')).toBeNull()
    expect(screen.queryByText('Renseigner la facture du lead')).toBeNull()
  })
})
