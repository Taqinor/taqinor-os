import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../../design/ThemeProvider.jsx'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'

/* PACT100 — Jalons de chantier (portail) : marquer_atteint (aucune date
   inventée : « à renseigner » tant qu'elle manque). ADOC129 — plus de création manuelle :
   correction en ligne (libellé, date, atteint), « Marquer non atteint »,
   suppression des seuls jalons hérités (sans clé de phase). portailApi mocké. */

vi.mock('../../../api/portailApi', () => ({
  default: {
    admin: {
      jalonsChantier: {
        liste: vi.fn(), corriger: vi.fn(), supprimer: vi.fn(),
        marquerAtteint: vi.fn(), marquerNonAtteint: vi.fn(),
      },
    },
  },
}))

import portailApi from '../../../api/portailApi'
import JalonsChantierPortailAdmin from './JalonsChantierPortailAdmin'
import { enveloppe, pagine } from './paginationTest'


afterEach(() => { cleanup(); vi.clearAllMocks() })

function renderPage(ui) {
  return render(<MemoryRouter><ThemeProvider><ConfirmProvider>{ui}</ConfirmProvider></ThemeProvider></MemoryRouter>)
}

// Un geste se confirme : premier appui, rien ne part ; la confirmation le fait partir.
async function confirmer(nom) {
  const dialogue = await screen.findByRole('alertdialog')
  fireEvent.click(within(dialogue).getByRole('button', { name: nom }))
  return dialogue
}

describe('JalonsChantierPortailAdmin — PACT100', () => {
  it('affiche la timeline avec statut atteint/non atteint', async () => {
    portailApi.admin.jalonsChantier.liste.mockResolvedValue({
      data: enveloppe([{ id: 1, chantier_id: 21, chantier_nom: 'Omar Tazi (CHT-7)', libelle: 'Étude', ordre: 1, atteint: true, date_jalon: '2026-07-01', cle_phase: 'etude' }]),
    })
    renderPage(<JalonsChantierPortailAdmin />)
    await waitFor(() => expect(screen.getAllByText('Étude').length).toBeGreaterThan(0))
    expect(screen.getAllByText('Atteint').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Omar Tazi (CHT-7)').length).toBeGreaterThan(0)
  })

  it('dit « à renseigner » pour un jalon atteint sans date, jamais une date inventée', async () => {
    portailApi.admin.jalonsChantier.liste.mockResolvedValue({
      data: enveloppe([{ id: 5, chantier_id: 21, libelle: 'Installation', ordre: 5, atteint: true, date_jalon: null, cle_phase: 'pose' }]),
    })
    renderPage(<JalonsChantierPortailAdmin />)
    expect((await screen.findAllByText('à renseigner')).length).toBeGreaterThan(0)
  })

  it('un jalon non atteint sans date ne réclame rien', async () => {
    portailApi.admin.jalonsChantier.liste.mockResolvedValue({
      data: enveloppe([{ id: 5, chantier_id: 21, libelle: 'Installation', ordre: 5, atteint: false, date_jalon: null, cle_phase: 'pose' }]),
    })
    renderPage(<JalonsChantierPortailAdmin />)
    await waitFor(() => expect(screen.getAllByText('Installation').length).toBeGreaterThan(0))
    expect(screen.queryAllByText('à renseigner')).toHaveLength(0)
  })

  it('marque un jalon non atteint comme atteint', async () => {
    portailApi.admin.jalonsChantier.liste.mockResolvedValue({
      data: enveloppe([{ id: 4, chantier_id: 21, libelle: 'Installation', ordre: 4, atteint: false, date_jalon: null, cle_phase: 'pose' }]),
    })
    portailApi.admin.jalonsChantier.marquerAtteint.mockResolvedValue({ data: {} })
    renderPage(<JalonsChantierPortailAdmin />)
    await waitFor(() => expect(screen.getAllByText('Installation').length).toBeGreaterThan(0))
    fireEvent.click(screen.getAllByRole('button', { name: /Marquer atteint/ })[0])
    await confirmer('Marquer atteint')
    await waitFor(() => expect(portailApi.admin.jalonsChantier.marquerAtteint).toHaveBeenCalledWith(4))
  })
})

describe('ADOC129 — corriger un jalon (plus de création manuelle)', () => {
  it("n'offre plus aucun formulaire de création", async () => {
    portailApi.admin.jalonsChantier.liste.mockResolvedValue({ data: enveloppe([]) })
    renderPage(<JalonsChantierPortailAdmin />)
    expect((await screen.findAllByText('Aucun jalon')).length).toBeGreaterThan(0)
    expect(screen.queryAllByRole('button', { name: /Créer le jalon/ })).toHaveLength(0)
    expect(screen.queryAllByRole('combobox', { name: 'Chantier' })).toHaveLength(0)
  })

  it('corriger un jalon', async () => {
    portailApi.admin.jalonsChantier.liste.mockResolvedValue({
      data: enveloppe([{ id: 7, chantier_id: 21, libelle: 'Pose', ordre: 5, atteint: true, date_jalon: '2026-10-01', cle_phase: 'pose' }]),
    })
    portailApi.admin.jalonsChantier.corriger.mockResolvedValue({ data: {} })
    renderPage(<JalonsChantierPortailAdmin />)
    fireEvent.click((await screen.findAllByRole('button', { name: /Corriger/ }))[0])
    fireEvent.change(screen.getAllByLabelText('Libellé du jalon Pose')[0],
      { target: { value: 'Pose des panneaux' } })
    fireEvent.change(screen.getAllByLabelText('Date du jalon Pose')[0],
      { target: { value: '2026-10-02' } })
    fireEvent.click(screen.getAllByRole('button', { name: /Enregistrer/ })[0])
    await waitFor(() => expect(portailApi.admin.jalonsChantier.corriger).toHaveBeenCalledWith(7, {
      libelle: 'Pose des panneaux', date_jalon: '2026-10-02', atteint: true,
    }))
    // Rechargement après la correction (persistance relue au serveur).
    await waitFor(() => expect(portailApi.admin.jalonsChantier.liste).toHaveBeenCalledTimes(2))
  })

  it('marque un jalon atteint par erreur comme non atteint', async () => {
    portailApi.admin.jalonsChantier.liste.mockResolvedValue({
      data: enveloppe([{ id: 6, chantier_id: 21, libelle: 'Réception', ordre: 6, atteint: true, date_jalon: '2026-07-20', cle_phase: 'reception' }]),
    })
    portailApi.admin.jalonsChantier.marquerNonAtteint.mockResolvedValue({ data: {} })
    renderPage(<JalonsChantierPortailAdmin />)
    await waitFor(() => expect(screen.getAllByText('Réception').length).toBeGreaterThan(0))
    expect(screen.queryByRole('button', { name: /Marquer atteint/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: /Marquer non atteint/ })[0])
    await confirmer('Marquer non atteint')
    await waitFor(() => expect(portailApi.admin.jalonsChantier.marquerNonAtteint).toHaveBeenCalledWith(6))
  })

  it('ne propose la suppression que pour un jalon hérité (sans clé de phase)', async () => {
    portailApi.admin.jalonsChantier.liste.mockResolvedValue({
      data: enveloppe([
        { id: 1, chantier_id: 21, libelle: 'Pose', ordre: 5, atteint: false, date_jalon: null, cle_phase: 'pose' },
        { id: 2, chantier_id: 21, libelle: 'Installation', ordre: 4, atteint: false, date_jalon: null, cle_phase: null },
      ]),
    })
    portailApi.admin.jalonsChantier.supprimer.mockResolvedValue({ data: {} })
    renderPage(<JalonsChantierPortailAdmin />)
    await waitFor(() => expect(screen.getAllByText('Installation').length).toBeGreaterThan(0))
    // Chaque bouton « Supprimer » rendu (table ET carte mobile) vise le seul
    // jalon hérité : le jalon synchronisé (id 1) n'en a aucun.
    fireEvent.click(screen.getAllByRole('button', { name: /Supprimer/ }).at(-1))
    const dialogue = await confirmer('Annuler')
    expect(dialogue).toHaveTextContent('« Installation »')
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(portailApi.admin.jalonsChantier.supprimer).not.toHaveBeenCalled()
    fireEvent.click(screen.getAllByRole('button', { name: /Supprimer/ })[0])
    await confirmer('Supprimer')
    await waitFor(() => expect(portailApi.admin.jalonsChantier.supprimer).toHaveBeenCalledWith(2))
    expect(portailApi.admin.jalonsChantier.supprimer).not.toHaveBeenCalledWith(1)
  })
})

describe('ADOC32 — toutes les pages (jalons)', () => {
  it('60 lignes sur deux pages', async () => {
    portailApi.admin.jalonsChantier.liste.mockImplementation(pagine(60, (n) => ({ id: n, chantier_id: 21, libelle: `Jalon ${n}`, ordre: n, atteint: false, date_jalon: null, cle_phase: `p${n}` })))
    renderPage(<JalonsChantierPortailAdmin />)
    expect((await screen.findAllByText('1–25 sur 60')).length).toBeGreaterThan(0)
    expect(portailApi.admin.jalonsChantier.liste).toHaveBeenCalledWith(expect.objectContaining({ page: 2 }))
  })
})
