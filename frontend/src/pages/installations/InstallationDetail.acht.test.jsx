import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest'
import { screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderInstallationDetail as rendre } from '../../test/installationDetailHarness'
import crmApi from '../../api/crmApi'
import installationsApi from '../../api/installationsApi'
import savApi from '../../api/savApi'
import { exempleContrat } from '../../test/fixtures/contractSamples'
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

  // Contrat `chantier_etapes_offertes` : la fiche propose la liste servie, jamais la sienne.
  it.each([
    ['équipe, bon pas envoyé', 'signe', 'exemple_signe_sans_bon_envoye_equipe', ['signe'], /Aucune autre étape/],
    ['équipe', 'materiel_commande', 'exemple_equipe', ['signe', 'materiel_commande', 'planifie'], /que d’une étape à la fois/],
    ['Directeur, clôturé', 'cloture', 'exemple_cloture_directeur',
      ['signe', 'materiel_commande', 'planifie', 'en_cours', 'installe', 'receptionne', 'cloture'], /Vous pouvez en sauter/],
  ])('étapes servies, %s : le champ « Statut » ne propose qu’elles', async (_, statut, variante, attendues, aide) => {
    rendre({ id: 6, reference: 'CH-6', statut, annule: false, ...exempleContrat('installations', 'chantier_etapes_offertes', variante) })
    const champ = await screen.findByLabelText('Statut')
    expect([...champ.options].map((o) => o.value).filter(Boolean)).toEqual(attendues)
    expect(screen.getByText(aide)).toBeInTheDocument()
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
    expect(await screen.findByText('Aucune activité pour le moment.')).toBeInTheDocument()
    expect(screen.queryByPlaceholderText('Écrire une note…')).toBeNull() // une saisie sans bouton se perdrait
    expect(screen.queryByRole('button', { name: /Noter/ })).toBeNull()
  })

  // Verdict 1 du lot 3, G1 — des cases sans bouton d'enregistrement : le relevé se perdait.
  it('Technicien : aucune case de mise en service sans enregistrement, « Noter mes relevés » à la place', async () => {
    const user = userEvent.setup()
    rendre({ id: 15, reference: 'CH-15', statut: 'installe', annule: false, mes_tension: '412', peut_modifier: false, peut_remplir: true },
      { role: 'normal', role_nom: 'Technicien', permissions: ['chantiers_voir', 'installation_gerer', 'intervention_gerer'] })
    await screen.findByLabelText('Statut')
    await ouvrirJalons(user)
    expect(await screen.findByRole('button', { name: 'Noter mes relevés' })).toBeInTheDocument()
    expect(document.getElementById('mes-tension')).toBeNull()
    expect(screen.getByText('412')).toBeInTheDocument()
  })

  it.each([
    ['refusée', 'residentiel', { recette: false, recette_pompage: true }, false],
    ['de pompage refusée', 'agricole', { recette: true, recette_pompage: false }, false],
    ['permise', 'residentiel', { recette: true, recette_pompage: false }, true],
    ['de pompage permise', 'agricole', { recette: false, recette_pompage: true }, true],
  ])('Technicien, fiche de recette %s : « Noter mes relevés » suit le droit servi', async (_cas, type_installation, ecritures, offert) => {
    const user = userEvent.setup()
    rendre({ id: 25, reference: 'CH-25', statut: 'installe', annule: false, mes_tension: '412', peut_modifier: false, peut_remplir: true, type_installation, ecritures },
      { role: 'normal', role_nom: 'Technicien', permissions: ['chantiers_voir', 'installation_gerer', 'intervention_gerer'] })
    await ouvrirJalons(user)
    expect(await screen.findByText('412')).toBeInTheDocument()
    expect(screen.queryAllByRole('button', { name: 'Noter mes relevés' })).toHaveLength(offert ? 1 : 0)
  })

  it('équipements : « Supprimer » suit le droit servi sur la ligne, « Éditer » reste', async () => {
    const user = userEvent.setup()
    const lire = vi.spyOn(savApi, 'getEquipements').mockResolvedValue({ data: [
      { id: 1, produit_nom: 'Onduleur refusé', statut: 'en_service', peut_supprimer: false },
      { id: 2, produit_nom: 'Onduleur permis', statut: 'en_service', peut_supprimer: true },
      { id: 3, produit_nom: 'Onduleur sans clé', statut: 'en_service' },
    ] })
    rendre({ id: 26, reference: 'CH-26', statut: 'installe', annule: false },
      { role: 'admin', permissions: ['installation_gerer', 'equipement_voir', 'equipement_gerer'] })
    await user.click(await screen.findByRole('tab', { name: /Matériel/ }))
    const gestes = async (nom) => within((await screen.findByText(nom)).closest('tr')).getAllByRole('button').map((b) => b.textContent.trim())
    expect(await gestes('Onduleur refusé')).toEqual(['Éditer'])
    expect(await gestes('Onduleur permis')).toEqual(['Éditer', 'Supprimer'])
    expect(await gestes('Onduleur sans clé')).toEqual(['Éditer', 'Supprimer'])
    lire.mockRestore()
  })

  // G2 (ACHT1529) — redater ou annuler une intervention : bureau seul.
  it('interventions : « Éditer » et « Annuler l\'intervention » suivent les clés de droit servies', async () => {
    const user = userEvent.setup()
    const technicien = { role: 'normal', role_nom: 'Technicien', permissions: ['chantiers_voir', 'installation_gerer', 'intervention_gerer'] }
    const interventions = [{ id: 5, type_intervention: 'pose', date_prevue: '2026-12-24' }]
    const gestes = () => [screen.queryByRole('button', { name: 'Éditer' }), screen.queryByRole('button', { name: "Annuler l'intervention" })]
    const ouvrirInterventions = async () => { await user.click(await screen.findByRole('tab', { name: /Interventions/ })); await screen.findByRole('columnheader', { name: 'État' }) }
    rendre({ id: 16, reference: 'CH-16', statut: 'planifie', annule: false, interventions, peut_modifier: false, peut_remplir: true }, technicien)
    await ouvrirInterventions()
    expect(gestes()).toEqual([null, null])
    // P45-07 — ni lien vers le planning, où il ne peut rien faire.
    expect(screen.queryByRole('button', { name: 'Ouvrir la planification' })).toBeNull()
    // T3 — planifier est un geste du bureau : ni formulaire d'ajout, ni chaîne standard.
    expect(screen.queryByRole('button', { name: 'Ajouter' })).toBeNull()
    expect(screen.queryByLabelText('Date prévue')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Créer les interventions standard' })).toBeNull()
    cleanup()
    rendre({ id: 17, reference: 'CH-17', statut: 'planifie', annule: false, interventions, peut_modifier: true, peut_remplir: true })
    await ouvrirInterventions()
    gestes().forEach((b) => expect(b).toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Ajouter' })).toBeInTheDocument()
    cleanup()
    // Clés servies par ligne : elles priment.
    rendre({ id: 18, reference: 'CH-18', statut: 'planifie', annule: false, peut_modifier: true, peut_remplir: true,
      interventions: [{ ...interventions[0], peut_redater: true, peut_annuler: false }] })
    await ouvrirInterventions()
    expect(gestes()[0]).toBeInTheDocument()
    expect(gestes()[1]).toBeNull()
  })

  // T2 — aucun champ ouvert sans bouton d'enregistrement.
  it('Technicien : les champs de la fiche sont en lecture seule ; ouverts au bureau', async () => {
    const technicien = { role: 'normal', role_nom: 'Technicien', permissions: ['chantiers_voir', 'installation_gerer', 'intervention_gerer'] }
    const editables = () => ['Statut', 'Ville', 'Notes', 'Pose réelle le', 'Référence / N° de dossier'].map((l) => screen.getByLabelText(l).matches(':disabled'))
    rendre({ id: 19, reference: 'CH-19', statut: 'planifie', annule: false, peut_modifier: false, peut_remplir: true }, technicien)
    await screen.findByText(/Lecture seule/)
    expect(editables()).toEqual([true, true, true, true, true])
    expect(screen.queryByRole('button', { name: 'Mettre à jour' })).toBeNull()
    cleanup()
    rendre({ id: 20, reference: 'CH-20', statut: 'planifie', annule: false, peut_modifier: true, peut_remplir: true })
    await screen.findByRole('button', { name: 'Mettre à jour' })
    expect(editables()).toEqual([false, false, false, false, false])
    expect(screen.queryByText(/Lecture seule/)).toBeNull()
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

  describe('P45-03, P45-05 — chaque intervention est nommée avant d’être annulée ou supprimée', () => {
    const INTERVENTIONS = [
      { id: 71, type_intervention: 'pose', type_intervention_display: 'Pose', statut: 'prete', statut_display: 'Prête', date_prevue: '2099-12-26' },
      { id: 72, type_intervention: 'pose', type_intervention_display: 'Pose', statut: 'terminee', statut_display: 'Terminée', date_prevue: '2026-12-20', date_realisee: '2026-12-21' },
      { id: 73, type_intervention: 'controle', type_intervention_display: 'Contrôle', statut: 'prete', statut_display: 'Prête', annulee: true },
    ]
    const CODES = ['installation_voir', 'installation_gerer', 'intervention_gerer']
    const directeur = { role: 'admin', role_nom: 'Directeur', permissions: [...CODES, 'passe_outre_directeur', 'journal_activite_voir'] }
    const responsable = { role: 'responsable', role_nom: 'Technicien responsable', permissions: CODES }
    const ouvrir = async (user, auth) => {
      rendre({ id: 70, reference: 'CH-70', statut: 'en_cours', annule: false, peut_modifier: true, interventions: INTERVENTIONS }, auth)
      await user.click(await screen.findByRole('tab', { name: /Interventions/ }))
      const table = (await screen.findByRole('columnheader', { name: 'État' })).closest('table')
      return within(table).getAllByRole('row').slice(1)
    }

    it('chaque ligne dit son état ; l’annulation nomme type, date, état et avertit pour une pose à venir', async () => {
      const user = userEvent.setup()
      const lignes = await ouvrir(user, responsable)
      expect(lignes.map((l) => within(l).getAllByRole('cell')[1].textContent)).toEqual(['Prête', 'Terminée', 'Annulée'])
      expect(screen.queryByRole('button', { name: 'Supprimer' })).toBeNull()
      await user.click(within(lignes[0]).getByRole('button', { name: "Annuler l'intervention" }))
      const dialogue = await screen.findByRole('alertdialog')
      expect(dialogue).toHaveTextContent('Attention, cette pose est encore à venir : Pose du samedi 26 décembre 2099, état « Prête »')
      await user.click(within(dialogue).getByRole('button', { name: 'Retour' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
      await user.click(within(lignes[1]).getByRole('button', { name: "Annuler l'intervention" }))
      const second = await screen.findByRole('alertdialog')
      expect(second).toHaveTextContent('Pose du lundi 21 décembre 2026, état « Terminée »')
      expect(second).not.toHaveTextContent('Attention')
    })

    it('Directeur : « Supprimer » nomme l’intervention ; « Garder » n’envoie rien, confirmer la supprime puis relit la fiche', async () => {
      const user = userEvent.setup()
      installationsApi.supprimerIntervention = vi.fn().mockResolvedValue({ status: 204 })
      const lignes = await ouvrir(user, directeur)
      expect(screen.getAllByRole('button', { name: 'Supprimer' })).toHaveLength(3)
      await user.click(within(lignes[0]).getByRole('button', { name: 'Supprimer' }))
      let dialogue = await screen.findByRole('alertdialog')
      expect(dialogue).toHaveTextContent('Pose du samedi 26 décembre 2099, état « Prête ». Attention, cette pose est encore à venir.')
      await user.click(within(dialogue).getByRole('button', { name: 'Garder' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
      expect(installationsApi.supprimerIntervention).not.toHaveBeenCalled()
      await user.click(within(lignes[1]).getByRole('button', { name: 'Supprimer' }))
      dialogue = await screen.findByRole('alertdialog')
      expect(dialogue).toHaveTextContent('Pose du lundi 21 décembre 2026, état « Terminée ».')
      const relire = vi.fn().mockResolvedValue({ data: { id: 70, reference: 'CH-70', statut: 'en_cours', annule: false, interventions: [INTERVENTIONS[0]] } })
      installationsApi.getInstallation = relire
      await user.click(within(dialogue).getByRole('button', { name: 'Supprimer' }))
      await waitFor(() => expect(installationsApi.supprimerIntervention).toHaveBeenCalledWith(72))
      await waitFor(() => expect(relire).toHaveBeenCalledWith(70))
      delete installationsApi.getInstallation
      await waitFor(() => expect(screen.queryByText('Terminée')).toBeNull())
    })
  })

  // ACHT1503 — les deux listes de techniciens : le nom servi, jamais l'identifiant de connexion.
  it.each([['ajouter', 0], ['éditer', 1]])('liste des techniciens (%s) : noms servis, aucun identifiant', async (_liste, rang) => {
    const user = userEvent.setup()
    const collegues = exempleContrat('crm', 'assignable_users', 'exemple_homonymes')
    const appel = vi.spyOn(crmApi, 'getAssignableUsers').mockResolvedValue({ data: collegues })
    rendre({ id: 80, reference: 'CH-80', statut: 'planifie', annule: false, peut_modifier: true,
      interventions: [{ id: 81, type_intervention: 'pose', type_intervention_display: 'Pose', date_prevue: '2026-12-24' }] },
    { role: 'admin', role_nom: 'Directeur', permissions: ['installation_voir', 'installation_gerer', 'intervention_gerer', 'crm_voir', 'crm_assigner'] })
    await user.click(await screen.findByRole('tab', { name: /Interventions/ }))
    if (rang) await user.click(await screen.findByRole('button', { name: 'Éditer' }))
    const options = await screen.findAllByRole('option', { name: collegues[0].nom })
    expect(options).toHaveLength(rang + 1)
    options.forEach((o) => expect([...o.closest('select').options].map((x) => x.textContent).filter(Boolean)).toEqual(['—', ...collegues.map((c) => c.nom)]))
    collegues.forEach((c) => expect(document.body.textContent).not.toContain(c.username))
    appel.mockRestore()
  })
})
