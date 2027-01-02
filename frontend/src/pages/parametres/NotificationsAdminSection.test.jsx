import { describe, it, expect, afterEach, vi } from 'vitest'
import { screen, cleanup, waitFor, within } from '@testing-library/react'
import { toast } from '../../ui/confirm'
import userEvent from '@testing-library/user-event'

/* CAD42 — cocher « Récurrent chaque année » sur un Aïd fige cette date
   grégorienne pour toujours, alors qu'une fête lunaire tombe un jour
   différent chaque année. On AVERTIT à la saisie plutôt que de refuser : la
   case reste utilisable, l'utilisateur décide (règle fondateur du 08/09 —
   normaliser ou expliquer, jamais un refus muet). */

const { apiMock } = vi.hoisted(() => ({
  apiMock: {
    getRoutingRules: vi.fn(() => Promise.resolve({ data: [] })),
    getPreferences: vi.fn(() => Promise.resolve({ data: [] })),  // APAR21
    suivi: vi.fn(() => Promise.resolve({ data: { lignes: [], suite: false } })),
    chiffres: vi.fn(() => Promise.resolve({ data: [] })),
    defautsRole: vi.fn(() => Promise.resolve({ data: { roles: [], types: [] } })),
    saveRoutingRule: vi.fn(() => Promise.resolve({ data: {} })),
    deleteRoutingRule: vi.fn(() => Promise.resolve({ data: {} })),
    getWorkingHours: vi.fn(() => Promise.resolve({
      // Contrat réel de l'API : ENTIER masque de bits (31 = lun→ven).
      data: { working_days: 31, hours_per_day: 8 },
    })),
    saveWorkingHours: vi.fn(() => Promise.resolve({ data: {} })),
    getHolidays: vi.fn(() => Promise.resolve({ data: [] })),
    createHoliday: vi.fn(() => Promise.resolve({ data: {} })),
    deleteHoliday: vi.fn(() => Promise.resolve({ data: {} })),
    getAnnonces: vi.fn(() => Promise.resolve({ data: [] })),
    ciblesAnnonce: vi.fn(() => Promise.resolve({ data: { roles: [], personnes: [] } })),
    createAnnonce: vi.fn(() => Promise.resolve({ data: {} })),
    updateAnnonce: vi.fn(() => Promise.resolve({ data: {} })),
    conformiteAnnonce: vi.fn(),
    nombreDestinatairesAnnonce: vi.fn(),
    publierAnnonce: vi.fn(() => Promise.resolve({ data: {} })),
    deleteAnnonce: vi.fn(() => Promise.resolve({ data: {} })),
    getWhatsAppTemplates: vi.fn(() => Promise.resolve({ data: [] })),
    createWhatsAppTemplate: vi.fn(() => Promise.resolve({ data: {} })),
    submitWhatsAppTemplate: vi.fn(() => Promise.resolve({ data: {} })),
    decisionWhatsAppTemplate: vi.fn(() => Promise.resolve({ data: {} })),
    deleteWhatsAppTemplate: vi.fn(() => Promise.resolve({ data: {} })),
  },
}))
vi.mock('../../api/notificationsApi', () => ({ default: apiMock }))

import NotificationsAdminSection from './NotificationsAdminSection'
import { estFerieFixeMa, FERIES_FIXES_MA } from '../../lib/feriesMaroc'
import { renderAvecAuth } from '../../test/renderAvecAuth'
import { ConfirmProvider } from '../../providers/ConfirmProvider'

const ADMIN = { role: 'admin', role_nom: null, permissions: [] }
const LECTEUR = { role: 'responsable', role_nom: 'Lecteur', permissions: ['parametres_voir'] }
const afficher = (ui, auth = ADMIN) => renderAvecAuth(ui, auth, { routeur: false })

const AVERTISSEMENT = 'cad42-avertissement-recurrent'

async function rendreCalendrier() {
  afficher(<NotificationsAdminSection />)
  return screen.findByText('Jours fériés')
}

describe('CAD42 — avertir avant de figer une fête lunaire', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks() })

  it('les 9 fériés fixes marocains sont reconnus', () => {
    expect(FERIES_FIXES_MA).toHaveLength(9)
    expect(estFerieFixeMa('2026-05-01')).toBe(true)     // Fête du Travail
    expect(estFerieFixeMa('2027-07-30')).toBe(true)     // Fête du Trône
    expect(estFerieFixeMa('2026-11-18')).toBe(true)     // Indépendance
  })

  it('une date de fête lunaire n’est pas un férié fixe', () => {
    expect(estFerieFixeMa('2026-03-20')).toBe(false)    // Aïd al-Fitr 2026
    expect(estFerieFixeMa('2026-05-27')).toBe(false)    // Aïd al-Adha 2026
    expect(estFerieFixeMa('')).toBe(false)
    expect(estFerieFixeMa(null)).toBe(false)
    expect(estFerieFixeMa('pas une date')).toBe(false)
  })

  it('avertit quand « Récurrent » est coché sur une date hors fériés fixes',
    async () => {
      const user = userEvent.setup()
      await rendreCalendrier()

      // Rien tant que la case n'est pas cochée.
      expect(screen.queryByTestId(AVERTISSEMENT)).toBeNull()

      await user.type(
        screen.getByLabelText('Date du jour férié'), '2026-03-20')
      await user.click(screen.getByLabelText('Récurrent chaque année'))

      await waitFor(() => {
        expect(screen.getByTestId(AVERTISSEMENT)).toBeInTheDocument()
      })
      expect(screen.getByTestId(AVERTISSEMENT))
        .toHaveTextContent('2027')
    })

  it('ne dit rien sur un férié FIXE marqué récurrent', async () => {
    const user = userEvent.setup()
    await rendreCalendrier()

    await user.type(
      screen.getByLabelText('Date du jour férié'), '2026-05-01')
    await user.click(screen.getByLabelText('Récurrent chaque année'))

    await waitFor(() => {
      expect(screen.getByLabelText('Récurrent chaque année'))
        .toHaveAttribute('aria-checked', 'true')
    })
    expect(screen.queryByTestId(AVERTISSEMENT)).toBeNull()
  })
})

describe('ERR-QAH-PARAMETRES-NOTIFICATIONS-WORKING-DAYS — masque de bits', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks() })

  it('affiche le calendrier depuis un masque entier sans planter', async () => {
    await rendreCalendrier()
    expect(screen.getByLabelText('Lundi')).toBeChecked()
    expect(screen.getByLabelText('Vendredi')).toBeChecked()
    expect(screen.getByLabelText('Samedi')).not.toBeChecked()
    expect(screen.getByLabelText('Dimanche')).not.toBeChecked()
  })

  it('renvoie un masque entier à l’enregistrement', async () => {
    const user = userEvent.setup()
    apiMock.saveWorkingHours.mockImplementationOnce((data) =>
      Promise.resolve({ data: { ...data } }))
    await rendreCalendrier()
    await user.click(screen.getByLabelText('Samedi'))
    await user.click(screen.getByText('Enregistrer le calendrier'))
    await waitFor(() => expect(apiMock.saveWorkingHours).toHaveBeenCalled())
    expect(apiMock.saveWorkingHours.mock.calls[0][0].working_days).toBe(63)
    await waitFor(() => expect(screen.getByLabelText('Samedi')).toBeChecked())
  })
})

describe('AERR143 — un refus dit une fois', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks(); vi.restoreAllMocks() })

  it('suppression de règle refusée 400 : aucun toast local', async () => {
    const user = userEvent.setup()
    apiMock.getRoutingRules.mockResolvedValue({
      data: [{ id: 5, event_type: 'devis_accepte', event_label: 'Devis accepté', target_role: 'responsable', enabled: true }] })
    apiMock.deleteRoutingRule.mockRejectedValueOnce({
      response: { status: 400, data: { detail: 'Règle utilisée.' } } })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const erreur = vi.spyOn(toast, 'error').mockImplementation(() => {})
    afficher(<NotificationsAdminSection />)
    await screen.findByText('Devis accepté')
    await user.click(screen.getAllByRole('button', { name: /^Supprimer : Devis accepté/ })[0])
    await waitFor(() => expect(apiMock.deleteRoutingRule).toHaveBeenCalledTimes(1))
    expect(erreur).not.toHaveBeenCalled()
    apiMock.getRoutingRules.mockImplementation(() => Promise.resolve({ data: [] }))
  })

  it('AERR169 — lecture des règles en 500 : un seul toast (le global), 404 : un toast local', async () => {
    const erreur = vi.spyOn(toast, 'error').mockImplementation(() => {})
    apiMock.getRoutingRules.mockRejectedValueOnce({ response: { status: 500, data: {} }, isAxiosError: true })
    afficher(<NotificationsAdminSection />)
    await waitFor(() => expect(apiMock.getRoutingRules).toHaveBeenCalledTimes(1))
    await screen.findByText('Jours fériés')
    expect(erreur).not.toHaveBeenCalled()
    cleanup()
    apiMock.getRoutingRules.mockRejectedValueOnce({ response: { status: 404, data: {} }, isAxiosError: true })
    afficher(<NotificationsAdminSection />)
    await waitFor(() => expect(erreur).toHaveBeenCalledTimes(1))
  })
})

describe('« Qui reçoit quoi » vise un rôle ou une personne', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks() })

  it('dit sous le titre où vont les types hors de la liste', () => {
    afficher(<NotificationsAdminSection />)
    expect(screen.getByRole('group', { name: 'Qui reçoit quoi' }))
      .toHaveTextContent('Les notifications absentes de la liste ne se règlent pas ici')
  })

  it('la liste nomme la cible, et l’ajout envoie la personne choisie', async () => {
    const user = userEvent.setup()
    apiMock.getPreferences.mockResolvedValueOnce({
      data: [{ event_type: 'digest', event_label: 'Résumé', routable: true }] })
    apiMock.ciblesAnnonce.mockResolvedValue({
      data: { roles: [{ id: 3, nom: 'Pose', nombre: 2 }], personnes: [{ id: 8, nom: 'Salma' }] } })
    apiMock.getRoutingRules.mockResolvedValueOnce({
      data: [{ id: 5, event_type: 'digest', event_label: 'Résumé', target_company_role: 3, cible_nom: 'Rôle Pose', enabled: true }] })
    apiMock.saveRoutingRule.mockResolvedValueOnce({ data: {} })
    afficher(<NotificationsAdminSection />)
    await screen.findByText('→ Rôle Pose')
    await screen.findByRole('option', { name: 'Salma' })
    await user.click(screen.getByRole('combobox', { name: 'Notification' }))
    await user.click(await screen.findByRole('option', { name: 'Résumé' }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Destinataires de la règle' }), 'Salma')
    const carte = screen.getByRole('group', { name: 'Qui reçoit quoi' })
    await user.click(within(carte).getByRole('button', { name: 'Ajouter' }))
    await waitFor(() => expect(apiMock.saveRoutingRule).toHaveBeenCalledWith(
      null, { event_type: 'digest', target_user: 8, enabled: true }))
    apiMock.ciblesAnnonce.mockResolvedValue({ data: { roles: [], personnes: [] } })
  })
})

describe('AERR147 — suppressions confirmées', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks(); vi.restoreAllMocks() })

  it('règle de routage : Annuler ⇒ aucun appel, boîte nommée', async () => {
    const user = userEvent.setup()
    apiMock.getRoutingRules.mockResolvedValue({
      data: [{ id: 5, event_type: 'devis_accepte', event_label: 'Devis accepté', target_role: 'responsable', target_role_label: 'Responsable', enabled: true }] })
    const confirmer = vi.spyOn(window, 'confirm').mockReturnValue(false)
    afficher(<NotificationsAdminSection />)
    await screen.findByText('Devis accepté')
    await user.click(screen.getAllByRole('button', { name: /^Supprimer : Devis accepté/ })[0])
    await waitFor(() => expect(confirmer).toHaveBeenCalled())
    expect(confirmer.mock.calls[0][0]).toContain('Devis accepté')
    expect(confirmer.mock.calls[0][0]).toContain('Responsable')
    expect(apiMock.deleteRoutingRule).not.toHaveBeenCalled()
    apiMock.getRoutingRules.mockImplementation(() => Promise.resolve({ data: [] }))
  })
})

describe('TP-39 calendrier : « Enregistré » près du bouton', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks() })

  it('paraît après succès', async () => {
    const user = userEvent.setup()
    await rendreCalendrier()
    await user.click(screen.getByLabelText('Samedi'))
    await user.click(screen.getByRole('button', { name: 'Enregistrer le calendrier' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Enregistré')
  })
})

describe('calendrier : bouton au changement, refus sous le champ, deux personnes', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks() })

  it('joue les trois cas sur les heures par jour', async () => {
    const user = userEvent.setup()
    let heures = 8
    apiMock.getWorkingHours.mockImplementation(() => Promise.resolve({
      data: { working_days: 31, hours_per_day: heures } }))
    apiMock.saveWorkingHours.mockRejectedValueOnce({
      response: { status: 400, data: { hours_per_day: ['Au plus 24 heures.'] } } })
    afficher(<ConfirmProvider><NotificationsAdminSection /></ConfirmProvider>)
    const champ = await screen.findByLabelText('Heures par jour')
    await waitFor(() => expect(champ).toHaveValue(8))
    const bouton = () => screen.queryByRole('button', { name: 'Enregistrer le calendrier' })
    expect(bouton()).toBeNull()
    await user.clear(champ)
    await user.type(champ, '30')
    await user.click(bouton())
    expect(await screen.findByTestId('erreur-hours_per_day')).toHaveTextContent('Au plus 24 heures.')
    expect(champ).toHaveValue(30)

    heures = 7
    await new Promise((r) => setTimeout(r, 450)) // le bouton maison ignore un 2e clic
    await user.click(bouton())
    await user.click(await screen.findByRole('button', { name: 'Ne pas enregistrer' }))
    expect(apiMock.saveWorkingHours).toHaveBeenCalledTimes(1)
    await new Promise((r) => setTimeout(r, 450))
    await user.click(bouton())
    await user.click(await screen.findByRole('button', { name: 'Garder ma version' }))
    await waitFor(() => expect(apiMock.saveWorkingHours)
      .toHaveBeenLastCalledWith({ hours_per_day: '30' }))
  })
})

// TP-42 — rôle lecture : aucun bouton d’enregistrement et une phrase le dit.
describe('TP-42 NotificationsAdminSection en lecture seule', () => {
  it('ne propose aucun bouton d’enregistrement', async () => {
    afficher(<NotificationsAdminSection />, LECTEUR)
    await screen.findByText('Calendrier ouvré & jours fériés')
    expect(screen.queryByRole('button', { name: /Enregistrer|Ajouter|Créer/ })).toBeNull()
    expect(screen.getByTestId('section-lecture-seule')).toBeInTheDocument()
  })
})

describe('Calendrier et annonces au téléphone', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks() })
  it('les heures par jour et la ligne d’une annonce passent à la ligne', async () => {
    apiMock.getAnnonces.mockResolvedValueOnce({
      data: [{ id: 7, titre: 'Consignes de sécurité en toiture', publiee: false }],
    })
    await rendreCalendrier()
    expect((await screen.findByText('Heures par jour')).parentElement.parentElement)
      .toHaveClass('flex-wrap')
    expect((await screen.findByText('Consignes de sécurité en toiture')).closest('li'))
      .toHaveClass('flex-wrap')
  })

  it('un jour férié se lit en français, et le message d’une annonce a plusieurs lignes', async () => {
    apiMock.getHolidays.mockResolvedValueOnce({
      data: [{ id: 3, date: '2027-01-11', nom: 'Manifeste de l’Indépendance', recurrent_annuel: true }],
    })
    await rendreCalendrier()
    expect(await screen.findByText('11/01/2027, Manifeste de l’Indépendance (chaque année)')).toBeInTheDocument()
    expect(screen.getByLabelText('Message').tagName).toBe('TEXTAREA')
  })
})

describe('Suivi des envois', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks() })
  const a = (h) => new Date(Date.now() + h * 3600000).toISOString()
  const canal = (etat, motif = '') => ({ etat, motif, le: etat === 'non_envoye' ? null : a(-1) })
  const ligne = (id, plus) => ({
    id, event_label: 'Mention dans une discussion', personne: 'Salma Idrissi', creee_le: a(-1),
    cloche: canal('recue'), push: canal('parti'), email: canal('parti'), reprise: null, ...plus,
  })
  const servir = (...lignes) => apiMock.suivi.mockResolvedValue({ data: { lignes, suite: false } })
  const carte = async () => within(await screen.findByRole('region', { name: 'Suivi des envois' }))

  it('cherche une personne par son nom et ne demande que ses envois', async () => {
    const user = userEvent.setup()
    apiMock.ciblesAnnonce.mockResolvedValue({
      data: { roles: [], personnes: [{ id: 8, nom: 'Salma' }] } })
    afficher(<NotificationsAdminSection />)
    const c = await carte()
    await user.click(c.getByRole('combobox', { name: 'Chercher une personne' }))
    const liste = within(await screen.findByRole('listbox'))
    await user.click(await liste.findByRole('option', { name: 'Salma' }))
    await waitFor(() => expect(apiMock.suivi).toHaveBeenLastCalledWith('tout', undefined, 8))
    apiMock.ciblesAnnonce.mockResolvedValue({ data: { roles: [], personnes: [] } })
  })

  it('dit par canal ce qui est parti, ouvert, et pourquoi le reste ne l’est pas', async () => {
    servir(ligne(3, { cloche: canal('ouverte'), push: canal('ouvert'), email: canal('non_envoye', 'aucune adresse e-mail') }))
    afficher(<NotificationsAdminSection />)
    const c = await carte()
    expect(await c.findByText(/Salma Idrissi/)).toBeInTheDocument()
    expect(c.getAllByText('Ouverte')).toHaveLength(2)
    expect(c.getByText('Non envoyée')).toBeInTheDocument()
    expect(c.getByText('aucune adresse e-mail')).toBeInTheDocument()
  })

  it('un envoi raté dit quand et par où il sera retenté', async () => {
    servir(ligne(4, {
      push: canal('echec', 'refusé par le service d’envoi'),
      reprise: { le: a(1), canaux: ['push', 'email'], essai: 2, sur: 3 },
    }))
    afficher(<NotificationsAdminSection />)
    const c = await carte()
    expect(await c.findByText('Ratée')).toBeInTheDocument()
    expect(c.getByText(/Nouvel essai sur le téléphone, sinon par e-mail à partir de .*, essai 2 sur 3\./)).toBeInTheDocument()
  })

  it('montre cinq envois, puis les autres, et réunit les canaux non prévus en une phrase', async () => {
    const muet = canal('non_envoye', 'pas prévu pour ce type')
    servir(...[1, 2, 3, 4, 5, 6, 7].map((id) => ligne(id, { push: muet, email: muet })))
    afficher(<NotificationsAdminSection />)
    const c = await carte()
    expect(await c.findAllByText('Pas prévu pour ce type : téléphone, e-mail.')).toHaveLength(5)
    expect(c.queryByText('Non envoyée')).toBeNull()
    await userEvent.click(c.getByRole('button', { name: 'Voir les précédentes' }))
    expect(c.getAllByText(/Salma Idrissi/)).toHaveLength(7)
    expect(c.queryByRole('button', { name: 'Voir les précédentes' })).toBeNull()
    expect(apiMock.suivi).toHaveBeenCalledTimes(1)
  })

  it('filtre les ratées, lit la suite, et dit une panne', async () => {
    apiMock.suivi.mockResolvedValue({ data: { lignes: [ligne(9)], suite: true } })
    afficher(<NotificationsAdminSection />)
    const c = await carte()
    await userEvent.click(await c.findByRole('button', { name: 'Voir les précédentes' }))
    expect(apiMock.suivi).toHaveBeenLastCalledWith('tout', 9)
    servir()
    await userEvent.click(c.getByRole('button', { name: 'Ratées' }))
    expect(await c.findByText('Aucun envoi raté.')).toBeInTheDocument()
    expect(apiMock.suivi).toHaveBeenLastCalledWith('echecs')
    apiMock.suivi.mockRejectedValueOnce(new Error('réseau'))
    await userEvent.click(c.getByRole('button', { name: 'En attente' }))
    expect(await c.findByRole('alert')).toHaveTextContent('n’a pas pu être chargé')
  })

  it('un responsable sans accès direction ne le voit pas', () => {
    afficher(<NotificationsAdminSection />, LECTEUR)
    expect(screen.queryByRole('region', { name: 'Suivi des envois' })).toBeNull()
    expect(apiMock.suivi).not.toHaveBeenCalled()
  })
})

describe('Annonces internes : les décisions du Directeur', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks(); vi.restoreAllMocks() })
  const annonce = (plus) => ({
    id: 7, titre: 'Consignes toiture', corps: 'Harnais.', cible_type: 'tous',
    cible_type_label: 'Toute la société', publiee: false, lecture_obligatoire: false, ...plus,
  })
  const servir = (...lignes) => apiMock.getAnnonces.mockResolvedValueOnce({ data: lignes })

  it('D1 — corrige un brouillon, jamais une annonce publiée', async () => {
    const user = userEvent.setup()
    servir(annonce(), annonce({ id: 8, titre: 'Déjà partie', publiee: true }))
    afficher(<NotificationsAdminSection />)
    await screen.findByText('Déjà partie')
    expect(screen.queryByRole('button', { name: 'Modifier : Déjà partie' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Modifier : Consignes toiture' }))
    const titre = screen.getAllByLabelText('Titre')[1]
    await user.clear(titre)
    await user.type(titre, 'Consignes en toiture')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(apiMock.updateAnnonce).toHaveBeenCalledWith(7, {
      titre: 'Consignes en toiture', corps: 'Harnais.', lecture_obligatoire: false,
      jour_publication: null, jour_fin: null,
    }))
  })

  it('D2 — dit qui a lu et qui manque, sur demande, pour une lecture obligatoire', async () => {
    const user = userEvent.setup()
    apiMock.conformiteAnnonce.mockResolvedValueOnce({ data: {
      lus: [{ user_id: 1, nom: 'Salma Idrissi', date_lecture: '2027-01-02T10:00:00Z' }],
      manquants: [{ user_id: 2, nom: 'Karim Bennani' }], total_cibles: 2,
    } })
    servir(annonce({ publiee: true, lecture_obligatoire: true }),
           annonce({ id: 8, titre: 'Simple note', publiee: true }))
    afficher(<NotificationsAdminSection />)
    await screen.findByText('Simple note')
    expect(screen.queryByRole('button', { name: 'Qui a lu : Simple note' })).toBeNull()
    expect(apiMock.conformiteAnnonce).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Qui a lu : Consignes toiture' }))
    expect(await screen.findByText('Salma Idrissi, le 02/01/2027')).toBeInTheDocument()
    expect(screen.getByText('Karim Bennani')).toBeInTheDocument()
    expect(apiMock.conformiteAnnonce).toHaveBeenCalledWith(7)
  })

  it('D3 — demande « Publier à N personnes ? » avant d’envoyer', async () => {
    const user = userEvent.setup()
    servir(annonce({ id: 5, titre: 'Note atelier' }), annonce())
    apiMock.nombreDestinatairesAnnonce
      .mockResolvedValueOnce({ data: { nombre: 1 } })
      .mockResolvedValueOnce({ data: { nombre: 6 } })
    const confirmer = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
    afficher(<NotificationsAdminSection />)
    const publier = (titre) => screen.getByRole('button', { name: `Publier : ${titre}` })
    await screen.findByText('Note atelier')
    expect(apiMock.nombreDestinatairesAnnonce).not.toHaveBeenCalled()
    await user.click(publier('Note atelier'))
    await waitFor(() => expect(confirmer).toHaveBeenCalled())
    expect(confirmer.mock.calls[0][0]).toContain('Publier à 1 personne ?')
    expect(apiMock.publierAnnonce).not.toHaveBeenCalled()
    await user.click(publier('Consignes toiture'))
    await waitFor(() => expect(apiMock.publierAnnonce).toHaveBeenCalledWith(7))
    expect(confirmer.mock.calls[1][0]).toContain('Publier à 6 personnes ?')
  })

  it('« Publier » se voit tout de suite et ne part qu’une fois', async () => {
    const user = userEvent.setup()
    servir(annonce())
    let compter, envoyer
    apiMock.nombreDestinatairesAnnonce.mockReturnValueOnce(new Promise((ok) => { compter = ok }))
    apiMock.publierAnnonce.mockReturnValueOnce(new Promise((ok) => { envoyer = ok }))
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    afficher(<NotificationsAdminSection />)
    const bouton = await screen.findByRole('button', { name: 'Publier : Consignes toiture' })
    await user.click(bouton)
    expect(screen.getByText('Un instant…')).toBeInTheDocument()
    expect(bouton).toBeDisabled()
    compter({ data: { nombre: 6 } })
    expect(await screen.findByText('Publication en cours…')).toBeInTheDocument()
    await user.click(bouton)
    expect(screen.getByRole('button', { name: 'Modifier : Consignes toiture' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Supprimer : Consignes toiture' })).toBeDisabled()
    servir(annonce({ publiee: true }))
    envoyer({ data: {} })
    expect(await screen.findByText('Publiée')).toBeInTheDocument()
    expect(screen.queryByText('Publication en cours…')).toBeNull()
    expect(apiMock.publierAnnonce).toHaveBeenCalledTimes(1)
    expect(apiMock.nombreDestinatairesAnnonce).toHaveBeenCalledTimes(1)
  })

  it('D4 — choisit un jour, le dit dans la liste, et sait le retirer', async () => {
    const user = userEvent.setup()
    servir(annonce({ jour_publication: '2099-01-12' }))
    servir(annonce({ jour_publication: '2099-01-12' }))
    afficher(<NotificationsAdminSection />)
    expect(await screen.findByText('Partira le 12/01/2099 à 8 h')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Titre'), 'Réunion')
    await user.type(screen.getByLabelText('Jour de publication (facultatif)'), '2099-02-03')
    const carte = screen.getByRole('group', { name: 'Annonces internes' })
    await user.click(within(carte).getByRole('button', { name: 'Créer' }))
    await waitFor(() => expect(apiMock.createAnnonce).toHaveBeenCalledWith(
      expect.objectContaining({ titre: 'Réunion', jour_publication: '2099-02-03' })))
    await user.click(screen.getByRole('button', { name: 'Modifier : Consignes toiture' }))
    await user.click(screen.getByRole('button', { name: 'Retirer le jour' }))
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(apiMock.updateAnnonce).toHaveBeenCalledWith(
      7, expect.objectContaining({ jour_publication: null })))
  })

  it('D5 — un dernier jour facultatif, montré dans la liste, sans épingle', async () => {
    const user = userEvent.setup()
    const finie = annonce({ id: 8, titre: 'Ancienne', publiee: true, jour_fin: '2026-12-01', is_expiree: true })
    servir(annonce({ jour_fin: '2099-01-20' }), finie)
    servir()
    afficher(<NotificationsAdminSection />)
    expect(await screen.findByText('Jusqu’au 20/01/2099')).toBeInTheDocument()
    expect(screen.getByText('Terminée le 01/12/2026')).toBeInTheDocument()
    expect(screen.queryByLabelText(/pingl/i)).toBeNull()
    await user.type(screen.getByLabelText('Titre'), 'Réunion')
    await user.type(screen.getByLabelText('Dernier jour (facultatif)'), '2099-02-03')
    const carte = screen.getByRole('group', { name: 'Annonces internes' })
    await user.click(within(carte).getByRole('button', { name: 'Créer' }))
    await waitFor(() => expect(apiMock.createAnnonce).toHaveBeenCalledWith(
      expect.objectContaining({ jour_fin: '2099-02-03', jour_publication: null })))
  })
})
