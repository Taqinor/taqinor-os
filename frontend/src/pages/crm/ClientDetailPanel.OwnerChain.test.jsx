// VX216(c) — la fiche client montre la chaîne Devis · Chantier UNIQUEMENT
// quand elle est sans ambiguïté (exactement un devis + un chantier) ; ni lead
// ni ticket SAV ne sont exposés par cet endpoint, donc jamais inventés.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { screen, cleanup, waitFor } from '@testing-library/react'

vi.mock('../../components/VoletPieces', () => ({ default: () => null }))
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn() },
}))
vi.mock('../../api/visitesApi', () => ({ default: { getVisitesResume: vi.fn() } }))

import api from '../../api/axios'
import visitesApi from '../../api/visitesApi'
import ClientDetailPanel from './ClientDetailPanel'
import { renderAvecAuth } from '../../test/renderAvecAuth'

afterEach(() => { cleanup(); vi.clearAllMocks() })

function renderPanel(client, { documents, consolidation = { filiales: [] }, auth = { role: 'admin' } } = {}) {
  api.get.mockImplementation((url) => {
    if (url.includes('/documents/')) return Promise.resolve({ data: documents })
    if (url.includes('/consolidation/')) return Promise.resolve({ data: consolidation })
    return Promise.resolve({ data: {} })
  })
  return renderAvecAuth(<ClientDetailPanel client={client} onClose={() => {}} onNewDevis={() => {}} onChanged={() => {}} />, auth)
}

const client = { id: 9, nom: 'Benali', prenom: 'Sara' }

describe('ClientDetailPanel — VX216(c) : OwnerChain (Devis · Chantier)', () => {
  it('affiche la chaîne quand il y a exactement un devis et un chantier', async () => {
    renderPanel(client, {
      documents: {
        devis: [{ id: 20, reference: 'DEV-2026-07-0020', statut: 'accepte', total_ttc: '15000', date: '2026-07-01' }],
        factures: [],
        chantiers: [{ id: 30, reference: 'CH-2026-07-0030', statut: 'en_cours' }],
      },
    })
    await waitFor(() => expect(screen.getByRole('link', { name: /DEV-2026-07-0020/ })).toBeInTheDocument())
    expect(screen.getByRole('link', { name: /DEV-2026-07-0020/ })).toHaveAttribute('href', '/ventes/devis?devis=20')
    expect(screen.getByRole('link', { name: /CH-2026-07-0030/ })).toHaveAttribute('href', '/chantiers?id=30')
  })

  it('n\'affiche aucune chaîne quand il y a plusieurs devis (ambiguïté)', async () => {
    renderPanel(client, {
      documents: {
        devis: [
          { id: 20, reference: 'DEV-A', statut: 'accepte', total_ttc: '1000', date: '2026-07-01' },
          { id: 21, reference: 'DEV-B', statut: 'brouillon', total_ttc: '2000', date: '2026-07-02' },
        ],
        factures: [],
        chantiers: [{ id: 30, reference: 'CH-2026-07-0030', statut: 'en_cours' }],
      },
    })
    await waitFor(() => expect(screen.getByText('DEV-A')).toBeInTheDocument())
    expect(screen.queryByRole('link', { name: /CH-2026-07-0030/ })).not.toBeInTheDocument()
  })
})

// AVIS14/AVIS17 — section « Visites techniques » de la fiche client.
describe('ClientDetailPanel — AVIS14 : visites techniques du client', () => {
  const documents = { devis: [], factures: [], chantiers: [] }
  const auth = { role: 'admin', permissions: ['visites_voir'] }

  it('liste statut, date + créneau, technicien, complétude, photos et le lien Ouvrir', async () => {
    visitesApi.getVisitesResume.mockResolvedValue({ data: [{
      id: 88, statut: 'validee', statut_libelle: 'Validée (feu vert)', date_prevue: '2026-11-17',
      heure_debut: '09:30', duree_minutes: 60, technicien: { id: 7, nom: 'Youssef Alami' },
      completude_pourcent: 100, photos_count: 14, url: '/visites/88',
    }] })
    renderPanel(client, { documents, auth })
    await waitFor(() => expect(screen.getByText('Validée (feu vert)')).toBeInTheDocument())
    expect(visitesApi.getVisitesResume).toHaveBeenCalledWith(expect.objectContaining({ client: 9 }))
    expect(screen.getByText(/Youssef Alami/)).toBeInTheDocument()
    expect(screen.getByText(/09:30/)).toBeInTheDocument()
    expect(screen.getByText(/100 %/)).toBeInTheDocument()
    expect(screen.getByText(/Photos : 14/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ouvrir' })).toHaveAttribute('href', '/visites/88')
  })

  it("état vide explicite quand le client n'a aucune visite", async () => {
    visitesApi.getVisitesResume.mockResolvedValue({ data: [] })
    renderPanel(client, { documents, auth })
    await waitFor(() => expect(screen.getByText('Aucune visite technique.')).toBeInTheDocument())
  })

  it('sans le droit visites_voir : aucun bloc, aucun appel', async () => {
    renderPanel(client, { documents })
    await waitFor(() => expect(screen.getByText('Devis')).toBeInTheDocument())
    expect(visitesApi.getVisitesResume).not.toHaveBeenCalled()
    expect(screen.queryByText('Visites techniques')).not.toBeInTheDocument()
  })
})
