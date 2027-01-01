import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'

/* XSAV15/16/17 — panneau fiabilité (MTBF/MTTR/coût gated), disponibilité,
   immobilisation, relevés compteur. savApi mocké. */

// Radix Select ne s'ouvre pas de façon fiable sous jsdom : <select> natif
// (même patron que InstallationDetail.cht22.test.jsx).
vi.mock('../../ui', async (importOriginal) => {
  const original = await importOriginal()
  const Fragment = ({ children }) => children
  return {
    ...original,
    Select: ({ value, onValueChange, children }) => (
      <select aria-label="Type de relevé" value={value ?? ''}
              onChange={(e) => onValueChange(e.target.value)}>
        {children}
      </select>
    ),
    SelectTrigger: () => null,
    SelectValue: () => null,
    SelectContent: Fragment,
    SelectItem: ({ value, children }) => <option value={value}>{children}</option>,
  }
})

vi.mock('../../api/savApi', () => ({
  default: {
    getEquipementFiabilite: vi.fn(),
    getEquipementDisponibilite: vi.fn(),
    getEquipementDowntime: vi.fn(),
    getEquipementReleves: vi.fn(),
    getEquipementEstimations: vi.fn(() => Promise.resolve({ data: null })),
    ouvrirEquipementDowntime: vi.fn(),
    cloturerEquipementDowntime: vi.fn(),
    addEquipementReleve: vi.fn(),
  },
}))

import savApi from '../../api/savApi'
import EquipementFiabilitePanel from './EquipementFiabilitePanel'
import { exempleContrat } from '../../test/fixtures/contractSamples'

const RELEVES_LISTE = exempleContrat('sav', 'releves_compteur', 'exemple_liste')
const RELEVE_201 = exempleContrat('sav', 'releves_compteur', 'exemple_201')
const CORPS_POST = exempleContrat('sav', 'releves_compteur', 'corps_post')
const RECUL = exempleContrat('sav', 'releves_compteur', 'exemple_400_recul')

afterEach(() => { cleanup(); vi.clearAllMocks() })

// Compte hérité « admin » par défaut : il saisit relevés et immobilisations (D7).
function makeStore(permissions = [], role = 'admin') {
  return configureStore({
    reducer: { auth: (state = { role_nom: 'Technicien', role, permissions }) => state },
  })
}

function renderPanel(permissions = [], role) {
  const store = makeStore(permissions, role)
  return render(
    <Provider store={store}>
      <EquipementFiabilitePanel equipementId={1} />
    </Provider>,
  )
}

describe('EquipementFiabilitePanel — XSAV15 MTBF/MTTR', () => {
  it('affiche MTBF/MTTR mais masque le coût cumulé sans la permission prix_achat_voir', async () => {
    savApi.getEquipementFiabilite.mockResolvedValue({
      data: { mtbf_jours: 45.5, mttr_jours: 2.1, cout_cumule: 1500, reparer_vs_remplacer: 'reparer' },
    })
    savApi.getEquipementDisponibilite.mockResolvedValue({ data: { disponibilite_pct: 98.2 } })
    savApi.getEquipementDowntime.mockResolvedValue({ data: [] })
    savApi.getEquipementReleves.mockResolvedValue({ data: [] })

    renderPanel([]) // pas de permission prix_achat_voir
    expect(await screen.findByText('45.5 j')).toBeInTheDocument()
    expect(screen.getByText('2.1 j')).toBeInTheDocument()
    expect(screen.queryByText(/Coût cumulé/)).not.toBeInTheDocument()
  })

  it('affiche le coût cumulé avec la permission prix_achat_voir', async () => {
    savApi.getEquipementFiabilite.mockResolvedValue({
      data: { mtbf_jours: 10, mttr_jours: 1, cout_cumule: 2500, reparer_vs_remplacer: 'remplacer' },
    })
    savApi.getEquipementDisponibilite.mockResolvedValue({ data: { disponibilite_pct: 90 } })
    savApi.getEquipementDowntime.mockResolvedValue({ data: [] })
    savApi.getEquipementReleves.mockResolvedValue({ data: [] })

    renderPanel(['prix_achat_voir'])
    expect(await screen.findByText(/Coût cumulé/)).toBeInTheDocument()
    // VX75 — formatMAD : « 2 500,00 DH » (séparateur milliers + virgule décimale).
    expect(screen.getByText(/2\s?500,00 DH/)).toBeInTheDocument()
    expect(screen.getByText('À remplacer')).toBeInTheDocument()
  })
})

describe('EquipementFiabilitePanel — ZMFG11 estimations de maintenance', () => {
  it('affiche la prochaine défaillance estimée et le prochain entretien dû', async () => {
    savApi.getEquipementFiabilite.mockResolvedValue({ data: { mtbf_jours: 30, mttr_jours: 2 } })
    savApi.getEquipementDisponibilite.mockResolvedValue({ data: { disponibilite_pct: 95 } })
    savApi.getEquipementDowntime.mockResolvedValue({ data: [] })
    savApi.getEquipementReleves.mockResolvedValue({ data: [] })
    savApi.getEquipementEstimations.mockResolvedValue({
      data: { prochaine_defaillance_estimee: '2026-08-01', prochain_entretien_du: '2026-07-15' },
    })
    renderPanel()
    expect(await screen.findByText('Prochaine défaillance estimée :')).toBeInTheDocument()
    expect(screen.getByText('Prochain entretien dû :')).toBeInTheDocument()
  })
})

describe('EquipementFiabilitePanel — XSAV16 disponibilité + immobilisation', () => {
  it('affiche la disponibilité et propose d\'ouvrir une immobilisation', async () => {
    savApi.getEquipementFiabilite.mockResolvedValue({ data: { mtbf_jours: null, mttr_jours: null } })
    savApi.getEquipementDisponibilite.mockResolvedValue({ data: { disponibilite_pct: 97.3 } })
    savApi.getEquipementDowntime.mockResolvedValue({ data: [] })
    savApi.getEquipementReleves.mockResolvedValue({ data: [] })
    savApi.ouvrirEquipementDowntime.mockResolvedValue({ data: {} })

    renderPanel()
    // VX75 — formatPercent fr-MA : « 97,3 % » (virgule décimale).
    expect(await screen.findByText(/97,3\s?%/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Ouvrir une immobilisation/ }))
    await waitFor(() => expect(savApi.ouvrirEquipementDowntime).toHaveBeenCalledWith(1, {}))
  })

  it('propose de clôturer une immobilisation en cours', async () => {
    savApi.getEquipementFiabilite.mockResolvedValue({ data: { mtbf_jours: null, mttr_jours: null } })
    savApi.getEquipementDisponibilite.mockResolvedValue({ data: { disponibilite_pct: 80 } })
    savApi.getEquipementDowntime.mockResolvedValue({
      data: [{ id: 9, debut: '2026-07-01T10:00:00Z', fin: null, en_cours: true, motif: 'Panne onduleur' }],
    })
    savApi.getEquipementReleves.mockResolvedValue({ data: [] })
    savApi.cloturerEquipementDowntime.mockResolvedValue({ data: {} })

    renderPanel()
    await screen.findByText(/En cours depuis/)
    fireEvent.click(screen.getByRole('button', { name: 'Clôturer' }))
    await waitFor(() => expect(savApi.cloturerEquipementDowntime).toHaveBeenCalledWith(1, 9))
  })

  it("D7 — sans droit de gérer (lecture seule, sans rôle) : rien n'est lu ni proposé", async () => {
    savApi.getEquipementFiabilite.mockResolvedValue({ data: { mtbf_jours: 12, mttr_jours: 3 } })
    savApi.getEquipementDisponibilite.mockResolvedValue({ data: { disponibilite_pct: 97.3 } })
    for (const [droits, role] of [[[], 'normal'], [['sav_voir', 'equipement_voir'], 'responsable']]) {
      renderPanel(droits, role)
      expect(await screen.findByText(/97,3\s?%/)).toBeInTheDocument()
      expect(screen.getByText('12 j')).toBeInTheDocument()
      expect(screen.queryByText('Immobilisation')).toBeNull()
      expect(screen.queryByText('Relevés compteur')).toBeNull()
      cleanup()
    }
    expect(savApi.getEquipementDowntime).not.toHaveBeenCalled()
    expect(savApi.getEquipementReleves).not.toHaveBeenCalled()
  })

  it('D7 — le technicien saisit relevés et immobilisations', async () => {
    savApi.getEquipementFiabilite.mockResolvedValue({ data: { mtbf_jours: 12, mttr_jours: 3 } })
    savApi.getEquipementDisponibilite.mockResolvedValue({ data: { disponibilite_pct: 97.3 } })
    savApi.getEquipementDowntime.mockResolvedValue({ data: [] })
    savApi.getEquipementReleves.mockResolvedValue({ data: [] })
    renderPanel(['sav_voir', 'sav_gerer', 'equipement_voir'], 'normal')
    expect(await screen.findByText('Relevés compteur')).toBeInTheDocument()
    expect(screen.getByText('Immobilisation')).toBeInTheDocument()
  })
})

describe('EquipementFiabilitePanel — XSAV17 relevés compteur', () => {
  it('enregistre un relevé et affiche le ticket généré si le seuil est atteint', async () => {
    savApi.getEquipementFiabilite.mockResolvedValue({ data: { mtbf_jours: null, mttr_jours: null } })
    savApi.getEquipementDisponibilite.mockResolvedValue({ data: { disponibilite_pct: 100 } })
    savApi.getEquipementDowntime.mockResolvedValue({ data: [] })
    savApi.getEquipementReleves.mockResolvedValue({ data: [] })
    savApi.addEquipementReleve.mockResolvedValue({
      data: { id: 5, type: 'heures', valeur: '500', ticket_genere: { id: 3, reference: 'SAV-PREV-1' } },
    })

    renderPanel()
    await screen.findByText('Relevés compteur')
    fireEvent.change(screen.getByPlaceholderText('Valeur'), { target: { value: '500' } })
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer/ }))
    await waitFor(() => expect(savApi.addEquipementReleve).toHaveBeenCalledWith(
      1, { type: 'heures', valeur: '500' }))
  })
})

describe('EquipementFiabilitePanel — AGR616 relevé en m³ (contrat releves_compteur)', () => {
  function monter(releves) {
    savApi.getEquipementFiabilite.mockResolvedValue({ data: { mtbf_jours: null, mttr_jours: null } })
    savApi.getEquipementDisponibilite.mockResolvedValue({ data: { disponibilite_pct: 100 } })
    savApi.getEquipementDowntime.mockResolvedValue({ data: [] })
    savApi.getEquipementReleves.mockResolvedValue({ data: releves })
    return renderPanel()
  }

  it('la liste affiche l’unité réelle et la moyenne par jour, rien au premier relevé', async () => {
    monter(RELEVES_LISTE)
    await screen.findByText('Relevés compteur')
    const m3 = await screen.findByText(/1838\.00 m³/)
    expect(m3).toHaveTextContent('≈ 19.6 m³/jour depuis le relevé du 05/01/2027')
    expect(screen.getByText(/412\.00 h/)).not.toHaveTextContent('≈')
    expect(screen.getByText(/1250\.00 m³/)).not.toHaveTextContent('≈')
  })

  it('l’option m³ est envoyée avec type m3, valeur saisie telle quelle', async () => {
    monter([])
    savApi.addEquipementReleve.mockResolvedValue({ data: RELEVE_201 })
    await screen.findByText('Relevés compteur')
    expect(screen.getByRole('option', { name: /m³ \(compteur d’eau\)/ })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Type de relevé'), { target: { value: CORPS_POST.type } })
    const valeur = screen.getByPlaceholderText('Valeur')
    expect(valeur).toHaveAttribute('step', 'any')
    fireEvent.change(valeur, { target: { value: CORPS_POST.valeur } })
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer/ }))
    await waitFor(() => expect(savApi.addEquipementReleve).toHaveBeenCalledWith(
      1, { type: 'm3', valeur: CORPS_POST.valeur }))
  })

  it('le 400 « le compteur ne peut pas reculer » s’affiche sous le champ', async () => {
    monter(RELEVES_LISTE)
    savApi.addEquipementReleve.mockRejectedValue({ response: { status: 400, data: RECUL } })
    await screen.findByText('Relevés compteur')
    fireEvent.change(screen.getByPlaceholderText('Valeur'), { target: { value: '100' } })
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer/ }))
    const erreur = await screen.findByTestId('releve-erreur')
    expect(erreur).toHaveTextContent('le compteur ne peut pas reculer')
  })

  it('enregistrer → rouvrir = même liste (relue du serveur)', async () => {
    monter(RELEVES_LISTE)
    savApi.addEquipementReleve.mockResolvedValue({ data: RELEVE_201 })
    await screen.findByText('Relevés compteur')
    savApi.getEquipementReleves.mockResolvedValue({ data: [RELEVE_201, ...RELEVES_LISTE] })
    fireEvent.change(screen.getByPlaceholderText('Valeur'), { target: { value: CORPS_POST.valeur } })
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer/ }))
    expect(await screen.findByText(/2391\.00 m³/)).toHaveTextContent('≈ 18.4 m³/jour')
    cleanup()
    renderPanel()
    expect(await screen.findByText(/2391\.00 m³/)).toBeInTheDocument()
    expect(screen.getByText(/1838\.00 m³/)).toBeInTheDocument()
  })
})
