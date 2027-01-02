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
import { ConfirmProvider } from '../../providers/ConfirmProvider'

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
      r.defaut ? {} : { push: r.push }))
    afficher(<NotificationsAdminSection />)
    await screen.findByRole('option', { name: 'Magasinier' })
    fireEvent.change(screen.getByLabelText('Rôle'), { target: { value: '7' } })
    expect(apiMock.defautsRole).toHaveBeenLastCalledWith('7')
    const famille = await screen.findByRole('radiogroup', { name: 'Stock et achats' })
    // Se raviser avant la réponse : le dernier geste part aussi.
    apiMock.reglerDefautsRole.mockReturnValueOnce(new Promise(() => {}))
    fireEvent.click(within(famille).getByRole('radio', { name: 'Rien' }))
    fireEvent.click(within(famille).getByRole('radio', { name: 'Tout' }))
    expect(apiMock.reglerDefautsRole).toHaveBeenCalledTimes(2)
    await screen.findByRole('button', { name: 'Annuler' })
    apiMock.reglerDefautsRole.mockClear()
    fireEvent.click(within(famille).getByRole('radio', { name: 'Rien' }))
    expect(apiMock.reglerDefautsRole).toHaveBeenCalledWith(
      7, [{ event_type: 'stock_low', push: false, email: false }])
    const annuler = await screen.findByRole('button', { name: 'Annuler' })
    // Au téléphone, une double tape : ni second envoi, ni « Annuler » sous le doigt.
    fireEvent.click(within(famille).getByRole('radio', { name: 'Rien' }), { detail: 1 })
    fireEvent.click(annuler, { detail: 1 })
    expect(apiMock.reglerDefautsRole).toHaveBeenCalledTimes(1)
    await waitFor(() => {
      fireEvent.click(annuler)
      expect(apiMock.reglerDefautsRole).toHaveBeenCalledTimes(2)
    }, { timeout: 3000 })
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

describe('Administration au téléphone', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks(); vi.restoreAllMocks() })
  const regle = { id: 5, event_type: 'stock_low', event_label: 'Stock bas', target_role: 'responsable', enabled: true }

  it('une seconde tape dans la demi-seconde ne confirme ni publication ni suppression', async () => {
    const user = userEvent.setup()
    let maintenant = 1000
    vi.spyOn(performance, 'now').mockImplementation(() => maintenant)
    apiMock.getRoutingRules.mockResolvedValueOnce({ data: [regle] })
    const annonces = { data: [{ id: 7, titre: 'Toiture', publiee: false }] }
    apiMock.getAnnonces.mockResolvedValueOnce(annonces).mockResolvedValueOnce(annonces)
    apiMock.nombreDestinatairesAnnonce = vi.fn(() => Promise.resolve({ data: { nombre: 3 } }))
    afficher(<ConfirmProvider><NotificationsAdminSection /></ConfirmProvider>)
    const gestes = [
      ['Publier : Toiture', 'Publier', apiMock.publierAnnonce],
      ['Supprimer : Toiture', 'Supprimer', apiMock.deleteAnnonce],
      [/^Supprimer : Stock bas/, 'Supprimer', apiMock.deleteRoutingRule],
    ]
    for (const [bouton, oui, appel] of gestes) {
      await user.click(await screen.findByRole('button', { name: bouton }))
      const dialogue = () => within(screen.getByRole('alertdialog'))
      await screen.findByRole('alertdialog')
      for (const nom of [oui, 'Annuler']) {
        maintenant += 300
        await user.click(dialogue().getByRole('button', { name: nom }))
        expect(appel).not.toHaveBeenCalled()
        await screen.findByRole('alertdialog')
      }
      maintenant += 600
      await user.click(dialogue().getByRole('button', { name: oui }))
      await waitFor(() => expect(appel).toHaveBeenCalledTimes(1))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    }
  })

  it('API en panne : chaque bloc le dit, « Réessayer » relit, jamais « Aucune »', async () => {
    const lectures = [apiMock.getRoutingRules, apiMock.getWorkingHours, apiMock.getAnnonces, apiMock.getWhatsAppTemplates]
    lectures.forEach((lire) => lire.mockRejectedValueOnce(new Error('panne')))
    afficher(<NotificationsAdminSection />)
    for (const [nom, texte] of [
      ['Annonces internes', 'Les annonces n’ont pas pu être chargées.'],
      ['Qui reçoit quoi', 'Les règles n’ont pas pu être chargées.'],
      ['Calendrier ouvré & jours fériés', 'Le calendrier n’a pas pu être chargé.'],
      ['Modèles de messages WhatsApp', 'Les modèles n’ont pas pu être chargés.'],
    ]) {
      const bloc = within(screen.getByRole('group', { name: nom }))
      expect(await bloc.findByRole('alert')).toHaveTextContent(texte)
      expect(bloc.queryByText(/^Aucune? /)).toBeNull()
      fireEvent.click(bloc.getByRole('button', { name: 'Réessayer' }))
    }
    await waitFor(() => lectures.forEach((lire) => expect(lire).toHaveBeenCalledTimes(2)))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })

  it('les listes de personnes se relisent après une panne', async () => {
    const avant = apiMock.ciblesAnnonce.getMockImplementation()
    apiMock.ciblesAnnonce.mockImplementation(() => Promise.reject(new Error('panne')))
    apiMock.defautsRole.mockRejectedValueOnce(new Error('panne'))
    afficher(<NotificationsAdminSection />)
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(4))
    apiMock.ciblesAnnonce.mockImplementation(() => Promise.resolve({ data: { roles: [], personnes: [] } }))
    screen.getAllByRole('alert').forEach((a) => fireEvent.click(within(a).getByRole('button', { name: 'Réessayer' })))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    apiMock.ciblesAnnonce.mockImplementation(avant)
  })

  it('cinq annonces avant le bouton', async () => {
    apiMock.getAnnonces.mockResolvedValueOnce({ data: [1, 2, 3, 4, 5, 6, 7].map((id) => (
      { id, titre: `Annonce ${id}`, publiee: true })) })
    afficher(<NotificationsAdminSection />)
    const bloc = within(screen.getByRole('group', { name: 'Annonces internes' }))
    const suite = await bloc.findByRole('button', { name: 'Voir les autres annonces' })
    expect(bloc.getAllByRole('listitem')).toHaveLength(5)
    fireEvent.click(suite)
    expect(bloc.getAllByRole('listitem')).toHaveLength(7)
  })

  it('les réglages d’abord, le journal tout en bas, cinq types avant le bouton', async () => {
    apiMock.chiffres.mockResolvedValueOnce({ data: [1, 2, 3, 4, 5, 6, 7].map((n) => ({
      event_type: `t${n}`, event_label: `t${n}`, volume: n, suivies: 0, coupees: 0 })) })
    afficher(<NotificationsAdminSection />)
    const envoye = await screen.findByRole('region', { name: 'Ce qui est envoyé' })
    await within(envoye).findByRole('button', { name: 'Voir les 7 types' })
    expect(within(envoye).getAllByRole('listitem')).toHaveLength(5)
    await screen.findByText('Jours fériés')
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Annonces internes', 'Qui reçoit quoi', 'Réglages de départ par rôle',
      'Calendrier ouvré & jours fériés', 'Modèles de messages WhatsApp',
      'Ce qui est envoyé', 'Suivi des envois'])
  })

  it('un réglage de rôle se confirme, ou échoue, à côté de sa famille', async () => {
    const type = (event_type, famille) => ({ event_type, event_label: event_type, famille,
      in_app: true, push: true, push_conseille: true, email: false, obligatoire: false })
    const reponse = () => Promise.resolve({ data: { roles: [{ id: 7, nom: 'Technicien' }],
      types: [type('a', 'Stock'), type('b', 'Documents')] } })
    apiMock.defautsRole.mockImplementation(reponse)
    apiMock.reglerDefautsRole.mockImplementationOnce(reponse).mockRejectedValueOnce(new Error('réseau'))
    afficher(<NotificationsAdminSection />)
    await screen.findByRole('option', { name: 'Technicien' })
    fireEvent.change(screen.getByLabelText('Rôle'), { target: { value: '7' } })
    const famille = async (nom) => (await screen.findByRole('radiogroup', { name: nom })).closest('li')
    fireEvent.click(within(await famille('Documents')).getByRole('radio', { name: 'Rien' }))
    const documents = within(await famille('Documents'))
    expect(await documents.findByText('Enregistré : Documents sur « Rien »')).toBeInTheDocument()
    expect(documents.getByRole('button', { name: 'Annuler' })).toBeInTheDocument()
    fireEvent.click(within(await famille('Stock')).getByRole('radio', { name: 'Rien' }))
    expect(await within(await famille('Stock')).findByRole('alert'))
      .toHaveTextContent('Ce réglage n’a pas été enregistré.')
  })

  it('« Titre requis. » marque le champ et lui rend le focus', async () => {
    afficher(<NotificationsAdminSection />)
    fireEvent.click(screen.getAllByRole('button', { name: 'Créer' })[0])
    const titre = screen.getByLabelText('Titre')
    expect(titre).toHaveAttribute('aria-invalid', 'true')
    expect(titre).toHaveFocus()
    expect(screen.getByTestId('erreur-titre')).toHaveTextContent('Titre requis.')
    fireEvent.change(titre, { target: { value: 'Réunion' } })
    expect(titre).toHaveAttribute('aria-invalid', 'false')
  })
})
