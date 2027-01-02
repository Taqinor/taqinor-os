import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// U14 — la GED n'est plus en lecture seule : on couvre les NOUVEAUX chemins
// d'écriture (créer une armoire / un dossier, renommer, déplacer, téléverser un
// document) + l'état vide qui guide le premier usage. Le module API est mocké :
// on vérifie que l'UI appelle les bons endpoints avec les bons corps.
vi.mock('../../api/gedApi', () => ({
  default: {
    getCabinets: vi.fn(),
    createCabinet: vi.fn(),
    getDossiers: vi.fn(),
    createDossier: vi.fn(),
    renameDossier: vi.fn(),
    // ADOC26 — alias e-mail du dossier.
    updateDossier: vi.fn(),
    moveDossier: vi.fn(),
    getDocuments: vi.fn(),
    uploadDocument: vi.fn(),
    getTags: vi.fn(() => Promise.resolve({ data: [] })),
    searchDocuments: vi.fn(() => Promise.resolve({ data: [] })),
    semanticSearch: vi.fn(() => Promise.resolve({ data: [] })),
    // ZGED7/8/13 — favoris/récents/vues (rendus par GedSearch, monté ici).
    getDocument: vi.fn(),
    getDossier: vi.fn(),
    telechargerVersion: vi.fn(() => Promise.resolve({ data: new Blob(['x']), headers: {} })),
    getOutils: vi.fn(() => Promise.resolve({ data: { office: true, ocr: true, assistant: true } })),
    deleteLien: vi.fn(() => Promise.resolve({ status: 204 })),
    createLien: vi.fn(() => Promise.resolve({ data: { id: 1 } })),
    getPartages: vi.fn(() => Promise.resolve({ data: [] })),
    createPartage: vi.fn(() => Promise.resolve({ data: { id: 4, public_url: '/ged/partage/jeton-4' } })),
    revoquerPartage: vi.fn(() => Promise.resolve({ data: {} })),
    createDepotPublic: vi.fn(() => Promise.resolve({ data: { id: 3, token: 'dep-9' } })),
    getMesFavoris: vi.fn(() => Promise.resolve({ data: { dossiers: [], documents: [] } })),
    getMesRecents: vi.fn(() => Promise.resolve({ data: { consultes: [], deposes: [] } })),
    getVues: vi.fn(() => Promise.resolve({ data: [] })),
    createVue: vi.fn(() => Promise.resolve({ data: { id: 1 } })),
    deleteVue: vi.fn(() => Promise.resolve({ data: {} })),
    // GED14 — aperçu inline.
    getVersions: vi.fn(() => Promise.resolve({ data: [] })),
    apercuVersionUrl: (id) => `/api/django/ged/versions/${id}/apercu/`,
    // GED16 — check-out / check-in ; GED26 — corbeille.
    checkOutDocument: vi.fn(() => Promise.resolve({ data: {} })),
    checkInDocument: vi.fn(() => Promise.resolve({ data: {} })),
    mettreEnCorbeille: vi.fn(() => Promise.resolve({ data: {} })),
    restaurerCorbeille: vi.fn(() => Promise.resolve({ data: {} })),
    // XGED14 — opérations en lot.
    operationsLot: vi.fn(() => Promise.resolve({ data: { resultats: [], erreurs: [] } })),
    // WIR204 — ZIP de lot (wrapper dédié) + restauration de version.
    telechargerZipLot: vi.fn(() => Promise.resolve({
      data: new Blob(['PK'], { type: 'application/zip' }), headers: {},
    })),
    restaurerVersionDocument: vi.fn(() => Promise.resolve({ data: { id: 24, version: 2 } })),
    // XGED24 — caviardage.
    caviarderDocument: vi.fn(() => Promise.resolve({ data: { id: 99 } })),
    // ADOC20 — geste « Modifier ».
    updateDocument: vi.fn(() => Promise.resolve({ data: { id: 8 } })),
    // ADOC18 — geste « Nouvelle version ».
    nouvelleVersionDocument: vi.fn(() => Promise.resolve({ data: { id: 31, version: 2 } })),
    // ADOC11 — nombre de pages de la version (choix de page 1..N).
    getVersionPages: vi.fn(() => Promise.resolve({ data: { pages: 2 } })),
    // XGED10/17 — scission, fusion, comparaison de versions.
    scinderDocument: vi.fn(() => Promise.resolve({ data: [{ id: 100 }, { id: 101 }] })),
    fusionnerDocuments: vi.fn(() => Promise.resolve({ data: { id: 102 } })),
    comparerVersions: vi.fn(() => Promise.resolve({ data: {
      metadonnees: { size: { v1: 100, v2: 200 } }, texte_disponible: false,
      message: 'Comparaison binaire indisponible.',
    } })),
    // WIR249 — import en masse, OCR pièce, verrou d'avertissement (ZGED9),
    // cycle de vie (GED17), éditeur Office (XGED30), assistant DocQA.
    importerEnMasse: vi.fn(() => Promise.resolve({
      data: { crees: 2, documents: [{ id: 1 }, { id: 2 }], erreurs: [] },
    })),
    ocrPiece: vi.fn(() => Promise.resolve({
      data: { document: {}, metadonnees: { cin: 'AB12345' }, ocr_enabled: true },
    })),
    verrouillerDocument: vi.fn(() => Promise.resolve({ data: {} })),
    deverrouillerDocument: vi.fn(() => Promise.resolve({ data: {} })),
    cycleVieDocument: vi.fn(() => Promise.resolve({ data: {} })),
    officeOuvrir: vi.fn(() => Promise.resolve({
      data: { editor_url: 'https://office.example/edit/8', document_id: 8 },
    })),
    docqa: vi.fn(() => Promise.resolve({ data: { enabled: true, results: [] } })),
  },
}))

vi.mock('../../api/reportingApi', () => ({ default: { search: vi.fn(() => Promise.resolve({ data: { groups: [
  { type: 'client', label: 'Clients', results: [{ id: 31, label: 'Bennani Amal', sublabel: '' }] },
  { type: 'produit', label: 'Produits', results: [{ id: 4, label: 'Bennani (panneau)' }] },
] } })) } }))

// Toaster s'appuie sur un ThemeProvider absent du test — on neutralise `toast`.
vi.mock('../../ui/Toaster', () => ({
  Toaster: () => null,
  toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() },
}))

import gedApi from '../../api/gedApi'
import { toast } from '../../ui/Toaster'
import GedNavigator from './GedNavigator'
import { jourLong } from './dureeLien'
// VX152 — GedNavigator rend désormais le moteur DataTable partagé, qui lit la
// densité via useTheme : comme tout écran consommant DataTable, le test doit
// fournir le ThemeProvider (cf. flotte/*Screen.test.jsx, RolesManagement.test.jsx).
import { ConfirmProvider } from '../../providers/ConfirmProvider'
import { ThemeProvider } from '../../design/ThemeProvider'
// Le moteur DataTable appelle TOUJOURS useSearchParams (hook, même sans
// persistToUrl) → il lui faut aussi un <Router>, en plus du <ThemeProvider>.
import { Link, MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'

const ok = (data) => Promise.resolve({ data })

// ADOC30 — enveloppe DRF réelle {count, next, results} sur deux pages.
const paginer = (items, taille = 50) => (params = {}) => {
  const page = params.page || 1
  const debut = (page - 1) * taille
  return Promise.resolve({ data: {
    count: items.length,
    next: debut + taille < items.length ? `?page=${page + 1}` : null,
    results: items.slice(debut, debut + taille),
  } })
}
// ADRG23 — les gestes d'écriture suivent `ged_gerer` : store du Commercial
// (porteur du code) par défaut, store du Viewer (lecture seule) à la demande.
const AUTH_RESPONSABLE = { role: 'responsable', role_nom: 'Commercial responsable', permissions: ['ged_voir', 'ged_gerer'] }
const AUTH_TECHNICIEN = { role: 'normal', role_nom: 'Technicien', permissions: ['ged_voir', 'ged_gerer'] }
const AUTH_VIEWER = { role: 'normal', role_nom: 'Viewer', permissions: ['ged_voir'] }
// ADRG89 — « Caviarder… » suit `ged_gouvernance` (Directeur).
const AUTH_DIRECTEUR = { role: 'admin', role_nom: 'Directeur', permissions: ['ged_voir', 'ged_gerer', 'ged_gouvernance'] }
const renderGed = (auth = AUTH_RESPONSABLE, adresse = '/ged', aCote = null) =>
  render(
    <Provider store={configureStore({ reducer: { auth: (state = auth) => state } })}>
      <ThemeProvider>
        <MemoryRouter initialEntries={[adresse]}>
          <ConfirmProvider><GedNavigator /></ConfirmProvider>
          {aCote}
        </MemoryRouter>
      </ThemeProvider>
    </Provider>,
  )

// DT-14 — un geste du menu « … » de la ligne.
const dansMenu = async (nom, geste) => {
  await userEvent.click(await screen.findByRole('button', { name: `Plus d'actions pour ${nom}` }))
  await userEvent.click(await screen.findByRole('menuitem', { name: geste }))
}

beforeEach(() => {
  vi.clearAllMocks()
  gedApi.getCabinets.mockResolvedValue(ok([]))
  gedApi.getDossiers.mockResolvedValue(ok([]))
  gedApi.getDocuments.mockResolvedValue(ok([]))
})

describe('GedNavigator — écriture (U14)', () => {
  it('état vide guide le premier usage et permet de créer une armoire', async () => {
    gedApi.createCabinet.mockResolvedValue(ok({ id: 7, nom: 'Administratif' }))
    // Après création, le rechargement renvoie la nouvelle armoire.
    gedApi.getCabinets
      .mockResolvedValueOnce(ok([])) // montage : aucune armoire
      .mockResolvedValue(ok([{ id: 7, nom: 'Administratif' }]))

    renderGed()

    // L'état vide propose explicitement de créer la première armoire.
    const cta = await screen.findByRole('button', { name: /première armoire/i })
    await userEvent.click(cta)

    const dialog = await screen.findByRole('dialog')
    await userEvent.type(
      within(dialog).getByLabelText("Nom de l'armoire"), 'Administratif')
    await userEvent.click(
      within(dialog).getByRole('button', { name: /Créer l'armoire/i }))

    await waitFor(() => expect(gedApi.createCabinet).toHaveBeenCalledWith({ nom: 'Administratif' }))
  })

  it('DT-09 — armoire rangée par l’ERP : aucun geste de dossier, le reste ne change pas', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Documents clients', dossiers_modifiables: false }]))
    gedApi.getDossiers.mockResolvedValue(ok([{ id: 9, nom: 'Fassi', parent: null, path: '/9/' }]))
    renderGed()
    await userEvent.click(await screen.findByRole('treeitem', { name: 'Fassi' }))
    expect(await screen.findByRole('button', { name: /^Téléverser$/ })).toBeInTheDocument()
    for (const geste of ['Dossier', 'Créer un dossier', 'Renommer', 'Déplacer']) {
      expect(screen.queryByRole('button', { name: geste })).not.toBeInTheDocument()
    }
  })

  it('crée un dossier dans le cabinet courant', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([]))
    gedApi.createDossier.mockResolvedValue(ok({ id: 9, nom: 'Contrats' }))

    renderGed()

    // L'arbre vide propose de créer un dossier.
    const btn = await screen.findByRole('button', { name: /Créer un dossier/i })
    await userEvent.click(btn)

    const dialog = await screen.findByRole('dialog')
    await userEvent.type(
      within(dialog).getByLabelText('Nom du dossier'), 'Contrats')
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Valider' }))

    await waitFor(() => expect(gedApi.createDossier).toHaveBeenCalled())
    expect(gedApi.createDossier.mock.calls[0][0]).toMatchObject({
      cabinet: 1, nom: 'Contrats',
    })
  })

  it('téléverse un document dans le dossier sélectionné', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([]))
    gedApi.uploadDocument.mockResolvedValue(ok({ id: 3, nom: 'cni.pdf' }))

    renderGed()

    // Sélectionne le dossier dans l'arbre.
    const folderBtn = await screen.findByText('Docs')
    await userEvent.click(folderBtn)

    // Le bouton « Téléverser » ouvre le dialogue d'upload.
    const upBtn = await screen.findByRole('button', { name: /Téléverser un document/i })
    await userEvent.click(upBtn)

    const dialog = await screen.findByRole('dialog')
    const input = dialog.querySelector('input[type="file"]')
    const file = new File(['%PDF-1.4'], 'cni.pdf', { type: 'application/pdf' })
    // DT-56 — un nom de scanner reçoit une proposition ; l'ancien se reprend.
    await userEvent.upload(input, new File(['%PDF-1.4'], 'Scan_0042.pdf', { type: 'application/pdf' }))
    const nom = within(dialog).getByLabelText('Nom du document')
    expect(nom.value).toMatch(/^Document - Docs - [\d-]{10} \(Scan_0042\)\.pdf$/)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Garder le nom d’origine' }))
    expect(nom).toHaveValue('Scan_0042.pdf')
    await userEvent.upload(input, file)
    expect(nom).toHaveValue('cni.pdf')

    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Téléverser' }))

    await waitFor(() => expect(gedApi.uploadDocument).toHaveBeenCalled())
    expect(gedApi.uploadDocument.mock.calls[0][0]).toMatchObject({ folder: 5, nom: 'cni.pdf' })
    expect(gedApi.uploadDocument.mock.calls[0][0].file).toBeInstanceOf(File)
  })

  it('DT-31 — cinq fichiers dont un refusé : quatre arrivent, le cinquième dit pourquoi', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([{ id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' }]))
    gedApi.getDocuments.mockResolvedValue(ok([]))
    gedApi.uploadDocument.mockImplementation(({ file }) => (file.name === 'c.pdf'
      ? Promise.reject({ response: { status: 400, data: { detail: 'Contenu non reconnu.' } } })
      : Promise.resolve(ok({ id: 3 }))))
    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('button', { name: /Téléverser un document/i }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.upload(dialog.querySelector('input[type="file"]'),
      ['a', 'b', 'c', 'd', 'e'].map((n) => new File(['%PDF-1.4'], `${n}.pdf`, { type: 'application/pdf' })))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Téléverser' }))
    expect(await within(dialog).findByText('Envoi terminé : 4 sur 5')).toBeInTheDocument()
    expect(within(dialog).getByText('Contenu non reconnu.')).toBeInTheDocument()
    expect(gedApi.uploadDocument).toHaveBeenCalledTimes(5)
  })

  it('FR-2 — plusieurs fichiers : les noms qui ne disent rien reçoivent celui du dossier', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([{ id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' }]))
    gedApi.getDocuments.mockResolvedValue(ok([]))
    gedApi.uploadDocument.mockResolvedValue(ok({ id: 3 }))
    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('button', { name: /Téléverser un document/i }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/Glissez vos fichiers ici/)).toBeInTheDocument()
    await userEvent.upload(dialog.querySelector('input[type="file"]'),
      ['Scan_0042', 'Contrat Benali', 'IMG_0007'].map((n) => new File(['%PDF-1.4'], `${n}.pdf`, { type: 'application/pdf' })))
    const noms = within(within(dialog).getByRole('list', { name: 'Noms proposés' })).getAllByRole('listitem').map((l) => l.textContent)
    expect(noms).toHaveLength(2)
    expect(noms[0]).toMatch(/^Document - Docs - [\d-]{10} \(Scan_0042\)\.pdf$/)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Téléverser' }))
    await waitFor(() => expect(gedApi.uploadDocument).toHaveBeenCalledTimes(3))
    expect(gedApi.uploadDocument.mock.calls.map(([c]) => c.nom)).toEqual([noms[0], '', noms[1]])
  })

  it('FR-2 — « Garder les noms d’origine » n’en change aucun', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([{ id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' }]))
    gedApi.getDocuments.mockResolvedValue(ok([]))
    gedApi.uploadDocument.mockResolvedValue(ok({ id: 3 }))
    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('button', { name: /Téléverser un document/i }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.upload(dialog.querySelector('input[type="file"]'),
      ['Scan_0042', 'Scan_0043'].map((n) => new File(['%PDF-1.4'], `${n}.pdf`, { type: 'application/pdf' })))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Garder les noms d’origine' }))
    expect(within(dialog).queryByRole('list', { name: 'Noms proposés' })).toBeNull()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Téléverser' }))
    await waitFor(() => expect(gedApi.uploadDocument).toHaveBeenCalledTimes(2))
    expect(gedApi.uploadDocument.mock.calls.map(([c]) => c.nom)).toEqual(['', ''])
  })

  it('FR-3 — « Signatures » et « Faire signer » mènent à l’écran des signatures, pour qui peut envoyer', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([{ id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' }]))
    gedApi.getDocuments.mockResolvedValue(ok([{ id: 8, nom: 'contrat.pdf', version_count: 1 }]))
    const { unmount } = renderGed()
    expect(await screen.findByRole('link', { name: 'Signatures' })).toHaveAttribute('href', '/ged/approbation?onglet=signatures')
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('button', { name: 'Plus d\'actions pour contrat.pdf' }))
    expect(await screen.findByRole('menuitem', { name: 'Faire signer…' })).toBeInTheDocument()
    unmount()

    renderGed(AUTH_TECHNICIEN)
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('button', { name: 'Plus d\'actions pour contrat.pdf' }))
    expect(screen.queryByRole('menuitem', { name: 'Faire signer…' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Signatures' })).toBeNull()
  })

  it('GED14 — clic sur un document ouvre l’aperçu inline', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([
      { id: 8, nom: 'facture.pdf', version_count: 1, updated_at: '2026-06-01T10:00:00Z' },
    ]))
    gedApi.getVersions.mockResolvedValue(ok([
      { id: 22, version: 1, mime: 'application/pdf', filename: 'facture.pdf' },
    ]))

    renderGed()
    await userEvent.click(await screen.findByText('Docs'))

    // Le bouton « Aperçu » de la ligne ouvre la modale.
    await userEvent.click(await screen.findByRole('button', { name: 'facture.pdf' }))

    const dialog = await screen.findByRole('dialog')
    await waitFor(() => expect(gedApi.getVersions).toHaveBeenCalledWith(expect.objectContaining({ document: 8 })))
    // L'aperçu PDF est rendu dans un iframe pointant sur le proxy même-origine.
    await waitFor(() => {
      const iframe = dialog.querySelector('iframe')
      expect(iframe).toBeTruthy()
      expect(iframe.getAttribute('src')).toContain('/ged/versions/22/apercu/')
    })
  })

  it('XGED24 — caviarde une zone du PDF depuis l’aperçu (copie, original intact)', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([
      { id: 8, nom: 'facture.pdf', version_count: 1, updated_at: '2026-06-01T10:00:00Z' },
    ]))
    gedApi.getVersions.mockResolvedValue(ok([
      { id: 22, version: 1, mime: 'application/pdf', filename: 'facture.pdf' },
    ]))

    renderGed(AUTH_DIRECTEUR)
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('button', { name: 'facture.pdf' }))
    await waitFor(() => expect(gedApi.getVersions).toHaveBeenCalledWith(expect.objectContaining({ document: 8 })))

    await userEvent.click(await screen.findByRole('button', { name: /Caviarder…/i }))
    // ADOC11 — aucune zone par défaut : « Caviarder » inactif sans geste.
    const bouton = await screen.findByRole('button', { name: /^Caviarder$/i })
    expect(bouton).toBeDisabled()
    await userEvent.type(screen.getByLabelText('X0 %'), '0')
    await userEvent.type(screen.getByLabelText('Y0 %'), '0')
    await userEvent.type(screen.getByLabelText('X1 %'), '20')
    await userEvent.type(screen.getByLabelText('Y1 %'), '10')
    await userEvent.click(screen.getByRole('button', { name: /^Caviarder$/i }))

    await waitFor(() => expect(gedApi.caviarderDocument).toHaveBeenCalledWith(8, {
      zones: [{ page: 0, x0: 0, y0: 0, x1: 20, y1: 10 }], version: 22,
    }))
  })

  it('AERR73 — coordonnée vide : message, aucun envoi ; « 12,5 » accepté', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([
      { id: 8, nom: 'facture.pdf', version_count: 1, updated_at: '2026-06-01T10:00:00Z' },
    ]))
    gedApi.getVersions.mockResolvedValue(ok([
      { id: 22, version: 1, mime: 'application/pdf', filename: 'facture.pdf' },
    ]))

    renderGed(AUTH_DIRECTEUR)
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('button', { name: 'facture.pdf' }))
    await userEvent.click(await screen.findByRole('button', { name: /Caviarder…/i }))
    await userEvent.type(await screen.findByLabelText('X0 %'), '12,5')
    await userEvent.type(screen.getByLabelText('Y0 %'), '0')
    await userEvent.type(screen.getByLabelText('X1 %'), '20')
    await waitFor(() => expect(screen.getByRole('button', { name: /^Caviarder$/i })).toBeEnabled())
    await userEvent.click(screen.getByRole('button', { name: /^Caviarder$/i }))

    expect(gedApi.caviarderDocument).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Y1 %')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('0 à 100, zone non plate')).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('Y1 %'), '10')
    await userEvent.click(screen.getByRole('button', { name: /^Caviarder$/i }))
    await waitFor(() => expect(gedApi.caviarderDocument).toHaveBeenCalledWith(8, {
      zones: [{ page: 0, x0: 12.5, y0: 0, x1: 20, y1: 10 }], version: 22,
    }))
  })

  it("charge les 60 documents d'un dossier sur deux pages", async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    const docs = Array.from({ length: 60 }, (_, i) => ({
      id: 100 + i, nom: `doc-${i + 1}.pdf`, updated_at: '2026-06-01T10:00:00Z',
    }))
    gedApi.getDocuments.mockImplementation(paginer(docs))

    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    expect(await screen.findByText('60 documents')).toBeInTheDocument()
    expect(screen.getAllByText('doc-60.pdf').length).toBeGreaterThan(0)
    expect(gedApi.getDocuments).toHaveBeenCalledWith(
      expect.objectContaining({ folder: 5, page: 2 }))
  })

  it('VIT-2 — les premières lignes n’attendent pas la fin de la lecture', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([{ id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' }]))
    const docs = Array.from({ length: 60 }, (_, i) => ({ id: 100 + i, nom: `doc-${i + 1}.pdf`, updated_at: '2026-06-01T10:00:00Z' }))
    let finir
    gedApi.getDocuments.mockImplementation((params) => (
      params.page > 1 ? new Promise((resolve) => { finir = () => resolve(paginer(docs)(params)) }) : paginer(docs)(params)))
    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    expect((await screen.findAllByText('doc-1.pdf')).length).toBeGreaterThan(0)
    expect(screen.getByText('Lecture de la suite…')).toBeInTheDocument()
    expect(screen.queryByText(/50 documents/)).toBeNull() // un total partiel ne se dit pas
    finir()
    expect(await screen.findByText('60 documents')).toBeInTheDocument()
  })

  it('ACC-1 — l’arbre est un seul arrêt de Tab, et se parcourt aux flèches', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Chantiers', cabinet: 1, parent: null, path: '/5/' },
      { id: 6, nom: 'Toit Alaoui', cabinet: 1, parent: 5, path: '/5/6/' },
      { id: 7, nom: 'Zone', cabinet: 1, parent: null, path: '/7/' },
    ]))
    renderGed()
    const dossier = (name) => screen.getByRole('treeitem', { name })
    const chantiers = await screen.findByRole('treeitem', { name: 'Chantiers' })
    expect(screen.getAllByRole('treeitem').filter((d) => d.tabIndex === 0)).toEqual([chantiers])
    chantiers.focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(chantiers).toHaveAttribute('aria-expanded', 'true')
    await userEvent.keyboard('{ArrowRight}')
    expect(dossier('Toit Alaoui')).toHaveFocus()
    expect(dossier('Toit Alaoui')).toHaveAttribute('aria-level', '2')
    await userEvent.keyboard('{End}')
    expect(dossier('Zone')).toHaveFocus()
    await userEvent.keyboard('{ArrowUp}{ArrowLeft}')
    expect(chantiers).toHaveFocus()
    await userEvent.keyboard('{ArrowLeft}')
    expect(screen.queryByRole('treeitem', { name: 'Toit Alaoui' })).toBeNull()
    await userEvent.keyboard('{Enter}')
    expect(chantiers).toHaveAttribute('aria-selected', 'true')
  })

  it('arbre de 56 dossiers sur deux pages', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    const dossiers = Array.from({ length: 56 }, (_, i) => ({
      id: 200 + i, nom: `Dossier ${i + 1}`, cabinet: 1, parent: null, path: `/${200 + i}/`,
    }))
    gedApi.getDossiers.mockImplementation(paginer(dossiers))
    gedApi.getDocuments.mockResolvedValue(ok([]))

    renderGed()
    expect((await screen.findAllByText('Dossier 56')).length).toBeGreaterThan(0)
    expect(gedApi.getDossiers).toHaveBeenCalledWith(
      expect.objectContaining({ cabinet: 1, page: 2 }))
  })

  it('Modifier renomme le document et relit le nom', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([
      { id: 8, nom: 'facture_scan_0012.pdf', description: '', updated_at: '2026-06-01T10:00:00Z' },
    ]))

    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    // Enregistrer sans rien toucher : aucun PATCH.
    await userEvent.click(await screen.findByRole('button', { name: /Plus d'actions pour facture_scan_0012\.pdf/i }))
    await userEvent.click(await screen.findByText('Modifier…'))
    let dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))
    expect(gedApi.updateDocument).not.toHaveBeenCalled()

    gedApi.getDocuments.mockResolvedValue(ok([
      { id: 8, nom: 'Facture fournisseur 0012', description: 'Fournisseur X', updated_at: '2026-06-02T10:00:00Z' },
    ]))
    await userEvent.click(await screen.findByRole('button', { name: /Plus d'actions pour facture_scan_0012\.pdf/i }))
    await userEvent.click(await screen.findByText('Modifier…'))
    dialog = await screen.findByRole('dialog')
    const champNom = within(dialog).getByLabelText('Nom du document')
    await userEvent.clear(champNom)
    await userEvent.type(champNom, 'Facture fournisseur 0012')
    await userEvent.type(within(dialog).getByLabelText('Description du document'), 'Fournisseur X')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() => expect(gedApi.updateDocument).toHaveBeenCalledWith(8, {
      nom: 'Facture fournisseur 0012', description: 'Fournisseur X',
    }))
    expect((await screen.findAllByText('Facture fournisseur 0012')).length).toBeGreaterThan(0)
  })

  it('Nouvelle version téléverse et rafraîchit la version courante', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([
      { id: 8, nom: 'contrat.pdf', version_count: 1, updated_at: '2026-06-01T10:00:00Z' },
    ]))

    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('button', { name: /Plus d'actions pour contrat\.pdf/i }))
    await userEvent.click(await screen.findByText('Nouvelle version…'))
    const dialog = await screen.findByRole('dialog')
    const input = dialog.querySelector('input[type="file"]')
    const file = new File(['%PDF-1.4'], 'contrat-v2.pdf', { type: 'application/pdf' })
    await userEvent.upload(input, file)
    const appelsAvant = gedApi.getDocuments.mock.calls.length
    await userEvent.click(within(dialog).getByRole('button', { name: /Déposer la version/i }))

    await waitFor(() => expect(gedApi.nouvelleVersionDocument).toHaveBeenCalledWith(8, file))
    // La liste est relue (version courante rafraîchie).
    await waitFor(() => expect(gedApi.getDocuments.mock.calls.length).toBeGreaterThan(appelsAvant))
  })

  it('Caviarder propose les pages du document', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([
      { id: 8, nom: 'facture.pdf', version_count: 1, updated_at: '2026-06-01T10:00:00Z' },
    ]))
    gedApi.getVersions.mockResolvedValue(ok([
      { id: 22, version: 1, mime: 'application/pdf', filename: 'facture.pdf' },
    ]))

    renderGed(AUTH_DIRECTEUR)
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('button', { name: 'facture.pdf' }))
    await userEvent.click(await screen.findByRole('button', { name: /Caviarder…/i }))
    await waitFor(() => expect(gedApi.getVersionPages).toHaveBeenCalledWith(22))
    let select = null
    await waitFor(() => {
      select = document.getElementById('z-page-0')
      expect(select?.querySelectorAll('option')).toHaveLength(2)
    })
    const libelles = [...select.querySelectorAll('option')].map((o) => o.textContent)
    expect(libelles).toEqual(['1', '2'])
  })

  it('XGED10 — scinde un PDF depuis l’aperçu (points de coupe)', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([
      { id: 8, nom: 'facture.pdf', version_count: 1, updated_at: '2026-06-01T10:00:00Z' },
    ]))
    gedApi.getVersions.mockResolvedValue(ok([
      { id: 22, version: 1, mime: 'application/pdf', filename: 'facture.pdf' },
    ]))

    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('button', { name: 'facture.pdf' }))
    await waitFor(() => expect(gedApi.getVersions).toHaveBeenCalledWith(expect.objectContaining({ document: 8 })))

    await userEvent.click(await screen.findByRole('button', { name: /^Scinder…$/i }))
    await userEvent.type(await screen.findByLabelText('Points de coupe'), '1, 3')
    await userEvent.click(screen.getByRole('button', { name: /^Scinder$/i }))

    await waitFor(() => expect(gedApi.scinderDocument).toHaveBeenCalledWith(8, {
      pointsDeCoupe: [1, 3], version: 22,
    }))
  })

  it('XGED10 — fusionne les documents sélectionnés depuis la barre en lot', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([
      { id: 8, nom: 'a.pdf', updated_at: '2026-06-01T10:00:00Z', derniere_mime: 'application/pdf' },
      { id: 9, nom: 'b.pdf', updated_at: '2026-06-02T10:00:00Z', derniere_mime: 'application/pdf' },
    ]))

    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('checkbox', { name: /Sélectionner a\.pdf/i }))
    await userEvent.click(screen.getByRole('checkbox', { name: /Sélectionner b\.pdf/i }))

    await userEvent.click(await screen.findByRole('button', { name: /^Fusionner$/i }))
    await userEvent.click(await screen.findByRole('button', { name: /^Fusionner$/i }))

    await waitFor(() => expect(gedApi.fusionnerDocuments).toHaveBeenCalledWith({
      documents: [8, 9], nom: undefined,
    }))
  })

  it('DT-52 — les documents cochés partent dans un seul lien', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([{ id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' }]))
    gedApi.getDocuments.mockResolvedValue(ok([{ id: 8, nom: 'a.pdf' }, { id: 9, nom: 'b.png' }, { id: 10, nom: 'c.pdf' }]))
    gedApi.createPartage.mockResolvedValueOnce({ data: { public_url: '/ged/partage/jeton-5' } })
    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Sélectionner a.pdf' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Sélectionner c.pdf' }))
    await userEvent.click(screen.getByRole('button', { name: 'Partager' }))
    const fenetre = await screen.findByRole('dialog', { name: 'Partager 2 documents' })
    await userEvent.click(within(fenetre).getByRole('button', { name: 'Créer et copier le lien' }))
    await waitFor(() => expect(gedApi.createPartage).toHaveBeenCalledWith(
      expect.objectContaining({ document: 8, autres_documents: [10] })))
  })

  it('ADOC22 — « Fusionner » absent pour une sélection non PDF', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([
      { id: 8, nom: 'a.png', updated_at: '2026-06-01T10:00:00Z', derniere_mime: 'image/png' },
      { id: 9, nom: 'b.pdf', updated_at: '2026-06-02T10:00:00Z', derniere_mime: 'application/pdf' },
    ]))

    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('checkbox', { name: /Sélectionner a\.png/i }))
    await userEvent.click(screen.getByRole('checkbox', { name: /Sélectionner b\.pdf/i }))
    await screen.findByText(/2 sélectionnés/)
    expect(screen.queryByRole('button', { name: /^Fusionner$/i })).toBeNull()
  })

  it('XGED17 — compare deux versions d’un document', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([
      { id: 8, nom: 'facture.pdf', version_count: 2, updated_at: '2026-06-01T10:00:00Z' },
    ]))
    gedApi.getVersions.mockResolvedValue(ok([
      { id: 22, version: 1, mime: 'application/pdf', filename: 'facture.pdf' },
      { id: 23, version: 2, mime: 'application/pdf', filename: 'facture.pdf' },
    ]))

    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('button', { name: 'facture.pdf' }))
    await waitFor(() => expect(gedApi.getVersions).toHaveBeenCalledWith(expect.objectContaining({ document: 8 })))

    await userEvent.click(await screen.findByRole('button', { name: /Comparer versions…/i }))
    await userEvent.click(await screen.findByRole('button', { name: /^Comparer$/i }))

    await waitFor(() => expect(gedApi.comparerVersions).toHaveBeenCalledWith(8, '22', '23'))
    expect(await screen.findByText('Comparaison binaire indisponible.')).toBeInTheDocument()
  })

  it('aperçu prend la version la plus haute et le comparateur affiche v1/v2', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([
      { id: 8, nom: 'facture.pdf', version_count: 2, updated_at: '2026-06-01T10:00:00Z' },
    ]))
    // Contrat réel (DocumentVersionSerializer) : clé `version`, ordre [v1, v2].
    gedApi.getVersions.mockResolvedValue(ok([
      { id: 22, version: 1, mime: 'application/pdf', filename: 'facture.pdf' },
      { id: 23, version: 2, mime: 'application/pdf', filename: 'facture.pdf' },
    ]))

    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('button', { name: 'facture.pdf' }))
    const dialog = await screen.findByRole('dialog')
    await waitFor(() => {
      const iframe = dialog.querySelector('iframe')
      expect(iframe?.getAttribute('src')).toContain('/ged/versions/23/apercu/')
    })
    await userEvent.click(await screen.findByRole('button', { name: /Comparer versions…/i }))
    expect((await screen.findAllByText('v1')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('v2').length).toBeGreaterThan(0)
    expect(screen.queryByText('vundefined')).toBeNull()
  })

  it('GED16 — extrait un document (check-out)', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([
      { id: 8, nom: 'facture.pdf', is_locked: false, updated_at: '2026-06-01T10:00:00Z' },
    ]))

    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    await dansMenu('facture.pdf', 'Réserver : moi seul le remplace')

    await waitFor(() => expect(gedApi.checkOutDocument).toHaveBeenCalledWith(8))
  })

  it('DT-03 — lien de dépôt : la date de fin se lit avant la création, 30 jours sans rien régler', async () => {
    const ecrire = vi.fn(() => Promise.resolve())
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: ecrire }, configurable: true })
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cabinet A' }]))
    gedApi.getDossiers.mockResolvedValue(ok([{ id: 5, nom: 'Contrats', parent: null }]))
    renderGed()
    await userEvent.click(await screen.findByRole('treeitem', { name: /Contrats/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Lien de dépôt' }))
    const fenetre = await screen.findByRole('dialog')
    const prevu = new Date(); prevu.setDate(prevu.getDate() + 30)
    expect(within(fenetre).getByText(`jusqu'au ${jourLong(prevu)}`)).toBeInTheDocument()
    expect(gedApi.createDepotPublic).not.toHaveBeenCalled()
    await userEvent.click(within(fenetre).getByRole('button', { name: 'Créer et copier le lien' }))
    const adresse = `${window.location.origin}/ged/depot/dep-9`
    expect(await within(fenetre).findByText(adresse)).toBeInTheDocument()
    const envoye = gedApi.createDepotPublic.mock.calls[0][0]
    expect(envoye.folder).toBe(5)
    expect(new Date(envoye.expires_at).toDateString()).toBe(prevu.toDateString())
    expect(ecrire).toHaveBeenCalledWith(adresse)
  })

  it('DT-12 — « Partager » sur le document : deux gestes, adresse entière, copiée ; un ancien lien se coupe', async () => {
    const ecrire = vi.fn(() => Promise.resolve())
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: ecrire }, configurable: true })
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cabinet A' }]))
    gedApi.getDossiers.mockResolvedValue(ok([{ id: 5, nom: 'Contrats', parent: null }]))
    gedApi.getDocuments.mockResolvedValue(ok([{ id: 8, nom: 'contrat.pdf', version_count: 1 }]))
    gedApi.getPartages.mockResolvedValue(ok([{
      id: 2, created_at: '2027-01-02T10:00:00Z', created_by_nom: 'Salma', telechargements: 2, derniere_ouverture: '2027-01-02T14:10:00Z',
      expires_at: '2099-02-01T12:00:00Z', is_accessible: true,
    }]))
    renderGed()
    await userEvent.click(await screen.findByRole('treeitem', { name: /Contrats/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Partager contrat.pdf' }))
    const fenetre = await screen.findByRole('dialog')
    expect(await within(fenetre).findByText('Ouvert le 02/01/2027, 2 fois en tout · se termine le 01/02/2099')).toBeInTheDocument()
    await userEvent.click(within(fenetre).getByRole('button', { name: 'Créer et copier le lien' }))
    const adresse = `${window.location.origin}/ged/partage/jeton-4`
    expect(await within(fenetre).findByText(adresse)).toBeInTheDocument()
    expect(ecrire).toHaveBeenCalledWith(adresse)
    expect(gedApi.createPartage.mock.calls[0][0]).toMatchObject({ document: 8, password: undefined })
    // DT-40 — jamais en un geste : la question d'abord.
    // SEM-07 — le lien qui vient de partir est dans la liste, et se coupe d'ici.
    const couper = within(fenetre).getAllByRole('button', { name: /^Couper le lien créé/ })
    expect(couper).toHaveLength(2)
    await userEvent.click(couper[0])
    const question = await screen.findByRole('alertdialog')
    expect(gedApi.revoquerPartage).not.toHaveBeenCalled()
    await userEvent.click(within(question).getByRole('button', { name: 'Couper le lien' }))
    await waitFor(() => expect(gedApi.revoquerPartage).toHaveBeenCalledWith(4))
    // L'adresse coupée ne reste pas sous les yeux.
    await waitFor(() => expect(screen.queryByText(adresse)).toBeNull())
  })

  it('SEM-06 — au téléphone la liste des dossiers n’attend pas sous un encart vide ; un seul bouton doré', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Clients' }]))
    gedApi.getDossiers.mockResolvedValue(ok([{ id: 5, nom: 'Contrats', cabinet: 1, parent: null, path: '/5/' }]))
    gedApi.getDocuments.mockResolvedValue(ok([]))
    renderGed()
    const invite = await screen.findByText('Choisissez un dossier')
    expect(invite.closest('.max-md\\:hidden')).not.toBeNull()
    await userEvent.click(screen.getByText('Contrats'))
    const milieu = await screen.findByRole('button', { name: 'Téléverser un document' })
    expect(milieu.closest('.max-md\\:hidden')).toBeNull()
    expect(screen.getByRole('button', { name: 'Téléverser' }).className).not.toBe(milieu.className)
    expect(screen.getByRole('button', { name: 'Téléverser' })).not.toHaveClass('bg-primary')
  })

  it('SEM-06 — une armoire sans dossier ne demande pas d’en choisir un', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Clients' }]))
    gedApi.getDossiers.mockResolvedValue(ok([]))
    renderGed()
    expect(await screen.findByText('Les documents se rangent dans des dossiers.')).toBeInTheDocument()
    expect(screen.queryByText('Choisissez un dossier')).toBeNull()
  })

  it('DT-20 — documents en panne : « Chargement impossible », jamais « dossier vide » ; un refus se dit', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([{ id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' }]))
    gedApi.getDocuments.mockRejectedValueOnce({ response: { status: 500 } })
    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    expect(await screen.findByText('Chargement impossible')).toBeInTheDocument()
    expect(screen.queryByText(/aucun document|^0 document/)).toBeNull()
    gedApi.getDocuments.mockRejectedValue({ response: { status: 403 } })
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText("Vous n'avez pas le droit d'ouvrir ces documents")).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull()
  })

  it('MQ-1 — « Ajouter un document » depuis l’accueil : on choisit le dossier, puis le fichier part', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([{ id: 5, nom: 'Contrats', cabinet: 1, parent: null, path: '/5/' }]))
    gedApi.uploadDocument.mockResolvedValue(ok({ id: 9 }))
    renderGed()
    await userEvent.click(await screen.findByRole('button', { name: 'Ajouter un document' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.upload(dialog.querySelector('input[type="file"]'), new File(['x'], 'a.pdf', { type: 'application/pdf' }))
    const envoyer = within(dialog).getByRole('button', { name: 'Téléverser' })
    expect(envoyer).toBeDisabled()
    await userEvent.selectOptions(within(dialog).getByLabelText('Dossier'), 'Contrats')
    await userEvent.click(envoyer)
    await waitFor(() => expect(gedApi.uploadDocument).toHaveBeenCalledWith(expect.objectContaining({ folder: 5 })))
  })

  it('DT-21 — « Réessayer » relit aussi les armoires : un clic suffit', async () => {
    gedApi.getCabinets.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([{ id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' }]))
    gedApi.getDocuments.mockResolvedValue(ok([]))
    renderGed()
    await userEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Docs')).toBeInTheDocument()
    gedApi.getCabinets.mockClear()
    gedApi.getDossiers.mockResolvedValue(ok([{ id: 6, nom: 'Neuf', cabinet: 1, parent: null, path: '/6/' }]))
    await userEvent.click(screen.getByRole('button', { name: 'Actualiser' }))
    expect(await screen.findByText('Neuf')).toBeInTheDocument()
    expect(gedApi.getCabinets).toHaveBeenCalledTimes(1)
  })

  it('DT-23 — au téléphone : la date et les gestes sous le nom, aucune colonne hors de l’écran', async () => {
    const large = window.matchMedia
    window.matchMedia = (q) => ({ matches: q.includes('max-width'), media: q, addEventListener() {}, removeEventListener() {} })
    try {
      gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
      gedApi.getDossiers.mockResolvedValue(ok([{ id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' }]))
      gedApi.getDocuments.mockResolvedValue(ok([{ id: 8, nom: 'plan.pdf', updated_at: '2026-06-01T10:00:00Z' }]))
      renderGed()
      await userEvent.click(await screen.findByText('Docs'))
      const cellule = (await screen.findByRole('button', { name: 'plan.pdf' })).closest('td')
      expect(screen.getAllByRole('columnheader')).toHaveLength(2)
      for (const geste of ['Partager plan.pdf', 'Télécharger plan.pdf', "Plus d'actions pour plan.pdf"]) {
        expect(within(cellule).getByRole('button', { name: geste })).toBeInTheDocument()
      }
      expect(within(cellule).getByText('01/06/2026')).toBeInTheDocument()
    } finally { window.matchMedia = large }
  })

  it('DT-24 — /ged?document=<id> ouvre le dossier et l’aperçu ; un document invisible se dit', async () => {
    const DOC = { id: 8, nom: 'plan.pdf', folder: 6, updated_at: '2026-06-01T10:00:00Z' }
    const HAUT = { id: 5, nom: 'Chantier', cabinet: 2, parent: null, path: '/5/' }
    const BAS = { id: 6, nom: 'Plans', cabinet: 2, parent: 5, path: '/5/6/' }
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }, { id: 2, nom: 'Autre' }]))
    gedApi.getDossiers.mockImplementation(({ cabinet }) => Promise.resolve(ok(cabinet === 2 ? [HAUT, BAS] : [])))
    gedApi.getDocument.mockResolvedValue({ data: DOC })
    gedApi.getDossier.mockResolvedValue({ data: BAS })
    gedApi.getDocuments.mockResolvedValue(ok([DOC]))
    gedApi.getVersions.mockResolvedValue(ok([{ id: 21, version: 1, mime: 'application/pdf' }]))
    const vue = renderGed(undefined, '/ged?document=8')
    expect(within(await screen.findByRole('dialog')).getByRole('heading', { name: 'plan.pdf' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(await screen.findByRole('treeitem', { name: 'Plans' })).toHaveAttribute('aria-selected', 'true')
    expect(gedApi.getDocuments).toHaveBeenCalledWith(expect.objectContaining({ folder: 6 }))
    vue.unmount()
    gedApi.getDocument.mockRejectedValue({ response: { status: 404 } })
    renderGed(undefined, '/ged?document=99')
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("n'existe plus")))
  })

  it('FR-4 — /ged?dossier=<id> ouvre le dossier seul, même si un document du même numéro vient d’être ouvert', async () => {
    const DEPOT = { id: 8, nom: 'Reçus', cabinet: 1, parent: null, path: '/8/' }
    const AUTRE = { id: 6, nom: 'Plans', cabinet: 1, parent: null, path: '/6/' }
    const DOC = { id: 8, nom: 'plan.pdf', folder: 6, updated_at: '2026-06-01T10:00:00Z' }
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([DEPOT, AUTRE]))
    gedApi.getDocument.mockResolvedValue({ data: DOC })
    gedApi.getDossier.mockImplementation((id) => Promise.resolve({ data: Number(id) === 8 ? DEPOT : AUTRE }))
    gedApi.getDocuments.mockResolvedValue(ok([DOC]))
    gedApi.getVersions.mockResolvedValue(ok([{ id: 21, version: 1, mime: 'application/pdf' }]))
    renderGed(undefined, '/ged?document=8', <Link to="/ged?dossier=8">avis de la cloche</Link>)
    await screen.findByRole('dialog')
    await userEvent.keyboard('{Escape}')
    expect(await screen.findByRole('treeitem', { name: 'Plans' })).toHaveAttribute('aria-selected', 'true')
    await userEvent.click(screen.getByText('avis de la cloche'))
    await waitFor(() => expect(screen.getByRole('treeitem', { name: 'Reçus' })).toHaveAttribute('aria-selected', 'true'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('DT-14 — ligne : Partager et Télécharger, le reste sous « … » ; lier par le nom', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([{ id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' }]))
    gedApi.getDocuments.mockResolvedValue(ok([{ id: 8, nom: 'plan.pdf', updated_at: '2026-06-01T10:00:00Z' }]))
    gedApi.getVersions.mockResolvedValue(ok([{ id: 20, version: 1 }, { id: 21, version: 2 }]))
    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    const ligne = (await screen.findByRole('button', { name: 'plan.pdf' })).closest('tr')
    expect(within(ligne).getAllByRole('button').map((b) => b.textContent.trim())).toEqual(['plan.pdf', 'Partager', 'Télécharger', ''])
    await userEvent.click(within(ligne).getByRole('button', { name: 'Télécharger plan.pdf' }))
    await waitFor(() => expect(gedApi.telechargerVersion).toHaveBeenCalledWith(21))

    await userEvent.click(within(ligne).getByRole('button', { name: "Plus d'actions pour plan.pdf" }))
    const libelles = (await screen.findAllByRole('menuitem')).map((m) => m.textContent.trim())
    expect(new Set(libelles.map((l) => l.split(' ')[0])).size).toBe(libelles.length)
    gedApi.createLien.mockResolvedValueOnce({ status: 201, data: { id: 77 } })
    await userEvent.click(screen.getByRole('menuitem', { name: 'Lier à une fiche…' }))
    const lectures = gedApi.getDocuments.mock.calls.length
    await userEvent.type(await screen.findByLabelText('Nom de la fiche'), 'Benn')
    await userEvent.click(await screen.findByRole('button', { name: 'Bennani Amal' }))
    expect(screen.queryByText('Bennani (panneau)')).toBeNull()
    expect(gedApi.createLien).toHaveBeenCalledWith({ document: 8, model: 'crm.client', id: 31 })
    // La liste se relit : la ligne montre la fiche. Le lien posé se défait depuis l'annonce.
    await waitFor(() => expect(gedApi.getDocuments.mock.calls.length).toBeGreaterThan(lectures))
    await waitFor(() => expect(toast.success).toHaveBeenLastCalledWith(
      '« plan.pdf » est lié à Bennani Amal.', expect.objectContaining({ action: expect.anything() })))
    await act(async () => { await toast.success.mock.lastCall[1].action.onClick() })
    expect(gedApi.deleteLien).toHaveBeenCalledWith(77)
  })

  it('DT-40 — un Technicien dépose et lie, mais n’envoie aucun lien', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([{ id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' }]))
    gedApi.getDocuments.mockResolvedValue(ok([{ id: 8, nom: 'plan.pdf', updated_at: '2026-06-01T10:00:00Z' }]))
    renderGed(AUTH_TECHNICIEN)
    await userEvent.click(await screen.findByText('Docs'))
    expect(await screen.findByRole('button', { name: 'Aperçu de plan.pdf' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Téléverser' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Partager/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Lien de dépôt' })).toBeNull()
  })

  const dossierDe = async (docs, versions = [{ id: 20, version: 1, mime: 'application/pdf' }]) => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' }, { id: 6, nom: 'Photos', cabinet: 1, parent: 5, path: '/5/6/' }]))
    gedApi.getDocuments.mockResolvedValue(ok(docs))
    gedApi.getVersions.mockResolvedValue(ok(versions))
    const vue = renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    await screen.findByRole('button', { name: docs[0].nom })
    return vue
  }
  const DOCS = Array.from({ length: 10 }, (_, i) => ({
    id: 30 + i, nom: `piece-${i + 1}.pdf`, folder: 5, derniere_mime: 'application/pdf', updated_at: '2026-06-01T10:00:00Z' }))

  it('DT-44 — une ligne dit le type, le client, la version, l’auteur et la date', async () => {
    await dossierDe([{ ...DOCS[0], nom: 'FAC-7.pdf', client_nom: 'Bennani', derniere_version: 2, created_by_nom: 'Salma' }])
    expect(screen.getByText('PDF · Bennani · v2 · Salma, 01/06/2026')).toBeInTheDocument()
  })

  it('DT-46 — une photo montre sa vignette, un PDF et une vignette absente gardent une icône', async () => {
    const { container } = await dossierDe([DOCS[0], { ...DOCS[1], nom: 'toit.jpg', derniere_mime: 'image/jpeg' }])
    const vignettes = () => [...container.querySelectorAll('td img')]
    expect(vignettes().map((i) => i.getAttribute('src'))).toEqual(['/api/django/ged/vignettes/document/31/'])
    fireEvent.error(vignettes()[0])
    expect(vignettes()).toEqual([])
  })

  it('DT-45 — dix documents aux flèches sans refermer, Échap rend la main à la liste', async () => {
    await dossierDe(DOCS)
    const premier = screen.getByRole('button', { name: 'piece-1.pdf' })
    await userEvent.click(premier)
    const apercu = await screen.findByRole('dialog', { name: 'Aperçu de piece-1.pdf' })
    expect(screen.getByRole('tree', { name: 'Dossiers' })).toBeInTheDocument()
    expect(within(apercu).getByText('1 sur 10')).toBeInTheDocument()
    await userEvent.keyboard('{ArrowLeft}')
    for (let n = 2; n <= 10; n += 1) {
      await userEvent.keyboard('{ArrowRight}')
      expect(screen.getByRole('dialog', { name: `Aperçu de piece-${n}.pdf` })).toBe(apercu)
    }
    await userEvent.keyboard('{ArrowRight}')
    expect(within(apercu).getByText('10 sur 10')).toBeInTheDocument()
    await waitFor(() => expect(gedApi.getVersions).toHaveBeenLastCalledWith(expect.objectContaining({ document: 39 })))
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(premier).toHaveFocus()
  })

  it('DT-45 — Échap ferme la fenêtre des versions avant l’aperçu', async () => {
    await dossierDe(DOCS, [{ id: 20, version: 1, mime: 'application/pdf' }, { id: 21, version: 2, mime: 'application/pdf' }])
    await userEvent.click(screen.getByRole('button', { name: 'piece-1.pdf' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Versions…' }))
    await screen.findByRole('dialog', { name: 'Versions du document' })
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Versions du document' })).toBeNull())
    expect(screen.getByRole('dialog', { name: 'Aperçu de piece-1.pdf' })).toBeInTheDocument()
  })

  it('DT-48 — sans souris : déplacer, annuler, puis supprimer sans perdre le curseur', async () => {
    gedApi.operationsLot.mockResolvedValue({ data: { resultats: [30], erreurs: [] } })
    gedApi.mettreEnCorbeille.mockResolvedValue({ data: {} })
    await dossierDe(DOCS.slice(0, 2))
    screen.getByRole('button', { name: "Plus d'actions pour piece-1.pdf" }).focus()
    await userEvent.keyboard('{Enter}')
    ;(await screen.findByRole('menuitem', { name: 'Déplacer vers…' })).focus()
    await userEvent.keyboard('{Enter}')
    expect(await screen.findByRole('button', { name: 'Docs (dossier actuel)' })).toBeDisabled()
    screen.getByRole('button', { name: 'Photos' }).focus()
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(gedApi.operationsLot).toHaveBeenCalledWith({ documents: [30], operation: 'deplacer', params: { folder: 6 } }))
    const annonce = toast.success.mock.lastCall
    expect(annonce[0]).toBe('« piece-1.pdf » est maintenant dans « Photos ».')
    await annonce[1].action.onClick()
    expect(gedApi.operationsLot).toHaveBeenLastCalledWith({ documents: [30], operation: 'deplacer', params: { folder: 5 } })

    // Ouverture, déplacement, annulation : trois lectures du dossier, avant la quatrième.
    await waitFor(() => expect(gedApi.getDocuments).toHaveBeenCalledTimes(3))
    await gedApi.getDocuments.mock.results[2].value
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    gedApi.getDocuments.mockResolvedValue(ok([DOCS[1]]))
    screen.getByRole('button', { name: "Plus d'actions pour piece-1.pdf" }).focus()
    await userEvent.keyboard('{Enter}')
    ;(await screen.findByRole('menuitem', { name: 'Mettre à la corbeille' })).focus()
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(screen.queryByRole('button', { name: 'piece-1.pdf' })).toBeNull())
    await waitFor(() => expect(screen.getByRole('button', { name: 'piece-2.pdf' })).toHaveFocus())
  })

  it('DT-48 — un déplacement refusé dit pourquoi, le document reste', async () => {
    gedApi.operationsLot.mockResolvedValue({ data: { resultats: [], erreurs: [{ document: 30, erreur: 'Pièce comptable protégée.' }] } })
    await dossierDe(DOCS.slice(0, 1))
    await userEvent.click(screen.getByRole('button', { name: "Plus d'actions pour piece-1.pdf" }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Déplacer vers…' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Photos' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Pièce comptable protégée.'))
    expect(screen.getByRole('heading', { name: 'Déplacer vers…' })).toBeInTheDocument()
  })

  it('XGED14 — sélection + mise en corbeille par lot', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([
      { id: 8, nom: 'a.pdf', updated_at: '2026-06-01T10:00:00Z' },
      { id: 9, nom: 'b.pdf', updated_at: '2026-06-02T10:00:00Z' },
    ]))

    renderGed()
    await userEvent.click(await screen.findByText('Docs'))

    // Coche deux documents.
    await userEvent.click(await screen.findByRole('checkbox', { name: /Sélectionner a\.pdf/i }))
    await userEvent.click(screen.getByRole('checkbox', { name: /Sélectionner b\.pdf/i }))

    // La barre d'actions apparaît → mise en corbeille par lot.
    await userEvent.click(await screen.findByRole('button', { name: /Mettre en corbeille/i }))

    await waitFor(() => expect(gedApi.operationsLot).toHaveBeenCalledWith({
      documents: [8, 9], operation: 'corbeille',
    }))
  })

  it('DT-05 — mise à la corbeille : « Annuler » remet le document dans le dossier', async () => {
    const DOC = { id: 8, nom: 'a.pdf', updated_at: '2026-06-01T10:00:00Z' }
    const B = { id: 9, nom: 'b.pdf', updated_at: '2026-06-02T10:00:00Z' }
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([{ id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' }]))
    gedApi.getDocuments.mockResolvedValue(ok([DOC, B]))
    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    await screen.findByText('a.pdf')
    gedApi.getDocuments.mockResolvedValue(ok([B]))
    await dansMenu('a.pdf', 'Mettre à la corbeille')
    await waitFor(() => expect(screen.queryByText('a.pdf')).toBeNull())
    const [message, options] = toast.success.mock.calls.at(-1)
    expect(message).toContain('a.pdf')
    expect(options.action.label).toBe('Annuler')
    gedApi.getDocuments.mockResolvedValue(ok([DOC, B]))
    await options.action.onClick()
    expect(gedApi.restaurerCorbeille).toHaveBeenCalledWith(8)
    expect(await screen.findByText('a.pdf')).toBeInTheDocument()

    // Par lot : seuls les documents vraiment partis sont proposés au retour.
    gedApi.restaurerCorbeille.mockClear()
    gedApi.operationsLot.mockResolvedValueOnce(ok({ resultats: [{ document: 9 }], erreurs: [{ document: 8 }] }))
    await userEvent.click(screen.getByRole('checkbox', { name: /Sélectionner a\.pdf/i }))
    await userEvent.click(screen.getByRole('checkbox', { name: /Sélectionner b\.pdf/i }))
    await userEvent.click(await screen.findByRole('button', { name: /Mettre en corbeille/i }))
    await waitFor(() => expect(toast.success.mock.calls.at(-1)[0]).toContain('1 document(s)'))
    await toast.success.mock.calls.at(-1)[1].action.onClick()
    expect(gedApi.restaurerCorbeille.mock.calls).toEqual([[9]])
  })

  it('renomme le dossier sélectionné', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([]))
    gedApi.renameDossier.mockResolvedValue(ok({ id: 5, nom: 'Archives' }))

    renderGed()
    await userEvent.click(await screen.findByText('Docs'))

    await userEvent.click(await screen.findByRole('button', { name: /Renommer/i }))
    const dialog = await screen.findByRole('dialog')
    const field = within(dialog).getByLabelText('Nom du dossier')
    await userEvent.clear(field)
    await userEvent.type(field, 'Archives')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Valider' }))

    await waitFor(() => expect(gedApi.renameDossier).toHaveBeenCalledWith(5, 'Archives'))
  })

  it("le dialogue dossier saisit et relit l'alias e-mail", async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Compta', cabinet: 1, parent: null, path: '/5/', alias_email: '' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([]))
    gedApi.updateDossier.mockResolvedValue(ok({
      id: 5, nom: 'Compta', cabinet: 1, parent: null, path: '/5/', alias_email: 'compta',
    }))

    renderGed()
    await userEvent.click(await screen.findByText('Compta'))
    await userEvent.click(await screen.findByRole('button', { name: /Renommer/i }))
    let dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Alias e-mail du dossier'), 'compta')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Valider' }))
    await waitFor(() => expect(gedApi.updateDossier).toHaveBeenCalledWith(5, {
      nom: 'Compta', alias_email: 'compta',
    }))

    // Réouverture : l'alias est relu depuis la réponse du serveur.
    await userEvent.click(await screen.findByRole('button', { name: /Renommer/i }))
    dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText('Alias e-mail du dossier')).toHaveValue('compta')
  })

  it('ERR-QAH-GED-RENAME-STALE-HEADER — le panneau de droite reflète le nouveau nom SANS re-clic', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    // La liste des dossiers reste volontairement PÉRIMÉE (toujours « Docs ») pour
    // prouver que le nouveau nom vient bien de la réponse PATCH fusionnée dans
    // `selected`, pas d'un futur rechargement de l'arbre.
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([]))
    gedApi.renameDossier.mockResolvedValue(ok({ id: 5, nom: 'Archives', cabinet: 1, parent: null, path: '/5/' }))

    renderGed()
    await userEvent.click(await screen.findByText('Docs'))

    // AVANT renommage : le panneau de droite affiche l'ancien nom (titre +
    // état vide « Dossier « Docs » »).
    expect(await screen.findByText('Dossier « Docs »')).toBeInTheDocument()

    await userEvent.click(await screen.findByRole('button', { name: /Renommer/i }))
    const dialog = await screen.findByRole('dialog')
    const field = within(dialog).getByLabelText('Nom du dossier')
    await userEvent.clear(field)
    await userEvent.type(field, 'Archives')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Valider' }))

    await waitFor(() => expect(gedApi.renameDossier).toHaveBeenCalledWith(5, 'Archives'))
    // APRÈS renommage, SANS re-cliquer le dossier : titre + état vide affichent
    // déjà le nouveau nom.
    expect(await screen.findByText('Dossier « Archives »')).toBeInTheDocument()
    expect(screen.queryByText('Dossier « Docs »')).not.toBeInTheDocument()
  })

  it('WIR204 — télécharge un ZIP de la sélection (wrapper dédié, jamais operationsLot)', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([
      { id: 8, nom: 'a.pdf', updated_at: '2026-06-01T10:00:00Z' },
      { id: 9, nom: 'b.pdf', updated_at: '2026-06-02T10:00:00Z' },
    ]))

    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('checkbox', { name: /Sélectionner a\.pdf/i }))

    await userEvent.click(await screen.findByRole('button', { name: /Télécharger \(\.zip\)/i }))

    await waitFor(() => expect(gedApi.telechargerZipLot).toHaveBeenCalledWith([8]))
    expect(gedApi.operationsLot).not.toHaveBeenCalled()
  })

  it('GED15 — restaure une version antérieure depuis l’écran de versions', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([
      { id: 8, nom: 'facture.pdf', version_count: 2, updated_at: '2026-06-01T10:00:00Z' },
    ]))
    gedApi.getVersions.mockResolvedValue(ok([
      { id: 22, version: 1, mime: 'application/pdf', filename: 'facture.pdf', created_at: '2026-05-01T09:00:00Z' },
      { id: 23, version: 2, mime: 'application/pdf', filename: 'facture.pdf', created_at: '2026-06-01T09:00:00Z' },
    ]))

    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('button', { name: 'facture.pdf' }))
    await waitFor(() => expect(gedApi.getVersions).toHaveBeenCalledWith(expect.objectContaining({ document: 8 })))

    await userEvent.click(await screen.findByRole('button', { name: /^Versions…$/i }))
    await userEvent.click(await screen.findByRole('button', { name: /^Restaurer$/i }))

    await waitFor(() => expect(gedApi.restaurerVersionDocument).toHaveBeenCalledWith(8, 22))
  })

  it("Échap sur Versions puis sur l'aperçu : aucune erreur", async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([
      { id: 8, nom: 'facture.pdf', version_count: 2, updated_at: '2026-06-01T10:00:00Z' },
    ]))
    gedApi.getVersions.mockResolvedValue(ok([
      { id: 22, version: 1, mime: 'application/pdf', filename: 'facture.pdf', created_at: '2026-05-01T09:00:00Z' },
      { id: 23, version: 2, mime: 'application/pdf', filename: 'facture.pdf', created_at: '2026-06-01T09:00:00Z' },
    ]))
    const erreurs = vi.spyOn(console, 'error').mockImplementation(() => {})

    renderGed(AUTH_DIRECTEUR)
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('button', { name: 'facture.pdf' }))
    await userEvent.click(await screen.findByRole('button', { name: /^Versions…$/i }))
    await screen.findByText('Versions du document')

    // Deux Échap enchaînés sans attendre le rendu (geste clavier réel).
    await userEvent.keyboard('{Escape}{Escape}')
    await waitFor(() => expect(screen.queryByText('Versions du document')).toBeNull())
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Versions…$/i })).toBeNull())

    expect(screen.getAllByText('Docs').length).toBeGreaterThan(0)
    const typeErrors = erreurs.mock.calls.flat().filter((m) => /TypeError|Cannot read properties/.test(String(m)))
    expect(typeErrors).toEqual([])
    erreurs.mockRestore()
  })

  it('XGED14 — étiquette la sélection par lot et affiche le rapport d’erreurs', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([
      { id: 8, nom: 'a.pdf', updated_at: '2026-06-01T10:00:00Z' },
      { id: 9, nom: 'b.pdf', updated_at: '2026-06-02T10:00:00Z' },
    ]))
    gedApi.getTags.mockResolvedValue(ok([{ id: 3, nom: 'Urgent' }]))
    gedApi.operationsLot.mockResolvedValueOnce({ data: {
      resultats: [{ document: 8, ok: true }],
      erreurs: [{ document: 9, erreur: 'Document archivé légalement.' }],
    } })

    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('checkbox', { name: /Sélectionner a\.pdf/i }))
    await userEvent.click(screen.getByRole('checkbox', { name: /Sélectionner b\.pdf/i }))

    await userEvent.click(await screen.findByRole('button', { name: /Étiqueter \/ Déplacer…/i }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Étiquette' }))
    await userEvent.click(within(await screen.findByRole('listbox')).getByText('Urgent'))
    await userEvent.click(within(dialog).getByRole('button', { name: /^Appliquer$/i }))

    await waitFor(() => expect(gedApi.operationsLot).toHaveBeenCalledWith({
      documents: [8, 9], operation: 'tagger', params: { tag: 3 },
    }))
    expect(await within(dialog).findByText(/Document archivé légalement\./)).toBeInTheDocument()
  })

  it('WIR249 — importe un lot en masse (CSV) dans le dossier courant', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([]))

    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('button', { name: /Importer \(CSV\)/i }))

    const dialog = await screen.findByRole('dialog')
    const csvFile = new File(['nom,fichier\na,a.pdf'], 'meta.csv', { type: 'text/csv' })
    await userEvent.upload(within(dialog).getByLabelText(/Fichier CSV de métadonnées/i), csvFile)
    await userEvent.click(within(dialog).getByRole('button', { name: /^Importer$/i }))

    await waitFor(() => expect(gedApi.importerEnMasse).toHaveBeenCalledTimes(1))
    const call = gedApi.importerEnMasse.mock.calls[0][0]
    expect(call.folder).toBe(5)
    expect(call.csv).toBe(csvFile)
    expect(call.zip).toBeUndefined()
  })

  it('WIR249 — extrait l’OCR d’un document depuis le menu « Plus d’actions »', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([
      { id: 8, nom: 'cin.pdf', updated_at: '2026-06-01T10:00:00Z' },
    ]))

    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('button', { name: /Plus d'actions pour cin\.pdf/i }))
    await userEvent.click(await screen.findByText('Lire le texte du scan (OCR)'))

    await waitFor(() => expect(gedApi.ocrPiece).toHaveBeenCalledWith(8))
  })

  it('OCR inactif affiche OCR non configuré', async () => {
    gedApi.ocrPiece.mockResolvedValueOnce({
      data: { document: {}, metadonnees: {}, ocr_enabled: false },
    })
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([
      { id: 8, nom: 'cin.pdf', updated_at: '2026-06-01T10:00:00Z' },
    ]))

    renderGed()
    expect(screen.queryByPlaceholderText(/texte OCR/)).toBeNull()
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('button', { name: /Plus d'actions pour cin\.pdf/i }))
    await userEvent.click(await screen.findByText('Lire le texte du scan (OCR)'))

    await waitFor(() => expect(toast.message).toHaveBeenCalledWith(
      'OCR non configuré — aucune extraction faite.'))
    expect(toast.success).not.toHaveBeenCalledWith('OCR effectué — aucune métadonnée reconnue.')
  })

  it('WIR249 — pose puis lève le verrou d’avertissement (ZGED9, distinct du check-out)', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValueOnce(ok([
      { id: 8, nom: 'plan.pdf', est_verrouille_avertissement: false, updated_at: '2026-06-01T10:00:00Z' },
    ])).mockResolvedValue(ok([
      { id: 8, nom: 'plan.pdf', est_verrouille_avertissement: true, updated_at: '2026-06-01T10:00:00Z' },
    ]))

    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('button', { name: /Plus d'actions pour plan\.pdf/i }))
    await userEvent.click(await screen.findByText('Avertir : ne pas modifier'))

    await waitFor(() => expect(gedApi.verrouillerDocument).toHaveBeenCalledWith(8))

    // Après rechargement, la ligne le dit à tous, et le libellé bascule.
    expect(await screen.findByText('Ne pas modifier')).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: /Plus d'actions pour plan\.pdf/i }))
    await userEvent.click(await screen.findByText("Retirer l'avertissement"))

    await waitFor(() => expect(gedApi.deverrouillerDocument).toHaveBeenCalledWith(8))
  })

  it('WIR249 — fait avancer le cycle de vie documentaire (GED17, séparé de STAGES.py)', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([
      {
        id: 8, nom: 'devis.pdf', statut: 'brouillon', statut_display: 'Brouillon',
        transitions_autorisees: ['revue'], updated_at: '2026-06-01T10:00:00Z',
      },
    ]))

    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('button', { name: /Plus d'actions pour devis\.pdf/i }))
    await userEvent.click(await screen.findByText('Cycle de vie…'))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Brouillon')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'En revue' }))

    await waitFor(() => expect(gedApi.cycleVieDocument).toHaveBeenCalledWith(8, 'revue'))
  })

  it('WIR249 — ouvre l’éditeur Office dans un nouvel onglet', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([
      { id: 8, nom: 'contrat.docx', updated_at: '2026-06-01T10:00:00Z' },
    ]))
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => {})

    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('button', { name: /Plus d'actions pour contrat\.docx/i }))
    await userEvent.click(await screen.findByText("Ouvrir dans l'éditeur (Office)"))

    await waitFor(() => expect(gedApi.officeOuvrir).toHaveBeenCalledWith(8))
    expect(openSpy).toHaveBeenCalledWith('https://office.example/edit/8', '_blank', 'noopener')
    openSpy.mockRestore()
  })

  it('Office et OCR non branchés sur le serveur : ni entrée de menu, ni assistant', async () => {
    gedApi.getOutils.mockResolvedValueOnce(ok({ office: false, ocr: false, assistant: false }))
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([{ id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' }]))
    gedApi.getDocuments.mockResolvedValue(ok([{ id: 8, nom: 'contrat.docx', updated_at: '2026-06-01T10:00:00Z' }]))
    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('button', { name: /Plus d'actions pour contrat\.docx/i }))
    expect(await screen.findByText('Nouvelle version…')).toBeInTheDocument()
    expect(screen.queryByText(/Office|OCR|Assistant documentaire/)).toBeNull()
  })

  it("ADRG23 — sans `ged_gerer` : aucun téléversement ni renommer ni corbeille ; avec : tous présents", async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([
      { id: 8, nom: 'a.pdf', updated_at: '2026-06-01T10:00:00Z' },
    ]))
    const gestes = [/^Téléverser$/, /^Renommer$/, /^Déplacer$/, /Lien de dépôt/, /Nouvelle armoire/,
      /^Partager a\.pdf$/]

    const vue = renderGed(AUTH_VIEWER)
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(await screen.findByRole('checkbox', { name: /Sélectionner a\.pdf/i }))
    for (const nom of gestes) expect(screen.queryByRole('button', { name: nom })).toBeNull()
    expect(screen.queryByRole('button', { name: /Mettre en corbeille/ })).toBeNull()
    // Lecture ouverte à tout rôle : ZIP. ADRG75 — extraction et verrou
    // exigent `ged_gerer` (cas dédié ci-dessous).
    expect(screen.getByRole('button', { name: /Télécharger \(\.zip\)/ })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Plus d'actions pour a\.pdf/i }))
    for (const geste of ['Nouvelle version…', 'Mettre à la corbeille', 'Lier à une fiche…', /^Réserver/]) expect(screen.queryByText(geste)).toBeNull()
    expect(screen.queryByText('Cycle de vie…')).toBeNull()
    vue.unmount()

    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    for (const nom of gestes) expect(await screen.findByRole('button', { name: nom })).toBeInTheDocument()
  })

  it('ADRG75 — Viewer sans boutons de verrou ; lever un verrou posé reste offert', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([
      { id: 8, nom: 'a.pdf', is_locked: false, est_verrouille_avertissement: false, updated_at: '2026-06-01T10:00:00Z' },
      { id: 9, nom: 'b.pdf', is_locked: false, est_verrouille_avertissement: true, updated_at: '2026-06-01T10:00:00Z' },
    ]))

    const vue = renderGed(AUTH_VIEWER)
    await userEvent.click(await screen.findByText('Docs'))
    await screen.findByRole('button', { name: /Plus d'actions pour a\.pdf/i })
    await userEvent.click(screen.getByRole('button', { name: /Plus d'actions pour a\.pdf/i }))
    expect(screen.queryByText('Avertir : ne pas modifier')).toBeNull()
    await userEvent.keyboard('{Escape}')
    await userEvent.click(screen.getByRole('button', { name: /Plus d'actions pour b\.pdf/i }))
    expect(await screen.findByText("Retirer l'avertissement")).toBeInTheDocument()
    vue.unmount()

    renderGed()
    await userEvent.click(await screen.findByText('Docs'))
    await userEvent.click(screen.getByRole('button', { name: /Plus d'actions pour a\.pdf/i }))
    expect(await screen.findByText('Avertir : ne pas modifier')).toBeInTheDocument()
  })

  it('ADRG89 — sans ged_gouvernance : pas de Caviarder ; le Directeur le voit', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([
      { id: 5, nom: 'Docs', cabinet: 1, parent: null, path: '/5/' },
    ]))
    gedApi.getDocuments.mockResolvedValue(ok([
      { id: 8, nom: 'facture.pdf', version_count: 1, updated_at: '2026-06-01T10:00:00Z' },
    ]))
    gedApi.getVersions.mockResolvedValue(ok([
      { id: 22, version: 1, mime: 'application/pdf', filename: 'facture.pdf' },
    ]))
    const ouvrirApercu = async () => {
      await userEvent.click(await screen.findByText('Docs'))
      await userEvent.click(await screen.findByRole('button', { name: 'facture.pdf' }))
      await screen.findByRole('button', { name: /Scinder…/i })
    }

    const vue = renderGed()
    await ouvrirApercu()
    expect(screen.queryByRole('button', { name: /Caviarder…/i })).toBeNull()
    vue.unmount()

    renderGed(AUTH_DIRECTEUR)
    await ouvrirApercu()
    expect(screen.getByRole('button', { name: /Caviarder…/i })).toBeInTheDocument()
  })

  it('FG352/XKB20/WIR249 — assistant documentaire (DocQA)', async () => {
    gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Cab' }]))
    gedApi.getDossiers.mockResolvedValue(ok([]))
    gedApi.docqa.mockResolvedValueOnce({ data: {
      enabled: true,
      results: [{ source: 'ged', document: 8, document_nom: 'Garantie.pdf',
        chunk_index: 0, texte: 'Garantie 10 ans sur les panneaux.', distance: 0.1 }],
    } })

    renderGed()
    await userEvent.click(await screen.findByRole('button', { name: /Assistant documentaire/i }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Votre question'), 'Quelle garantie ?')
    await userEvent.click(within(dialog).getByRole('button', { name: /^Chercher$/i }))

    await waitFor(() => expect(gedApi.docqa).toHaveBeenCalledWith({ q: 'Quelle garantie ?', k: 5 }))
    expect(await within(dialog).findByText('Garantie 10 ans sur les panneaux.')).toBeInTheDocument()
  })
})
