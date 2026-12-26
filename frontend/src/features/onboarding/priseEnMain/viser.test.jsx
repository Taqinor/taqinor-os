/* Le bouton doré « Le faire maintenant » a toujours un effet (B04, C-06, A-02) : il mène à
   l'écran du geste ; si l'on y est déjà, il montre l'endroit ; sans endroit, il le dit. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import contrat from '../../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_moi.json'
import CartePriseEnMain from './CartePriseEnMain'
import PanneauAide from './PanneauAide'
import { creerFicheExemple, lireFicheExemple, signalerOuverture } from './priseEnMainApi'

vi.mock('./priseEnMainApi', () => ({
  lirePriseEnMain: vi.fn(),
  remettrePlusTard: vi.fn(() => Promise.resolve()),
  signalerOuverture: vi.fn(() => Promise.resolve()),
  lireFicheExemple: vi.fn(),
  creerFicheExemple: vi.fn(),
  retirerFicheExemple: vi.fn(),
}))

const donnees = contrat.exemple // geste suivant : envoyer_whatsapp, sur /crm/relances
const technicien = {
  ...donnees,
  geste_suivant: 'pointer_arrivee',
  paliers: [{
    cle: 'aujourd_hui', titre: 'Aujourd\'hui', faits: 1, total: 2,
    gestes: [
      { cle: 'ouvrir_ma_journee', titre: 'Ouvrir ma journée', pourquoi: 'Voir vos chantiers.', se_coche_quand: 'la journée est ouverte', module: 'Ma journée', chemin: '/ma-journee', ancre: 'geste-ouvrir-ma-journee', etat: 'fait', fait_le: null, preuve: null },
      { cle: 'pointer_arrivee', titre: 'Pointer mon arrivée', pourquoi: 'Dire que vous y êtes.', se_coche_quand: 'l\'arrivée est pointée', module: 'Ma journée', chemin: '/ma-journee', ancre: 'geste-pointer-arrivee', etat: 'a_faire', fait_le: null, preuve: null },
    ],
  }],
}
const lire = () => Promise.resolve(donnees)

const Ou = () => <output data-testid="ou">{useLocation().pathname}</output>
function monter(ui, chemin = '/crm/relances') {
  return render(<MemoryRouter initialEntries={[chemin]}>{ui}<Ou /></MemoryRouter>)
}
const ou = () => screen.getByTestId('ou').textContent
const dore = () => screen.findByRole('link', { name: /^Envoyer le message WhatsApp/ })

describe('Le bouton doré de la carte', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    lireFicheExemple.mockResolvedValue({ fiche: null })
  })

  it('déjà sur l’écran : montre l’endroit du geste, y pose le focus, ne bouge pas', async () => {
    const vu = vi.fn()
    monter(
      <>
        <CartePriseEnMain variante="bureau" lire={lire} />
        <button type="button" data-aide="geste-envoyer-whatsapp" ref={(n) => { if (n) n.scrollIntoView = vu }}>WhatsApp</button>
      </>,
    )
    await userEvent.click(await dore())
    const cible = screen.getByRole('button', { name: 'WhatsApp' })
    expect(cible).toHaveFocus()
    expect(cible.style.outline).toContain('solid')
    expect(vu).toHaveBeenCalled()
    expect(ou()).toBe('/crm/relances')
    expect(screen.queryByRole('status', { name: 'Geste introuvable' })).toBeNull()
    expect(signalerOuverture).toHaveBeenCalledWith('envoyer_whatsapp')
  })

  it('déjà sur l’écran sans ligne : le dit et propose la fiche d’exemple', async () => {
    creerFicheExemple.mockResolvedValue({ fiche: { lead: 9, avis: null } })
    monter(<CartePriseEnMain variante="bureau" lire={lire} />)
    await userEvent.click(await dore())
    const dit = await screen.findByRole('status', { name: 'Geste introuvable' })
    expect(dit).toHaveTextContent('n’est pas à l’écran')
    expect(ou()).toBe('/crm/relances')
    await userEvent.click(await screen.findByRole('button', { name: 'Ouvrir ma fiche d’exemple' }))
    await waitFor(() => expect(ou()).toBe('/crm/leads/9'))
  })

  it('une fiche d’exemple déjà là se rouvre, sans en créer une autre', async () => {
    lireFicheExemple.mockResolvedValue({ fiche: { lead: 4 } })
    monter(<CartePriseEnMain variante="bureau" lire={lire} />)
    await userEvent.click(await dore())
    await userEvent.click(await screen.findByRole('button', { name: 'Ouvrir ma fiche d’exemple' }))
    await waitFor(() => expect(ou()).toBe('/crm/leads/4'))
    expect(creerFicheExemple).not.toHaveBeenCalled()
  })

  it('depuis un autre écran : y mène', async () => {
    monter(<CartePriseEnMain variante="paliers" lire={lire} />, '/apps')
    await userEvent.click(await screen.findByRole('link', { name: /Envoyer le message WhatsApp/ }))
    expect(ou()).toBe('/crm/relances')
  })

  it('technicien : un bouton éteint se montre par ce qui l’entoure', async () => {
    monter(
      <>
        <CartePriseEnMain variante="journee" donnees={technicien} />
        <div data-testid="bloc"><button type="button" data-aide="geste-pointer-arrivee" disabled>Arrivé</button></div>
      </>, '/ma-journee',
    )
    await userEvent.click(screen.getByRole('link', { name: /Le faire maintenant/ }))
    expect(screen.getByTestId('bloc')).toHaveFocus()
  })

  it('technicien sans chantier ouvert : le dit, sans proposer de fiche d’exemple', async () => {
    monter(<CartePriseEnMain variante="journee" donnees={technicien} />, '/ma-journee')
    await userEvent.click(screen.getByRole('link', { name: /Le faire maintenant/ }))
    expect(await screen.findByRole('status', { name: 'Geste introuvable' })).toHaveTextContent('chantier de votre journée')
    expect(screen.queryByRole('button', { name: 'Ouvrir ma fiche d’exemple' })).toBeNull()
  })
})

describe('Le bouton doré de l’aide, au téléphone', () => {
  const avant = window.matchMedia
  beforeEach(() => {
    vi.clearAllMocks()
    lireFicheExemple.mockResolvedValue({ fiche: null })
    window.matchMedia = () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} })
  })
  afterEach(() => { window.matchMedia = avant })

  it('se ferme et montre l’endroit du geste', async () => {
    const fermer = vi.fn()
    monter(
      <>
        <PanneauAide donnees={donnees} ecran="/crm/relances" onFermer={fermer} />
        <button type="button" data-aide="geste-envoyer-whatsapp">WhatsApp</button>
      </>,
    )
    await userEvent.click(screen.getByRole('link', { name: 'Le faire maintenant' }))
    expect(fermer).toHaveBeenCalled()
    await waitFor(() => expect(screen.getByRole('button', { name: 'WhatsApp' })).toHaveFocus())
    expect(ou()).toBe('/crm/relances')
  })

  it('sans ligne : reste ouverte et le dit', async () => {
    const fermer = vi.fn()
    monter(<PanneauAide donnees={donnees} ecran="/crm/relances" onFermer={fermer} />)
    await userEvent.click(screen.getByRole('link', { name: 'Le faire maintenant' }))
    expect(await screen.findByRole('status', { name: 'Geste introuvable' })).toBeInTheDocument()
    expect(fermer).not.toHaveBeenCalled()
  })
})

describe('L’aide sur la fiche d’un lead (A-06)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('propose les gestes qui se font depuis la fiche', () => {
    monter(<PanneauAide donnees={donnees} ecran="/crm/leads/9" onFermer={() => {}} />, '/crm/leads/9')
    expect(screen.queryByText('Aucun geste sur cet écran.')).toBeNull()
    expect(screen.getByRole('button', { name: /Envoyer le message WhatsApp/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Planifier/ })).toBeInTheDocument()
  })
})

// Z5-7 — le registre ne nomme qu'un écran par geste ; il s'en fait aussi ailleurs.
describe('L’aide sur le chantier et sur la fiche (Z5-7)', () => {
  beforeEach(() => vi.clearAllMocks())

  it.each([
    ['/ma-journee/sur-le-toit/9', '/ma-journee', ['cocher_materiel', 'pointer_arrivee', 'signer_securite',
      'prendre_photos', 'remplir_fiche', 'scanner_series', 'noter_consommation', 'signaler_reserve']],
    ['/ma-journee/fin-de-journee/9', '/ma-journee', ['signer_fin_journee', 'cloturer_chantier']],
    ['/crm/leads/9', '/ventes/devis', ['creer_devis', 'voir_pdf_devis', 'envoyer_devis']],
  ])('%s propose les gestes qui s’y font', (ecran, menu, cles) => {
    const gestes = [...cles, 'ailleurs'].map((cle) => ({
      ...technicien.paliers[0].gestes[1], cle, titre: `geste ${cle}`, chemin: menu, ancre: `geste-${cle}`,
    }))
    const ses = { ...technicien, paliers: [{ ...technicien.paliers[0], gestes }] }
    monter(<PanneauAide donnees={ses} ecran={ecran} onFermer={() => {}} />, ecran)
    for (const cle of cles) expect(screen.getByRole('button', { name: new RegExp(`geste ${cle}`) })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /geste ailleurs/ })).toBeNull()
  })
})
