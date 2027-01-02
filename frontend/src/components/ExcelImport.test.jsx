import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'

/* P169 — ExcelImport : refonte sans style={} en dur (Tailwind/tokens). Test de
   non-régression : le modal se rend avec son titre et son champ fichier, et ne
   contient AUCUN attribut style inline. importApi est mocké. */

vi.mock('../api/importApi', () => ({
  default: {
    dryRun: vi.fn(),
    commit: vi.fn(),
    getSavedMappings: vi.fn(() => Promise.resolve({ data: [] })),
    saveMapping: vi.fn(),
    jobErreursCsv: vi.fn(),
  },
  downloadBlob: vi.fn(),
  filenameFromResponse: vi.fn(),
}))

import ExcelImport from './ExcelImport'
import importApi from '../api/importApi'

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('ExcelImport (P169 — sans style inline)', () => {
  it('se rend (titre + champ fichier) sans style inline', () => {
    render(
      <ExcelImport target="clients" onClose={vi.fn()} onDone={vi.fn()} />,
    )
    expect(screen.getByText(/Importer des clients/)).toBeInTheDocument()
    expect(document.querySelector('input[type="file"]')).toBeInTheDocument()
    expect(document.querySelectorAll('[role="dialog"] [style]')).toHaveLength(0)
  })
})

describe('ExcelImport (sortie visible et mots français)', () => {
  it('« Fermer » et Échap ferment ; le bouton natif du navigateur ne se montre pas', () => {
    const onClose = vi.fn()
    render(<ExcelImport target="leads" onClose={onClose} onDone={vi.fn()} />)
    expect(screen.getByLabelText('Choisir un fichier')).toHaveClass('sr-only')
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }))
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})

describe('ExcelImport (AERR75 — fenêtre gardée pendant l’import)', () => {
  it('Échap pendant l’import : fenêtre gardée, résultat affiché', async () => {
    importApi.dryRun.mockResolvedValueOnce({ data: {
      mapping: { Nom: 'nom' }, non_mappees: [], apercu: [{ nom: 'Karim' }], total_lignes: 1,
    } })
    let resoudre
    importApi.commit.mockReturnValueOnce(new Promise((r) => { resoudre = r }))
    const onClose = vi.fn()
    render(<ExcelImport target="clients" onClose={onClose} onDone={vi.fn()} />)
    fireEvent.change(document.querySelector('input[type="file"]'), {
      target: { files: [new File(['Nom\nKarim\n'], 'c.csv', { type: 'text/csv' })] },
    })
    fireEvent.click(await screen.findByRole('button', { name: /Importer 1 ligne/ }))
    await waitFor(() => expect(importApi.commit).toHaveBeenCalled())

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()

    resoudre({ data: { created: 1, skipped: [] } })
    expect(await screen.findByText(/créé\(s\)/)).toBeInTheDocument()
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('ExcelImport (produits créés : où annuler tout l’import)', () => {
  async function importer(permissions, rapport, target = 'products') {
    importApi.dryRun.mockResolvedValueOnce({ data: {
      mapping: { Nom: 'nom' }, non_mappees: [], apercu: [{ nom: 'Rail' }], total_lignes: 1,
    } })
    importApi.commit.mockResolvedValueOnce({ data: { skipped: [], ...rapport } })
    const store = configureStore({ reducer: {
      auth: () => ({ role: 'responsable', role_nom: 'Rôle', permissions }),
    } })
    render(
      <Provider store={store}>
        <MemoryRouter><ExcelImport target={target} onClose={vi.fn()} onDone={vi.fn()} /></MemoryRouter>
      </Provider>,
    )
    fireEvent.change(document.querySelector('input[type="file"]'), {
      target: { files: [new File(['Nom\nRail\n'], 'p.csv', { type: 'text/csv' })] },
    })
    fireEvent.click(await screen.findByRole('button', { name: /Importer 1 ligne/ }))
    await screen.findByText(/créé\(s\)/)
  }
  const lien = () => screen.queryByRole('link', { name: 'démarrage guidé' })

  it('articles créés, compte qui ouvre le démarrage : la phrase et son lien', async () => {
    await importer(['stock_creer'], { created: 3 })
    expect(screen.getByText(/Vous pouvez annuler tout cet import/)).toBeInTheDocument()
    expect(lien()).toHaveAttribute('href', '/stock/demarrage')
  })

  it.each([
    ['rien d’écrit', ['stock_creer'], { created: 0 }, 'products'],
    ['page non ouverte à ce compte', ['stock_voir'], { created: 3 }, 'products'],
    ['autre cible', ['stock_creer'], { created: 3 }, 'clients'],
  ])('%s : aucune phrase', async (_cas, permissions, rapport, target) => {
    await importer(permissions, rapport, target)
    expect(lien()).not.toBeInTheDocument()
  })
})
