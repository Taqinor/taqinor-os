import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import moi from '../../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_moi.json'
import registre from '../../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_registre.json'
import AidePosee from './AidePosee'
import PanneauAide from './PanneauAide'
import { remettrePlusTard, signalerOuverture } from './priseEnMainApi'

vi.mock('./priseEnMainApi', () => ({
  lirePriseEnMain: vi.fn(),
  remettrePlusTard: vi.fn(() => Promise.resolve()),
  signalerOuverture: vi.fn(() => Promise.resolve()),
}))

// Les gestes du registre, tous à faire.
const gestes = registre.exemple.gestes.filter((g) => g.role === 'Commercial').map((g) => ({ ...g, etat: 'a_faire', fait_le: null }))
const donnees = (surcharge = {}) => ({
  ...moi.exemple, geste_suivant: 'noter_appel',
  paliers: [{ cle: 'aujourd_hui', titre: 'Aujourd\'hui', faits: 0, total: gestes.length, gestes }],
  ...surcharge,
})
const bulles = () => screen.queryAllByRole('region', { name: 'Aide pour ce geste' })
const Ecran = ({ ancres, ...props }) => (
  <div>
    <div style={{ display: 'flex' }}>{ancres.map((a) => <button key={a} type="button" data-aide={a}>{a}</button>)}</div>
    <AidePosee donnees={donnees()} {...props} />
  </div>
)

describe('AidePosee', () => {
  beforeEach(() => vi.clearAllMocks())

  it('ancre absente, rien', () => {
    const { container } = render(<Ecran ancres={['autre-repere']} />)
    expect(bulles()).toHaveLength(0)
    expect(container.textContent).toContain('autre-repere')
  })

  it('une seule aide à la fois, au-dessus de la rangée de son repère', () => {
    render(<Ecran ancres={['geste-envoyer-whatsapp', 'geste-noter-appel']} />)
    expect(bulles()).toHaveLength(1)
    expect(bulles()[0].textContent).toContain('Appeler et noter le résultat')
    expect(bulles()[0].textContent).toContain('Se coche tout seul quand le résultat d\'un appel est noté.')
    const rangee = screen.getByText('geste-noter-appel').parentElement
    expect(rangee.previousElementSibling.contains(bulles()[0])).toBe(true)
    expect(document.activeElement).toBe(document.body)
    expect(bulles()[0].querySelector('video, img')).toBeNull()
  })

  it('échappement ferme, sans enchaîner sur un autre geste', async () => {
    render(<Ecran ancres={['geste-envoyer-whatsapp', 'geste-noter-appel']} />)
    await userEvent.keyboard('{Escape}')
    expect(bulles()).toHaveLength(0)
    expect(remettrePlusTard).not.toHaveBeenCalled()
  })

  it('« Plus tard » est un seul geste ; déjà remis, rien ne revient', async () => {
    const { unmount } = render(<Ecran ancres={['geste-fixer-rappel']} />)
    await userEvent.click(screen.getByRole('button', { name: 'Plus tard' }))
    expect(remettrePlusTard).toHaveBeenCalledTimes(1)
    expect(bulles()).toHaveLength(0)
    unmount()
    render(<Ecran ancres={['geste-fixer-rappel']} donnees={donnees({ plus_tard_le: '2027-01-04T10:00:00+01:00' })} />)
    expect(bulles()).toHaveLength(0)
  })

  it('une nouveauté montrée est signalée vue', () => {
    const neuf = { ...gestes[5], etat: 'nouveau' }
    render(<Ecran ancres={[neuf.ancre]} donnees={donnees({ paliers: [{ gestes: [neuf] }] })} />)
    expect(signalerOuverture).toHaveBeenCalledWith(neuf.cle)
  })

  it('le panneau liste les gestes de l\'écran, le référent, et se ferme au clavier', async () => {
    const onFermer = vi.fn()
    render(
      <MemoryRouter>
        <PanneauAide donnees={moi.exemple} ecran="/crm/relances" onFermer={onFermer} />
      </MemoryRouter>,
    )
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(1)
    expect(screen.queryByText('Voir son PDF')).toBeNull()
    expect(screen.getByRole('link', { name: 'Voir tous mes gestes' }).getAttribute('href')).toBe('/prise-en-main/gestes')
    expect(screen.getByText('Demander à Salma')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    await userEvent.keyboard('{Escape}')
    expect(onFermer).toHaveBeenCalled()
  })

  it('« Voir ma prise en main » : seulement validé ou avec un geste neuf', () => {
    const monter = (donnees) => render(
      <MemoryRouter><PanneauAide donnees={donnees} ecran="/crm/relances" onFermer={() => {}} /></MemoryRouter>,
    )
    const { unmount } = monter(moi.exemple)
    expect(screen.queryByRole('link', { name: 'Voir ma prise en main' })).not.toBeInTheDocument()
    unmount()
    monter(moi.exemple_valide)
    expect(screen.getByRole('link', { name: 'Voir ma prise en main' })).toHaveAttribute('href', '/prise-en-main')
  })
})
