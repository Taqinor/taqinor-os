/* CIQ325 — le dialogue PDF annonce le VRAI document C&I.

   Commercial : 3 pages ; industriel : 4 pages (D-QJR5-12). En C&I, plus de
   pré-coche « Inclure l'étude » (elle envoyait le rendu au moteur legacy alors
   que le lien du client reçoit le premium), plus de case « Inclure l'étude » ni
   « Économies mensuelles » (aucun gabarit C&I ne la lit : l'étude est intégrée).
   Résidentiel et agricole inchangés.

   Run : npx vitest run src/pages/ventes/DevisListPdfCi.test.jsx
*/
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, within, cleanup, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { configureStore } from '@reduxjs/toolkit'

vi.mock('../../features/ventes/store/ventesSlice', async (orig) => (await import('../../test/fixtures/devisListMocks.js')).ventesSliceMock(await orig()))
vi.mock('../../api/ventesApi', async (orig) => (await import('../../test/fixtures/devisListMocks.js')).ventesApiPdfMock(await orig(), 1))
vi.mock('../../api/crmApi', async (orig) => (await import('../../test/fixtures/devisListMocks.js')).crmApiMock(await orig()))
vi.mock('../../api/uxviewsApi', async () => (await import('../../test/fixtures/devisListMocks.js')).uxviewsApiMock())

// Le dessin du PDF (worker pdf.js) n'existe pas en jsdom ; ici on vérifie ce qui est DEMANDÉ et ce qui est DIT.
vi.mock('../../features/ventes/PdfCanvas', () => ({ default: () => null }))

import DevisList from './DevisList'
import ventesApi from '../../api/ventesApi'
import { choisir } from './devisList.testHelpers.jsx'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'
import { libelleFormatComplet } from './devisList/devisListHelpers.js'

const LIGNES = [{ id: 3, designation: 'Onduleur réseau 100kW', quantite: '1', prix_unitaire: '240000' }]
const base = (id, mode, extra = {}) => ({
  id, reference: `DEV-CIQ325-${id}`, client_nom: 'Client', statut: 'brouillon',
  date_creation: '2026-10-05', total_ttc: 500000, nb_options: 1, version: 1,
  mode_installation: mode, lignes: LIGNES, ...extra,
})
// Un devis industriel DISPOSANT de données d'étude : c'est exactement le cas où
// l'ancienne pré-coche s'activait.
const INDUSTRIEL = base(1, 'industriel', { etude_params: { mode: 'industriel', tension: 'mt' } })
const COMMERCIAL = base(2, 'commercial', { etude_params: { mode: 'commercial' } })
const RESIDENTIEL = base(3, 'residentiel')

async function ouvrirDialogue(devis, entree = 'Voir le PDF') {
  const etat = { ventes: { devis: [devis], loading: false, error: null },
    auth: { role: 'admin', role_nom: 'Directeur', permissions: [] } }
  const store = configureStore({ reducer: { ventes: (s = etat.ventes) => s, auth: (s = etat.auth) => s } })
  const arbre = (
    <Provider store={store}>
      <MemoryRouter initialEntries={['/ventes/devis']}>
        <ThemeProvider><DevisList /></ThemeProvider>
      </MemoryRouter>
    </Provider>
  )
  render(arbre)
  const rangee = screen.getByText(devis.reference).closest('tr')
  await choisir(rangee, entree)
  return screen.findByRole('dialog')
}

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('Aperçu du PDF — le format du dialogue, et son nom', () => {
  const SANS_ONDULEUR = { lignes: [{ id: 9, designation: 'Structure acier', quantite: '1', prix_unitaire: '9000' }] }
  const UNE_PAGE = 'Devis une page (liste produits uniquement, sans graphiques)'
  it.each([
    ['résidentiel', RESIDENTIEL, 'full', 'Devis premium — options, analyse, garanties'],
    ['industriel', INDUSTRIEL, 'full', 'Document industriel (4 pages'],
    ['sans onduleur', { ...RESIDENTIEL, ...SANS_ONDULEUR }, 'onepage', UNE_PAGE],
    ['pompage (jamais d’onduleur)', { ...base(4, 'agricole'), ...SANS_ONDULEUR }, 'full', 'Document agricole complet'],
  ])('%s : même format demandé que celui présélectionné au dialogue', async (_nom, devis, format, nom) => {
    const dialogue = await ouvrirDialogue(devis)
    expect(within(dialogue).getAllByRole('radio').find((r) => r.getAttribute('aria-checked') === 'true').closest('label'))
      .toHaveTextContent(nom)
    cleanup()
    const proposition = vi.spyOn(ventesApi, 'getProposalPdf').mockResolvedValue({ data: new Blob(['%PDF']) })
    await ouvrirDialogue(devis, 'Aperçu du PDF')
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveTextContent(`${nom}`))
    await waitFor(() => expect(proposition).toHaveBeenCalled())
    expect(proposition.mock.calls[0].slice(0, 2)).toEqual([devis.id, { pdf_mode: format, include_etude: 0 }])
  })

  it('ligne légère de la liste : le devis complet est relu avant de choisir le format', async () => {
    vi.spyOn(ventesApi, 'getDevisById').mockResolvedValue({ data: { ...RESIDENTIEL, ...SANS_ONDULEUR } })
    const proposition = vi.spyOn(ventesApi, 'getProposalPdf').mockResolvedValue({ data: new Blob(['%PDF']) })
    await ouvrirDialogue({ ...RESIDENTIEL, lignes: undefined, detail_partiel: true }, 'Aperçu du PDF')
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveTextContent(UNE_PAGE))
    await waitFor(() => expect(proposition.mock.calls[0]?.[1].pdf_mode).toBe('onepage'))
  })
})

describe('CIQ325 — dialogue PDF d\'un devis C&I', () => {
  it('industriel : « 4 pages », et aucune case cochée qui change de moteur', async () => {
    const dialog = await ouvrirDialogue(INDUSTRIEL)
    expect(within(dialog).getByText(
      'Document industriel (4 pages — synthèse, équipements, rentabilité, conditions et signature)',
    )).toBeInTheDocument()
    expect(within(dialog).queryByText(/Devis premium — options/)).toBeNull()
    expect(within(dialog).queryByText(/Inclure l'étude/)).toBeNull()
    expect(within(dialog).queryByText(/Économies mensuelles/)).toBeNull()
    for (const case_ of within(dialog).queryAllByRole('checkbox')) {
      expect(case_).not.toBeChecked()
    }
  })

  it('commercial : « 3 pages », sans case étude ni économies mensuelles', async () => {
    const dialog = await ouvrirDialogue(COMMERCIAL)
    expect(within(dialog).getByText(
      'Document commercial (3 pages — votre installation, l\'investissement et son retour, conditions et signature)',
    )).toBeInTheDocument()
    expect(within(dialog).queryByText(/Inclure l'étude/)).toBeNull()
    expect(within(dialog).queryByText(/Économies mensuelles/)).toBeNull()
  })

  it('résidentiel : libellé premium sans nombre de pages (ACAL1222), case étude et économies mensuelles', async () => {
    const dialog = await ouvrirDialogue(RESIDENTIEL)
    expect(within(dialog).getByText(
      'Devis premium — options, analyse, garanties',
    )).toBeInTheDocument()
    expect(within(dialog).getByText(/Inclure l'étude/)).toBeInTheDocument()
    expect(within(dialog).getByText(/Économies mensuelles/)).toBeInTheDocument()
  })

  it('libellé du format complet : un libellé par marché', () => {
    expect(libelleFormatComplet({ targetIsAgricole: true, targetMode: 'agricole' }))
      .toMatch(/Document agricole complet \(3 pages/)
    expect(libelleFormatComplet({ targetIsAgricole: false, targetMode: 'industriel' })).toMatch(/4 pages/)
    expect(libelleFormatComplet({ targetIsAgricole: false, targetMode: 'commercial' })).toMatch(/3 pages/)
    // ACAL1222 (D-AMOT-8 = trois_ou_quatre) — le premium résidentiel rend 3 OU 4 pages
    // (rentabilité sur sa page au-delà de ≈ 9 lignes) : le libellé n'en promet aucun.
    expect(libelleFormatComplet({ targetIsAgricole: false, targetMode: 'residentiel' }))
      .toBe('Devis premium — options, analyse, garanties')
    expect(libelleFormatComplet({ targetIsAgricole: false, targetMode: 'residentiel' })).not.toMatch(/\d\s*pages?/)
  })
})
