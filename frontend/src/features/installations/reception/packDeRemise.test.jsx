import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import { reponseContrat } from '../../../test/fixtures/contractSamples'
import installationsApi from '../../../api/installationsApi'
import documentsApi from '../../../api/documentsApi'
import ReceptionChantier from './ReceptionChantier'

/* D5 (rejeu du lot 4, B4, chantier 69) — le pack généré annonçait « 6 pièces manquent » (toutes les pièces absentes,
   facultatives comprises) pendant que la liste de la Réception en comptait 3 (les obligatoires). UN compte : celui de la
   liste, relue après le geste. */
vi.mock('../../../api/installationsApi', () => ({
  default: {
    getInstallation: vi.fn(), getRecette: vi.fn(), getRecettePompage: vi.fn(), getReservesChantier: vi.fn(),
    getPackRemise: vi.fn(), genererPackRemise: vi.fn(), getChantierArgent: vi.fn(), getChantierReception: vi.fn(),
  },
}))
vi.mock('../../../api/documentsApi', () => ({ default: { dossierContrats: vi.fn() } }))
vi.mock('../../../api/recordsApi', () => ({ default: {} }))
vi.mock('../offline/useFieldOutbox', () => ({ useFieldOutbox: () => ({ online: true, pending: 0, pendingPhotos: 0 }) }))

afterEach(cleanup)

const piece = (type, present, obligatoire) => ({ type, libelle: type, reference: null, present, obligatoire, detail: '' })
const FACULTATIVES = [piece('datasheets', false, false), piece('monitoring', false, false), piece('rapport_ci', false, false)]

const generer = async (avant, apres = avant) => {
  const { data } = reponseContrat('installations', 'chantier_pret_a_poser')
  installationsApi.getInstallation.mockResolvedValue({ data: { id: 69, reference: 'CHT-69', type_installation: 'residentiel', ...data } })
  installationsApi.getRecette.mockResolvedValue(reponseContrat('installations', 'recette_ci'))
  installationsApi.getReservesChantier.mockResolvedValue({ data: [] })
  installationsApi.getChantierArgent.mockResolvedValue(reponseContrat('installations', 'chantier_argent'))
  installationsApi.getChantierReception.mockRejectedValue({ response: { status: 403 } })
  documentsApi.dossierContrats.mockResolvedValue(reponseContrat('documents', 'dossier_contractuel'))
  installationsApi.getPackRemise.mockResolvedValue({ data: { persiste: false, pieces: avant } })
  installationsApi.genererPackRemise.mockImplementation(async () => {
    installationsApi.getPackRemise.mockResolvedValue({ data: { persiste: true, pieces: apres } })
    return { data: { persiste: true, pieces: apres } }
  })
  render(<MemoryRouter initialEntries={['/chantiers/reception?id=69']}><ConfirmProvider><ReceptionChantier /></ConfirmProvider></MemoryRouter>)
  fireEvent.click(await screen.findByText('Générer le pack de remise'))
  const dit = await screen.findByText(/^Pack de remise généré/)
  await waitFor(() => expect(screen.queryByText('Générer le pack de remise')).toBeNull())
  return dit.textContent
}
const etape = () => document.querySelector('[data-etape="documents"] small').textContent

describe('D5 — pack de remise généré : le compte de la liste, et lui seul', () => {
  it('trois obligatoires et trois facultatives absentes : trois manquent, comme dans la liste', async () => {
    const dit = await generer([piece('as_built', false, true), piece('commissioning', false, true), piece('dossier_8221', false, true), ...FACULTATIVES])
    expect(etape()).toContain('3 manquent')
    expect(dit).toBe('Pack de remise généré : 3 pièces obligatoires manquent encore, dans la liste ci-dessus. Les pièces facultatives ne sont pas comptées.')
  })

  it('le compte suit la liste relue après le geste', async () => {
    const dit = await generer([piece('as_built', false, true), piece('commissioning', false, true)],
      [piece('as_built', true, true), piece('commissioning', false, true)])
    expect(etape()).toContain('1 manque')
    expect(dit).toBe('Pack de remise généré : 1 pièce obligatoire manque encore, dans la liste ci-dessus.')
  })

  it("aucune obligatoire absente : le message ne parle d'aucun manque", async () => {
    const dit = await generer([piece('as_built', true, true), ...FACULTATIVES])
    expect(etape()).not.toContain('manque')
    expect(dit).toBe('Pack de remise généré : aucune pièce obligatoire ne manque. Les pièces facultatives ne sont pas comptées.')
  })

  it('pack sans pièce : aucun renvoi à une liste vide', async () => {
    installationsApi.genererPackRemise.mockReset()
    const { data } = reponseContrat('installations', 'chantier_pret_a_poser')
    installationsApi.getInstallation.mockResolvedValue({ data: { id: 69, type_installation: 'residentiel', ...data } })
    installationsApi.getPackRemise.mockResolvedValue({ data: { persiste: false, pieces: [] } })
    installationsApi.genererPackRemise.mockResolvedValue({ data: { persiste: true, pieces: [] } })
    render(<MemoryRouter initialEntries={['/chantiers/reception?id=69']}><ConfirmProvider><ReceptionChantier /></ConfirmProvider></MemoryRouter>)
    fireEvent.click(await screen.findByText('Générer le pack de remise'))
    expect((await screen.findByText(/^Pack de remise généré/)).textContent).toBe('Pack de remise généré.')
  })
})
