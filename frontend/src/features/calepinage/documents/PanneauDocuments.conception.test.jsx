import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { reponseContrat } from '../../../test/fixtures/contractSamples'

/* ============================================================================
   CALX28 — export/import du document de conception, section de `PanneauDocuments`.
   Nouveau fichier car : `PanneauDocuments.test.jsx` dépasserait la limite de 2 000 lignes après la fusion du lot 76.
   ========================================================================== */

vi.mock('../../../api/calepinageApi', () => ({
  default: {
    calepinages: {
      documents: vi.fn(),
      sorties: vi.fn(),
      exporterConception: vi.fn(),
      importerConception: vi.fn(),
      explications: vi.fn(() => Promise.resolve({ data: { entrees: [] } })),
      resultat: vi.fn(() => Promise.resolve({ data: null })),
    },
  },
}))
vi.mock('../../../utils/downloadBlob', () => ({ downloadBlob: vi.fn(), filenameFromResponse: vi.fn() }))

import calepinageApi from '../../../api/calepinageApi'
import { downloadBlob } from '../../../utils/downloadBlob'
import { PanneauDocuments } from './PanneauDocuments'

const servirInventaire = (variante = 'exemple') => {
  calepinageApi.calepinages.documents.mockResolvedValue(reponseContrat('calepinage', 'calepinage_documents', variante))
}
const rendre = (calepinageId = 1) => render(
  <MemoryRouter><PanneauDocuments calepinageId={calepinageId} /></MemoryRouter>,
)

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('PanneauDocuments — export/import du document de conception (CALX28)', () => {
  it('les deux boutons sont toujours visibles, HORS de l’inventaire (`disponible` ne les gouverne pas)', async () => {
    servirInventaire('exemple_vide') // tout le reste est indisponible ici

    rendre(2)

    expect(await screen.findByTestId('cal-doc-bouton-export-layout')).toBeEnabled()
    expect(screen.getByTestId('cal-doc-bouton-import-layout')).toBeEnabled()
  })

  it('exporter télécharge le document TEL QUEL en JSON', async () => {
    servirInventaire('exemple')
    calepinageApi.calepinages.exporterConception.mockResolvedValue({
      data: { roof_layout: { version: 2, zones: [] }, layout_hash: 'abc123', schema_version: 2 },
    })
    const utilisateur = userEvent.setup()

    rendre(1)
    await utilisateur.click(await screen.findByTestId('cal-doc-bouton-export-layout'))

    await waitFor(() => expect(downloadBlob).toHaveBeenCalledTimes(1))
    expect(calepinageApi.calepinages.exporterConception).toHaveBeenCalledWith(1)
    expect(downloadBlob.mock.calls[0][1]).toBe('conception-calepinage-1.json')
    const contenu = JSON.parse(await downloadBlob.mock.calls[0][0].text())
    expect(contenu.layout_hash).toBe('abc123')
  })

  it('importer un document valide confirme l’enregistrement', async () => {
    servirInventaire('exemple')
    calepinageApi.calepinages.importerConception.mockResolvedValue({
      data: { calepinage: 1, layout_hash: 'nouveau-hash', inchange: false },
    })
    const utilisateur = userEvent.setup()

    rendre(1)
    const document = { version: 2, zones: [] }
    const fichier = new File([JSON.stringify(document)], 'conception.json', { type: 'application/json' })
    await utilisateur.upload(await screen.findByTestId('cal-doc-fichier-import-layout'), fichier)

    await waitFor(() => {
      expect(screen.getByTestId('cal-doc-conception-confirmation'))
        .toHaveTextContent('Conception importée et enregistrée.')
    })
    expect(calepinageApi.calepinages.importerConception).toHaveBeenCalledWith(1, document)
  })

  // ACAL2062 (rejeu 15, défaut 3) — le serveur nomme l'endroit en mots (`io_layout._phrase_erreur_schema`), plus le chemin pointé.
  it('un document invalide nomme l’endroit du premier défaut en mots, sans chemin pointé, et n’écrase rien', async () => {
    servirInventaire('exemple')
    calepinageApi.calepinages.importerConception.mockRejectedValue({
      response: {
        status: 400,
        data: { 'zones.0.vertices': 'Document refusé : toit 1, sommets : trop peu de sommets.' },
      },
    })
    const utilisateur = userEvent.setup()

    rendre(1)
    const fichier = new File([JSON.stringify({ version: 2, zones: [{}] })], 'conception.json',
      { type: 'application/json' })
    await utilisateur.upload(await screen.findByTestId('cal-doc-fichier-import-layout'), fichier)

    await waitFor(() => {
      expect(screen.getByTestId('cal-doc-conception')).toHaveTextContent('Document refusé : toit 1, sommets')
    })
    expect(screen.getByTestId('cal-doc-conception')).not.toHaveTextContent(/zones\.0|\w\.\w|\[|_/)
    expect(screen.queryByTestId('cal-doc-conception-confirmation')).toBeNull()
    expect(downloadBlob).not.toHaveBeenCalled()
  })

  it('T4-X5-009 — un fichier sans toit n’écrase rien et ne remplace qu’après confirmation en mots', async () => {
    servirInventaire('exemple')
    const message = 'Ce fichier ne décrit aucun toit (ni contour ni pan) : l’importer effacerait le toit déjà '
      + 'dessiné. Rien n’a été enregistré.'
    calepinageApi.calepinages.importerConception
      .mockRejectedValueOnce({
        response: { status: 409, data: { roof_layout: message, confirmation_requise: true } },
      })
      .mockResolvedValueOnce({ data: { calepinage: 1, layout_hash: 'h2', inchange: false } })
    const utilisateur = userEvent.setup()

    rendre(1)
    const document = { version: 2, zones: [] }
    const fichier = new File([JSON.stringify(document)], 'conception.json', { type: 'application/json' })
    await utilisateur.upload(await screen.findByTestId('cal-doc-fichier-import-layout'), fichier)

    const avis = await screen.findByTestId('cal-doc-conception-remplacement')
    expect(avis).toHaveTextContent('Rien n’a été enregistré.')
    expect(avis).not.toHaveTextContent('confirmation_requise')
    expect(screen.queryByTestId('cal-doc-conception-confirmation')).toBeNull()

    await utilisateur.click(screen.getByTestId('cal-doc-bouton-remplacer-toit'))
    await waitFor(() => {
      expect(screen.getByTestId('cal-doc-conception-confirmation'))
        .toHaveTextContent('Conception importée et enregistrée.')
    })
    expect(calepinageApi.calepinages.importerConception).toHaveBeenLastCalledWith(
      1, { roof_layout: document, remplacer_toit: true })
    expect(screen.queryByTestId('cal-doc-conception-remplacement')).toBeNull()
  })

  it('un JSON illisible est refusé AVANT tout appel serveur, même régime d’erreur', async () => {
    servirInventaire('exemple')
    const utilisateur = userEvent.setup()

    rendre(1)
    const fichier = new File(['{ceci n\'est pas du JSON'], 'conception.json', { type: 'application/json' })
    await utilisateur.upload(await screen.findByTestId('cal-doc-fichier-import-layout'), fichier)

    await waitFor(() => {
      expect(screen.getByTestId('cal-doc-conception')).toHaveTextContent('JSON valide')
    })
    expect(calepinageApi.calepinages.importerConception).not.toHaveBeenCalled()
  })
})
