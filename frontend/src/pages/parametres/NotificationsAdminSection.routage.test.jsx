import { describe, it, expect, afterEach, vi } from 'vitest'
import { act, fireEvent, screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/* APAR21 — l'écran des règles de routage ne propose QUE les événements
   routables (liste unique du serveur, clé `routable` des préférences) : plus
   de clé tapée à la main (« lead_assigned » serait sans effet). */

const { apiMock } = vi.hoisted(() => {
  const vide = () => Promise.resolve({ data: [] })
  return {
    apiMock: {
      getRoutingRules: vi.fn(vide),
      getPreferences: vi.fn(() => Promise.resolve({ data: [
        { event_type: 'lead_assigned', event_label: 'Lead assigné', routable: false },
        { event_type: 'approval_requested', event_label: 'Approbation demandée', routable: true },
      ] })),
      suivi: vi.fn(() => Promise.resolve({ data: { lignes: [], suite: false } })),
      chiffres: vi.fn(() => Promise.resolve({ data: [] })),
      defautsRole: vi.fn(() => Promise.resolve({ data: { roles: [], types: [] } })),
      reglerDefautsRole: vi.fn(),
      saveRoutingRule: vi.fn(vide),
      deleteRoutingRule: vi.fn(vide),
      getWorkingHours: vi.fn(() => Promise.resolve({ data: { working_days: 31, hours_per_day: 8 } })),
      saveWorkingHours: vi.fn(vide),
      getHolidays: vi.fn(vide),
      createHoliday: vi.fn(vide),
      deleteHoliday: vi.fn(vide),
      getAnnonces: vi.fn(vide),
      ciblesAnnonce: vi.fn(() => Promise.resolve({ data: {
        roles: [{ id: 4, nom: 'Commercial', nombre: 2 }], personnes: [{ id: 9, nom: 'Salma' }],
      } })),
      createAnnonce: vi.fn(vide),
      publierAnnonce: vi.fn(vide),
      deleteAnnonce: vi.fn(vide),
      getWhatsAppTemplates: vi.fn(vide),
      createWhatsAppTemplate: vi.fn(vide),
      submitWhatsAppTemplate: vi.fn(vide),
      decisionWhatsAppTemplate: vi.fn(vide),
      deleteWhatsAppTemplate: vi.fn(vide),
    },
  }
})
vi.mock('../../api/notificationsApi', () => ({ default: apiMock }))

import NotificationsAdminSection from './NotificationsAdminSection'
import { renderAvecAuth } from '../../test/renderAvecAuth'

const ADMIN = { role: 'admin', role_nom: null, permissions: [] }
const afficher = (ui, auth = ADMIN) => renderAvecAuth(ui, auth, { routeur: false })

describe('APAR21 — événements routables seulement', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks() })

  it('plus de saisie libre de clé ; seuls les routables sont proposés', async () => {
    afficher(<NotificationsAdminSection />)
    await waitFor(() => expect(apiMock.getPreferences).toHaveBeenCalled())
    expect(screen.queryByPlaceholderText('lead_assigned')).toBeNull()
    expect(screen.getByRole('combobox', { name: 'Notification' })).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('combobox', { name: 'Notification' }))
    expect(await screen.findByRole('option', { name: 'Approbation demandée' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Lead assigné' })).toBeNull()
  })
})

describe('Une règle après l’autre', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks() })

  it('le choix se vide après l’ajout, et la même notification se rechoisit', async () => {
    const user = userEvent.setup()
    afficher(<NotificationsAdminSection />)
    const choix = screen.getByRole('combobox', { name: 'Notification' })
    const poser = async () => {
      await user.click(choix)
      await user.click(await screen.findByRole('option', { name: 'Approbation demandée' }))
      await user.click(screen.getAllByRole('button', { name: 'Ajouter' })[0])
    }
    await poser()
    await waitFor(() => expect(choix).toHaveTextContent('Choisir une notification'))
    await poser()
    await waitFor(() => expect(apiMock.saveRoutingRule).toHaveBeenCalledTimes(2))
  })
})

describe('Chiffres et réglages par rôle', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks() })
  const chiffre = (event_type, volume, suivies, coupees) => ({
    event_type, event_label: event_type, domaine: 'Stock et achats', volume, suivies, coupees })

  it('NT-44 : les plus envoyées d’abord, « à revoir » quand rien ne suit, rien d’inventé', async () => {
    apiMock.chiffres.mockResolvedValueOnce({ data: [
      chiffre('calme', 0, null, 0), chiffre('utile', 4, 25, 50), chiffre('bruit', 9, 0, null)] })
    afficher(<NotificationsAdminSection />)
    const bloc = await screen.findByRole('region', { name: 'Ce qui est envoyé' })
    const textes = () => within(bloc).queryAllByRole('listitem').map((li) => li.textContent)
    await waitFor(() => expect(textes()).toEqual([
      'bruitÀ revoirStock et achatsEnvoyées9Suivi0 %Coupésans objet',
      'utileStock et achatsEnvoyées4Suivi25 %Coupé50 %']))
    fireEvent.click(within(bloc).getByRole('button', { name: 'Voir les 3 types' }))
    expect(textes()).toHaveLength(3)
  })

  it('NT-45 : l’administrateur règle un rôle, et peut annuler', async () => {
    const stock = { event_type: 'stock_low', event_label: 'Stock bas', famille: 'Stock et achats',
      in_app: true, push: true, push_conseille: true, email: false, email_conseille: false,
      obligatoire: false, personnel: false }
    const rendre = (plus) => Promise.resolve({ data: {
      roles: [{ id: 7, nom: 'Magasinier' }], types: [{ ...stock, ...plus }] } })
    apiMock.defautsRole.mockImplementation(() => rendre({}))
    apiMock.reglerDefautsRole.mockImplementation((_, [r]) => rendre(
      r.defaut ? {} : { push: r.push, personnel: true }))
    afficher(<NotificationsAdminSection />)
    await screen.findByRole('option', { name: 'Magasinier' })
    fireEvent.change(screen.getByLabelText('Rôle'), { target: { value: '7' } })
    expect(apiMock.defautsRole).toHaveBeenLastCalledWith('7')
    const famille = await screen.findByRole('radiogroup', { name: 'Stock et achats' })
    fireEvent.click(within(famille).getByRole('radio', { name: 'Rien' }))
    expect(apiMock.reglerDefautsRole).toHaveBeenCalledWith(
      7, [{ event_type: 'stock_low', push: false, email: false }])
    fireEvent.click(await screen.findByRole('button', { name: 'Annuler' }))
    expect(apiMock.reglerDefautsRole).toHaveBeenLastCalledWith(
      7, [{ event_type: 'stock_low', defaut: true }])
  })

  it('NT-45 : une réponse sans rôle laisse l’écran debout', async () => {
    apiMock.defautsRole.mockResolvedValueOnce({ data: [] })
    afficher(<NotificationsAdminSection />)
    await waitFor(() => expect(apiMock.defautsRole).toHaveBeenCalled())
    await act(async () => {})
    expect(screen.getByRole('region', { name: 'Réglages de départ par rôle' })).toBeInTheDocument()
  })

  it('NT-45 : un responsable lit les chiffres, pas les réglages des rôles', async () => {
    afficher(<NotificationsAdminSection />, { role: 'responsable', role_nom: null, permissions: [] })
    expect(await screen.findByRole('region', { name: 'Ce qui est envoyé' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Réglages de départ par rôle' })).toBeNull()
  })
})

describe('NT-53 — destinataires d’une annonce', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks() })

  it('vise un vrai rôle, et refuse une cible vide', async () => {
    const user = userEvent.setup()
    afficher(<NotificationsAdminSection />)
    const creer = () => screen.getAllByRole('button', { name: 'Créer' })[0]
    const cible = await screen.findByRole('combobox', { name: 'Destinataires' })
    await waitFor(() => expect(screen.getByRole('option', { name: 'Un ou plusieurs rôles' })).toBeEnabled())
    await user.type(screen.getByLabelText('Titre'), 'Inventaire')
    await user.selectOptions(cible, 'role')
    await user.click(creer())
    expect(apiMock.createAnnonce).not.toHaveBeenCalled()
    await user.click(screen.getByRole('checkbox', { name: /Commercial/ }))
    await user.click(creer())
    await waitFor(() => expect(apiMock.createAnnonce).toHaveBeenCalledWith(expect.objectContaining({
      titre: 'Inventaire', cible_type: 'role', cible_roles: [4], cible_personnes: [],
    })))
  })
})
