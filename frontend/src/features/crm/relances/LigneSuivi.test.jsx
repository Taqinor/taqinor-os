// Nouveau fichier car : la ligne de la file est un composant neuf, sans essai existant.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import LigneSuivi from './LigneSuivi'

const ETAPE = {
  id: 1, lead: 10, lead_nom: 'Abderrahmane Bennani-Lahlou Essaidi Fils', libelle: 'Appel de suivi', canal: 'appel',
  cadence: 'contact', statut: 'a_faire', lead_telephone: '+212500000001', overdue: false,
}
const gestes = { onFait: vi.fn(), onSauter: vi.fn(), onReporter: vi.fn(), onOuvrirMessage: vi.fn() }
const monter = (etape = {}, props = {}) => render(
  <MemoryRouter><ul><LigneSuivi etape={{ ...ETAPE, ...etape }} {...gestes} {...props} /></ul></MemoryRouter>,
)
const ligne = () => document.querySelector('[data-ligne]')

afterEach(() => { window.localStorage.clear() })

describe('LigneSuivi — la ligne au repos', () => {
  it('le nom entier, la phrase du serveur, aucun panneau', () => {
    monter()
    expect(within(ligne()).getByText(ETAPE.lead_nom)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Appel de suivi' })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getAllByTestId('relance-etape-row')).toHaveLength(1)
  })

  it('une heure promise se dit « promis au client »', () => {
    monter({ rappel_convenu_le: '2030-01-07', due_at: '2030-01-07T09:00:00Z' })
    expect(ligne().querySelector('.cs-ligne__quand').textContent).toMatch(/^promis au client, \d{2}:\d{2}$/)
  })

  it('en retard : la pastille quand le serveur sert le nombre de jours, sinon le signe seul', () => {
    const vue = monter({ overdue: true, jours_retard: 7, rappel_convenu_le: '2026-01-05' })
    expect(screen.getByText('7 j')).toBeInTheDocument()
    expect(screen.queryByText('En retard')).not.toBeInTheDocument()
    expect(screen.queryByText(/promis/)).not.toBeInTheDocument()
    vue.unmount()
    monter({ overdue: true })
    expect(screen.getByText('En retard')).toBeInTheDocument()
    expect(screen.queryByText(/\d+ j$/)).not.toBeInTheDocument()
  })

  it('la phrase ouvre les panneaux de la ligne sous elle, puis les referme', () => {
    monter()
    fireEvent.click(screen.getByRole('button', { name: 'Appel de suivi' }))
    expect(screen.getAllByTestId('relance-etape-row')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Appel de suivi' }))
    expect(screen.getAllByTestId('relance-etape-row')).toHaveLength(1)
  })
})
