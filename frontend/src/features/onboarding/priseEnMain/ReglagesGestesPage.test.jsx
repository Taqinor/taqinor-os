/* PEM46 — le réglage des gestes, sur l'échantillon du contrat. */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import contrat from '../../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_registre.json'
import ReglagesGestesPage from './ReglagesGestesPage'
import { lireRegistre, reglerRegistre } from './directeurApi'

vi.mock('./directeurApi', () => ({ lireRegistre: vi.fn(), reglerRegistre: vi.fn() }))

const registre = contrat.exemple
const premier = registre.gestes[0]
const monter = () => render(<MemoryRouter><ReglagesGestesPage /></MemoryRouter>)
const masquer = () => screen.getByRole('button', { name: `Masquer : ${premier.titre}` })

describe('Réglage des gestes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    lireRegistre.mockResolvedValue(registre)
  })

  it('le compte vient du registre', async () => {
    lireRegistre.mockResolvedValue({
      ...registre, total: 7, en_service: 7,
      gestes: registre.gestes.map((g, i) => ({ ...g, masque: i < 2 })),
    })
    const { container } = monter()
    expect(await screen.findByRole('heading', { level: 1 }))
      .toHaveTextContent('7 gestes, tous reliés à une fonction en service. 2 masqués par vous.')
    expect(container.innerHTML).not.toMatch(/onboarding|checklist|tutoriel|\btour\b/i)
  })

  it('masquer appelle la route et montre l’état relu', async () => {
    reglerRegistre.mockResolvedValue({
      ...registre, gestes: registre.gestes.map((g) => (g.cle === premier.cle ? { ...g, masque: true } : g)),
    })
    monter()
    await screen.findByRole('heading', { level: 1 })
    await userEvent.click(masquer())
    expect(reglerRegistre).toHaveBeenCalledWith({ cle: premier.cle, masque: true })
    const ligne = await screen.findByRole('row', { name: new RegExp(premier.titre) })
    expect(ligne).toHaveTextContent('masqué par vous')
    expect(within(ligne).getByRole('button', { name: `Afficher : ${premier.titre}` })).toBeInTheDocument()
  })

  it('« proposée aux nouveaux comptes » passe par la route et dit le refus du serveur', async () => {
    reglerRegistre.mockRejectedValue({ response: { status: 400, data: { detail: 'Refusé.' } } })
    monter()
    await userEvent.click(await screen.findByRole('switch', { name: /nouveaux comptes/ }))
    expect(reglerRegistre).toHaveBeenCalledWith({ proposer_nouveaux_comptes: true })
    expect(await screen.findByRole('alert')).toHaveTextContent('Refusé.')
  })

  it('« Voir comme un Commercial » retire les gestes masqués', async () => {
    lireRegistre.mockResolvedValue({
      ...registre, gestes: registre.gestes.map((g) => (g.cle === premier.cle ? { ...g, masque: true } : g)),
    })
    monter()
    await userEvent.click(await screen.findByRole('button', { name: 'Voir comme un Commercial' }))
    const apercu = screen.getByRole('region', { name: 'Ce que voit un Commercial' })
    expect(apercu).not.toHaveTextContent(premier.titre)
    expect(apercu).toHaveTextContent(registre.gestes[1].titre)
  })
})
