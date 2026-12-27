import { describe, it, expect, vi } from 'vitest'
import { render, renderHook, act, waitFor } from '@testing-library/react'
import contrat from '../../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_moi.json'
import api from '../../../api/axios'
import usePriseEnMain, { relirePriseEnMain, useRelireApresEnvoi } from './usePriseEnMain'
import { lirePriseEnMain, signalerOuverture } from './priseEnMainApi'
import PdfPreviewBody from '../../ventes/PdfPreviewBody'

vi.mock('./priseEnMainApi', () => ({
  lirePriseEnMain: vi.fn(),
  signalerOuverture: vi.fn(() => Promise.resolve()),
}))
// PDF.js : la page ne se dessine que quand l'essai le dit.
const pdf = vi.hoisted(() => ({ dessiner: null }))
vi.mock('pdfjs-dist/build/pdf.worker.min.mjs?worker', () => ({ default: class {} }))
vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: {},
  getDocument: () => ({
    promise: Promise.resolve({
      numPages: 1,
      destroy: () => {},
      getPage: async () => ({
        getViewport: () => ({ width: 600, height: 800 }),
        render: () => ({ promise: new Promise((r) => { pdf.dessiner = r }) }),
      }),
    }),
  }),
}))

describe('Prise en main : une coche se voit partout', () => {
  it('le geste coché par l’écran fait relire aussi la carte et l’aide posées ailleurs', async () => {
    const cle = contrat.exemple.paliers[0].gestes.find((g) => g.etat === 'a_faire').cle
    const lireAide = vi.fn(() => Promise.resolve(contrat.exemple))
    const lireCarte = vi.fn(() => Promise.resolve(contrat.exemple))
    renderHook(() => usePriseEnMain(lireAide))
    await waitFor(() => expect(lireAide).toHaveBeenCalledTimes(1))
    renderHook(() => usePriseEnMain(lireCarte, cle))
    await waitFor(() => expect(signalerOuverture).toHaveBeenCalledWith(cle))
    await waitFor(() => expect(lireAide).toHaveBeenCalledTimes(2))
    expect(lireCarte).toHaveBeenCalledTimes(2)
  })
})

describe('Prise en main : relire après le geste (A4-05)', () => {
  const servir = async (config) => ({ data: {}, status: 200, statusText: 'OK', headers: {}, config })

  it('une écriture commerciale acceptée fait relire sans recharger la page', async () => {
    const lire = vi.fn(() => Promise.resolve(contrat.exemple))
    renderHook(() => useRelireApresEnvoi(true))
    renderHook(() => usePriseEnMain(lire))
    await waitFor(() => expect(lire).toHaveBeenCalledTimes(1))
    await act(() => api.get('/crm/leads/1/', { adapter: servir }))
    await act(() => api.post('/parametres/societe/', {}, { adapter: servir }))
    await act(() => new Promise((r) => setTimeout(r, 20)))
    expect(lire).toHaveBeenCalledTimes(1)
    await act(() => api.post('/crm/leads/1/whatsapp-ouvert/', {}, { adapter: servir }))
    await waitFor(() => expect(lire).toHaveBeenCalledTimes(2))
  })

  // WK-3 — en ligne, un geste du terrain n'attend dans aucune file : son écriture doit faire relire.
  it('un geste du terrain accepté fait relire ; une position envoyée, non', async () => {
    const lire = vi.fn(() => Promise.resolve(contrat.exemple))
    renderHook(() => useRelireApresEnvoi(true))
    renderHook(() => usePriseEnMain(lire))
    await waitFor(() => expect(lire).toHaveBeenCalledTimes(1))
    await act(() => api.post('/installations/positions-techniciens/ping/', {}, { adapter: servir }))
    await act(() => new Promise((r) => setTimeout(r, 20)))
    expect(lire).toHaveBeenCalledTimes(1)
    await act(() => api.post('/installations/interventions/7/confirmer-charge/', {}, { adapter: servir }))
    await waitFor(() => expect(lire).toHaveBeenCalledTimes(2))
    await act(() => api.post('/installations/chantiers/3/reserves/', {}, { adapter: servir }))
    await waitFor(() => expect(lire).toHaveBeenCalledTimes(3))
  })
})

// Tour 2 technicien, « à vérifier » : la carte et « ? Aide » disparus après la fermeture d'une feuille.
describe('Prise en main : une relecture ratée', () => {
  const lireUnePuis = (erreur) => vi.fn().mockResolvedValueOnce(contrat.exemple).mockRejectedValue(erreur)

  it.each([500, 429])('erreur %i : la carte et l’aide déjà affichées restent', async (status) => {
    const lire = lireUnePuis({ response: { status } })
    const { result } = renderHook(() => usePriseEnMain(lire))
    await waitFor(() => expect(result.current).not.toBeNull())
    act(() => relirePriseEnMain())
    await waitFor(() => expect(lire).toHaveBeenCalledTimes(2))
    await act(() => new Promise((r) => setTimeout(r, 30)))
    expect(result.current).not.toBeNull()
  })

  it('accès retiré (403) : plus rien', async () => {
    const lire = lireUnePuis({ response: { status: 403 } })
    const { result } = renderHook(() => usePriseEnMain(lire))
    await waitFor(() => expect(result.current).not.toBeNull())
    act(() => relirePriseEnMain())
    await waitFor(() => expect(result.current).toBeNull())
  })
})

// A4-17 (K6) — « Voir son PDF » : la preuve est le PDF AFFICHÉ, pas son rendu serveur.
describe('Prise en main : voir le PDF du devis (A4-17)', () => {
  const blob = { arrayBuffer: async () => new ArrayBuffer(1) }
  const apercu = (props) => <PdfPreviewBody blob={blob} loading={false} onReload={() => {}} {...props} />

  it('rien tant que la page n’est pas dessinée ; affichée, l’ouverture est signalée', async () => {
    signalerOuverture.mockClear()
    lirePriseEnMain.mockResolvedValue(contrat.exemple)
    pdf.dessiner = null
    const ferme = render(apercu({ geste: 'voir_pdf_devis' }))
    await waitFor(() => expect(pdf.dessiner).toBeTypeOf('function'))
    ferme.unmount() // fermé pendant « Rendu de l'aperçu… »
    await act(() => new Promise((r) => setTimeout(r, 20)))
    expect(signalerOuverture).not.toHaveBeenCalled()

    pdf.dessiner = null
    render(apercu({ geste: 'voir_pdf_devis' }))
    await waitFor(() => expect(pdf.dessiner).toBeTypeOf('function'))
    await act(async () => pdf.dessiner())
    await waitFor(() => expect(signalerOuverture).toHaveBeenCalledWith('voir_pdf_devis'))
  })
})
