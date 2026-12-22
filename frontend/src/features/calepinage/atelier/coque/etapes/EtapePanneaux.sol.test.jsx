/* Nouveau fichier car : EtapePanneaux.test.jsx dépasse 2 000 lignes (mur) ; ces tests du lot 73 (sol-guide-2) portent sur la
   carte « Couvrir la facture » d'un calepinage AU SOL (champ posé, aucun toit) : elle n'a rien à y recommander. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'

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

const SOL = { kind: 'sol', id: 'sol-1', engine: { modules: 408 }, moduleWc: 715 }
function Sonde() {
  return <span data-testid="sonde-url" hidden>{useLocation().search}</span>
}

function rendre(layout) {
  const surCarte = document.createElement('div')
  document.body.appendChild(surCarte)
  return render(
    <MemoryRouter>
      <ContexteCoque.Provider value={{ noeuds: { surCarte }, prendrePied: () => () => {} }}>
        <EtapePanneaux calepinageId={7} builderApi={{ serializeLayout: () => layout }} />
        <Sonde />
      </ContexteCoque.Provider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  const c = calepinageApi.calepinages
  c.designContext.mockResolvedValue({ data: { calepinage: { lead: 42 }, consommation_lead: { facture_mensuelle_mad: 900, motif: '' } } })
  c.cibleFactures.mockResolvedValue({ data: { cible_factures: { panneaux: 5, kwc: 3.58, module_wc: 715 } } })
  c.modulesDisponibles.mockResolvedValue({ data: { modules: [] } })
  c.entreeElectrique.mockResolvedValue({ data: { materiel: { module: null, modules_par_pan: [] } } })
  c.resultat.mockResolvedValue({ data: { simule: false } })
  c.explications.mockResolvedValue({ data: { entrees: [] } })
  c.couverture.mockResolvedValue({ data: null })
})
afterEach(() => { cleanup(); document.body.innerHTML = ''; oublierLecturesServies(); vi.clearAllMocks() })

describe('Lot 73 (sol-guide-2) — étape Panneaux d’un champ au sol', () => {
  it('pas de « Couvrir la facture » : la phrase du champ et le bouton vers l’onglet « Terrain »', async () => {
    rendre({ zones: [], poseSurfaces: [SOL] })
    const note = await screen.findByTestId('cal-panneaux-champ-sol')
    expect(note).toHaveTextContent('Champ au sol : 408 panneaux posés par l’onglet « Terrain ».')
    expect(screen.queryByTestId('cal-panneaux-option-facture')).toBeNull()
    expect(screen.queryByText('Couvrir la facture')).toBeNull()
    fireEvent.click(screen.getByTestId('cal-panneaux-champ-sol-ouvrir'))
    expect(screen.getByTestId('sonde-url')).toHaveTextContent('onglet=terrain')
  })
  it('un toit tracé en plus du champ : la carte « Couvrir la facture » reste', async () => {
    rendre({ zones: [{ id: 'z1', vertices: [[0, 0], [10, 0], [10, 6]], geometry: { count: 5, kwc: 3.58 } }], poseSurfaces: [SOL] })
    expect(await screen.findByTestId('cal-panneaux-option-facture')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-panneaux-champ-sol')).toBeNull()
  })
})
