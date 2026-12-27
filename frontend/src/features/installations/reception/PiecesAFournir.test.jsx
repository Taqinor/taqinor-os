import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import { polyfillResizeObserver } from '../../../test/selectNatif'
import { reponseContrat } from '../../../test/fixtures/contractSamples'
import api from '../../../api/axios'
import installationsApi from '../../../api/installationsApi'
import ReceptionChantier from './ReceptionChantier'
import { preparer } from './aidesDeTest'

/* La pièce qui manque au dossier se fournit là où l'écran la nomme : dépôt du dossier as-built, lien vers le
   dossier 82-21. Les droits sont ceux SERVIS par la réception (`pieces_a_fournir`). */
vi.mock('../../../api/installationsApi', async (importer) => {
  const vrai = (await importer()).default
  return { default: {
    getInstallation: vi.fn(), getRecette: vi.fn(), getRecettePompage: vi.fn(), getReservesChantier: vi.fn(),
    getPackRemise: vi.fn(), getChantierArgent: vi.fn(), getChantierReception: vi.fn(),
    deposerAsBuilt: vi.fn(), vraiDepot: vrai.deposerAsBuilt,
  } }
})
vi.mock('../../../api/documentsApi', () => ({ default: { dossierContrats: vi.fn() } }))
vi.mock('../../../api/recordsApi', () => ({ default: { uploadAttachment: vi.fn() } }))
vi.mock('../offline/useFieldOutbox', () => ({ useFieldOutbox: () => ({ online: true, pending: 0, pendingPhotos: 0 }) }))

const depot = reponseContrat('installations', 'chantier_dossier_as_built').data
const reception = reponseContrat('installations', 'chantier_reception', 'exemple_avant_signature').data
const PIECE = { ...depot.piece, reference: null, present: false }
const LOI = { type: 'dossier_8221', libelle: 'Dossier réglementaire loi 82-21', reference: 'À déposer', present: false, obligatoire: true }
const BOUTON = 'Déposer le dossier as-built'

const servir = (droits = {}, pieces = [PIECE, LOI]) => {
  installationsApi.getChantierReception.mockResolvedValue({
    data: { ...reception, pieces_a_fournir: { ...reception.pieces_a_fournir, ...droits } } })
  installationsApi.getPackRemise.mockResolvedValue({ data: { complet: false, persiste: false, pieces } })
}
const monter = () => render(
  <MemoryRouter initialEntries={['/chantiers/reception?id=101']}><ConfirmProvider><ReceptionChantier /></ConfirmProvider></MemoryRouter>)
const choisir = (fichier) => fireEvent.change(screen.getByLabelText('Fichier du dossier as-built'), { target: { files: [fichier] } })

beforeAll(polyfillResizeObserver)
beforeEach(() => { vi.clearAllMocks(); preparer() })
afterEach(cleanup)

describe('Réception — fournir la pièce qui manque', () => {
  it('dépose le fichier avec son type, dit la phrase du serveur et relit la liste', async () => {
    servir()
    installationsApi.deposerAsBuilt.mockResolvedValue({ data: depot })
    monter()
    expect(await screen.findByRole('button', { name: BOUTON })).toBeEnabled()
    fireEvent.change(screen.getByLabelText('Type de document as-built'), { target: { value: 'plan_chaines' } })
    servir({}, [depot.piece, LOI])
    const lectures = installationsApi.getPackRemise.mock.calls.length
    const fichier = new File(['%PDF-1.4'], 'schema.pdf', { type: 'application/pdf' })
    choisir(fichier)
    expect(await screen.findByText(depot.detail)).toBeInTheDocument()
    expect(installationsApi.deposerAsBuilt).toHaveBeenCalledWith(101, 'plan_chaines', fichier)
    await waitFor(() => expect(screen.queryByRole('button', { name: BOUTON })).toBeNull())
    expect(installationsApi.getPackRemise.mock.calls.length).toBeGreaterThan(lectures)
  })

  it('un refus du serveur se lit, le bouton reste', async () => {
    servir()
    const detail = 'Fichier trop volumineux (max 10 Mo).'
    installationsApi.deposerAsBuilt.mockRejectedValue({ response: { status: 400, data: { detail } } })
    monter()
    await screen.findByRole('button', { name: BOUTON })
    choisir(new File(['x'], 'schema.png', { type: 'image/png' }))
    expect(await screen.findByText(detail)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: BOUTON })).toBeEnabled()
  })

  it('sans le droit servi, ni bouton ni lien ; la condition du site professionnel se dit', async () => {
    servir({ peut_deposer_as_built: false, peut_completer_8221: false })
    monter()
    await screen.findByText("Schéma de l'installation")
    expect(screen.queryByRole('button', { name: BOUTON })).toBeNull()
    expect(screen.queryByRole('link', { name: /82-21/ })).toBeNull()
    cleanup()
    const condition_as_built = 'Site professionnel : le document compte après la pose.'
    servir({ condition_as_built })
    monter()
    expect(await screen.findByText(condition_as_built)).toBeInTheDocument()
  })

  it.each([
    [12, 'Ouvrir le dossier réglementaire loi 82-21', '/ventes/dossiers-reglementaires?dossier=12'],
    [null, 'Renseigner le dossier loi 82-21 sur la fiche du chantier', '/chantiers?id=101&onglet=apercu'],
  ])('82-21 manquant, dossier lié %s : le lien mène là où il se remplit', async (dossier_8221, nom, href) => {
    servir({ dossier_8221 })
    monter()
    expect(await screen.findByRole('link', { name: nom })).toHaveAttribute('href', href)
    cleanup()
    servir({ dossier_8221 }, [PIECE, { ...LOI, present: true }])
    monter()
    await screen.findByRole('button', { name: BOUTON })
    expect(screen.queryByRole('link', { name: nom })).toBeNull()
  })

  it('le corps envoyé est celui du contrat', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: depot })
    const fichier = new File(['x'], 'schema.png', { type: 'image/png' })
    await installationsApi.vraiDepot(101, 'schema_unifilaire', fichier)
    const [url, corps] = post.mock.calls[0]
    expect(url).toBe('/installations/chantiers/101/dossier-as-built/')
    expect([...corps.keys()]).toEqual(['type_doc', 'file'])
    expect(corps.get('type_doc')).toBe('schema_unifilaire')
    post.mockRestore()
  })
})
