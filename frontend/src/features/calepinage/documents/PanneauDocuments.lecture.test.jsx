/* Lot 69 — une lecture en échec sur l'écran Documents se dit, avec « Réessayer » ; ce qui était lu reste affiché.
   Charges utiles : les échantillons de contrat committés (PACT10). */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { reponseContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/calepinageApi', () => ({
  default: {
    calepinages: {
      documents: vi.fn(),
      sorties: vi.fn(),
      resultat: vi.fn(),
      schemaUnifilaire: vi.fn(),
      apercuDocument: vi.fn(() => Promise.resolve({ data: '' })),
      telechargerSortie: vi.fn(() => Promise.resolve({ data: null })),
      sldPdf: vi.fn(() => Promise.resolve({ data: null })),
      pretAEnvoyer: vi.fn(() => Promise.resolve({ data: null })),
      explications: vi.fn(() => Promise.resolve({ data: { entrees: [] } })),
    },
  },
}))
vi.mock('./premierePagePdf', () => ({ default: vi.fn(() => Promise.resolve(null)) }))

import calepinageApi from '../../../api/calepinageApi'
import { annoncerDevisGenere } from '../atelier/contexteAtelier'
import { PanneauDocuments } from './PanneauDocuments'

const api = calepinageApi.calepinages
const inventaire = () => reponseContrat('calepinage', 'calepinage_documents', 'exemple')
const sorties = () => reponseContrat('calepinage', 'calepinage_sorties', 'exemple')
const rendre = (guide = true) => render(<MemoryRouter><PanneauDocuments calepinageId={1} guide={guide} /></MemoryRouter>)

beforeEach(() => {
  vi.clearAllMocks()
  api.documents.mockResolvedValue(inventaire())
  api.sorties.mockResolvedValue(sorties())
  api.resultat.mockResolvedValue({ data: null })
  api.schemaUnifilaire.mockResolvedValue({ data: { svg: null } })
})
afterEach(cleanup)

describe('Documents — inventaire relu en échec', () => {
  it.each([['guidée', true, 'cal-docs-liste'], ['expert', false, 'cal-doc-panneau']])(
    'vue %s : le contenu reste, « pas à jour » et « Réessayer » relisent', async (_nom, guide, contenu) => {
      rendre(guide)
      await screen.findByTestId(contenu)
      expect(screen.queryByTestId('cal-doc-perime')).toBeNull()
      api.documents.mockRejectedValueOnce(new Error('500'))
      act(() => annoncerDevisGenere(1))
      const avis = await screen.findByTestId('cal-doc-perime')
      expect(avis).toHaveTextContent('Affichage pas à jour')
      expect(screen.getByTestId(contenu)).toBeInTheDocument()
      const avant = api.documents.mock.calls.length
      fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
      await waitFor(() => expect(screen.queryByTestId('cal-doc-perime')).toBeNull())
      expect(api.documents.mock.calls.length).toBeGreaterThan(avant)
    })
})

describe('Documents — inventaire des plans et exports en échec', () => {
  it.each([['guidée', true], ['expert', false]])('vue %s : premier échec dit, avec « Réessayer » qui relit', async (_nom, guide) => {
    api.sorties.mockRejectedValueOnce(new Error('500'))
    rendre(guide)
    const avis = await screen.findByTestId('cal-doc-sorties-illisibles')
    expect(avis).toHaveTextContent('La liste des plans et exports n’a pas pu être lue')
    expect(screen.queryByText(/rechargez la page/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.queryByTestId('cal-doc-sorties-illisibles')).toBeNull())
    expect(api.sorties).toHaveBeenCalledTimes(2)
  })

  it('relecture ratée : les cartes restent, dites « pas à jour »', async () => {
    rendre()
    await waitFor(() => expect(screen.getAllByTestId('cal-docs-carte')).toHaveLength(5))
    api.sorties.mockRejectedValueOnce(new Error('500'))
    act(() => annoncerDevisGenere(1))
    expect(await screen.findByTestId('cal-doc-sorties-illisibles')).toHaveTextContent('Affichage pas à jour')
    expect(screen.getAllByTestId('cal-docs-carte')).toHaveLength(5)
  })
})

describe('Documents — schéma et résultat non lus', () => {
  const enAttente = () => {
    const r = inventaire()
    r.data.documents = r.data.documents.map((d) => (d.code === 'plan_cablage'
      ? { ...d, disponible: false, manque: [{ champ: 'resultat', libelle: 'Calcul', ou_saisir: '' }] } : d))
    return r
  }

  it('schéma : un échec de lecture se dit (pas « non dessiné » en silence), « Réessayer » relit', async () => {
    api.documents.mockResolvedValue(enAttente())
    api.schemaUnifilaire.mockRejectedValueOnce(new Error('500')).mockResolvedValue({ data: { svg: '<svg/>' } })
    rendre()
    const avis = await screen.findByTestId('cal-doc-schema-illisible')
    expect(avis).toHaveTextContent('Le schéma électrique n’a pas pu être lu')
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.queryByTestId('cal-doc-schema-illisible')).toBeNull())
    await waitFor(() => expect(screen.getByTestId('cal-docs-pastille-schema')).toHaveTextContent('Prêt'))
  })

  it('résultat : un échec de lecture se dit, « Réessayer » relit', async () => {
    api.resultat.mockRejectedValueOnce(new Error('500'))
    rendre()
    const avis = await screen.findByTestId('cal-doc-resultat-illisible')
    expect(avis).toHaveTextContent('Le résultat du calcul n’a pas pu être lu')
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.queryByTestId('cal-doc-resultat-illisible')).toBeNull())
    expect(api.resultat).toHaveBeenCalledTimes(2)
  })
})
