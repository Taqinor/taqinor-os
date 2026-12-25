import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn() } }))
vi.mock('../../api/reportingApi', () => ({ default: { getArchiveChantier: vi.fn(), getArchiveClient: vi.fn() } }))
vi.mock('../../features/ventes/PdfCanvas', () => ({ default: () => <p>rendu</p> }))

import api from '../../api/axios'
import reportingApi from '../../api/reportingApi'
import DocumentsArchive from './DocumentsArchive'

const URL_PV = '/api/django/documents/chantiers/73/pv-reception/'
const documents = [
  { type: 'devis', type_label: 'Devis', reference: 'DEV-1', date: '2026-12-01', has_pdf: true, pdf_permis: false, download_url: null },
  { type: 'bon_commande', type_label: 'Bon de commande', reference: 'BC-1', date: '2026-12-02', has_pdf: false, pdf_permis: false, download_url: null },
  { type: 'pv_reception', type_label: 'PV de réception', reference: 'CH-1', date: '2026-12-03', has_pdf: true, pdf_permis: true, download_url: URL_PV },
]
const servir = (extra) => reportingApi.getArchiveChantier.mockResolvedValue({ data: { count: 3, documents, ...extra } })
const ligne = (reference) => screen.getByText(reference).closest('tr')

describe('DocumentsArchive : seuls les gestes que le serveur accepte (D4)', () => {
  beforeEach(() => vi.clearAllMocks())
  afterEach(cleanup)

  it("n'offre pas l'aperçu refusé, ni l'export refusé", async () => {
    servir({ export_permis: false })
    render(<DocumentsArchive kind="chantier" id={73} />)
    await screen.findByText('DEV-1')
    expect(within(ligne('DEV-1')).queryByRole('button')).toBeNull()
    expect(ligne('DEV-1').textContent).toMatch(/Non ouvert à votre profil/)
    expect(ligne('BC-1').textContent).toMatch(/Pas de PDF/)
    expect(screen.queryByRole('button', { name: /Tout exporter/ })).toBeNull()
  })

  it('ouvre la pièce permise et garde Télécharger', async () => {
    servir({ export_permis: true })
    api.get.mockResolvedValue({ data: new Blob(['x']) })
    render(<DocumentsArchive kind="chantier" id={73} />)
    await screen.findByText('CH-1')
    expect(screen.getByRole('button', { name: /Tout exporter/ })).toBeTruthy()
    fireEvent.click(within(ligne('CH-1')).getByRole('button', { name: /Aperçu/ }))
    await waitFor(() => expect(api.get).toHaveBeenCalledWith(URL_PV, expect.objectContaining({ responseType: 'blob' })))
    expect(await screen.findByRole('button', { name: /Télécharger/ })).toBeTruthy()
  })
})
