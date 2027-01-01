// Nouveau fichier car : ManqueDevis est un composant neuf ; ses cas le comparent à la liste de l'onglet Devis et à
// BlocEnergie.
// L5F-227 — « Il manque pour finir le devis : … » : la MÊME liste que l'onglet Devis.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { leadState } from '../../../test/devisTabHarness'
import { manquantsDevis, chipsAComplete } from './missingFields'
import ManqueDevis from './ManqueDevis'
import BlocEnergie from './BlocEnergie'
import DevisTab from './DevisTab'

vi.mock('../../../api/ventesApi', async () => ({
  default: {
    getOffresTaillesDevis: () => Promise.resolve({ data: { editable: false } }),
    getConceptionLead: () => Promise.reject(new Error('conception_absente')),
  },
}))
vi.mock('../../../api/crmApi', () => ({
  default: { getLeadSalleVenteAnalytics: () => Promise.resolve({ data: null }) },
}))

afterEach(() => { cleanup(); vi.clearAllMocks() })

const EXEMPLES = ['exemple', 'exemple_agricole']
const etat = (cle, extra = {}) => leadState({
  devis_auto: exempleContrat('crm', 'devis_auto_pret', cle).devis_auto, ...extra,
})
const liens = () => within(screen.getByTestId('lw-manque-devis')).getAllByRole('button')

describe('L5F-227 — une seule liste', () => {
  it.each(EXEMPLES)('%s : l’onglet Devis et la ligne disent la même liste', (cle) => {
    const state = etat(cle, cle === 'exemple_agricole' ? { type_installation: 'agricole' } : {})
    const wa = { selected: [], langue: 'fr', preview: null }
    const onglet = render(<MemoryRouter><DevisTab state={state} wa={wa} /></MemoryRouter>)
    const deLOnglet = [...onglet.container.querySelector('.lw-context-missing-list').querySelectorAll('button')]
      .map((b) => b.textContent)
    cleanup()
    render(<ManqueDevis state={state} />)
    expect(deLOnglet.length).toBeGreaterThan(0)
    expect(liens().map((b) => b.textContent)).toEqual(deLOnglet)
    expect(manquantsDevis(state).map((m) => m.label)).toEqual(deLOnglet)
    expect(chipsAComplete(state).filter((c) => c.id.startsWith('devis:')).map((c) => c.label)).toEqual(deLOnglet)
  })

  it('tout y est : la ligne disparaît', () => {
    const state = leadState({ devis_auto: { pret: true, manquants: [], manquants_detail: [] } })
    render(<ManqueDevis state={state} />)
    expect(screen.queryByTestId('lw-manque-devis')).toBeNull()
    expect(manquantsDevis(leadState({ devis_auto: undefined }))).toEqual([])
  })

  it('1 clic met le curseur dans le champ, même fermé, et l’ouvre', async () => {
    const state = leadState({
      devis_auto: {
        pret: false,
        manquants_detail: [{ champ: 'facture_ete', label: 'facture d’été' }, { champ: 'raccordement', label: 'raccordement' }],
      },
    })
    Element.prototype.scrollIntoView = () => {}
    render(<BlocEnergie state={state} setField={() => {}} errors={{}} />)
    const ligne = screen.getByTestId('lw-manque-devis')
    expect(ligne).toHaveTextContent('Il manque pour finir le devis : facture d’été, raccordement')
    // Juste au-dessus de la grille, dans la carte.
    expect(ligne.nextElementSibling.className).toContain('lw-energie__grille')
    fireEvent.click(liens()[1])
    await waitFor(() => expect(document.activeElement.id).toBe('lf-raccordement'))
    expect(screen.getByTestId('energie-ch-raccordement').className).toContain('--ouvert')
    fireEvent.click(liens()[0])
    await waitFor(() => expect(document.activeElement.id).toBe('lf-facture-ete'))
  })
})
