import { it, expect, afterEach } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { polyfillResizeObserver } from '../../test/selectNatif'
import { ThemeProvider } from '../../design/ThemeProvider'
import DataTable from './DataTable'

polyfillResizeObserver()
afterEach(cleanup)

it('plus de 100 lignes : le papier les porte toutes, l’écran reprend sa fenêtre ensuite', () => {
  const data = Array.from({ length: 150 }, (_, i) => ({ id: i + 1, nom: `Ligne ${i + 1}` }))
  render(<MemoryRouter><ThemeProvider><DataTable data={data} columns={[{ id: 'nom', header: 'Nom' }]} getRowId={(r) => r.id}
    manualPagination rowCount={150} pageSize={150} pageSizeOptions={[150]} hidePagination hideToolbar
    tableRole="table" aria-label="Essai" renderRow={(r) => <tr key={r.id} data-ligne><td>{r.nom}</td></tr>} /></ThemeProvider></MemoryRouter>)
  const lignes = () => document.querySelectorAll('[data-ligne]').length
  const avant = lignes()
  expect(avant).toBeLessThan(150)
  act(() => { window.dispatchEvent(new Event('beforeprint')) })
  expect(lignes()).toBe(150)
  expect(screen.getByText('Ligne 150')).toBeInTheDocument()
  act(() => { window.dispatchEvent(new Event('afterprint')) })
  expect(lignes()).toBe(avant)
})
