// Nouveau fichier car : le choix des gestes de la ligne est un module neuf, sans essai existant.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { gestesDeLigne } from './gestesLigne'
import LigneSuivi from './LigneSuivi'

const tous = () => true
const APPEL = { canal: 'appel', overdue: false }
const MESSAGE = { canal: 'whatsapp', overdue: false }
const simple = { tache: false }
const VIEUX = { overdue: true, jours_retard: 5 }
const de = (etape, type = simple) => gestesDeLigne(etape, tous, type)

describe('gestesDeLigne — canal et ancienneté', () => {
  it.each([
    ['appel récent', APPEL, ['appeler', 'pasjoint', 'repondu', 'reporter'], ['passer', 'noter', 'confier', null, 'classer', 'arreter']],
    ['message récent', MESSAGE, ['whatsapp', 'sansreponse', 'repondu', 'reporter'], ['passer', 'noter', 'confier', null, 'classer', 'arreter']],
    ['appel très en retard', { ...APPEL, ...VIEUX }, ['appeler', 'classer', 'confier', 'reporter'], ['pasjoint', 'repondu', null, 'passer', 'noter', null, 'arreter']],
    ['message très en retard', { ...MESSAGE, ...VIEUX }, ['whatsapp', 'classer', 'confier', 'reporter'], ['sansreponse', 'repondu', null, 'passer', 'noter', null, 'arreter']],
    ['quatre jours de retard', { ...APPEL, overdue: true, jours_retard: 4 }, ['appeler', 'pasjoint', 'repondu', 'reporter'], ['passer', 'noter', 'confier', null, 'classer', 'arreter']],
  ])('%s', (_, etape, ligne, menu) => {
    expect(de(etape).ligne).toEqual(ligne)
    expect(de(etape).menu).toEqual(menu)
  })

  it('une tâche : son premier geste et « reporter », aux mêmes colonnes', () => {
    expect(de(APPEL, { tache: true }).ligne).toEqual(['tache', null, null, 'reporter'])
  })

  it('un geste indisponible laisse sa colonne et ne chasse rien', () => {
    const sans = (code) => !['classer', 'confier', 'noter'].includes(code)
    expect(gestesDeLigne({ ...APPEL, ...VIEUX }, sans, simple).ligne)
      .toEqual(['appeler', 'pasjoint', 'repondu', 'reporter'])
  })
})

const ETAPE = {
  id: 3, lead: 30, lead_nom: 'Client Test', libelle: 'Appel de suivi', canal: 'appel', cadence: 'contact',
  statut: 'a_faire', lead_telephone: '+212500000001', overdue: false,
}
const gestes = { onFait: vi.fn(), onSauter: vi.fn(), onReporter: vi.fn(), onOuvrirMessage: vi.fn() }
const monter = (etape = {}, props = {}) => render(
  <MemoryRouter><ul><LigneSuivi etape={{ ...ETAPE, ...etape }} {...gestes} {...props} /></ul></MemoryRouter>,
)
afterEach(() => { window.localStorage.clear() })

describe('LigneSuivi — les gestes', () => {
  it('quatre gestes et « ⋯ », sans survol nécessaire', () => {
    monter()
    const noms = within(document.querySelector('.cs-ligne__gestes')).getAllByRole('button')
    expect(noms.map((b) => b.getAttribute('aria-label') ?? b.textContent))
      .toEqual(['Appeler', 'Pas joint', expect.stringContaining('joint'), 'Reporter', 'Plus de gestes pour Client Test'])
  })

  it('« Reporter » ouvre le panneau de report existant', async () => {
    monter()
    fireEvent.click(screen.getByRole('button', { name: 'Reporter' }))
    expect(await screen.findByLabelText(/Reporter au/)).toBeInTheDocument()
  })

  it('le menu range « Passer » et ce que la page lui confie', () => {
    monter({}, { pied: <button type="button">Commande de la page</button> })
    expect(screen.queryByRole('button', { name: 'Passer' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Plus de gestes pour Client Test' }))
    expect(screen.getByRole('button', { name: 'Passer' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Commande de la page' })).toBeInTheDocument()
  })

  it('un message : « WhatsApp » appelle le gestionnaire de la page, rien d’autre', () => {
    const onOuvrirMessage = vi.fn()
    monter({ canal: 'whatsapp', lead_whatsapp: '+212500000002' }, { onOuvrirMessage })
    fireEvent.click(screen.getByRole('button', { name: 'WhatsApp' }))
    expect(onOuvrirMessage).toHaveBeenCalledTimes(1)
  })
})
