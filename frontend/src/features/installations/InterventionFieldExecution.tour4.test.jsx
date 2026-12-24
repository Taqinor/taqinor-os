import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

// Tour 4 (T4-J7) — « Rafale » : un seul état dit, des gestes de 44 px, chaque photo à son emplacement.
const api = vi.hoisted(() => ({ getPhotos: vi.fn(), ajouterPhoto: vi.fn() }))
vi.mock('../../api/installationsApi', () => ({ default: api }))
vi.mock('../../lib/monitoring', async () => (await import('../../test/mocksMaJournee')).monitoringMuet())
vi.mock('../../pages/preferences/prefs', async (vrai) => (await import('../../test/mocksMaJournee')).sansCompression(vrai))

import { PhotosPanel } from './InterventionFieldExecution'
import { binaryOutbox } from './offline/fieldOutbox'

const slot = (cle, libelle) => ({ cle, libelle, obligatoire: false, photos: [] })
const photo = (nom) => new File([nom], `${nom}.jpg`, { type: 'image/jpeg' })

beforeEach(() => {
  URL.createObjectURL ??= () => 'blob:x'
  api.getPhotos.mockResolvedValue({ data: { autres: [], obligatoires_manquants: [],
    groupes: { pendant: [slot('rails', 'Rails'), slot('coffret', 'Coffret')] } } })
  api.ajouterPhoto.mockResolvedValue({ data: {} })
})
afterEach(async () => { cleanup(); await binaryOutbox.clear(); vi.clearAllMocks() })

const prendre = async (container, rang, nom) => {
  await userEvent.click((await screen.findAllByRole('button', { name: /Rafale/ }))[rang])
  await userEvent.upload(container.querySelector('input[type=file][multiple]'), photo(nom))
}

describe('PhotosPanel — rafale, tour 4', () => {
  it('« à vérifier », jamais « en attente » ; chaque geste fait 44 px', async () => {
    const { container } = render(<MemoryRouter><PhotosPanel intervention={{ id: 77 }} /></MemoryRouter>)
    await prendre(container, 0, 'a')
    expect(await screen.findByText(/^1 photo à vérifier — Rails$/)).toBeInTheDocument()
    expect(screen.queryByText(/en attente/)).not.toBeInTheDocument()
    for (const nom of ['Pivoter la photo', 'Retirer la photo']) expect(screen.getByRole('button', { name: nom })).toHaveClass('size-11')
    for (const nom of [/^Envoyer 1 photo$/, 'Tout effacer']) expect(screen.getByRole('button', { name: nom })).toHaveClass('min-h-11')
    // Rien ne doit partir seul pendant le test suivant (une rafale fermée est gardée et envoyée).
    await userEvent.click(screen.getByRole('button', { name: 'Tout effacer' }))
  })

  it('deux emplacements avant l’envoi : chaque photo garde le sien', async () => {
    const { container } = render(<MemoryRouter><PhotosPanel intervention={{ id: 77 }} /></MemoryRouter>)
    await prendre(container, 0, 'a')
    await prendre(container, 1, 'b')
    expect(await screen.findByText('2 photos à vérifier — Rails, Coffret')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Envoyer 2 photos' }))
    await waitFor(() => expect(api.ajouterPhoto).toHaveBeenCalledTimes(2))
    expect(api.ajouterPhoto.mock.calls.map((c) => c[2])).toEqual(['rails', 'coffret'])
  })
})
