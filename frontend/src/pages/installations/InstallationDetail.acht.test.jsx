import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest'
import { screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderInstallationDetail as rendre } from '../../test/installationDetailHarness'
import crmApi from '../../api/crmApi'
import installationsApi from '../../api/installationsApi'
import savApi from '../../api/savApi'
import { polyfillResizeObserver } from '../../test/selectNatif'

/* ACHT3 — l'écran du chantier masque les gestes que le serveur refuse :
   « Enregistrer la mise en service » seulement depuis « Installé » et hors
   chantier annulé ; sélecteur de statut désactivé sur un chantier annulé. */

beforeAll(polyfillResizeObserver)

vi.mock('../../ui', async (importActual) => (
  (await import('../../test/selectNatif')).avecSelectNatif(await importActual())
))
vi.mock('./ChantierGateTimeline', async () => (await import('../../test/selectNatif')).composantNul)
vi.mock('./ChantierChecklist', async () => (await import('../../test/selectNatif')).composantNul)
vi.mock('../../features/installations/offline/OfflineSyncIndicator', async () => (await import('../../test/selectNatif')).composantNul)
vi.mock('../../api/installationsApi', async () => ({
  default: {
    ...(await import('../../test/selectNatif')).installationsLecturesVides,
  },
}))
vi.mock('../../api/savApi', async () => (await import('../../test/selectNatif')).savApiMock)
vi.mock('../../api/crmApi', async () => (await import('../../test/selectNatif')).crmApiMock)
vi.mock('../../api/ventesApi', async () => (await import('../../test/selectNatif')).ventesApiMock)

const ouvrirJalons = async (user) => {
  await user.click(await screen.findByRole('tab', { name: /Jalons/ }))
}
const BTN = { name: 'Enregistrer la mise en service' }

afterEach(() => cleanup())

describe('InstallationDetail — ACHT3 gestes refusés masqués', () => {
  it('masque mise en service sur signé', async () => {
    const user = userEvent.setup()
    rendre({ id: 1, reference: 'CH-1', statut: 'signe', annule: false })
    await ouvrirJalons(user)
    expect(screen.queryByRole('button', BTN)).toBeNull()
    expect(screen.getByText(/disponible à partir d’Installé/)).toBeInTheDocument()
  })

  it('désactive le statut sur annulé', async () => {
    const user = userEvent.setup()
    rendre({ id: 2, reference: 'CH-2', statut: 'installe', annule: true })
    expect(await screen.findByLabelText('Statut')).toBeDisabled()
    expect(screen.getByText(/Chantier annulé — réactivez-le/)).toBeInTheDocument()
    await ouvrirJalons(user)
    expect(screen.queryByRole('button', BTN)).toBeNull()
    expect(screen.queryByText('Date de mise en service')).toBeNull()
  })

  it('garde actif sur installé', async () => {
    const user = userEvent.setup()
    rendre({ id: 3, reference: 'CH-3', statut: 'installe', annule: false })
    expect(await screen.findByLabelText('Statut')).toBeEnabled()
    await ouvrirJalons(user)
    expect(screen.getByRole('button', BTN)).toBeInTheDocument()
  })

  it('réceptionné ou mise_en_service hérité : bouton présent', async () => {
    for (const [id, statut] of [[4, 'receptionne'], [5, 'mise_en_service']]) {
      const user = userEvent.setup()
      rendre({ id, reference: `CH-${id}`, statut, annule: false })
      await ouvrirJalons(user)
      expect(screen.getByRole('button', BTN)).toBeInTheDocument()
      cleanup()
    }
  })

  it('clôturé : bouton absent, texte de réouverture', async () => {
    const user = userEvent.setup()
    rendre({ id: 6, reference: 'CH-6', statut: 'cloture', annule: false })
    await ouvrirJalons(user)
    expect(screen.queryByRole('button', BTN)).toBeNull()
    expect(screen.getByText(/Chantier clôturé : rouvrez-le d’abord avec un motif de réouverture\./)).toBeInTheDocument()
  })

  // ERR-ACHT123 — plus de window.confirm natif : le dialogue de l'application.
  it('mise en service avec champs vides : dialogue applicatif, aucun confirm natif', async () => {
    const user = userEvent.setup()
    const natif = vi.spyOn(window, 'confirm').mockReturnValue(true)
    installationsApi.miseEnService = vi.fn(() => Promise.resolve({ data: {} }))
    rendre({ id: 7, reference: 'CH-7', statut: 'installe', annule: false })
    await ouvrirJalons(user)
    await user.type(screen.getByLabelText('Date de mise en service'), '2026-10-30')
    await user.click(screen.getByRole('button', BTN))
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(/Champs non renseignés : test de production et tension/)
    expect(natif).not.toHaveBeenCalled()
    expect(installationsApi.miseEnService).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Enregistrer quand même' }))
    await waitFor(() => expect(installationsApi.miseEnService).toHaveBeenCalledTimes(1))
    expect(natif).not.toHaveBeenCalled()
    natif.mockRestore()
  })

  it('mise en service sous 100 % de checklist : annonce la réception, annuler n’envoie rien', async () => {
    // ACSV36
    const user = userEvent.setup()
    installationsApi.miseEnService = vi.fn(() => Promise.resolve({ data: {} }))
    rendre({ id: 10, reference: 'CH-10', statut: 'installe', annule: false, checklist_completion: 60,
      mes_production_test: 5, mes_tension: 230 })
    await ouvrirJalons(user)
    await user.type(screen.getByLabelText('Date de mise en service'), '2026-10-28')
    await user.click(screen.getByRole('button', BTN))
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(/réceptionne le chantier.*60 %/)
    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(installationsApi.miseEnService).not.toHaveBeenCalled()
    // CAD177 — le verrou anti-double-clic du Button tombe après 400 ms sans
    // rendu (confirmation annulée) : un humain ne re-clique pas plus vite.
    await new Promise((r) => setTimeout(r, 450))
    await user.click(screen.getByRole('button', BTN))
    await user.click(await screen.findByRole('button', { name: 'Continuer' }))
    await waitFor(() => expect(installationsApi.miseEnService).toHaveBeenCalledTimes(1))
  })

  it('assignable-users : aucun appel pour un Technicien, appel pour un admin', async () => {
    const appel = vi.spyOn(crmApi, 'getAssignableUsers')
    rendre({ id: 8, reference: 'CH-8', statut: 'installe', annule: false },
      { role: 'technicien', role_nom: 'Technicien', permissions: ['chantiers_voir', 'installation_gerer', 'intervention_gerer'] })
    expect(await screen.findByLabelText('Statut')).toBeEnabled()
    expect(appel).not.toHaveBeenCalled()
    cleanup()
    rendre({ id: 9, reference: 'CH-9', statut: 'installe', annule: false })
    await waitFor(() => expect(appel).toHaveBeenCalled())
    appel.mockRestore()
  })

  // ADRG21 — la fiche n'offre que les gestes que la grille du rôle autorise.
  it('Commercial (lecture par ventes_voir) : aucun geste d’écriture ; Technicien : gestes présents', async () => {
    const user = userEvent.setup()
    rendre({ id: 11, reference: 'CH-11', statut: 'installe', annule: false },
      { role: 'normal', role_nom: 'Commercial', permissions: ['ventes_voir', 'ventes_creer', 'crm_voir'] })
    await screen.findByLabelText('Statut')
    expect(screen.queryByRole('button', { name: 'Mettre à jour' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Annuler le chantier' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Marquer réceptionné' })).toBeNull()
    await ouvrirJalons(user)
    expect(screen.queryByRole('button', BTN)).toBeNull()
    cleanup()
    rendre({ id: 12, reference: 'CH-12', statut: 'installe', annule: false },
      { role: 'normal', role_nom: 'Technicien', permissions: ['chantiers_voir', 'installation_gerer', 'intervention_gerer'] })
    expect(await screen.findByRole('button', { name: 'Mettre à jour' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Annuler le chantier' })).toBeInTheDocument()
    await ouvrirJalons(user)
    expect(screen.getByRole('button', BTN)).toBeInTheDocument()
  })

  // ACHT1426/ACHT1432 — décision fondateur 19/12/2026 : « pas annuler ni modifier,
  // juste remplir les cases ». Le serveur sert peut_modifier:false / peut_remplir:true
  // au Technicien : l'écran suit les clés servies, jamais un test de rôle côté client.
  it('Technicien (peut_modifier faux, peut_remplir vrai) : ni fiche ni annulation, la note reste', async () => {
    const user = userEvent.setup()
    rendre({ id: 13, reference: 'CH-13', statut: 'installe', annule: false, peut_modifier: false, peut_remplir: true },
      { role: 'normal', role_nom: 'Technicien', permissions: ['chantiers_voir', 'installation_gerer', 'intervention_gerer'] })
    await screen.findByLabelText('Statut')
    expect(screen.queryByRole('button', { name: 'Mettre à jour' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Annuler le chantier' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Marquer réceptionné' })).toBeNull()
    await ouvrirJalons(user)
    expect(screen.queryByRole('button', BTN)).toBeNull()
    await user.click(screen.getByRole('tab', { name: /Documents & historique/ }))
    expect(await screen.findByRole('button', { name: /Noter/ })).toBeInTheDocument()
    cleanup()
    rendre({ id: 14, reference: 'CH-14', statut: 'installe', annule: false, peut_modifier: false, peut_remplir: false },
      { role: 'normal', role_nom: 'Technicien', permissions: ['chantiers_voir', 'installation_gerer', 'intervention_gerer'] })
    await screen.findByLabelText('Statut')
    await user.click(screen.getByRole('tab', { name: /Documents & historique/ }))
    await screen.findByPlaceholderText('Écrire une note…')
    expect(screen.queryByRole('button', { name: /Noter/ })).toBeNull()
  })

  // ADRG117 — les types d'intervention ne servent qu'au formulaire d'intervention (`intervention_gerer`).
  it('Commercial (lecture par ventes_voir) : aucun GET des types d’intervention', async () => {
    const user = userEvent.setup()
    const lecture = vi.spyOn(installationsApi, 'getTypesIntervention')
      .mockResolvedValue({ data: [{ cle: 'pose_speciale', libelle: 'Pose spéciale', archived: false }] })
    rendre({ id: 13, reference: 'CH-13', statut: 'installe', annule: false },
      { role: 'normal', role_nom: 'Commercial', permissions: ['ventes_voir', 'ventes_creer', 'crm_voir'] })
    await screen.findByLabelText('Statut')
    expect(lecture).not.toHaveBeenCalled()
    cleanup()
    rendre({ id: 14, reference: 'CH-14', statut: 'installe', annule: false },
      { role: 'normal', role_nom: 'Technicien', permissions: ['chantiers_voir', 'installation_gerer', 'intervention_gerer'] })
    await waitFor(() => expect(lecture).toHaveBeenCalled())
    await user.click(await screen.findByRole('tab', { name: /Interventions/ }))
    expect(await screen.findByRole('option', { name: 'Pose spéciale' })).toBeInTheDocument()
    lecture.mockRestore()
  })

  // ADRG150 — `POST sav/tickets/` exige `sav_gerer` : le formulaire d'ouverture suit ce droit.
  it('sans sav_gerer : pas de « Ouvrir un ticket »', async () => {
    const user = userEvent.setup()
    const OUVRIR = { name: 'Ouvrir un ticket' }
    for (const [id, auth] of [
      [15, { role: 'normal', role_nom: 'Commercial', permissions: ['ventes_voir', 'ventes_creer', 'crm_voir'] }],
      [16, { role: 'normal', role_nom: 'Viewer', permissions: ['ventes_voir', 'installation_voir'] }],
    ]) {
      rendre({ id, reference: `CH-${id}`, statut: 'installe', annule: false }, auth)
      await user.click(await screen.findByRole('tab', { name: /Interventions/ }))
      expect(await screen.findByText(/Le suivi détaillé \(interventions, historique\)/)).toBeInTheDocument()
      expect(screen.queryByRole('button', OUVRIR)).toBeNull()
      expect(screen.queryByLabelText('Équipement concerné')).toBeNull()
      // T4-U2-016 — sans le droit, l'écran dit QUI peut ouvrir le ticket au lieu de renvoyer à l'autre écran.
      expect(screen.getByTestId('chantier-sav-creation-reservee')).toHaveTextContent('Ouvrir un ticket SAV est réservé')
      cleanup()
    }
    rendre({ id: 17, reference: 'CH-17', statut: 'installe', annule: false },
      { role: 'responsable', role_nom: 'Technicien responsable', permissions: ['installation_voir', 'installation_gerer', 'sav_gerer'] })
    await user.click(await screen.findByRole('tab', { name: /Interventions/ }))
    expect(await screen.findByRole('button', OUVRIR)).toBeInTheDocument()
    expect(screen.queryByTestId('chantier-sav-creation-reservee')).toBeNull()
  })

  // T4-V1-008 — un clic avec la description vide créait un ticket vide (POST 201, description null).
  it('« Ouvrir un ticket » exige la description du problème', async () => {
    const user = userEvent.setup()
    savApi.createTicket = vi.fn(() => Promise.resolve({ data: { id: 1 } }))
    rendre({ id: 18, reference: 'CH-18', statut: 'installe', annule: false, client: 4 },
      { role: 'responsable', role_nom: 'Technicien responsable', permissions: ['installation_voir', 'installation_gerer', 'sav_gerer'] })
    await user.click(await screen.findByRole('tab', { name: /Interventions/ }))
    const ouvrir = await screen.findByRole('button', { name: 'Ouvrir un ticket' })
    expect(ouvrir).toBeDisabled()
    expect(screen.getByText('Décrivez le problème pour ouvrir le ticket.')).toBeInTheDocument()
    await user.type(screen.getByLabelText(/Description/), '   ')
    expect(ouvrir).toBeDisabled()
    await user.type(screen.getByLabelText(/Description/), 'Onduleur muet')
    expect(ouvrir).toBeEnabled()
    await user.click(ouvrir)
    await waitFor(() => expect(savApi.createTicket).toHaveBeenCalledWith(
      expect.objectContaining({ description: 'Onduleur muet' })))
  })
})
