import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import BoutonExport from './BoutonExport'
import { polyfillResizeObserver } from '../../../test/selectNatif'

beforeAll(polyfillResizeObserver)
afterEach(cleanup)

const choisir = async (nom) => {
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: /Exporter Excel/ }))
  await user.click(await screen.findByRole('menuitem', { name: nom }))
}

describe('BoutonExport (F27)', () => {
  it('propose les deux sorties et transmet le choix', async () => {
    const onExporter = vi.fn(() => Promise.resolve())
    render(<BoutonExport onExporter={onExporter} />)
    await choisir('À lire (présenté)')
    await choisir('Données (à filtrer)')
    expect(onExporter.mock.calls).toEqual([['lire'], ['donnees']])
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('occupé pendant l’export, puis l’échec est dit', async () => {
    let rejeter
    render(<BoutonExport onExporter={() => new Promise((_, r) => { rejeter = r })} />)
    await choisir('Données (à filtrer)')
    expect(screen.getByRole('button', { name: /Exporter Excel/ })).toBeDisabled()
    rejeter(new Error('500'))
    expect(await screen.findByRole('alert'))
      .toHaveTextContent("L'export n'a pas pu être fait. Réessayez.")
    expect(screen.getByRole('button', { name: /Exporter Excel/ })).toBeEnabled()
  })

  it('grisé avec la raison', () => {
    render(<BoutonExport onExporter={vi.fn()} disabled raison="Droit d'export requis" />)
    const bouton = screen.getByRole('button', { name: /Exporter Excel/ })
    expect(bouton).toBeDisabled()
    expect(bouton.closest('[title]')).toHaveAttribute('title', "Droit d'export requis")
  })
})
