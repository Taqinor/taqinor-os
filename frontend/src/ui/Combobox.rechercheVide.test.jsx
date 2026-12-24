// Nouveau fichier car : le Combobox à recherche asynchrone n'a aucun module de test pour sa liste avant saisie (R11-21).
import { describe, it, expect } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { Combobox } from './Combobox'

const clients = Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: `Client ${i + 1}` }))
// Comme la recherche d'entreprises : rien n'est demandé tant que rien n'est saisi.
const onSearch = async (q) => (q.trim() ? [{ value: '99', label: 'Trouvé au serveur' }] : [])

describe('R11-21 — la liste reçue s’affiche avant toute saisie', () => {
  it('31 clients reçus : les 31 sont proposés à l’ouverture, puis la recherche prend la main', async () => {
    render(<Combobox id="c" options={clients} onSearch={onSearch} emptyText="Aucun client dans vos données" />)
    await userEvent.click(screen.getByRole('combobox'))
    await waitFor(() => expect(screen.queryByText('Chargement…')).toBeNull())
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(31))
    expect(screen.queryByText('Aucun client dans vos données')).toBeNull()
    await userEvent.type(screen.getByRole('searchbox'), 'trou')
    await waitFor(() => expect(screen.getByRole('option', { name: 'Trouvé au serveur' })).toBeInTheDocument())
    expect(screen.getAllByRole('option')).toHaveLength(1)
  })
})
