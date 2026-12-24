import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import CinClientLie from './CinClientLie'
import crmApi from '../../../api/crmApi'

vi.mock('../../../api/crmApi', () => ({
  default: { getClient: vi.fn(), patchClient: vi.fn() },
}))
vi.mock('../../../ui/confirm', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, toast: { ...actual.toast, success: vi.fn(), error: vi.fn() } }
})
const droitsRefuses = vi.hoisted(() => new Set())
vi.mock('../../sav/useDroitMetier', () => ({ default: (code) => !droitsRefuses.has(code) }))

afterEach(() => { cleanup(); vi.clearAllMocks(); droitsRefuses.clear() })

const ouvrir = async () => {
  fireEvent.click(screen.getByTestId('lw-cin-ouvrir'))
  await screen.findByTestId('lw-cin-panneau')
}

describe('CinClientLie — le CIN du client depuis la fiche du lead', () => {
  it('ne lit la fiche client qu’au clic, puis montre le CIN déjà saisi', async () => {
    crmApi.getClient.mockResolvedValue({ data: { id: 7, type_client: 'particulier', cin: 'BK123456' } })
    render(<CinClientLie clientId={7} />)
    expect(crmApi.getClient).not.toHaveBeenCalled()
    await ouvrir()
    expect(crmApi.getClient).toHaveBeenCalledWith(7)
    expect(screen.getByLabelText('CIN du client')).toHaveValue('BK123456')
  })

  it('enregistre le CIN sur la fiche client liée (PATCH du seul champ cin)', async () => {
    crmApi.getClient.mockResolvedValue({ data: { id: 7, type_client: 'particulier', cin: null } })
    crmApi.patchClient.mockResolvedValue({ data: {} })
    render(<CinClientLie clientId={7} />)
    await ouvrir()
    fireEvent.change(screen.getByLabelText('CIN du client'), { target: { value: ' A654321 ' } })
    fireEvent.click(screen.getByTestId('lw-cin-enregistrer'))
    await waitFor(() => expect(crmApi.patchClient).toHaveBeenCalledWith(
      7, { cin: 'A654321' }, { suppressErrorToast: true }))
    await waitFor(() => expect(screen.queryByTestId('lw-cin-panneau')).toBeNull())
  })

  it('un format inhabituel avertit sans bloquer ; un refus du serveur reste sous le champ', async () => {
    crmApi.getClient.mockResolvedValue({ data: { id: 7, type_client: 'particulier', cin: '' } })
    crmApi.patchClient.mockRejectedValue({ response: { status: 400, data: { cin: ['Valeur refusée.'] } } })
    render(<CinClientLie clientId={7} />)
    await ouvrir()
    fireEvent.change(screen.getByLabelText('CIN du client'), { target: { value: '12' } })
    expect(screen.getByTestId('lw-cin-avertissement')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('lw-cin-enregistrer'))
    expect(await screen.findByTestId('lw-cin-erreur')).toHaveTextContent('Valeur refusée.')
    expect(screen.getByLabelText('CIN du client')).toHaveValue('12')
  })

  it('client société : pas de champ CIN', async () => {
    crmApi.getClient.mockResolvedValue({ data: { id: 7, type_client: 'entreprise', cin: null } })
    render(<CinClientLie clientId={7} />)
    fireEvent.click(screen.getByTestId('lw-cin-ouvrir'))
    expect(await screen.findByTestId('lw-cin-entreprise')).toBeInTheDocument()
    expect(screen.queryByLabelText('CIN du client')).toBeNull()
  })

  it('sans le droit de voir les coordonnées client, ou sans client lié : rien', () => {
    droitsRefuses.add('client_pii_voir')
    const { container, rerender } = render(<CinClientLie clientId={7} />)
    expect(container).toBeEmptyDOMElement()
    droitsRefuses.clear()
    rerender(<CinClientLie clientId={null} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('sans le droit de modifier le CRM : bouton désactivé', () => {
    render(<CinClientLie clientId={7} peutModifier={false} />)
    expect(screen.getByTestId('lw-cin-ouvrir')).toBeDisabled()
  })
})
