import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ventesApi from '../../../api/ventesApi'
import { exempleContrat, reponseContrat } from '../../../test/fixtures/contractSamples'
import Conception3DPage from '../../../pages/ventes/Conception3DPage'
import { createAutoQuote } from '../../ventes/autoQuote'

/* L5F-207 — la fiche du lead n'a plus d'action de conception du toit (son absence
   du menu est gardée par `IdentityRail.test.jsx`, ACAL904). Les règles PV22 /
   QJR636 / ACAL1325 sont gardées ici sur les chemins vivants : la page
   « Conception 3D » (choix du devis à calepiner) et le devis automatique
   (`createAutoQuote`, le bouton de devis automatique de la fiche). */

vi.mock('../../../api/ventesApi', () => ({
  default: { getDevis: vi.fn(), creerDevisAuto: vi.fn() },
}))

const navigateMock = vi.fn()
vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, useNavigate: () => navigateMock }
})

beforeEach(() => { vi.clearAllMocks() })

const LEAD = { id: 88, nom: 'Alaoui', prenom: 'Youssef', stage: 'NEW', is_archived: false }

const ouvrirConception = (results) => {
  ventesApi.getDevis.mockResolvedValue({ data: { count: results.length, results } })
  render(<MemoryRouter><Conception3DPage /></MemoryRouter>)
}

const devisAuto = (lead) => createAutoQuote({ lead, discountStr: '0' })

describe('PV22 — résolution du devis à concevoir (chemins vivants)', () => {
  it('UN seul devis concevable : le serveur filtre, on l’ouvre, aucun devis créé', async () => {
    // QJR636 — le SERVEUR filtre (`?concevable=1`) : aucun tri de statut côté écran.
    ouvrirConception([{ id: 412, reference: 'DEV-2026-412', statut: 'brouillon' }])
    fireEvent.click(await screen.findByText('DEV-2026-412'))
    expect(ventesApi.getDevis).toHaveBeenCalledWith(expect.objectContaining({ concevable: 1 }))
    expect(navigateMock).toHaveBeenCalledWith('/ventes/devis/412/design')
    expect(ventesApi.creerDevisAuto).not.toHaveBeenCalled()
  })

  it('PLUSIEURS devis : le commercial départage, aucun devis n’est deviné', async () => {
    ouvrirConception([
      {
        id: 412, reference: 'DEV-2026-412', statut: 'brouillon',
        etude_params: { puissance_kwc: 17.04 }, date_creation: '2026-08-01T10:00:00Z',
      },
      {
        id: 413, reference: 'DEV-2026-413', statut: 'envoye',
        etude_params: { puissance_kwc: 9.9 }, date_creation: '2026-08-02T10:00:00Z',
      },
    ])
    const liste = await screen.findByTestId('pv22-choix-devis')
    expect(liste).toHaveTextContent('DEV-2026-412')
    expect(liste).toHaveTextContent('17,04 kWc')
    expect(liste).toHaveTextContent('DEV-2026-413')
    // Rien n'est ouvert tant que le choix n'est pas fait.
    expect(navigateMock).not.toHaveBeenCalled()

    fireEvent.click(screen.getByText('DEV-2026-413'))
    expect(navigateMock).toHaveBeenCalledWith('/ventes/devis/413/design')
  })

  it('AUCUN devis : jamais un écran vide, et le devis automatique en fait dimensionner un au serveur', async () => {
    ouvrirConception([])
    expect(await screen.findByText('Aucun devis à calepiner')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Créer un devis' })).toBeInTheDocument()

    // COP2-W3 — la réponse vient de l'échantillon de contrat, jamais d'un littéral tapé ici.
    ventesApi.creerDevisAuto.mockResolvedValue(reponseContrat('ventes', 'assistant_devis_cree'))
    await expect(devisAuto(LEAD)).resolves.toBe(exempleContrat('ventes', 'assistant_devis_cree').id)
    expect(ventesApi.creerDevisAuto).toHaveBeenCalledWith(
      expect.objectContaining({ lead: 88 }), { suppressErrorToast: true })
  })

  it('409 : le message SERVEUR est rendu tel quel à l’écran appelant', async () => {
    const detail = "Renseignez la facture d'hiver du lead pour dimensionner le devis."
    ventesApi.creerDevisAuto.mockRejectedValue({ response: { status: 409, data: { detail } } })
    await expect(devisAuto(LEAD)).rejects.toEqual({ detail })
    expect(navigateMock).not.toHaveBeenCalled()
  })

  it('ACAL1325 — création trop lente : jamais le toast global, « Le devis a peut-être été créé »', async () => {
    ventesApi.creerDevisAuto.mockRejectedValue({ code: 'ECONNABORTED', message: 'timeout of 120000ms exceeded' })
    await expect(devisAuto({ ...LEAD, type_installation: 'commercial' })).rejects.toMatchObject({
      detail: expect.stringContaining('Le devis a peut-être été créé'), delaiDepasse: true,
    })
    expect(ventesApi.creerDevisAuto.mock.calls[0][1]).toEqual({ suppressErrorToast: true })
  })
})
