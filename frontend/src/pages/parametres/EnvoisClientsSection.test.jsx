// « Ce que vos clients reçoivent » : la liste du serveur, sans rien inventer.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import contrat from '../../../../backend/django_core/apps/parametres/contract_samples/envois_clients.json'

const droit = vi.hoisted(() => ({ modifier: true }))
vi.mock('../../api/parametresApi', () => ({
  default: {
    getEnvoisClients: vi.fn(),
    updateProfile: vi.fn(),
    getAuditDernieres: vi.fn(() => Promise.resolve({ data: { onglets: {} } })),
  },
}))

vi.mock('../../hooks/useHasPermission', () => ({
  useHasPermission: () => droit.modifier,
  useIsAdminOrResponsable: () => droit.modifier,
}))
vi.mock('../../features/parametres/useCanModifierParametres', () => ({
  useCanModifierParametres: () => droit.modifier,
}))

import parametresApi from '../../api/parametresApi'
import parametresReducer from '../../features/parametres/store/parametresSlice'
import EnvoisClientsSection from './EnvoisClientsSection'

const EXEMPLE = contrat.exemple
const monter = () => {
  const store = configureStore({ reducer: { parametres: parametresReducer } })
  render(<Provider store={store}><MemoryRouter><EnvoisClientsSection /></MemoryRouter></Provider>)
  return store
}
const ligne = async cle => within(await screen.findByTestId(`envoi-${cle}`))

beforeEach(() => {
  vi.clearAllMocks()
  droit.modifier = true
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

describe('Délai du rappel avant la date limite', () => {
  const champ = () => screen.findByLabelText('Jours avant la date limite')
  const bouton = () => screen.getByRole('button', { name: 'Enregistrer le délai' })

  it('0 se règle ici et la ligne passe à Coupé', async () => {
    parametresApi.updateProfile.mockResolvedValue({ data: { updated_at: '2026-10-01T10:00:00Z' } })
    const store = monter()
    expect(await champ()).toHaveValue(5)
    parametresApi.getEnvoisClients.mockResolvedValue({ data: {
      ...EXEMPLE, rappel_avant_echeance_jours: 0,
      envois: EXEMPLE.envois.map(e => (e.cle === 'facture_avant_echeance' ? { ...e, etat: 'coupe' } : e)),
    } })
    fireEvent.change(await champ(), { target: { value: '0' } })
    fireEvent.click(bouton())
    expect(await (await ligne('facture_avant_echeance')).findByText('Coupé')).toBeInTheDocument()
    expect(parametresApi.updateProfile).toHaveBeenCalledWith({ rappel_pre_echeance_jours: '0' })
    expect(await champ()).toHaveValue(0)
    // Le verrou du formulaire voisin avance : son « Enregistrer » ne sera pas refusé.
    expect(store.getState().parametres.verrouUpdatedAt).toBe('2026-10-01T10:00:00Z')
  })

  it('un refus du serveur se lit et garde la saisie', async () => {
    const refus = 'Le rappel se règle entre 0 et 365 jours (0 le coupe).'
    parametresApi.updateProfile.mockRejectedValue(
      { response: { status: 400, data: { rappel_pre_echeance_jours: [refus] } } })
    monter()
    fireEvent.change(await champ(), { target: { value: '900' } })
    fireEvent.click(bouton())
    expect(await screen.findByText(new RegExp('entre 0 et 365 jours'))).toBeInTheDocument()
    expect(await champ()).toHaveValue(900)
  })

  it('sans le droit de modifier, le délai se lit seulement', async () => {
    droit.modifier = false
    monter()
    expect(await champ()).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Enregistrer le délai' })).toBeNull()
  })
})

describe('D-PP-48 — l’accusé WhatsApp des publicités part seul', () => {
  it('la page ne laisse pas croire que rien ne part seul par WhatsApp', async () => {
    monter()
    expect(await screen.findByText(/publicité, lui, part tout seul par WhatsApp une fois branché/)).toBeInTheDocument()
  })
})
