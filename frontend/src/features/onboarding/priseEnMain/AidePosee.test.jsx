import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import moi from '../../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_moi.json'
import registre from '../../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_registre.json'
import AidePosee from './AidePosee'
import { useMoi } from './commun'
import usePriseEnMain from './usePriseEnMain'
import PanneauAide from './PanneauAide'
import { remettrePlusTard, signalerOuverture } from './priseEnMainApi'

let telephone = false
vi.mock('../../../hooks/useEstTelephone', () => ({ default: () => telephone }))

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
  beforeEach(() => { vi.clearAllMocks(); telephone = false; window.localStorage.clear() })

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

  it('un repère « sans bande » ne reçoit rien ; « Ouvrir Ma journée » non plus (la carte le dit déjà)', () => {
    const ouvrir = registre.exemple.gestes.find((g) => g.cle === 'ouvrir_ma_journee')
    const tous = [...gestes, { ...ouvrir, etat: 'a_faire', fait_le: null }]
    render(<div>
      <button type="button" data-aide="geste-noter-appel" data-aide-sans-bande="">rang</button>
      <header data-aide="geste-ouvrir-ma-journee">Bonjour</header>
      <AidePosee donnees={donnees({ paliers: [{ cle: 'aujourd_hui', titre: 'Aujourd\'hui', faits: 0, total: tous.length, gestes: tous }] })} />
    </div>)
    expect(bulles()).toHaveLength(0)
  })

  it('A-19 : la carte dit déjà le geste sur cet écran : aucune bande en plus', () => {
    const { container } = render(
      <>
        <aside data-carte-detaillee="" />
        <Ecran ancres={['geste-noter-appel']} />
      </>,
    )
    expect(container.ownerDocument.querySelector('[aria-label="Aide pour ce geste"]')).toBeNull()
  })

  it('jamais un geste déjà fait : la coche posée par l’écran fait relire la bulle, aussi au rechargement', async () => {
    const file = gestes.find((g) => g.cle === 'ouvrir_file_du_jour')
    const appel = gestes.find((g) => g.cle === 'noter_appel')
    const reponse = (etat) => donnees({ geste_suivant: etat === 'fait' ? appel.cle : file.cle,
      paliers: [{ cle: 'aujourd_hui', titre: 'Aujourd\'hui', faits: 0, total: 2, gestes: [{ ...file, etat }, appel] }] })
    // La coquille lit avant que l'ouverture ne soit enregistrée (le cas d'un rechargement).
    const lireCoquille = vi.fn().mockResolvedValueOnce(reponse('a_faire')).mockResolvedValue(reponse('fait'))
    const lirePage = vi.fn(() => Promise.resolve(reponse('a_faire')))
    const Hote = () => {
      usePriseEnMain(lirePage, file.cle)
      return <><button type="button" data-aide={file.ancre}>file</button><button type="button" data-aide={appel.ancre}>appel</button></>
    }
    const Coquille = () => {
      const moiLu = useMoi(lireCoquille)
      return <><Hote />{moiLu && <AidePosee donnees={moiLu} />}</>
    }
    render(<Coquille />)
    await waitFor(() => expect(bulles()[0]?.textContent).toContain(appel.titre))
    expect(bulles()).toHaveLength(1)
    expect(bulles()[0].textContent).not.toContain(file.titre)
  })

  it('seulement le palier en cours : sinon rien ; un geste en file d’envoi n’est plus proposé', () => {
    const [premier, second] = [gestes[0], gestes[1]]
    const paliers = [
      { cle: 'aujourd_hui', titre: 'Aujourd\'hui', faits: 0, total: 1, gestes: [premier] },
      { cle: 'cette_semaine', titre: 'Cette semaine', faits: 0, total: 1, gestes: [second] },
    ]
    const { unmount } = render(<Ecran ancres={[second.ancre]} donnees={donnees({ geste_suivant: premier.cle, paliers })} />)
    expect(bulles()).toHaveLength(0)
    unmount()
    render(<Ecran ancres={[premier.ancre]}
      donnees={donnees({ geste_suivant: premier.cle, paliers: [{ ...paliers[0], gestes: [{ ...premier, attente: true }] }] })} />)
    expect(bulles()).toHaveLength(0)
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

  it('le panneau liste les gestes faits', async () => {
    telephone = true
    const techniciens = registre.exemple.gestes.filter((g) => g.role === 'Technicien')
      .map((g, i) => ({ ...g, etat: i < 4 ? 'fait' : 'a_faire', fait_le: i < 4 ? `2026-12-28T0${i}:00:00+01:00` : null }))
    const tech = donnees({
      referent: null, geste_suivant: 'prendre_photos',
      paliers: [{ cle: 'aujourd_hui', titre: 'Aujourd\'hui', faits: 4, total: techniciens.length, gestes: techniciens }],
    })
    const { unmount } = render(<MemoryRouter><PanneauAide donnees={tech} ecran="/ma-journee" onFermer={() => {}} /></MemoryRouter>)
    const faits = screen.getByRole('list', { name: 'Gestes faits' })
    expect(faits.querySelectorAll('li')).toHaveLength(3)
    await userEvent.click(screen.getByRole('button', { name: 'Voir les 4 gestes faits' }))
    expect(faits.querySelectorAll('li')).toHaveLength(4)
    expect(faits.textContent).toContain('fait le 28 décembre')
    expect(screen.getByRole('link', { name: 'Le faire maintenant' })).toBeTruthy()
    expect(screen.getByText(`4 sur ${techniciens.length}`)).toBeTruthy()
    expect(screen.getByText(/adressez-vous au Directeur/)).toBeTruthy()
    await userEvent.click(screen.getByRole('switch', { name: /Me proposer de l’aide/ }))
    unmount()
    render(<Ecran ancres={['geste-noter-appel']} />)
    expect(bulles()).toHaveLength(0)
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
