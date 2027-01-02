// « Ce que vos clients reçoivent » : la liste du serveur, sans rien inventer.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import ConfirmProvider from '../../providers/ConfirmProvider'
import { toast } from '../../ui/confirm'
import { mockMatchMedia } from '../../test/matchMedia'
import contrat from '../../../../backend/django_core/apps/parametres/contract_samples/envois_clients.json'

const droit = vi.hoisted(() => ({ modifier: true }))
vi.mock('../../api/parametresApi', () => ({
  default: {
    getEnvoisClients: vi.fn(),
    getEmailTemplates: vi.fn(),
    apercuEmail: vi.fn(),
    updateProfile: vi.fn(),
    reglerEnvoiClient: vi.fn(),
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
  render(<Provider store={store}><ConfirmProvider><MemoryRouter><EnvoisClientsSection /></MemoryRouter></ConfirmProvider></Provider>)
  return store
}
const choisir = async cle => fireEvent.click(
  within(await screen.findByTestId(`envoi-${cle}`)).getAllByRole('button')[0])
const ligne = async cle => within(await screen.findByTestId(`envoi-${cle}`))

beforeEach(() => {
  vi.clearAllMocks()
  droit.modifier = true
  parametresApi.getEnvoisClients.mockResolvedValue({ data: EXEMPLE })
  parametresApi.getEmailTemplates.mockResolvedValue({ data: { results: [
    { cle: 'livraison_en_transit', label: 'Livraison en route', sujet: 'En route', corps: 'Bonjour' },
    { cle: 'livraison_livree', label: 'Livraison livrée', sujet: 'Livrée', corps: 'Bonjour' },
  ] } })
  parametresApi.apercuEmail.mockImplementation(c => Promise.resolve(
    { data: { sujet: `Rendu : ${c.sujet}`, corps: '', remplaces: [], repli_francais: false } }))
})
afterEach(() => { delete window.matchMedia })

describe('Ce que vos clients reçoivent', () => {
  it('montre une ligne par envoi du serveur, avec son état', async () => {
    monter()
    await screen.findByTestId('envoi-livraison')
    expect(screen.getAllByTestId(/^envoi-/)).toHaveLength(EXEMPLE.envois.length)
    expect((await ligne('rappel_rendez_vous')).getByRole('switch')).toBeChecked()
    expect((await ligne('accuse_whatsapp')).getByText('Rien ne part')).toBeInTheDocument()
  })

  it('un interrupteur par message que le serveur sait couper, jamais sur le code de signature', async () => {
    monter()
    await screen.findByTestId('envoi-livraison')
    expect(screen.getAllByRole('switch')).toHaveLength(EXEMPLE.envois.filter(e => e.interrupteur).length)
    const code = await ligne('code_signature_devis')
    expect(code.queryByRole('switch')).toBeNull()
    expect(code.queryByRole('link')).toBeNull()
  })

  it('couper un message l’enregistre tout de suite et montre la réponse du serveur', async () => {
    parametresApi.reglerEnvoiClient.mockResolvedValue({ data: {
      ...EXEMPLE,
      envois: EXEMPLE.envois.map(e => (e.cle === 'livraison'
        ? { ...e, actif: false, etat: 'coupe', raison: 'Coupé par votre réglage, sur cette page.' } : e)),
    } })
    monter()
    const livraison = await ligne('livraison')
    const bouton = livraison.getByRole('switch')
    expect(bouton).toBeChecked()
    fireEvent.click(bouton)
    expect(await livraison.findByText('Coupé')).toBeInTheDocument()
    expect(parametresApi.reglerEnvoiClient).toHaveBeenCalledWith('livraison', false)
    expect(bouton).not.toBeChecked()
  })

  it('un refus laisse l’interrupteur tel qu’il était', async () => {
    const direErreur = vi.spyOn(toast, 'error')
    parametresApi.reglerEnvoiClient.mockRejectedValue(new Error('panne'))
    monter()
    const bouton = (await ligne('livraison')).getByRole('switch')
    fireEvent.click(bouton)
    await waitFor(() => expect(bouton).toBeEnabled())
    expect(bouton).toBeChecked()
    // S-16 — sans réponse du serveur, le message commun suffit.
    expect(direErreur).not.toHaveBeenCalled()
  })

  it('sans le droit de modifier, les interrupteurs se lisent seulement', async () => {
    droit.modifier = false
    monter()
    await screen.findByTestId('envoi-livraison')
    screen.getAllByRole('switch').forEach(b => expect(b).toBeDisabled())
  })

  it('mène au réglage et au texte de chaque envoi', async () => {
    monter()
    await choisir('suivi_sav')
    const sav = within(screen.getByTestId('detail-envoi'))
    expect(sav.getByRole('link', { name: 'Ouvrir le réglage' })).toHaveAttribute('href', '/sav/parametres')
    expect(sav.getByRole('link', { name: "Modèles d'e-mail" })).toHaveAttribute('href', '/parametres?onglet=email')
  })

  it('le message choisi montre ses e-mails tels que le client les lit', async () => {
    monter()
    await choisir('livraison')
    expect(await screen.findByText('Rendu : En route')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Message à voir'), { target: { value: 'livraison_livree' } })
    expect(await screen.findByText('Rendu : Livrée')).toBeInTheDocument()
  })

  it('au téléphone, le détail s’ouvre sous la ligne touchée et se referme', async () => {
    mockMatchMedia(true)
    monter()
    await screen.findByTestId('envoi-suivi_sav')
    expect(screen.queryByTestId('detail-envoi')).toBeNull()
    await choisir('suivi_sav')
    expect((await ligne('suivi_sav')).getByTestId('detail-envoi')).toBeInTheDocument()
    await choisir('suivi_sav')
    expect(screen.queryByTestId('detail-envoi')).toBeNull()
  })

  it('une lecture en échec se dit et se reprend', async () => {
    parametresApi.getEnvoisClients.mockRejectedValueOnce(new Error('panne'))
    monter()
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId('envoi-livraison')).toBeInTheDocument()
  })
})

describe('Délai du rappel avant la date limite', () => {
  const champ = () => screen.findByLabelText('Jours avant la date limite')
  const bouton = () => screen.getByRole('button', { name: 'Enregistrer le délai' })

  it('interrupteur allumé sans destinataire : « Rien ne part », jamais « Coupé »', async () => {
    monter()
    const releve = await ligne('releve_mensuel')
    expect(releve.getByRole('switch')).toBeChecked()
    expect(releve.getByText('Rien ne part')).toBeInTheDocument()
    expect(releve.queryByText('Coupé')).toBeNull()
  })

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

  it('délai changé ailleurs : demande quoi garder, et n’écrase rien', async () => {
    monter()
    expect(await champ()).toHaveValue(5)
    parametresApi.getEnvoisClients.mockResolvedValue({ data: { ...EXEMPLE, rappel_avant_echeance_jours: 9 } })
    fireEvent.change(await champ(), { target: { value: '6' } })
    fireEvent.click(bouton())
    fireEvent.click(await screen.findByRole('button', { name: 'Ne pas enregistrer' }))
    expect(parametresApi.updateProfile).not.toHaveBeenCalled()
    expect(await champ()).toHaveValue(6)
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
