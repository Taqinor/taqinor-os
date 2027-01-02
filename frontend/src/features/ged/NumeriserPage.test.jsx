import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// XGED12 — écran « Numériser » : capture successive de photos (caméra ou
// injection directe via le mock CameraCapture), puis upload multipart de
// toutes les photos vers `assemblerPhotos` (assemblage PDF CÔTÉ SERVEUR,
// Pillow). On mocke `gedApi` (pas d'appel réseau réel) et `CameraCapture`
// (pas de vraie caméra en test) pour vérifier que l'écran appelle le bon
// endpoint avec les bonnes photos + le bon dossier.
vi.mock('../../api/gedApi', () => ({
  default: {
    getCabinets: vi.fn(),
    getDossiers: vi.fn(),
    assemblerPhotos: vi.fn(),
    // GED31/WIR249 — scan-lot (fichiers déjà numérisés, un document PAR fichier).
    scanLot: vi.fn(),
    deposerLotScansSepare: vi.fn(),
  },
}))

vi.mock('../../ui/Toaster', () => ({
  Toaster: () => null,
  toast: { success: vi.fn(), error: vi.fn() },
}))

// NTMOB12 — compression réelle dépend du décodage d'image (Image/canvas),
// non fiable en jsdom (aucun vrai décodeur) : passthrough identité, hors
// périmètre de ce test (couvert par prefs.test.jsx / CameraCapture.test.jsx).
vi.mock('../../pages/preferences/prefs', () => ({
  compressPhotoForUpload: vi.fn((f) => Promise.resolve(f)),
}))

// Simule la caméra : un clic sur « Prendre la photo » remet immédiatement un
// faux fichier JPEG au parent via `onCapture` — aucune vraie caméra requise.
vi.mock('../pwa/CameraCapture.jsx', () => ({
  default: ({ onCapture }) => (
    <button type="button" onClick={() => onCapture(
      new File(['fake-jpeg-bytes'], 'photo.jpg', { type: 'image/jpeg' }))}>
      Prendre la photo (mock)
    </button>
  ),
}))

import gedApi from '../../api/gedApi'
import { toast } from '../../ui/Toaster'
import NumeriserPage from './NumeriserPage.jsx'
import { RouterProvider, createMemoryRouter } from 'react-router-dom'
import ConfirmProvider from '../../providers/ConfirmProvider'

const ok = (data) => Promise.resolve({ data })

beforeEach(() => {
  vi.clearAllMocks()
  gedApi.getCabinets.mockResolvedValue(ok([{ id: 1, nom: 'Chantiers' }]))
  gedApi.getDossiers.mockResolvedValue(
    ok([{ id: 10, parent: null, nom: 'Numérisations', path: '/10/' }]))
  gedApi.assemblerPhotos.mockResolvedValue(ok({ id: 99, nom: 'Chantier X' }))
  // jsdom ne fournit pas createObjectURL/revokeObjectURL — l'écran les
  // utilise pour l'aperçu miniature de chaque page capturée.
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:fake')
  globalThis.URL.revokeObjectURL = vi.fn()
})

describe('NumeriserPage (XGED12)', () => {
  it('capture 3 photos puis assemble-les vers le dossier choisi', async () => {
    const user = userEvent.setup()
    render(<NumeriserPage />)

    // Le dossier se peuple après le chargement des cabinets/dossiers.
    await waitFor(() => expect(gedApi.getDossiers).toHaveBeenCalled())

    const openCamera = await screen.findByRole(
      'button', { name: /prendre la première photo/i })
    await user.click(openCamera)
    await user.click(screen.getByRole('button', { name: /prendre la photo \(mock\)/i }))

    // Deuxième et troisième photo : le bouton devient "Ajouter une photo".
    await user.click(screen.getByRole('button', { name: /ajouter une photo/i }))
    await user.click(screen.getByRole('button', { name: /prendre la photo \(mock\)/i }))
    await user.click(screen.getByRole('button', { name: /ajouter une photo/i }))
    await user.click(screen.getByRole('button', { name: /prendre la photo \(mock\)/i }))

    // Choisit le dossier de destination.
    const folderSelect = screen.getByLabelText(/choisir le dossier/i)
    await user.click(folderSelect)
    await user.click(await screen.findByText('Numérisations'))

    await user.type(screen.getByLabelText(/nom du document/i), 'Chantier X')

    const submit = screen.getByRole('button', { name: /assembler en pdf et classer \(3\)/i })
    await user.click(submit)

    await waitFor(() => expect(gedApi.assemblerPhotos).toHaveBeenCalledTimes(1))
    const call = gedApi.assemblerPhotos.mock.calls[0][0]
    expect(call.folder).toBe(10)
    expect(call.photos).toHaveLength(3)
    expect(call.nom).toBe('Chantier X')
  })

  it("désactive l'assemblage tant qu'aucune photo n'est capturée", async () => {
    render(<NumeriserPage />)
    await waitFor(() => expect(gedApi.getDossiers).toHaveBeenCalled())
    const submit = screen.getByRole('button', { name: /assembler en pdf et classer \(0\)/i })
    expect(submit).toBeDisabled()
  })

  it('permet de supprimer une photo capturée avant l’envoi', async () => {
    const user = userEvent.setup()
    render(<NumeriserPage />)
    await waitFor(() => expect(gedApi.getDossiers).toHaveBeenCalled())

    await user.click(await screen.findByRole(
      'button', { name: /prendre la première photo/i }))
    await user.click(screen.getByRole('button', { name: /prendre la photo \(mock\)/i }))

    expect(screen.getByRole('button', { name: /assembler en pdf et classer \(1\)/i }))
      .toBeInTheDocument()

    // Au téléphone : 44 px, écartés, et nommés.
    for (const nom of ['Pivoter la page 1', 'Supprimer la page 1']) {
      expect(screen.getByRole('button', { name: nom })).toHaveClass('size-11')
    }
    expect(screen.getByRole('button', { name: 'Pivoter la page 1' }).parentElement)
      .toHaveClass('justify-between')
    await user.click(screen.getByRole('button', { name: 'Supprimer la page 1' }))

    expect(screen.getByRole('button', { name: /assembler en pdf et classer \(0\)/i }))
      .toBeInTheDocument()
  })

  // VX42 — FAB terrain : un raccourci flottant vers la caméra, au libellé
  // DISTINCT du bouton inline (deux boutons identiques peuvent coexister à
  // l'écran ; un `getByRole` ciblé sur l'un ne doit jamais matcher l'autre).
  it('propose un FAB « Photo (caméra) » distinct du bouton inline, masqué tant que la caméra est ouverte', async () => {
    const user = userEvent.setup()
    render(<NumeriserPage />)
    await waitFor(() => expect(gedApi.getDossiers).toHaveBeenCalled())

    const fab = await screen.findByRole('button', { name: 'Photo (caméra)' })
    expect(screen.getByRole('button', { name: /prendre la première photo/i })).toBeInTheDocument()

    await user.click(fab)
    // La caméra (mock) est maintenant ouverte : le FAB comme le bouton inline
    // s'effacent au profit du flux de capture.
    expect(screen.queryByRole('button', { name: 'Photo (caméra)' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /prendre la photo \(mock\)/i })).toBeInTheDocument()
  })

  // GED31/WIR249 — import de fichiers déjà numérisés (un document PAR
  // fichier, distinct de l'assemblage caméra ci-dessus).
  it('GED31 — importe un lot de fichiers déjà numérisés vers le dossier choisi', async () => {
    const user = userEvent.setup()
    gedApi.scanLot.mockResolvedValue(ok({
      documents: [{ id: 1, nom: 'a.pdf' }, { id: 2, nom: 'b.pdf' }], erreurs: [],
    }))
    render(<NumeriserPage />)
    await waitFor(() => expect(gedApi.getDossiers).toHaveBeenCalled())

    const folderSelect = screen.getByLabelText(/choisir le dossier/i)
    await user.click(folderSelect)
    await user.click(await screen.findByText('Numérisations'))

    const fileA = new File(['%PDF-a'], 'a.pdf', { type: 'application/pdf' })
    const fileB = new File(['%PDF-b'], 'b.pdf', { type: 'application/pdf' })
    await user.upload(screen.getByLabelText('Fichiers à numériser'), [fileA, fileB])

    await user.click(screen.getByRole('button', { name: /^Importer \(2\)$/i }))

    await waitFor(() => expect(gedApi.scanLot).toHaveBeenCalledTimes(1))
    const call = gedApi.scanLot.mock.calls[0][0]
    expect(call.folder).toBe(10)
    expect(call.files).toHaveLength(2)
  })

  it('dossiers sur deux pages', async () => {
    const user = userEvent.setup()
    const dossiers = Array.from({ length: 56 }, (_, i) => ({
      id: 300 + i, parent: null, nom: `Dossier ${i + 1}`, path: `/${300 + i}/`,
    }))
    gedApi.getDossiers.mockImplementation((params = {}) => {
      const page = params.page || 1
      const debut = (page - 1) * 50
      return Promise.resolve({ data: {
        count: dossiers.length,
        next: debut + 50 < dossiers.length ? `?page=${page + 1}` : null,
        results: dossiers.slice(debut, debut + 50),
      } })
    })
    render(<NumeriserPage />)
    await waitFor(() => expect(gedApi.getDossiers).toHaveBeenCalledWith(
      expect.objectContaining({ page: 2 })))
    await user.click(screen.getByLabelText(/choisir le dossier/i))
    expect(await screen.findByText('Dossier 56')).toBeInTheDocument()
  })

  it('lot séparé appelle deposer-lot-scans-separe', async () => {
    const user = userEvent.setup()
    gedApi.deposerLotScansSepare.mockResolvedValue(ok({
      documents: [{ id: 1, nom: 'Scan 1' }, { id: 2, nom: 'Scan 2' }],
    }))
    render(<NumeriserPage />)
    await waitFor(() => expect(gedApi.getDossiers).toHaveBeenCalled())
    await user.click(screen.getByLabelText(/choisir le dossier/i))
    await user.click(await screen.findByText('Numérisations'))

    const images = [1, 2, 3, 4, 5].map(
      (i) => new File([`img${i}`], `p${i}.png`, { type: 'image/png' }))
    await user.upload(screen.getByLabelText('Fichiers à numériser'), images)
    await user.click(screen.getByLabelText(/Séparer par page blanche/i))
    await user.click(screen.getByRole('button', { name: /^Importer \(5\)$/i }))

    await waitFor(() => expect(gedApi.deposerLotScansSepare).toHaveBeenCalledTimes(1))
    const call = gedApi.deposerLotScansSepare.mock.calls[0][0]
    expect(call.folder).toBe(10)
    expect(call.files).toHaveLength(5)
    expect(gedApi.scanLot).not.toHaveBeenCalled()
    expect(toast.success).toHaveBeenCalledWith('2 documents créés.')
  })

  it('GED31 — désactive l’import tant qu’aucun fichier ou dossier n’est choisi', async () => {
    render(<NumeriserPage />)
    await waitFor(() => expect(gedApi.getDossiers).toHaveBeenCalled())
    const submit = screen.getByRole('button', { name: /^Importer \(0\)$/i })
    expect(submit).toBeDisabled()
  })

  it('photos non classées : quitter l’écran pose la question, « Rester » les garde', async () => {
    const user = userEvent.setup()
    const routeur = createMemoryRouter([
      { path: '/ged/numeriser', element: <NumeriserPage /> },
      { path: '/ged', element: <p>Bibliothèque</p> },
    ], { initialEntries: ['/ged/numeriser'] })
    render(<ConfirmProvider><RouterProvider router={routeur} /></ConfirmProvider>)
    await user.click(await screen.findByRole('button', { name: /prendre la première photo/i }))
    await user.click(screen.getByRole('button', { name: /prendre la photo \(mock\)/i }))

    // Fermer ou recharger la page est retenu.
    const fermeture = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(fermeture)
    expect(fermeture.defaultPrevented).toBe(true)

    act(() => { routeur.navigate('/ged') })
    expect(await screen.findByText(/photos ne sont pas encore classées/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Rester sur la page' }))
    expect(screen.getByRole('button', { name: /assembler en pdf et classer \(1\)/i })).toBeInTheDocument()

    // Sans photo, on part sans question.
    await user.click(screen.getByRole('button', { name: /tout effacer/i }))
    await act(() => routeur.navigate('/ged'))
    expect(await screen.findByText('Bibliothèque')).toBeInTheDocument()
  })

  it.each([
    ['un accepté, un refusé', 1, '1 document importé, 1 fichier refusé.'],
    ['tout refusé (réponse 400)', 0, 'Aucun document importé, 1 fichier refusé.'],
  ])('import : %s — le refusé est nommé, avec sa raison, et reste choisi', async (_cas, recus, bilan) => {
    const user = userEvent.setup()
    const data = {
      documents: recus ? [{ id: 1, nom: 'a.pdf' }] : [],
      erreurs: [{ rang: recus, filename: 'tableau.xlsx', detail: 'Format non supporté (PDF, PNG, JPEG ou WebP uniquement).' }],
    }
    if (recus) gedApi.scanLot.mockResolvedValue(ok(data))
    else gedApi.scanLot.mockRejectedValue({ response: { status: 400, data } })
    render(<NumeriserPage />)
    await waitFor(() => expect(gedApi.getDossiers).toHaveBeenCalled())
    await user.click(screen.getByLabelText(/choisir le dossier/i))
    await user.click(await screen.findByText('Numérisations'))
    const fichiers = [new File(['x'], 'tableau.xlsx')]
    // Deux fichiers du même nom : seul le refusé reste.
    if (recus) fichiers.unshift(new File(['%PDF'], 'tableau.xlsx'))
    await user.upload(screen.getByLabelText('Fichiers à numériser'), fichiers)
    await user.click(screen.getByRole('button', { name: /^Importer \(\d\)$/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent(bilan)
    expect(screen.getByText(/tableau\.xlsx/).closest('li'))
      .toHaveTextContent('Format non supporté')
    // Le geste pour réessayer est toujours là, sur le seul fichier refusé.
    await user.click(screen.getByRole('button', { name: /^Importer \(1\)$/ }))
    await waitFor(() => expect(gedApi.scanLot).toHaveBeenCalledTimes(2))
    expect(gedApi.scanLot.mock.calls[1][0].files).toEqual([fichiers.at(-1)])
  })
})
