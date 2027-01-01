// « Ce que vos clients reçoivent » : la liste du serveur, sans rien inventer.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import contrat from '../../../../backend/django_core/apps/parametres/contract_samples/envois_clients.json'

vi.mock('../../api/parametresApi', () => ({
  default: { getEnvoisClients: vi.fn(), updateProfile: vi.fn() },
}))

import parametresApi from '../../api/parametresApi'
import EnvoisClientsSection from './EnvoisClientsSection'

const EXEMPLE = contrat.exemple
const monter = () => render(<MemoryRouter><EnvoisClientsSection /></MemoryRouter>)
const ligne = async cle => within(await screen.findByTestId(`envoi-${cle}`))

beforeEach(() => {
  vi.clearAllMocks()
  parametresApi.getEnvoisClients.mockResolvedValue({ data: EXEMPLE })
})

describe('Ce que vos clients reçoivent', () => {
  it('montre une ligne par envoi du serveur, avec son état', async () => {
    monter()
    await screen.findByText('Ce que vos clients reçoivent')
    expect(screen.getAllByTestId(/^envoi-/)).toHaveLength(EXEMPLE.envois.length)
    expect((await ligne('rappel_rendez_vous')).getByText('En marche')).toBeInTheDocument()
    expect((await ligne('releve_mensuel')).getByText('Coupé')).toBeInTheDocument()
    expect((await ligne('accuse_whatsapp')).getByText('Rien ne part')).toBeInTheDocument()
  })

  it('un envoi sans interrupteur le dit, sans bouton ni lien trompeur', async () => {
    monter()
    const devis = await ligne('devis_accepte')
    expect(devis.getByText(/Ne peut pas être coupé aujourd'hui/)).toBeInTheDocument()
    expect(devis.queryByRole('switch')).toBeNull()
    expect(devis.queryByRole('link')).toBeNull()
  })

  it('mène au réglage et au texte de chaque envoi', async () => {
    monter()
    const sav = await ligne('suivi_sav')
    expect(sav.getByRole('link', { name: 'Ouvrir le réglage' })).toHaveAttribute('href', '/sav/parametres')
    expect(sav.getByRole('link', { name: "Modèles d'e-mail" })).toHaveAttribute('href', '/parametres?onglet=email')
  })

  it('une lecture en échec se dit et se reprend', async () => {
    parametresApi.getEnvoisClients.mockRejectedValueOnce(new Error('panne'))
    monter()
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Ce que vos clients reçoivent')).toBeInTheDocument()
  })
})
