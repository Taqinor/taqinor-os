import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'

/* TP-44 — import de configuration : l'aperçu d'abord, l'écriture seulement
   après un second geste, et seulement ce qui a été montré. */

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../../api/importApi', () => ({
  default: { getExportObjects: vi.fn() },
  downloadBlob: vi.fn(),
  filenameFromResponse: vi.fn(),
}))

import api from '../../api/axios'
import importApi from '../../api/importApi'
import ExportSauvegarde from './ExportSauvegarde.jsx'

const BASE = '/parametres/config-import/'
const CONTENU = '{"statuts":[]}'

const apercu = (extra) => ({
  data: { apercu: true, details: [], refus: [], empreinte: 'abc', ...extra },
})
const CREATION = { action: 'cree', libelle: 'Rôle « Pose »' }
const CHANGEMENT = { action: 'change', libelle: 'Statut « chantier/pose » : libellé' }

const fichier = (lire = () => Promise.resolve(CONTENU)) => {
  const f = new File([CONTENU], 'configuration.json', { type: 'application/json' })
  f.text = vi.fn(lire)
  return f
}

async function choisir(f = fichier()) {
  const vue = render(
    <MemoryRouter><ThemeProvider><ExportSauvegarde /></ThemeProvider></MemoryRouter>,
  )
  await screen.findByRole('button', { name: 'Importer un fichier' })
  fireEvent.change(vue.container.querySelector('input[type="file"]'),
    { target: { files: [f] } })
  return f
}

beforeEach(() => {
  vi.clearAllMocks()
  importApi.getExportObjects.mockResolvedValue({ data: { objects: [], formats: [] } })
})

describe('TP-44 — import de configuration avec aperçu', () => {
  it('choisir un fichier montre l’aperçu sans rien écrire, puis le bouton écrit ce qui a été montré', async () => {
    api.post.mockResolvedValueOnce(apercu({ details: [CREATION, CHANGEMENT] }))
    api.post.mockResolvedValueOnce({ data: {} })
    await choisir()
    expect(await screen.findByText('Rôle « Pose »')).toBeInTheDocument()
    expect(screen.getByText('Sera créé (1)')).toBeInTheDocument()
    expect(screen.getByText('Sera changé (1)')).toBeInTheDocument()
    expect(api.post.mock.calls.map((c) => c[0])).toEqual([`${BASE}?dry_run=1`])

    fireEvent.click(screen.getByRole('button', { name: 'Importer la configuration' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2))
    expect(api.post.mock.calls[1]).toEqual([`${BASE}?empreinte=abc`, { statuts: [] }])
  })

  it('liste tous les refus et n’offre pas d’écrire', async () => {
    api.post.mockResolvedValueOnce(apercu({
      details: [CREATION],
      refus: [
        { champ: 'statuts[0].libelle', lieu: 'Statuts, ligne 1, libellé', message: 'Trop long.' },
        { champ: 'statuts[1].libelle', lieu: 'Statuts, ligne 2, libellé', message: 'Trop long aussi.' },
      ],
    }))
    await choisir()
    expect(await screen.findByText(/Statuts, ligne 1, libellé/)).toBeInTheDocument()
    expect(screen.getByText(/Statuts, ligne 2, libellé/)).toBeInTheDocument()
    expect(screen.getByText('Refusé (2)')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Importer la configuration' })).not.toBeInTheDocument()
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it('en mode « écraser », le bouton nomme l’acte', async () => {
    api.post.mockResolvedValue(apercu({ details: [CHANGEMENT] }))
    await choisir()
    await screen.findByRole('button', { name: 'Importer la configuration' })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Écraser l’existant' }))
    expect(await screen.findByRole('button', { name: 'Écraser et importer' })).toBeInTheDocument()
    expect(api.post.mock.calls.at(-1)[0]).toBe(`${BASE}?dry_run=1&mode=overwrite`)
  })

  it('refus 409 : le nouvel aperçu est montré, rien n’est annoncé importé', async () => {
    api.post.mockResolvedValueOnce(apercu({ details: [CREATION] }))
    api.post.mockRejectedValueOnce({ response: {
      status: 409, ...apercu({ details: [CHANGEMENT], empreinte: 'def' }),
    } })
    await choisir()
    fireEvent.click(await screen.findByRole('button', { name: 'Importer la configuration' }))
    expect(await screen.findByText(/a changé depuis l’aperçu/)).toBeInTheDocument()
    expect(screen.getByText('Statut « chantier/pose » : libellé')).toBeInTheDocument()
    expect(screen.queryByText('Rôle « Pose »')).not.toBeInTheDocument()
  })

  it('fichier modifié après l’aperçu : aucune écriture', async () => {
    let lectures = 0
    api.post.mockResolvedValue(apercu({ details: [CREATION] }))
    await choisir(fichier(() => {
      lectures += 1
      return lectures === 1 ? Promise.resolve(CONTENU) : Promise.resolve('{"roles":[]}')
    }))
    fireEvent.click(await screen.findByRole('button', { name: 'Importer la configuration' }))
    expect(await screen.findByText(/a changé depuis l’aperçu/)).toBeInTheDocument()
    expect(api.post.mock.calls.every((c) => c[0].includes('dry_run=1'))).toBe(true)
    expect(api.post).toHaveBeenCalledTimes(2)
  })
})

describe('Export : lecture ratée', () => {
  it('montre l’échec et « Réessayer », jamais « aucun objet »', async () => {
    importApi.getExportObjects.mockRejectedValueOnce(new Error('boom'))
    render(<MemoryRouter><ThemeProvider><ExportSauvegarde /></ThemeProvider></MemoryRouter>)
    expect(await screen.findByText('Chargement impossible.')).toBeInTheDocument()
    expect(screen.queryByText('Aucun objet exportable.')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.queryByText('Chargement impossible.')).toBeNull())
    expect(importApi.getExportObjects).toHaveBeenCalledTimes(2)
  })
})
