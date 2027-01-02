import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import reportingApi from '../../api/reportingApi'
import { downloadBlobInGesture } from '../../utils/downloadBlob'
import RapportRecuPage from './RapportRecuPage'

vi.mock('../../api/reportingApi', () => ({ default: { rapportRecu: vi.fn() } }))
const deliver = vi.fn()
vi.mock('../../utils/downloadBlob', async (original) => ({
  ...(await original()), downloadBlobInGesture: vi.fn(() => ({ deliver })),
}))

const ouvrir = () => render(
  <MemoryRouter initialEntries={['/reporting/rapport-recu/7']}>
    <Routes><Route path="/reporting/rapport-recu/:id" element={<RapportRecuPage />} /></Routes>
  </MemoryRouter>,
)
const refuser = (status, detail) => reportingApi.rapportRecu.mockRejectedValueOnce({
  response: { status, data: { text: async () => JSON.stringify({ detail }) } },
})

describe('Rapport reçu par WhatsApp', () => {
  beforeEach(() => vi.clearAllMocks())

  it('donne le fichier du rapport demandé', async () => {
    const blob = new Blob(['x'])
    reportingApi.rapportRecu.mockResolvedValue({
      data: blob, headers: { 'content-disposition': 'attachment; filename="ventes.xlsx"' },
    })
    ouvrir()
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir le rapport' }))
    expect(reportingApi.rapportRecu).toHaveBeenCalledWith('7')
    expect(downloadBlobInGesture).toHaveBeenCalledTimes(1)
    expect(deliver).toHaveBeenCalledWith(blob, 'ventes.xlsx')
  })

  it('dit pourquoi il ne s’ouvre pas, sans bouton', async () => {
    refuser(404, 'Ce rapport n\'est pas disponible pour votre compte.')
    ouvrir()
    expect(await screen.findByRole('alert')).toHaveTextContent('pas disponible pour votre compte')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('nomme le droit d’export manquant', async () => {
    refuser(403, 'x')
    ouvrir()
    expect(await screen.findByRole('alert')).toHaveTextContent("pas le droit d'exporter")
  })

  it('propose de réessayer après une panne', async () => {
    refuser(500, 'x')
    reportingApi.rapportRecu.mockResolvedValueOnce({ data: new Blob(['x']), headers: {} })
    ouvrir()
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('button', { name: 'Ouvrir le rapport' })).toBeInTheDocument()
  })
})
