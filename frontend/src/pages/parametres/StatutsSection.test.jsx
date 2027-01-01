import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'

vi.mock('../../api/parametresApi', () => ({
  default: { getStatutsEffective: vi.fn(), saveStatuts: vi.fn() },
}))

import parametresApi from '../../api/parametresApi'
import StatutsSection from './StatutsSection'

// TP-11 — une lecture ratée ne laisse ni liste vide ni « Enregistrer ».
describe('TP-11 statuts illisibles', () => {
  afterEach(cleanup)

  it('dit « Chargement impossible » par liste, sans « Enregistrer », puis relit', async () => {
    parametresApi.getStatutsEffective.mockImplementation(
      () => Promise.reject({ response: { status: 500 } }))
    render(<StatutsSection />)
    expect(await screen.findAllByText('Chargement impossible.')).toHaveLength(3)
    expect(screen.queryByRole('button', { name: /Enregistrer/ })).toBeNull()
    parametresApi.getStatutsEffective.mockImplementation(() => Promise.resolve({
      data: { results: [{ cle: 'a', libelle: 'Ouvert', libelle_defaut: 'Ouvert', actif: true }] },
    }))
    screen.getAllByRole('button', { name: 'Réessayer' }).forEach(b => fireEvent.click(b))
    expect(await screen.findAllByDisplayValue('Ouvert')).toHaveLength(3)
    expect(screen.queryByText('Chargement impossible.')).toBeNull()
  })
})

describe('TP-39 statuts : le résultat reste à côté du bouton', () => {
  afterEach(cleanup)

  const servir = () => parametresApi.getStatutsEffective.mockImplementation((domaine) =>
    Promise.resolve({ data: { results: domaine === 'sav'
      ? [{ cle: 'a', libelle: 'Ouvert', libelle_defaut: 'Ouvert', actif: true }] : [] } }))

  it('réseau coupé : la saisie reste et une phrase paraît', async () => {
    servir()
    parametresApi.saveStatuts.mockImplementation(
      () => Promise.reject(new Error('Network Error')))
    render(<StatutsSection />)
    const champ = await screen.findByLabelText('Libellé du statut a')
    fireEvent.change(champ, { target: { value: 'En cours' } })
    const boutons = screen.getAllByRole('button', { name: /^Enregistrer$/ })
    fireEvent.click(boutons[1])
    expect(await screen.findByRole('alert'))
      .toHaveTextContent('Non enregistré, votre saisie est gardée.')
    expect(champ).toHaveValue('En cours')
  })

  it('« Enregistré ! » reste jusqu’à la prochaine modification', async () => {
    servir()
    parametresApi.saveStatuts.mockImplementation(() => Promise.resolve({ data: {
      results: [{ cle: 'a', libelle: 'Neuf', libelle_defaut: 'Ouvert', actif: true }] } }))
    render(<StatutsSection />)
    const champ = await screen.findByLabelText('Libellé du statut a')
    fireEvent.change(champ, { target: { value: 'Neuf' } })
    fireEvent.click(screen.getAllByRole('button', { name: /^Enregistrer$/ })[1])
    await screen.findByRole('button', { name: /Enregistré !/ })
    await new Promise(r => setTimeout(r, 2700))
    expect(screen.getByRole('button', { name: /Enregistré !/ })).toBeInTheDocument()
    fireEvent.change(champ, { target: { value: 'Autre' } })
    expect(screen.queryByRole('button', { name: /Enregistré !/ })).toBeNull()
  })
})
