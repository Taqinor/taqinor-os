// Nouveau fichier car : ReceptionChantier.test.jsx a son budget de lignes à zéro
import { it, expect, vi, beforeAll } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import { polyfillResizeObserver } from '../../../test/selectNatif'
import { reponseContrat } from '../../../test/fixtures/contractSamples'
import installationsApi from '../../../api/installationsApi'
import ReceptionChantier from './ReceptionChantier'
import { preparer } from './aidesDeTest'

/* D-CHL5-97 — la pièce loi 82-21 ne compte qu'à partir de « Déposé » : l'écran dit quoi faire. */
vi.mock('../../../api/installationsApi', () => ({
  default: {
    getInstallation: vi.fn(), getRecette: vi.fn(), getReservesChantier: vi.fn(),
    getPackRemise: vi.fn(), getChantierArgent: vi.fn(), getChantierReception: vi.fn(),
  },
}))
vi.mock('../../../api/documentsApi', () => ({ default: { dossierContrats: vi.fn() } }))
vi.mock('../../../api/recordsApi', () => ({ default: { uploadAttachment: vi.fn() } }))
vi.mock('../offline/useFieldOutbox', () => ({ useFieldOutbox: () => ({ online: true, pending: 0, pendingPhotos: 0 }) }))

beforeAll(polyfillResizeObserver)

it('dossier en constitution avec sa référence : la ligne manque et dit « dossier à déposer »', async () => {
  preparer()
  const reception = reponseContrat('installations', 'chantier_reception', 'exemple_avant_signature').data
  installationsApi.getChantierReception.mockResolvedValue({
    data: { ...reception, pieces_a_fournir: { ...reception.pieces_a_fournir, dossier_8221: 12 } } })
  installationsApi.getPackRemise.mockResolvedValue({ data: { complet: false, persiste: false, pieces: [
    { type: 'dossier_8221', libelle: 'Dossier réglementaire loi 82-21', reference: 'REF-2026-1', present: false, obligatoire: true, detail: 'dossier à déposer' },
  ] } })
  render(<MemoryRouter initialEntries={['/chantiers/reception?id=101']}><ConfirmProvider><ReceptionChantier /></ConfirmProvider></MemoryRouter>)
  const ligne = (await screen.findByText('dossier à déposer')).closest('li')
  expect(ligne).toHaveTextContent('manque')
  expect(ligne).not.toHaveTextContent('REF-2026-1')
  expect(screen.getByRole('link', { name: 'Ouvrir le dossier réglementaire loi 82-21' })).toBeInTheDocument()
})
